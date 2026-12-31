import { afterAll, beforeAll, expect, mock, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { render } from "@react-email/render";
import { eq } from "drizzle-orm";

const sent: { to: string; subject: string; react: React.ReactElement }[] = [];
mock.module("@/lib/email", () => ({ sendEmail: async (mail: (typeof sent)[number]) => void sent.push(mail) }));

const { db } = await import("@/lib/db");
const { user } = await import("@/lib/db/schema/auth");
const { setRule } = await import("@/lib/site-rules");
const { mailRule, MAILS } = await import("./kinds");
const { deliver } = await import("./notify");

const [person, robot, trial] = [randomUUID(), randomUUID(), randomUUID()];

beforeAll(async () => {
  await db.insert(user).values([
    { id: person, name: "Kevin", email: `${person}@mail.bi` },
    { id: robot, name: "Robot", email: `${robot}@mail.bi`, isBot: true },
    { id: trial, name: "Essai", email: `${trial}@exemple.test` },
  ]);
  process.env.SMTP_HOST = "smtp.mail.bi";
});
afterAll(async () => {
  await setRule(mailRule("account.freeze"), true);
  for (const id of [person, robot, trial]) await db.delete(user).where(eq(user.id, id));
});

test("the person reads what happened and why", async () => {
  expect(await deliver("account.freeze", person, { reason: "On vérifie <b>" })).toBe(true);
  const mail = sent.pop()!;
  expect(mail).toMatchObject({ to: `${person}@mail.bi`, subject: "Tes points sont bloqués · Game Arena" });
  const html = await render(mail.react);
  expect(html).toContain("Kevin");
  expect(html).toContain("On vérifie &lt;b&gt;");
});

test("switched off, a robot, a trial address or an unknown action: nothing leaves", async () => {
  await setRule(mailRule("account.freeze"), false);
  expect(await deliver("account.freeze", person)).toBe(false);
  await setRule(mailRule("account.freeze"), true);
  expect(await deliver("account.freeze", robot)).toBe(false);
  expect(await deliver("account.freeze", trial)).toBe(false);
  expect(await deliver("account.note", person)).toBe(false);
  expect(sent).toEqual([]);
});

test("an erased account is told at the address it had", async () => {
  expect(await deliver("account.erase", person, {}, { email: "avant@mail.bi", name: "Kevin" })).toBe(true);
  expect(sent.pop()?.to).toBe("avant@mail.bi");
});

test("the reference of a sale is not a reason, and every mail has its words", async () => {
  await deliver("wallet.points.credit", person, { amountMinor: 500, kind: "sale", reason: "REF-1" });
  expect(await render(sent.pop()!.react)).not.toContain("REF-1");
  for (const mail of Object.values(MAILS)) expect(mail.text(mail.example ?? {})).not.toMatch(/undefined|null|NaN/);
});
