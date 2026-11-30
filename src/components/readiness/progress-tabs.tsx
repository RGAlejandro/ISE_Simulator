"use client";

import Link from "next/link";
import { useI18n } from "@/components/i18n/language-provider";
import { cn } from "@/lib/utils";

/** "Pass chance | Diagnosis": the two views of My progress. */
export function ProgressTabs({ active }: { active: "readiness" | "diagnosis" }) {
  const { dict } = useI18n();
  const tabs = [
    { key: "readiness", href: "/readiness", label: dict.diagnosis.tabReadiness },
    { key: "diagnosis", href: "/readiness/diagnosis", label: dict.diagnosis.tabDiagnosis },
  ] as const;
  return (
    <nav className="flex gap-6 border-b border-rule pt-6 text-sm" aria-label={dict.nav.progress}>
      {tabs.map((tab) => (
        <Link
          key={tab.key}
          href={tab.href}
          aria-current={active === tab.key ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 pb-2.5 font-medium transition-colors",
            active === tab.key ? "border-ink text-ink" : "border-transparent text-ink-soft hover:text-ink",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
