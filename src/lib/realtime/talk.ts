/** What people say to each other at a table. Same names on the game server. */
export const TALK = ["chat", "voice", "video"] as const;
export type Talk = (typeof TALK)[number];

export const TALK_NAMES: Record<Talk, { title: string; closed: string; open: string }> = {
  chat: { title: "Chat", closed: "Le chat est fermé.", open: "Le chat est ouvert." },
  voice: { title: "Audio", closed: "L’audio est fermé.", open: "L’audio est ouvert. Ton micro reste coupé." },
  video: { title: "Vidéo", closed: "La vidéo est fermée.", open: "La vidéo est ouverte." },
};

/** « chat,voice », as the table writes it. */
export const readTalk = (text = ""): Talk[] => TALK.filter((name) => text.split(",").includes(name));
