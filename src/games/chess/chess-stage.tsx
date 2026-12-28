"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

import {
  CardButton,
  FrameCard,
} from "@/components/game-frame/frame-card";
import { useFreeArea } from "@/components/game-frame/free-area";

import { ChessScene } from "./three/chess-scene";
import type { ChessSceneOptions } from "./types";

type Listeners = Pick<
  ChessSceneOptions,
  "onReady" | "onSnapshot" | "onPromotion" | "onMoveIntent"
>;

/**
 * The 3D board on the whole window, local or online: creates the scene once,
 * shows its loading, and tells it where the frame leaves room.
 */
export function ChessStage({
  sceneRef,
  onCreate,
  ...listeners
}: Listeners & {
  sceneRef: RefObject<ChessScene | null>;
  /** Before loading: the scene keeps what is asked until it is ready. */
  onCreate?: (scene: ChessScene) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const area = useFreeArea();

  const latest = useRef({ ...listeners, onCreate });
  useEffect(() => {
    latest.current = { ...listeners, onCreate };
  });

  useEffect(() => {
    if (!container.current) return;

    const scene = new ChessScene(container.current, {
      onProgress: setProgress,
      onReady: () => {
        setReady(true);
        latest.current.onReady?.();
      },
      onSnapshot: (value) => latest.current.onSnapshot?.(value),
      onPromotion: (from, to) => latest.current.onPromotion?.(from, to),
      onMoveIntent: (move) => latest.current.onMoveIntent?.(move),
      onError: (message) => {
        setError(message);
        console.warn("[chess]", message);
      },
      onContextRestored: () => setError(null),
    });
    sceneRef.current = scene;
    latest.current.onCreate?.(scene);
    void scene.mount();

    return () => {
      scene.dispose();
      if (sceneRef.current === scene) sceneRef.current = null;
    };
  }, [sceneRef]);

  useEffect(() => {
    if (area) sceneRef.current?.setFreeArea(area);
  }, [area, sceneRef]);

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

      {error && (
        <FrameCard
          title="Un souci avec l’échiquier"
          onClose={() => setError(null)}
          actions={
            <>
              <CardButton main onClick={() => window.location.reload()}>
                Recharger la page
              </CardButton>
              <CardButton onClick={() => setError(null)}>Continuer</CardButton>
            </>
          }
        >
          {error}
        </FrameCard>
      )}
    </>
  );
}
