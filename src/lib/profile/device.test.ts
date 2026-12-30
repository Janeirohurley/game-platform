import { describe, expect, it } from "bun:test";

import { deviceOf, realAddress, seenOn } from "./device";

describe("deviceOf", () => {
  it("names the browser and the system", () => {
    const chrome = "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/157.0 ";
    expect(deviceOf(`Mozilla/5.0 (X11; Linux x86_64) ${chrome}Safari/537.36`)).toEqual({
      name: "Chrome sur Linux",
      mobile: false,
    });
    expect(deviceOf(`Mozilla/5.0 (Linux; Android 15) ${chrome}Mobile Safari/537.36`)).toEqual({
      name: "Chrome sur Android",
      mobile: true,
    });
    expect(deviceOf(`Mozilla/5.0 (Windows NT 10.0) ${chrome}Safari/537.36 Edg/157.0`).name).toBe(
      "Edge sur Windows",
    );
    expect(
      deviceOf("Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) Version/19 Safari/604").name,
    ).toBe("Safari sur iPhone");
    expect(deviceOf("curl/8.18.0").name).toBe("Appareil inconnu");
    expect(deviceOf(null).name).toBe("Appareil inconnu");
  });
});

it("hides an address made of zeros", () => {
  expect(realAddress("0000:0000:0000:0000:0000:0000:0000:0000")).toBeNull();
  expect(realAddress("0.0.0.0")).toBeNull();
  expect(realAddress("192.0.2.4")).toBe("192.0.2.4");
});

it("writes a day, never an hour", () => {
  const now = new Date(2026, 11, 28, 0, 30);
  expect(seenOn(new Date(2026, 11, 28, 0, 5), now)).toBe("aujourd’hui");
  expect(seenOn(new Date(2026, 11, 27, 23, 50), now)).toBe("hier");
  expect(seenOn(new Date(2026, 11, 20), now)).toBe("le 20 déc.");
});
