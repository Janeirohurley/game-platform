"use client";

import { useEffect, useState } from "react";

import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Switch } from "@/components/ui/switch";
import {
  bindBotAction,
  createBotAction,
  deleteBotAction,
  provisionBotsAction,
  searchAccountsAction,
  updateBotAction,
} from "@/lib/admin/bot-actions";
import type { AdminBotListRow, AttachableAccountRow } from "@/lib/admin/bot-queries";
import { parseInteger } from "@/lib/admin/url-params";
import type { BotDifficulty, BotMode } from "@/lib/db/schema/bots";
import { cn } from "cn";
import { AdminIcon } from "./icons";
import { Modal, ModalActions, useAdminAction } from "./modal";
import {
  BLOCK,
  BUTTON_MAUVE,
  BUTTON_YELLOW,
  Choices,
  count,
  FIELD,
  FOCUS,
  gameLabel,
  HINT,
  LABEL,
  LINES,
  LINK,
  List,
  Pill,
  SMALL,
  TALL,
  Who,
  type Tone,
} from "./ui";
import { ConfirmWindow, MENU, MenuAction, MORE_BUTTON } from "./user-row-actions";

const LEVELS = [
  { value: "easy", label: "Facile" },
  { value: "normal", label: "Normal" },
  { value: "hard", label: "Difficile" },
] as const;

const KNOBS = [
  { value: "0.25", label: "Faible" },
  { value: "0.5", label: "Moyenne" },
  { value: "0.75", label: "Forte" },
] as const;
type Knob = (typeof KNOBS)[number]["value"];

const STATES: Record<AdminBotListRow["status"], { label: string; tone: Tone }> = {
  idle: { label: "Disponible", tone: "green" },
  in_match: { label: "En partie", tone: "yellow" },
  disabled: { label: "Éteint", tone: "grey" },
};

/** A robot without its own settings plays with 0.5. */
const knob = (value = 0.5): Knob => (value <= 0.375 ? "0.25" : value >= 0.625 ? "0.75" : "0.5");
const labelOf = <Value extends string>(options: readonly { value: Value; label: string }[], value: Value) =>
  options.find((option) => option.value === value)?.label ?? value;

const nameOf = (bot: AdminBotListRow) => bot.gamerTag ?? bot.displayName ?? bot.label ?? "Robot";
const roleOf = (bot: AdminBotListRow) => (bot.mode === "pool" ? "En réserve" : `Joue pour ${nameOf(bot)}`);

type Kind = "edit" | "bind" | "delete";

/** The robots of the page and their windows. */
export function BotsList({ rows }: { rows: AdminBotListRow[] }) {
  const [open, setOpen] = useState<{ kind: Kind; bot: AdminBotListRow } | null>(null);
  const close = () => setOpen(null);

  const who = (bot: AdminBotListRow, details: string) => (
    <Who robot name={nameOf(bot)}>
      {[details, bot.label !== nameOf(bot) && bot.label].filter(Boolean).join(", ")}
    </Who>
  );
  const state = (bot: AdminBotListRow) => <Pill tone={STATES[bot.status].tone}>{STATES[bot.status].label}</Pill>;
  const menu = (bot: AdminBotListRow, edit: boolean) => (
    <DropdownMenuContent align="end" className={MENU}>
      {edit && (
        <MenuAction icon="rates" onClick={() => setOpen({ kind: "edit", bot })}>
          Régler
        </MenuAction>
      )}
      <MenuAction icon="player" onClick={() => setOpen({ kind: "bind", bot })}>
        Jouer pour un compte
      </MenuAction>
      <MenuAction icon="close" danger onClick={() => setOpen({ kind: "delete", bot })}>
        Supprimer
      </MenuAction>
    </DropdownMenuContent>
  );

  return (
    <>
      <List
        label="Robots"
        rows={rows}
        rowKey={(bot) => bot.id}
        rowClass="h-16"
        columns={[
          { title: "Robot", className: "w-[27%]", cell: (bot) => who(bot, gameLabel(bot.gameId)) },
          { title: "Rôle", className: "font-medium", cell: roleOf },
          { title: "Niveau", className: "font-medium", cell: (bot) => labelOf(LEVELS, bot.difficulty) },
          {
            title: "Audace",
            className: "font-medium",
            cell: (bot) => (
              <span title={`Prudence : ${labelOf(KNOBS, knob(bot.config?.caution)).toLowerCase()}`}>
                {labelOf(KNOBS, knob(bot.config?.aggression))}
              </span>
            ),
          },
          { title: "État", cell: state },
          {
            title: "",
            className: "w-36",
            cell: (bot) => (
              <span className="flex justify-end gap-2">
                <button
                  type="button"
                  aria-label={`Régler ${nameOf(bot)}`}
                  onClick={() => setOpen({ kind: "edit", bot })}
                  className={cn(BUTTON_MAUVE, SMALL)}
                >
                  Régler
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger aria-label={`Autres actions pour ${nameOf(bot)}`} className={MORE_BUTTON}>
                    <AdminIcon name="more" />
                  </DropdownMenuTrigger>
                  {menu(bot, false)}
                </DropdownMenu>
              </span>
            ),
          },
        ]}
        block={(bot) => (
          <DropdownMenu>
            <DropdownMenuTrigger className={cn("block w-full cursor-pointer rounded-lg py-3.5 text-left data-popup-open:bg-[#f1edfb]", FOCUS)}>
              <span className="flex items-center justify-between gap-3">
                {who(bot, `${gameLabel(bot.gameId)}, ${roleOf(bot).replace(/^\w/, (letter) => letter.toLowerCase())}`)}
                {state(bot)}
              </span>
              <span className="mt-1.5 flex justify-between gap-3 pl-12 text-[14.5px]">
                <span className="text-[#6b6380]">Niveau et audace</span>
                <strong>
                  {labelOf(LEVELS, bot.difficulty)}, {labelOf(KNOBS, knob(bot.config?.aggression)).toLowerCase()}
                </strong>
              </span>
            </DropdownMenuTrigger>
            {menu(bot, true)}
          </DropdownMenu>
        )}
      />
      {open?.kind === "edit" && <BotWindow bot={open.bot} games={[]} onClose={close} />}
      {open?.kind === "bind" && <BindWindow bot={open.bot} onClose={close} />}
      {open?.kind === "delete" && (
        <ConfirmWindow
          title={`Supprimer ${nameOf(open.bot)} ?`}
          text={
            open.bot.mode === "pool"
              ? "Le compte créé pour ce robot disparaît avec lui."
              : `Le compte ${nameOf(open.bot)} reste. Seul le robot disparaît.`
          }
          button="Supprimer"
          danger
          action={() => deleteBotAction({ botId: open.bot.id })}
          onClose={close}
        />
      )}
    </>
  );
}

/** « Remplir la réserve » and « Nouveau robot » */
export function BotButtons({ games }: { games: string[] }) {
  const [open, setOpen] = useState<"create" | "fill" | null>(null);
  const close = () => setOpen(null);
  return (
    <div className="grid grid-cols-2 gap-2 lg:flex lg:gap-3">
      <button type="button" onClick={() => setOpen("fill")} className={cn(BUTTON_MAUVE, TALL, "px-3 lg:h-11 lg:px-5")}>
        Remplir la réserve
      </button>
      <button type="button" onClick={() => setOpen("create")} className={cn(BUTTON_YELLOW, TALL, "max-lg:order-first px-3 lg:h-[42px] lg:px-5")}>
        Nouveau robot
      </button>
      {open === "create" && <BotWindow games={games} onClose={close} />}
      {open === "fill" && <FillWindow games={games} onClose={close} />}
    </div>
  );
}

function GameField({ games, value, onChange }: { games: string[]; value: string; onChange: (value: string) => void }) {
  return (
    <div>
      <label htmlFor="bot-game" className={LABEL}>
        Jeu
      </label>
      <div className="relative mt-2">
        <select
          id="bot-game"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className={cn(FIELD, "h-12 cursor-pointer appearance-none pr-9")}
        >
          {games.map((game) => (
            <option key={game} value={game}>
              {gameLabel(game)}
            </option>
          ))}
        </select>
        <AdminIcon name="open" className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-[#6b6380]" />
      </div>
    </div>
  );
}

function TextField({
  id,
  label,
  value,
  onChange,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div>
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      <input
        id={id}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        autoComplete="off"
        className={cn(FIELD, "mt-2 h-12")}
      />
    </div>
  );
}

/** A new robot, or the settings of one. */
function BotWindow({ bot, games, onClose }: { bot?: AdminBotListRow; games: string[]; onClose: () => void }) {
  const [mode, setMode] = useState<BotMode>("pool");
  const [gameId, setGameId] = useState(games[0] ?? "");
  const [difficulty, setDifficulty] = useState<BotDifficulty>(bot?.difficulty ?? "normal");
  const [aggression, setAggression] = useState(knob(bot?.config?.aggression));
  const [caution, setCaution] = useState(knob(bot?.config?.caution));
  const [label, setLabel] = useState(bot?.label ?? "");
  const [displayName, setDisplayName] = useState("");
  const [gamerTag, setGamerTag] = useState("");
  const [enabled, setEnabled] = useState(bot?.status !== "disabled");
  const [account, setAccount] = useState<AttachableAccountRow | null>(null);
  const [more, setMore] = useState(false);
  const { pending, error, run } = useAdminAction({ inWindow: true });

  const attached = mode === "attached";
  const settings = {
    difficulty,
    label: label.trim() || null,
    config: { aggression: Number(aggression), caution: Number(caution) },
  };
  const optional = cn("grid gap-4 md:grid-cols-2", !more && "max-md:hidden");

  return (
    <Modal wide title={bot ? `Régler ${nameOf(bot)}` : "Nouveau robot"} subtitle={bot && gameLabel(bot.gameId)} onClose={onClose}>
      <form
        className="mt-4 grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void run(
            () =>
              bot
                ? updateBotAction({ botId: bot.id, enabled, ...settings })
                : createBotAction({
                    gameId,
                    mode,
                    ...settings,
                    displayName: attached ? undefined : displayName.trim() || undefined,
                    gamerTag: attached ? undefined : gamerTag.trim() || undefined,
                    targetUserId: attached ? account?.id : undefined,
                  }),
            onClose,
          );
        }}
      >
        {!bot && (
          <>
            <Choices
              label="À quoi il sert"
              value={mode}
              onChange={setMode}
              options={[
                { value: "pool", label: <><span className="md:hidden">Réserve</span><span className="max-md:hidden">En réserve pour les tables</span></> },
                { value: "attached", label: <><span className="md:hidden">Remplace un joueur</span><span className="max-md:hidden">Joue pour un compte</span></> },
              ]}
            />
            {attached && <AccountPicker account={account} onChange={setAccount} />}
            <div className={cn("grid gap-4", !attached && "md:grid-cols-2")}>
              <GameField games={games} value={gameId} onChange={setGameId} />
              {!attached && (
                <div className={cn(!more && "max-md:hidden")}>
                  <TextField id="bot-name" label="Nom affiché, au choix" value={displayName} onChange={setDisplayName} placeholder="Créé tout seul si vide" />
                </div>
              )}
            </div>
          </>
        )}
        <Choices label="Niveau" value={difficulty} onChange={setDifficulty} options={LEVELS} />
        <div className="grid gap-4 md:grid-cols-2">
          <Choices label="Audace" value={aggression} onChange={setAggression} options={KNOBS} />
          <Choices label="Prudence" value={caution} onChange={setCaution} options={KNOBS} />
        </div>
        {!more && (
          <button
            type="button"
            onClick={() => setMore(true)}
            className={cn(LINK, "flex min-h-11 cursor-pointer items-center justify-between text-left text-[15px] md:hidden")}
          >
            {bot || attached ? "Note pour toi, au choix" : "Nom, pseudo et note, au choix"}
            <AdminIcon name="open" />
          </button>
        )}
        <div className={optional}>
          {!bot && !attached && (
            <TextField id="bot-tag" label="Pseudo, au choix" value={gamerTag} onChange={setGamerTag} placeholder="Créé tout seul si vide" />
          )}
          <div className={cn((bot || attached) && "md:col-span-2")}>
            <TextField id="bot-label" label="Note pour toi, au choix" value={label} onChange={setLabel} placeholder="Robot du soir" />
          </div>
        </div>
        {bot && (
          <div className="flex items-center justify-between gap-4 rounded-xl bg-[#f1edfb] px-4 py-3">
            <label htmlFor="bot-enabled" className="min-w-0 flex-1 cursor-pointer text-[15.5px] font-bold">
              Actif
              <span className={cn(HINT, "block font-medium")}>Éteint, il n’entre plus dans aucune partie.</span>
            </label>
            <Switch id="bot-enabled" checked={enabled} onCheckedChange={setEnabled} />
          </div>
        )}
        <div className="-mt-3">
          <ModalActions onClose={onClose} pending={pending} error={error} disabled={!bot && attached && !account}>
            {bot ? "Enregistrer" : "Créer le robot"}
          </ModalActions>
        </div>
      </form>
    </Modal>
  );
}

function FillWindow({ games, onClose }: { games: string[]; onClose: () => void }) {
  const [gameId, setGameId] = useState(games[0] ?? "");
  const [text, setText] = useState("5");
  const { pending, error, run } = useAdminAction({ inWindow: true });
  const amount = parseInteger(text);
  const valid = amount >= 1 && amount <= 32;

  return (
    <Modal title="Remplir la réserve" subtitle="Crée plusieurs robots d’un coup, prêts pour les tables." onClose={onClose}>
      <form
        className="mt-5"
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => provisionBotsAction({ gameId, count: amount }), onClose);
        }}
      >
        <div className="grid gap-4">
          <GameField games={games} value={gameId} onChange={setGameId} />
          <div>
            <label htmlFor="bot-count" className={LABEL}>
              Combien ?
            </label>
            <input
              id="bot-count"
              inputMode="numeric"
              autoComplete="off"
              value={text}
              onChange={(event) => setText(event.target.value)}
              aria-invalid={!valid}
              aria-describedby="bot-count-hint"
              className={cn(FIELD, "mt-2 h-12")}
            />
            <p id="bot-count-hint" className={cn(HINT, "mt-1.5", !valid && "font-semibold text-[#a92318]")}>
              Entre 1 et 32.
            </p>
          </div>
        </div>
        <ModalActions onClose={onClose} pending={pending} error={error} disabled={!valid}>
          {valid ? `Créer ${count(amount)} robot${amount > 1 ? "s" : ""}` : "Créer"}
        </ModalActions>
      </form>
    </Modal>
  );
}

function BindWindow({ bot, onClose }: { bot: AdminBotListRow; onClose: () => void }) {
  const [account, setAccount] = useState<AttachableAccountRow | null>(null);
  const { pending, error, run } = useAdminAction({ inWindow: true });
  return (
    <Modal
      title="Jouer pour un compte"
      subtitle={`Le robot jouera à la place de ce compte. Le compte ${nameOf(bot)} ne change pas.`}
      onClose={onClose}
    >
      <form
        className="mt-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (account) void run(() => bindBotAction({ botId: bot.id, targetUserId: account.id }), onClose);
        }}
      >
        <AccountPicker account={account} onChange={setAccount} />
        <ModalActions onClose={onClose} pending={pending} error={error} disabled={!account}>
          Confirmer
        </ModalActions>
      </form>
    </Modal>
  );
}

const accountName = (account: AttachableAccountRow) => account.gamerTag ?? account.name ?? "Sans nom";

/** Finds one account, from two letters. */
function AccountPicker({
  account,
  onChange,
}: {
  account: AttachableAccountRow | null;
  onChange: (account: AttachableAccountRow | null) => void;
}) {
  const [text, setText] = useState("");
  const [found, setFound] = useState<{ query: string; rows: AttachableAccountRow[] } | null>(null);
  const query = text.trim();

  useEffect(() => {
    if (query.length < 2) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const rows = await searchAccountsAction(query).catch(() => []);
      if (!cancelled) setFound({ query, rows });
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const line = (one: AttachableAccountRow) => (
    <Who robot={one.isBot} name={accountName(one)}>
      {one.isBot ? "Robot" : one.email}
    </Who>
  );

  if (account) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl bg-[#f1edfb] px-3.5 py-2.5">
        {line(account)}
        <button type="button" onClick={() => onChange(null)} className={cn(BUTTON_MAUVE, SMALL)}>
          Changer
        </button>
      </div>
    );
  }
  return (
    <div>
      <label htmlFor="bot-account" className={LABEL}>
        Quel compte ?
      </label>
      <input
        id="bot-account"
        autoComplete="off"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Pseudo, nom ou adresse mail"
        className={cn(FIELD, "mt-2 h-12")}
      />
      <div aria-live="polite">
        {query.length < 2 ? (
          <p className={cn(HINT, "mt-1.5")}>Écris au moins deux lettres.</p>
        ) : found?.query !== query ? (
          <p className={cn(HINT, "mt-1.5")}>On cherche…</p>
        ) : found.rows.length === 0 ? (
          <p className={cn(HINT, "mt-1.5")}>Aucun compte libre ne porte ce nom.</p>
        ) : (
          <ul className={cn(BLOCK, LINES, "mt-2 max-h-52 overflow-y-auto px-2")}>
            {found.rows.map((one) => (
              <li key={one.id}>
                <button
                  type="button"
                  onClick={() => onChange(one)}
                  className={cn("w-full cursor-pointer rounded-lg px-1.5 py-2 hover:bg-[#f1edfb]", FOCUS)}
                >
                  {line(one)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
