import { points, wide } from "@/components/wallet/wallet-shared";
import { LEGAL } from "@/lib/legal";
import { formatMoney } from "@/lib/wallet/money";

/**
 * Every mail which tells somebody what happened to their account. An
 * administrator switches each one off in « Mails » (rule `mail:<kind>` of
 * lib/site-rules.ts). The keys which are also in the journal leave by
 * themselves with their line (see lib/admin/audit.ts).
 *
 * The mails without which nobody can sign in are not here: they always leave.
 */
type Details = Record<string, unknown>;

export interface Mail {
  group: "Compte" | "Sécurité" | "Points et argent" | "Agents" | "Parrainage";
  /** For the administrator: when it leaves. */
  when: string;
  /** Also the subject. */
  title: string;
  text: (details: Details) => string;
  /** What the administrator wrote is in the mail. */
  reason?: true;
  /** The button. None: there is nothing to do on the site. */
  link?: readonly [href: string, label: string];
  /** For the preview of the administrator. */
  example?: Details;
}

const amount = (value: unknown) => (typeof value === "number" ? points(value) : "Des points");
const paid = ({ moneyMinor, currency }: Details) =>
  typeof moneyMinor === "number" && typeof currency === "string" ? ` (${wide(formatMoney(moneyMinor, currency))})` : "";
const during = (days: unknown) => (typeof days === "number" && days > 0 ? ` pendant ${days} jour${days > 1 ? "s" : ""}` : "");

const POINTS = ["/wallet", "Voir mes points"] as const;
const SIGN_IN = ["/sign-in", "Me connecter"] as const;
const PROFILE = ["/profile", "Voir mon profil"] as const;
const AGENT = ["/agent", "Ouvrir mon espace agent"] as const;
const MONEY = { points: 500, moneyMinor: 5000, currency: "BIF" };

export const MAILS: Record<string, Mail> = {
  ban: {
    group: "Compte",
    when: "Un compte est désactivé",
    title: "Ton compte est désactivé",
    text: ({ days }) => `Tu ne peux plus te connecter${during(days)}. Tes points restent sur ton compte.`,
    reason: true,
    example: { days: 7, reason: "Insultes répétées en partie." },
  },
  unban: {
    group: "Compte",
    when: "Un compte est réactivé",
    title: "Ton compte est de nouveau ouvert",
    text: () => "Tu peux te reconnecter et jouer.",
    link: SIGN_IN,
  },
  "account.exclude": {
    group: "Compte",
    when: "Un compte est exclu",
    title: "Ton compte est exclu",
    text: () => "Tu ne peux plus te connecter à Game Arena, et tu ne peux pas créer un autre compte avec cette adresse.",
    reason: true,
    example: { reason: "Plusieurs comptes utilisés dans la même partie." },
  },
  "account.lift": {
    group: "Compte",
    when: "Une exclusion est levée",
    title: "Tu peux revenir",
    text: () => "Ton compte n’est plus exclu. Tu peux te reconnecter.",
    reason: true,
    link: SIGN_IN,
    example: { reason: "Erreur de notre part, on a relu les parties." },
  },
  "account.delete": {
    group: "Compte",
    when: "Une suppression de compte est demandée",
    title: "Ton compte va être supprimé",
    text: () => `Il sera effacé dans ${LEGAL.deletionDays} jours. Pour le garder, reconnecte-toi avant.`,
    link: SIGN_IN,
  },
  "account.keep": {
    group: "Compte",
    when: "Un compte à supprimer est gardé",
    title: "Ton compte est gardé",
    text: () => "La suppression est annulée. Tu retrouves tout comme avant.",
    link: SIGN_IN,
  },
  "account.erase": {
    group: "Compte",
    when: "Un compte est effacé",
    title: "Ton compte est effacé",
    text: () => "Ton nom, ton adresse et ton profil ne sont plus sur Game Arena. C’est le dernier mail que tu reçois de nous.",
  },
  set_role: {
    group: "Compte",
    when: "Le rôle admin est donné ou retiré",
    title: "Ton rôle a changé",
    text: ({ role }) => (role === "admin" ? "Tu as maintenant le rôle admin de Game Arena." : "Tu n’as plus le rôle admin de Game Arena."),
    example: { role: "admin" },
  },

  revoke_sessions: {
    group: "Sécurité",
    when: "Un compte est déconnecté partout",
    title: "Tu as été déconnecté partout",
    text: () => "Tous tes appareils sont déconnectés. Reconnecte-toi pour continuer.",
    link: SIGN_IN,
  },
  "password.change": {
    group: "Sécurité",
    when: "Un mot de passe est changé",
    title: "Ton mot de passe a changé",
    text: () => "Si ce n’est pas toi, écris-nous tout de suite.",
    link: SIGN_IN,
  },
  "code.change": {
    group: "Sécurité",
    when: "Un code secret est choisi ou changé",
    title: "Ton code secret a changé",
    text: () => "C’est le code demandé quand tes points sortent. Si ce n’est pas toi, écris-nous tout de suite.",
    link: PROFILE,
  },

  "account.freeze": {
    group: "Points et argent",
    when: "Les points sont bloqués",
    title: "Tes points sont bloqués",
    text: () => "Pour le moment, tu ne peux pas acheter, retirer ou payer une partie. Tu peux encore jouer gratuitement.",
    reason: true,
    link: POINTS,
    example: { reason: "Retrait demandé sans achat, on vérifie." },
  },
  "account.unfreeze": {
    group: "Points et argent",
    when: "Les points sont débloqués",
    title: "Tes points sont débloqués",
    text: () => "Tu peux de nouveau acheter, retirer et payer une partie.",
    link: POINTS,
  },
  "wallet.points.credit": {
    group: "Points et argent",
    when: "Le système ajoute des points",
    title: "Tu as reçu des points",
    text: ({ amountMinor }) => `${amount(amountMinor)} en plus sur ton compte.`,
    reason: true,
    link: POINTS,
    example: { amountMinor: 500, reason: "Cadeau de bienvenue." },
  },
  "wallet.points.debit": {
    group: "Points et argent",
    when: "Le système retire des points",
    title: "Des points ont été retirés",
    text: ({ amountMinor }) => `${amount(amountMinor)} en moins sur ton compte.`,
    reason: true,
    link: POINTS,
    example: { amountMinor: 200, reason: "Points ajoutés deux fois." },
  },
  "wallet.deposit.ask": {
    group: "Points et argent",
    when: "Un achat de points est envoyé",
    title: "Ton achat est bien envoyé",
    text: (details) => `${amount(details.points)}${paid(details)}. On vérifie ton paiement, puis tes points arrivent.`,
    link: POINTS,
    example: MONEY,
  },
  "wallet.deposit.receive": {
    group: "Points et argent",
    when: "Un achat de points est accepté",
    title: "Tes points sont arrivés",
    text: (details) => `${amount(details.points)}${paid(details)} en plus sur ton compte.`,
    link: POINTS,
    example: MONEY,
  },
  "wallet.deposit.refuse": {
    group: "Points et argent",
    when: "Un achat de points est refusé",
    title: "Ton achat est refusé",
    text: (details) => `${amount(details.points)}${paid(details)} : on n’a pas pu l’accepter.`,
    reason: true,
    link: POINTS,
    example: { ...MONEY, reason: "Aucun paiement avec cette référence." },
  },
  "wallet.withdrawal.ask": {
    group: "Points et argent",
    when: "Un retrait est demandé",
    title: "Ton retrait est bien demandé",
    text: (details) => `${amount(details.points)} mis de côté. Tu reçois la réponse bientôt. Si ce n’est pas toi, écris-nous tout de suite.`,
    link: POINTS,
    example: MONEY,
  },
  "wallet.withdrawal.approve": {
    group: "Points et argent",
    when: "Un retrait est accepté",
    title: "Ton retrait est accepté",
    text: (details) => `${amount(details.points)}. Il reste à te payer : ça arrive.`,
    link: POINTS,
    example: MONEY,
  },
  "wallet.withdrawal.reject": {
    group: "Points et argent",
    when: "Un retrait est refusé",
    title: "Ton retrait est refusé",
    text: (details) => `${amount(details.points)} de retour sur ton compte.`,
    reason: true,
    link: POINTS,
    example: { ...MONEY, reason: "Le numéro de téléphone ne va pas." },
  },
  "wallet.withdrawal.paid": {
    group: "Points et argent",
    when: "Un retrait est payé",
    title: "Ton retrait est payé",
    text: (details) => `${amount(details.points)} : l’argent est parti vers toi.`,
    link: POINTS,
    example: MONEY,
  },
  "paid.refund": {
    group: "Points et argent",
    when: "Une partie payante bloquée est remboursée",
    title: "Ton entrée est rendue",
    text: () => "Une partie payante est restée bloquée. Chacun reprend ses points, personne ne gagne.",
    reason: true,
    link: POINTS,
    example: { reason: "Le serveur s’est arrêté pendant la partie." },
  },

  "agent.deposit": {
    group: "Agents",
    when: "Un joueur achète chez un agent",
    title: "Tes points sont arrivés",
    text: (details) => `${amount(details.points)}${paid(details)}, achetés chez l’agent ${details.code}.`,
    link: POINTS,
    example: { ...MONEY, code: "1001" },
  },
  "agent.withdrawal": {
    group: "Agents",
    when: "Un joueur retire chez un agent",
    title: "Ton retrait chez l’agent est fait",
    text: (details) => `${amount(details.points)}${paid(details)}, retirés chez l’agent ${details.code}. Si ce n’est pas toi, écris-nous tout de suite.`,
    link: POINTS,
    example: { ...MONEY, code: "1001" },
  },
  "agent.ask": {
    group: "Agents",
    when: "Quelqu’un demande à être agent",
    title: "Ta demande d’agent est envoyée",
    text: () => "On la lit, puis tu reçois la réponse.",
  },
  "agent.accept": {
    group: "Agents",
    when: "Un agent est accepté",
    title: "Tu es agent",
    text: ({ code }) => `Ton code d’agent est ${code}. Donne-le aux joueurs.`,
    link: AGENT,
    example: { code: "1001" },
  },
  "agent.refuse": {
    group: "Agents",
    when: "Un agent est refusé",
    title: "Ta demande d’agent est refusée",
    text: () => "Tu peux continuer à jouer comme avant.",
    reason: true,
    example: { reason: "Il y a déjà un agent dans ton quartier." },
  },
  "agent.suspend": {
    group: "Agents",
    when: "Un agent est suspendu",
    title: "Ton compte agent est suspendu",
    text: () => "Tu ne peux plus servir de joueurs pour le moment.",
  },
  "agent.resume": {
    group: "Agents",
    when: "Un agent reprend",
    title: "Ton compte agent est de nouveau en service",
    text: () => "Tu peux de nouveau servir des joueurs.",
    link: AGENT,
  },
  "agent.cash.ask": {
    group: "Agents",
    when: "Un agent demande son argent",
    title: "Ta demande au bureau est prête",
    text: (details) => `${amount(details.points)}${paid(details)}. Ton code est dans ton espace agent, donne-le au bureau.`,
    link: AGENT,
    example: MONEY,
  },
  "agent.cash": {
    group: "Agents",
    when: "Un agent reçoit son argent",
    title: "Le bureau t’a payé",
    text: (details) => `${amount(details.points)}${paid(details)} rendus au bureau.`,
    link: AGENT,
    example: MONEY,
  },
  "agent.commission": {
    group: "Agents",
    when: "Un agent reçoit ses commissions",
    title: "Tes commissions sont arrivées",
    text: (details) => `${amount(details.points)} en plus sur ton compte.`,
    link: AGENT,
    example: { points: 120 },
  },

  "referral.gift": {
    group: "Parrainage",
    when: "Un cadeau de parrainage arrive",
    title: "Ton cadeau de parrainage est arrivé",
    text: (details) => `${amount(details.points)} offerts sur ton compte. Ils servent à jouer.`,
    link: POINTS,
    example: { points: 10 },
  },
  "referral.none": {
    group: "Parrainage",
    when: "Un cadeau de parrainage est refusé",
    title: "Pas de cadeau pour ce parrainage",
    text: () => "On a regardé ton parrainage et aucun cadeau n’est donné cette fois.",
  },
};

export const mailRule = (kind: string) => `mail:${kind}`;

/** What the administrator wrote. A sale has a payment reference there, not a reason. */
export const mailReason = (mail: Mail, { reason, kind }: Details) =>
  mail.reason && kind !== "sale" && typeof reason === "string" && reason ? reason : null;
