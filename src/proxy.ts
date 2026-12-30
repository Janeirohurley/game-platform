import { NextRequest, NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import {
  INVITE_COOKIE,
  INVITE_COOKIE_SECONDS,
  readCode,
  signCode,
} from "@/lib/referral/invite-code";

export async function proxy(request: NextRequest) {
  // An invitation is public: keep its code until the visitor signs up.
  if (request.nextUrl.pathname.startsWith("/invite/")) {
    const response = NextResponse.next();
    const code = readCode(request.nextUrl.pathname.split("/")[2]);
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
      request.nextUrl.pathname + request.nextUrl.search,
    );

    return NextResponse.redirect(signInUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    // Not "/profile/:path*": /profile/<username> is public.
    "/profile",
    "/wallet/:path*",
    "/parrainage/:path*",
    "/invite/:code",
    "/admin/:path*",
  ],
};
