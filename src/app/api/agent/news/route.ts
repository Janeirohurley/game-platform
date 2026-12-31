import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { getOperationOfPlayer, getRequestForPlayer } from "@/lib/agents/operations";
import { auth } from "@/lib/auth";

/** Read every few seconds by « Tes points »: what an agent prepared (its number is only given for the code secret), and where `operation` is. */
export async function GET(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const id = new URL(request.url).searchParams.get("operation");
  const [waiting, status] = await Promise.all([
    getRequestForPlayer(session.user.id),
    id ? getOperationOfPlayer(id.slice(0, 64), session.user.id) : null,
  ]);
  return NextResponse.json({ request: waiting && { ...waiting, secret: null }, status }, { headers: { "Cache-Control": "no-store" } });
}
