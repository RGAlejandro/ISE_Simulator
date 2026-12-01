import { NextResponse } from "next/server";
import { getCurrentUser, isProUser } from "@/lib/user";
import { listConversations } from "@/lib/tutor-history-server";

/** The Pro learner's saved tutor conversations, newest first. */
export async function GET() {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isProUser(user)) return NextResponse.json({ error: "Chat history is part of Pro.", code: "historyPro" }, { status: 403 });
  return NextResponse.json({ conversations: await listConversations(user.id) });
}
