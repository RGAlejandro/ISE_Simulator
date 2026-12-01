"use client";

import { useI18n } from "@/components/i18n/language-provider";
import { Sparkline } from "@/components/admin/sparkline";
import { Ledger, LedgerRow } from "@/components/notebook/notebook";
import { BAND_KEY, scoreBand } from "@/components/progress/exam-list-row";
import type { ActivityStats } from "@/lib/history-server";

/** The learner's numbers (streak, exams, scores) and their practice over the last 14 days. */
export function ActivitySummary({ stats }: { stats: ActivityStats }) {
  const { t } = useI18n();
  const sessions14 = stats.activity14.reduce((a, b) => a + b.count, 0);
  return (
    <div className="grid gap-10 md:grid-cols-[18rem_minmax(0,1fr)]">
      <Ledger>
        <LedgerRow label={t("dashboard.kpi.streak")} value={stats.streak} emphasis />
        <LedgerRow label={t("dashboard.kpi.totalExams")} value={stats.totalExams} hint={t("dashboard.kpi.evaluatedHint", { n: stats.evaluatedCount })} />
        <LedgerRow label={t("dashboard.kpi.avgScore")} value={stats.avgScore !== null ? `${Math.round(stats.avgScore)}%` : "—"} />
        <LedgerRow
          label={t("dashboard.kpi.bestScore")}
          value={stats.bestScore !== null ? `${Math.round(stats.bestScore)}%` : "—"}
          hint={stats.bestScore !== null ? t(BAND_KEY[scoreBand(stats.bestScore)]) : undefined}
        />
        <LedgerRow label={t("dashboard.kpi.last7")} value={stats.last7Count} hint={t("dashboard.kpi.last7Sessions")} />
      </Ledger>
      <div className="min-w-0 space-y-2">
        <div className="mb-1 flex items-baseline justify-between text-xs text-ink-soft">
          <span>{t("dashboard.activity.subtitle")}</span>
          <span className="tabular-nums">{t("dashboard.activity.sessions", { n: sessions14 })}</span>
        </div>
        <div className="text-ink">
          <Sparkline data={stats.activity14.map((b) => ({ label: b.date, value: b.count }))} height={96} stroke="currentColor" fill="rgba(120,130,160,0.14)" />
        </div>
        <div className="flex justify-between border-t border-ink/30 pt-1 text-[10px] text-ink-soft tabular-nums">
          <span>{stats.activity14[0]?.date.slice(5)}</span>
          <span>{stats.activity14[stats.activity14.length - 1]?.date.slice(5)}</span>
        </div>
        <p className="text-xs text-ink-soft">{t("history.activityCounts")}</p>
      </div>
    </div>
  );
}
