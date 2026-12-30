/**
 * What the player chose on another page (« Parties », the way back to a
 * match), handed to the page of the game.
 *
 * Read once, never through the URL, like `lib/games/launch.ts`: a shared link
 * or a reload must not ask for a seat by itself.
 */
export interface Intent {
  roomId: string;
  mode: "play" | "watch";
  /** The price the player said yes to. */
  agreed?: string;
  /** The page to come back to when the table is left or refuses. */
  back?: string;
}

const KEY = "arena:intent";
const NOTICE = "arena:notice";
/** Fired when the page of the game may already be on screen. */
export const INTENT_EVENT = "arena:intent";

const put = (key: string, value: string) => {
  try {
    sessionStorage.setItem(key, value);
  } catch {
    // Storage refused: the page of the game shows its list instead.
  }
};
const take = (key: string): string | null => {
  try {
    const value = sessionStorage.getItem(key);
    sessionStorage.removeItem(key);
    return value;
  } catch {
    return null;
  }
};

export function saveIntent(intent: Intent): void {
  put(KEY, JSON.stringify(intent));
  // Kept for the whole match, a reload included.
  if (intent.back) put(`arena:back:${intent.roomId}`, intent.back);
  window.dispatchEvent(new Event(INTENT_EVENT));
}

export function takeIntent(): Intent | null {
  try {
    return JSON.parse(take(KEY) ?? "null");
  } catch {
    return null;
  }
}

/** Where leaving that table leads; null: the tables of its game. */
export const takeBack = (roomId: string) => take(`arena:back:${roomId}`);

/** One line for the page the player is sent back to. */
export const saveNotice = (text: string) => put(NOTICE, text);
export const takeNotice = () => take(NOTICE);
