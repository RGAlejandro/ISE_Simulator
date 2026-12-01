import { redirect } from "next/navigation";
import { getCurrentUser, isProUser } from "@/lib/user";
import { parseHistoryFilters } from "@/lib/history";
import { loadActivityStats, loadExamHistory } from "@/lib/history-server";
import { HistoryClient } from "./history-client";

export const metadata = { title: "History — ISE Simulator" };

/** My progress › History: the learner's activity, numbers and every exam. */
export default async function HistoryPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/sign-in");
  const filters = parseHistoryFilters(await searchParams);
  const [stats, exams] = await Promise.all([loadActivityStats(user.id), loadExamHistory(user.id, filters)]);
  return <HistoryClient stats={stats} exams={exams} filters={filters} isPro={isProUser(user)} />;
}
