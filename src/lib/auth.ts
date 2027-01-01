import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "@better-auth/drizzle-adapter";
import { APIError, createAuthMiddleware, getIP } from "better-auth/api";
import { admin, magicLink } from "better-auth/plugins";
import { MAGIC_LINK_SECONDS } from "@/lib/auth/mailbox";
import * as authSchema from "@/lib/db/schema/auth";

import { and, eq, isNotNull } from "drizzle-orm";

import { blockedBy } from "@/lib/account/blocked-address";
import { recordConnection, recordEvent } from "@/lib/account/connections";
import { keepAccount } from "@/lib/account/deletion";
import { ACCOUNT_NOTICE, NOTICE_COOKIE } from "@/lib/account/notice";
import { isBanned } from "@/lib/admin/format";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { notify } from "@/lib/mails/notify";
import { isUsernameFree } from "@/lib/profile/queries";
import { chosenCode, INVITE_COOKIE, INVITE_PARAM } from "@/lib/referral/invite-code";
import { linkFriend, settleReferrals } from "@/lib/referral/referrals";
import { usernameField } from "@/lib/validation/auth";
import {
  sendMagicLinkEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "./email";

type HookContext = { path?: string; body?: unknown; query?: unknown; getCookie: (name: string) => string | null };

function inviteCode(ctx: HookContext): string | null {
  const typed = (ctx.body as { inviteCode?: unknown } | undefined)?.inviteCode;
  return chosenCode(typed, ctx.getCookie(INVITE_COOKIE));
}

async function isExcluded(userId: string): Promise<boolean> {
  return (await db.$count(user, and(eq(user.id, userId), isNotNull(user.excludedAt)))) > 0;
}

/** Same address and device as Better Auth writes in a session. */
function whereFrom(ctx: { request?: Request; headers?: Headers } | null | undefined) {
  const headers = ctx?.headers ?? ctx?.request?.headers;
  return {
    ipAddress: headers ? getIP(headers, {}) : null,
    userAgent: headers?.get("user-agent"),
  };
}

/** Better Auth decodes these addresses before using them. */
function paramOf(url: unknown, name: string): string | null {
  return typeof url === "string" ? new URL(url, "http://localhost").searchParams.get(name) : null;
}

/**
 * Origins allowed to call the auth API. The list is resolved from the
 * environment at startup, so it can change per deployment without touching
 * this file:
 *
 * - `BETTER_AUTH_URL` is always trusted (Better Auth trusts its own base URL);
 * - outside production, every loopback port is trusted — the dev server
 *   runs with `next dev --experimental-https` and its port can shift
 *   (3000, 3001, 3002…);
 * - a LAN address is trusted too, so the app can be opened from a phone
 *   or a second machine during development;
 * - `AUTH_TRUSTED_ORIGINS` adds a comma-separated list, wildcards allowed,
 *   e.g. `https://*.trycloudflare.com,http://192.168.1.42:3000`;
 * - `AUTH_ALLOW_ANY_ORIGIN=true` trusts every origin. Testing escape hatch
 *   only: it turns off the CSRF origin check, so leave it unset on a real
 *   deployment.
 */
const isProduction = process.env.NODE_ENV === "production";
// "AUTH_ALLOW_ANY_ORIGIN=true" is a dev/test escape hatch: it trusts every
// origin and disables the CSRF origin check. It is deliberately ignored in
// production, so a real deployment can never be opened to arbitrary origins.
const allowAnyOrigin = !isProduction && process.env.AUTH_ALLOW_ANY_ORIGIN === "true";

const localOrigins = isProduction
  ? []
  : [
      "http://localhost:*",
      "https://localhost:*",
      "http://127.0.0.1:*",
      "https://127.0.0.1:*",
      // Private-network ranges, so the app opened from a phone or a
      // second machine on the same Wi-Fi is trusted without having to
      // name each address. Development only — this whole list is empty
      // in production, where BETTER_AUTH_URL and AUTH_TRUSTED_ORIGINS
      // decide.
      "http://192.168.*.*:*",
      "https://192.168.*.*:*",
      "http://10.*.*.*:*",
      "https://10.*.*.*:*",
    ];

const configuredOrigins = (process.env.AUTH_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim());

const trustedOrigins = allowAnyOrigin
  ? ["*"]
  : [process.env.BETTER_AUTH_URL, ...localOrigins, ...configuredOrigins].filter(
      (origin): origin is string => Boolean(origin),
    );

/**
 * Who may open a session. It must run before the admin plugin, whose own
 * refusal says neither until when nor whom to write to, and shows raw JSON
 * behind the link of a mail: the order of `plugins` is the order of the hooks.
 */
const sessionGate = {
  id: "session-gate",
  init: () => ({
    options: {
      databaseHooks: {
        session: {
          create: {
            async before(session, ctx) {
              const { userId } = session;
              const [account] = await db
                .select({
                  isBot: user.isBot,
                  banned: user.banned,
                  banExpires: user.banExpires,
                  banReason: user.banReason,
                  excludedAt: user.excludedAt,
                  deletedAt: user.deletedAt,
                })
                .from(user)
                .where(eq(user.id, userId))
                .limit(1);
              // A robot has no sign-in path at all: this is defense in depth.
              if (account?.isBot || account?.deletedAt) return false;
              if (!account || (!account.excludedAt && !isBanned(account))) {
                // Coming back keeps the account, only for somebody who may come in.
                if (!session.impersonatedBy && (await keepAccount(userId))) {
                  ctx?.setCookie(ACCOUNT_NOTICE, "kept", NOTICE_COOKIE);
                }
                return;
              }

              if (!session.impersonatedBy) {
                const { ipAddress, userAgent } = session as { ipAddress?: string; userAgent?: string };
                await recordConnection({ userId, result: "refused", ipAddress, userAgent });
              }
              // Excluded: the same words as disabled for ever.
              const until = account.excludedAt ? undefined : account.banExpires?.toISOString();
              // The reason never goes in an address: only the answer to the right password has it.
              if (ctx?.method === "GET") {
                throw ctx.redirect(`/sign-in?error=BANNED_USER${until ? `&until=${encodeURIComponent(until)}` : ""}`);
              }
              throw new APIError("FORBIDDEN", { code: "BANNED_USER", message: "Account disabled", until, reason: account.banReason ?? undefined });
            },
            async after(session) {
              const { id, userId, impersonatedBy, ipAddress, userAgent } = session as typeof session & Record<"impersonatedBy" | "ipAddress" | "userAgent", string | null | undefined>;
              if (!impersonatedBy) await recordConnection({ userId, result: "in", sessionId: id, ipAddress, userAgent });
            },
          },
        },
      },
    },
  }),
} satisfies BetterAuthPlugin;

export const auth = betterAuth({
  trustedOrigins: [...new Set(trustedOrigins)],
  database: drizzleAdapter(db, {
    provider: "pg",
    schema: authSchema,
  }),

  /*
   * Platform administration (the /admin control plane): role-based
   * authorization on top of the SAME session system — no second auth,
   * no parallel permission store. The `role` column lives on `user`
   * (schema/auth.ts). Accounts created before the column existed get
   * the default role from the hook below.
   */
  plugins: [
    sessionGate,
    admin({
      defaultRole: "user",
      adminRoles: ["admin"],
    }),

    /*
     * Passwordless sign-in / sign-up — the SAME mechanism for both.
     *
     * A link establishes a session directly, so the visitor never needs
     * a password. Existing accounts are signed in; unknown addresses get
     * an account created on first verification (email already proven by
     * the click). Better Auth consumes the token atomically (single use)
     * and stores only its hash here, so a leaked database row cannot be
     * replayed. The server-side origin check on `/magic-link/verify`
     * rejects callback URLs outside `trustedOrigins`.
     *
     * The plugin's own rate limit (5 requests / IP / minute) is applied
     * on top of Better Auth's global rate limiter, which is on by
     * default in production.
     */
    magicLink({
      expiresIn: MAGIC_LINK_SECONDS,
      storeToken: "hashed",
      disableSignUp: false,
      rateLimit: { window: 60, max: 5 },

      sendMagicLink: async ({ email, url, metadata }) => {
        await sendMagicLinkEmail({
          to: email,
          url,
          username:
            typeof metadata?.name === "string" ? metadata.name : undefined,
        });
      },
    }),
  ],

  /*
   * Both sign-up forms send the username as `name`. Refused here, before
   * any account or e-mail, rather than turned into "pseudo_1" at the table.
   * The answer is the same whoever holds it: it must not tell which e-mail
   * goes with a username.
   */
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const keepInvite = () => {
        const code = ctx.path === "/sign-in/magic-link" ? inviteCode(ctx) : null;
        // Empty is kept: a refused friend must not come back with the cookie.
        if (code === null) return;
        // The account is created when the link is opened, maybe elsewhere.
        const next = String(ctx.body.newUserCallbackURL ?? ctx.body.callbackURL ?? "/");
        const newUserCallbackURL = `${next}${next.includes("?") ? "&" : "?"}${INVITE_PARAM}=${code}`;
        return { context: { ...ctx, body: { ...ctx.body, newUserCallbackURL } } };
      };

      const signUp = ctx.path === "/sign-up/email";
      const name: unknown = ctx.body?.name;
      if (!signUp && !(ctx.path === "/sign-in/magic-link" && name)) return keepInvite();

      const parsed = usernameField.safeParse(name);
      if (!parsed.success) {
        throw new APIError("BAD_REQUEST", {
          code: "USERNAME_INVALID",
          message: "Invalid username",
        });
      }
      if (!(await isUsernameFree(parsed.data))) {
        throw new APIError("BAD_REQUEST", {
          code: "USERNAME_TAKEN",
          message: "Username already taken",
        });
      }
      return keepInvite();
    }),
  },

  databaseHooks: {
    user: {
      create: {
        async before(user, ctx) {
          const excluded = await blockedBy(user.email);
          if (excluded) {
            await recordConnection({ userId: excluded, result: "signup", ...whereFrom(ctx) });
            // 403: the sign-up form then gets the answer of any address already used.
            throw new APIError("FORBIDDEN", { code: "BANNED_USER", message: "Account disabled" });
          }

          // The username may have gone between the link and the click: the
          // account starts without one and picks another (/choose-username).
          const gone =
            ctx?.path === "/magic-link/verify" &&
            Boolean(user.name) &&
            !(await isUsernameFree(user.name));

          // Backfill the default role for users created without one.
          return {
            data: {
              ...user,
              name: gone ? "" : user.name,
              role: user.role ?? "user",
            },
          };
        },
        /** The only place that links a friend: the account is new for sure. */
        async after(user, ctx) {
          if (user.emailVerified) await recordEvent(user.id, "confirmed").catch((error) => console.error("[account]", error));
          if (ctx?.path !== "/sign-up/email" && ctx?.path !== "/magic-link/verify") return;
          try {
            const fromLink = paramOf((ctx.query as { newUserCallbackURL?: unknown } | undefined)?.newUserCallbackURL, INVITE_PARAM);
            await linkFriend(user, fromLink ?? inviteCode(ctx));
          } catch (error) {
            // A referral must never stop somebody from signing up.
            console.error("[referral] sign-up not linked:", error);
          }
        },
      },
      update: {
        /** The three matches may be over before the address is confirmed. */
        async after(user, ctx) {
          if (!user.emailVerified) return;
          // These two only change an account whose address was not confirmed yet.
          if (ctx?.path === "/verify-email" || ctx?.path === "/magic-link/verify") {
            await recordEvent(user.id, "confirmed").catch((error) => console.error("[account]", error));
          }
          await settleReferrals(db, [user.id]).catch((error) => console.error("[referral]", error));
        },
      },
    },
  },

  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,

    /** The answer is the one of any used address; only the file of the excluded account knows. */
    onExistingUserSignUp: async ({ user }, request) => {
      if (user && (await isExcluded(user.id))) {
        await recordConnection({ userId: user.id, result: "signup", ...whereFrom({ request }) });
      }
    },

    onPasswordReset: async ({ user }) => notify("password.change", user.id),

    sendResetPassword: async ({ user, url }) => {
      if (await isExcluded(user.id)) return;
      await sendPasswordResetEmail({
        to: user.email,
        username: user.name,
        url,
      });
    },
  },


  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,

    sendVerificationEmail: async ({ user, url }) => {
      await sendVerificationEmail({
        to: user.email,
        username: user.name,
        url,
      });
    },
  },


  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
});