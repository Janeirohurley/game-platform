import { expect, test } from "bun:test";

import { toCsv } from "./csv";

test("French titles, UTF-8 mark, quotes, and no formula from a tag", () => {
  const text = toCsv(["Pseudo", "Parties"], [["=1+1", 3], ["+a", -2], ["-b", null], ["@c", 0], ['Zoé "Z"', 1]]);
  expect(text.startsWith("\uFEFF")).toBe(true);
  expect(text.slice(1).split("\r\n")).toEqual([
    '"Pseudo";"Parties"', '"\'=1+1";3', '"\'+a";-2', '"\'-b";""', '"\'@c";0', '"Zoé ""Z""";1', "",
  ]);
});
