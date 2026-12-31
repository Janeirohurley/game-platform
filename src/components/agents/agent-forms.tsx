"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { SecretCodeCard } from "@/components/account/secret-code";
import { ThreePiles } from "@/components/coins";
import { CARD_TITLE, points } from "@/components/wallet/wallet-shared";
import {
  applyAsAgentAction,
  askCashAction,
  askSupplyAction,
  cancelOperationAction,
  confirmWithdrawalAction,
  depositAtAgentAction,
  findPlayerAction,
  prepareWithdrawalAction,
  receiveCommissionsAction,
  takeTicketAction,
} from "@/lib/agents/actions";
import { commissionOf, withdrawalTerms } from "@/lib/agents/rules";
import { newId } from "@/lib/new-id";
import { pointsFor } from "@/lib/wallet/prices";
import { cn } from "cn";
import { Check, useSend } from "./agent-client";
import { AgentScan } from "./scan-button";
import { Dark, GREY, LABEL, Line, MAUVE, money, Person, Problem, readMoneyText, readPoints, TextField, Warning, YELLOW } from "./agent-shared";

/** The numbers of the owner, read with the page. */
export interface Terms {
  currency: string;
  buyMinorPerPoint: number;
  sellMinorPerPoint: number;
  minWithdrawalPoints: number;
  depositBps: number;
  withdrawalBps: number;
}

type Found = { name: string; image: string | null };

/** The name, then the face: looked for once the agent stops typing. */
function PlayerField({ typed, onType, player, onFound, children }: { typed: string; onType: (text: string) => void; player: Found | null; onFound: (player: Found | null) => void; children: string }) {
  const [problem, setProblem] = useState<string | null>(null);
  const name = typed.trim().replace(/^@/, "");

  useEffect(() => {
    if (name.length < 2) return;
    let current = true;
    const timer = setTimeout(async () => {
      const result = await findPlayerAction(name).catch(() => null);
      if (!current) return;
      onFound(result?.ok ? result.value : null);
      setProblem(result ? (result.ok ? null : result.message) : "Pas de réseau. Vérifie ta connexion.");
    }, 500);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [name, onFound]);

  return (
    <>
      <TextField
        id="player-name"
        label="Le nom du joueur"
        placeholder="@"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={40}
        value={typed}
        onChange={(event) => {
          onType(event.target.value);
          onFound(null);
          setProblem(null);
        }}
      />
      <div aria-live="polite">
        {player ? (
          <Person name={player.name} image={player.image}>
            {children}
          </Person>
        ) : (
          problem && <Problem>{problem}</Problem>
        )}
      </div>
    </>
  );
}

function Done({ title, children, onAgain, again }: { title: string; children: ReactNode; onAgain?: () => void; again?: string }) {
  return (
    <div className="text-center" aria-live="polite">
      <ThreePiles className="mx-auto w-40" />
      <h2 className={cn(CARD_TITLE, "mt-4")}>{title}</h2>
      {children}
      {onAgain && (
        <button type="button" onClick={onAgain} className={YELLOW}>
          {again}
        </button>
      )}
      <Link href="/agent" className={MAUVE}>
        Espace agent
      </Link>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Deposit
// ---------------------------------------------------------------------------

export function DepositForm({ terms, balance, initialPlayer }: { terms: Terms; balance: number; initialPlayer: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialPlayer);
  const [player, setPlayer] = useState<Found | null>(null);
  const [cash, setCash] = useState("");
  const [done, setDone] = useState<{ sent: number; to: string; commission: number } | null>(null);
  const [asking, setAsking] = useState(false);
  const key = useRef(newId());
  const { pending, problem, setProblem, send } = useSend();

  const moneyMinor = readMoneyText(cash, terms.currency);
  const amount = moneyMinor === null ? null : pointsFor(moneyMinor, terms.buyMinorPerPoint);
  const wrong = !cash.trim()
    ? null
    : amount === null
      ? `Écris un montant qui se divise par ${money(terms.buyMinorPerPoint, terms.currency)}.`
      : amount > balance
        ? `Tu n’as que ${points(balance)}. Demande plus de points.`
        : null;

  if (done) {
    return (
      <Done
        title="Dépôt envoyé"
        again="Un autre dépôt"
        onAgain={() => {
          setDone(null);
          setName("");
          setPlayer(null);
          setCash("");
        }}
      >
        <p className={cn(GREY, "mt-2 text-[16px] leading-6 lg:text-[18px]")}>
          {done.to} a reçu {points(done.sent)}.
        </p>
        <Line label="Tu gagnes" tone="green">
          + {points(done.commission)}
        </Line>
      </Done>
    );
  }

  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (player && amount && !wrong) setAsking(true);
        }}
      >
        <AgentScan
          className="mt-0"
          onPlayer={(scanned) => {
            if (scanned === name) return;
            setName(scanned);
            setPlayer(null);
          }}
        />
        <PlayerField typed={name} onType={setName} player={player} onFound={setPlayer}>
          Demande-lui si c’est bien lui
        </PlayerField>
        <TextField
          id="deposit-cash"
          label="Argent reçu en main"
          unit={terms.currency}
          inputMode="decimal"
          value={cash}
          aria-invalid={wrong !== null}
          onChange={(event) => {
            setCash(event.target.value);
            setProblem(null);
          }}
        />
        <Line label="Il reçoit" tone="yellow">
          {points(wrong ? 0 : (amount ?? 0))}
        </Line>
        <Line label="Il te restera" tone="mauve">
          {points(balance - (wrong ? 0 : (amount ?? 0)))}
        </Line>
        <Line label="Tu gagnes" tone="green">
          + {points(commissionOf(wrong ? 0 : (amount ?? 0), terms.depositBps))}
        </Line>
        <Warning>Compte l’argent avant. Un dépôt envoyé ne s’annule pas ici.</Warning>
        <Problem>{wrong ?? problem}</Problem>
        <button type="submit" disabled={!player || !amount || wrong !== null || pending} className={YELLOW}>
          {pending ? "Envoi…" : amount && !wrong ? `Envoyer ${points(amount)}` : "Envoyer"}
        </button>
      </form>
      {asking && player && amount && moneyMinor !== null && (
        <SecretCodeCard
          what={`Envoyer ${points(amount)} à ${player.name}`}
          pending={pending}
          problem={problem}
          onClose={() => {
            setAsking(false);
            setProblem(null);
          }}
          onCode={(code) =>
            void send(
              () => depositAtAgentAction({ username: player.name, moneyMinor, points: amount, key: key.current }, code),
              ({ points: sent, commission }) => {
                key.current = newId();
                setAsking(false);
                setDone({ sent, to: player.name, commission });
                router.refresh();
              },
            )
          }
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------
// Withdrawal
// ---------------------------------------------------------------------------

type Paid = { moneyMinor: number; currency: string; agentPoints: number; commission: number };

function Paying({ paid }: { paid: Paid }) {
  return (
    <Done title="Donne l’argent maintenant">
      <Dark className="text-[36px] lg:text-[46px]">{money(paid.moneyMinor, paid.currency)}</Dark>
      <Line label="Tu as reçu" tone="mauve">
        {points(paid.agentPoints)}
      </Line>
      <Line label="Tu gagnes" tone="green">
        + {points(paid.commission)}
      </Line>
    </Done>
  );
}

export function WithdrawalForm({ terms, code }: { terms: Terms; code: string }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [player, setPlayer] = useState<Found | null>(null);
  const [typed, setTyped] = useState("");
  const [secret, setSecret] = useState("");
  const [prepared, setPrepared] = useState<{ id: string; points: number } | null>(null);
  const [paid, setPaid] = useState<Paid | null>(null);
  const { pending, problem, setProblem, send } = useSend();

  const wanted = readPoints(typed);
  const found = wanted ? withdrawalTerms(wanted, terms) : null;
  const wrong = !typed.trim()
    ? null
    : !found
      ? "Écris un nombre entier."
      : wanted! < terms.minWithdrawalPoints
        ? `Le minimum est ${points(terms.minWithdrawalPoints)}.`
        : null;

  if (paid) return <Paying paid={paid} />;

  const numbers = found && !wrong && wanted && (
    <>
      <Line label="Tu lui donnes" tone="yellow">
        {money(found.moneyMinor, terms.currency)}
      </Line>
      <Line label="Tu recevras" tone="mauve">
        {points(found.agentPoints)}
      </Line>
      <Line label="Tu gagnes" tone="green">
        + {points(commissionOf(wanted, terms.withdrawalBps))}
      </Line>
    </>
  );

  if (prepared && player) {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send(
            () => confirmWithdrawalAction(prepared.id, secret),
            (done) => {
              setPaid(done);
              router.refresh();
            },
          );
        }}
      >
        <Person name={player.name} image={player.image}>
          Retire {points(prepared.points)}
        </Person>
        {numbers}
        <TextField
          id="withdrawal-secret"
          label="Le code qu’il voit sur son téléphone"
          inputMode="numeric"
          autoFocus
          maxLength={7}
          value={secret}
          onChange={(event) => {
            setSecret(event.target.value.replace(/[^\d ]/g, ""));
            setProblem(null);
          }}
          className="h-[72px] text-center font-(family-name:--font-lilita) text-[38px] tracking-[0.12em] lg:h-[84px] lg:text-[46px]"
        />
        <p className={cn(GREY, "mt-2 text-[14px] leading-5 lg:text-[16px]")}>Il ouvre « Tes points » sur son téléphone. Le code marche pendant 10 minutes.</p>
        <Problem>{problem}</Problem>
        <button type="submit" disabled={secret.replace(/\s/g, "").length !== 6 || pending} className={YELLOW}>
          {pending ? "Un instant…" : "Valider le retrait"}
        </button>
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            void send(
              () => cancelOperationAction(prepared.id),
              () => {
                setPrepared(null);
                setSecret("");
              },
            )
          }
          className={MAUVE}
        >
          Annuler
        </button>
      </form>
    );
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!player || !wanted || wrong) return;
        void send(
          () => prepareWithdrawalAction({ username: player.name, points: wanted, key: newId() }),
          ({ id }) => setPrepared({ id, points: wanted }),
        );
      }}
    >
      <AgentScan className="mt-0" />
      <Warning>Le joueur peut aussi le faire seul, avec ton code : {code}</Warning>
      <PlayerField typed={name} onType={setName} player={player} onFound={setPlayer}>
        Montre-lui l’écran
      </PlayerField>
      <TextField
        id="withdrawal-points"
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
      {numbers}
      <Problem>{wrong ?? problem}</Problem>
      <button type="submit" disabled={!player || !numbers || pending} className={YELLOW}>
        {pending ? "Un instant…" : "Demander son code"}
      </button>
    </form>
  );
}

/** The withdrawal a player prepared alone, opened from their screen. */
export function TicketForm({ id, player, amount, terms }: { id: string; player: Found; amount: number; terms: Terms }) {
  const router = useRouter();
  const [paid, setPaid] = useState<Paid | null>(null);
  const [together, setTogether] = useState(false);
  const { pending, problem, send } = useSend();
  const found = withdrawalTerms(amount, terms);
  if (paid) return <Paying paid={paid} />;
  return (
    <>
      <Person name={player.name} image={player.image}>
        Retire {points(amount)}
      </Person>
      <Line label="Tu lui donnes" tone="yellow">
        {found ? money(found.moneyMinor, terms.currency) : "—"}
      </Line>
      <Line label="Tu recevras" tone="mauve">
        {points(found?.agentPoints ?? 0)}
      </Line>
      <Line label="Tu gagnes" tone="green">
        + {points(commissionOf(amount, terms.withdrawalBps))}
      </Line>
      <Check checked={together} onChange={setTogether}>
        Ce joueur est devant moi et j’ai l’argent.
      </Check>
      <Problem>{problem}</Problem>
      <button
        type="button"
        disabled={!together || !found || pending}
        onClick={() =>
          void send(
            () => takeTicketAction(id),
            (done) => {
              setPaid(done);
              router.refresh();
            },
          )
        }
        className={YELLOW}
      >
        {pending ? "Un instant…" : "Accepter et payer"}
      </button>
      <Link href="/agent" className={MAUVE}>
        Non, revenir
      </Link>
    </>
  );
}

// ---------------------------------------------------------------------------
// With the office
// ---------------------------------------------------------------------------

export function SupplyForm({ terms, balance, instructions, office }: { terms: Terms; balance: number; instructions: string; office: string }) {
  const router = useRouter();
  const [cash, setCash] = useState("");
  const [atOffice, setAtOffice] = useState(instructions === "");
  const [reference, setReference] = useState("");
  const [payer, setPayer] = useState("");
  const key = useRef(newId());
  const { pending, problem, setProblem, send } = useSend();

  const moneyMinor = readMoneyText(cash, terms.currency);
  const amount = moneyMinor === null ? null : pointsFor(moneyMinor, terms.buyMinorPerPoint);
  const wrong = cash.trim() && amount === null ? `Écris un montant qui se divise par ${money(terms.buyMinorPerPoint, terms.currency)}.` : null;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (!amount) return;
        void send(
          () =>
            askSupplyAction({
              office: atOffice, moneyMinor, currency: terms.currency, points: amount, reference, payerNumber: payer, idempotencyKey: key.current,
            }),
          () => {
            key.current = newId();
            setCash("");
            setReference("");
            toast.success("Demande envoyée.");
            router.refresh();
          },
        );
      }}
    >
      <p className={cn(GREY, "text-[15px] lg:text-[17px]")}>Il te reste {points(balance)}.</p>
      <TextField
        id="supply-cash"
        label="Combien tu paies ?"
        unit={terms.currency}
        inputMode="decimal"
        value={cash}
        aria-invalid={wrong !== null}
        onChange={(event) => {
          setCash(event.target.value);
          setProblem(null);
        }}
      />
      <Line label="Tu recevras" tone="yellow">
        {points(amount ?? 0)}
      </Line>
      {instructions && (
        <>
          <p id="supply-how" className={cn(LABEL, "mt-5")}>
            Comment tu paies ?
          </p>
          <div role="group" aria-labelledby="supply-how" className="mt-2 grid grid-cols-2 gap-2.5">
            {(
              [
                [false, "Par téléphone", "Avec une référence"],
                [true, "Au bureau", "Argent en main"],
              ] as const
            ).map(([value, title, text]) => (
              <button
                key={title}
                type="button"
                aria-pressed={atOffice === value}
                onClick={() => setAtOffice(value)}
                className="cursor-pointer rounded-[16px] border-[2.5px] border-[#d5cee9] bg-white px-3.5 py-2.5 text-left outline-offset-3 outline-[#5b3fd0] focus-visible:outline-3 aria-pressed:border-[#5b3fd0] aria-pressed:bg-[#f1edfb]"
              >
                <strong className="block text-[16px] leading-5">{title}</strong>
                <span className={cn(GREY, "mt-1 block text-[13px] leading-[18px] lg:text-[15px]")}>{text}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {atOffice ? (
        <Place>{office}</Place>
      ) : (
        <>
          <Place label="Envoie l’argent">{instructions}</Place>
          <TextField id="supply-reference" label="Référence du paiement" autoCapitalize="characters" spellCheck={false} maxLength={60} value={reference} onChange={(event) => setReference(event.target.value)} />
          <TextField id="supply-payer" label="Numéro qui a payé" type="tel" autoComplete="tel" maxLength={30} value={payer} onChange={(event) => setPayer(event.target.value)} />
        </>
      )}
      <Problem>{wrong ?? problem}</Problem>
      <button type="submit" disabled={!amount || (!atOffice && (!reference.trim() || !payer.trim())) || pending} className={YELLOW}>
        {pending ? "Envoi…" : amount ? `Demander ${points(amount)}` : "Demander"}
      </button>
    </form>
  );
}

function Place({ label = "Où aller", children }: { label?: string; children: string }) {
  return (
    <>
      <p className={cn(LABEL, "mt-5")}>{label}</p>
      <p className="mt-1.5 rounded-[16px] border-2 border-[#d5cee9] bg-white px-4 py-3 text-[15px] leading-6 break-words whitespace-pre-line lg:text-[17px]">{children}</p>
    </>
  );
}

export function CashForm({ buyMinorPerPoint, currency, balance, office }: { buyMinorPerPoint: number; currency: string; balance: number; office: string }) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [typed, setTyped] = useState("");
  const { pending, problem, setProblem, send } = useSend();
  const wanted = readPoints(typed);
  const wrong = !typed.trim() ? null : wanted === null ? "Écris un nombre entier." : wanted > balance ? `Tu n’as que ${points(balance)}.` : null;
  return (
    <>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (wanted && !wrong) setAsking(true);
        }}
      >
        <p className={cn(GREY, "text-[15px] lg:text-[17px]")}>Tu as {points(balance)}.</p>
        <TextField
          id="cash-points"
          label="Points à rendre"
          unit="points"
          inputMode="numeric"
          value={typed}
          aria-invalid={wrong !== null}
          onChange={(event) => {
            setTyped(event.target.value);
            setProblem(null);
          }}
        />
        <Line label="Le bureau te donne" tone="yellow">
          {money((wrong ? 0 : (wanted ?? 0)) * buyMinorPerPoint, currency)}
        </Line>
        <Place>{office}</Place>
        <Warning>Tes points partent quand tu donnes ton code au bureau. Donne-le après avoir reçu l’argent.</Warning>
        <Problem>{wrong ?? problem}</Problem>
        <button type="submit" disabled={!wanted || wrong !== null || pending} className={YELLOW}>
          {pending ? "Un instant…" : "Préparer mon passage"}
        </button>
      </form>
      {asking && wanted && (
        <SecretCodeCard
          what={`Rendre ${points(wanted)} au bureau`}
          pending={pending}
          problem={problem}
          onClose={() => {
            setAsking(false);
            setProblem(null);
          }}
          onCode={(code) => void send(() => askCashAction({ points: wanted, key: newId() }, code), () => router.refresh())}
        />
      )}
    </>
  );
}

export function CancelCash({ id }: { id: string }) {
  const router = useRouter();
  const { pending, problem, send } = useSend();
  return (
    <>
      <Problem>{problem}</Problem>
      <button type="button" disabled={pending} onClick={() => void send(() => cancelOperationAction(id), () => router.refresh())} className={MAUVE}>
        Annuler mon passage
      </button>
    </>
  );
}

export function ReceiveButton({ ready }: { ready: number }) {
  const router = useRouter();
  const { pending, problem, send } = useSend();
  return (
    <>
      <Problem>{problem}</Problem>
      <button
        type="button"
        disabled={ready === 0 || pending}
        onClick={() =>
          void send(receiveCommissionsAction, (got) => {
            toast.success(`${points(got)} dans tes points à vendre.`);
            router.refresh();
          })
        }
        className={YELLOW}
      >
        {ready === 0 ? "Recevoir" : `Recevoir ${points(ready)}`}
      </button>
    </>
  );
}

// ---------------------------------------------------------------------------
// Becoming one
// ---------------------------------------------------------------------------

export function ApplyForm({ conditions, age }: { conditions: string; age: number }) {
  const router = useRouter();
  const [values, setValues] = useState({ fullName: "", phone: "", town: "", place: "" });
  const [accepted, setAccepted] = useState(false);
  const [adult, setAdult] = useState(false);
  const [noPlay, setNoPlay] = useState(false);
  const { pending, problem, send } = useSend();
  const field = (name: keyof typeof values, label: string, placeholder: string, more: object = {}) => (
    <TextField id={`apply-${name}`} label={label} placeholder={placeholder} maxLength={120} required value={values[name]} onChange={(event) => setValues({ ...values, [name]: event.target.value })} {...more} />
  );
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        void send(() => applyAsAgentAction({ ...values, accepted }), () => router.refresh());
      }}
    >
      {field("fullName", "Ton nom complet", "Comme sur ta carte", { autoComplete: "name" })}
      {field("phone", "Ton téléphone", "", { type: "tel", autoComplete: "tel", maxLength: 30 })}
      {field("town", "Ta ville et ton quartier", "Exemple : Gitega, centre")}
      {field("place", "Où les joueurs te trouvent", "Boutique, marché, maison…")}
      <p className={cn(GREY, "mt-1.5 text-[13px] leading-5 lg:text-[15px]")}>Les joueurs voient ta ville et cet endroit. Ton nom complet et ton téléphone restent au système.</p>
      <p id="apply-conditions" className={cn(LABEL, "mt-5")}>
        Les conditions
      </p>
      <div
        role="region"
        aria-labelledby="apply-conditions"
        tabIndex={0}
        className="mt-1.5 max-h-60 overflow-y-auto rounded-[16px] border-2 border-[#d5cee9] bg-white px-4 py-3 text-[15px] leading-6 break-words whitespace-pre-line outline-[#5b3fd0] focus-visible:outline-3 lg:text-[17px] lg:leading-7"
      >
        {conditions}
      </div>
      <Check checked={accepted} onChange={setAccepted}>
        J’accepte les conditions.
      </Check>
      <Check checked={adult} onChange={setAdult}>
        J’ai {age} ans ou plus.
      </Check>
      <Check checked={noPlay} onChange={setNoPlay}>
        Ce compte ne jouera pas.
      </Check>
      <Problem>{problem}</Problem>
      <button type="submit" disabled={!accepted || !adult || !noPlay || Object.values(values).some((value) => !value.trim()) || pending} className={YELLOW}>
        {pending ? "Envoi…" : "Envoyer ma demande"}
      </button>
    </form>
  );
}
