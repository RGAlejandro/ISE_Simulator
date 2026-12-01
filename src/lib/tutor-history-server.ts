import { prisma } from "@/lib/prisma";
import {
  MAX_CONVERSATIONS, MAX_CONVERSATION_MESSAGES, MAX_STORED_CHARS,
  conversationTitle, historyCutoff, isResumable, parseMeta, toClientMessage,
  type ClientMessage, type MessageMeta, type StoredMessage,
} from "@/lib/tutor-history";

export interface ConversationSummary {
  id: string;
  title: string;
  updatedAt: string;
}

/** The learner's conversations still within the retention period, newest first. */
export async function listConversations(userId: string, now = new Date()): Promise<ConversationSummary[]> {
  const rows = await prisma.tutorConversation.findMany({
    where: { userId, updatedAt: { gte: historyCutoff(now) } },
    orderBy: { updatedAt: "desc" },
    take: MAX_CONVERSATIONS,
    select: { id: true, title: true, updatedAt: true },
  });
  return rows.map((r) => ({ id: r.id, title: r.title, updatedAt: r.updatedAt.toISOString() }));
}

/** One conversation of this learner with its messages (oldest first), or null if it isn't theirs or has expired. */
export async function loadConversation(userId: string, id: string, now = new Date()): Promise<{ id: string; title: string; messages: StoredMessage[] } | null> {
  const conv = await prisma.tutorConversation.findFirst({
    where: { id, userId, updatedAt: { gte: historyCutoff(now) } },
    select: {
      id: true,
      title: true,
      messages: { orderBy: { createdAt: "asc" }, take: MAX_CONVERSATION_MESSAGES, select: { role: true, content: true, meta: true } },
    },
  });
  if (!conv) return null;
  return {
    id: conv.id,
    title: conv.title,
    messages: conv.messages.map((m) => ({ role: m.role === "assistant" ? "assistant" : "user", content: m.content, meta: parseMeta(m.meta) })),
  };
}

/**
 * What the chat page opens with: the conversation asked for, or else the
 * latest one if it's recent (so leaving the chat doesn't lose the thread).
 */
export async function openingConversation(
  userId: string,
  { requested, fresh }: { requested?: string; fresh?: boolean },
  now = new Date(),
): Promise<{ id: string; messages: ClientMessage[] } | null> {
  if (fresh) return null;
  let id = requested;
  if (!id) {
    const latest = await prisma.tutorConversation.findFirst({
      where: { userId },
      orderBy: { updatedAt: "desc" },
      select: { id: true, updatedAt: true },
    });
    if (!latest || !isResumable(latest.updatedAt, now)) return null;
    id = latest.id;
  }
  const conv = await loadConversation(userId, id, now);
  return conv ? { id: conv.id, messages: conv.messages.map(toClientMessage) } : null;
}

const asJson = (meta: MessageMeta | null) => (meta ? JSON.parse(JSON.stringify(meta)) : undefined);

/**
 * Save one exchange (the student's message and the tutor's reply). Without a
 * conversation it starts one, sweeping expired conversations and keeping each
 * learner under MAX_CONVERSATIONS. Returns the conversation id and title.
 */
export async function saveExchange(
  userId: string,
  conversationId: string | null,
  user: { content: string; meta: MessageMeta | null },
  reply: { content: string; meta: MessageMeta | null },
  now = new Date(),
): Promise<{ id: string; title: string }> {
  // Explicit times keep the pair in order (both would otherwise get the same millisecond).
  const messages = [
    { role: "user", content: user.content.slice(0, MAX_STORED_CHARS), meta: asJson(user.meta), createdAt: now },
    { role: "assistant", content: reply.content, meta: asJson(reply.meta), createdAt: new Date(now.getTime() + 1) },
  ];
  if (conversationId) {
    const conv = await prisma.tutorConversation.update({
      where: { id: conversationId, userId },
      data: { updatedAt: now, messages: { create: messages } },
      select: { id: true, title: true },
    });
    return conv;
  }

  // No scheduled jobs: every new conversation clears what has expired, for everyone.
  await prisma.tutorConversation.deleteMany({ where: { updatedAt: { lt: historyCutoff(now) } } });
  const keep = await prisma.tutorConversation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    skip: MAX_CONVERSATIONS - 1,
    select: { id: true },
  });
  if (keep.length) await prisma.tutorConversation.deleteMany({ where: { id: { in: keep.map((c) => c.id) } } });

  return prisma.tutorConversation.create({
    data: {
      userId,
      title: conversationTitle(user.content, user.meta?.documents?.map((d) => d.name)),
      messages: { create: messages },
    },
    select: { id: true, title: true },
  });
}

/** Delete one of the learner's conversations. False if it wasn't theirs. */
export async function deleteConversation(userId: string, id: string): Promise<boolean> {
  const { count } = await prisma.tutorConversation.deleteMany({ where: { id, userId } });
  return count > 0;
}

/** How many messages a conversation has (to stop it at MAX_CONVERSATION_MESSAGES). */
export async function conversationSize(conversationId: string): Promise<number> {
  return prisma.tutorMessage.count({ where: { conversationId } });
}
