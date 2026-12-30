"use client";

import { useEffect, useRef, useState } from "react";

import { useFreeArea } from "@/components/game-frame/free-area";

import type { ChessView } from "./chess-match";
import { ChessBoard } from "./components/chess-board";
import type { ChessScene } from "./three/chess-scene";
import { useChessEffects } from "./use-chess-effects";

interface StageProps {
  view: ChessView;
  /** Nobody here plays: the board is only looked at. */
  watching: boolean;
  onTouch: (square: string) => void;
}

/** The match, seen from above or on the 3D table. */
export function ChessStage({
  in3D,
  onFail,
  ...props
}: StageProps & { in3D: boolean; onFail: () => void }) {
  return in3D ? <Table3D {...props} onFail={onFail} /> : <ChessBoard {...props} />;
}

/** `three` and its 20 MB are asked only here, once this view is shown. */
function Table3D({
  view,
  onTouch,
  onFail,
}: StageProps & { onFail: () => void }) {
  const container = useRef<HTMLDivElement>(null);
  const scene = useRef<ChessScene | null>(null);
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const area = useFreeArea();

  const latest = useRef({ view, area, onTouch, onFail });
  useEffect(() => {
    latest.current = { view, area, onTouch, onFail };
  });

  useEffect(() => {
    let left = false;
    let created: ChessScene | null = null;

    const fail = (error: unknown) => {
      if (left) return;
      console.warn("[chess] 3D unavailable", error);
      latest.current.onFail();
    };
    import("./three/chess-scene")
      .then(({ ChessScene }) => {
        if (left || !container.current) return;
        created = new ChessScene(container.current, {
          onProgress: setProgress,
          onReady: () => setReady(true),
          onSquare: (square) => latest.current.onTouch(square),
          onError: fail,
        });
        scene.current = created;
        if (latest.current.area) created.setFreeArea(latest.current.area);
        created.show(latest.current.view);
        return created.mount();
      })
      .catch(fail);

    return () => {
      left = true;
      created?.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => scene.current?.show(view), [view]);
  useChessEffects(view, {
    place: (square) => scene.current?.spotOf(square) ?? null,
    // The pieces of the scene have their own gestures.
    image: () => null,
    board: () => null,
  });
  useEffect(() => {
    if (area) scene.current?.setFreeArea(area);
  }, [area]);

  return (
    <>
      <div ref={container} className="absolute inset-0 bg-[#07101f]" />

      {!ready && (
        <div
          role="status"
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-[#1f1250] px-8 text-center"
        >
          <p className="font-(family-name:--font-lilita) text-2xl">
            L’échiquier arrive…
          </p>
          <div className="h-3 w-full max-w-xs overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-[#ffd54a] transition-[width] duration-300"
              style={{ width: `${Math.round(progress * 100)}%` }}
            />
          </div>
        </div>
      )}
    </>
  );
}
