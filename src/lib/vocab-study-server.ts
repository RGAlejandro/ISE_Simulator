import { prisma } from "@/lib/prisma";
import { UNFILED } from "@/lib/vocab-study";
import type { CefrBand } from "@/lib/prompts/vocabulary";
import type { VocabCard } from "@/types";

export interface StudyDeck {
  /** The lists in the session; the unfiled words come as { name: "", emoji: "🔖" }. */
  lists: { name: string; emoji: string }[];
  cards: (VocabCard & { id: string; level: CefrBand })[];
  /** The learner's other saved words: wrong options for the quiz when the deck is short. */
  extraWords: { english: string; translation: string; partOfSpeech: string }[];
}

/**
 * The words of one or more of the learner's lists, ready to study. Lists that
 * aren't theirs are ignored; null when none of the ids is theirs.
 */
export async function loadStudyDeck(userId: string, ids: readonly string[]): Promise<StudyDeck | null> {
  const withUnfiled = ids.includes(UNFILED);
  const listIds = ids.filter((id) => id !== UNFILED);
  const lists = listIds.length
    ? await prisma.vocabularyList.findMany({ where: { userId, id: { in: listIds } }, select: { id: true, name: true, emoji: true } })
    : [];
  if (lists.length === 0 && !withUnfiled) return null;

  // In the order they were picked.
  const ordered = listIds.map((id) => lists.find((l) => l.id === id)).filter((l): l is (typeof lists)[number] => !!l);
  const owned = ordered.map((l) => l.id);
  const inDeck = [
    ...(owned.length ? [{ listId: { in: owned } }] : []),
    ...(withUnfiled ? [{ listId: null }] : []),
  ];

  // Everything else (spelled out: in SQL, NOT (listId IN …) would also drop the unfiled words).
  const outside = withUnfiled
    ? { listId: owned.length ? { not: null, notIn: owned } : { not: null } }
    : { OR: [{ listId: null }, { listId: { notIn: owned } }] };

  const [words, others] = await Promise.all([
    prisma.savedWord.findMany({ where: { userId, OR: inDeck }, orderBy: { createdAt: "asc" } }),
    prisma.savedWord.findMany({
      where: { userId, ...outside },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: { english: true, spanish: true, partOfSpeech: true },
    }),
  ]);

  return {
    lists: [...ordered.map((l) => ({ name: l.name, emoji: l.emoji })), ...(withUnfiled ? [{ name: "", emoji: "🔖" }] : [])],
    cards: words.map((w) => ({
      id: w.id,
      english: w.english,
      translation: w.spanish,
      example: w.example,
      partOfSpeech: w.partOfSpeech ?? "word",
      level: (w.level as CefrBand) ?? "B1",
    })),
    extraWords: others.map((w) => ({ english: w.english, translation: w.spanish, partOfSpeech: w.partOfSpeech ?? "word" })),
  };
}
