import { useId, type ReactNode } from "react";

import { cn } from "cn";
import { CARD_TITLE } from "./wallet-shared";
import s from "./closed-shop.module.css";

const STRIPES = Array.from({ length: 8 }, (_, i) => 32 + i * 32);

/** A shop with its shutter down: « closed », understood before reading. */
export function ClosedShop({ title, children }: { title: string; children: ReactNode }) {
  const clip = useId();
  return (
    <div className="mt-4 rounded-[18px] bg-[#f1edfb] px-4 pt-4 pb-5 text-center lg:mt-5 lg:rounded-[22px] lg:pt-6 lg:pb-7">
      <svg viewBox="0 0 320 206" aria-hidden="true" className="mx-auto w-full max-w-[300px] lg:max-w-[340px]">
        <clipPath id={clip}>
          <rect x="52" y="76" width="216" height="112" />
        </clipPath>
        <ellipse cx="160" cy="194" rx="146" ry="10" fill="#14102b" opacity=".16" />
        <rect x="40" y="56" width="240" height="138" rx="10" fill="#432a9c" />
        <rect x="52" y="76" width="216" height="112" fill="#14102b" />
        <g clipPath={`url(#${clip})`}>
          <g className={s.shutter}>
            <rect x="52" y="76" width="216" height="112" fill="#aab3c9" />
            {Array.from({ length: 8 }, (_, i) => (
              <g key={i}>
                <rect x="52" y={76 + i * 14} width="216" height="4" fill="#dfe5f1" />
                <rect x="52" y={87 + i * 14} width="216" height="3" fill="#7e89a6" />
              </g>
            ))}
            <rect x="52" y="178" width="216" height="10" fill="#5d6785" />
          </g>
        </g>
        {STRIPES.map((x, i) => (
          <g key={x}>
            <path d={`M${x} 52h32v16a16 16 0 0 1-32 0z`} fill={i % 2 ? "#fffdf6" : "#e23a2b"} />
            <path d={`M${x} 52h32v6h-32z`} fill="#14102b" opacity=".14" />
            <path d={`M${44 + i * 29} 16h29L${x + 32} 52h-32z`} fill={i % 2 ? "#fffdf6" : "#e23a2b"} />
          </g>
        ))}
        <rect x="40" y="10" width="240" height="9" rx="4.5" fill="#a92318" />
        <g className={s.board}>
          <path d="M112 112l48-20 48 20" fill="none" stroke="#14102b" strokeWidth="4" strokeLinejoin="round" />
          <circle cx="160" cy="92" r="5" fill="#14102b" />
          <rect x="82" y="111" width="156" height="58" rx="13" fill="#7d1a11" />
          <rect x="82" y="107" width="156" height="58" rx="13" fill="#e23a2b" />
          <rect x="88" y="113" width="144" height="46" rx="9" fill="none" stroke="#fff" strokeWidth="2.5" opacity=".75" />
          <g fill="#fff">
            <path d="M106 134v-5a9 9 0 0 1 18 0v5" fill="none" stroke="#fff" strokeWidth="4.5" />
            <rect x="101" y="133" width="28" height="20" rx="5" />
            <circle cx="115" cy="143" r="3.5" fill="#e23a2b" />
          </g>
          <text x="137" y="146" fill="#fff" fontSize="29" className="font-(family-name:--font-lilita)">
            Fermé
          </text>
        </g>
      </svg>
      <p className={cn(CARD_TITLE, "mt-3 text-[22px] lg:text-[26px]")}>{title}</p>
      <p className="mt-1.5 text-[15px] leading-5 text-[#6b6380] lg:text-[17px] lg:leading-6">{children}</p>
    </div>
  );
}
