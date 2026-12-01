/**
 * Tutor chat history — pure helpers.
 * Pro: conversations live in the database for HISTORY_DAYS after their last
 * message, and the server builds the AI's context from them (the browser no
 * longer sends the history, so it can't be forged). Free: the current
 * conversation is kept in the browser for FREE_KEEP_HOURS.
 * Photos are never stored (only how many there were); documents keep their
 * extracted text, so the tutor can still use them later in the conversation.
 */
import { TUTOR_DATA_KEYS, type TutorAction, type TutorDataKey } from "@/lib/tutor";

export const HISTORY_DAYS = 90;
export const MAX_CONVERSATIONS = 50;
export const MAX_CONVERSATION_MESSAGES = 200;
/** Messages the AI sees (the cost per message doesn't grow with the conversation). */
export const CONTEXT_MESSAGES = 20;
/** Each message as the AI sees it. */
export const CONTEXT_MESSAGE_CHARS = 2000;
/** A student message as stored. */
export const MAX_STORED_CHARS = 8000;
/** Text of all documents the AI sees in one reply. */
export const DOCUMENTS_CONTEXT_CHARS = 40_000;
/** The tutor reopens the last conversation if it's this recent (Free keeps it this long). */
export const RESUME_HOURS = 24;
export const FREE_KEEP_HOURS = 24;
export const MAX_TITLE_CHARS = 60;

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export interface StoredDocument {
  name: string;
  /** Extracted text (only on the server, never sent back to the browser). */
  text: string;
  /** The document was longer than what was kept. */
  truncated?: boolean;
}

/** What a message carries besides its text. */
export interface MessageMeta {
  actions?: TutorAction[];
  usedData?: TutorDataKey[];
  photos?: number;
  documents?: StoredDocument[];
}

export interface StoredMessage {
  role: "user" | "assistant";
  content: string;
  meta: MessageMeta | null;
}

/** A message as the browser shows it: documents by name only. */
export interface ClientMessage {
  role: "user" | "assistant";
  content: string;
  actions?: TutorAction[];
  usedData?: TutorDataKey[];
  photoCount?: number;
  documents?: string[];
}

export const historyCutoff = (now = new Date()) => new Date(now.getTime() - HISTORY_DAYS * DAY_MS);

/** Whether a conversation is recent enough to reopen on its own. */
export function isResumable(updatedAt: Date, now = new Date()): boolean {
  return now.getTime() - updatedAt.getTime() < RESUME_HOURS * HOUR_MS;
}

/** A readable title from the first message (or the first document's name). */
export function conversationTitle(text: string, documents: readonly string[] = []): string {
  const line = text.replace(/\s+/g, " ").trim() || documents[0] || "";
  if (!line) return "…";
  return line.length > MAX_TITLE_CHARS ? `${line.slice(0, MAX_TITLE_CHARS - 1).trimEnd()}…` : line;
}

/** Read a message's meta back from the database, keeping only well-formed fields. */
export function parseMeta(raw: unknown): MessageMeta | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const meta: MessageMeta = {};
  // Actions were validated when they were proposed; keep the ones that still look like actions.
  if (Array.isArray(r.actions)) {
    const actions = r.actions.filter((a): a is TutorAction => !!a && typeof a === "object" && typeof (a as { type?: unknown }).type === "string");
    if (actions.length) meta.actions = actions;
  }
  if (Array.isArray(r.usedData)) {
    const used = r.usedData.filter((k): k is TutorDataKey => typeof k === "string" && (TUTOR_DATA_KEYS as readonly string[]).includes(k));
    if (used.length) meta.usedData = used;
  }
  if (typeof r.photos === "number" && r.photos > 0) meta.photos = Math.floor(r.photos);
  if (Array.isArray(r.documents)) {
    const docs = r.documents
      .filter((d): d is StoredDocument => !!d && typeof d === "object" && typeof (d as StoredDocument).name === "string" && typeof (d as StoredDocument).text === "string")
      .map((d) => ({ name: d.name, text: d.text, ...(d.truncated ? { truncated: true } : {}) }));
    if (docs.length) meta.documents = docs;
  }
  return Object.keys(meta).length ? meta : null;
}

/** What the browser gets: no document text. */
export function toClientMessage(m: StoredMessage): ClientMessage {
  const out: ClientMessage = { role: m.role, content: m.content };
  if (m.meta?.actions?.length) out.actions = m.meta.actions;
  if (m.meta?.usedData?.length) out.usedData = m.meta.usedData;
  if (m.meta?.photos) out.photoCount = m.meta.photos;
  if (m.meta?.documents?.length) out.documents = m.meta.documents.map((d) => d.name);
  return out;
}

/**
 * The last CONTEXT_MESSAGES messages as the AI reads them, each capped, with a
 * note where photos or documents were attached.
 */
export function contextMessages(messages: readonly StoredMessage[]): { role: "user" | "assistant"; content: string }[] {
  return messages.slice(-CONTEXT_MESSAGES).map((m) => {
    const notes: string[] = [];
    if (m.meta?.photos) notes.push(`[${m.meta.photos} photo(s) attached]`);
    if (m.meta?.documents?.length) notes.push(`[Attached: ${m.meta.documents.map((d) => d.name).join(", ")}]`);
    const content = m.content.slice(0, CONTEXT_MESSAGE_CHARS);
    return { role: m.role, content: notes.length ? `${content}\n${notes.join(" ")}` : content };
  });
}

/**
 * The documents shared in the conversation for the AI, newest first, until
 * the budget runs out (a document that doesn't fit whole is cut).
 */
export function documentsContext(messages: readonly StoredMessage[], budget = DOCUMENTS_CONTEXT_CHARS): string {
  const docs = messages.flatMap((m) => m.meta?.documents ?? []).reverse();
  const parts: string[] = [];
  let left = budget;
  for (const d of docs) {
    if (left <= 0) break;
    const cut = d.text.length > left;
    const text = cut ? d.text.slice(0, left) : d.text;
    left -= text.length;
    const note = cut || d.truncated ? " (only the first part — the rest was too long)" : "";
    parts.push(`<document name="${d.name.replace(/"/g, "'")}"${note ? ` note="${note.trim()}"` : ""}>\n${text.replace(/<\/?document\b[^>]*>/gi, "")}\n</document>`);
  }
  return parts.join("\n\n");
}

// ── Free plan: the current conversation, in the browser ─────────────────────

export interface FreeChatState {
  savedAt: number;
  messages: { role: "user" | "assistant"; content: string }[];
}

/** The saved Free conversation if it's still fresh and well-formed, else null. */
export function restoreFreeChat(raw: string | null, now = Date.now()): FreeChatState["messages"] | null {
  if (!raw) return null;
  try {
    const state = JSON.parse(raw) as FreeChatState;
    if (typeof state?.savedAt !== "number" || now - state.savedAt > FREE_KEEP_HOURS * HOUR_MS) return null;
    if (!Array.isArray(state.messages)) return null;
    const messages = state.messages.filter(
      (m) => !!m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string",
    );
    return messages.length ? messages.slice(-MAX_CONVERSATION_MESSAGES) : null;
  } catch {
    return null;
  }
}
