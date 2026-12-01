import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/user";
import { loadStudyDeck } from "@/lib/vocab-study-server";
import { StudyClient } from "./study-client";

export default async function StudyListPage({ params }: { params: Promise<{ listId: string }> }) {
  const { listId } = await params;
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const deck = await loadStudyDeck(user.id, [listId]);
  if (!deck) notFound();
  if (deck.cards.length === 0) redirect("/vocabulary/saved");

  return <StudyClient lists={deck.lists} cards={deck.cards} extraWords={deck.extraWords} />;
}
