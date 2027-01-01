/** A sentence for the screen: these services are only used by our own pages. */
export class AgentError extends Error {}
/** The player must accept the four rules first: the screen shows them again. */
export class RulesError extends AgentError {}
export const OWN = "C’est ton propre compte. Un autre administrateur doit le faire.";
export const refuse = (message: string): never => {
  throw new AgentError(message);
};
/** One of the two is closed by the system, for every agent. */
export const AGENT_CLOSED = {
  deposit: "Les dépôts chez un agent sont fermés pour le moment.",
  withdrawal: "Les retraits chez un agent sont fermés pour le moment.",
};
