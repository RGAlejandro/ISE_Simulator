import { NextResponse } from "next/server";
import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

const isPublicRoute = createRouteMatcher([
  "/",
  "/sign-in(.*)",
  "/sign-up(.*)",
  "/api/webhooks(.*)",
  // Feedback POST is anonymous (landing page); GET/PATCH/DELETE are still admin-guarded inside the route.
  "/api/feedback",
  "/pricing",
  "/tips",
]);

const isApiRoute = createRouteMatcher(["/api(.*)", "/trpc(.*)"]);

export default clerkMiddleware(async (auth, request) => {
  if (isPublicRoute(request)) return;
  // APIs answer a plain 401. auth.protect() would rewrite them to the 404 page,
  // and a signed-out multipart POST (a photo or document for the tutor) then
  // reaches that page as a form submission: Next looks for a Server Action and fails with a 500.
  if (isApiRoute(request)) {
    const { userId } = await auth();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    return;
  }
  // Pages: to sign-in.
  await auth.protect();
});

export const config = {
  matcher: [
    // Skip Next.js internals and all static files
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};
