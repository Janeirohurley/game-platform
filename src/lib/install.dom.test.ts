import { afterAll, expect, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({ url: "http://localhost/" });
const { askInstall, installWay } = await import("./install");

let tab = true;
window.matchMedia = ((media: string) => ({ media, matches: tab })) as unknown as typeof window.matchMedia;
afterAll(() => GlobalRegistrator.unregister());

test("the question of the browser is asked once, and never in the installed site", async () => {
  const event = Object.assign(new Event("beforeinstallprompt"), {
    prompt: async () => ({ outcome: "dismissed" as const }),
  });
  expect(installWay()).toBe("page");
  window.dispatchEvent(event);
  expect(installWay()).toBe("prompt");
  tab = false;
  expect(installWay()).toBeNull();
  tab = true;
  expect(await askInstall()).toBe(false);
  expect(installWay()).toBe("page");
  window.dispatchEvent(event);
  window.dispatchEvent(new Event("appinstalled"));
  expect(installWay()).toBeNull();
});
