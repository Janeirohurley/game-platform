import { afterAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({ url: "http://localhost/" });
const { askInstall, installWay } = await import("./install");

let tab = true;
window.matchMedia = ((media: string) => ({ media, matches: tab })) as unknown as typeof window.matchMedia;
const browser = (userAgent: string, maxTouchPoints = 5) =>
  Object.defineProperties(navigator, {
    userAgent: { value: userAgent, configurable: true },
    maxTouchPoints: { value: maxTouchPoints, configurable: true },
  });

afterAll(() => GlobalRegistrator.unregister());

test("each browser installs in its own way", () => {
  browser("Mozilla/5.0 (Android 15; Mobile; rv:140.0) Gecko/140.0 Firefox/140.0");
  expect(installWay()).toBe("menu");
  browser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15");
  expect(installWay()).toBe("ios");
  browser("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Safari/605.1.15", 0);
  expect(installWay()).toBeNull();
});

test("the question of the browser is asked once, and never in the installed site", async () => {
  const event = Object.assign(new Event("beforeinstallprompt"), {
    prompt: async () => ({ outcome: "dismissed" as const }),
  });
  window.dispatchEvent(event);
  expect(installWay()).toBe("prompt");
  tab = false;
  expect(installWay()).toBeNull();
  tab = true;
  expect(await askInstall()).toBe(false);
  expect(installWay()).toBeNull();
  window.dispatchEvent(event);
  window.dispatchEvent(new Event("appinstalled"));
  expect(installWay()).toBeNull();
});
