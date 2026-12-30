"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";

import { ARCADE_FONTS } from "@/components/arcade-fonts";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  banUserAction,
  revokeUserSessionsAction,
  setUserRoleAction,
  unbanUserAction,
} from "@/lib/admin/actions";
import { parseInteger } from "@/lib/admin/url-params";
import { cn } from "cn";
import { PointsWindow } from "./adjust-points-dialog";
import { AdminIcon, type AdminIconName } from "./icons";
import { Modal, ModalActions, useAdminAction, type ActionResult } from "./modal";
import {
  BUTTON_MAUVE,
  BUTTON_PINK,
  BUTTON_YELLOW,
  Choices,
  FIELD,
  FOCUS,
  HINT,
  LABEL,
  LINK,
  ofName,
  TALL,
} from "./ui";

/** What the actions need to know. The server checks everything again. */
export interface Account {
  id: string;
  name: string;
  /** The address of the sheet; null without a profile. */
  gamerTag: string | null;
  isBot: boolean;
  isAdmin: boolean;
  /** Nobody bans themselves nor changes their own role. */
  isMe: boolean;
  banned: boolean;
  balanceMinor: number;
}

type Kind = "points" | "ban" | "unban" | "role" | "revoke";

function AccountWindow({ account, kind, onClose }: { account: Account; kind: Kind; onClose: () => void }) {
  if (kind === "points") {
    return <PointsWindow target={{ ...account, userId: account.id }} onClose={onClose} />;
  }
  if (kind === "ban") return <BanWindow account={account} onClose={onClose} />;

  const { id: userId, name, isAdmin } = account;
  const confirm = {
    unban: {
      title: `Lever le bannissement ${ofName(name)} ?`,
      text: `${name} pourra se reconnecter tout de suite.`,
      button: "Lever",
      action: () => unbanUserAction({ userId }),
    },
    role: isAdmin
      ? {
          title: `Retirer le rôle admin ${ofName(name)} ?`,
          text: `${name} n’aura plus accès à l’administration.`,
          button: "Retirer",
          danger: true,
          action: () => setUserRoleAction({ userId, role: "user" }),
        }
      : {
          title: `Nommer ${name} admin ?`,
          text: `${name} pourra tout faire ici : tarifs, retraits, points et bannissements. Seul un autre admin peut lui retirer ce rôle.`,
          button: "Nommer admin",
          action: () => setUserRoleAction({ userId, role: "admin" }),
        },
    revoke: {
      title: `Déconnecter ${name} partout ?`,
      text: "Tous ses appareils sont déconnectés tout de suite. Une nouvelle connexion reste possible.",
      button: "Déconnecter",
      danger: true,
      action: () => revokeUserSessionsAction({ userId }),
    },
  }[kind];
  return <ConfirmWindow {...confirm} onClose={onClose} />;
}

export function ConfirmWindow({
  title,
  text,
  button,
  danger,
  action,
  onClose,
}: {
  title: string;
  text: ReactNode;
  button: string;
  danger?: boolean;
  action: () => Promise<ActionResult>;
  onClose: () => void;
}) {
  const { pending, error, run } = useAdminAction({ inWindow: true });
  return (
    <Modal title={title} subtitle={text} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(action, onClose);
        }}
      >
        <ModalActions danger={danger} onClose={onClose} pending={pending} error={error}>
          {button}
        </ModalActions>
      </form>
    </Modal>
  );
}

function BanWindow({ account, onClose }: { account: Account; onClose: () => void }) {
  const [choice, setChoice] = useState<"1" | "7" | "30" | "forever" | "other">("7");
  const [other, setOther] = useState("");
  const [reason, setReason] = useState("");
  const { pending, error, run } = useAdminAction({ inWindow: true });

  const days = choice === "forever" ? 0 : choice === "other" ? parseInteger(other) : Number(choice);
  const valid = choice === "forever" || (days >= 1 && days <= 3650);

  return (
    <Modal title={`Bannir ${account.name} ?`} subtitle={`${account.name} ne pourra plus se connecter.`} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            () => banUserAction({ userId: account.id, reason: reason.trim() || undefined, days: days || undefined }),
            onClose,
          );
        }}
      >
        <Choices
          label="Pendant combien de temps ?"
          className="mt-4"
          value={choice}
          onChange={setChoice}
          options={[
            { value: "1", label: "1 jour" },
            { value: "7", label: "7 jours" },
            { value: "30", label: "30 jours" },
            { value: "forever", label: "Toujours" },
          ]}
        />
        {choice === "other" ? (
          <label className="mt-3 flex items-center gap-3 text-[15.5px] font-semibold">
            <input
              autoFocus
              inputMode="numeric"
              value={other}
              onChange={(event) => setOther(event.target.value)}
              aria-invalid={other !== "" && !valid}
              aria-label="Nombre de jours"
              className={cn(FIELD, "h-11 w-28")}
            />
            jours, 3 650 au plus
          </label>
        ) : (
          <button type="button" onClick={() => setChoice("other")} className={cn(LINK, "mt-2 cursor-pointer py-1.5 text-sm")}>
            ou un autre nombre de jours
          </button>
        )}
        <label htmlFor="ban-reason" className={cn(LABEL, "mt-3")}>
          Pourquoi ?
        </label>
        <textarea
          id="ban-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Insultes répétées en partie…"
          maxLength={240}
          className={cn(FIELD, "mt-2 block h-[88px] py-3")}
        />
        <p className={cn(HINT, "mt-1.5")}>Ce texte reste dans le journal.</p>
        <ModalActions danger onClose={onClose} disabled={!valid} pending={pending} error={error}>
          Bannir {!valid ? "" : days === 0 ? "pour toujours" : `${days} jour${days > 1 ? "s" : ""}`}
        </ModalActions>
      </form>
    </Modal>
  );
}

const ITEM = "min-h-11 gap-3 rounded-xl px-3 text-[15.5px] font-semibold focus:bg-[#f1edfb] [&_svg]:size-5";
export const MENU = cn(
  ARCADE_FONTS,
  "w-[232px] rounded-2xl border-0 bg-white p-1.5 text-[#14102b] shadow-[0_10px_26px_#14102b80] ring-0",
);

export function MenuAction({
  icon,
  danger,
  onClick,
  children,
}: {
  icon: AdminIconName;
  danger?: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <DropdownMenuItem onClick={onClick} className={cn(ITEM, danger && "text-[#a92318] focus:text-[#a92318]")}>
      <AdminIcon name={icon} />
      {children}
    </DropdownMenuItem>
  );
}

export const MORE_BUTTON = cn(BUTTON_MAUVE, "size-[38px] lg:h-9 data-popup-open:bg-[#ffd54a]");

/** The menu « ⋮ » of an account; on a phone, `children` is the whole line. */
export function UserRowActions({ account, children }: { account: Account; children?: ReactNode }) {
  const [kind, setKind] = useState<Kind | null>(null);
  const { name, isBot, isMe, isAdmin, banned, gamerTag } = account;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={children ? undefined : `Autres actions pour ${name}`}
          className={
            children
              ? cn("flex min-h-[66px] w-full cursor-pointer items-center gap-3 rounded-lg py-2 data-popup-open:bg-[#f1edfb]", FOCUS)
              : MORE_BUTTON
          }
        >
          {children ?? <AdminIcon name="more" />}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={MENU}>
          {children && gamerTag && (
            <DropdownMenuItem render={<Link href={`/admin/gamers/${encodeURIComponent(gamerTag)}`} />} className={ITEM}>
              <AdminIcon name="player" />
              Voir la fiche
            </DropdownMenuItem>
          )}
          {!isBot && (
            <MenuAction icon="points" onClick={() => setKind("points")}>
              Ajouter des points
            </MenuAction>
          )}
          {!isMe &&
            (banned ? (
              <MenuAction icon="done" onClick={() => setKind("unban")}>
                Lever le bannissement
              </MenuAction>
            ) : (
              <MenuAction icon="close" danger onClick={() => setKind("ban")}>
                Bannir
              </MenuAction>
            ))}
          {!isBot && !isMe && (
            <MenuAction icon="makeAdmin" onClick={() => setKind("role")}>
              {isAdmin ? "Retirer le rôle admin" : "Nommer admin"}
            </MenuAction>
          )}
          <MenuAction icon="signOutAll" onClick={() => setKind("revoke")}>
            Déconnecter partout
          </MenuAction>
        </DropdownMenuContent>
      </DropdownMenu>
      {kind && <AccountWindow account={account} kind={kind} onClose={() => setKind(null)} />}
    </>
  );
}

/** The two actions of the player sheet, in its grid of buttons. */
export function SheetActions({ account }: { account: Account }) {
  const [kind, setKind] = useState<Kind | null>(null);
  return (
    <>
      {!account.isBot && (
        <button type="button" onClick={() => setKind("points")} className={cn(BUTTON_YELLOW, TALL, "order-1 max-md:col-span-2 md:order-2")}>
          Ajouter des points
        </button>
      )}
      {!account.isMe &&
        (account.banned ? (
          <button type="button" onClick={() => setKind("unban")} className={cn(BUTTON_MAUVE, TALL, "order-3 max-md:mt-1.5")}>
            Lever le bannissement
          </button>
        ) : (
          <button type="button" onClick={() => setKind("ban")} className={cn(BUTTON_PINK, TALL, "order-3 max-md:mt-1.5 max-md:justify-end max-md:bg-transparent max-md:px-0")}>
            Bannir
          </button>
        ))}
      {kind && <AccountWindow account={account} kind={kind} onClose={() => setKind(null)} />}
    </>
  );
}
