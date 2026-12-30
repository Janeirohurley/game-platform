import { z } from "zod";

import { GAME_IDS } from "@/lib/games/registry";
import { AVATARS, COVERS, isSiteImage } from "@/lib/profile/images";

/** Nothing, a picture of the site from the closed list, or an online address. */
const imageSchema = (images: typeof AVATARS) =>
  z
    .string()
    .trim()
    .max(500, "Cette adresse est trop longue.")
    .refine(
      (value) =>
        value === "" || isSiteImage(images, value) || /^https?:\/\/.+/i.test(value),
      "L’adresse doit commencer par http:// ou https://.",
    );

/**
 * Profile validation (gamer profile edition).
 *
 * Deliberately ABSENT from this schema: level, xp, rating, wins, losses,
 * draws, streaks, play time — progression numbers are server-owned and
 * structurally unreachable from a client payload. Adding them here would
 * be a security bug, not a feature.
 */
export const profileSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Il faut au moins 3 caractères.")
    .max(24, "24 caractères au plus.")
    .regex(
      /^[a-zA-Z0-9_]+$/,
      "Seulement des lettres sans accent, des chiffres et _.",
    ),

  displayName: z
    .string()
    .trim()
    .max(80, "80 caractères au plus."),

  bio: z
    .string()
    .trim()
    .max(280, "280 caractères au plus."),

  countryCode: z
    .string()
    .trim()
    .max(2, "Choisis un pays dans la liste.")
    .regex(
      /^[a-zA-Z]{2}$/,
      "Choisis un pays dans la liste.",
    )
    .or(z.literal("")),

  avatarUrl: imageSchema(AVATARS),

  coverUrl: imageSchema(COVERS),

  /** BCP-47 language stems, e.g. ["fr", "en"]. Bounded, no free text. */
  languages: z
    .array(
      z
        .string()
        .trim()
        .regex(/^[a-zA-Z]{2,5}(-[a-zA-Z0-9]{2,8})?$/, "Choisis une langue dans la liste."),
    )
    .max(5, "5 langues au plus.")
    .optional(),

  /** Registry ids only — unknown ids are dropped server-side too. */
  favoriteGames: z
    .array(z.string())
    .max(GAME_IDS.length, "Trop de jeux favoris.")
    .refine(
      (gameIds) => gameIds.every((id) => (GAME_IDS as readonly string[]).includes(id)),
      "Ce jeu n’existe pas.",
    )
    .optional(),

  isPublic: z.boolean(),
});

export type ProfileInput = z.infer<typeof profileSchema>;
