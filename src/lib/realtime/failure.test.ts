import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";

import { FROZEN } from "@/lib/games/paid";
import { isAuthRequiredError, PlainError, sortFailure, titleAndRest } from "./failure";

let log: ReturnType<typeof spyOn>;
beforeEach(() => {
  log = spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => log.mockRestore());

const server = (code: number, message = "Room is full — join as spectator") =>
  Object.assign(new Error(message), { code });

test("a known refusal keeps its sentence, even without network", () => {
  expect(sortFailure(server(4011), true)).toMatchObject({ kind: "refused", canWatch: true });
  expect(sortFailure(server(4012), false)).toEqual({
    kind: "refused", text: "Cette table est fermée.", code: 4012, canWatch: false,
  });
  expect(sortFailure(server(4020, "frozen"), true)).toMatchObject({ kind: "refused", text: FROZEN });
  // The same two, refused before the table exists.
  expect(sortFailure(server(414), true)).toMatchObject({ text: "Ce jeu n’est pas disponible pour le moment." });
  expect(sortFailure(server(420, "price"), true)).toMatchObject({ kind: "refused" });
  expect(sortFailure(new PlainError("Un compte agent ne joue pas."), true)).toMatchObject({
    text: "Un compte agent ne joue pas.",
  });
  expect(log).not.toHaveBeenCalled();
});

test("anything else says nothing technical, and goes to the console", () => {
  for (const error of [new TypeError("Failed to fetch"), server(4999, "boom"), server(4020, "surprise"), undefined, "x"]) {
    expect(sortFailure(error, true)).toEqual({ kind: "silent" });
    expect(sortFailure(error, false)).toEqual({ kind: "offline" });
  }
  expect(log).toHaveBeenCalledTimes(10);
});

test("no session is the sign-in card", () => {
  expect(isAuthRequiredError(new PlainError("Connecte-toi avant de jouer en ligne."))).toBe(true);
  expect(isAuthRequiredError(new TypeError("Failed to fetch"))).toBe(false);
});

test("the first sentence is the title", () => {
  expect(titleAndRest("La table est pleine. Tu peux regarder. Viens.")).toEqual(["La table est pleine", "Tu peux regarder. Viens."]);
  expect(titleAndRest("Cette table est fermée.")).toEqual(["Cette table est fermée", ""]);
  expect(titleAndRest("Sans point")).toEqual(["Sans point", ""]);
});
