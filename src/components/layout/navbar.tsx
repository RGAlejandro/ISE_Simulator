"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useUser, UserButton, SignInButton, SignUpButton } from "@clerk/nextjs";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { useT } from "@/components/i18n/language-provider";
import { Stamp } from "@/components/notebook/notebook";
import { BookOpen, ChevronDown, Menu, X, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { navItems, type NavItem } from "@/lib/nav";
import { cn } from "@/lib/utils";

interface NavbarProps {
  isAdmin?: boolean;
  /** Undefined when the plan isn't known (e.g. the landing page): no badge. */
  isPro?: boolean;
  /** Teaches or belongs to a team: Teams is listed under More. */
  hasTeams?: boolean;
  /** Days to the exam in its last two weeks: the exam plan joins the main row. */
  sprintDays?: number | null;
}

/** How long until the exam, next to the exam plan link: "2 days", "tomorrow", "today". */
function SprintChip({ days, className }: { days: number; className?: string }) {
  const t = useT();
  const label = days === 0 ? t("nav.sprintToday") : days === 1 ? t("nav.sprintTomorrow") : t("nav.sprintDays", { n: days });
  return (
    <span className={cn("rounded-[3px] bg-marker/50 px-1.5 py-px font-mono text-[10px] font-bold uppercase tracking-[0.08em] text-ink", className)}>
      {label}
    </span>
  );
}

/** Current plan; links to /pricing (upgrade for Free, renewal details for Pro). */
function PlanBadge({ isPro, className, onClick }: { isPro: boolean; className?: string; onClick?: () => void }) {
  const t = useT();
  const label = isPro ? t("common.pro") : t("common.free");
  return (
    <Link
      href="/pricing"
      onClick={onClick}
      aria-label={`${t("common.plan")}: ${label}`}
      title={isPro ? undefined : t("common.upgrade")}
      className={cn("items-center", className)}
    >
      {isPro ? (
        <Stamp band="distinction">{label}</Stamp>
      ) : (
        <span className="rounded-[3px] border-2 border-ink-soft/40 px-1.5 py-px font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-ink-soft transition-colors hover:border-ink-soft hover:text-ink">
          {label}
        </span>
      )}
    </Link>
  );
}

export function Navbar({ isAdmin = false, isPro, hasTeams = false, sprintDays = null }: NavbarProps) {
  const pathname = usePathname();
  const { isSignedIn } = useUser();
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = useT();

  // Signed in: the four things a learner does, the rest one click away (see lib/nav).
  const { primary, more } = navItems({ signedIn: !!isSignedIn, isAdmin, hasTeams, sprintDays, pathname });
  const label = (item: NavItem) => (item.key === "sprint" ? t("sprint.navLabel") : t(`nav.${item.key}`));
  const chip = (item: NavItem) => item.key === "sprint" && sprintDays != null;

  const isActive = (href: string) => !href.includes("#") && (pathname === href || pathname?.startsWith(`${href}/`));
  const linkCls = (href: string) =>
    cn(
      "whitespace-nowrap px-2.5 py-2 text-sm font-medium transition-colors underline-offset-[6px] decoration-4 xl:px-3",
      isActive(href) ? "text-ink underline decoration-marker" : "text-ink-soft hover:text-ink",
    );

  return (
    <header className="sticky top-0 z-50 w-full border-b border-rule bg-paper/85 backdrop-blur-lg">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href={isSignedIn ? "/dashboard" : "/"} className="flex shrink-0 items-center gap-2 text-ink" aria-label="ISE Simulator">
          <BookOpen className="h-7 w-7" />
          {/* Small laptops (lg) need the room for the links: the book alone there. */}
          <span className="whitespace-nowrap text-xl font-display font-semibold tracking-tight lg:hidden xl:inline">ISE Simulator</span>
        </Link>

        {/* Desktop nav (tablets get the menu: the labels don't fit there in every language) */}
        <nav className="hidden lg:flex items-center gap-0.5 xl:gap-1">
          {primary.map((item) => (
            <Link key={item.key} href={item.href} className={cn(linkCls(item.href), chip(item) && "inline-flex items-center gap-1.5")}>
              {label(item)}
              {chip(item) && <SprintChip days={sprintDays!} className="hidden xl:inline" />}
            </Link>
          ))}
          {more.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger
                className={cn(
                  "inline-flex items-center gap-1 whitespace-nowrap px-2.5 py-2 text-sm font-medium outline-none transition-colors xl:px-3",
                  more.some((l) => isActive(l.href)) ? "text-ink" : "text-ink-soft hover:text-ink",
                )}
              >
                {t("nav.more")} <ChevronDown className="h-3.5 w-3.5" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                {more.map((item) => (
                  <MoreItem key={item.key} item={item} label={label(item)} active={isActive(item.href)} />
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </nav>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <LanguageToggle />
          <ThemeToggle />
          {!isSignedIn ? (
            <>
              <SignInButton mode="modal">
                <Button variant="ghost" size="sm" className="hidden sm:inline-flex">{t("nav.signIn")}</Button>
              </SignInButton>
              <SignUpButton mode="modal">
                <Button size="sm" className="hidden sm:inline-flex">{t("nav.getStarted")}</Button>
              </SignUpButton>
            </>
          ) : (
            <>
              {isPro !== undefined && <PlanBadge isPro={isPro} className="mr-1 hidden sm:inline-flex" />}
              <UserButton
                appearance={{
                  elements: { avatarBox: "h-9 w-9" },
                }}
              />
            </>
          )}

          {/* Mobile toggle */}
          <button
            className="lg:hidden p-2 rounded-md text-ink hover:bg-rule"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle menu"
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile nav */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-rule bg-paper px-4 py-3 space-y-1 animate-in slide-in-from-top-2 duration-200">
          {[...primary, ...more].map((item) => (
            <Link
              key={item.key}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-2 px-3 py-3 text-sm font-medium transition-colors",
                isActive(item.href) ? "text-ink underline decoration-marker decoration-4 underline-offset-[6px]" : "text-ink-soft hover:text-ink",
              )}
            >
              {item.key === "admin" && <ShieldCheck className="h-4 w-4" />}
              {label(item)}
              {chip(item) && <SprintChip days={sprintDays!} />}
            </Link>
          ))}
          {isSignedIn && isPro !== undefined && (
            <div className="mt-2 flex items-center justify-between border-t border-rule px-3 pt-4 pb-1 text-sm text-ink-soft">
              {t("common.plan")}
              <PlanBadge isPro={isPro} className="inline-flex" onClick={() => setMobileOpen(false)} />
            </div>
          )}
          {!isSignedIn && (
            <div className="flex gap-2 pt-3 border-t border-rule mt-2">
              <SignInButton mode="modal">
                <Button variant="ghost" size="sm" className="flex-1 h-11 text-sm" onClick={() => setMobileOpen(false)}>
                  {t("nav.signIn")}
                </Button>
              </SignInButton>
              <SignUpButton mode="modal">
                <Button size="sm" className="flex-1 h-11 text-sm" onClick={() => setMobileOpen(false)}>
                  {t("nav.getStarted")}
                </Button>
              </SignUpButton>
            </div>
          )}
        </div>
      )}
    </header>
  );
}

/** A "More" menu entry; Admin goes last, apart, with its shield. */
function MoreItem({ item, label, active }: { item: NavItem; label: string; active: boolean }) {
  const admin = item.key === "admin";
  return (
    <>
      {admin && <DropdownMenuSeparator />}
      <DropdownMenuItem asChild>
        <Link href={item.href} className={cn("cursor-pointer", admin && "gap-1.5", active && "font-semibold")}>
          {admin && <ShieldCheck className="h-4 w-4" />}
          {label}
        </Link>
      </DropdownMenuItem>
    </>
  );
}
