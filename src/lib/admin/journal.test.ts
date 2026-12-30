import { expect, test } from "bun:test";

import { journalLine, type JournalRow } from "./journal";

const line = (row: Partial<JournalRow>) =>
  journalLine({
    action: "ban",
    status: "ok",
    actorName: "Joueur Un",
    actorEmail: "un@local.test",
    targetTag: "Kevin",
    targetGamerTag: null,
    targetName: null,
    targetEmail: null,
    errorMessage: null,
    details: {},
    ...row,
  });
const plain = (text: string) => text.replaceAll("\u00a0", " ");

test("a sentence and its reason", () => {
  const added = line({ action: "wallet.points.credit", details: { amountMinor: 1500, reason: "Paiement reçu" } });
  expect(plain(added.sentence)).toBe("Joueur Un a ajouté 1 500 points à Kevin");
  expect(added.detail).toBe("Paiement reçu");
  expect(line({ details: { days: 7 } }).sentence).toBe("Joueur Un a désactivé Kevin pour 7 jours");
  expect(plain(line({ action: "wallet.settings.update", details: { currency: "BIF", buyMinorPerPoint: null, sellMinorPerPoint: 10 } }).detail)).toBe(
    "Rachat d’un point : 10 BIF",
  );
});

test("a failure says what was wanted and why it was refused", () => {
  const failed = line({ status: "error", errorMessage: "Refusé." });
  expect(failed.sentence).toBe("Joueur Un a voulu désactiver Kevin");
  expect(failed.detail).toBe("Refusé.");
});

test("an unknown action keeps its name", () => {
  expect(line({ action: "constructor" }).sentence).toBe("Joueur Un : constructor");
});
