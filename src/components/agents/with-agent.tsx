"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Lock } from "lucide-react";

import { SecretCodeCard } from "@/components/account/secret-code";
import { ThreePiles } from "@/components/coins";
import { Face } from "@/components/profile/profile-shared";
import { ClosedShop } from "@/components/wallet/closed-shop";
import { CanWithdraw, CARD, CARD_TITLE, count, LINES, points } from "@/components/wallet/wallet-shared";
import { acceptRulesAction, cancelOperationAction, createTicketAction, findAgentAction, showNumberAction, withdrawAtAgentAction } from "@/lib/agents/actions";
import type { OpenAgent } from "@/lib/agents/agents";
import type { PlayerRequest } from "@/lib/agents/operations";
import { newId } from "@/lib/new-id";
import type { WalletSettingsDto } from "@/lib/wallet/api-client";
import { cn } from "cn";
import { Check, QrCode, useSend } from "./agent-client";
import { ScanButton } from "./scan-button";
import { Dark, GREY, LABEL, Line, MAUVE, money, Person, Problem, readPoints, TextField, Warning, YELLOW } from "./agent-shared";

/** What the pages of points know about the agents. Null while they are closed. */
export interface AgentsView {
  list: OpenAgent[];
  /** The player read the four rules before. */
  rulesRead: boolean;
  username: string;
  /** From the picture an agent shows: « ?agent=1042 ». */
  code: string;
}

const NARROW = cn(CARD, "mx-auto w-full max-w-[560px] pt-[18px] pb-7 lg:pt-8 lg:pb-9");

export type Way = "system" | "agent";

/** « Le système » or « Un agent ». */
export function Ways({ value, onChange, system, closed }: { value: Way; onChange: (way: Way) => void; system: string; closed: readonly Way[] }) {
  return (
    <div role="group" aria-label="Avec qui ?" className="mt-3.5 grid grid-cols-2 gap-2.5 lg:mt-5">
      {(
        [
          ["system", "Le système", system],
          ["agent", "Un agent", "Vous êtes ensemble, argent en main"],
        ] as const
      ).map(([way, title, text]) => (
        <button
          key={way}
          type="button"
          aria-pressed={value === way && !closed.includes(way)}
          disabled={closed.includes(way)}
          onClick={() => onChange(way)}
          className="cursor-pointer rounded-[16px] border-[2.5px] border-[#d5cee9] bg-white px-3.5 py-2.5 text-left align-top outline-offset-3 outline-[#5b3fd0] focus-visible:outline-3 aria-pressed:border-[#5b3fd0] aria-pressed:bg-[#f1edfb] disabled:cursor-not-allowed disabled:border-dashed disabled:bg-[#f4f1fa]"
        >
          <strong className="flex items-center justify-between gap-2 text-[16px] leading-5 lg:text-[18px]">
            {title}
            {closed.includes(way) && <Lock aria-hidden="true" strokeWidth={2.6} className="size-5 shrink-0 text-[#c9281a]" />}
          </strong>
          <span className={cn(GREY, "mt-1 block text-[13px] leading-[18px] lg:text-[15px]")}>{closed.includes(way) ? "Fermé" : text}</span>
        </button>
      ))}
    </div>
  );
}

const RULES = [
  ["Soyez ensemble.", "Un agent travaille en face de toi, jamais en ligne."],
  ["Choisis quelqu’un de confiance.", "Regarde son nom et son code avant de confirmer."],
  ["Garde ton code secret.", "Ne l’envoie jamais par téléphone ni par message."],
  ["Compte l’argent sur place.", "Un retrait confirmé ne revient pas."],
];

/** Read once, before the first time with an agent. */
export function AgentRules({ onRead }: { onRead: () => void }) {
  const [agreed, setAgreed] = useState(false);
  const { pending, problem, send } = useSend();
  return (
    <>
      <h3 className={cn(CARD_TITLE, "mt-6 text-[22px] lg:text-[28px]")}>Quatre règles</h3>
      <ol className="mt-3 grid gap-3">
        {RULES.map(([title, text], index) => (
          <li key={title} className="flex gap-3 text-[15px] leading-5 lg:text-[17px] lg:leading-6">
            <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-[#ffd54a] text-[17px] font-bold">
              {index + 1}
            </span>
            <span>
              <strong>{title}</strong> {text}
            </span>
          </li>
        ))}
      </ol>
      <Warning red>Si tu envoies de l’argent ou ton code à quelqu’un à distance, le système ne peut pas te rembourser.</Warning>
      <Check checked={agreed} onChange={setAgreed}>
        J’ai lu et j’accepte.
      </Check>
      <Problem>{problem}</Problem>
      <button type="button" disabled={!agreed || pending} onClick={() => void send(acceptRulesAction, onRead)} className={YELLOW}>
        J’ai compris
      </button>
    </>
  );
}

const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

function AgentList({ list }: { list: OpenAgent[] }) {
  const [near, setNear] = useState("");
  const found = list.filter(({ name, town, place }) => fold(`${name} ${town} ${place}`).includes(fold(near.trim())));
  return (
    <section className={cn(NARROW, "pb-3 lg:pb-5")}>
      <h2 className={CARD_TITLE}>Trouver un agent</h2>
      {list.length === 0 ? (
        <p className={cn(GREY, "my-4 text-[15px] lg:text-[17px]")}>Il n’y a pas encore d’agent.</p>
      ) : (
        <>
          <TextField id="agent-near" label="Ta ville ou ton quartier" value={near} onChange={(event) => setNear(event.target.value)} />
          <ul className={cn(LINES, "mt-2")} aria-live="polite">
            {found.map(({ code, name, image, town, place }) => (
              <li key={code} className="flex items-center gap-3 py-3">
                <Face src={image} className="size-11 rounded-full" />
                <p className="min-w-0 flex-1">
                  <strong className="block text-base leading-5 break-words lg:text-[19px]">{name}</strong>
                  <span className={cn(GREY, "block text-[14px] leading-5 break-words lg:text-[16px]")}>
                    {town}, {place}
                  </span>
                </p>
                <span className="shrink-0 rounded-full bg-[#e0d9fa] px-3 py-1 text-[14px] font-bold text-[#432a9c]">Code {code}</span>
              </li>
            ))}
            {found.length === 0 && <li className={cn(GREY, "py-4 text-[15px]")}>Aucun agent ici. Essaie un autre nom de ville.</li>}
          </ul>
        </>
      )}
    </section>
  );
}

interface PanelProps {
  /** This way is closed by the system, and the other one too. */
  closed: boolean;
  agents: AgentsView;
  ways: React.ReactNode;
  rulesRead: boolean;
  onRulesRead: () => void;
}

/** The player gives money, the agent sends the points: here, only a name to say. */
export function AgentBuy({ agents, ways, closed, rulesRead, onRulesRead }: PanelProps) {
  return (
    <div className="grid items-start gap-[21px] lg:grid-cols-2 lg:gap-10">
      <section className={NARROW}>
        <h2 className={CARD_TITLE}>Acheter des points</h2>
        {ways}
        {closed ? (
          <ClosedShop title="Dépôts fermés">Reviens un peu plus tard.</ClosedShop>
        ) : rulesRead ? (
          <>
            <p className={cn(LABEL, "mt-5")}>Donne ce nom à l’agent</p>
            <Dark>@{agents.username}</Dark>
            <p className={cn(LABEL, "mt-5")}>Ou montre-lui ce QR code</p>
            <QrCode path={`/agent/depot?joueur=${encodeURIComponent(agents.username)}`} label={`QR code pour un dépôt à ${agents.username}`} />
            <Warning>Donne l’argent en main, à un agent que tu as devant toi. Jamais par téléphone.</Warning>
            <p className={cn(GREY, "mt-3 text-[15px] leading-5 lg:text-[17px]")}>Tes points arrivent tout de suite. Regarde ton solde avant de partir.</p>
          </>
        ) : (
          <AgentRules onRead={onRulesRead} />
        )}
      </section>
      <AgentList list={agents.list} />
    </div>
  );
}

/** « Retrait confirmé »: the money to count. */
function Given({ amount, taken, onClose }: { amount: string; taken: number; onClose: () => void }) {
  return (
    <section className={cn(NARROW, "text-center")} aria-live="polite">
      <ThreePiles className="mx-auto w-40" />
      <h2 className={cn(CARD_TITLE, "mt-4")}>Retrait confirmé</h2>
      <p className={cn(GREY, "mt-2 text-[15px] leading-5 lg:text-[17px]")}>Ton retrait de {points(taken)} est fait. L’agent te donne maintenant :</p>
      <Dark className="text-[36px] lg:text-[46px]">{amount}</Dark>
      <p className={cn(GREY, "mt-3 text-[15px] lg:text-[17px]")}>Compte l’argent avant de partir.</p>
      <button type="button" onClick={onClose} className={MAUVE}>
        C’est bon
      </button>
    </section>
  );
}

const OF_AN_AGENT = ["agent"] as const;

type Ticket = { id: string; points: number; moneyMinor: number; currency: string };

/** A withdrawal ready to be scanned: the agent accepts on their phone, this screen follows. */
function TicketCard({ ticket, onDone, onClose }: { ticket: Ticket; onDone: () => void; onClose: () => void }) {
  const [late, setLate] = useState(false);
  const { pending, problem, send } = useSend();

  useEffect(() => {
    if (late) return;
    let current = true;
    const timer = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const response = await fetch(`/api/agent/news?operation=${ticket.id}`, { cache: "no-store" });
        if (!response.ok) return;
        const { status }: News = await response.json();
        if (!current) return;
        if (status === "done") onDone();
        if (status === "cancelled") setLate(true);
      } catch {
        // No network: the next look will tell.
      }
    }, 3_000);
    return () => {
      current = false;
      clearInterval(timer);
    };
  }, [ticket.id, late, onDone]);

  return (
    <section className={NARROW} aria-live="polite">
      <h2 className={CARD_TITLE}>Montre ce QR code</h2>
      {late ? (
        <Warning>Ce QR code n’est plus valable. Reviens pour en faire un autre.</Warning>
      ) : (
        <>
          <p className={cn(GREY, "mt-1 text-[15px] leading-5 lg:text-[17px]")}>L’agent le scanne avec son téléphone, puis il accepte.</p>
          <QrCode path={`/agent/retrait/${ticket.id}`} label={`QR code pour retirer ${points(ticket.points)}`} />
        </>
      )}
      <Line label="Tes points" tone="mauve">
        − {count(ticket.points)}
      </Line>
      <Line label="L’agent te donne" tone="yellow">
        {money(ticket.moneyMinor, ticket.currency)}
      </Line>
      {!late && (
        <>
          <Warning red>Montre-le seulement à l’agent devant toi. Ne l’envoie à personne.</Warning>
          <p className={cn(GREY, "mt-3 text-[14px] leading-5 lg:text-[16px]")}>Il marche une seule fois, pendant 10 minutes.</p>
        </>
      )}
      <Problem>{problem}</Problem>
      <button type="button" disabled={pending} onClick={() => (late ? onClose() : void send(() => cancelOperationAction(ticket.id), onClose))} className={MAUVE}>
        {late ? "Revenir" : "Annuler"}
      </button>
    </section>
  );
}

export function AgentWithdraw({
  agents,
  ways,
  closed,
  rulesRead,
  onRulesRead,
  onRulesUnread,
  settings,
  balance,
  gift,
  onChanged,
}: PanelProps & { onRulesUnread: () => void; settings: WalletSettingsDto; balance: number; gift: number; onChanged: () => void }) {
  const [code, setCode] = useState(agents.code);
  const [typed, setTyped] = useState("");
  const [agent, setAgent] = useState<OpenAgent | null>(null);
  const [together, setTogether] = useState(false);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [asking, setAsking] = useState(false);
  const [given, setGiven] = useState<{ amount: string; taken: number } | null>(null);
  const key = useRef(newId());
  const { pending, problem, setProblem, send } = useSend();

  const { currency, sellMinorPerPoint, minWithdrawalPoints: minimum } = settings;
  const wanted = readPoints(typed);
  const wrong = !typed.trim()
    ? null
    : wanted === null
      ? "Écris un nombre entier."
      : wanted > balance
        ? (gift > 0 ? `Tu peux retirer ${points(balance)} au plus.` : `C’est plus que ton solde de ${points(balance)}.`)
        : wanted < minimum
          ? `Le minimum est ${points(minimum)}.`
          : null;
  const moneyMinor = (wanted ?? 0) * sellMinorPerPoint;
  const amount = money(moneyMinor, currency);

  // This page may be older than the account: the rules come back, what is typed stays.
  const askRules = () => {
    setAsking(false);
    setAgent(null);
    setTogether(false);
    onRulesUnread();
    onChanged();
  };

  const onTicketDone = useCallback(() => {
    if (!ticket) return;
    setGiven({ amount: money(ticket.moneyMinor, ticket.currency), taken: ticket.points });
    setTicket(null);
    setTyped("");
    onChanged();
  }, [ticket, onChanged]);

  const card = {
    pending,
    problem,
    onClose: () => {
      setAsking(false);
      setProblem(null);
    },
  };

  if (given) {
    return <Given {...given} onClose={() => setGiven(null)} />;
  }

  if (ticket) return <TicketCard ticket={ticket} onDone={onTicketDone} onClose={() => setTicket(null)} />;

  if (agent && wanted) {
    return (
      <section className={NARROW}>
        <h2 className={CARD_TITLE}>Confirmer</h2>
        <Person name={agent.name} image={agent.image}>
          Agent {agent.code}, {agent.town}, {agent.place}
        </Person>
        <Line label="Tes points" tone="mauve">
          − {count(wanted)}
        </Line>
        <Line label="L’agent te donne" tone="yellow">
          {amount}
        </Line>
        <Warning red>Es-tu devant {agent.name} ? Si tu lui parles au téléphone ou par message, arrête ici.</Warning>
        <Check checked={together} onChange={setTogether}>
          Je suis avec cet agent.
        </Check>
        <Problem>{problem}</Problem>
        <button
          type="button"
          disabled={!together || pending}
          onClick={() => setAsking(true)}
          className={YELLOW}
        >
          {pending ? "Un instant…" : "Confirmer le retrait"}
        </button>
        {asking && (
          <SecretCodeCard
            {...card}
            what={`Retirer ${points(wanted)} chez ${agent.name}`}
            onCode={(secret) =>
              void send(
                () => withdrawAtAgentAction({ code: agent.code, points: wanted, moneyMinor, key: key.current }, secret),
                () => {
                  key.current = newId();
                  setAsking(false);
                  setGiven({ amount, taken: wanted });
                  setAgent(null);
                  setTyped("");
                  setTogether(false);
                  onChanged();
                },
                askRules,
              )
            }
          />
        )}
        <button
          type="button"
          disabled={pending}
          onClick={() => {
            // Another withdrawal, and the price of now.
            key.current = newId();
            setAgent(null);
            setTogether(false);
            setProblem(null);
            onChanged();
          }}
          className={MAUVE}
        >
          Non, revenir
        </button>
      </section>
    );
  }

  return (
    <div className="grid items-start gap-[21px] lg:grid-cols-2 lg:gap-10">
      <section className={NARROW}>
        <h2 className={CARD_TITLE}>Retirer des points</h2>
        {ways}
        {closed ? (
          <ClosedShop title="Retraits fermés">Tes points restent à toi.</ClosedShop>
        ) : rulesRead ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              if (wanted && !wrong) void send(() => findAgentAction(code), setAgent);
            }}
          >
            <CanWithdraw balance={balance} gift={gift} className="mt-3" />
            <ScanButton
              label="Scanner le QR code de l’agent"
              kinds={OF_AN_AGENT}
              onRead={(read) => {
                setCode(read.code);
                setProblem(null);
              }}
            />
            <TextField
              id="agent-code"
              label="Code de l’agent"
              inputMode="numeric"
              maxLength={9}
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setProblem(null);
              }}
            />
            <TextField
              id="agent-points"
              label="Points à retirer"
              unit="points"
              inputMode="numeric"
              value={typed}
              aria-invalid={wrong !== null}
              onChange={(event) => {
                setTyped(event.target.value);
                setProblem(null);
              }}
            />
            <Line label="L’agent te donne" tone="yellow">
              {wanted && !wrong ? amount : "—"}
            </Line>
            <Problem>{wrong ?? problem}</Problem>
            <button type="submit" disabled={!code.trim() || !wanted || wrong !== null || pending} className={YELLOW}>
              {pending ? "Un instant…" : "Continuer"}
            </button>
            <button type="button" disabled={!wanted || wrong !== null || pending} onClick={() => setAsking(true)} className={MAUVE}>
              Sans code : montrer un QR code
            </button>
          </form>
        ) : (
          <AgentRules onRead={onRulesRead} />
        )}
        {asking && wanted && (
          <SecretCodeCard
            {...card}
            what={`Retirer ${points(wanted)} chez un agent`}
            onCode={(secret) =>
              void send(
                () => createTicketAction({ points: wanted, key: newId() }, secret),
                (made) => {
                  setAsking(false);
                  setTicket(made);
                },
                askRules,
              )
            }
          />
        )}
      </section>
      <AgentList list={agents.list} />
    </div>
  );
}

type News = { request: PlayerRequest | null; status: "pending" | "done" | "cancelled" | null };

/**
 * What an agent prepared for this player. Asked again every few seconds: the
 * agent types on one phone, the player reads on the other.
 */
export function AgentRequest({ rulesRead, onRulesRead, onChanged }: { rulesRead: boolean; onRulesRead: () => void; onChanged: () => void }) {
  const [request, setRequest] = useState<PlayerRequest | null>(null);
  /** The request whose card is open. */
  const [asking, setAsking] = useState<string | null>(null);
  /** Given for the code secret, and only for the request it was asked for. */
  const [number, setNumber] = useState<{ id: string; secret: string } | null>(null);
  const [given, setGiven] = useState<{ amount: string; taken: number } | null>(null);
  const shown = useRef<PlayerRequest | null>(null);
  const { pending, problem, setProblem, send } = useSend();

  const look = useCallback(async () => {
    if (document.visibilityState !== "visible") return;
    const last = shown.current;
    try {
      const response = await fetch(`/api/agent/news${last ? `?operation=${last.id}` : ""}`, { cache: "no-store" });
      if (!response.ok) return;
      const news: News = await response.json();
      if (last && news.status === "done" && shown.current === last) {
        setGiven({ amount: money(last.moneyMinor, last.currency), taken: last.points });
        onChanged();
      }
      shown.current = news.request;
      setRequest(news.request);
    } catch {
      // No network: the next look will tell.
    }
  }, [onChanged]);

  useEffect(() => {
    const first = setTimeout(look, 0);
    const timer = setInterval(look, 4_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [look, rulesRead]);

  if (given) {
    return (
      <div className="mt-[18px]">
        <Given {...given} onClose={() => setGiven(null)} />
      </div>
    );
  }
  if (!request) return null;
  const secret = number?.id === request.id ? number.secret : null;
  return (
    <section aria-label="Demande d’un agent" className={cn(NARROW, "mt-[18px]")}>
      <p className="w-fit rounded-full bg-[#fff0bf] px-3.5 py-1 text-[14px] font-bold text-[#6b4700]">Demande d’un agent</p>
      <Person name={request.name} image={request.image}>
        Agent {request.code}, {request.town}, {request.place}
      </Person>
      <Line label="Retrait" tone="mauve">
        {points(request.points)}
      </Line>
      <Line label="L’agent te donne" tone="yellow">
        {money(request.moneyMinor, request.currency)}
      </Line>
      {secret ? (
        <>
          <p className={cn(LABEL, "mt-4")}>Ton code à lui montrer</p>
          <Dark className="text-[46px] leading-[54px] tracking-[0.08em] lg:text-[58px] lg:leading-[66px]">
            {secret.slice(0, 3)} {secret.slice(3)}
          </Dark>
          <Warning red>Tu n’es pas avec {request.name} ? Ne donne ce code à personne.</Warning>
          <p className={cn(GREY, "mt-3 text-[14px] leading-5 lg:text-[16px]")}>Le code marche une seule fois, pendant 10 minutes.</p>
        </>
      ) : rulesRead ? (
        <button type="button" onClick={() => setAsking(request.id)} className={YELLOW}>
          Accepter ce retrait
        </button>
      ) : (
        <AgentRules onRead={onRulesRead} />
      )}
      {asking === request.id && !secret && (
        <SecretCodeCard
          what={`Retirer ${points(request.points)} chez ${request.name}`}
          pending={pending}
          problem={problem}
          onClose={() => {
            setAsking(null);
            setProblem(null);
          }}
          onCode={(code) =>
            void send(
              () => showNumberAction(request.id, code),
              (found) => {
                setAsking(null);
                setNumber({ id: request.id, secret: found });
              },
            )
          }
        />
      )}
      <Problem>{problem}</Problem>
      <button
        type="button"
        disabled={pending}
        onClick={() =>
          void send(
            () => cancelOperationAction(request.id),
            () => {
              shown.current = null;
              setRequest(null);
            },
          )
        }
        className={MAUVE}
      >
        Refuser cette demande
      </button>
    </section>
  );
}
