/**
 * What the header shows. Each signed-in item answers one question, and the
 * ones that only matter to some learners (or for a few days) appear only then:
 *   - the exam plan, in the last two weeks before the exam;
 *   - Teams, for learners who teach or belong to a class;
 *   - Admin, for admins.
 * Pricing isn't listed for signed-in learners: the Free/Pro badge links to it.
 */

import { SPRINT_BANNER_DAYS } from "@/lib/exam-sprint";
import { daysUntil } from "@/lib/study-plan";

export type NavKey = "dashboard" | "practice" | "progress" | "tutor" | "sprint" | "tips" | "teams" | "admin" | "features" | "howItWorks" | "pricing";

export interface NavItem {
  key: NavKey;
  href: string;
}

export interface NavState {
  signedIn: boolean;
  isAdmin?: boolean;
  /** Teaches or belongs to at least one team. */
  hasTeams?: boolean;
  /** Days to the exam while the exam plan is on (see sprintNavDays), else null. */
  sprintDays?: number | null;
  /** The page open now: its own section stays listed (e.g. a team just created). */
  pathname?: string | null;
}

const within = (pathname: string | null | undefined, href: string) => !!pathname && (pathname === href || pathname.startsWith(`${href}/`));

/** The header links: the main row and the "More" menu. */
export function navItems(s: NavState): { primary: NavItem[]; more: NavItem[] } {
  if (!s.signedIn) {
    // Visitors only see what they can open without an account.
    return {
      primary: [
        { key: "features", href: "/#features" },
        { key: "howItWorks", href: "/#how-it-works" },
        { key: "pricing", href: "/#pricing" },
        { key: "tips", href: "/tips" },
      ],
      more: [],
    };
  }
  const showSprint = s.sprintDays != null || within(s.pathname, "/exam-plan");
  const primary: NavItem[] = [
    { key: "dashboard", href: "/dashboard" },
    { key: "practice", href: "/practice" },
    { key: "progress", href: "/readiness" },
    { key: "tutor", href: "/chat" },
    ...(showSprint ? [{ key: "sprint" as const, href: "/exam-plan" }] : []),
  ];
  const more: NavItem[] = [
    { key: "tips", href: "/tips" },
    ...(s.hasTeams || within(s.pathname, "/teams") ? [{ key: "teams" as const, href: "/teams" }] : []),
    ...(s.isAdmin ? [{ key: "admin" as const, href: "/admin" }] : []),
  ];
  return { primary, more };
}

/** Days to the exam while the exam plan is worth a place in the header (the last two weeks and the day itself), else null. */
export function sprintNavDays(examDate: Date | null | undefined, now = new Date()): number | null {
  if (!examDate) return null;
  const days = daysUntil(examDate, now);
  return days >= 0 && days <= SPRINT_BANNER_DAYS ? days : null;
}
