"use client";

import type { ReactNode } from "react";

import { Choices } from "@/components/choices";
import { RulesCard } from "@/components/game-frame/wooden-frame";
import { getGameById } from "@/lib/games/registry";

import type { RoundEnd, Rules } from "../engine";
import { rulesList } from "../labels";
import { setSetting, useSettings, type Setting } from "../settings";
import styles from "./ikibuguzo.module.css";

/* « Comment jouer » ---------------------------------------------------------- */

const VIOLET = "#4a30a8";
const RED = "#e23a2b";
const DOTS = [[0, 0], [4, 3], [-4, 3], [-2, -4.5], [3.5, -4], [0, 6.5]];

function Pit({ x, y, count, color = "#5a2d0e" }: { x: number; y: number; count: number; color?: string }) {
  return (
    <>
      <rect x={x} y={y} width="17" height="20" rx="7.5" fill="#8a4f1e" stroke={color} strokeWidth="2" />
      {DOTS.slice(0, count).map(([dx, dy]) => (
        <circle key={`${dx}${dy}`} cx={x + 8.5 + dx} cy={y + 10 + dy} r="2.6" fill="#fbeed3" />
      ))}
    </>
  );
}

const Arrow = ({ d }: { d: string }) => (
  <path d={d} fill="none" stroke={VIOLET} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
);

/** Rows of pits: `[y, counts, colours]`. */
function Drawing({
  rows,
  arrow,
  children,
}: {
  rows?: [number, number[], (string | undefined)[]?][];
  arrow?: string;
  children?: ReactNode;
}) {
  return (
    <svg viewBox="0 0 76 50" aria-hidden className={styles.dessin}>
      <rect width="76" height="50" rx="10" fill="#e8b064" />
      {rows?.map(([y, counts, colors]) =>
        counts.map((count, index) => (
          <Pit key={`${y}-${index}`} x={6 + index * 23} y={y} count={count} color={colors?.[index]} />
        )),
      )}
      {arrow && <Arrow d={arrow} />}
      {children}
    </svg>
  );
}

/** The sentences follow the rules of the table. */
function howTo(rules: Rules) {
  const list = [
    {
      image: <Drawing rows={[[3, [0, 0, 0]], [27, [3, 5, 2]]]} />,
      title: "Le but",
      text: "Prends tous les cailloux de l’autre. Celui qui ne peut plus jouer perd la manche.",
    },
    rules.prep === "libre"
      ? {
          image: <Drawing rows={[[15, [0, 6, 1]]]} arrow="M14 11C18 3 30 3 35 10M35 10L30 9M35 10L36 5" />,
          title: "Prépare",
          text: `Range tes 32 cailloux comme tu veux, en ${rules.temps} secondes. L’autre ne voit rien.`,
        }
      : {
          image: <Drawing rows={[[3, [4, 4, 4]], [27, [0, 0, 0]]]} />,
          title: "Le départ",
          text: "4 cailloux dans chaque trou de devant.",
        },
    {
      image: (
        <Drawing
          rows={[[24, [0, 1, 1], [VIOLET]]]}
          arrow="M14 20C18 10 32 10 37 19M37 20C41 10 55 10 60 19M60 19L55 17M60 19L62 14"
        />
      ),
      title: "Sème",
      text: `Prends tout un trou, et pose un caillou dans chaque trou suivant.${
        rules.seul === "joue" ? " Un caillou seul va dans le trou d’après." : ""
      }`,
    },
    {
      image: (
        <Drawing
          rows={[[24, [1, 4, 1], [undefined, VIOLET]]]}
          arrow="M37 20C41 9 55 9 60 19M60 19L55 17M60 19L62 14"
        />
      ),
      title: "Relais",
      text: "Le dernier caillou tombe dans un trou plein ? Reprends tout et continue. Dans un trou vide, ton tour finit.",
    },
    {
      image: (
        <Drawing
          rows={[[3, [1, 4, 0], [undefined, RED]], [27, [1, 2, 1], [undefined, VIOLET]]]}
          arrow="M22 34C16 28 18 18 25 14M25 14L19 14M25 14L24 20"
        />
      ),
      title: "Prends",
      text:
        rules.prise === "un"
          ? "S’il tombe dans un trou plein de ta rangée de devant, prends les deux trous d’en face. Un seul plein suffit."
          : "S’il tombe dans un trou plein de ta rangée de devant, et que les deux trous d’en face sont pleins, prends-les.",
    },
  ];
  if (rules.seul === "non") {
    list.push({
      image: <Drawing rows={[[15, [3, 1, 2], [undefined, RED]]]} />,
      title: "Un caillou seul",
      text: "Il ne se joue pas.",
    });
  }
  if (rules.manches > 1) {
    list.push({
      image: (
        <Drawing>
          <text x="38" y="35" textAnchor="middle" fontSize="28" fill={VIOLET} className="font-(family-name:--font-lilita)">
            1–1
          </text>
        </Drawing>
      ),
      title: "Deux manches",
      text: "Chacun commence une fois. À 1 partout, la manche gagnée en moins de tours l’emporte.",
    });
  }
  return list;
}

export const HowToPlay = ({ rules, onClose }: { rules: Rules; onClose: () => void }) => (
  <RulesCard title="Comment jouer" rules={howTo(rules)} className={styles.longue} onClose={onClose} />
);

/* The settings of this device --------------------------------------------------- */

function Switch({
  setting,
  label,
}: {
  setting: Setting;
  label: string;
}) {
  const on = useSettings()[setting];
  return (
    <Choices
      label={label}
      values={[
        { value: "oui", label: "Montrer" },
        { value: "non", label: "Cacher" },
      ]}
      value={on ? "oui" : "non"}
      onChange={(value) => setSetting(setting, value === "oui")}
    />
  );
}

export const DeviceSettings = ({ paid = false }: { paid?: boolean }) => (
  <div className={styles.reglages}>
    <Switch setting="numbers" label="Le nombre de cailloux" />
    {paid ? (
      <p>Pour des points, l’écran ne montre pas où tombe le dernier caillou.</p>
    ) : (
      <Switch setting="landing" label="Où tombe le dernier caillou" />
    )}
  </div>
);

/* The rules of the table ---------------------------------------------------------- */

/** As in « Prépare ta partie ». The host changes them until the start. */
export function RulesChoices({
  rules,
  editable,
  onChange,
}: {
  rules: Rules;
  editable: boolean;
  onChange: (settings: Record<string, string | number>) => void;
}) {
  const options = getGameById("ikibuguzo")?.setup?.online ?? [];
  const values: Record<string, string | number> = { ...rules };
  return options.map((option) => (
    <Choices
      key={option.id}
      label={option.label}
      note={option.note}
      values={option.values}
      value={values[option.id]}
      disabled={!editable || (option.id === "temps" && rules.prep !== "libre")}
      onChange={(value) => onChange({ [option.id]: value })}
    />
  ));
}

export function RulesTable({ rules }: { rules: Rules }) {
  return (
    <ul className={styles.accord}>
      {rulesList(rules).map(({ label, value, changed }) => (
        <li key={label} className={changed ? styles.change : undefined}>
          <span>
            {label}
            {changed && <small>Changé</small>}
          </span>
          <b>{value}</b>
        </li>
      ))}
    </ul>
  );
}

/* The ends ------------------------------------------------------------------------- */

export const Knob = () => (
  // eslint-disable-next-line @next/next/no-img-element -- already at its size
  <img src="/ikibuguzo/poignee.webp" alt="" className={styles.poignee} />
);

export function Score({ ends, names }: { ends: readonly RoundEnd[]; names: readonly [string, string] }) {
  const won = (side: number) => ends.filter(({ winner }) => winner === side).length;
  return (
    <div className={styles.score}>
      <small>{names[0]}</small>
      <b>{won(0)}</b>
      <span aria-hidden>–</span>
      <span className="sr-only">à</span>
      <b>{won(1)}</b>
      <small>{names[1]}</small>
    </div>
  );
}

