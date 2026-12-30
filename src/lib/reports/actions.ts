"use server";

import { headers } from "next/headers";
import { z } from "zod";

import { listActiveRealtimeRooms } from "@/lib/admin/realtime-rooms";
import { auth } from "@/lib/auth";
import { getProfileByUsername } from "@/lib/profile/queries";
import { createReport, noteRoom } from "./reports";

const inputSchema = z.object({
  /** The table knows the account, a profile only shows the tag. */
  userId: z.string().max(64).optional(),
  gamerTag: z.string().max(64).optional(),
  roomId: z.string().max(64).optional(),
  reason: z.unknown(),
  text: z.unknown(),
});

export type ReportInput = z.input<typeof inputSchema>;

const FAILED = "Ça n’a pas marché. Réessaie.";

export async function reportPlayerAction(input: ReportInput): Promise<{ ok: true } | { ok: false; message: string }> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { ok: false, message: "Connecte-toi pour signaler un joueur." };

  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: FAILED };
  const { userId, gamerTag, roomId, reason, text } = parsed.data;

  try {
    const reportedId = userId ?? (gamerTag && (await getProfileByUsername(gamerTag))?.userId);
    if (!reportedId) return { ok: false, message: "Ce joueur ne peut pas être signalé." };
    const result = await createReport({ reporterId: session.user.id, reportedId, reason, text });
    if ("error" in result) return { ok: false, message: result.error };

    if (roomId) {
      // The report is already written: without its table it still counts.
      await noteRoom(result.id, roomId, async () => {
        const live = await listActiveRealtimeRooms();
        return live.ok ? live.rooms : [];
      }).catch((error) => console.error("[reports] room:", error));
    }
    return { ok: true };
  } catch (error) {
    console.error("[reports] create:", error);
    return { ok: false, message: FAILED };
  }
}
