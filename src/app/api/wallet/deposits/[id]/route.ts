import { cancelDeposit } from "@/lib/wallet/deposit-requests";
import { walletErrorResponse, walletJson } from "@/lib/wallet/http";
import { requireWalletSession } from "@/lib/wallet/session";

/** DELETE — the owner cancels a purchase nobody answered. The line is kept. */
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireWalletSession(request.headers);
    await cancelDeposit((await context.params).id, session.user.id);
    return walletJson({ ok: true });
  } catch (error) {
    return walletErrorResponse(error);
  }
}
