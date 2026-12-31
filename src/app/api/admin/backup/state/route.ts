import { requireAdminSession } from "@/lib/admin/session";
import { readBackup } from "@/lib/backup/client";

/** What the window of a return asks again and again. A redirect means: the other base is there, everybody signs in again. */
export async function GET() {
  await requireAdminSession();
  return Response.json({ job: (await readBackup())?.job ?? null }, { headers: { "Cache-Control": "no-store" } });
}
