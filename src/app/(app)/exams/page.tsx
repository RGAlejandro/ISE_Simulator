import { redirect } from "next/navigation";
import { historyHref, parseHistoryFilters } from "@/lib/history";

/** The exam list now lives in My progress › History; old links keep their filters. */
export default async function ExamsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const filters = parseHistoryFilters(await searchParams);
  redirect(historyHref(filters, { page: filters.page }));
}
