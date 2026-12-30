import { expect, test } from "bun:test";

import { readScan } from "./scan";

test("only our three pictures are read", () => {
  expect(readScan("http://10.0.0.2:3000/agent/depot?joueur=JoueurTrois")).toEqual({ kind: "deposit", player: "JoueurTrois" });
  expect(readScan("https://site.test/agent/retrait/ab-12_C")).toEqual({ kind: "ticket", id: "ab-12_C" });
  expect(readScan("https://site.test/wallet?tab=withdraw&agent=1001")).toEqual({ kind: "agent", code: "1001" });
  for (const other of ["", "bonjour", "https://site.test/", "https://site.test/agent/retrait/a/b", "https://site.test/wallet?agent=12x", "javascript:alert(1)"]) {
    expect(readScan(other)).toBeNull();
  }
});
