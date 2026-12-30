import { NextResponse } from "next/server";

import { drawPreview } from "@/lib/previews/draw";
import { gamePreviewImage } from "@/lib/previews/preview";
import { hostWaiting } from "@/lib/previews/table";

/** « Kevin t’attend au Ludo », under the link of a table. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string; roomId: string }> }) {
  const { slug, roomId } = await params;
  const host = await hostWaiting(slug, roomId);
  // The table filled up between the page and its picture.
  if (!host) return new NextResponse(null, { status: 307, headers: { Location: gamePreviewImage(slug) } });
  return drawPreview("table", `table-${slug}`, host.name, host.avatar);
}
