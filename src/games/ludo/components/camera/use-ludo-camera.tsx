"use client";

import { useState, type ReactNode } from "react";

import { PanelButton } from "@/components/game-frame/game-frame";

import { CameraRig, type CameraViewName } from "./camera-rig";

const VIEWS: { view: CameraViewName; label: string }[] = [
  { view: "overview", label: "Générale" },
  { view: "top", label: "Dessus" },
  { view: "front", label: "Face" },
  { view: "left", label: "Gauche" },
  { view: "right", label: "Droite" },
];

/** The camera of the board: `rig` goes in the canvas, `panel` in the menu. */
export function useLudoCamera({ pan }: { pan: boolean }): {
  rig: ReactNode;
  panel: ReactNode;
  toggleRotation: () => void;
} {
  const [view, setView] = useState<CameraViewName | "free">("overview");
  const [rotating, setRotating] = useState(false);
  const [locked, setLocked] = useState(false);

  return {
    toggleRotation: () => setRotating((on) => !on),
    rig: (
      <CameraRig
        view={view}
        autoRotate={rotating && !locked}
        locked={locked}
        pan={pan}
        onUserMove={() => setView("free")}
      />
    ),
    panel: (
      <div className="grid grid-cols-2 gap-2">
        {VIEWS.map((choice) => (
          <PanelButton
            key={choice.view}
            pressed={view === choice.view}
            onClick={() => setView(choice.view)}
          >
            {choice.label}
          </PanelButton>
        ))}
        <PanelButton
          onClick={() => {
            setRotating(false);
            setLocked(false);
            setView("overview");
          }}
        >
          Recentrer
        </PanelButton>
        <PanelButton
          wide
          pressed={rotating}
          onClick={() => setRotating((on) => !on)}
        >
          Tourner toute seule
        </PanelButton>
        <PanelButton
          wide
          pressed={locked}
          onClick={() => setLocked((on) => !on)}
        >
          Bloquer la caméra
        </PanelButton>
      </div>
    ),
  };
}
