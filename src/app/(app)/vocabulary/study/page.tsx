import { redirect, notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/user";
import { parseListIds } from "@/lib/vocab-study";
import { loadStudyDeck } from "@/lib/vocab-study-server";
import { StudyClient } from "./[listId]/study-client";

/** Several saved lists in one session: /vocabulary/study?lists=id1,id2,unfiled */
export default async function StudyListsPage({ searchParams }: { searchParams: Promise<{ lists?: string | string[] }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");

  const ids = parseListIds((await searchParams).lists);
  if (ids.length === 0) redirect("/vocabulary/saved");

  const deck = await loadStudyDeck(user.id, ids);
  if (!deck) notFound();
  if (deck.cards.length === 0) redirect("/vocabulary/saved");

  return <StudyClient lists={deck.lists} cards={deck.cards} extraWords={deck.extraWords} />;
}
