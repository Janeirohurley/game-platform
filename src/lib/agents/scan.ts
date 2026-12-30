export type Scanned = { kind: "deposit"; player: string } | { kind: "ticket"; id: string } | { kind: "agent"; code: string };

/** What one of our pictures says. Null: any other one. Only its path counts, never where it would lead. */
export function readScan(text: string): Scanned | null {
  if (!URL.canParse(text)) return null;
  const { pathname, searchParams } = new URL(text);
  const player = searchParams.get("joueur");
  if (pathname === "/agent/depot" && player) return { kind: "deposit", player: player.slice(0, 40) };
  const id = /^\/agent\/retrait\/([\w-]{1,64})$/.exec(pathname)?.[1];
  if (id) return { kind: "ticket", id };
  const code = searchParams.get("agent") ?? "";
  if (pathname === "/wallet" && /^\d{4,9}$/.test(code)) return { kind: "agent", code };
  return null;
}
