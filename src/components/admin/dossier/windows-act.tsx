"use client";

/** The windows which change something on the account. */
import { useEffect, useRef, useState } from "react";
import Link from "next/link";

import { count, points } from "@/components/wallet/wallet-shared";
import { banUserAction, deleteAccountAction, revokeUserSessionsAction, setUserRoleAction, unbanUserAction } from "@/lib/admin/actions";
import { readBudgetAction } from "@/lib/admin/budget-actions";
import { givesOf, several } from "@/lib/admin/dossier";
import {
  eraseAction,
  excludeAction,
  freezeAction,
  keepAccountAction,
  liftAction,
  noteAction,
  readDecisionAction,
  unfreezeAction,
} from "@/lib/admin/dossier-actions";
import { formatDate, formatDay } from "@/lib/admin/format";
import { adjustPointsAction, approveWithdrawalAction, markWithdrawalPaidAction, rejectWithdrawalAction } from "@/lib/admin/points-actions";
import { parseInteger } from "@/lib/admin/url-params";
import { LEGAL } from "@/lib/legal";
import { newId } from "@/lib/new-id";
import { formatMoney, isAmountMinor, minorToMajorString, parseMajorToMinor } from "@/lib/wallet/money";
import { cn } from "cn";
import type { AdminIconName } from "../icons";
import type { ActionResult } from "../modal";
import { gameLabel, ofName } from "../ui";
import s from "./dossier.module.css";
import { Dot } from "./parts";
import { Facts, Foot, Form, Option, Pick, Reading, said, useDesk, useRead, useSend, Why, Window } from "./window-parts";
import { OpenButton, type WindowName } from "./windows-context";

const GREEN = "#12a35a";
const YELLOW = "#c98a05";
const VIOLET = "#5b3fd0";
const OWN = "C’est ton propre compte.";

function Act({ name, icon, color, title, no, children }: { name: WindowName; icon: AdminIconName; color: string; title: string; no?: string | false; children: string }) {
  return (
    <OpenButton name={name} className={s.act} disabled={Boolean(no)}>
      <Dot icon={icon} color={color} />
      <b>{title}</b>
      <span>{no || children}</span>
    </OpenButton>
  );
}

const LinkAct = ({ href, icon, title, children }: { href: string; icon: AdminIconName; title: string; children: string }) => (
  <Link href={href} className={s.act}>
    <Dot icon={icon} color={VIOLET} />
    <b>{title}</b>
    <span>{children}</span>
  </Link>
);

/** « Agir sur le compte »: everything, and why something is not possible now. */
export function ActionsWindow() {
  const { file } = useDesk();
  const { name, excluded, disabled, frozen, isAdmin, isMe, isBot, leaving, live, waiting, devices } = file;
  const own = isMe && OWN;
  const stuck = live.length ? `Attends la fin de sa partie n° ${count(live[0].number)}.` : waiting.length ? "Traite d’abord son retrait." : "";
  const access = disabled ? (
    <Act name="enable" icon="done" color={GREEN} title="Réactiver le compte" no={excluded && "Lève d’abord l’exclusion."}>
      Il peut se reconnecter tout de suite.
    </Act>
  ) : (
    <Act name="disable" icon="close" color="#a92318" title="Désactiver pour un temps" no={own || (excluded && "Il est déjà exclu.")}>
      Il ne peut plus entrer. Son dossier et ses points l’attendent.
    </Act>
  );
  return (
    <Window wide title={`Agir sur ${name}`}>
      {!isBot && (
        <>
          <p className={s.grp}>Ses points</p>
          <Act name="points" icon="add" color={GREEN} title="Ajouter ou retirer des points" no={own || (excluded && "Compte exclu : utilise « Effacer ».")}>
            Vente, cadeau ou correction, avec la raison.
          </Act>
          {frozen ? (
            <Act name="unfreeze" icon="lock" color={GREEN} title="Débloquer ses points" no={own || (excluded && "Lève d’abord l’exclusion.")}>
              Il pourra de nouveau payer une partie et demander un retrait.
            </Act>
          ) : (
            <Act name="freeze" icon="lock" color={YELLOW} title="Bloquer ses points" no={own}>
              Il joue encore gratuitement, mais ne paie et ne retire plus rien. Bien pour vérifier.
            </Act>
          )}
        </>
      )}
      <p className={s.grp}>Son accès</p>
      {!isBot && (
        <Act name="logout" icon="signOutAll" color={VIOLET} title="Déconnecter partout" no={!devices && "Il n’est connecté nulle part."}>
          Tous ses appareils sortent. Il peut revenir tout de suite.
        </Act>
      )}
      {access}
      {!isBot && (
        <>
          <Act
            name="role"
            icon="makeAdmin"
            color={VIOLET}
            title={isAdmin ? "Retirer le rôle admin" : "Nommer admin"}
            no={own || ((excluded || disabled) && "Pas pour un compte bloqué.")}
          >
            {isAdmin ? "Il n’aura plus accès à l’administration." : "Il pourra tout faire ici."}
          </Act>
          <p className={s.grp}>Il s’en va</p>
          {leaving ? (
            <Act name="stay" icon="back" color={GREEN} title="Annuler l’effacement">
              Le compte reste, avec ses points.
            </Act>
          ) : (
            <Act
              name="leave"
              icon="clock"
              color={YELLOW}
              title="Préparer l’effacement"
              no={own || (excluded ? "Exclu : tu peux l’effacer sans attendre." : stuck)}
            >
              {`Seulement si le joueur le demande. ${LEGAL.deletionDays} jours pour changer d’avis.`}
            </Act>
          )}
          <p className={s.grp}>Tu le fais partir</p>
          {excluded ? (
            <Act name="lift" icon="back" color={GREEN} title="Lever l’exclusion">
              Si tu t’es trompé. Possible jusqu’à l’effacement.
            </Act>
          ) : (
            <Act name="exclude" icon="ban" color="#e23a2b" title="Exclure" no={own || (isAdmin && "Retire d’abord son rôle admin.")}>
              Compte faux ou dangereux. Bloqué tout de suite, sans retour.
            </Act>
          )}
          <Act name="erase" icon="erase" color="#14102b" title="Effacer définitivement" no={!excluded && "Exclus d’abord le compte."}>
            {`Sans attendre ${LEGAL.deletionDays} jours. Rien ne peut l’annuler.`}
          </Act>
        </>
      )}
      <p className={s.grp}>Son dossier</p>
      <Act name="note" icon="note" color={VIOLET} title="Écrire une note" no={own}>
        Pour toi et les autres admins.
      </Act>
      {!isBot && (
        <Act name="export" icon="download" color={VIOLET} title="Exporter ses mouvements">
          Un tableau pour ton tableur.
        </Act>
      )}
      <LinkAct href={file.journalHref} icon="journal" title="Voir le journal">
        Ce que les admins ont fait sur ce compte.
      </LinkAct>
      {file.publicHref && (
        <LinkAct href={file.publicHref} icon="site" title="Voir son profil public">
          Comme les autres joueurs le voient.
        </LinkAct>
      )}
    </Window>
  );
}

/** 0, which is refused, for anything but an amount of this currency. */
function parseMoney(text: string, currency: string): number {
  try {
    return parseMajorToMinor(text, currency);
  } catch {
    return 0;
  }
}

export function PointsWindow() {
  const { file } = useDesk();
  // One key as long as the window is open: sent twice, it sells once.
  const [idempotencyKey] = useState(newId);
  const site = useRead(readBudgetAction);
  const [direction, setDirection] = useState<"credit" | "debit">("credit");
  const [kind, setKind] = useState<"sale" | "gift" | "correction">("sale");
  const [text, setText] = useState("");
  const [why, setWhy] = useState("");
  /** Null as long as the usual price is kept. */
  const [paid, setPaid] = useState<string | null>(null);
  const { busy, error, send } = useSend();

  const add = direction === "credit";
  const sale = add && kind === "sale";
  const amount = parseInteger(text);
  const known = Number.isSafeInteger(amount) && amount > 0;
  const after = file.balance + (add ? amount : -amount);
  const currency = site?.currency ?? "";
  const usual = amount * (site?.buyMinorPerPoint ?? 0);
  const moneyMinor = paid === null ? (isAmountMinor(usual) ? usual : 0) : parseMoney(paid, currency);
  const problem =
    text.trim() && !known
      ? "Écris un nombre entier, plus grand que 0."
      : after < 0
        ? `Impossible : il n’a que ${points(file.balance)}.`
        : add && site === null
          ? "Le budget ne se lit pas. Ferme cette fenêtre et recommence."
          : add && site && amount > site.budget
            ? `Le budget n’a que ${points(site.budget)}. Recharge-le d’abord.`
            : null;

  return (
    <Window title={`Points ${ofName(file.name)}`} lead={`Solde actuel : ${points(file.balance)}`}>
      <Form
        onSubmit={() => {
          const common = { targetUserId: file.id, amount, direction, reason: why.trim(), idempotencyKey };
          void send(
            () => adjustPointsAction(sale ? { ...common, kind, moneyMinor, currency } : { ...common, kind: add ? kind : "correction" }),
            `${file.name} : ${add ? "+" : "−"}${points(amount)}.`,
          );
        }}
      >
        <Pick label="Ajouter ou retirer" options={[["credit", "Ajouter"], ["debit", "Retirer"]]} value={direction} onChange={setDirection} />
        {add && <Pick label="C’est quoi ?" options={[["sale", "Vente"], ["gift", "Cadeau"], ["correction", "Correction"]]} value={kind} onChange={setKind} />}
        <label className="block">
          <span className={s.lab}>Combien de points ?</span>
          <input className={s.f} inputMode="numeric" autoComplete="off" value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        <label className="block">
          <span className={s.lab}>{sale ? "Référence du paiement (si tu en as une)" : "Pourquoi ?"}</span>
          <input className={s.f} maxLength={240} autoComplete="off" value={why} onChange={(event) => setWhy(event.target.value)} />
        </label>
        <p className={s.hint}>{file.name} verra ce mouvement dans son historique{!sale && ", et lira ce texte dans son mail"}.</p>
        <div className={cn(s.tell, problem ? s.bad : s.g)} aria-live="polite">
          {problem ?? (
            <>
              <p>
                Nouveau solde <b className={s.num}>{points(after)}</b>
              </p>
              {sale && known && currency && (
                <p>
                  Argent reçu <b className={s.num}>{moneyMinor ? formatMoney(moneyMinor, currency) : "à écrire"}</b>
                </p>
              )}
            </>
          )}
        </div>
        {sale && known && !problem && currency && (
          paid === null ? (
            <button type="button" className={s.link} onClick={() => setPaid(minorToMajorString(usual, currency))}>
              ou un autre montant reçu
            </button>
          ) : (
            <label className="block">
              <span className={s.lab}>Argent reçu, en {currency}</span>
              <input className={s.f} inputMode="decimal" autoComplete="off" value={paid} onChange={(event) => setPaid(event.target.value)} />
            </label>
          )
        )}
        <Foot
          label={add ? (sale ? "Vendre" : "Donner") : "Retirer"}
          ready={known && !problem && (!add || Boolean(site)) && (sale ? moneyMinor > 0 : said(why))}
          busy={busy}
          error={error}
        />
      </Form>
    </Window>
  );
}

/** A question, two buttons. */
function Confirm({ title, lead, label, tone, facts, action, done }: {
  title: string;
  lead: string;
  label: string;
  tone?: "y" | "r";
  facts?: Parameters<typeof Facts>[0]["items"];
  action: () => Promise<ActionResult>;
  done?: string;
}) {
  const { busy, error, send } = useSend();
  return (
    <Window title={title} lead={lead}>
      <Form onSubmit={() => void send(action, done)}>
        {facts && <Facts items={facts} />}
        <Foot label={label} tone={tone} busy={busy} error={error} />
      </Form>
    </Window>
  );
}

export function FreezeWindow() {
  const { file } = useDesk();
  const [why, setWhy] = useState("");
  const { busy, error, send } = useSend();
  const [asked] = file.waiting;
  return (
    <Window title={`Bloquer les points ${ofName(file.name)} ?`} lead="Le temps de vérifier. Tu peux débloquer quand tu veux.">
      <Form onSubmit={() => void send(() => freezeAction({ userId: file.id, reason: why }))}>
        <Facts
          items={[
            ["done", "Il peut entrer et jouer gratuitement."],
            ["close", "Il ne peut plus payer une partie ni demander un retrait."],
            ["info", "Ce qu’une partie en cours lui doit arrive quand même, mais reste bloqué."],
            asked ? ["warning", `Son retrait de ${asked.money} attend ta réponse. Ne le paie pas avant d’avoir vérifié.`] : null,
          ]}
        />
        <Why value={why} onChange={setWhy} placeholder="Retrait demandé sans achat, je vérifie…" hint="Le joueur lit ce texte sur sa page « Tes points » et dans son mail." />
        <Foot label="Bloquer" tone="r" ready={said(why)} busy={busy} error={error} />
      </Form>
    </Window>
  );
}

export function UnfreezeWindow() {
  const { file } = useDesk();
  return (
    <Confirm
      title={`Débloquer les points ${ofName(file.name)} ?`}
      lead={`${points(file.balance)} redeviennent libres tout de suite.`}
      label="Débloquer"
      action={() => unfreezeAction(file.id)}
    />
  );
}

export function LogoutWindow() {
  const { file } = useDesk();
  return (
    <Confirm
      title={`Déconnecter ${file.name} partout ?`}
      lead="Tous ses appareils sortent tout de suite. Il peut se reconnecter après."
      label="Déconnecter"
      tone="r"
      action={() => revokeUserSessionsAction({ userId: file.id })}
      done="C’est fait, il est déconnecté partout."
    />
  );
}

const DAYS = [["1", "1 jour"], ["7", "7 jours"], ["30", "30 jours"], ["0", "Toujours"]] as const;

export function DisableWindow() {
  const { file } = useDesk();
  const [choice, setChoice] = useState<(typeof DAYS)[number][0] | "other">("7");
  const [other, setOther] = useState("");
  const [why, setWhy] = useState("");
  const { busy, error, send } = useSend();
  const days = choice === "other" ? parseInteger(other) : Number(choice);
  const valid = choice !== "other" || (days >= 1 && days <= 3650);
  return (
    <Window
      title={`Désactiver ${file.name} ?`}
      lead="Il est déconnecté et ne peut plus entrer pendant ce temps. S’il joue une partie payante, elle va à sa fin."
    >
      <Form onSubmit={() => void send(() => banUserAction({ userId: file.id, reason: why.trim(), days: days || undefined }), "Le compte est désactivé.")}>
        <Pick label="Pendant combien de temps ?" options={DAYS} value={choice === "other" ? "" : choice} onChange={setChoice} />
        {choice === "other" ? (
          <label className="mt-2.5 flex items-center gap-3 font-semibold">
            <input autoFocus className={cn(s.f, "w-28!")} inputMode="numeric" aria-label="Nombre de jours" value={other} onChange={(event) => setOther(event.target.value)} />
            jours, 3 650 au plus
          </label>
        ) : (
          <button type="button" className={s.link} onClick={() => setChoice("other")}>
            ou un autre nombre de jours
          </button>
        )}
        <Why value={why} onChange={setWhy} placeholder="Insultes répétées en partie…" />
        <p className={cn(s.tell, s.y2)}>
          Pour un compte faux ou dangereux, choisis plutôt « Exclure » : désactiver ne bloque ni sa place dans une partie ni un retrait déjà
          demandé.
        </p>
        <Foot label="Désactiver" tone="r" ready={valid && said(why)} busy={busy} error={error} />
      </Form>
    </Window>
  );
}

export function EnableWindow() {
  const { file } = useDesk();
  return (
    <Confirm
      title={`Réactiver ${file.name} ?`}
      lead="Il pourra se reconnecter tout de suite."
      label="Réactiver"
      action={() => unbanUserAction({ userId: file.id })}
      done="Il peut se reconnecter."
    />
  );
}

export function RoleWindow() {
  const { file } = useDesk();
  const { isAdmin, name, id } = file;
  return (
    <Confirm
      title={isAdmin ? `Retirer le rôle admin ${ofName(name)} ?` : `Nommer ${name} admin ?`}
      lead={isAdmin ? "Il n’aura plus accès à l’administration." : "Il pourra tout faire ici : tarifs, retraits, points et comptes."}
      label={isAdmin ? "Retirer" : "Nommer admin"}
      tone={isAdmin ? "r" : "y"}
      action={() => setUserRoleAction({ userId: id, role: isAdmin ? "user" : "admin" })}
      done="Le rôle est changé."
    />
  );
}

export function LeaveWindow() {
  const { file } = useDesk();
  // The day of the click, kept while the window is open.
  const [day] = useState(() => formatDay(new Date(Date.now() + LEGAL.deletionDays * 86_400_000)));
  return (
    <Confirm
      title={`Préparer l’effacement ${ofName(file.name)} ?`}
      lead="Seulement si le joueur te l’a demandé."
      facts={[
        ["signOutAll", "Il est déconnecté partout maintenant."],
        ["clock", `Il a ${LEGAL.deletionDays} jours, jusqu’au ${day}. S’il se reconnecte, il garde tout.`],
        ["erase", `Après, son compte est vidé.${file.balance ? ` Ses ${points(file.balance)} reviennent au compte du site.` : ""}`],
      ]}
      label="Préparer"
      tone="r"
      action={() => deleteAccountAction({ userId: file.id })}
      done={`Compte à effacer le ${day}.`}
    />
  );
}

export function StayWindow() {
  const { file } = useDesk();
  return (
    <Confirm
      title="Annuler l’effacement ?"
      lead="Le compte reste comme avant, avec ses points."
      label="Garder le compte"
      action={() => keepAccountAction(file.id)}
    />
  );
}

export function LiftWindow() {
  const { file } = useDesk();
  const [why, setWhy] = useState("");
  const { busy, error, send } = useSend();
  return (
    <Window
      title="Lever l’exclusion ?"
      lead="Il pourra entrer de nouveau, avec la même adresse. Ses points restent bloqués jusqu’à ce que tu les débloques."
    >
      <Form onSubmit={() => void send(() => liftAction({ userId: file.id, reason: why }))}>
        <Why value={why} onChange={setWhy} placeholder="Erreur de ma part, j’ai relu les parties…" />
        <Foot label="Lever" ready={said(why)} busy={busy} error={error} />
      </Form>
    </Window>
  );
}

export function NoteWindow() {
  const { file } = useDesk();
  const [text, setText] = useState("");
  const { busy, error, send } = useSend();
  return (
    <Window title="Écrire une note" lead="Seuls les admins la lisent.">
      <Form onSubmit={() => void send(() => noteAction({ userId: file.id, text }))}>
        <label className="block">
          <span className={s.lab}>Ta note</span>
          <textarea className={s.f} rows={4} maxLength={500} value={text} onChange={(event) => setText(event.target.value)} />
        </label>
        <Foot label="Garder" ready={said(text)} busy={busy} error={error} />
      </Form>
    </Window>
  );
}

type Decision = NonNullable<Awaited<ReturnType<typeof readDecisionAction>>>;

export function WithdrawalWindow() {
  const { file } = useDesk();
  const facts = useRead(() => readDecisionAction(file.id));
  const [asked] = file.waiting;
  const [choice, setChoice] = useState<"ok" | "paid" | "no" | "">(asked?.approved ? "paid" : "");
  const [why, setWhy] = useState("");
  const { busy, error, send } = useSend();
  if (!asked) return <Window title="Plus de retrait en attente" lead="Quelqu’un y a déjà répondu." />;
  const toCheck = facts?.facts.length ?? 0;
  const done = { ok: "Accepté. Il reste à le payer.", paid: "Noté payé.", no: "Refusé, les points sont rendus.", "": "" }[choice];
  return (
    <Window title={`Retrait de ${asked.money}`} lead={`${points(asked.points)}, demandé le ${formatDate(asked.at)}.`}>
      <Form
        onSubmit={() =>
          void send(
            () =>
              choice === "ok"
                ? approveWithdrawalAction(asked.id)
                : choice === "paid"
                  ? // They read just above that the points are blocked.
                    markWithdrawalPaidAction(asked.id, file.frozen)
                  : rejectWithdrawalAction({ requestId: asked.id, reason: why }),
            done,
          )
        }
      >
        {toCheck > 0 && <p className={cn(s.tell, s.y2)}>{several(toCheck, "fait")} à vérifier sur ce compte avant de payer.</p>}
        {file.frozen && <p className={cn(s.tell, s.y2)}>Ses points sont bloqués : vérifie son dossier avant de payer.</p>}
        {asked.approved ? (
          <Option name="d" checked={choice === "paid"} onChange={() => setChoice("paid")} title="C’est payé">
            Tu lui as envoyé l’argent hors du site.
          </Option>
        ) : (
          <Option name="d" checked={choice === "ok"} onChange={() => setChoice("ok")} title="Accepter">
            Tu devras ensuite lui envoyer l’argent, puis le noter payé.
          </Option>
        )}
        <Option name="d" checked={choice === "no"} onChange={() => setChoice("no")} title="Refuser">
          Les points reviennent sur son compte. Il lit ta raison.
        </Option>
        {choice === "no" && (
          <label className="block">
            <span className={s.lab}>Pourquoi ?</span>
            <textarea className={s.f} rows={2} maxLength={240} value={why} onChange={(event) => setWhy(event.target.value)} />
          </label>
        )}
        <Foot label="Valider" ready={choice !== "" && (choice !== "no" || said(why))} busy={busy} error={error} />
      </Form>
    </Window>
  );
}

// ---------------------------------------------------------------------------
// Excluding, erasing
// ---------------------------------------------------------------------------

type PointsChoice = "keep" | "players" | "site" | "";

/** Three ways, one advice, and never a choice made in place of the administrator. */
function usePointsChoice(decision: Decision | null | undefined, balance: number, final: boolean) {
  const [what, setWhat] = useState<PointsChoice>(final ? "" : "keep");
  const [chosen, setTo] = useState<string[] | null>(null);
  const owed = decision?.owed ?? [];
  const to = chosen ?? owed.filter(({ tied }) => !tied).map(({ userId }) => userId);
  const given = givesOf(balance, to, owed);
  const wanted = owed.filter(({ userId }) => to.includes(userId)).reduce((sum, { amount }) => sum + amount, 0);
  const honest = owed.some(({ tied }) => !tied);

  const fields = !balance ? (
    <p className={s.tell}>Il ne reste aucun point sur ce compte.</p>
  ) : (
    <fieldset>
      <legend className={s.lab}>Que deviennent ses {points(balance)} ?</legend>
      {decision && decision.boughtPoints > 0 && (
        <p className={cn(s.hint, "mt-0!")}>
          Sur tout ce qu’il a reçu, {points(decision.boughtPoints)} ont été achetés{decision.bought ? `, pour ${decision.bought}` : ""}.
        </p>
      )}
      {!final && (
        <Option name="what" checked={what === "keep"} onChange={() => setWhat("keep")} title="Les garder bloqués" best>
          Personne ne les utilise. Tu décides plus tard, avant d’effacer.
        </Option>
      )}
      {owed.length > 0 && (
        <Option name="what" checked={what === "players"} onChange={() => setWhat("players")} title="Les rendre aux joueurs qui ont perdu contre lui" best={final && honest}>
          Tu choisis à qui. Les autres points {final ? "reviennent au compte du site" : "restent bloqués"}.
        </Option>
      )}
      <Option name="what" checked={what === "site"} onChange={() => setWhat("site")} title="Les reprendre dans le compte du site" best={final && !honest}>
        {final ? `Comme pour un joueur qui part après ${LEGAL.deletionDays} jours.` : "Le joueur les perd, même ceux qu’il a payés."}
      </Option>
      {what === "players" && (
        <>
          <div className={s.checks}>
            {owed.map(({ userId, name, won, amount, tied }) => (
              <label key={userId}>
                <input
                  type="checkbox"
                  checked={to.includes(userId)}
                  onChange={(event) => setTo(event.target.checked ? [...to, userId] : to.filter((one) => one !== userId))}
                />
                <span>
                  {name}
                  <small>
                    {several(won, "partie")} perdue{won > 1 && "s"}
                    {tied && ", compte lié à lui"}
                  </small>
                </span>
                <b className={s.num}>{count(amount)}</b>
              </label>
            ))}
          </div>
          <p className={cn(s.tell, wanted > balance && s.bad)} aria-live="polite">
            {wanted > balance
              ? `Il n’a que ${points(balance)} : enlève quelqu’un.`
              : `${points(wanted)} rendus, ${count(balance - wanted)} ${final ? "au compte du site" : "restent bloqués"}.`}
          </p>
        </>
      )}
    </fieldset>
  );
  return { what: what || "site", to: what === "players" ? to : [], fields, ready: !balance || (what === "players" ? given !== null : what !== "") } as const;
}

const REASONS = ["Faux compte", "Plusieurs comptes", "Triche ou blocage", "Insultes ou menaces", "Autre"] as const;

/** What happens to the seat he holds now. */
function seatText({ playing, number, gameId, entry, players }: ReturnType<typeof useDesk>["file"]["live"][number]) {
  if (!playing) return `Il attend à une table de ${gameLabel(gameId)}. Il est retiré tout de suite, et son entrée de ${count(entry)} revient sur son compte, mais bloquée.`;
  const others = players - 1;
  return `Il joue la partie n° ${count(number)}, ${gameLabel(gameId)}. Il est retiré de la table tout de suite. Son entrée de ${count(entry)} reste dans la cagnotte, et ${others > 1 ? `les ${others} autres finissent` : "l’autre joueur gagne"}.`;
}

export function ExcludeWindow() {
  const { file } = useDesk();
  const { name, live, waiting } = file;
  const decision = useRead(() => readDecisionAction(file.id));
  const [step, setStep] = useState(1);
  const [kind, setKind] = useState<(typeof REASONS)[number] | "">("");
  const [why, setWhy] = useState("");
  const [withdrawal, setWithdrawal] = useState<"refuse" | "keep">("refuse");
  const [typed, setTyped] = useState("");
  const { busy, error, send } = useSend();
  const asked = waiting.reduce((sum, one) => sum + one.points, 0);
  const back = live.filter(({ playing }) => !playing).reduce((sum, { entry }) => sum + entry, 0);
  const balance = file.balance + back + (withdrawal === "refuse" ? asked : 0);
  const choice = usePointsChoice(decision, balance, false);

  // Each step starts at its top, on its first field.
  const steps = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (step === 1) return;
    steps.current?.closest("dialog")?.scrollTo(0, 0);
    steps.current?.querySelector<HTMLElement>("input, textarea")?.focus({ preventScroll: true });
  }, [step]);

  if (!decision) return <Reading value={decision} />;
  const ready = step === 1 ? kind !== "" && said(why) : step === 2 ? choice.ready : typed.trim() === name;

  return (
    <Window wide title={`Exclure ${name}`}>
      <div className={s.steps} role="img" aria-label={`Étape ${step} sur 3`}>
        {[1, 2, 3].map((one) => (
          <i key={one} className={one <= step ? s.on : undefined} />
        ))}
      </div>
      <Form
        onSubmit={() => {
          if (!ready) return;
          if (step < 3) setStep(step + 1);
          else if (kind) {
            void send(() => excludeAction({ userId: file.id, kind, reason: why, withdrawal, points: choice.what, pointsTo: [...choice.to], typed }));
          }
        }}
      >
        <div ref={steps}>
          {step === 1 && (
            <>
              <p className={s.lead}>Pour un compte faux ou dangereux. Le blocage est immédiat, et se reconnecter n’y change rien.</p>
              <Pick wrap label="Pour quelle raison ?" options={REASONS.map((text) => [text, text] as const)} value={kind} onChange={setKind} />
              <Why value={why} onChange={setWhy} placeholder="Ce que tu as vu et vérifié…" label="Explique en une phrase" />
              {decision.facts.length > 0 && (
                <>
                  <p className={s.lab}>Gardé avec le dossier</p>
                  <Facts items={decision.facts.map((title) => ["note", title] as const)} />
                </>
              )}
            </>
          )}
          {step === 2 && (
            <>
              {live.map((seat) => (
                <p key={seat.id} className={cn(s.tell, s.bl)}>
                  {seatText(seat)}
                </p>
              ))}
              {waiting.length > 0 && (
                <fieldset>
                  <legend className={s.lab}>
                    {waiting.length > 1
                      ? `Ses ${waiting.length} retraits, ${points(asked)}`
                      : `Son retrait de ${points(asked)}, ${waiting[0].money}`}
                  </legend>
                  <Option name="wd" checked={withdrawal === "refuse"} onChange={() => setWithdrawal("refuse")} title="Le refuser" best>
                    Les points reviennent sur son compte, mais bloqués.
                  </Option>
                  <Option name="wd" checked={withdrawal === "keep"} onChange={() => setWithdrawal("keep")} title="Le laisser en attente">
                    Tu décides dans « Retraits ». Rien n’est versé tout seul.
                  </Option>
                </fieldset>
              )}
              {live.length || waiting.length || balance ? choice.fields : <p className={s.tell}>Rien en cours sur ce compte.</p>}
            </>
          )}
          {step === 3 && (
            <>
              <p className={s.lab}>Tout de suite</p>
              <Facts
                items={[
                  ["signOutAll", "Il est déconnecté partout et ne peut plus entrer."],
                  ["lock", "Ses points sont bloqués."],
                  ["ban", "Son adresse mail ne peut plus servir à s’inscrire."],
                  ["note", "Ses mouvements, ses parties et ses connexions restent dans son dossier."],
                ]}
              />
              <p className={cn(s.tell, s.y2)}>
                Ce que ça n’empêche pas : il peut ouvrir un autre compte avec une autre adresse mail. Sa fiche montrera « même connexion » s’il
                n’a pas changé de réseau.
                {decision.linked > 0 &&
                  ` ${count(decision.linked)} ${decision.linked > 1 ? "autres comptes sur cette connexion ne sont pas exclus" : "autre compte sur cette connexion n’est pas exclu"} : regarde chaque fiche.`}
              </p>
              <label className="block">
                <span className={s.lab}>Écris {name} pour confirmer</span>
                <input className={s.f} autoComplete="off" autoCapitalize="off" spellCheck={false} value={typed} onChange={(event) => setTyped(event.target.value)} />
              </label>
            </>
          )}
        </div>
        <Foot
          label={step < 3 ? "Continuer" : "Exclure"}
          tone={step < 3 ? "y" : "r"}
          ready={ready}
          busy={busy}
          error={error}
          back={step > 1 ? () => setStep(step - 1) : undefined}
        />
      </Form>
    </Window>
  );
}

export function EraseWindow() {
  const { file } = useDesk();
  const decision = useRead(() => readDecisionAction(file.id));
  const [typed, setTyped] = useState("");
  const { busy, error, send } = useSend();
  const choice = usePointsChoice(decision, file.balance, true);
  if (!decision) return <Reading value={decision} />;
  const stuck = file.waiting.length
    ? "Son retrait attend encore. Refuse-le ou paie-le d’abord."
    : file.live.length
      ? "Sa partie payante n’est pas finie. Attends la fin."
      : null;
  return (
    <Window wide title={`Effacer ${file.name} pour toujours`} lead="Rien ne peut l’annuler, même toi.">
      <Form onSubmit={() => void send(() => eraseAction({ userId: file.id, pointsTo: [...choice.to], typed }))}>
        <div className={s.grid2}>
          <div>
            <p className={s.lab}>Effacé</p>
            <Facts items={[["close", "Pseudo, photo, profil et notes"], ["close", "Adresse mail et mot de passe"], ["close", "Connexions et appareils"]]} />
          </div>
          <div>
            <p className={s.lab}>Gardé, sans son nom</p>
            <Facts
              items={[
                ["done", "Mouvements de points et parties"],
                ["done", "Signalements et journal des admins"],
                ["done", "Une empreinte de son adresse, pour qu’elle ne serve plus"],
              ]}
            />
          </div>
        </div>
        {stuck ? <p className={cn(s.tell, s.bad)}>{stuck}</p> : choice.fields}
        <label className="block">
          <span className={s.lab}>Écris EFFACER pour confirmer</span>
          <input className={s.f} autoComplete="off" spellCheck={false} value={typed} onChange={(event) => setTyped(event.target.value)} />
        </label>
        <Foot label="Effacer" tone="r" ready={!stuck && choice.ready && typed === "EFFACER"} busy={busy} error={error} />
      </Form>
    </Window>
  );
}
