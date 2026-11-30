import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getCurrentUser, isProUser } from "@/lib/user";
import { EXAM_LEVELS } from "@/lib/constants";
import { MIN_REPORT_EVIDENCE, sanitizeReport } from "@/lib/learner-profile";
import { loadLearnerProfile } from "@/lib/learner-profile-server";
import { DiagnosisClient } from "./diagnosis-client";

export const metadata = { title: "Diagnosis — ISE Simulator" };

export default async function DiagnosisPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const isPro = isProUser(user);

  const [profile, last] = await Promise.all([
    loadLearnerProfile(user),
    isPro ? prisma.learnerReport.findFirst({ where: { userId: user.id }, orderBy: { createdAt: "desc" } }) : null,
  ]);
  const content = last ? sanitizeReport(last.content) : null;
  const meta = EXAM_LEVELS.find((l) => l.value === profile.level);

  return (
    <DiagnosisClient
      profile={profile}
      report={last && content ? { content, createdAt: last.createdAt.toISOString(), evidence: last.evidence, locale: last.locale, level: last.level } : null}
      isPro={isPro}
      levelLabel={meta ? `${meta.label} (${meta.cefr})` : null}
      minEvidence={MIN_REPORT_EVIDENCE}
    />
  );
}
