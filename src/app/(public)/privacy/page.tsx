import type { Metadata } from "next";

import LegalPage, { Contact, Facts, Fill, type LegalSection } from "@/components/legal-page";
import s from "@/components/legal.module.css";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  description: "Comment Game Arena recueille, utilise et protège tes informations personnelles.",
};

const { address, answerDays, deletionDays, minAge, noticeDays, operator, providers } = LEGAL;

const SECTIONS: LegalSection[] = [
  {
    id: "essentiel",
    title: "L’essentiel",
    content: (
      <>
        <p>
          Game Arena est fait pour jouer à plusieurs. Pour te donner un compte, te trouver des joueurs, faire marcher
          les parties en temps réel et la communauté, nous avons besoin de certaines informations sur toi et sur ce que
          tu fais ici.
        </p>
        <ul className={s.yes}>
          <li>Nous ne vendons pas tes informations.</li>
          <li>Nous n’utilisons pas de cookies de publicité ni de mesure d’audience.</li>
          <li>Tu choisis si ton profil est public ou privé.</li>
          <li>Tu peux voir, corriger et supprimer tes informations.</li>
        </ul>
      </>
    ),
  },
  {
    id: "responsable",
    title: "Qui est responsable",
    content: (
      <>
        <p>Voici qui décide comment tes informations sont utilisées, et à qui écrire&nbsp;:</p>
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
    id: "donnees",
    title: "Ce que tu nous donnes",
    content: (
      <>
        <ul>
          <li>
            Pour ton compte&nbsp;: ton pseudo, ton adresse mail et ce qui sert à te connecter, comme ton mot de passe ou
            un identifiant de connexion.
          </li>
          <li>
            Pour ton profil, si tu veux&nbsp;: un nom affiché, une image, une couverture, une présentation, ton pays,
            tes langues et tes jeux préférés.
          </li>
          <li>Si un ami t’a invité&nbsp;: le lien entre vos deux comptes.</li>
          <li>Ce que tu choisis de publier dans la communauté, et ce que tu nous écris.</li>
        </ul>
        <p>
          Sans adresse mail, nous ne pouvons pas créer ton compte. Tout ce qui est dans le profil, sauf le pseudo, est
          facultatif.
        </p>
      </>
    ),
  },
  {
    id: "parties",
    title: "Tes parties et tes points",
    content: (
      <>
        <p>
          Quand tu joues, nous gardons les parties que tu rejoins, tes adversaires, tes résultats, tes trophées et ton
          temps de jeu. Nous traitons aussi tes recherches de joueurs et l’état des parties en cours.
        </p>
        <p>
          Si tu utilises les points, nous gardons tes achats, tes entrées, tes gains et tes demandes de retrait, avec la
          note que tu y écris, par exemple un numéro pour te payer. Pour un achat, nous gardons la référence du paiement
          et le numéro qui a payé. L’administrateur peut les voir.
        </p>
        <p>
          Si tu demandes à devenir agent, nous gardons ton nom complet, ton téléphone, ta ville et l’endroit où tu
          travailles. Les joueurs voient ton pseudo, ton code, ta ville et cet endroit. Chez un agent, l’agent voit le
          pseudo du joueur et le montant de l’opération.
        </p>
        <p>
          Pour te trouver des joueurs, nous pouvons regarder le jeu que tu as choisi, si tu es disponible, et des
          informations utiles sur ta session.
        </p>
      </>
    ),
  },
  {
    id: "voix",
    title: "Ta voix, ta caméra et tes messages",
    content: (
      <>
        <p>
          À une table en ligne, ta voix, ta caméra et tes messages passent par nos systèmes pour arriver aux autres. Les
          personnes qui regardent la partie, même sans compte, peuvent t’entendre, te voir et te lire.
        </p>
        <p>Tu peux couper ton micro et ta caméra. Les messages disparaissent quand la table ferme.</p>
      </>
    ),
  },
  {
    id: "signalements",
    title: "Les signalements",
    content: (
      <>
        <p>
          Quand un joueur en signale un autre, nous gardons qui signale, qui est signalé, la raison, le texte écrit, la
          date et la partie concernée. Seuls les administrateurs voient ces informations.
        </p>
        <p>Quand nous désactivons un compte, nous gardons la raison, la durée et la date.</p>
      </>
    ),
  },
  {
    id: "technique",
    title: "Les informations techniques",
    content: (
      <>
        <p>Pour faire marcher le service, le protéger et trouver les pannes, nous pouvons recueillir&nbsp;:</p>
        <ul>
          <li>ton adresse IP&nbsp;;</li>
          <li>ton navigateur, ton appareil et ton système d’exploitation&nbsp;;</li>
          <li>des informations sur ta connexion et sur les pannes&nbsp;;</li>
          <li>des journaux de sécurité et d’erreurs.</li>
        </ul>
        <p>
          Nous notons chaque connexion à ton compte, réussie ou refusée&nbsp;: la date, l’adresse IP et l’appareil. Cela
          nous aide à protéger ton compte et à repérer plusieurs comptes ouverts par la même personne.
        </p>
        <p>
          Dans ton profil, l’onglet «&nbsp;Sécurité&nbsp;» te montre les appareils où ton compte est ouvert. Tu peux les
          déconnecter.
        </p>
      </>
    ),
  },
  {
    id: "utilisation",
    title: "À quoi elles servent",
    content: (
      <>
        <p>Nous utilisons ces informations pour&nbsp;:</p>
        <ul>
          <li>créer et gérer les comptes, et vérifier que c’est bien toi qui te connectes&nbsp;;</li>
          <li>trouver des joueurs et faire marcher les parties en temps réel&nbsp;;</li>
          <li>afficher les profils publics, le classement et l’activité de la communauté&nbsp;;</li>
          <li>compter les points, payer les retraits et donner les cadeaux de parrainage&nbsp;;</li>
          <li>traiter les signalements, trouver les tricheurs et protéger la plateforme&nbsp;;</li>
          <li>trouver les erreurs, les pannes et les lenteurs, et améliorer le site&nbsp;;</li>
          <li>répondre aux demandes d’aide&nbsp;;</li>
          <li>respecter les obligations légales qui s’appliquent.</li>
        </ul>
        <p>
          Nous t’envoyons un mail pour te connecter, pour confirmer ton adresse, pour changer ton mot de passe ou pour
          supprimer ton compte.
        </p>
      </>
    ),
  },
  {
    id: "raisons",
    title: "Pourquoi nous pouvons les utiliser",
    content: (
      <>
        <p>Nous utilisons tes informations pour une de ces raisons&nbsp;:</p>
        <ul>
          <li>elles sont nécessaires pour te fournir le service que tu demandes&nbsp;;</li>
          <li>tu as donné ton accord, par exemple pour ton micro et ta caméra&nbsp;;</li>
          <li>nous devons protéger les joueurs et le site contre la triche et les abus&nbsp;;</li>
          <li>la loi nous le demande.</li>
        </ul>
        <p>Quand c’est ton accord qui compte, tu peux le retirer à tout moment.</p>
      </>
    ),
  },
  {
    id: "visible",
    title: "Ce que les autres voient",
    content: (
      <>
        <p>
          Quand tu joues ou que tu participes à la communauté, certaines informations sont publiques, et c’est
          voulu&nbsp;: ton pseudo, ton image, les jeux que tu choisis, si tu es en ligne, tes parties et ta place au
          classement.
        </p>
        <p>
          Ton profil est public au départ. Tu peux le rendre privé&nbsp;: les autres joueurs ne peuvent plus l’ouvrir,
          et ton nom n’apparaît plus dans le classement. Ton pseudo et ton image restent visibles aux tables où tu
          joues.
        </p>
        <p>
          Évite d’écrire des informations sensibles ou privées dans ton profil public, dans les messages ou ailleurs
          dans la communauté.
        </p>
      </>
    ),
  },
  {
    id: "partage",
    title: "Avec qui nous les partageons",
    content: (
      <>
        <p>
          Avoir un compte ne rend pas tes informations publiques. Nous les partageons avec des services extérieurs
          seulement quand c’est nécessaire pour faire marcher, protéger ou améliorer la plateforme, ou quand la loi
          l’exige.
        </p>
        <p>Voici ces services, et le pays où ils gardent les informations&nbsp;:</p>
        <Facts
          rows={providers.map(({ role, name, country }) => [role, <Fill key={role}>{`${name}, ${country}`}</Fill>])}
        />
        <p>
          Si un joueur choisit une image de profil prise sur un autre site, ton navigateur demande cette image à cet
          autre site, qui peut voir ton adresse IP.
        </p>
      </>
    ),
  },
  {
    id: "pays",
    title: "Dans quels pays",
    content: (
      <>
        <p>Tes informations peuvent donc être traitées dans un autre pays que celui où tu vis.</p>
      </>
    ),
  },
  {
    id: "cookies",
    title: "Les cookies et ton navigateur",
    content: (
      <>
        <p>
          Game Arena garde des informations dans ton navigateur, avec des cookies ou la mémoire locale. Elles servent à
          faire marcher le site&nbsp;:
        </p>
        <ul>
          <li>ta connexion, pendant 30 jours après ta dernière visite&nbsp;;</li>
          <li>le code de l’ami qui t’invite, pendant 30 jours&nbsp;;</li>
          <li>la monnaie choisie pour lire les prix, pendant un an&nbsp;;</li>
          <li>un message sur la suppression de ton compte, pendant un jour au plus&nbsp;;</li>
          <li>tes parties sur cet appareil, tes records et tes réglages, comme le son coupé.</li>
        </ul>
        <p>
          Tu peux les effacer dans les réglages de ton navigateur. Il faudra alors te reconnecter. Les techniques
          exactes peuvent changer quand la plateforme évolue.
        </p>
      </>
    ),
  },
  {
    id: "duree",
    title: "Combien de temps nous les gardons",
    content: (
      <>
        <p>
          Nous gardons les informations aussi longtemps qu’il est raisonnablement nécessaire pour fournir le service, le
          protéger, régler les désaccords, faire respecter les règles et suivre les obligations légales qui
          s’appliquent.
        </p>
        <Facts
          rows={[
            ["Ton compte et ton profil", `Jusqu’à ${deletionDays} jours après ta demande de suppression`],
            ["Les messages d’une table", "Jusqu’à la fermeture de la table"],
            ["Tes parties et tes points", "Gardés sans ton nom après la suppression"],
            [
              "Tes connexions",
              `${LEGAL.connectionDays} jours. Si ton compte est exclu : jusqu’à ce qu’il soit effacé`,
            ],
            ["Les signalements et les sanctions", "Le temps de protéger les joueurs contre les abus répétés"],
            [
              "L’adresse d’un compte exclu",
              "Après l’effacement, nous gardons seulement une empreinte. Elle ne montre pas ton adresse, mais elle empêche de l’utiliser pour une nouvelle inscription",
            ],
          ]}
        />
      </>
    ),
  },
  {
    id: "suppression",
    title: "Quand tu supprimes ton compte",
    content: (
      <>
        <p>
          Tu peux demander à supprimer ton compte dans ton profil, puis «&nbsp;Sécurité&nbsp;». Tu es déconnecté
          partout, les autres joueurs ne voient plus ton profil, et ton compte attend {deletionDays} jours. Pendant ce
          temps, nous gardons tout. Si tu te reconnectes, la suppression est annulée.
        </p>
        <p>
          Après {deletionDays} jours, nous effaçons ton adresse mail, ton mot de passe, ton pseudo, ton profil, tes
          trophées, la note de tes demandes de retrait, le numéro de tes achats et tes informations d’agent. C’est définitif.
        </p>
        <p>
          Nous gardons les résultats des parties et les mouvements de points, sans ton nom, pour que les comptes des
          autres joueurs restent justes.
        </p>
        <p>
          Quand l’administrateur agit sur un compte, le site le note dans un journal, avec l’adresse mail du compte.
          Cette note reste même après la suppression.
        </p>
      </>
    ),
  },
  {
    id: "droits",
    title: "Tes choix et tes droits",
    content: (
      <>
        <p>Selon l’endroit où tu vis et la loi applicable, tu peux avoir le droit de&nbsp;:</p>
        <ul>
          <li>voir tes informations et en recevoir une copie&nbsp;;</li>
          <li>les corriger&nbsp;;</li>
          <li>les faire supprimer&nbsp;;</li>
          <li>refuser ou limiter certaines utilisations&nbsp;;</li>
          <li>te plaindre à l’autorité qui protège les informations personnelles dans ton pays.</li>
        </ul>
        <p>
          Tu peux déjà corriger ton profil et supprimer ton compte toi-même. Pour le reste, écris-nous à <Contact />.
          Nous répondons en {answerDays} jours au plus. Nous pouvons te demander de prouver que c’est bien ton compte.
        </p>
      </>
    ),
  },
  {
    id: "securite",
    title: "Comment nous les protégeons",
    content: (
      <>
        <p>
          Nous prenons des mesures raisonnables, dans la technique et dans notre organisation, pour éviter que tes
          informations soient vues, modifiées, perdues ou divulguées sans autorisation. Par exemple, ton mot de passe
          est gardé sous une forme que personne ne peut lire.
        </p>
        <p>
          Aucun service sur Internet ne peut garantir une sécurité totale. Protège donc aussi tes identifiants et tes
          appareils.
        </p>
      </>
    ),
  },
  {
    id: "enfants",
    title: "Les enfants",
    content: (
      <>
        <p>
          Game Arena n’est pas fait pour les moins de {minAge} ans, et nous ne voulons pas recueillir leurs
          informations. Entre {minAge} ans et la majorité, il faut l’accord d’un parent ou de la personne qui s’occupe
          de toi.
        </p>
        <p>
          Si tu penses qu’un enfant a donné des informations personnelles sans l’autorisation qu’il faut, écris-nous.
          Nous les effacerons.
        </p>
      </>
    ),
  },
  {
    id: "changements",
    title: "Quand ce texte change",
    content: (
      <>
        <p>
          Nous pouvons mettre à jour cette politique quand nos services, nos machines ou nos obligations légales
          changent. Si le changement est important, nous te prévenons sur la plateforme au moins {noticeDays} jours
          avant.
        </p>
        <p>La nouvelle version remplace l’ancienne dès qu’elle entre en vigueur.</p>
      </>
    ),
  },
  {
    id: "contact",
    title: "Nous contacter",
    content: (
      <>
        <p>
          Pour une question sur la confidentialité, pour voir tes informations ou les faire supprimer, écris à cette
          adresse&nbsp;: <Contact />.
        </p>
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <LegalPage
      page="privacy"
      title="Politique de confidentialité"
      description="Les informations que Game Arena recueille, pourquoi nous les utilisons, et les choix que tu as."
      sections={SECTIONS}
    />
  );
}
