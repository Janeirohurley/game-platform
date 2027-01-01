import { z } from "zod";

const whole = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);
const line = z.string().trim().min(2).max(120);

export const keySchema = z.string().min(8).max(64);
export const idSchema = z.string().min(1).max(64);
export const usernameSchema = z.string().trim().min(1).max(40);
export const codeSchema = z.string().trim().regex(/^\d{4,9}$/);
export const secretSchema = z
  .string()
  .transform((value) => value.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/));

export const applicationSchema = z.object({
  fullName: line,
  phone: z
    .string()
    .transform((value) => value.replace(/[\s.-]/g, ""))
    .pipe(z.string().regex(/^\+?\d{8,15}$/)),
  town: line,
  place: line,
  accepted: z.literal(true),
});
export const depositSchema = z.object({ username: usernameSchema, moneyMinor: whole, points: whole, key: keySchema });
export const withdrawSchema = z.object({ code: codeSchema, points: whole, moneyMinor: whole, key: keySchema });
export const prepareSchema = z.object({ username: usernameSchema, points: whole, key: keySchema });
export const pointsSchema = z.object({ points: whole, key: keySchema });

const part = z.number().int().min(0).max(9_999).nullable();
export const agentSettingsSchema = z.object({
  open: z.boolean(),
  depositBps: part,
  withdrawalBps: part,
  payday: z.number().int().min(1).max(7).nullable(),
  dailyLimitMinor: whole.nullable(),
  office: z.string().trim().max(500),
  conditions: z.string().trim().max(5_000),
});
