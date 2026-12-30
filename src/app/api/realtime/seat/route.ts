import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { getSeat } from "@/lib/admin/realtime-rooms";
import { auth } from "@/lib/auth";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

/** The match the signed-in player is still seated at: only ever their own. */
export async function GET() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return NextResponse.json({ seat: null }, NO_STORE);
  const seat = await getSeat(session.user.id);
  return seat === undefined
    ? NextResponse.json({ error: "Game server unavailable" }, { status: 503, ...NO_STORE })
    : NextResponse.json({ seat }, NO_STORE);
}
