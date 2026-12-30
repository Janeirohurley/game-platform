import { z } from "zod";

import { MAX_POINTS_AMOUNT } from "@/lib/wallet/points-types";

/** Zero is a choice (« nothing for this one »), null is « not chosen yet ». */
const amount = z.int().min(0).max(MAX_POINTS_AMOUNT).nullable();

export const referralSettingsSchema = z
  .object({
    open: z.boolean(),
    inviterAmount: amount,
    friendAmount: amount,
    maxPaid: z.int().min(1).max(1_000_000).nullable(),
    unlimited: z.boolean(),
  })
  .refine(({ inviterAmount, friendAmount }) => inviterAmount !== 0 || friendAmount !== 0);
