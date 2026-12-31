"use client";

/** The windows which only show: a movement, a match, two players, the file to take away. */
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import { count, points, signedPoints } from "@/components/wallet/wallet-shared";
import { several, type Cat } from "@/lib/admin/dossier";
import { countMovementsAction, readMovementAction, readRelationAction, readStakeAction } from "@/lib/admin/dossier-actions";
import { formatDate, formatDuration } from "@/lib/admin/format";
import { cn } from "cn";
import { gameLabel, ofName } from "../ui";
import s from "./dossier.module.css";
import { Avatar, Badge, MatchLine, RESULTS } from "./parts";
import { tagsOf } from "./tags";
import { Reading, useDesk, useRead, Window } from "./window-parts";
import { OpenButton } from "./windows-context";

const MEANING: Partial<Record<Cat, string>> = {
  win: "Ce que la cagnotte lui a versé. ",
  stake: "Ce qu’il a payé pour s’asseoir. ",
};

export function MovementWindow({ id }: { id: string }) {
  const { file } = useDesk();
  const found = useRead(() => readMovementAction(file.id, id));
  if (!found) return <Reading value={found} />;
  const { movement, legs } = found;
  const { title, delta, at, why, before, after, cat, money, by, tx, match } = movement;
  return (
    <Window title={`${title}, ${signedPoints(delta)}`} lead={`${formatDate(at)}.${why ? ` ${why.replace(/\.$/, "")}.` : ""}`}>
      <div className={cn(s.sum, "grid-cols-2!")}>
        <div>
          <span>Solde avant</span>
          <b className={s.num}>{count(before)}</b>
        </div>
        <div>
          <span>Solde après</span>
          <b className={s.num}>{count(after)}</b>
        </div>
      </div>
      <p className={s.lab}>Le chemin des points</p>
      <ul className={s.legs}>
        {legs.map(({ name, amount }, index) => (
          <li key={index}>
            {name}
            <b className={cn(s.num, amount > 0 && s.plus)}>{signedPoints(amount)}</b>
          </li>
        ))}
        <li className={s.b}>
          Total<b className={s.num}>{signedPoints(legs.reduce((sum, { amount }) => sum + amount, 0))}</b>
        </li>
      </ul>
      {money && (
        <div className={cn(s.tell, s.g)}>
          <p>
            {delta > 0 === (cat === "sale") ? "Argent reçu" : "Argent donné"}
            <b className={s.num}>{money}</b>
          </p>
        </div>
      )}
      <p className={s.hint}>
        {MEANING[cat]}Écrit par {by ?? "le site, tout seul"}. Référence {tx.slice(0, 8)}. Une écriture ne s’efface jamais : une erreur se
        corrige par une autre.
      </p>
      {match && (
        <OpenButton name="match" arg={match.id} className={cn(s.btn, s.y, "mt-3.5 w-full")}>
          Voir la partie n° {count(match.number)}
        </OpenButton>
      )}
    </Window>
  );
}

export function MatchWindow({ id }: { id: string }) {
  const { file } = useDesk();
  const match = useRead(() => readStakeAction(id));
  if (!match) return <Reading value={match} />;
  const { seats, seconds, status } = match;
  const when = match.over ? (seconds > 0 ? `, ${formatDuration(seconds)}` : "") : status === "open" ? ", pas commencée" : ", en cours";
  return (
    <Window title={`Partie n° ${count(match.number)}, ${gameLabel(match.gameId)}`} lead={`${formatDate(match.at)}${when}. Entrée de ${points(match.entry)}.`}>
      <ul className={s.rows}>
        {seats.map(({ userId, name, image, gone, outcome, entry, got }) => (
          <li key={userId} className={s.row}>
            <Avatar image={image} gone={gone} />
            <span className={s.m}>
              <b>{name}</b>
              <span>{RESULTS[outcome][1]}</span>
            </span>
            <span className={cn(s.e, s.w)}>
              <span>payé {count(entry)}</span>
              <b className={cn(s.num, got > entry && s.plus)}>reçu {count(got)}</b>
            </span>
          </li>
        ))}
      </ul>
      <ul className={s.legs}>
        {(
          [
            ["Cagnotte", match.pot],
            [match.winnerUserId ? "Versé aux joueurs" : "Rendu aux joueurs", match.given],
            ["Part du site", match.site],
            ["Reste dans la cagnotte", match.left],
          ] as const
        ).map(([label, value], index) => (
          <li key={label} className={index === 3 ? s.b : undefined}>
            {label}
            <b className={s.num}>{count(value)}</b>
          </li>
        ))}
      </ul>
      {seats
        .filter(({ userId }) => userId !== file.id)
        .map(({ userId, name }) => (
          <OpenFile key={userId} id={userId} name={name} className="mt-2.5" />
        ))}
    </Window>
  );
}

function OpenFile({ id, name, className }: { id: string; name: string; className: string }) {
  return (
    <Link href={`/admin/comptes/${id}`} className={cn(s.btn, "w-full", className)}>
      Ouvrir le dossier {ofName(name)}
    </Link>
  );
}

export function RelationWindow({ id }: { id: string }) {
  const { file } = useDesk();
  const found = useRead(() => readRelationAction(file.id, id));
  if (!found) return <Reading value={found} />;
  const { row, matches } = found;
  const total = row.matches.length;
  const tags = tagsOf(row);
  return (
    <Window
      wide
      title={`${file.name} et ${row.name}`}
      lead={
        total
          ? `${several(total, "partie")} payante${total > 1 ? "s" : ""}. Bilan pour ${file.name} : ${signedPoints(row.net)}.`
          : "Aucune partie payante ensemble."
      }
    >
      {tags.length > 0 && (
        <p className={cn(s.pills, "mt-2.5")}>
          {tags.map((tag) => (
            <Badge key={tag} tone="mauve">
              {tag}
            </Badge>
          ))}
        </p>
      )}
      <div className={s.rows}>
        {matches.map((match) => (
          <MatchLine key={match.key} match={match} />
        ))}
      </div>
      <OpenFile id={row.userId} name={row.name} className="mt-3.5" />
    </Window>
  );
}

export function ExportWindow() {
  const { file, close, tell } = useDesk();
  const search = useSearchParams();
  const filters = Object.fromEntries(["per", "du", "au", "type", "q"].map((name) => [name, search.get(name) ?? ""]));
  const total = useRead(() => countMovementsAction(file.id, filters));
  if (total === null || total === undefined) return <Reading value={total} />;
  return (
    <Window title="Exporter ses mouvements" lead={`${several(total, "mouvement")}, avec les dates et le type choisis dans « Points ».`}>
      <p className={s.hint}>Le fichier s’ouvre dans ton tableur.</p>
      <div className={s.foot}>
        <button type="button" className={s.btn} onClick={close}>
          Annuler
        </button>
        <a
          href={`${file.path}/export?${new URLSearchParams(filters)}`}
          download
          className={cn(s.btn, s.y)}
          onClick={() => {
            tell("Le tableau se télécharge.");
            // After the browser followed the link.
            setTimeout(close);
          }}
        >
          Télécharger le tableau
        </a>
      </div>
    </Window>
  );
}
