"use client";

import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/components/i18n/language-provider";
import { useTagLabel } from "@/components/teacher/teacher-parts";
import { GENRE_GUIDE, pdfSafe, type ExamSheet } from "@/lib/exam-sprint";
import type { ExamSprint } from "@/lib/exam-sprint-server";

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** The cheat sheet as an A4 PDF: the learner's mistakes, the AI part when there is one, the exam format and the writing structures. */
export function CheatSheetPdfButton({ sprint, sheet }: { sprint: ExamSprint; sheet: ExamSheet | null }) {
  const { dict, t, locale } = useI18n();
  const s = dict.sprint;
  const tagLabel = useTagLabel();
  const [busy, setBusy] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const { jsPDF } = await import("jspdf");
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      const W = 210, M = 16, TW = W - 2 * M, TOP = 18, BOTTOM = 282;
      let y = TOP;

      const ensure = (h: number) => {
        if (y + h > BOTTOM) {
          doc.addPage();
          y = TOP;
        }
      };
      const write = (text: string, o: { size?: number; style?: "normal" | "bold" | "italic"; indent?: number; gray?: boolean; gap?: number } = {}) => {
        const size = o.size ?? 9.5;
        doc.setFontSize(size);
        doc.setFont("helvetica", o.style ?? "normal");
        doc.setTextColor(o.gray ? 95 : 20);
        const lines: string[] = doc.splitTextToSize(pdfSafe(text), TW - (o.indent ?? 0));
        const lh = size * 0.43;
        ensure(lines.length * lh);
        doc.text(lines, M + (o.indent ?? 0), y);
        y += lines.length * lh + (o.gap ?? 1.4);
      };
      const heading = (text: string) => {
        y += 3;
        ensure(12);
        write(text, { size: 11.5, style: "bold", gap: 0.5 });
        doc.setDrawColor(30, 42, 74);
        doc.setLineWidth(0.3);
        doc.line(M, y, W - M, y);
        y += 4.5;
      };

      const examDay = new Date(`${sprint.examDate}T00:00:00`).toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" });
      write(`${s.pdfTitle} - ISE Simulator`, { size: 17, style: "bold", gap: 1 });
      write(`${sprint.levelLabel} · ${t("sprint.pdfExam", { date: examDay })}`, { size: 10, gray: true, gap: 2 });

      if (sheet?.message) {
        heading(s.messageTitle);
        write(sheet.message, { style: "italic" });
      }

      heading(s.mistakesTitle);
      if (sprint.mistakes.length === 0) write(s.mistakesEmpty, { gray: true });
      for (const m of sprint.mistakes) {
        write(`${tagLabel(m.tag)} (${t("sprint.mistakeCount", { n: m.count })})`, { style: "bold", gap: 0.6 });
        if (m.quote) write(`${m.quote}  ->  ${m.correction}`, { indent: 3, gap: 0.6 });
        const rule = sheet?.rules.find((r) => r.tag === m.tag)?.rule ?? m.explanation;
        if (rule) write(rule, { indent: 3, size: 8.5, gray: true });
      }

      if (sheet && sheet.topicQuestions.length > 0) {
        heading(s.topicQuestionsTitle);
        sheet.topicQuestions.forEach((q, i) => {
          write(`${i + 1}. ${q.question}`, { style: "bold", gap: 0.6 });
          if (q.opener) write(`${s.opener} ${q.opener}`, { indent: 4, gap: 0.6 });
          if (q.tip) write(q.tip, { indent: 4, size: 8.5, gray: true });
        });
        if (sheet.topicRisks.length > 0) {
          write(s.topicRisksTitle, { style: "bold", gap: 0.6 });
          for (const r of sheet.topicRisks) write(`- ${r}`, { indent: 3 });
        }
      }

      if (sheet && sheet.phrases.length > 0) {
        heading(s.phrasesTitle);
        for (const p of sheet.phrases) write(`- ${p.phrase}${p.use ? `   (${p.use})` : ""}`);
      }

      const f = sprint.format;
      heading(t("sprint.formatTitle", { level: sprint.levelLabel }));
      write(`${s.rw}: ${t("sprint.rwDuration", { n: f.rwMinutes })}`, { style: "bold", gap: 0.6 });
      for (const line of [s.rwTask1, s.rwTask2, t("sprint.rwTask3", f.task3Words), t("sprint.rwTask4", f.task4Words)]) write(`- ${line}`, { indent: 3, gap: 0.6 });
      write(s.task3Tip, { indent: 3, size: 8.5, gray: true });
      write(s.sl, { style: "bold", gap: 0.6 });
      for (const o of f.oral) write(`- ${s.oralTask[o.task as keyof typeof s.oralTask] ?? o.task}: ${t("sprint.minutes", { n: o.minutes })}`, { indent: 3, gap: 0.6 });
      if (f.subjectAreas.length > 0) write(`${s.subjectAreas} ${f.subjectAreas.join(", ")}.`, { indent: 3, size: 8.5, gray: true });

      heading(s.genresTitle);
      for (const g of f.genres) if (GENRE_GUIDE[g]) write(`${capital(g)}: ${GENRE_GUIDE[g]}`);

      doc.save(`cheat-sheet-${sprint.level.toLowerCase()}.pdf`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button size="sm" variant="outline" onClick={download} disabled={busy} className="gap-1.5">
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
      {s.download}
    </Button>
  );
}
