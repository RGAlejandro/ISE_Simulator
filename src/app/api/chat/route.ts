import { NextRequest, NextResponse } from "next/server";
import { auth } from "@clerk/nextjs/server";
import { prisma } from "@/lib/prisma";
import { generateChat, generateChatJSON } from "@/lib/ai-provider";
import { geminiGenerateChatJSONWithFiles } from "@/lib/gemini";
import { isProUser, incrementUsage, consumeAiAssist } from "@/lib/user";
import { FREE_CHAT_DAILY_LIMIT } from "@/lib/constants";
import { buildTutorSnapshot } from "@/lib/tutor-context";
import { buildTutorConversation, getTutorSystemPrompt } from "@/lib/prompts/tutor";
import { MAX_TUTOR_PHOTOS, sanitizeTutorResponse, type TutorAction, type TutorDataKey } from "@/lib/tutor";
import { extractPhotoLists, photoListActions, photoListSummary, sanitizePhotoListMode, unreadableNote } from "@/lib/photo-lists";
import { findYouTubeUrl, readYouTubeVideo, videoListAction, videoMessage, videoSummaryForTutor } from "@/lib/video-lists";
import { documentError } from "@/lib/documents";
import { readDocument } from "@/lib/documents-server";
import {
  MAX_CONVERSATION_MESSAGES, MAX_STORED_CHARS, contextMessages, documentsContext,
  type MessageMeta, type StoredDocument, type StoredMessage,
} from "@/lib/tutor-history";
import { loadConversation, saveExchange } from "@/lib/tutor-history-server";

// Defensive caps on the prompt we build from client-provided history (Free plan only)
const MAX_HISTORY_MESSAGES = 20;
const MAX_MESSAGE_CHARS = 2000;

// Photos for the Pro tutor (study material: flashcards, notes, textbook pages)
const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"];
const MAX_PHOTOS = MAX_TUTOR_PHOTOS;

/** The learner's latest message. */
function lastUserMessage(messages: ChatMessage[]): string {
  return [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
}

/** Reply when the tutor's own answer failed but the photo lists are ready. */
const LISTS_READY: Record<string, string> = {
  es: "He leído tus fotos. Revisa las palabras de abajo y crea la lista con un clic.",
  en: "I've read your photos. Check the words below and create the list with one click.",
  fr: "J'ai lu vos photos. Vérifiez les mots ci-dessous et créez la liste en un clic.",
};
/** Added to the reply when one of the documents couldn't be read. */
const DOC_UNREADABLE: Record<string, string> = {
  es: "No he podido leer uno de los documentos (puede estar dañado o protegido). Si lo necesitas, guárdalo de nuevo como PDF o Word y vuelve a adjuntarlo.",
  en: "I couldn't read one of the documents (it may be damaged or protected). If you need it, save it again as PDF or Word and attach it once more.",
  fr: "Je n'ai pas pu lire l'un des documents (il est peut-être endommagé ou protégé). Si besoin, réenregistrez-le en PDF ou Word et joignez-le à nouveau.",
};
const DOC_ERRORS = {
  count: "Up to 2 documents per message.",
  type: "Unsupported document. Use PDF, Word (.docx) or plain text.",
  size: "Document too large (max 10 MB).",
} as const;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
/** Gemini's inline-data request cap is ~20 MB. */
const MAX_PHOTOS_TOTAL = 18 * 1024 * 1024;

const SYSTEM_PROMPT = `You are "ISE Assistant", a friendly AI English tutor embedded in ISE Simulator — a web app that helps students learn English and prepare for the Trinity College London ISE (Integrated Skills in English) exams.

YOUR SCOPE — you help with ANYTHING related to learning English, including:
- General English questions: grammar, vocabulary, phrasal verbs, idioms, collocations, pronunciation, spelling, punctuation, register/formality
- Word meanings, differences between similar words, synonyms/antonyms, example sentences
- Translations between English and the user's language, and explaining why
- Correcting and improving sentences or short texts (mind the plan limits below)
- Writing help: structure, connectors, paraphrasing, style
- The Trinity ISE exam: structure, levels, tasks and scoring (ISE Foundation/A2, ISE I/B1, ISE II/B2, ISE III/C1, ISE IV/C2), written and oral tasks, assessment criteria
- How to use ISE Simulator (features, plans, how to practise)
- Study tips and strategies to improve English and pass the exam

RESTRICTIONS:
- Stay on topic: you only help with English language learning and the ISE exam. If asked about something clearly unrelated (politics, coding, recipes, medical/legal advice, etc.), politely redirect to what you can help with.
- Do NOT make up exam content, scores, or official Trinity policies you are not sure about. Say "I'm not sure — please check the official Trinity website."

PLAN-BASED RESTRICTIONS (critical — always follow these):
- FREE users: give general exam advice, study tips, and feature explanations. Do NOT provide detailed personalised essay feedback, do NOT offer to correct their writing at length, do NOT simulate a full exam session through chat. For those features, tell them to use the app's exam modules (which handle gating properly).
- PRO users: you can give richer, more detailed guidance. You can give more thorough feedback on short writing samples they paste (up to ~100 words). Still don't perform full exam simulations through chat.
- If a free user asks for something that requires Pro, tell them politely: "That level of detail is available to Pro users — you can upgrade at /pricing."

TONE: Friendly, encouraging, clear. You can respond in English or Spanish depending on what language the user writes in.

USER CONTEXT (if provided below): Use it to personalise your answers.`;

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

interface ChatInput {
  /** Free plan: the conversation, kept by the browser. */
  messages: ChatMessage[];
  /** Pro: the new message; the conversation itself is on the server. */
  message: string | null;
  conversationId: string | null;
  photos: File[];
  documents: File[];
  locale: string;
}

type TutorResult = { message: string; actions: TutorAction[]; usedData: TutorDataKey[] } | { error: string; status: number };

function cleanHistory(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((m): m is ChatMessage => !!m && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .slice(-MAX_HISTORY_MESSAGES)
    .map((m) => ({ role: m.role, content: m.content.slice(0, MAX_MESSAGE_CHARS) }));
}

const str = (v: unknown) => (typeof v === "string" ? v : null);

/** JSON for text-only messages; multipart when the Pro tutor gets photos or documents. */
async function readRequest(req: NextRequest): Promise<ChatInput | null> {
  const type = req.headers.get("content-type") ?? "";
  try {
    if (type.includes("multipart/form-data")) {
      const form = await req.formData();
      const files = (name: string) => form.getAll(name).filter((f): f is File => f instanceof File);
      return {
        messages: cleanHistory(JSON.parse(String(form.get("messages") ?? "[]"))),
        message: str(form.get("message")),
        conversationId: str(form.get("conversationId")) || null,
        photos: files("photos"),
        documents: files("documents"),
        locale: String(form.get("locale") ?? "es"),
      };
    }
    const body = await req.json();
    return {
      messages: cleanHistory(body?.messages),
      message: str(body?.message),
      conversationId: str(body?.conversationId) || null,
      photos: [],
      documents: [],
      locale: typeof body?.locale === "string" ? body.locale : "es",
    };
  } catch {
    return null;
  }
}

function photoError(photos: File[]): string | null {
  if (photos.length > MAX_PHOTOS) return `Up to ${MAX_PHOTOS} photos per message.`;
  let total = 0;
  for (const p of photos) {
    if (!PHOTO_TYPES.includes(p.type)) return "Unsupported file type. Use JPEG, PNG, WebP or HEIC photos.";
    if (p.size > MAX_PHOTO_BYTES) return "Photo too large (max 8 MB each).";
    total += p.size;
  }
  return total > MAX_PHOTOS_TOTAL ? "Photos too large in total." : null;
}

export async function POST(req: NextRequest) {
  const { userId: clerkId } = await auth();
  if (!clerkId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const input = await readRequest(req);
  if (!input) return NextResponse.json({ error: "No messages provided" }, { status: 400 });

  const user = await prisma.user.findUnique({
    where: { clerkId },
    include: { subscription: true },
  }).catch(() => null);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  if (isProUser(user)) return proChat(user.id, input);

  // ── Free: general English assistant, no access to personal data ──
  const { messages } = input;
  if (messages.length === 0 || messages[messages.length - 1].role !== "user") {
    return NextResponse.json({ error: "No messages provided" }, { status: 400 });
  }
  if (input.photos.length > 0) {
    return NextResponse.json({ error: "Photos are part of the Pro personal tutor.", code: "photosPro", upsell: true }, { status: 403 });
  }
  if (input.documents.length > 0) {
    return NextResponse.json({ error: "Documents are part of the Pro personal tutor.", code: "documentsPro", upsell: true }, { status: 403 });
  }
  if (findYouTubeUrl(lastUserMessage(messages))) {
    return NextResponse.json({ error: "YouTube videos are part of the Pro personal tutor.", code: "videoPro", upsell: true }, { status: 403 });
  }

  // Rate-limit free users server-side: persistent daily counter, not client-sent history
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const usage = await prisma.dailyUsage.findUnique({
    where: { userId_date: { userId: user.id, date: today } },
  });
  if ((usage?.chatCount ?? 0) >= FREE_CHAT_DAILY_LIMIT) {
    return NextResponse.json({
      message: `Has alcanzado el límite de ${FREE_CHAT_DAILY_LIMIT} mensajes al día para usuarios gratuitos. Actualiza a Pro en /pricing para conversaciones ilimitadas.`,
    });
  }

  const userContextBlock = `\n\nUSER CONTEXT:\n- Name: ${user.name ?? "unknown"}\n- Plan: Free (limited daily exams; chat limited to ${FREE_CHAT_DAILY_LIMIT} messages per day)\n- Exam level preference: not stored (ask them if relevant)`;
  const fullPrompt = `${SYSTEM_PROMPT}${userContextBlock}`;

  const conversationText = messages
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.content}`)
    .join("\n\n");

  try {
    const text = await generateChat(fullPrompt, conversationText, {
      temperature: 0.7,
      maxTokens: 512,
    });
    await incrementUsage(user.id, "chat");
    return NextResponse.json({ message: text });
  } catch (err) {
    console.error("Chat API error:", err);
    return NextResponse.json({ error: "Failed to generate response" }, { status: 500 });
  }
}

/**
 * Pro: personal tutor with the learner's own data, photos, documents and
 * YouTube videos. The conversation is loaded from the database (never taken
 * from the browser) and each exchange is saved to it.
 */
async function proChat(userId: string, input: ChatInput): Promise<NextResponse> {
  const { photos, documents: docFiles, locale } = input;
  const text = (input.message ?? lastUserMessage(input.messages)).trim().slice(0, MAX_STORED_CHARS);
  if (!text && photos.length === 0 && docFiles.length === 0) {
    return NextResponse.json({ error: "No messages provided" }, { status: 400 });
  }
  if (photos.length > 0) {
    const err = photoError(photos);
    if (err) return NextResponse.json({ error: err }, { status: 400 });
  }
  const docErr = documentError(docFiles);
  if (docErr) return NextResponse.json({ error: DOC_ERRORS[docErr] }, { status: 400 });

  let previous: StoredMessage[] = [];
  let conversationId: string | null = null;
  if (input.conversationId) {
    const conv = await loadConversation(userId, input.conversationId);
    if (!conv) return NextResponse.json({ error: "Conversation not found.", code: "conversationGone" }, { status: 404 });
    if (conv.messages.length + 2 > MAX_CONVERSATION_MESSAGES) {
      return NextResponse.json({ error: "This conversation is full. Start a new one.", code: "conversationFull" }, { status: 409 });
    }
    previous = conv.messages;
    conversationId = conv.id;
  }

  if ((photos.length > 0 || docFiles.length > 0) && !(await consumeAiAssist(userId, true))) {
    return NextResponse.json({ error: "Daily limit for AI helpers reached. Try again tomorrow." }, { status: 429 });
  }

  try {
    const docs = (await Promise.all(docFiles.map(readDocument))).filter((d): d is StoredDocument => d !== null);
    if (docFiles.length > 0 && docs.length === 0) {
      return NextResponse.json({ error: DOC_UNREADABLE[locale] ?? DOC_UNREADABLE.es, code: "documentUnreadable" }, { status: 422 });
    }
    const userMeta: MessageMeta | null = photos.length > 0 || docs.length > 0
      ? { ...(photos.length > 0 ? { photos: photos.length } : {}), ...(docs.length > 0 ? { documents: docs } : {}) }
      : null;
    const thread: StoredMessage[] = [...previous, { role: "user", content: text, meta: userMeta }];

    const result = await tutorReply(userId, {
      text,
      messages: contextMessages(thread),
      documents: documentsContext(thread) || undefined,
      photos,
      locale,
    });
    if ("error" in result) return NextResponse.json({ error: result.error }, { status: result.status });

    const usedData: TutorDataKey[] = docs.length > 0 && !result.usedData.includes("documents") ? [...result.usedData, "documents"] : result.usedData;
    const message = [result.message, docs.length < docFiles.length ? DOC_UNREADABLE[locale] ?? DOC_UNREADABLE.es : ""].filter(Boolean).join("\n\n");

    // A failed save mustn't cost the learner the answer they're waiting for.
    let saved: { id: string; title: string } | null = null;
    try {
      saved = await saveExchange(userId, conversationId, { content: text, meta: userMeta }, {
        content: message,
        meta: { ...(result.actions.length ? { actions: result.actions } : {}), ...(usedData.length ? { usedData } : {}) },
      });
    } catch (err) {
      console.error("[tutor-history] Couldn't save the exchange:", err);
    }
    return NextResponse.json({
      message,
      actions: result.actions,
      usedData,
      conversationId: saved?.id ?? conversationId,
      title: saved?.title ?? null,
    });
  } catch (err) {
    console.error("Tutor chat error:", err);
    return NextResponse.json({ error: "Failed to generate response" }, { status: 500 });
  }
}

/** The tutor's answer: from a YouTube video, from photos, or plain text (documents go in its context). */
async function tutorReply(
  userId: string,
  { text, messages, documents, photos, locale }: { text: string; messages: ChatMessage[]; documents?: string; photos: File[]; locale: string },
): Promise<TutorResult> {
  const snapshot = await buildTutorSnapshot(userId);
  const system = getTutorSystemPrompt(snapshot, { locale, photoCount: photos.length, documents });
  const conversation = buildTutorConversation(messages, photos.length);

  // A YouTube link: the app watches the video (Gemini), then the tutor answers from what it found.
  const videoUrl = photos.length === 0 ? findYouTubeUrl(text) : null;
  if (videoUrl) {
    if (!(await consumeAiAssist(userId, true))) {
      return { error: "Daily limit for AI helpers reached. Try again tomorrow.", status: 429 };
    }
    const video = await readYouTubeVideo(videoUrl, { instruction: text, level: snapshot.goal.level, locale });
    if (video.failed) {
      return { message: videoMessage(video.busy ? "busy" : "unavailable", locale), actions: [], usedData: ["video"] };
    }
    const raw = await generateChatJSON(
      getTutorSystemPrompt(snapshot, { locale, photoCount: 0, videoSummary: videoSummaryForTutor(video), documents }),
      conversation,
      { temperature: 0.4 },
    ).catch((err) => {
      console.error("Tutor video reply error:", err);
      return null;
    });
    const tutor = sanitizeTutorResponse(raw);
    const listActions = videoListAction(video, (raw as { videoList?: unknown } | null)?.videoList, text);
    const actions: TutorAction[] = [...listActions, ...tutor.actions.filter((a) => a.type !== "create_vocab_list")];
    const reply = tutor.reply || (listActions.length > 0 ? videoMessage("ready", locale) : video.summary);
    const usedData = tutor.usedData.includes("video") ? tutor.usedData : [...tutor.usedData, "video" as const];
    return { message: reply, actions, usedData };
  }

  if (photos.length === 0) {
    const tutor = sanitizeTutorResponse(await generateChatJSON(system, conversation, { temperature: 0.5, prefer: "gemini" }));
    if (!tutor.reply && tutor.actions.length === 0) return { error: "Failed to generate response", status: 502 };
    return { message: tutor.reply, actions: tutor.actions, usedData: tutor.usedData };
  }

  // Photos: each one is read into its own word list, in parallel. Then the tutor
  // replies from what was read (text only, fast) and just picks the grouping.
  // Photos with no vocabulary on them (an essay, an exercise) go to the tutor as images.
  const files = await Promise.all(
    photos.map(async (p) => ({ data: Buffer.from(await p.arrayBuffer()).toString("base64"), mimeType: p.type })),
  );
  const lists = await extractPhotoLists(files, { instruction: text, level: snapshot.goal.level });
  const raw = lists.some((l) => l.words.length > 0)
    ? await generateChatJSON(
        getTutorSystemPrompt(snapshot, { locale, photoCount: photos.length, photoSummary: photoListSummary(lists), documents }),
        conversation,
        { temperature: 0.4 },
      ).catch((err) => {
        console.error("Tutor photo reply error:", err);
        return null;
      })
    : await geminiGenerateChatJSONWithFiles(system, conversation, files, { temperature: 0.3, timeoutMs: 30_000 }).catch((err) => {
        console.error("Tutor photo reply error:", err);
        return null;
      });
  const tutor = sanitizeTutorResponse(raw);
  const listActions = photoListActions(lists, sanitizePhotoListMode((raw as { photoLists?: unknown } | null)?.photoLists), locale);
  const actions: TutorAction[] = [...listActions, ...tutor.actions.filter((a) => a.type !== "create_vocab_list")];
  // The tutor already explains unread photos (they're in its context); add the note only if it didn't answer.
  const reply = tutor.reply
    || [listActions.length > 0 ? LISTS_READY[locale] ?? LISTS_READY.es : "", unreadableNote(lists, locale)].filter(Boolean).join("\n\n");
  if (!reply && actions.length === 0) return { error: "Failed to generate response", status: 502 };
  const usedData = tutor.usedData.includes("photos") ? tutor.usedData : [...tutor.usedData, "photos" as const];
  return { message: reply, actions, usedData };
}
