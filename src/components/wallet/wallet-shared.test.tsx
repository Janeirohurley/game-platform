import { describe, expect, it } from "bun:test";

import { WalletApiError } from "@/lib/wallet/api-client";
import { errorText, kindLabel, points, signedPoints } from "./wallet-shared";

describe("signedPoints", () => {
  it("follows what moved in the wallet", () => {
    expect(signedPoints(900)).toBe("+900");
    // The typographic minus, U+2212.
    expect(signedPoints(-50)).toBe("\u221250");
    expect(signedPoints(0)).toBe("0");
  });
});

describe("kindLabel", () => {
  it("shows a credit of the administrator as added points", () => {
    expect(kindLabel("adjustment", 500)).toBe("Points ajoutés");
    expect(kindLabel("adjustment", -500)).toBe("Ajustement");
    expect(kindLabel("refund", 500)).toBe("Points rendus");
    expect(kindLabel("adjustment", 500, { referralId: "1" })).toBe("Parrainage");
    expect(kindLabel("adjustment", -500, { kind: "agent", reason: "Retrait chez l’agent 1001" })).toBe("Retrait chez l’agent 1001");
  });
});

describe("errorText", () => {
  it("never shows the English message of the server", () => {
    const error = new WalletApiError("Insufficient funds", "insufficient_funds", 409);
    expect(errorText(error)).toBe("Tu n’as pas assez de points.");
    expect(errorText(new Error("boom"))).toBe("Ça n’a pas marché. Réessaie.");
  });

  it("gives the minimum when the server refuses a small withdrawal", () => {
    const error = new WalletApiError("x", "validation", 400, { minWithdrawalPoints: 500 });
    expect(errorText(error)).toBe("Le minimum est 500 points.");
  });
});

it("writes one point without an s", () => {
  expect([points(0), points(1), points(2)]).toEqual(["0 point", "1 point", "2 points"]);
});
