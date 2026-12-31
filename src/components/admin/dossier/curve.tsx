"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";

import { count } from "@/components/wallet/wallet-shared";
import { formatDate, formatDay, niceStep } from "@/lib/admin/format";
import { cn } from "cn";
import s from "./dossier.module.css";

export interface CurvePoint {
  at: number;
  after: number;
  /** « +200, solde 1 400 » */
  move: string;
  title: string;
  why: string;
}

const LEFT = 46;
const RIGHT = 12;
const TOP = 12;
const BOTTOM = 24;
const COLOR = "#5b3fd0";

/** The balance, one step at each movement. Touched, it says why it moved. */
export function Curve({ rows, open, close, from, to }: { rows: CurvePoint[]; open: number; close: number; from: number; to: number }) {
  const box = useRef<HTMLDivElement>(null);
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 });
  const [index, setIndex] = useState<number | null>(null);
  useEffect(() => {
    const element = box.current;
    if (!element) return;
    const observer = new ResizeObserver(() => setSize({ width: element.clientWidth, height: element.clientHeight }));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const highest = Math.max(1, open, close, ...rows.map(({ after }) => after));
  const step = niceStep(highest);
  const cap = Math.ceil(highest / step) * step;
  const x = (at: number) => LEFT + ((at - from) / (to - from)) * (width - LEFT - RIGHT);
  const y = (value: number) => TOP + (1 - value / cap) * (height - TOP - BOTTOM);
  const line = `M${x(from)} ${y(open)}${rows.map(({ at, after }) => `H${x(at).toFixed(1)}V${y(after).toFixed(1)}`).join("")}H${x(to)}`;
  const ticks = Array.from({ length: Math.round(cap / step) + 1 }, (_, tick) => tick * step);
  const touched = index === null ? undefined : rows[index];
  const above = touched !== undefined && y(touched.after) > 100;

  function touch(event: PointerEvent<HTMLDivElement>) {
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left;
    let best: number | null = null;
    rows.forEach((row, place) => {
      if (best === null || Math.abs(x(row.at) - at) <= Math.abs(x(rows[best].at) - at)) best = place;
    });
    setIndex(best);
  }

  return (
    <div ref={box} className={s.curve} onPointerMove={touch} onPointerDown={touch} onPointerLeave={() => setIndex(null)}>
      {width > 0 && (
        <svg role="img" aria-label={`Solde de ${count(open)} à ${count(close)} points`} className="absolute inset-0">
          {ticks.map((value) => (
            <g key={value}>
              <line x1={LEFT} x2={width - RIGHT} y1={y(value)} y2={y(value)} stroke="#e6e0f2" />
              <text x={LEFT - 8} y={y(value) + 4} textAnchor="end">
                {count(value)}
              </text>
            </g>
          ))}
          {(["start", "middle", "end"] as const).map((anchor, place) => {
            const at = from + ((to - from) * place) / 2;
            return (
              <text key={anchor} x={x(at)} y={height - 4} textAnchor={anchor}>
                {formatDay(new Date(at))}
              </text>
            );
          })}
          <path d={`${line}V${y(0)}H${x(from)}Z`} fill={COLOR} opacity=".1" />
          <path d={line} fill="none" stroke={COLOR} strokeWidth="2" strokeLinejoin="round" />
          <circle r="5" fill={COLOR} stroke="#fff" strokeWidth="2" cx={x(touched?.at ?? to)} cy={y(touched?.after ?? close)} />
        </svg>
      )}
      {touched && (
        <div
          className={cn(s.tip)}
          style={{
            top: y(touched.after) + (above ? -12 : 14),
            left: Math.min(Math.max(x(touched.at), 0), width),
            // Never out of the box: it slides back by the part which would leave it.
            transform: `translate(${(-100 * x(touched.at)) / width}%, ${above ? "-100%" : "0"})`,
          }}
        >
          <b className={s.num}>
            {touched.move}, solde {count(touched.after)}
          </b>
          {touched.title}
          <br />
          {touched.why && (
            <>
              {touched.why}
              <br />
            </>
          )}
          {formatDate(new Date(touched.at))}
        </div>
      )}
    </div>
  );
}
