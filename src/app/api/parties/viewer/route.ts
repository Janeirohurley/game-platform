import { getPartyViewer } from "@/lib/parties/viewer";

/** Apart from the page of the games: that page is kept on the device, this is personal. */
export async function GET() {
  return Response.json(await getPartyViewer(), { headers: { "Cache-Control": "private, no-store" } });
}
