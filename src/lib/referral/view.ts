import type { Refusal } from "./rules";

// What the server sends to the referral screens. Never an e-mail address.

/** An amount is null while the settings are empty: only an administrator sees that. */
export type Amount = number | null;

export interface GuestView {
  id: string;
  name: string;
  image: string | null;
  confirmed: boolean;
  /** Matches that count, 0 to 3. */
  done: number;
  /** « unpaid »: all is done, an administrator decides. « none »: settled, nothing for this one. */
  state: "waiting" | "paid" | "unpaid" | "none";
  /** The points the inviter received; null as long as nothing is paid. */
  received: number | null;
}

export interface InviterView {
  code: string;
  url: string;
  inviterAmount: Amount;
  friendAmount: Amount;
  guests: GuestView[];
}

export interface FriendView {
  inviter: string;
  amount: Amount;
  confirmed: boolean;
  state: GuestView["state"];
  counted: string[];
  refused: { id: string; opponent: string | null; reason: Refusal }[];
}
