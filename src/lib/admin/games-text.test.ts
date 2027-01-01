import { expect, test } from "bun:test";

import { failedText, gamesSummary, heldText, savedText, spreadText } from "./games-text";

const games = (...hidden: string[]) =>
  ["Ludo", "Dames", "Tetris"].map((name) => ({ name, online: true, hidden: hidden.includes(name) }));

test("the sentence under the title stays true", () => {
  expect(gamesSummary(games(), [])).toBe("3 jeux, tous jouables en ligne.");
  expect(gamesSummary(games("Ludo"), [])).toBe("2 jeux jouables en ligne, 1 caché\u00a0: Ludo.");
  expect(gamesSummary(games("Ludo", "Dames"), ["chat"])).toBe(
    "1 jeu jouable en ligne, 2 cachés\u00a0: Ludo, Dames. Chat coupé pour tous.",
  );
  expect(gamesSummary(games("Ludo", "Dames", "Tetris"), ["video"])).toBe(
    "Les 3 jeux sont cachés. Personne ne peut jouer. Vidéo coupée pour tous.",
  );
  expect(gamesSummary([...games(), { name: "Go", online: false, hidden: false }], [])).toBe(
    "4 jeux, 3 jouables en ligne.",
  );
});

test("how far a setting goes", () => {
  expect(spreadText("chat", false, 6, 6)).toBe("Partout");
  expect(spreadText("chat", false, 5, 6)).toBe("5 jeux sur 6");
  expect(spreadText("chat", false, 1, 6)).toBe("1 jeu sur 6");
  expect(spreadText("chat", false, 0, 6)).toBe("Aucun jeu");
  expect(spreadText("video", true, 6, 6)).toBe("Coupée pour tous");
});

test("saved, refused and held", () => {
  expect(savedText("game", false, "Ludo")).toBe("Ludo est caché.");
  expect(savedText("video", true, null)).toBe("La vidéo est ouverte pour tous les jeux.");
  expect(failedText("voice", true, "Dames")).toBe("L’audio de Dames n’a pas changé, il est toujours ouvert.");
  expect(failedText("video", false, "Ikibuguzo")).toBe("La vidéo d’Ikibuguzo n’a pas changé, elle est toujours coupée.");
  expect(heldText("video")).toBe("La vidéo est coupée pour tous. Rouvre-la d’abord en haut.");
});
