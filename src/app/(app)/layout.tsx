import { Navbar } from "@/components/layout/navbar";
import { Footer } from "@/components/layout/footer";
import { getCurrentUser, isProUser } from "@/lib/user";
import { prisma } from "@/lib/prisma";
import { sprintNavDays } from "@/lib/nav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Public routes in this group (e.g. /pricing) must not 500 when Clerk can't resolve a session.
  const user = await getCurrentUser().catch(() => null);
  const hasTeams = user ? (await prisma.orgMember.count({ where: { userId: user.id } }).catch(() => 0)) > 0 : false;
  return (
    <>
      <Navbar
        isAdmin={user?.plan === "ADMIN"}
        isPro={user ? isProUser(user) : undefined}
        hasTeams={hasTeams}
        sprintDays={sprintNavDays(user?.examDate)}
      />
      {/* overflow-x-clip: the sheet slides in from the side without a horizontal scrollbar. */}
      <main className="flex-1 overflow-x-clip bg-zinc-50 dark:bg-zinc-950">{children}</main>
      <Footer />
    </>
  );
}
