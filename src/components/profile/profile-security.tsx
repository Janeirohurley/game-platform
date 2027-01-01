"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";

import { FrameCard } from "@/components/game-frame/frame-card";
import { PieceIcon } from "@/components/piece-icon";
import { BUTTON_MAUVE, LILITA, LINES } from "@/components/wallet/wallet-shared";
import { authClient } from "@/lib/auth-client";
import { deviceOf, realAddress, seenOn } from "@/lib/profile/device";
import { cn } from "cn";
import { DeleteAccount } from "./delete-account";
import { CARD, DANGER, FOCUS_CARD } from "./profile-shared";

type Device = {
  id: string;
  token: string;
  expiresAt: Date | string;
  createdAt: Date | string;
  updatedAt: Date | string;
  ipAddress?: string | null;
  userAgent?: string | null;
};

const FAILED = "Ça n’a pas marché. Réessaie.";

/** « 28 déc. à 10:20 » */
const moment = (value: Date | string) => {
  const date = new Date(value);
  const day = new Intl.DateTimeFormat("fr-FR", {
    day: "numeric",
    month: "short",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  }).format(date);
  return `${day} à ${date.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
};

export function ProfileSecurity({
  currentToken,
  gamerTag,
  isPublic,
  onChangeVisibility,
}: {
  /** Undefined until the session of this browser is known. */
  currentToken: string | undefined;
  gamerTag: string;
  isPublic?: boolean;
  /** Without it, one column and nothing about a public profile: an agent has none. */
  onChangeVisibility?: () => void;
}) {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);

  const load = useCallback(async () => {
    const { data, error: failure } = await authClient
      .listSessions()
      .catch(() => ({ data: null, error: { status: 0 } }));
    // The list is only given to someone who signed in less than a day ago.
    if (failure?.status === 403) setError("Pour voir tes appareils, déconnecte-toi puis reconnecte-toi.");
    else if (failure) setError("Impossible de voir tes appareils. Réessaie.");
    else setDevices((data ?? []) as Device[]);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- set once the server answered
    void load();
  }, [load]);

  async function disconnect(action: () => Promise<{ error: unknown }>) {
    setBusy(true);
    setError("");
    const { error: failure } = await action().catch(() => ({ error: true }));
    if (failure) setError(FAILED);
    else await load();
    setBusy(false);
  }

  const isCurrent = ({ token }: Device) => token === currentToken;
  const sorted = [...(devices ?? [])].sort(
    (a, b) =>
      Number(isCurrent(b)) - Number(isCurrent(a)) ||
      new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
  );
  const ready = devices !== null && currentToken !== undefined;

  return (
    <div className={cn("grid items-start gap-[18px]", onChangeVisibility && "lg:grid-cols-[800fr_430fr]")}>
      <section className={cn(CARD, "pt-[18px] pb-5 lg:px-9 lg:pt-[25px] lg:pb-[22px]")}>
        <h2 className={cn(LILITA, "text-[25px] leading-[30px] lg:text-[32px] lg:leading-10")}>
          Tes appareils
        </h2>
        <p className="mt-1 text-sm font-medium text-[#6b6380] lg:mt-0 lg:text-[17px]">
          Là où ton compte est ouvert.
        </p>

        {error && (
          <p
            role="alert"
            className="mt-4 rounded-xl bg-[#fde8e5] px-4 py-2.5 text-[15px] font-bold text-[#a92318]"
          >
            {error}
          </p>
        )}

        {!ready ? (
          !error && (
            <p role="status" className="py-8 text-[15px] text-[#6b6380]">
              On cherche tes appareils…
            </p>
          )
        ) : (
          <ul className={cn(LINES, "mt-2.5 lg:mt-1.5")}>
            {sorted.map((device) => {
              const current = isCurrent(device);
              const { name, mobile } = deviceOf(device.userAgent);
              const address = realAddress(device.ipAddress);
              return (
                <li
                  key={device.id}
                  className="flex gap-3 py-2.5 lg:min-h-28 lg:items-center lg:gap-5 lg:py-5"
                >
                  <span
                    className={cn(
                      "grid size-[46px] shrink-0 place-items-center rounded-[14px] lg:size-[60px] lg:rounded-[18px]",
                      current ? "bg-[#e2f5ea] text-[#0a7540]" : "bg-[#ece7f7]",
                    )}
                  >
                    <PieceIcon
                      name={mobile ? "telephone" : "ordinateur"}
                      className="size-[26px] lg:size-[34px]"
                    />
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col items-start gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-4">
                    <div className="min-w-0">
                      <h3 className="text-base leading-6 font-bold lg:text-[19px]">{name}</h3>
                      <p className="text-[13px] leading-[18px] font-medium text-[#6b6380] lg:text-[15.5px] lg:leading-6">
                        <span className="max-lg:block">
                          Connecté le {moment(device.createdAt)}
                          <span className="max-lg:hidden">. </span>
                        </span>
                        Vu {seenOn(device.updatedAt)}
                        {!seenOn(device.updatedAt).endsWith(".") && <span className="max-lg:hidden">.</span>}
                      </p>
                      <details className="text-[13px] font-medium text-[#6b6380] lg:text-[14px]">
                        <summary
                          className={cn(
                            "w-fit cursor-pointer rounded py-1 underline underline-offset-2",
                            FOCUS_CARD,
                          )}
                        >
                          Détails
                        </summary>
                        <p>Adresse : {address ?? "inconnue"}</p>
                        <p>Reste connecté jusqu’au {moment(device.expiresAt)}</p>
                      </details>
                    </div>
                    {current ? (
                      <p className="grid h-[22px] w-[118px] shrink-0 place-items-center rounded-full bg-[#e2f5ea] text-[12.5px] font-bold text-[#0a7540] lg:h-[34px] lg:w-[140px] lg:text-[15.5px]">
                        Cet appareil
                      </p>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Déconnecter ${name}`}
                        onClick={() =>
                          void disconnect(() => authClient.revokeSession({ token: device.token }))
                        }
                        className={cn(
                          BUTTON_MAUVE,
                          FOCUS_CARD,
                          "relative h-[30px] w-[126px] shrink-0 rounded-[9px] text-[13.5px] after:absolute after:-inset-[7px] disabled:opacity-60 lg:h-11 lg:w-[150px] lg:rounded-[13px] lg:text-base",
                        )}
                      >
                        Déconnecter
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <button
          type="button"
          disabled={!ready || busy || sorted.length < 2}
          onClick={() => setAsking(true)}
          className={cn(
            DANGER,
            FOCUS_CARD,
            "mt-3 h-12 w-full text-base lg:h-[50px] lg:w-[340px] lg:text-[17px]",
          )}
        >
          Déconnecter les autres appareils
        </button>
      </section>

      <div className="grid gap-3.5 lg:gap-[18px]">
        <Box icon="mot-de-passe" title="Mot de passe" text="On t’envoie un lien par mail.">
          <Link href="/forgot-password" className={ACTION}>
            Changer mon mot de passe
          </Link>
        </Box>
        <Box icon="mot-de-passe" title="Code secret" text="Il protège tes points quand ils partent.">
          <Link href="/code-secret" className={ACTION}>
            Choisir ou changer
          </Link>
        </Box>
        {onChangeVisibility && (
          <Box
            icon="visibilite"
            title="Qui voit ton profil"
            text={`Il est ${isPublic ? "public" : "privé"} en ce moment.`}
          >
            <button type="button" onClick={onChangeVisibility} className={ACTION}>
              Changer
            </button>
          </Box>
        )}
      </div>

      <DeleteAccount gamerTag={gamerTag} className={cn(onChangeVisibility && "lg:col-span-2")} />

      {asking && (
        <FrameCard
          title="Déconnecter les autres appareils ?"
          onClose={() => setAsking(false)}
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setAsking(false);
                  void disconnect(() => authClient.revokeOtherSessions());
                }}
                className={cn(DANGER, FOCUS_CARD, "h-[52px] text-base lg:text-[17px]")}
              >
                Oui, les déconnecter
              </button>
              <button
                type="button"
                onClick={() => setAsking(false)}
                className={cn(BUTTON_MAUVE, FOCUS_CARD, "h-[52px] text-base lg:text-[17px]")}
              >
                Annuler
              </button>
            </>
          }
        >
          Ton compte reste ouvert seulement ici. Sur les autres, il faudra te reconnecter.
        </FrameCard>
      )}
    </div>
  );
}

const ACTION = cn(
  BUTTON_MAUVE,
  FOCUS_CARD,
  "h-11 w-full rounded-[13px] text-[15.5px] lg:h-12 lg:rounded-[14px] lg:text-[17px]",
);

function Box({
  icon,
  title,
  text,
  children,
}: {
  icon: "mot-de-passe" | "visibilite";
  title: string;
  text: string;
  children: ReactNode;
}) {
  return (
    <section className={cn(CARD, "h-[154px] pt-[22px] lg:h-[180px] lg:px-7 lg:pt-[29px]")}>
      <h2
        className={cn(
          LILITA,
          "flex items-center gap-2.5 text-[22px] leading-7 lg:gap-[11px] lg:text-[26px] lg:leading-9",
        )}
      >
        <PieceIcon name={icon} className="size-[26px] text-[#5b3fd0] lg:size-[33px]" />
        {title}
      </h2>
      <p className="mt-1.5 mb-3 text-[14.5px] leading-5 font-medium text-[#6b6380] lg:mt-2 lg:mb-3.5 lg:text-[16.5px] lg:leading-6">
        {text}
      </p>
      {children}
    </section>
  );
}
