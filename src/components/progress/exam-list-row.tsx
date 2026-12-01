"use client";

import Link from "next/link";
import { ChevronRight, FileText, Lock, Mic, PenTool, Trash2, Upload } from "lucide-react";
import { useI18n } from "@/components/i18n/language-provider";
import { Stamp, type StampBand } from "@/components/notebook/notebook";
import type { ExamRow } from "@/lib/history";
import { cn } from "@/lib/utils";

export const LEVEL_SHORT: Record<string, string> = {
  ISE_FOUNDATION: "Foundation (A2)",
  ISE_I: "ISE I (B1)",
  ISE_II: "ISE II (B2)",
  ISE_III: "ISE III (C1)",
  ISE_IV: "ISE IV (C2)",
};

export function scoreBand(score: number): StampBand {
  if (score >= 80) return "distinction";
  if (score >= 65) return "merit";
  if (score >= 50) return "pass";
  return "below";
}

export const BAND_KEY: Record<StampBand, string> = {
  distinction: "dashboard.bands.distinction",
  merit: "dashboard.bands.merit",
  pass: "dashboard.bands.pass",
  below: "dashboard.bands.fail",
};

/** One exam in a list: level, kind, date, score and band, and what can be done with it. */
export function ExamListRow({ exam, isPro, onDelete }: {
  exam: ExamRow;
  isPro: boolean;
  /** When provided, shows a delete (soft-hide) button that calls this with the exam. */
  onDelete?: (exam: ExamRow) => void;
}) {
  const { t, locale } = useI18n();
  const isWritten = exam.type === "written";
  const kind = exam.reading ? t("dashboard.exam.reading") : isWritten ? t("dashboard.exam.written") : t("dashboard.exam.oral");
  const isEvaluated = exam.status === "EVALUATED";
  const isInProgress = exam.status === "IN_PROGRESS";

  const resultsHref = isWritten ? `/results/${exam.id}` : `/results/${exam.id}?type=oral`;
  const continueHref = isWritten ? `/exam/written/${exam.id}` : `/exam/oral/${exam.id}`;
  const submitPaperHref = `/exam/paper/${exam.id}/submit`;
  const band = exam.score !== null ? scoreBand(exam.score) : null;

  const linkCls = "inline-flex items-center gap-1 text-xs font-medium text-ink underline decoration-rule decoration-2 underline-offset-4 hover:decoration-marker";

  return (
    <div className="group flex items-center gap-4 py-3">
      <span className="grid h-8 w-8 shrink-0 place-items-center text-ink-soft" aria-hidden>
        {isWritten ? <PenTool className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium text-ink">
          {LEVEL_SHORT[exam.level] ?? exam.level}
          <span className="ml-2 hidden text-[11px] font-semibold uppercase tracking-[0.12em] text-ink-soft sm:inline">{kind}</span>
        </p>
        <p className="text-xs text-ink-soft tabular-nums">
          {/* On a phone the kind goes on this line, so it isn't cut off. */}
          <span className="sm:hidden">{kind} · </span>
          <span className="whitespace-nowrap">{new Date(exam.createdAt).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" })}</span>
          {isInProgress && <span className="ml-2 font-hand text-base text-pen">{t("dashboard.exam.inProgress")}</span>}
        </p>
      </div>

      {exam.score !== null && (
        <span className="shrink-0 font-display text-xl tabular-nums text-ink">{Math.round(exam.score)}%</span>
      )}
      <span className="hidden w-28 shrink-0 justify-end sm:flex">
        {band && isEvaluated && <Stamp band={band}>{t(BAND_KEY[band])}</Stamp>}
      </span>

      <div className="flex shrink-0 items-center gap-3">
        {isEvaluated ? (
          <>
            {!isPro && (
              <span className="hidden items-center gap-1 text-[10px] text-ink-soft lg:flex">
                <Lock className="h-3 w-3" /> {t("dashboard.exam.fullFeedbackPro")}
              </span>
            )}
            <Link href={resultsHref} className={linkCls}>
              {t("dashboard.exam.results")} <ChevronRight className="h-3 w-3" />
            </Link>
          </>
        ) : isInProgress ? (
          <>
            {isWritten && !exam.reading && (
              <Link href={submitPaperHref} className={cn(linkCls, "hidden md:inline-flex")}>
                <Upload className="h-3 w-3" /> {t("dashboard.exam.submit")}
              </Link>
            )}
            <Link href={continueHref} className={linkCls}>
              {isWritten ? <FileText className="h-3 w-3" /> : <Mic className="h-3 w-3" />} {t("dashboard.exam.continue")}
            </Link>
          </>
        ) : (
          <Link href={resultsHref} className={linkCls}>
            {t("dashboard.exam.view")} <ChevronRight className="h-3 w-3" />
          </Link>
        )}
        {onDelete && (
          <button
            type="button"
            onClick={() => onDelete(exam)}
            title={t("dashboard.exam.delete")}
            aria-label={t("dashboard.exam.delete")}
            className="grid h-8 w-8 place-items-center rounded-md text-ink-soft hover:text-pen transition-colors"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}
