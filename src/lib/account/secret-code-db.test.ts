import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";

import { checkAdminCode, confirmAdminCode, digitsAt, doorIsOpen, openDoor, startAdminCode, toLetters } from "@/lib/admin/app-code";
import { db } from "@/lib/db";
import { user } from "@/lib/db/schema/auth";
import { adminCodes, secretCodes } from "@/lib/db/schema/codes";
import { checkSecretCode, chooseSecretCode, createSecretCodeLink, hasSecretCode, tooSimple } from "./secret-code";

const LOCAL = /@(localhost|127\.0\.0\.1)(:|\/)/.test(process.env.DATABASE_URL ?? "");
const suite = LOCAL ? describe : describe.skip;
const ID = `test-code-${randomUUID()}`;

test("the digits of the apps (RFC 6238 and RFC 4648)", () => {
  const secret = Buffer.from("12345678901234567890");
  expect([59, 1111111109, 1234567890, 20000000000].map((at) => digitsAt(secret, Math.floor(at / 30)))).toEqual(["287082", "081804", "005924", "353130"]);
  expect(toLetters(Buffer.from("foobar"))).toBe("MZXW6YTBOI");
});

test("codes a thief tries first are refused", () => {
  expect(["000000", "777777", "123456", "987654"].every(tooSimple)).toBe(true);
  expect(["194728", "112233", "135790"].some(tooSimple)).toBe(false);
});

suite("the codes (local database)", () => {
  beforeAll(async () => {
    await db.insert(user).values({ id: ID, name: "Aline", email: `${ID}@test.invalid`, role: "admin" });
  });
  afterAll(async () => {
    await db.delete(user).where(eq(user.id, ID));
  });

  test("the code secret: chosen once, changed with the old one, locked after five errors", async () => {
    expect(await hasSecretCode(ID)).toBe(false);
    await expect(checkSecretCode(ID, "194728")).rejects.toThrow("Choisis d’abord");
    await chooseSecretCode(ID, "194728");
    await checkSecretCode(ID, "194728");
    const [row] = await db.select().from(secretCodes).where(eq(secretCodes.userId, ID));
    expect(row.hash).not.toContain("194728");

    // Someone who found the phone open cannot replace it.
    await expect(chooseSecretCode(ID, "555123")).rejects.toThrow("déjà un code");
    await expect(chooseSecretCode(ID, "555123", { old: "000001" })).rejects.toThrow("reste 4 essais");
    await chooseSecretCode(ID, "555123", { old: "194728" });

    // Sent together, they are still counted one by one.
    const wrong = await Promise.allSettled(Array.from({ length: 6 }, () => checkSecretCode(ID, "194728")));
    expect(wrong.every(({ status }) => status === "rejected")).toBe(true);
    await expect(checkSecretCode(ID, "555123")).rejects.toThrow("Trop d’erreurs");
  });

  test("the link of the mail replaces a forgotten code, once, and only its own", async () => {
    const link = (await createSecretCodeLink(ID))!;
    await expect(chooseSecretCode(ID, "864213", { link: `${Date.now() + 9_999_999}.${link.split(".")[1]}` })).rejects.toThrow("plus valable");
    await expect(chooseSecretCode(ID, "864213", { link: "" })).rejects.toThrow("plus valable");
    await chooseSecretCode(ID, "864213", { link });
    await checkSecretCode(ID, "864213");
    await expect(chooseSecretCode(ID, "111222", { link })).rejects.toThrow("plus valable");
  });

  test("the phone of an admin: the digits work once, the door is for one session, the paper brings a new phone", async () => {
    const digitsOf = (letters: string, more = 0) => {
      const bits = [...letters.replaceAll(" ", "")].map((letter) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(letter).toString(2).padStart(5, "0")).join("");
      return digitsAt(Buffer.from(bits.match(/.{8}/g)!.map((byte) => parseInt(byte, 2))), Math.floor(Date.now() / 30_000) + more);
    };
    await expect(checkAdminCode(ID, "123123")).rejects.toThrow("Ajoute d’abord");
    const first = await startAdminCode(ID, "a@test.invalid");
    await expect(confirmAdminCode("someone-else", first.setup, digitsOf(first.letters))).rejects.toThrow("trop ancienne");
    const { recovery, confirmedAt } = await confirmAdminCode(ID, first.setup, digitsOf(first.letters));
    await expect(confirmAdminCode(ID, first.setup, digitsOf(first.letters))).rejects.toThrow("trop ancienne");

    await expect(checkAdminCode(ID, digitsOf(first.letters))).rejects.toThrow("pas le bon");
    await checkAdminCode(ID, digitsOf(first.letters, 1));

    const visitor = { user: { id: ID }, session: { id: "s1" } };
    const door = openDoor(visitor, confirmedAt);
    expect(await doorIsOpen(visitor, door)).toBe(true);
    expect(await doorIsOpen({ ...visitor, session: { id: "s2" } }, door)).toBe(false);
    expect(await doorIsOpen(visitor, `9${door}`)).toBe(false);
    expect(await doorIsOpen(visitor, undefined)).toBe(false);

    await expect(startAdminCode(ID, "a@test.invalid")).rejects.toThrow("code de secours");
    await expect(startAdminCode(ID, "a@test.invalid", "AAAA-AAAA-AAAA-AAAA")).rejects.toThrow("pas le bon");
    const second = await startAdminCode(ID, "a@test.invalid", recovery.toLowerCase());
    await confirmAdminCode(ID, second.setup, digitsOf(second.letters));
    expect(await doorIsOpen(visitor, door)).toBe(false);
    await expect(startAdminCode(ID, "a@test.invalid", recovery)).rejects.toThrow("pas le bon");
    const [row] = await db.select().from(adminCodes).where(eq(adminCodes.userId, ID));
    expect(row.secret).not.toContain(second.letters.slice(0, 4));
  });

  test("the history is only added to", async () => {
    for (const table of ["ledger_entries", "admin_audit_log"]) {
      for (const change of [`update ${table} set id = id`, `delete from ${table}`, `truncate ${table} cascade`]) {
        const refused = await db.transaction((tx) => tx.execute(sql.raw(change))).then(() => null, (error) => error);
        expect(String(refused?.cause ?? refused)).toContain("only added to");
      }
    }
  });
});
