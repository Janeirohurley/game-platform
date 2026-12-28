"use client";

import type { ReactNode } from "react";

import { useFreeArea } from "@/components/game-frame/free-area";

/** Dimensions de conception de la console (cf. `tetris-console.module.css`). */
const DESIGN_WIDTH = 640;
const DESIGN_HEIGHT = 960;

/** Met la console à l'échelle de la zone que le cadre du jeu laisse libre. */
export function ConsoleFit({ children }: { children: ReactNode }) {
  const area = useFreeArea();
  if (!area) return null;

  const scale = Math.min(
    1,
    area.width / DESIGN_WIDTH,
    area.height / DESIGN_HEIGHT,
  );

  return (
    <div
      className="absolute"
      style={{
        left: area.left + (area.width - DESIGN_WIDTH * scale) / 2,
        top: area.top + (area.height - DESIGN_HEIGHT * scale) / 2,
        transform: `scale(${scale})`,
        transformOrigin: "top left",
      }}
    >
      {children}
    </div>
  );
}
