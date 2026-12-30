"use client";

import { useEffect, useState } from "react";
import { UserGroupIcon } from "@hugeicons/core-free-icons";

import { Field, Notice, SECONDARY } from "@/components/auth/form-parts";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { DEFAULT_AVATAR } from "@/lib/profile/images";
import { loadInviter, loadReferralMenu, type Inviter } from "@/lib/referral/client";
import { cn } from "cn";

const TYPING_MS = 600;
const UNKNOWN = "Ce code n’existe pas : il n’appartient à personne. Corrige-le, ou efface-le pour continuer sans parrain.";
const ASK = "Réponds d’abord : est-ce bien ton parrain ?";

/** The code of a friend, and the friend it belongs to. */
export function useInvite() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  /** The answer for one code. Null: nobody has it. */
  const [found, setFound] = useState<{ code: string; inviter: Inviter | null } | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [asked, setAsked] = useState(false);
  /** The code of the link was read, or changed here: an empty field then means « nobody ». */
  const [known, setKnown] = useState(false);

  const code = text.trim();
  const inviter = found?.code === code ? found.inviter : undefined;

  useEffect(() => {
    let closed = false;
    void loadReferralMenu().then((menu) => !closed && setOpen(menu.open));
    void loadInviter().then((fromLink) => {
      if (closed || fromLink === undefined) return;
      setKnown(true);
      if (!fromLink) return;
      setText((typed) => typed || fromLink.code);
      setFound({ code: fromLink.code, inviter: fromLink });
    });
    return () => {
      closed = true;
    };
  }, []);

  useEffect(() => {
    if (!code || inviter !== undefined) return;
    let closed = false;
    const timer = setTimeout(async () => {
      const answer = await loadInviter(code);
      if (!closed && answer !== undefined) setFound({ code, inviter: answer });
    }, TYPING_MS);
    return () => {
      closed = true;
      clearTimeout(timer);
    };
  }, [code, inviter]);

  function change(value: string) {
    setText(value);
    setConfirmed(false);
    setAsked(false);
    setKnown(true);
  }

  /** What to send, or null when the visitor has something to answer first. */
  async function check(): Promise<{ inviteCode?: string } | null> {
    if (!open || (!code && !known)) return {};
    if (!code) return { inviteCode: "" };
    const answer = inviter === undefined ? await loadInviter(code) : inviter;
    if (answer !== undefined) setFound({ code, inviter: answer });
    if (answer === null) return null;
    if (answer && !confirmed) {
      setAsked(true);
      return null;
    }
    // Without an answer of the server, the sign-up goes on: it reads the code again.
    return { inviteCode: code };
  }

  return { open, text, code, inviter, confirmed, asked, change, confirm: () => setConfirmed(true), check };
}

/** Only while the referral is open: otherwise the code would do nothing. */
export function InviteCodeField({ id, disabled, invite }: { id: string; disabled: boolean; invite: ReturnType<typeof useInvite> }) {
  const { open, text, code, inviter, confirmed, asked, change, confirm } = invite;
  if (!open) return null;
  return (
    <div>
      <Field
        id={id}
        disabled={disabled}
        error={code && inviter === null ? UNKNOWN : undefined}
        registration={{ name: "inviteCode", onChange: async (event) => change(event.target.value), onBlur: async () => {}, ref: () => {} }}
        value={text}
        maxLength={40}
        label="Code d’un ami (facultatif)"
        icon={UserGroupIcon}
        type="text"
        autoComplete="off"
        placeholder="Son code"
        hint={code ? undefined : "Pas besoin si tu as ouvert son lien."}
      />
      <div aria-live="polite">
        {code && inviter && (
          <div className="mt-2 rounded-2xl bg-[#f4f0fb] p-3.5">
            <div className="flex items-center gap-3">
              <Avatar className="size-12 shrink-0">
                <AvatarImage className="object-cover" src={inviter.image || DEFAULT_AVATAR} alt="" />
              </Avatar>
              <p className="min-w-0">
                <span className="block text-sm text-[#6b6380]">{confirmed ? "Ton parrain" : "C’est bien ton parrain ?"}</span>
                <strong className="block text-lg leading-6 wrap-anywhere">{inviter.name}</strong>
              </p>
            </div>
            <div className="mt-3 flex gap-2.5">
              {!confirmed && (
                <button type="button" disabled={disabled} onClick={confirm} className={cn(SECONDARY, "h-11 border-[#5b3fd0] bg-[#5b3fd0] text-white")}>
                  Oui
                </button>
              )}
              <button type="button" disabled={disabled} onClick={() => change("")} className={cn(SECONDARY, "h-11")}>
                {confirmed ? "Changer" : "Non"}
              </button>
            </div>
          </div>
        )}
      </div>
      {asked && !confirmed && inviter && (
        <div className="mt-2">
          <Notice kind="error">{ASK}</Notice>
        </div>
      )}
    </div>
  );
}
