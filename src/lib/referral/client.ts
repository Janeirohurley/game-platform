export interface ReferralMenu {
  open: boolean;
  gift: boolean;
}

const HIDDEN: ReferralMenu = { open: false, gift: false };

/** Hidden when the server cannot say: nothing else depends on it. */
export async function loadReferralMenu(): Promise<ReferralMenu> {
  try {
    const response = await fetch("/api/referral");
    return response.ok ? await response.json() : HIDDEN;
  } catch {
    return HIDDEN;
  }
}
