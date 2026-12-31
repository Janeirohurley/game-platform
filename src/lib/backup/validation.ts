import { z } from "zod";

const hour = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
// The program writes these in a file of settings, one on each line.
const text = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\u0000-\u001f\u007f]+$/);

export const settingsSchema = z.object({
  rhythm: z
    .object({
      on: z.boolean(),
      every: z.union([z.literal(1), z.literal(3), z.literal(6), z.literal(12), z.literal(24)]),
      at: hour,
      keepAll: z.int().min(1).max(365),
      keepDays: z.int().min(1).max(3650),
    })
    .refine(({ keepAll, keepDays }) => keepDays >= keepAll),
  reminder: z.object({ on: z.boolean(), every: z.union([z.literal(1), z.literal(7), z.literal(30)]), at: hour }),
});

const common = { label: text(60), folder: text(200) };
export const newPlaceSchema = z.discriminatedUnion("kind", [
  z.object({ ...common, kind: z.literal("sftp"), host: text(253), port: z.int().min(1).max(65_535), user: text(64), hostKey: text(2000) }),
  z.object({ ...common, kind: z.literal("s3"), endpoint: z.url({ protocol: /^https?$/ }), region: z.string().trim().max(60).regex(/^[\w-]*$/), bucket: text(100), accessKey: text(300), secretKey: text(300) }),
  z.object({ ...common, kind: z.literal("webdav"), url: z.url({ protocol: /^https?$/ }), user: text(200), password: text(300) }),
  z.object({ ...common, kind: z.enum(["drive", "onedrive", "dropbox"]), answer: text(4000) }),
]);
