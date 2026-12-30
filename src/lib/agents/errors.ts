/** A sentence for the screen: these services are only used by our own pages. */
export class AgentError extends Error {}
/** The player must accept the four rules first: the screen shows them again. */
export class RulesError extends AgentError {}
export const refuse = (message: string): never => {
  throw new AgentError(message);
};
