/**
 * À MODIFIER avant la mise en ligne : tout ce qui change dans les deux textes.
 *
 * Les mots entre [crochets] sont des exemples à remplacer. Tant qu'il en reste,
 * ils sont surlignés en orange sur les pages. Efface aussi les crochets.
 */
export const LEGAL = {
  /** Qui gère Game Arena. */
  operator: "[Ton nom complet ou ta société]",
  /** L'adresse postale. */
  address: "[Rue, ville, pays]",
  /** L'adresse mail où les joueurs t'écrivent. */
  contact: "[contact@ton-site.com]",
  /** Le pays dont la loi s'applique. */
  country: "[Ton pays]",
  /** La ville du tribunal, si un désaccord ne se règle pas entre vous. */
  court: "[Ta ville]",

  /** Les services extérieurs. Les noms viennent du code : vérifie-les. */
  providers: [
    { role: "Envoi des mails", name: "[Resend]", country: "[Pays]" },
    { role: "Voix et caméra", name: "[LiveKit]", country: "[Pays]" },
    { role: "Serveur de jeu", name: "[Render]", country: "[Pays]" },
    { role: "Site", name: "[Vercel]", country: "[Pays]" },
    { role: "Base de données", name: "[Nom de l’hébergeur]", country: "[Pays]" },
  ],

  /** Ce que deviennent les points quand un joueur supprime son compte. */
  leftPoints:
    "Tes points t’attendent pendant ce temps. Après, ceux que tu n’as pas réclamés reviennent au compte du site.",
  /** Combien de jours un compte attend avant d’être vidé. Le site et les textes suivent ce nombre. */
  deletionDays: 30,

  /** L'âge pour créer un compte. */
  minAge: 13,
  /** L'âge pour acheter des points, jouer une partie payante ou faire un retrait. */
  paidAge: 18,
  /** Combien de jours avant un changement important les joueurs sont prévenus. */
  noticeDays: 15,
  /** En combien de jours tu réponds à une demande sur les informations. */
  answerDays: 30,

  /** Le jour où chaque texte a changé pour la dernière fois. */
  updated: { terms: "2026-12-30", privacy: "2026-12-30" },
};
