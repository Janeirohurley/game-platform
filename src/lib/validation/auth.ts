import { z } from "zod";

export const usernameField = z
  .string()
  .trim()
  .min(3, "Ton pseudo doit contenir au moins 3 caractères.")
  .max(24, "Ton pseudo doit contenir au plus 24 caractères.")
  .regex(/^[a-zA-Z0-9_]+$/, "Seulement des lettres sans accent, des chiffres et _.");

const emailField = z
  .email("Saisis une adresse e-mail valide.")
  .transform((value) => value.trim().toLowerCase());

const newPasswordField = z
  .string()
  .min(8, "Ton mot de passe doit contenir au moins 8 caractères.")
  .max(128, "Ton mot de passe doit contenir au plus 128 caractères.");

/** A wrong code never stops the sign-up: the server just ignores it. */
const inviteCodeField = z.string().trim().max(40, "Ce code est trop long.").optional();

const acceptedLegalField = z.boolean().refine((value) => value, {
  error: "Accepte les conditions et la politique de confidentialité pour continuer.",
});

export const chooseUsernameSchema = z.object({
  username: usernameField,
  acceptedLegal: acceptedLegalField,
});

export type ChooseUsernameInput = z.infer<typeof chooseUsernameSchema>;

export const signUpSchema = z
  .object({
    username: usernameField,

    email: emailField,

    password: newPasswordField,

    confirmPassword: z.string(),

    inviteCode: inviteCodeField,

    acceptedLegal: acceptedLegalField,
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Les deux mots de passe sont différents.",
  });

export type SignUpInput = z.infer<typeof signUpSchema>;

export const signInSchema = z.object({
  email: emailField,

  password: z.string().min(1, "Saisis ton mot de passe."),
  rememberMe: z.boolean(),
});

export type SignInInput = z.infer<typeof signInSchema>;

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export type ForgotPasswordInput = z.infer<
  typeof forgotPasswordSchema
>;

export const resetPasswordSchema = z
  .object({
    password: newPasswordField,

    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ["confirmPassword"],
    message: "Les deux mots de passe sont différents.",
  });

export type ResetPasswordInput = z.infer<
  typeof resetPasswordSchema
>;

export const verifyEmailSchema = z.object({
  email: emailField,
});

export type VerifyEmailInput = z.infer<
  typeof verifyEmailSchema
>;

/*
 * Magic link — one shared mechanism for sign-in and sign-up.
 *
 * The email field is identical in both flows. The sign-up variant adds
 * the same username rule as the password form, because Better Auth's
 * magic-link plugin accepts a `name` used only when it registers a brand
 * new account (an existing account keeps its name).
 */
export const magicLinkSignInSchema = z.object({
  email: emailField,
});

export type MagicLinkSignInInput = z.infer<typeof magicLinkSignInSchema>;

export const magicLinkSignUpSchema = z.object({
  email: emailField,
  name: usernameField,
  inviteCode: inviteCodeField,
  acceptedLegal: acceptedLegalField,
});

export type MagicLinkSignUpInput = z.infer<typeof magicLinkSignUpSchema>;

