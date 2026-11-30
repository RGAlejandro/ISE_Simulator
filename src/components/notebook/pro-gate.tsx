"use client";

import Link from "next/link";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Pro gate: the content renders blurred behind an upgrade prompt for free users. */
export function ProGate({ isPro, title, body, cta, children }: {
  isPro: boolean;
  title: string;
  body: string;
  cta: string;
  children: React.ReactNode;
}) {
  if (isPro) return <>{children}</>;
  return (
    <div className="relative">
      <div className="pointer-events-none select-none blur-[6px]" aria-hidden>
        {children}
      </div>
      <div className="absolute inset-0 grid place-items-start justify-center pt-24">
        <div className="max-w-sm border-y-2 border-ink bg-paper px-6 py-5 text-center">
          <Lock className="mx-auto h-5 w-5 text-ink-soft" />
          <p className="mt-2 font-display text-lg font-semibold text-ink">{title}</p>
          <p className="mt-1 text-sm text-ink-soft">{body}</p>
          <Button asChild className="mt-4">
            <Link href="/pricing">{cta}</Link>
          </Button>
        </div>
      </div>
    </div>
  );
}
