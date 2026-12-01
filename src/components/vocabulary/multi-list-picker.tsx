"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/components/i18n/language-provider";
import { UNFILED, studyHref } from "@/lib/vocab-study";
import { cn } from "@/lib/utils";
import type { VocabularyListData } from "@/types";

/** The last lists picked, so the next session starts from them. */
const LAST_PICK_KEY = "ise-study-lists";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lists: VocabularyListData[];
  /** Saved words in no list (0 hides the option). */
  unfiledCount?: number;
}

function lastPick(valid: Set<string>): string[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(LAST_PICK_KEY) ?? "[]");
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === "string" && valid.has(id)) : [];
  } catch {
    return [];
  }
}

/**
 * Pick several saved lists (and the unfiled words) and study them together
 * in one session, with any of the usual modes. Mount it when it opens
 * (`{open && <MultiListPicker … />}`): it starts from the last lists picked.
 */
export function MultiListPicker({ open, onOpenChange, lists, unfiledCount = 0 }: Props) {
  const { dict, t } = useI18n();
  const m = dict.vocab.multiStudy;
  const router = useRouter();
  const options = [
    ...lists.filter((l) => l.wordCount > 0).map((l) => ({ id: l.id, emoji: l.emoji, name: l.name, count: l.wordCount })),
    ...(unfiledCount > 0 ? [{ id: UNFILED, emoji: "🔖", name: m.unfiled, count: unfiledCount }] : []),
  ];
  const [picked, setPicked] = useState<Set<string>>(() => new Set(lastPick(new Set(options.map((o) => o.id)))));
  const [going, setGoing] = useState(false);

  const toggle = (id: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const chosen = options.filter((o) => picked.has(o.id));
  const words = chosen.reduce((n, o) => n + o.count, 0);

  const start = () => {
    if (chosen.length === 0) return;
    const ids = chosen.map((o) => o.id);
    try {
      window.localStorage.setItem(LAST_PICK_KEY, JSON.stringify(ids));
    } catch {
      /* storage unavailable */
    }
    setGoing(true);
    router.push(studyHref(ids));
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md gap-4 p-5">
        <DialogHeader>
          <DialogTitle className="font-display">{m.title}</DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">{m.hint}</DialogDescription>
        </DialogHeader>

        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-500">{t("vocab.multiStudy.selected", { n: chosen.length, total: options.length })}</span>
          <span className="flex gap-1">
            <button type="button" onClick={() => setPicked(new Set(options.map((o) => o.id)))} className="rounded-md px-2 py-1 font-medium text-amber-700 hover:bg-amber-50 dark:text-amber-300 dark:hover:bg-amber-950/40">
              {m.all}
            </button>
            <button type="button" onClick={() => setPicked(new Set())} className="rounded-md px-2 py-1 font-medium text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800">
              {m.none}
            </button>
          </span>
        </div>

        <ul className="-mx-1 max-h-[50vh] space-y-1.5 overflow-y-auto px-1" role="group" aria-label={m.title}>
          {options.map((o) => {
            const on = picked.has(o.id);
            return (
              <li key={o.id}>
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={on}
                  onClick={() => toggle(o.id)}
                  className={cn(
                    "flex w-full items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition-colors",
                    on
                      ? "border-amber-400 bg-amber-50/70 dark:border-amber-600 dark:bg-amber-950/30"
                      : "border-zinc-200 bg-white hover:border-zinc-300 dark:border-zinc-700 dark:bg-zinc-900 dark:hover:border-zinc-600",
                  )}
                >
                  <span
                    aria-hidden
                    className={cn(
                      "flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-2 transition-colors",
                      on ? "border-amber-500 bg-amber-500 text-white" : "border-zinc-300 dark:border-zinc-600",
                    )}
                  >
                    {on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
                  </span>
                  <span className="text-lg">{o.emoji}</span>
                  <span className="min-w-0 flex-1 truncate text-sm font-semibold text-zinc-900 dark:text-zinc-100">{o.name}</span>
                  <span className="shrink-0 text-xs tabular-nums text-zinc-500">{t("vocab.multiStudy.words", { n: o.count })}</span>
                </button>
              </li>
            );
          })}
        </ul>

        <Button onClick={start} disabled={chosen.length === 0 || going} size="lg" className="w-full gap-2">
          {chosen.length === 0 ? m.pickOne : t("vocab.multiStudy.start", { n: words })}
          {chosen.length > 0 && <ArrowRight className="h-4 w-4" />}
        </Button>
      </DialogContent>
    </Dialog>
  );
}
