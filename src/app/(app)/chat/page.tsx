import { redirect } from "next/navigation";
import { getCurrentUser, isProUser } from "@/lib/user";
import { listConversations, openingConversation } from "@/lib/tutor-history-server";
import { ChatClient } from "./chat-client";

export const metadata = {
  title: "Chat — ISE Simulator",
  description: "Your English tutor: grammar, vocabulary, exam tips and, with Pro, advice based on your own results.",
};

export default async function ChatPage({ searchParams }: { searchParams: Promise<{ photos?: string; c?: string; new?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const params = await searchParams;
  const isPro = isProUser(user);
  const startWithPhotos = isPro && params.photos === "1";

  // Pro: saved conversations, and the one to open (?c=…, or the latest if it's recent).
  const [conversations, opening] = isPro
    ? await Promise.all([
        listConversations(user.id),
        openingConversation(user.id, { requested: params.c, fresh: params.new === "1" || startWithPhotos }),
      ])
    : [[], null];

  return (
    <ChatClient
      isPro={isPro}
      firstName={user.name?.split(/\s+/)[0] ?? null}
      startWithPhotos={startWithPhotos}
      conversations={conversations}
      initialConversation={opening}
    />
  );
}
