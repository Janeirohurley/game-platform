import { getSessionCookie } from "better-auth/cookies";
import { NextRequest, NextResponse } from "next/server";

import { isAgent } from "@/lib/agents/agents";
import { auth } from "@/lib/auth";
import {
  INVITE_COOKIE,
  INVITE_COOKIE_SECONDS,
  readCode,
  signCode,
} from "@/lib/referral/invite-code";

/** Without an account, the way in is /sign-in. */
const PRIVATE = /^\/(profile$|(wallet|agent|parrainage|admin)(\/|$))/;
/** An agent does deposits and withdrawals, nothing of the players. */
const FOR_AGENTS = /^\/(agent|admin)(\/|$)/;

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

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
    const response = NextResponse.next();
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
  ],
};
