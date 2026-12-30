import type { AdminIconName } from "@/components/admin/icons";
import { reward } from "@/components/referral/referral-shared";
import { points, wide } from "@/components/wallet/wallet-shared";
import { gameName, getGameById } from "@/lib/games/registry";
import { formatMoney } from "@/lib/wallet/money";

type Details = Record<string, unknown>;

interface Action {
  /** In the filter. */
  label: string;
  icon: AdminIconName;
  color: string;
  /** What the admin did, then what they wanted to do. `who` is the account. */
  done: (who: string, details: Details) => string;
  wanted: (who: string, details: Details) => string;
  detail?: (details: Details) => string | null;
}

const text = (value: unknown) => (typeof value === "string" && value ? value : null);
const number = (value: unknown) => (typeof value === "number" ? value : null);
const amount = (value: unknown) => (number(value) === null ? "des points" : points(value as number));
const reason = (details: Details) => text(details.reason);
const during = (days: unknown) => (number(days) ? ` pour ${days} jour${(days as number) > 1 ? "s" : ""}` : "");
const game = (id: unknown) => {
  const entry = getGameById(String(id));
  return entry ? gameName(entry) : text(id);
};
const LEVELS: Record<string, string> = { easy: "facile", normal: "normal", hard: "difficile" };
const about = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(", ") || null;

const YELLOW = "#c98a05";
const GREEN = "#12a35a";
const RED = "#e23a2b";
const DARK_RED = "#a92318";
const VIOLET = "#5b3fd0";

const withdrawn = (details: Details) => about(number(details.points) !== null && amount(details.points), reason(details));

const bought = (details: Details) =>
  about(
    number(details.points) !== null && amount(details.points),
    number(details.moneyMinor) !== null && wide(formatMoney(details.moneyMinor as number, String(details.currency))),
    text(details.reference) && `réf. ${details.reference}`,
    reason(details),
  );

export const ACTIONS: Record<string, Action> = {
  ban: {
    label: "Désactivations",
    icon: "close",
    color: DARK_RED,
    done: (who, { days }) => `a désactivé ${who}${during(days)}`,
    wanted: (who) => `a voulu désactiver ${who}`,
    detail: reason,
  },
  unban: {
    label: "Réactivations",
    icon: "done",
    color: GREEN,
    done: (who) => `a réactivé ${who}`,
    wanted: (who) => `a voulu réactiver ${who}`,
  },
  set_role: {
    label: "Rôles",
    icon: "makeAdmin",
    color: VIOLET,
    done: (who, { role }) => (role === "admin" ? `a nommé ${who} admin` : `a retiré le rôle admin : ${who}`),
    wanted: (who, { role }) => (role === "admin" ? `a voulu nommer ${who} admin` : `a voulu retirer le rôle admin : ${who}`),
    detail: ({ role }) => (role === "admin" ? "Joueur → Admin" : role === "user" ? "Admin → Joueur" : null),
  },
  revoke_sessions: {
    label: "Déconnexions",
    icon: "signOutAll",
    color: VIOLET,
    done: (who) => `a déconnecté ${who} partout`,
    wanted: (who) => `a voulu déconnecter ${who}`,
  },
  "wallet.points.credit": {
    label: "Points ajoutés",
    icon: "add",
    color: GREEN,
    done: (who, { amountMinor }) => `a ajouté ${amount(amountMinor)} à ${who}`,
    wanted: (who) => `a voulu ajouter des points à ${who}`,
    detail: reason,
  },
  "wallet.points.debit": {
    label: "Points retirés",
    icon: "points",
    color: RED,
    done: (who, { amountMinor }) => `a retiré ${amount(amountMinor)} à ${who}`,
    wanted: (who) => `a voulu retirer des points à ${who}`,
    detail: reason,
  },
  "wallet.points.adjust": {
    label: "Points : échecs",
    icon: "points",
    color: YELLOW,
    done: (who) => `a changé les points de ${who}`,
    wanted: (who) => `a voulu changer les points de ${who}`,
    detail: reason,
  },
  "wallet.withdrawal.approve": {
    label: "Retraits acceptés",
    icon: "withdrawals",
    color: YELLOW,
    done: (who) => `a accepté le retrait de ${who}`,
    wanted: (who) => `a voulu accepter le retrait de ${who}`,
    detail: withdrawn,
  },
  "wallet.withdrawal.reject": {
    label: "Retraits refusés",
    icon: "withdrawals",
    color: RED,
    done: (who) => `a refusé le retrait de ${who}`,
    wanted: (who) => `a voulu refuser le retrait de ${who}`,
    detail: withdrawn,
  },
  "wallet.withdrawal.paid": {
    label: "Retraits payés",
    icon: "withdrawals",
    color: GREEN,
    done: (who) => `a payé le retrait de ${who}`,
    wanted: (who) => `a voulu noter payé le retrait de ${who}`,
    detail: withdrawn,
  },
  "wallet.deposit.receive": {
    label: "Dépôts reçus",
    icon: "deposits",
    color: GREEN,
    done: (who) => `a reçu l’argent de ${who}`,
    wanted: (who) => `a voulu valider le dépôt de ${who}`,
    detail: bought,
  },
  "wallet.deposit.refuse": {
    label: "Dépôts refusés",
    icon: "deposits",
    color: RED,
    done: (who) => `a refusé le dépôt de ${who}`,
    wanted: (who) => `a voulu refuser le dépôt de ${who}`,
    detail: bought,
  },
  "agent.accept": {
    label: "Agents acceptés",
    icon: "agents",
    color: GREEN,
    done: (who, { code }) => `a accepté ${who} comme agent${text(code) ? `, code ${code}` : ""}`,
    wanted: (who) => `a voulu accepter ${who} comme agent`,
  },
  "agent.refuse": {
    label: "Agents refusés",
    icon: "agents",
    color: RED,
    done: (who) => `a refusé la demande d’agent de ${who}`,
    wanted: (who) => `a voulu refuser la demande d’agent de ${who}`,
    detail: reason,
  },
  "agent.suspend": {
    label: "Agents suspendus",
    icon: "agents",
    color: DARK_RED,
    done: (who) => `a suspendu l’agent ${who}`,
    wanted: (who) => `a voulu suspendre l’agent ${who}`,
  },
  "agent.resume": {
    label: "Agents remis en service",
    icon: "agents",
    color: GREEN,
    done: (who) => `a remis l’agent ${who} en service`,
    wanted: (who) => `a voulu remettre l’agent ${who} en service`,
  },
  "agent.cash": {
    label: "Argent donné aux agents",
    icon: "agents",
    color: YELLOW,
    done: (who) => `a donné de l’argent à l’agent ${who}`,
    wanted: (who) => `a voulu donner de l’argent à l’agent ${who}`,
    detail: bought,
  },
  "agent.settings": {
    label: "Réglages des agents",
    icon: "agents",
    color: VIOLET,
    done: (_, { what, before, after }) =>
      text(before) ? `a changé ${text(what)}, de ${text(before)} à ${text(after)}` : `a choisi ${text(what)} : ${text(after)}`,
    wanted: () => "a voulu changer les réglages des agents",
  },
  "wallet.settings.update": {
    label: "Tarifs",
    icon: "rates",
    color: YELLOW,
    done: () => "a changé les tarifs",
    wanted: () => "a voulu changer les tarifs",
    detail: ({ currency, buyMinorPerPoint, sellMinorPerPoint }) => {
      const money = (value: unknown) => wide(formatMoney(value as number, String(currency)));
      return about(
        number(buyMinorPerPoint) !== null && `Achat d’un point : ${money(buyMinorPerPoint)}`,
        number(sellMinorPerPoint) !== null && `Rachat d’un point : ${money(sellMinorPerPoint)}`,
      );
    },
  },
  "budget.recharge": {
    label: "Recharges du budget",
    icon: "siteAccount",
    color: YELLOW,
    done: (_, { direction, amountMinor }) =>
      direction === "remove" ? `a enlevé ${amount(amountMinor)} du budget` : `a rechargé le budget de ${amount(amountMinor)}`,
    wanted: () => "a voulu changer le budget",
    detail: reason,
  },
  "budget.alert": {
    label: "Alerte du budget",
    icon: "siteAccount",
    color: YELLOW,
    done: (_, { alert }) => (number(alert) === null ? "a enlevé l’alerte du budget" : `a mis l’alerte du budget à ${amount(alert)}`),
    wanted: () => "a voulu changer l’alerte du budget",
  },
  "cash.line": {
    label: "Lignes de caisse",
    icon: "siteAccount",
    color: VIOLET,
    done: (_, { kind, amountMinor, currency }) => {
      const what = kind === "opening" ? "l’argent de départ" : kind === "expense" ? "une dépense" : "une entrée";
      return `a noté ${what} : ${wide(formatMoney(Math.abs(number(amountMinor) ?? 0), String(currency)))}`;
    },
    wanted: () => "a voulu noter une ligne de caisse",
    detail: reason,
  },
  "report.dismiss": {
    label: "Signalements classés",
    icon: "warning",
    color: VIOLET,
    done: (who) => `a classé sans suite un signalement contre ${who}`,
    wanted: (who) => `a voulu classer un signalement contre ${who}`,
  },
  "report.disable": {
    label: "Signalements suivis",
    icon: "warning",
    color: DARK_RED,
    done: (who) => `a désactivé ${who} après un signalement`,
    wanted: (who) => `a voulu désactiver ${who} après un signalement`,
    detail: reason,
  },
  "account.delete": {
    label: "Comptes à supprimer",
    icon: "close",
    color: DARK_RED,
    done: (who) => `a mis le compte de ${who} dans les comptes à supprimer`,
    wanted: (who) => `a voulu mettre le compte de ${who} dans les comptes à supprimer`,
    detail: reason,
  },
  "referral.settings.update": {
    label: "Parrainage",
    icon: "rates",
    color: VIOLET,
    done: (_, { open }) => `a réglé le parrainage, ${open ? "ouvert" : "fermé"}`,
    wanted: () => "a voulu régler le parrainage",
    detail: ({ inviterAmount, friendAmount }) => {
      const gift = (value: unknown) => reward(number(value));
      return about(
        number(inviterAmount) !== null && `Celui qui invite : ${gift(inviterAmount)}`,
        number(friendAmount) !== null && `Ami : ${gift(friendAmount)}`,
      );
    },
  },
  "referral.pay": {
    label: "Cadeaux payés",
    icon: "rates",
    color: GREEN,
    done: (who) => `a payé le parrainage de ${who}`,
    wanted: () => "a voulu payer un parrainage",
    detail: ({ inviter }) => about(text(inviter) && `Invité par ${inviter}`),
  },
  "referral.refuse": {
    label: "Cadeaux refusés",
    icon: "rates",
    color: RED,
    done: (who) => `a refusé le parrainage de ${who}`,
    wanted: () => "a voulu refuser un parrainage",
    detail: ({ inviter }) => about(text(inviter) && `Invité par ${inviter}`),
  },
  "paid.open": {
    label: "Parties payantes ouvertes",
    icon: "rates",
    color: GREEN,
    done: () => "a ouvert les parties payantes",
    wanted: () => "a voulu ouvrir les parties payantes",
  },
  "paid.close": {
    label: "Parties payantes fermées",
    icon: "rates",
    color: RED,
    done: () => "a fermé les parties payantes",
    wanted: () => "a voulu fermer les parties payantes",
  },
  "paid.settings": {
    label: "Règles des parties payantes",
    icon: "rates",
    color: YELLOW,
    done: (_, { what, before, after }) =>
      text(before) ? `a changé ${text(what)}, de ${text(before)} à ${text(after)}` : `a choisi ${text(what)} : ${text(after)}`,
    wanted: () => "a voulu changer les règles des parties payantes",
  },
  "paid.refund": {
    label: "Entrées rendues",
    icon: "rates",
    color: VIOLET,
    done: (_, { number: match }) => `a rendu les entrées de la partie ${number(match) ?? ""}`,
    wanted: (_, { number: match }) => `a voulu rendre les entrées de la partie ${number(match) ?? ""}`,
    detail: reason,
  },
  "paid.result.late": {
    label: "Résultats trop tard",
    icon: "warning",
    color: YELLOW,
    done: () => "a reçu un résultat après avoir rendu les entrées",
    wanted: () => "a reçu un résultat trop tard",
    detail: ({ gameId }) => about(game(gameId), "rien n’a été versé"),
  },
  "bot.create": {
    label: "Robots créés",
    icon: "robot",
    color: VIOLET,
    done: (who, { mode }) => (mode === "attached" ? `a mis un robot à la place de ${who}` : `a créé le robot ${who}`),
    wanted: () => "a voulu créer un robot",
    detail: ({ gameId, difficulty }) => about(game(gameId), LEVELS[String(difficulty)]),
  },
  "bot.update": {
    label: "Robots réglés",
    icon: "robot",
    color: VIOLET,
    done: (who) => `a réglé le robot ${who}`,
    wanted: (who) => `a voulu régler le robot ${who}`,
    detail: ({ difficulty, enabled }) =>
      about(LEVELS[String(difficulty)] && `Niveau ${LEVELS[String(difficulty)]}`, enabled === true ? "allumé" : enabled === false && "éteint"),
  },
  "bot.bind": {
    label: "Robots donnés à un compte",
    icon: "robot",
    color: VIOLET,
    done: (who) => `a mis un robot à la place de ${who}`,
    wanted: (who) => `a voulu mettre un robot à la place de ${who}`,
  },
  "bot.delete": {
    label: "Robots supprimés",
    icon: "robot",
    color: DARK_RED,
    done: (who) => `a supprimé le robot ${who}`,
    wanted: (who) => `a voulu supprimer le robot ${who}`,
  },
  "bot.provision": {
    label: "Réserve de robots",
    icon: "robot",
    color: VIOLET,
    done: (_, { created }) => `a ajouté ${number(created) ?? "des"} robot${created === 1 ? "" : "s"} à la réserve`,
    wanted: () => "a voulu remplir la réserve de robots",
    detail: ({ gameId }) => game(gameId),
  },
};

export interface JournalRow {
  action: string;
  status: string;
  actorName: string | null;
  actorEmail: string;
  targetTag: string | null;
  targetGamerTag: string | null;
  targetName: string | null;
  targetEmail: string | null;
  errorMessage: string | null;
  details: Details;
}

/** A line of the journal as a sentence. An unknown action shows its own name. */
export function journalLine(row: JournalRow) {
  const { details } = row;
  const failed = row.status !== "ok";
  const actor = row.actorName ?? row.actorEmail;
  const who = row.targetTag ?? row.targetGamerTag ?? row.targetName ?? row.targetEmail ?? "un compte";
  const action = Object.hasOwn(ACTIONS, row.action) ? ACTIONS[row.action] : undefined;
  return {
    sentence: `${actor} ${action ? (failed ? action.wanted : action.done)(who, details) : `: ${row.action}`}`,
    detail: (failed ? row.errorMessage : (action?.detail?.(details) ?? reason(details))) ?? "",
    icon: action?.icon ?? ("journal" as const),
    color: failed ? "#8f86a6" : (action?.color ?? "#6b6380"),
    failed,
  };
}
