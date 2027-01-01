import { expect, test } from "bun:test";

import { durationText, mailboxOf, secondsLeft } from "./mailbox";

test("only a known mailbox gets a button", () => {
  expect(mailboxOf("Toi@GMAIL.com")?.label).toBe("Ouvrir Gmail");
  expect(mailboxOf("toi@googlemail.com")?.href).toBe("https://mail.google.com/");
  expect(mailboxOf("toi@hotmail.com")?.label).toBe("Ouvrir Outlook");
  expect(mailboxOf("toi@yahoo.co.uk")?.label).toBe("Ouvrir Yahoo Mail");
  for (const other of ["toi@gmail.com.bi", "toi@notgmail.com", "toi@exemple.test", ""]) {
    expect(mailboxOf(other)).toBeNull();
  }
});

test("the time left follows the clock", () => {
  expect(secondsLeft(1_000, 600, 1_000)).toBe(600);
  expect(secondsLeft(1_000, 600, 19_000)).toBe(582);
  // The phone slept an hour.
  expect(secondsLeft(1_000, 600, 3_601_000)).toBe(0);
  // Its clock went back.
  expect(secondsLeft(10_000, 600, 0)).toBe(600);
  expect(durationText(582)).toBe("9 min 42 s");
  expect(durationText(61)).toBe("1 min 01 s");
  expect(durationText(9)).toBe("9 s");
});
