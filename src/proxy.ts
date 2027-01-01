import { getSessionCookie } from "better-auth/cookies";
import { NextRequest, NextResponse } from "next/server";

import { getSeat } from "@/lib/admin/realtime-rooms";
import { isAgent } from "@/lib/agents/agents";
import { auth } from "@/lib/auth";
import {
  INVITE_COOKIE,
  INVITE_COOKIE_SECONDS,
  readCode,
  signCode,
} from "@/lib/referral/invite-code";
import { currentPause } from "@/lib/site-pause";

/** Without an account, the way in is /sign-in. */
const PRIVATE = /^\/(profile$|(wallet|agent|parrainage|admin)(\/|$))/;
/** An agent does deposits and withdrawals, nothing of the players. */
const FOR_AGENTS = /^\/(agent|admin)(\/|$)/;

/** Only looked at while the site is paused. */
const PAUSED_ONLY = /^\/(sign-up|devenir-agent)$/;
/** Where an administrator arrives: during a pause, their space comes first. */
const ENTRY = /^\/(games)?$/;
const TABLE = /^\/games\/[^/]+\/play$/;

/** Who meets the pause, and where they go. Null: they go on. */
async function pausedFor(request: NextRequest): Promise<string | null> {
  if (!(await currentPause())) return null;
  const { pathname } = request.nextUrl;
  const session = getSessionCookie(request)
    ? await auth.api.getSession({ headers: request.headers }).catch(() => null)
    : null;
  if (session?.user.role === "admin") return ENTRY.test(pathname) ? "/admin" : null;
  // A match under way goes to its end, even after the page is loaded again.
  if (session && TABLE.test(pathname) && (await getSeat(session.user.id))) return null;
  return "/pause";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const away = await pausedFor(request);
  if (away && !pathname.startsWith("/invite/")) return NextResponse.redirect(new URL(away, request.url));
  if (PAUSED_ONLY.test(pathname)) return NextResponse.next();

  if (!PRIVATE.test(pathname)) {
    if (getSessionCookie(request)) {
      // The games stay open while the database does not answer.
      const agent = await auth.api
        .getSession({ headers: request.headers })
        .then((session) => session !== null && isAgent(session.user.id))
        .catch(() => false);
      if (agent) return NextResponse.redirect(new URL("/agent", request.url));
    }
    if (!pathname.startsWith("/invite/")) return NextResponse.next();
  }

  // An invitation is public: keep its code until the visitor signs up.
  if (pathname.startsWith("/invite/")) {
    const response = away ? NextResponse.redirect(new URL(away, request.url)) : NextResponse.next();
    const code = readCode(pathname.split("/")[2]);
    if (code) {
      response.cookies.set(INVITE_COOKIE, signCode(code), {
        httpOnly: true,
        sameSite: "lax",
        secure: request.nextUrl.protocol === "https:",
        path: "/",
        maxAge: INVITE_COOKIE_SECONDS,
      });
    }
    return response;
  }

  /*
   * A proxy/middleware runs in the Edge-ish runtime BEFORE any request
   * context exists, so `headers()` from `next/headers` is illegal here
   * (it crashed the module and would take down the whole section).
   * The incoming request's own headers carry the session cookie.
   */
  const session = await auth.api.getSession({
    headers: request.headers,
  });

  if (!session) {
    const signInUrl = new URL("/sign-in", request.url);

    signInUrl.searchParams.set(
      "redirect",
      pathname + request.nextUrl.search,
    );

    return NextResponse.redirect(signInUrl);
  }

  if (!FOR_AGENTS.test(pathname) && (await isAgent(session.user.id))) {
    return NextResponse.redirect(new URL("/agent", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/games/:path*",
    "/parties",
    "/community",
    "/leaderboard",
    "/how-it-works",
    "/profile/:path*",
    "/wallet/:path*",
    "/agent/:path*",
    "/parrainage/:path*",
    "/invite/:code",
    "/admin/:path*",
    "/sign-up",
    "/devenir-agent",
  ],
};
