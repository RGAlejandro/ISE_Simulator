import { EXAM_LEVELS } from "@/lib/constants";
import { examFormat } from "@/lib/exam-sprint-server";
import { loadGuidePersonal } from "@/lib/exam-guide-server";
import { getCurrentUser } from "@/lib/user";
import type { ExamLevel } from "@/types";
import { TipsClient } from "./tips-client";

export const metadata = { title: "Exam guide — ISE Simulator" };

/** The exam guide: public, and adapted to the learner's level, module and mistakes when signed in. */
export default async function TipsPage() {
  const user = await getCurrentUser().catch(() => null);
  const personal = user ? await loadGuidePersonal(user).catch(() => null) : null;
  const levels = EXAM_LEVELS.map((l) => ({ value: l.value as ExamLevel, label: `${l.label} (${l.cefr})`, format: examFormat(l.value as ExamLevel) }));
  return <TipsClient levels={levels} personal={personal} signedIn={!!user} />;
}
