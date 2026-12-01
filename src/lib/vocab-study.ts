/**
 * Studying several saved lists in one session — pure helpers.
 * The chosen lists travel in the address: /vocabulary/study?lists=id1,id2,unfiled
 */

/** Stands for the saved words that aren't in any list. */
export const UNFILED = "unfiled";
/** Lists one session can mix. */
export const MAX_STUDY_LISTS = 20;

const ID_RE = /^[a-z0-9]{8,40}$/i;

/** The list ids in `?lists=`, valid and without repeats ("unfiled" included). */
export function parseListIds(raw: string | string[] | undefined): string[] {
  const parts = (Array.isArray(raw) ? raw.join(",") : raw ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const ids = parts.filter((id) => id === UNFILED || ID_RE.test(id));
  return [...new Set(ids)].slice(0, MAX_STUDY_LISTS);
}

/** Where to study these lists: one list keeps its own page. */
export function studyHref(ids: readonly string[]): string {
  const unique = [...new Set(ids)];
  if (unique.length === 1 && unique[0] !== UNFILED) return `/vocabulary/study/${unique[0]}`;
  return `/vocabulary/study?lists=${unique.map(encodeURIComponent).join(",")}`;
}

/** A short name for the session: "Environment · Lifestyles", or the first two and "+N". */
export function deckTitle(names: readonly string[], max = 3): string {
  if (names.length <= max) return names.join(" · ");
  return `${names.slice(0, max - 1).join(" · ")} · +${names.length - (max - 1)}`;
}
