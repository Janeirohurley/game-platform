export interface ReferralMenu {
  open: boolean;
  gift: boolean;
  /** This account is an agent. */
  agent: boolean;
}

const HIDDEN: ReferralMenu = { open: false, gift: false, agent: false };

/** Hidden when the server cannot say: nothing else depends on it. */
export async function loadReferralMenu(): Promise<ReferralMenu> {
  try {
    const response = await fetch("/api/referral");
    return response.ok ? await response.json() : HIDDEN;
  } catch {
    return HIDDEN;
  }
}

export interface Inviter {
  code: string;
  name: string;
  image: string | null;
}

/** Who owns this code, or the one of the link that was opened. Null: nobody. Undefined: the server cannot say. */
export async function loadInviter(code?: string): Promise<Inviter | null | undefined> {
  try {
    const response = await fetch(`/api/referral/inviter${code === undefined ? "" : `?code=${encodeURIComponent(code)}`}`);
    return response.ok ? await response.json() : undefined;
  } catch {
    return undefined;
  }
}
