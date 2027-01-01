"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";

import { AdminIcon } from "@/components/admin/icons";
import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { Letter } from "@/components/errors/art";
import { describeAuthError, type AuthErrorLike } from "@/lib/auth/errors";
import { durationText, MAGIC_LINK_SECONDS, mailboxOf, RESEND_SECONDS, secondsLeft } from "@/lib/auth/mailbox";
import { cn } from "cn";

const TEXTS = {
  link: {
    title: "Vérifie ta boîte mail",
    text: "Ton lien de connexion est parti vers",
    again: "Renvoyer le lien",
  },
  password: {
    title: "Regarde tes e-mails",
    text: "Si un compte existe, un lien pour changer ton mot de passe est parti vers",
    again: "Renvoyer le lien",
  },
  verify: {
    title: "Vérifie ton e-mail",
    text: "Touche le lien reçu pour activer ton compte. Il est parti vers",
    again: "Renvoyer l’e-mail",
  },
};

const FOCUS = "outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2";
const MAIN = cn(
  BUTTON,
  BUTTON_YELLOW,
  FOCUS,
  "mt-[18px] mb-1.5 min-h-14 w-full cursor-pointer px-3 text-[22px] disabled:opacity-60",
  "lg:[@media(max-height:760px)]:mt-[13px] lg:[@media(max-height:760px)]:min-h-[52px]",
);
const MAUVE = cn(
  FOCUS,
  "mt-3 flex min-h-[50px] w-full cursor-pointer items-center justify-center rounded-[15px] bg-[#ece7f7] px-[18px] text-center text-[16.5px] font-bold shadow-[0_4px_0_#c9c0e0] hover:bg-[#e3dcf4] aria-disabled:cursor-not-allowed aria-disabled:bg-[#f3f0fa] aria-disabled:text-[#6b6380] aria-disabled:shadow-none",
  "lg:[@media(max-height:760px)]:mt-[9px] lg:[@media(max-height:760px)]:min-h-[46px]",
);
const LINE = "mt-3.5 flex items-start gap-[11px] rounded-[15px] px-3.5 py-[11px] text-left text-[15px] leading-5";

/** The letter on the edge of the card, a title, a sentence. */
export function MailHead({
  old,
  title,
  titleRef,
  children,
}: {
  /** Grey: its link is dead. */
  old: boolean;
  title: string;
  titleRef?: Ref<HTMLHeadingElement>;
  children: ReactNode;
}) {
  return (
    <div className="grid text-center">
      <div className="mx-auto -mt-[86px] mb-3 w-[220px] lg:[@media(max-height:760px)]:-mt-[92px] lg:[@media(max-height:760px)]:mb-2 lg:[@media(max-height:760px)]:w-[190px]">
        <Letter old={old} />
      </div>
      <h1
        ref={titleRef}
        tabIndex={-1}
        className="font-(family-name:--font-lilita) text-[32px] leading-[1.08] text-balance outline-none lg:[@media(max-height:760px)]:text-[29px]"
      >
        {title}
      </h1>
      <p className="mt-[7px] text-[16.5px] leading-[23px] text-pretty text-[#4c4561]">{children}</p>
    </div>
  );
}

/** The only thing on the card once a mail has left: where it went, and how to get another. */
export function MailSent({
  kind,
  email,
  resend,
  onExpired,
  next,
  other,
}: {
  kind: keyof typeof TEXTS;
  email: string;
  /** Sends the same mail again. */
  resend: () => Promise<{ error: AuthErrorLike | null }>;
  /** The link just died, or a new one left. */
  onExpired?: (expired: boolean) => void;
  next?: { href: string; label: string };
  /** « Utiliser un autre e-mail ». */
  other: ReactNode;
}) {
  const [sentAt, setSentAt] = useState(() => Date.now());
  const [now, setNow] = useState(sentAt);
  const [state, setState] = useState<"waiting" | "sending" | "sent" | { failed: string }>("waiting");
  const title = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    title.current?.focus();
    const tick = () => setNow(Date.now());
    const timer = setInterval(tick, 1_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  const { title: heading, text, again } = TEXTS[kind];
  const left = kind === "link" ? secondsLeft(sentAt, MAGIC_LINK_SECONDS, now) : null;
  const wait = secondsLeft(sentAt, RESEND_SECONDS, now);
  const expired = left === 0;
  const sending = state === "sending";
  const box = mailboxOf(email);

  useEffect(() => onExpired?.(expired), [expired, onExpired]);

  async function send() {
    if (sending || wait > 0) return;
    setState("sending");
    const { error } = await resend();
    if (error) {
      setState({ failed: describeAuthError(error) });
      return;
    }
    const at = Date.now();
    setSentAt(at);
    setNow(at);
    setState("sent");
    title.current?.focus();
  }

  return (
    <div className="grid text-center">
      <MailHead old={expired} title={expired ? "Ton lien a expiré" : heading} titleRef={title}>
        {expired ? `Il marchait ${MAGIC_LINK_SECONDS / 60} minutes. On peut en envoyer un nouveau à` : text}
      </MailHead>
      <p className="mt-2.5 flex max-w-full items-center gap-2 justify-self-center rounded-[20px] bg-[#ece7f7] px-4 py-2 text-[17px]">
        <AdminIcon name="mail" className="text-[#5b3fd0]" />
        <strong className="min-w-0 wrap-anywhere">{email}</strong>
      </p>

      {expired ? (
        <button type="button" onClick={send} aria-busy={sending} className={MAIN}>
          {sending ? "Envoi en cours…" : "Recevoir un nouveau lien"}
        </button>
      ) : (
        box && (
          <a href={box.href} target="_blank" rel="noopener noreferrer" className={MAIN}>
            {box.label}
          </a>
        )
      )}

      {left !== null && !expired && (
        <div className="mt-3.5 lg:[@media(max-height:760px)]:mt-2.5">
          <p className="flex items-center justify-center gap-[7px] text-[15px] font-semibold whitespace-nowrap text-[#4c4561] tabular-nums max-[359px]:gap-[5px] max-[359px]:text-sm">
            <AdminIcon name="clock" className="size-[18px] text-[#5b3fd0]" />
            Le lien marche encore {durationText(left)}
          </p>
          <div aria-hidden className="mt-[7px] h-[7px] overflow-hidden rounded bg-[#e6e0f2]">
            <i
              style={{ width: `${(left / MAGIC_LINK_SECONDS) * 100}%` }}
              className="block h-full rounded bg-[#5b3fd0] transition-[width] duration-1000 ease-linear motion-reduce:transition-none"
            />
          </div>
        </div>
      )}

      {typeof state === "object" && (
        <p role="alert" className={cn(LINE, "bg-[#fde8e5] text-[#8f1d13]")}>
          <AdminIcon name="alert" />
          <span>
            <b className="block">{kind === "link" ? "Le nouveau lien n’est pas parti" : "Le nouvel e-mail n’est pas parti"}</b>
            {state.failed}
          </span>
        </p>
      )}
      {state === "sent" && !expired && (
        <p role="status" className={cn(LINE, "bg-[#e2f5ea] font-bold text-[#0a5a31]")}>
          <AdminIcon name="mail" />
          {kind === "link" ? "Un nouveau lien est parti." : "Un nouvel e-mail est parti."}
        </p>
      )}

      {!expired && (
        <button type="button" onClick={send} aria-busy={sending} aria-disabled={wait > 0 || sending} className={MAUVE}>
          {sending ? "Envoi en cours…" : wait > 0 ? `${again} (${wait} s)` : again}
        </button>
      )}
      {next && (
        <Link href={next.href} className={MAUVE}>
          {next.label}
        </Link>
      )}
      {!expired && (
        <p className="mt-3.5 text-[15px] leading-[23px] text-[#4c4561] lg:[@media(max-height:760px)]:mt-2.5">
          Rien reçu ? Regarde aussi dans tes spams.
        </p>
      )}
      <div className="justify-self-center">{other}</div>
    </div>
  );
}

/** The last line of the card, as a button or as a link. */
export const OTHER_MAIL = cn(
  FOCUS,
  "flex min-h-11 cursor-pointer items-center rounded-[9px] px-2.5 font-bold text-[#5b3fd0] hover:underline",
);
