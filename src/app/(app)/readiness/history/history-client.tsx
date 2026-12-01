"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/components/i18n/language-provider";
import { NotebookHeader, NotebookPage, Section } from "@/components/notebook/notebook";
import { ProgressTabs } from "@/components/readiness/progress-tabs";
import { ActivitySummary } from "@/components/progress/activity-summary";
import { ExamListRow, LEVEL_SHORT } from "@/components/progress/exam-list-row";
import {
  HISTORY_LEVELS,
  HISTORY_PATH,
  HISTORY_STATUSES,
  HISTORY_TYPES,
  hasHistoryFilters,
  historyHref,
  type ExamRow,
  type HistoryFilters,
  type HistoryLevel,
  type HistoryStatus,
} from "@/lib/history";
import type { ActivityStats, ExamHistory } from "@/lib/history-server";
import { cn } from "@/lib/utils";

const eyebrow = "block text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-soft";
const selectCls = "h-9 rounded-md border border-rule bg-paper px-2.5 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-marker";
const chip = (active: boolean) => cn(
  "rounded-md border px-3 py-1.5 text-sm transition-colors",
  active ? "border-ink bg-ink text-paper" : "border-rule text-ink hover:border-ink",
);
const rowKey = (e: { id: string; type: string }) => `${e.type}-${e.id}`;

interface Props {
  stats: ActivityStats;
  exams: ExamHistory;
  filters: HistoryFilters;
  isPro: boolean;
}

export function HistoryClient({ stats, exams, filters, isPro }: Props) {
  const router = useRouter();
  const { dict, t } = useI18n();
  const h = dict.history;
  const ex = dict.dashboard.exam;
  // Removed rows disappear at once; the list itself always comes from the server.
  const [hidden, setHidden] = useState<string[]>([]);
  const [pending, setPending] = useState<ExamRow | null>(null);
  const items = exams.items.filter((e) => !hidden.includes(rowKey(e)));
  const filtered = hasHistoryFilters(filters);
  const nothingYet = exams.all === 0 && stats.streak === 0 && stats.activity14.every((b) => b.count === 0);

  const typeLabel = { all: h.filters.all, written: ex.written, reading: ex.reading, oral: ex.oral };
  const statusLabel: Record<HistoryStatus, string> = { all: h.filters.allStatuses, IN_PROGRESS: ex.inProgress, COMPLETED: h.status.completed, EVALUATED: ex.evaluated };

  const confirmHide = async () => {
    if (!pending) return;
    const target = pending;
    setPending(null);
    setHidden((prev) => [...prev, rowKey(target)]);
    try {
      const res = await fetch("/api/exams/hide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: target.id, type: target.type }),
      });
      if (!res.ok) throw new Error();
      router.refresh();
    } catch {
      setHidden((prev) => prev.filter((k) => k !== rowKey(target)));
    }
  };

  return (
    <div className="flex-1 bg-paper">
      <Dialog open={pending !== null} onOpenChange={(open) => { if (!open) setPending(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{h.remove.title}</DialogTitle>
            <DialogDescription>{h.remove.body}</DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setPending(null)}>{h.remove.cancel}</Button>
            <Button variant="destructive" onClick={confirmHide}>{h.remove.confirm}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <NotebookPage className="pb-16">
        <ProgressTabs active="history" />
        <NotebookHeader
          title={<>{h.title} <span className="marker-underline italic">{h.titleAccent}</span></>}
          subtitle={h.subtitle}
        />

        {nothingYet ? (
          <div className="max-w-2xl space-y-3">
            <p className="font-display text-xl font-semibold text-ink">{h.emptyTitle}</p>
            <p className="text-[15px] leading-relaxed text-ink-soft">{h.emptyBody}</p>
            <Button asChild>
              <Link href="/practice">{h.start}</Link>
            </Button>
          </div>
        ) : (
          <>
            <Section n={1} title={dict.dashboard.nb.activity}>
              <ActivitySummary stats={stats} />
            </Section>

            <Section n={2} title={h.examsTitle} eyebrow={t("history.total", { n: exams.all })}>
              <div className="mb-5 flex flex-wrap items-end gap-x-6 gap-y-3">
                <div className="space-y-1">
                  <span className={eyebrow}>{h.filters.type}</span>
                  <div className="flex flex-wrap gap-1.5">
                    {HISTORY_TYPES.map((ty) => (
                      <Link key={ty} href={historyHref(filters, { type: ty })} aria-current={filters.type === ty ? "true" : undefined} className={chip(filters.type === ty)}>
                        {typeLabel[ty]}
                      </Link>
                    ))}
                  </div>
                </div>
                <label className="space-y-1">
                  <span className={eyebrow}>{h.filters.level}</span>
                  <select
                    value={filters.level}
                    onChange={(e) => router.push(historyHref(filters, { level: e.target.value as HistoryLevel }))}
                    className={selectCls}
                  >
                    {HISTORY_LEVELS.map((l) => <option key={l} value={l}>{l === "all" ? h.filters.allLevels : LEVEL_SHORT[l]}</option>)}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className={eyebrow}>{h.filters.status}</span>
                  <select
                    value={filters.status}
                    onChange={(e) => router.push(historyHref(filters, { status: e.target.value as HistoryStatus }))}
                    className={selectCls}
                  >
                    {HISTORY_STATUSES.map((st) => <option key={st} value={st}>{statusLabel[st]}</option>)}
                  </select>
                </label>
                {filtered && (
                  <Link href={HISTORY_PATH} className="pb-2 text-sm font-medium text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-marker">
                    {h.filters.clear}
                  </Link>
                )}
              </div>

              {items.length === 0 ? (
                <div className="space-y-3 border-y border-rule py-8 text-center">
                  <p className="text-sm text-ink-soft">{filtered ? h.noMatch : h.noExams}</p>
                  {!filtered && (
                    <Button asChild size="sm">
                      <Link href="/practice">{h.start}</Link>
                    </Button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-rule border-y border-rule">
                  {items.map((exam) => (
                    <ExamListRow key={rowKey(exam)} exam={exam} isPro={isPro} onDelete={setPending} />
                  ))}
                </div>
              )}

              {exams.totalPages > 1 && (
                <nav className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm" aria-label={h.pages}>
                  <span className="text-xs tabular-nums text-ink-soft">{t("history.showing", { from: exams.from, to: exams.to, total: exams.total })}</span>
                  <span className="flex items-center gap-5">
                    <PageLink href={exams.page > 1 ? historyHref(filters, { page: exams.page - 1 }) : null}>
                      <ArrowLeft className="h-3.5 w-3.5" aria-hidden /> {h.prev}
                    </PageLink>
                    <span className="tabular-nums text-ink-soft">{exams.page} / {exams.totalPages}</span>
                    <PageLink href={exams.page < exams.totalPages ? historyHref(filters, { page: exams.page + 1 }) : null}>
                      {h.next} <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                    </PageLink>
                  </span>
                </nav>
              )}
            </Section>
          </>
        )}
      </NotebookPage>
    </div>
  );
}

function PageLink({ href, children }: { href: string | null; children: React.ReactNode }) {
  const cls = "inline-flex items-center gap-1 font-medium";
  if (!href) return <span aria-disabled className={cn(cls, "text-ink-soft/50")}>{children}</span>;
  return <Link href={href} className={cn(cls, "text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-marker")}>{children}</Link>;
}
