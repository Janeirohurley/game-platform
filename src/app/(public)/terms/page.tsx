import type { Metadata } from "next";
import Link from "next/link";

import LegalPage, { Contact, Facts, Fill, type LegalSection } from "@/components/legal-page";
import s from "@/components/legal.module.css";
import { LEGAL } from "@/lib/legal";
import { MATCHES_NEEDED } from "@/lib/referral/rules";

export const metadata: Metadata = {
  title: "Conditions d’utilisation",
  description: "Les règles et les conditions pour utiliser Game Arena.",
};

const { address, country, court, deletionDays, leftPoints, minAge, noticeDays, operator, paidAge } = LEGAL;

const SECTIONS: LegalSection[] = [
  {
    id: "accepter",
    title: "Ce que tu acceptes",
    content: (
      <>
        <p>
          Ces conditions sont l’accord entre toi et Game Arena. Quand tu crées un compte ou que tu utilises la
          plateforme, tu acceptes de les respecter, avec les règles affichées dans chaque jeu ou chaque communauté.
        </p>
        <p>En créant un compte, tu confirmes que&nbsp;:</p>
        <ul className={s.yes}>
          <li>tu as {minAge} ans ou plus&nbsp;;</li>
          <li>
            tu as lu ces conditions et la <Link href="/privacy">politique de confidentialité</Link>&nbsp;;
          </li>
          <li>tu joues sans tricher et tu respectes les autres joueurs&nbsp;;</li>
          <li>ton pseudo, ton profil et tes parties peuvent être vus par les autres&nbsp;;</li>
          <li>
            aux tables en ligne, les autres peuvent t’entendre, te voir si ta caméra est allumée, et lire tes
            messages&nbsp;;
          </li>
          <li>dans une partie payante, tu peux perdre les points de ton entrée&nbsp;;</li>
          <li>nous pouvons désactiver un compte qui ne respecte pas ces règles.</li>
        </ul>
        <p>Si tu n’es pas d’accord, n’utilise pas Game Arena.</p>
      </>
    ),
  },
  {
    id: "qui",
    title: "Qui gère Game Arena",
    content: (
      <>
        <p>Dans ce texte, «&nbsp;nous&nbsp;» veut dire la personne ou la société qui gère Game Arena.</p>
        <Facts
          rows={[
            ["Qui gère Game Arena", <Fill key="o">{operator}</Fill>],
            ["Adresse", <Fill key="a">{address}</Fill>],
            ["Mail", <Contact key="c" />],
          ]}
        />
      </>
    ),
  },
  {
    id: "service",
    title: "Ce que tu peux faire ici",
    content: (
      <>
        <p>
          Game Arena est une plateforme de jeux à plusieurs. Tu peux y découvrir des parties publiques, trouver d’autres
          joueurs et jouer en temps réel.
        </p>
        <p>
          Jouer gratuitement ne demande aucun point. Sans compte, tu peux jouer sur ton appareil et regarder des parties
          en ligne. Pour prendre une place à une table en ligne, il faut un compte.
        </p>
      </>
    ),
  },
  {
    id: "age",
    title: "L’âge",
    content: (
      <>
        <p>
          Il faut avoir {minAge} ans ou plus pour créer un compte. Si tu n’es pas encore majeur là où tu vis, il te faut
          aussi l’accord d’un parent ou de la personne qui s’occupe de toi.
        </p>
        <p>
          Il faut avoir {paidAge} ans ou plus pour acheter des points, jouer une partie payante ou demander un retrait.
        </p>
        <p>
          Nous pouvons te demander de prouver ton âge. Si tu n’as pas l’âge demandé, nous pouvons désactiver ton compte.
        </p>
      </>
    ),
  },
  {
    id: "compte",
    title: "Ton compte",
    content: (
      <>
        <p>
          C’est à toi de garder les informations de ton compte exactes, et de protéger tes identifiants de connexion.
        </p>
        <p>
          Tu as droit à un seul compte. Ne partage pas ton mot de passe. Ne laisse pas volontairement une autre personne
          utiliser ton compte, et ne vends pas ton compte.
        </p>
        <p>
          Tu es responsable de ce qui se fait avec ton compte, sauf si cela vient d’un problème de sécurité que tu nous
          as signalé rapidement.
        </p>
      </>
    ),
  },
  {
    id: "communaute",
    title: "Les règles entre joueurs",
    content: (
      <>
        <p>Game Arena est un lieu de compétition, mais aussi de respect.</p>
        <p>Tu ne dois pas utiliser la plateforme pour&nbsp;:</p>
        <ul className={s.never}>
          <li>harceler, menacer, insulter ou maltraiter une autre personne&nbsp;;</li>
          <li>partager des propos de haine, des images sexuelles ou violentes&nbsp;;</li>
          <li>te faire passer pour un autre joueur ou pour une organisation&nbsp;;</li>
          <li>envoyer des messages en masse, arnaquer ou tromper volontairement d’autres joueurs&nbsp;;</li>
          <li>publier les informations privées d’une autre personne&nbsp;;</li>
          <li>enregistrer ou partager la voix ou l’image d’un joueur sans son accord&nbsp;;</li>
          <li>partager des logiciels malveillants ou des liens dangereux&nbsp;;</li>
          <li>essayer d’entrer dans le compte d’un autre joueur&nbsp;;</li>
          <li>gêner le fonctionnement de la plateforme&nbsp;;</li>
          <li>faire des choses interdites par la loi.</li>
        </ul>
      </>
    ),
  },
  {
    id: "jouer-juste",
    title: "Jouer sans tricher",
    content: (
      <>
        <p>Les parties en temps réel ont besoin d’un cadre juste et fiable. Tu ne dois pas&nbsp;:</p>
        <ul className={s.never}>
          <li>te servir de triches, de robots ou d’outils automatiques non autorisés&nbsp;;</li>
          <li>profiter d’une faille technique au lieu de nous la signaler&nbsp;;</li>
          <li>manipuler la recherche de joueurs ou fausser le résultat d’une partie&nbsp;;</li>
          <li>t’arranger avec un autre joueur pour gagner des points, des trophées ou un cadeau&nbsp;;</li>
          <li>gêner la connexion d’un autre joueur.</li>
        </ul>
        <p>
          Dans une partie gratuite, la personne qui ouvre la table peut ajouter des robots. À la table, ils portent le
          nom «&nbsp;Ordinateur&nbsp;». Il n’y a pas de robot dans une partie payante.
        </p>
        <p>
          Nous pouvons examiner une activité suspecte et agir quand c’est nécessaire, pour protéger les joueurs et
          garder des parties honnêtes.
        </p>
      </>
    ),
  },
  {
    id: "voix",
    title: "La voix, la caméra et les messages",
    content: (
      <>
        <p>
          À une table en ligne, tu peux parler, allumer ta caméra et écrire des messages. Les personnes qui regardent la
          partie, même sans compte, peuvent aussi t’entendre, te voir et te lire.
        </p>
        <p>
          Tu peux couper ton micro et ta caméra. La personne qui a ouvert la table peut couper le micro d’un joueur. Les
          règles entre joueurs valent aussi pour ce que tu dis, montres et écris.
        </p>
      </>
    ),
  },
  {
    id: "signaler",
    title: "Signaler un joueur",
    content: (
      <>
        <p>
          Si un joueur triche, insulte ou ne joue pas proprement, tu peux le signaler depuis la table ou depuis son
          profil. Choisis la raison et explique ce qui s’est passé.
        </p>
        <p>
          Une personne lit chaque signalement avant de décider. Un signalement ne punit donc personne tout seul. Nous ne
          disons pas à la personne signalée qui l’a signalée.
        </p>
        <p>Signale de bonne foi. Envoyer exprès de faux signalements est aussi contraire aux règles.</p>
      </>
    ),
  },
  {
    id: "desactivation",
    title: "Quand nous désactivons un compte",
    content: (
      <>
        <p>
          Nous pouvons limiter, suspendre ou fermer l’accès à un compte quand nous avons de bonnes raisons de penser
          qu’il ne respecte pas ces conditions, qu’il menace la sécurité de la plateforme ou qu’il fait du tort à
          d’autres joueurs.
        </p>
        <p>
          La durée dépend de ce qui s’est passé&nbsp;: quelques jours, ou pour toujours. Pendant ce temps, tu ne peux
          plus te connecter, et tu ne dois pas créer un autre compte.
        </p>
        <p>
          Nous pouvons aussi exclure un compte faux ou dangereux. L’exclusion est immédiate. Tu ne peux plus entrer, tes
          points sont bloqués et ton adresse mail ne peut plus servir à s’inscrire. Si tu joues une partie payante, tu
          quittes la table et ta mise reste en jeu.
        </p>
        <p>
          Si le compte est effacé, ses points peuvent être rendus aux joueurs qui ont perdu contre lui, ou revenir au
          site.
        </p>
        <p>Nous pouvons annuler les points, les trophées ou les cadeaux gagnés en trichant.</p>
        <p>
          Si tu penses que c’est une erreur, ou pour une question sur tes points, écris-nous. Nous regardons ta demande
          et nous te répondons.
        </p>
      </>
    ),
  },
  {
    id: "suppression",
    title: "Supprimer ton compte",
    content: (
      <>
        <p>
          Tu peux arrêter d’utiliser Game Arena quand tu veux. Pour supprimer ton compte, ouvre ton profil, puis
          «&nbsp;Sécurité&nbsp;». Nous t’envoyons un mail pour vérifier que c’est bien toi.
        </p>
        <p>
          Il faut d’abord finir ta partie payante, et attendre la fin de ta demande de retrait s’il y en a une.
        </p>
        <p>
          Ton compte n’est pas supprimé tout de suite&nbsp;: il attend {deletionDays} jours. Tu es déconnecté partout, et
          les autres joueurs ne voient plus ton profil. Si tu te reconnectes pendant ce temps, la suppression est
          annulée et tu retrouves tout. <Fill>{leftPoints}</Fill>
        </p>
        <p>
          Après {deletionDays} jours, la suppression est définitive. La{" "}
          <Link href="/privacy#suppression">politique de confidentialité</Link> dit ce qui est effacé et ce qui est
          gardé.
        </p>
      </>
    ),
  },
  {
    id: "points",
    title: "Les points",
    content: (
      <>
        <p>
          Les points servent à payer l’entrée des parties payantes. Leurs prix d’achat et de retrait sont affichés sur
          la page «&nbsp;Tes points&nbsp;». Le système les fixe, et ils peuvent changer pour les nouvelles
          demandes.
        </p>
        <p>
          Tu paies hors du site, en suivant la consigne affichée, puis tu écris la référence de ton paiement et le
          numéro qui a payé. Tes points arrivent quand le système a trouvé ton argent. Une référence ne sert qu’une
          fois. Si ta demande est refusée, tu peux lire la raison. Le site ne prélève jamais d’argent tout seul.
        </p>
        <p>
          Tes points sont liés à ton compte. Tu ne peux pas les vendre ni les donner à un autre joueur. Si une erreur
          change ton solde, nous pouvons la corriger, et la raison est notée.
        </p>
      </>
    ),
  },
  {
    id: "parties-payantes",
    title: "Les parties payantes",
    content: (
      <>
        <p>
          Avant de payer, tu vois le prix d’entrée, ce qu’il y a à gagner et la part du site. Il faut une adresse mail
          confirmée, et tu ne peux payer qu’une partie à la fois.
        </p>
        <ul>
          <li>Tes points partent quand tu ouvres la table, ou quand l’hôte t’accepte.</li>
          <li>Ils te sont rendus si tu pars avant le début, ou si la table ferme avant le début.</li>
          <li>Ils sont perdus si tu quittes en pleine partie.</li>
          <li>
            Si ta connexion coupe, tu as un temps court pour revenir&nbsp;: 30 secondes ou 2 minutes, fixé à l’ouverture
            de la table. Après, c’est comme si tu avais quitté.
          </li>
          <li>
            Si la partie est nulle, chaque joueur encore présent reprend son entrée. Celles des joueurs partis sont
            partagées entre eux.
          </li>
          <li>
            Si le site a une panne, ou s’il n’y a plus personne à la fin, la partie ne compte pas et chacun récupère son
            entrée.
          </li>
        </ul>
        <p>Joue seulement ce que tu peux te permettre de perdre.</p>
      </>
    ),
  },
  {
    id: "retrait",
    title: "Retirer tes points",
    content: (
      <>
        <p>
          Tu peux demander un retrait à partir du minimum affiché. Les points demandés sont mis de côté tout de suite,
          et la somme que tu vas recevoir est fixée à ce moment-là. Les points offerts par le parrainage ne se retirent
          pas.
        </p>
        <p>
          Le système vérifie la demande, puis te paie hors du site. Si la demande est refusée, tes points te sont
          rendus et tu peux lire la raison.
        </p>
        <p>Donne-nous des informations de paiement exactes, à ton nom.</p>
        <p>
          Un code secret de 6 chiffres confirme chaque retrait. Garde-le pour toi : personne ne te le demande, ni un
          agent, ni le système.
        </p>
      </>
    ),
  },
  {
    id: "agents",
    title: "Les agents",
    content: (
      <>
        <p>
          Quand les agents sont ouverts, tu peux aussi acheter ou retirer des points chez un agent. Un agent est une
          personne acceptée par le système, qui a un code. Il travaille avec ses propres points et son propre argent.
        </p>
        <ul>
          <li>Vous devez être ensemble, au même endroit. Un agent ne travaille jamais à distance.</li>
          <li>Choisis un agent en qui tu as confiance, et vérifie son nom et son code avant de confirmer.</li>
          <li>Ne donne ton code de retrait qu’à l’agent qui est devant toi.</li>
          <li>Compte l’argent sur place. Une opération confirmée ne s’annule pas.</li>
        </ul>
        <p>
          Si tu envoies de l’argent ou ton code à quelqu’un à distance, le système ne peut pas te rembourser.
        </p>
        <p>
          Un compte agent ne joue pas et n’invite pas d’amis. Chaque agent accepte des conditions en plus de celles-ci
          avant de commencer.
        </p>
      </>
    ),
  },
  {
    id: "parrainage",
    title: "Le parrainage",
    content: (
      <>
        <p>
          Quand le parrainage est ouvert, tu peux inviter un ami avec ton lien ou ton code. Les cadeaux sont en points.
          Ils servent à jouer&nbsp;: tu ne peux pas les retirer, mais tu peux retirer ce que tu gagnes en plus. La page «&nbsp;Invite tes amis&nbsp;» dit qui en reçoit, et combien.
        </p>
        <p>Pour que le cadeau soit gagné, ton ami doit&nbsp;:</p>
        <ul>
          <li>créer un nouveau compte avec ton lien ou ton code&nbsp;;</li>
          <li>confirmer son adresse mail&nbsp;;</li>
          <li>
            finir {MATCHES_NEEDED} parties en ligne, contre {MATCHES_NEEDED} joueurs différents. Toi, tes autres invités
            et les robots ne comptez pas.
          </li>
        </ul>
        <p>
          Le cadeau est celui du jour où ton ami finit. Le nombre d’amis qui te rapportent un cadeau peut être limité.
          Si le parrainage est fermé à ce moment-là, l’administrateur décide.
        </p>
      </>
    ),
  },
  {
    id: "public",
    title: "Ce que tu publies",
    content: (
      <>
        <p>
          Certaines informations que tu publies peuvent être vues par les autres joueurs&nbsp;: ton pseudo, ton profil,
          tes parties et ce que tu fais dans la communauté. Ne publie pas ce que tu ne veux pas montrer.
        </p>
        <p>
          Ton image, ta présentation et tes messages restent à toi. Tu nous permets seulement de les garder et de les
          montrer sur Game Arena, pour faire marcher le site. Tu dois avoir le droit de les utiliser.
        </p>
        <p>Nous pouvons retirer ce qui ne respecte pas ces conditions.</p>
      </>
    ),
  },
  {
    id: "autres",
    title: "Les jeux et contenus des autres",
    content: (
      <>
        <p>Les jeux proposés sur Game Arena peuvent être créés ou fournis par Game Arena, ou par d’autres.</p>
        <p>Les jeux fournis par d’autres peuvent avoir en plus leurs propres règles, licences ou conditions.</p>
      </>
    ),
  },
  {
    id: "disponibilite",
    title: "Quand le site ne marche pas",
    content: (
      <>
        <p>
          Nous travaillons pour que Game Arena reste disponible et fiable. Mais la plateforme peut parfois s’arrêter, à
          cause d’un entretien, d’une amélioration, d’une panne ou d’un événement que nous ne contrôlons pas.
        </p>
        <p>
          Nous pouvons modifier, suspendre ou arrêter une partie de la plateforme quand il y a une bonne raison de le
          faire.
        </p>
      </>
    ),
  },
  {
    id: "propriete",
    title: "Ce qui appartient à Game Arena",
    content: (
      <>
        <p>
          Le nom Game Arena, son image de marque, son interface, son logiciel et ses contenus originaux sont protégés
          par les lois sur la propriété intellectuelle.
        </p>
        <p>
          Tu peux utiliser la plateforme pour ce à quoi elle sert. Mais sans autorisation, tu ne peux pas copier,
          redistribuer, décortiquer le code ou exploiter pour gagner de l’argent les parties protégées du service.
        </p>
      </>
    ),
  },
  {
    id: "garanties",
    title: "Ce que nous ne garantissons pas",
    content: (
      <>
        <p>
          Game Arena est fourni tel qu’il est disponible. Dans les limites permises par la loi applicable, nous ne
          garantissons pas que le service marchera toujours sans coupure et sans erreur, ni sur tous les appareils et
          tous les réseaux.
        </p>
        <p>
          Dans les mêmes limites, nous ne sommes pas responsables de ce que font les autres joueurs, d’une panne de ta
          connexion ou de ton appareil, ni d’un compte utilisé par quelqu’un à qui tu as donné ton mot de passe.
        </p>
        <p>Rien ici n’enlève les droits que la loi te donne, ni ce que nous te devons pour tes points.</p>
      </>
    ),
  },
  {
    id: "changements",
    title: "Quand ces conditions changent",
    content: (
      <>
        <p>
          Nous pouvons mettre à jour ces conditions quand la plateforme, ses fonctions ou ses obligations légales
          changent. Si le changement est important, nous te prévenons sur la plateforme au moins {noticeDays} jours
          avant.
        </p>
        <p>
          Si tu continues à utiliser Game Arena après l’entrée en vigueur des nouvelles conditions, cela veut dire que
          tu les acceptes, dans les limites permises par la loi applicable. Si tu n’es pas d’accord, tu peux supprimer
          ton compte.
        </p>
      </>
    ),
  },
  {
    id: "loi",
    title: "La loi et les désaccords",
    content: (
      <>
        <p>Si quelque chose ne va pas, écris-nous d’abord. Nous cherchons une solution avec toi.</p>
        <p>
          Ces conditions suivent la loi de ce pays&nbsp;: <Fill>{country}</Fill>. Si nous ne trouvons pas d’accord, le
          tribunal de cette ville décide&nbsp;: <Fill>{court}</Fill>, sauf si la loi te permet d’en choisir un autre.
        </p>
        <p>Si une phrase de ce texte n’est pas valable, le reste continue à s’appliquer.</p>
      </>
    ),
  },
  {
    id: "contact",
    title: "Nous contacter",
    content: (
      <>
        <p>
          Pour une question sur ces conditions, sur ton compte ou sur tes points, écris à cette adresse&nbsp;:{" "}
          <Contact />.
        </p>
      </>
    ),
  },
];

export default function TermsPage() {
  return (
    <LegalPage
      page="terms"
      title="Conditions d’utilisation"
      description="Les règles pour utiliser Game Arena, jouer avec les autres et utiliser les points."
      sections={SECTIONS}
    />
  );
}
