/** The pictures of the site a player can choose; any other must be online. */
export const AVATARS = [
  { src: "/pieces/avatar-visage-1.svg", label: "Visage 1" },
  { src: "/pieces/avatar-visage-2.svg", label: "Visage 2" },
  { src: "/pieces/avatar-visage-3.svg", label: "Visage 3" },
  { src: "/pieces/avatar-visage-4.svg", label: "Visage 4" },
  { src: "/pieces/avatar-visage-5.svg", label: "Visage 5" },
  { src: "/pieces/avatar-visage-6.svg", label: "Visage 6" },
  { src: "/pieces/avatar-pion-jaune.svg", label: "Pion jaune" },
  { src: "/pieces/avatar-pion-bleu.svg", label: "Pion bleu" },
  { src: "/pieces/avatar-pion-vert.svg", label: "Pion vert" },
  { src: "/pieces/avatar-pion-rouge.svg", label: "Pion rouge" },
];

export const COVERS = [
  { src: "/pieces/couverture-verte.svg", label: "Verte" },
  { src: "/pieces/couverture-violette.svg", label: "Violette" },
  { src: "/pieces/couverture-orange.svg", label: "Orange" },
  { src: "/pieces/couverture-bleue.svg", label: "Bleue" },
];

/** Shown while a player has chosen nothing. */
export const DEFAULT_AVATAR = AVATARS[0].src;
export const DEFAULT_COVER = COVERS[0].src;

export const isSiteImage = (images: typeof AVATARS, src: string) =>
  images.some((image) => image.src === src);
