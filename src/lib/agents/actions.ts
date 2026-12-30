"use server";

import { randomBytes } from "node:crypto";
import { headers } from "next/headers";
import { ZodError } from "zod";

import { auth } from "@/lib/auth";
import { depositRequestSchema } from "@/lib/validation/wallet";
import { createDeposit } from "@/lib/wallet/deposit-requests";
import { WalletError } from "@/lib/wallet/errors";
import { RateLimiter } from "@/lib/wallet/rate-limit";
import { applyAsAgent, getAgent, listOpenAgents } from "./agents";
import { AgentError, refuse, RulesError } from "./errors";
import * as operations from "./operations";
import { getOpenAgents } from "./settings";
import {
  applicationSchema,
  codeSchema,
  depositSchema,
  idSchema,
  pointsSchema,
  prepareSchema,
  secretSchema,
  usernameSchema,
  withdrawSchema,
} from "./validation";

export type AgentResult<Value> = { ok: true; value: Value } | { ok: false; message: string; rules?: boolean };

const FAILED = "Ça n’a pas marché. Réessaie dans un moment.";
const searches = new RateLimiter({ windowMs: 60_000, max: 40 });
const sends = new RateLimiter({ windowMs: 60_000, max: 15 });

function messageOf(error: unknown): string {
  if (error instanceof AgentError) return error.message;
  if (error instanceof ZodError) return "Ces informations ne vont pas. Vérifie-les.";
  if (error instanceof WalletError) {
    if (error.code === "insufficient_funds") return "Il n’y a pas assez de points pour cette opération.";
    if (error.code === "budget_low") return "Le système n’a plus assez de points pour le moment. Réessaie plus tard.";
    if (error.details?.deposit === "reference") return "Cette référence a déjà servi. Vérifie-la.";
    if (error.details?.deposit === "price") return "Le prix vient de changer. Regarde le nouveau nombre de points.";
  }
  console.error("[agents]", error);
  return FAILED;
}

/** Who asks, not too often, then the work: the answer is always a sentence or a value. */
async function run<Value>(limiter: RateLimiter, work: (userId: string) => Promise<Value>): Promise<AgentResult<Value>> {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session) return { ok: false, message: "Tu n’es plus connecté. Reconnecte-toi." };
    if (!limiter.consume(session.user.id).allowed) return { ok: false, message: "Trop de demandes. Attends un peu, puis réessaie." };
    return { ok: true, value: await work(session.user.id) };
  } catch (error) {
    return { ok: false, message: messageOf(error), rules: error instanceof RulesError };
  }
}

/** Only an agent may look for a player by name. */
async function agentOnly(userId: string) {
  if ((await getAgent(userId))?.status !== "active") refuse("Ton compte agent n’est pas en service.");
}

// ---------------------------------------------------------------------------
// The player
// ---------------------------------------------------------------------------

export async function findAgentAction(code: string) {
  return run(searches, async () => (await listOpenAgents(codeSchema.parse(code)))[0] ?? refuse("Aucun agent n’a ce code. Vérifie-le avec lui."));
}

export async function acceptRulesAction() {
  return run(sends, (userId) => operations.acceptAgentRules(userId));
}

export async function withdrawAtAgentAction(input: unknown) {
  return run(sends, async (playerId) => {
    const { doneAt } = await operations.withdrawAtAgent({ playerId, ...withdrawSchema.parse(input) });
    return { doneAt };
  });
}

export async function createTicketAction(input: unknown) {
  return run(sends, async (playerId) => {
    const { id, points, moneyMinor, currency } = await operations.createTicket({ playerId, ...pointsSchema.parse(input) });
    return { id, points, moneyMinor, currency };
  });
}

/** For the player and for the agent: the service checks whose it is. */
export async function cancelOperationAction(id: string) {
  return run(sends, (userId) => operations.cancelOperation(idSchema.parse(id), userId));
}

// ---------------------------------------------------------------------------
// The agent
// ---------------------------------------------------------------------------

export async function applyAsAgentAction(input: unknown) {
  return run(sends, async (userId) => {
    const { fullName, phone, town, place } = applicationSchema.parse(input);
    if (!(await getOpenAgents())) refuse("Les agents sont fermés pour le moment.");
    await applyAsAgent(userId, { fullName, phone, town, place });
  });
}

export async function findPlayerAction(username: string) {
  return run(searches, async (userId) => {
    await agentOnly(userId);
    const player = (await operations.findPlayer(usernameSchema.parse(username))) ?? refuse("Ce joueur est introuvable. Vérifie son nom.");
    return { name: player.name, image: player.image };
  });
}

export async function depositAtAgentAction(input: unknown) {
  return run(sends, async (agentId) => {
    const { points, moneyMinor, currency, commission } = await operations.depositAtAgent({ agentId, ...depositSchema.parse(input) });
    return { points, moneyMinor, currency, commission };
  });
}

export async function prepareWithdrawalAction(input: unknown) {
  return run(sends, (agentId) => operations.prepareWithdrawal({ agentId, ...prepareSchema.parse(input) }));
}

const received = ({ points, agentPoints, moneyMinor, currency, commission }: operations.Operation) => ({ points, agentPoints, moneyMinor, currency, commission });

export async function confirmWithdrawalAction(id: string, secret: string) {
  return run(sends, async (agentId) => {
    const done = await operations.confirmWithdrawal({ agentId, id: idSchema.parse(id), secret: secretSchema.parse(secret) });
    return received(done ?? refuse("Ce code n’est pas le bon. Relis-le sur son téléphone."));
  });
}

export async function takeTicketAction(id: string) {
  return run(sends, async (agentId) => received(await operations.takeTicket({ agentId, id: idSchema.parse(id) })));
}

/** More points: paid by phone with a reference, or in cash at the office with one made here. */
export async function askSupplyAction(input: { office: boolean } & Record<string, unknown>) {
  return run(sends, async (userId) => {
    await agentOnly(userId);
    const reference = input.office ? `BUREAU-${randomBytes(3).toString("hex").toUpperCase()}` : input.reference;
    const sent = depositRequestSchema.parse({ ...input, reference, payerNumber: input.office ? "00000000" : input.payerNumber });
    await createDeposit({ userId, ...sent, payerNumber: input.office ? null : sent.payerNumber });
    return { reference: sent.reference };
  });
}

export async function askCashAction(input: unknown) {
  return run(sends, async (agentId) => {
    await operations.askCash({ agentId, ...pointsSchema.parse(input) });
  });
}

export async function receiveCommissionsAction() {
  return run(sends, (agentId) => operations.receiveCommissions(agentId));
}
