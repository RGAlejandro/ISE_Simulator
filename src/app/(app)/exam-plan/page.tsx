import { redirect } from "next/navigation";
import { getCurrentUser, isProUser } from "@/lib/user";
import { loadExamSprint } from "@/lib/exam-sprint-server";
import { ExamPlanClient } from "./exam-plan-client";

export const metadata = { title: "Exam plan — ISE Simulator" };

export default async function ExamPlanPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  return <ExamPlanClient sprint={await loadExamSprint(user)} isPro={isProUser(user)} />;
}
