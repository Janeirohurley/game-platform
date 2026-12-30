import { expect, test } from "bun:test";

process.env.BETTER_AUTH_SECRET ??= "secret-for-this-test-only";

import { chosenCode, readCode, signCode, verifyCode } from "./invite-code";

test("a signed code comes back, a changed one does not", () => {
  const cookie = signCode("Aline_12");
  expect(verifyCode(cookie)).toBe("Aline_12");
  expect(verifyCode(cookie.replace("Aline", "Kevin"))).toBeNull();
  for (const bad of ["Aline_12", "Aline_12.", "", null, undefined]) expect(verifyCode(bad)).toBeNull();
});

test("a code is made of letters, digits and _", () => {
  expect(readCode(" joueur1 ")).toBe("joueur1");
  for (const bad of ["ab", "a b c", "<script>", "é".repeat(4), "a".repeat(33), 12345, {}]) expect(readCode(bad)).toBeNull();
});

test("the form wins over the link, even when it says « nobody »", () => {
  const cookie = signCode("Aline_12");
  expect(chosenCode(undefined, cookie)).toBe("Aline_12");
  expect(chosenCode("Kevin", cookie)).toBe("Kevin");
  expect(chosenCode("", cookie)).toBe("");
  expect(chosenCode(undefined, null)).toBeNull();
});
