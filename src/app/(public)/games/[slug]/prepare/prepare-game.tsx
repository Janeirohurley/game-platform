"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
} from "react";
import { Bot, Globe, User, Users, type LucideIcon } from "lucide-react";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { saveLaunch } from "@/lib/games/launch";
import {
  gameName,
  type ChoiceValue,
  type GameEntry,
} from "@/lib/games/registry";
import {
  allowedValues,
  cleanChoices,
  cleanWay,
  MAX_NAME_LENGTH,
  playersOf,
  seatViews,
  toLaunch,
  waysOf,
  type SeatChoice,
  type Way,
  type WayChoices,
  type WayId,
} from "@/lib/games/setup";
import { cn } from "cn";
import { GameTable } from "./game-table";

const LILITA = "font-(family-name:--font-lilita)";
const INK_FOCUS =
  "outline-[#5b3fd0] has-focus-visible:outline-3 has-focus-visible:outline-offset-2";

function iconOf(way: Way): LucideIcon {
  if (way.id === "online") return Globe;
  if (way.id === "shared") return Users;
  return way.counts[0] === 1 ? User : Bot;
}

/* Browser memory ----------------------------------------------------------- */

/** Used alone when the browser refuses storage. */
const memory = new Map<string, string>();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

function readText(key: string): string | null {
  const text = memory.get(key);
  if (text !== undefined) return text;
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeText(key: string, text: string) {
  memory.set(key, text);
  try {
    localStorage.setItem(key, text);
  } catch {
    // `memory` keeps it until the page is left.
  }
  listeners.forEach((listener) => listener());
}

function useStoredText(key: string): string | null {
  return useSyncExternalStore(
    subscribe,
    () => readText(key),
    () => null,
  );
}

/* Controls ----------------------------------------------------------------- */

function Group({
  label,
  note,
  children,
}: {
  label: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 font-semibold">{label}</legend>
      {children}
      {note && <p className="mt-2 text-sm text-[#6b6380]">{note}</p>}
    </fieldset>
  );
}

function Choices({
  label,
  note,
  values,
  value,
  onChange,
}: {
  label: string;
  note?: string;
  values: readonly { value: ChoiceValue; label?: string }[];
  value: ChoiceValue;
  onChange: (value: ChoiceValue) => void;
}) {
  const name = useId();
  const words = values.some((choice) => choice.label);
  // Long rows of numbers are cut in two equal ones.
  const columns =
    values.length > 7 ? Math.ceil(values.length / 2) : values.length;

  return (
    <Group label={label} note={note}>
      <div
        className={cn("gap-2", words ? "flex flex-wrap" : "grid")}
        style={
          words
            ? undefined
            : { gridTemplateColumns: `repeat(${columns}, minmax(0, 76px))` }
        }
      >
        {values.map((choice) => (
          <label
            key={choice.value}
            className={cn(
              "relative flex h-11 cursor-pointer items-center justify-center rounded-xl border-2 border-[#d8d2e6] bg-white font-semibold transition-colors hover:border-[#a79fc9] motion-reduce:transition-none",
              "has-checked:border-[#b87c00] has-checked:bg-[#ffd54a]",
              INK_FOCUS,
              words && "grow px-3",
            )}
          >
            <input
              type="radio"
              name={name}
              checked={choice.value === value}
              onChange={() => onChange(choice.value)}
              className="absolute inset-0 cursor-pointer opacity-0"
            />
            {choice.label ?? choice.value}
          </label>
        ))}
      </div>
    </Group>
  );
}

function WayTiles({
  ways,
  value,
  onChange,
}: {
  ways: Way[];
  value: WayId;
  onChange: (id: WayId) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="sr-only">Façon de jouer</legend>
      <div className="grid auto-cols-fr grid-flow-col gap-2.5">
        {ways.map((way) => {
          const Icon = iconOf(way);
          return (
            <label
              key={way.id}
              className={cn(
                LILITA,
                "relative flex h-[84px] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-[#d8d2e6] bg-white text-[17px] leading-none transition-colors hover:border-[#a79fc9] motion-reduce:transition-none lg:h-[96px] lg:text-xl",
                "has-checked:border-[#14102b] has-checked:bg-[#14102b] has-checked:text-white has-checked:[&_svg]:text-[#ffd54a]",
                INK_FOCUS,
              )}
            >
              <input
                type="radio"
                name="way"
                checked={way.id === value}
                onChange={() => onChange(way.id)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <Icon aria-hidden strokeWidth={2.4} className="size-7 lg:size-8" />
              {way.label}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function SeatEditor({
  game,
  index,
  seat,
  onChange,
}: {
  game: GameEntry;
  index: number;
  seat: SeatChoice;
  onChange: (seat: SeatChoice) => void;
}) {
  const nameId = useId();
  const level = game.setup?.seatLevel;
  if (!level) return null;

  const color = game.setup?.seats?.[index]?.name;
  const place = `Place ${index + 1}${color ? ` · ${color}` : ""}`;

  return (
    <div className="flex flex-col gap-3 rounded-2xl bg-[#efeaf8] p-4">
      {index > 0 && (
        <Choices
          label={place}
          values={[
            { value: "friend", label: "Un ami" },
            { value: "computer", label: "Ordinateur" },
          ]}
          value={seat.level === null ? "friend" : "computer"}
          onChange={(kind) =>
            onChange({
              ...seat,
              level: kind === "computer" ? level.initial : null,
            })
          }
        />
      )}
      {seat.level === null ? (
        <div>
          <label htmlFor={nameId} className="mb-2 block font-semibold">
            {index === 0 ? `${place} : ton prénom` : "Son prénom"}{" "}
            <span className="font-normal text-[#6b6380]">(si tu veux)</span>
          </label>
          <input
            id={nameId}
            type="text"
            autoComplete="off"
            maxLength={MAX_NAME_LENGTH}
            value={seat.name}
            onChange={(event) => onChange({ ...seat, name: event.target.value })}
            className="h-11 w-full rounded-xl border-2 border-[#a79fc9] bg-white px-3 text-base outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2"
          />
        </div>
      ) : (
        <Choices
          label={level.label}
          values={level.values}
          value={seat.level}
          onChange={(value) => onChange({ ...seat, level: value })}
        />
      )}
    </div>
  );
}

/* Page --------------------------------------------------------------------- */

export function PrepareGame({
  game,
  signedIn,
  askedWay,
}: {
  game: GameEntry;
  signedIn: boolean;
  /** Way asked by the link that led here, before the remembered one. */
  askedWay?: WayId;
}) {
  const router = useRouter();
  const [leaving, startLeaving] = useTransition();
  const [asked, setAsked] = useState(askedWay);
  const [picked, setPicked] = useState(1);

  const key = `arena:${game.slug}:setup`;
  const stored = useStoredText(key);
  const canResume = useStoredText(`arena:${game.slug}:local`) !== null;

  const ways = useMemo(() => waysOf(game), [game]);
  const all = useMemo(() => cleanChoices(game, stored), [game, stored]);

  const wayId = asked ?? all.way;
  const way = ways.find(({ id }) => id === wayId) ?? ways[0];
  const choices = all.ways[way.id] as WayChoices;
  const online = way.id === "online";
  const editable = choices.seats.length > 0;
  const seat = Math.min(picked, playersOf(way, choices) - 1);

  const save = (id: WayId, next: WayChoices) => {
    setAsked(undefined);
    writeText(
      key,
      JSON.stringify({ way: id, ways: { ...all.ways, [id]: next } }),
    );
  };

  const play = () => {
    save(way.id, choices);

    if (online && !signedIn) {
      const back = `/games/${game.slug}/prepare`;
      router.push(`/sign-in?redirect=${encodeURIComponent(back)}`);
      return;
    }
    saveLaunch(game.slug, toLaunch(way, choices));
    startLeaving(() =>
      router.push(`/games/${game.slug}/${online ? "play" : "local"}`),
    );
  };

  const link =
    "mx-auto w-fit rounded font-medium text-[#5b3fd0] underline underline-offset-4 outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-4";

  return (
    <div className="mx-auto grid w-full max-w-[1520px] flex-1 grid-cols-[minmax(0,1fr)] content-start gap-4 px-4 pb-4 lg:grid-cols-[minmax(0,1fr)_minmax(420px,524px)] lg:content-center lg:items-center lg:gap-[clamp(20px,3.5vw,56px)] lg:px-10 lg:pb-10 xl:px-16">
      <GameTable
        game={game}
        seats={seatViews(game, way, choices)}
        selected={editable ? seat : null}
        onSelect={editable ? setPicked : undefined}
      />

      <form
        onSubmit={(event) => {
          event.preventDefault();
          play();
        }}
        className="relative z-10 flex flex-col gap-5 rounded-[24px] bg-[#fffdf7] p-5 pb-0 text-[#14102b] shadow-[0_18px_44px_#14102b80] lg:rounded-[30px] lg:p-10 lg:pb-0"
      >
        <div>
          <h1
            className={cn(LILITA, "text-[32px] leading-none lg:text-[44px]")}
          >
            Prépare ta partie
          </h1>
          <p className="mt-1.5 text-lg text-[#6b6380]">{gameName(game)}</p>
        </div>

        {ways.length > 1 && (
          <WayTiles
            ways={ways}
            value={way.id}
            onChange={(id) => save(id, all.ways[id] as WayChoices)}
          />
        )}

        {way.options.map((option) => (
          <Choices
            key={`${way.id}-${option.id}`}
            label={option.label}
            note={option.note}
            values={allowedValues(option, way, choices)}
            value={choices.options[option.id]}
            onChange={(value) =>
              save(
                way.id,
                // Fewer players may leave too many computers.
                cleanWay(game, way, {
                  ...choices,
                  options: { ...choices.options, [option.id]: value },
                }),
              )
            }
          />
        ))}

        {editable && (
          <div>
            <p className="mb-2 text-sm text-[#6b6380]">
              Touche une place autour de la table pour la changer.
            </p>
            <SeatEditor
              game={game}
              index={seat}
              seat={choices.seats[seat]}
              onChange={(next) =>
                save(way.id, {
                  ...choices,
                  seats: choices.seats.map((old, i) =>
                    i === seat ? next : old,
                  ),
                })
              }
            />
          </div>
        )}

        {/* Always in sight: under the thumb, or on a short laptop screen. */}
        <div className="sticky bottom-0 z-10 -mx-5 mt-auto flex flex-col gap-3 rounded-b-[24px] bg-[#fffdf7] px-5 pb-5 pt-3 lg:-mx-10 lg:rounded-b-[30px] lg:px-10 lg:pb-9">
          <button
            type="submit"
            disabled={leaving}
            className={cn(
              BUTTON,
              BUTTON_YELLOW,
              "h-[60px] w-full cursor-pointer text-[25px] focus-visible:outline-[#5b3fd0] lg:h-[68px] lg:text-[28px]",
            )}
          >
            {leaving ? "Un instant…" : online ? "Ouvrir ma table" : "Jouer"}
          </button>
          {online ? (
            <>
              {!signedIn && (
                <p className="mt-1 text-center text-sm text-[#6b6380]">
                  Tu te connectes d’abord. Tes choix restent ici.
                </p>
              )}
              <Link href={`/games/${game.slug}/play`} className={link}>
                Rejoindre une table ouverte
              </Link>
            </>
          ) : (
            canResume && (
              <Link href={`/games/${game.slug}/local`} className={link}>
                Reprendre la partie en cours
              </Link>
            )
          )}
        </div>
      </form>
    </div>
  );
}
