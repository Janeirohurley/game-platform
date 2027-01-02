import { afterAll, expect, mock, test } from "bun:test";
import { GlobalRegistrator } from "@happy-dom/global-registrator";

GlobalRegistrator.register({ url: "http://localhost/" });
const { checkConnection, doubtConnection } = await import("./connection");

const answer = (what: () => Promise<Response>) => (globalThis.fetch = mock(what) as unknown as typeof fetch);
const network = (onLine: boolean) => Object.defineProperty(navigator, "onLine", { value: onLine, configurable: true });
const status = (code: number) => async () => new Response(null, { status: code });
const cut = async () => Promise.reject(new TypeError("Failed to fetch"));

afterAll(async () => {
  // Nothing left to ask: no timer stays behind.
  answer(status(200));
  await checkConnection();
  await GlobalRegistrator.unregister();
});

test("tells a device without network from a site that is down", async () => {
  network(false);
  answer(cut);
  expect(await checkConnection()).toBe("offline");
  network(true);
  expect(await checkConnection()).toBe("away");
  answer(status(502));
  expect(await checkConnection()).toBe("server");
  // The browser says « no network », the site answers: the site is right.
  network(false);
  answer(status(200));
  expect(await checkConnection()).toBe("ok");
});

test("many questions at once are one request, and a doubt just after asks nothing", async () => {
  const fetched = answer(status(200));
  await Promise.all([checkConnection(), checkConnection(), checkConnection()]);
  doubtConnection();
  expect(fetched).toHaveBeenCalledTimes(1);
});
