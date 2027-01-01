import type { ReactNode } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { AdminShell } from "@/components/admin/admin-shell";
import ArcadeShell from "@/components/arcade-shell";
import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { requireAdminCode } from "@/lib/admin/session";
import { countAgentRequests } from "@/lib/agents/agents";
import { auth } from "@/lib/auth";
import { formatDate } from "@/lib/admin/format";
import { countOpenReports } from "@/lib/reports/reports";
import { readPause } from "@/lib/site-pause";
import { countDepositsToCheck } from "@/lib/wallet/deposit-requests";
import { countWithdrawalsToHandle } from "@/lib/wallet/withdrawal-requests";
import { cn } from "cn";

export const metadata: Metadata = { title: "Administration" };

/** Two pawns behind a padlock. */
function Locked() {
  return (
    <svg viewBox="0 0 150 100" aria-hidden="true" className="w-[128px] lg:w-[150px]">
      {[
        { x: 33, light: "#e23a2b", dark: "#a92318" },
        { x: 117, light: "#1f7fe0", dark: "#125bab" },
      ].map(({ x, light, dark }) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <ellipse cy="85.5" rx="33" ry="13.8" opacity=".28" />
          <path d="M-12 38h24c1 17 7 26 17 36 6 9-9 18-29 18s-35-9-29-18c10-10 16-19 17-36z" fill={dark} />
          <path d="M-12 38h15c1 20 3 40 1 54-22 1-39-8-33-18 10-10 16-19 17-36z" fill={light} />
          <circle cy="22.5" r="22.2" fill={dark} />
          <circle cx="-2.7" cy="20.1" r="19.5" fill={light} />
          <circle cx="-9" cy="13.5" r="6" fill="#fff" opacity=".6" />
        </g>
      ))}
      <path d="M59 48V30a16 16 0 0 1 32 0v18" fill="none" stroke="#8f86a6" strokeWidth="8" />
      <rect x="45" y="48.5" width="60" height="46" rx="10" fill="#b87c00" />
      <rect x="45" y="44.5" width="60" height="46" rx="10" fill="#ffd54a" />
      <circle cx="75" cy="64.5" r="6" fill="#14102b" />
      <path d="M75 65v11" stroke="#14102b" strokeWidth="5" />
    </svg>
  );
}

/**
 * Server-side gate for the ENTIRE /admin section (this layout wraps every
 * admin route). Three layers, all here, all server-side:
 *
 *   1. no session at all        → /sign-in (same as (protected));
 *   2. session without the
 *      platform `admin` role    → an explicit refusal, never a silent
 *                                 redirect: `children` is not rendered, so
 *                                 no page reads any data;
 *   3. the code of the phone not typed in this session → /code-admin.
 *
 * The role is read from the Better Auth admin plugin (`user.role`): there is
 * no client-side or env-based escape hatch.
 */
export default async function AdminSectionLayout({ children }: { children: ReactNode }) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/sign-in");
  }

  if (session.user.role !== "admin") {
    return (
      <ArcadeShell>
        <div className="flex flex-1 items-start justify-center px-5 pt-20 pb-10 lg:pt-[125px]">
          <section className="flex w-full max-w-[560px] flex-col items-center rounded-[26px] bg-[#fffdf7] px-5 pt-10 pb-8 text-center text-[#14102b] shadow-[0_10px_18px_#0b05248c] lg:px-6 lg:pt-[63px] lg:pb-9">
            <Locked />
            <h1 className="mt-7 font-(family-name:--font-lilita) text-[28px] leading-9 lg:mt-[34px] lg:text-[34px] lg:leading-10">
              Réservé aux admins
            </h1>
            <p className="mt-2 text-[15.5px] leading-6 font-medium text-[#6b6380] lg:text-[17px]">
              Ton compte n’est pas admin.
              <br />
              Un admin peut te donner ce rôle dans Utilisateurs.
            </p>
            <p className="mt-[22px] w-full rounded-xl bg-[#f1edfb] px-3 py-2.5 text-[15.5px] leading-6 font-semibold break-words">
              Connecté avec {session.user.email}
            </p>
            <Link
              href="/games"
              className={cn(BUTTON, BUTTON_YELLOW, "mt-6 h-[50px] w-full rounded-[15px] text-[22px] focus-visible:outline-[#5b3fd0]")}
            >
              Retour aux jeux
            </Link>
          </section>
        </div>
      </ArcadeShell>
    );
  }

  await requireAdminCode(session);

  const [deposits, withdrawals, agents, reports, pause] = await Promise.all([
    countDepositsToCheck(),
    countWithdrawalsToHandle(),
    countAgentRequests(),
    countOpenReports(session.user.id),
    readPause(),
  ]);

  return (
    <AdminShell
      name={session.user.name}
      image={session.user.image ?? null}
      pause={pause && formatDate(pause)}
      waiting={{ deposits, withdrawals, agents, reports }}
    >
      {children}
    </AdminShell>
  );
}
