import { NextResponse } from "next/server";
import { getCurrentUser, isProUser } from "@/lib/user";
import { toClientMessage } from "@/lib/tutor-history";
import { deleteConversation, loadConversation } from "@/lib/tutor-history-server";

/** One saved conversation, to reopen it (documents by name only). Only its owner can read it. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isProUser(user)) return NextResponse.json({ error: "Chat history is part of Pro.", code: "historyPro" }, { status: 403 });
  const { id } = await params;
  const conv = await loadConversation(user.id, id);
  if (!conv) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ id: conv.id, title: conv.title, messages: conv.messages.map(toClientMessage) });
}

/** Delete one of the learner's own conversations (any plan: it's their data). */
export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { id } = await params;
  if (!(await deleteConversation(user.id, id))) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}
