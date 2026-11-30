/**
 * "Another round" for the daily review: once today's session is done the
 * learner can keep going, a few new words at a time (Duolingo-style), mixed
 * with a quick pass over recent ones. Pure helpers; the route does the DB work.
 */
import { EXAM_LEVELS } from "@/lib/constants";
import type { CefrBand, VocabCategory } from "@/lib/prompts/vocabulary";
import { nextReview } from "@/lib/srs";

/** New words per extra round. */
export const EXTRA_NEW = 5;
/** Known words practised alongside them. */
export const EXTRA_REVIEW = 5;
/** Recent learning words the practice picks from, at random so rounds vary. */
export const REINFORCE_POOL = 30;
/** Words answered less than this long ago (the previous round) sit the next one out. */
export const REINFORCE_GAP_MS = 10 * 60 * 1000;

type Rng = () => number;

/**
 * What one answer does to a word. Reviewing a word before it's due (in an
 * extra round) never promotes it: the spacing is what makes it stick, so a
 * right answer leaves the box and the date as they were. A wrong one still
 * sends it back to box 1, as in any review.
 */
export function reviewOutcome(
  word: { srsBox: number; dueAt: Date },
  correct: boolean,
  now = new Date(),
): { box: number; dueAt: Date; early: boolean } {
  const early = word.srsBox > 0 && word.dueAt.getTime() > now.getTime();
  if (early && correct) return { box: word.srsBox, dueAt: word.dueAt, early };
  return { ...nextReview(word.srsBox, correct, now), early };
}

/** Up to `n` items at random, no repeats. */
export function pickRandom<T>(items: readonly T[], n: number, rng: Rng = Math.random): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (out.length < n && pool.length > 0) {
    const i = Math.min(pool.length - 1, Math.floor(rng() * pool.length));
    out.push(pool.splice(i, 1)[0]);
  }
  return out;
}

/** Known and new words take turns, so a round never opens with five new words in a row. */
export function interleave<T>(known: readonly T[], fresh: readonly T[]): T[] {
  const out: T[] = [];
  for (let i = 0; i < Math.max(known.length, fresh.length); i++) {
    if (i < known.length) out.push(known[i]);
    if (i < fresh.length) out.push(fresh[i]);
  }
  return out;
}

const ROUND_CATEGORIES: readonly VocabCategory[] = ["words", "phrasal_verbs", "words", "idioms"];

/** Generated words change from round to round: words, phrasal verbs, words, idioms… */
export function categoryForRound(round: number): VocabCategory {
  const i = Number.isInteger(round) && round > 0 ? round % ROUND_CATEGORIES.length : 0;
  return ROUND_CATEGORIES[i];
}

/** CEFR band of an ISE level (ISE III → C1); B2 when no level is set. */
export function cefrForExamLevel(level: string | null | undefined): CefrBand {
  return EXAM_LEVELS.find((l) => l.value === level)?.cefr ?? "B2";
}

export interface NewWordCard {
  english: string;
  translation: string;
  example: string;
  partOfSpeech: string | null;
}

const MAX_WORD_LENGTH = 60;
const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Valid cards from the model's answer, skipping words already saved (in any case) and repeats. */
export function cleanGeneratedCards(raw: unknown, existing: Iterable<string>, max = EXTRA_NEW): NewWordCard[] {
  const cards = (raw as { cards?: unknown } | null)?.cards;
  if (!Array.isArray(cards)) return [];
  const seen = new Set(Array.from(existing, (w) => w.trim().toLowerCase()));
  const out: NewWordCard[] = [];
  for (const c of cards) {
    if (out.length >= max) break;
    if (typeof c !== "object" || c === null) continue;
    const r = c as Record<string, unknown>;
    const english = text(r.english);
    const translation = text(r.translation);
    const example = text(r.example);
    if (!english || !translation || !example || english.length > MAX_WORD_LENGTH) continue;
    if (seen.has(english.toLowerCase())) continue;
    seen.add(english.toLowerCase());
    out.push({ english, translation, example, partOfSpeech: text(r.partOfSpeech) || null });
  }
  return out;
}
