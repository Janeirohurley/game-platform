/**
 * What the site shows once after a deletion was asked (« the date ») or
 * cancelled (« kept »). A cookie, because both happen while the player goes
 * from one session to another. See components/account/account-notice.tsx.
 */
export const ACCOUNT_NOTICE = "account-notice";

export const NOTICE_COOKIE = { path: "/", maxAge: 60 * 60 * 24, sameSite: "lax" } as const;
