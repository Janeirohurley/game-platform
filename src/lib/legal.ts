/**
 * Tout ce qui change dans les deux textes.
 *
 * Un mot entre [crochets] reste à remplir : il est surligné en orange sur les pages.
 */
export const LEGAL = {
  /** Qui gère Game Arena. */
  operator: "Janeiro Hurley",
  /** L'adresse postale. */
  address: "Burundi",
  /** L'adresse mail où les joueurs t'écrivent. */
  contact: "ndabubahajanvier@gmail.com",
  /** Le pays dont la loi s'applique. */
  country: "Burundi",
  /** La ville du tribunal, si un désaccord ne se règle pas entre vous. */
  court: "Gitega",

  /** Les services extérieurs. Les noms viennent du code : vérifie-les. */
  providers: [
    { role: "Envoi des mails", name: "Gmail (Google)", country: "États-Unis" },
    { role: "Voix et caméra", name: "LiveKit, sur notre serveur chez Hostinger", country: "Allemagne" },
    { role: "Site, serveur de jeu et base de données", name: "Hostinger", country: "Allemagne" },
  ],

  /** Ce que deviennent les points quand un joueur supprime son compte. */
  leftPoints:
    "Tes points t’attendent pendant ce temps. Après, ceux que tu n’as pas réclamés reviennent au compte du site.",
  /** Combien de jours un compte attend avant d’être vidé. Le site et les textes suivent ce nombre. */
  deletionDays: 30,
  /** Combien de jours l’historique des connexions est gardé. Pour un compte exclu : jusqu’à ce qu’il soit effacé. */
  connectionDays: 90,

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
