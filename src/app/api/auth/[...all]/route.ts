import { toNextJsHandler } from "better-auth/next-js";

import { auth } from "@/lib/auth";

const handler = toNextJsHandler(auth);

/**
 * The admin endpoints of the plugin (sign in as someone, set a password, delete
 * an account…) write nothing in the journal. Our actions call them in the
 * server (lib/admin/actions.ts): from outside they do not exist.
 */
const outside = (answer: (request: Request) => Promise<Response>) => async (request: Request) =>
  /\/admin(\/|$)/i.test(decodeURIComponent(new URL(request.url).pathname)) ? new Response(null, { status: 404 }) : answer(request);

export const GET = outside(handler.GET);
export const POST = outside(handler.POST);
