"use client";

import { useContext } from "react";
import {
  Eye,
  Headphones,
  HeadphoneOff,
  MessageCircle,
  Mic,
  MicOff,
  TriangleAlert,
  Users,
  Video,
  VideoOff,
} from "lucide-react";

import {
  ActionButton,
  FoldedBar,
  PanelButton,
  type FrameAction,
} from "@/components/game-frame/game-frame";
import type { Talk } from "@/lib/realtime/talk";
import type { RoomVoiceController } from "@/lib/realtime/use-livekit-voice";

const MIC_PROBLEMS: Partial<Record<RoomVoiceController["status"], string>> = {
  denied:
    "Ton micro est bloqué. Touche le micro pour réessayer, ou autorise le site dans les réglages du navigateur.",
  unavailable: "Aucun micro trouvé sur cet appareil.",
  error: "Le micro n’a pas démarré. Réessaie ou recharge la page.",
};

/** What a button of the folded menu does, then the menu goes away. */
const shut = (act?: () => void) => () => {
  document.querySelector<HTMLElement>(":popover-open")?.hidePopover();
  act?.();
};

/** The bottom bar of an online table: micro, camera, sound, players, chat. */
export function CallBar({
  voice,
  off,
  spectators,
  playersOpen,
  onTogglePlayers,
  chatOpen,
  onToggleChat,
  unread,
}: {
  /** Closed at this table: those buttons are not there. */
  off: readonly Talk[];
  voice: RoomVoiceController;
  spectators: number;
  playersOpen: boolean;
  onTogglePlayers: () => void;
  chatOpen: boolean;
  onToggleChat: () => void;
  unread: number;
}) {
  const folded = useContext(FoldedBar);
  const { status, canSpeak, muted, adminMuted, incomingMuted } = voice;
  const engaged = status !== "off";
  const talk = !off.includes("voice");
  const video = !off.includes("video");
  const micLive = engaged && canSpeak && !muted && !adminMuted;
  /** A refused micro must be seen, or the button looks dead. */
  const problem =
    talk && engaged && canSpeak && voice.error
      ? (MIC_PROBLEMS[status] ??
        "Le navigateur n’a pas répondu pour le micro. Touche le micro pour réessayer.")
      : null;

  const actions: (FrameAction | false)[] = [
    // Off, the first button starts the whole voice connection. Then a
    // spectator only listens: the headphones are enough.
    !engaged && talk && {
      label: canSpeak ? "Activer le micro" : "Écouter les autres",
      icon: canSpeak ? MicOff : HeadphoneOff,
      onClick: voice.toggleVoice,
    },
    engaged && talk &&
      canSpeak && {
        label: adminMuted
          ? "Micro coupé par l’hôte"
          : status === "connecting"
            ? "Le micro arrive…"
            : micLive
              ? "Couper mon micro"
              : "Activer mon micro",
        icon: micLive ? Mic : MicOff,
        pressed: micLive,
        alert: adminMuted,
        onClick: voice.toggleMic,
      },
    problem !== null && {
      label: "Problème de micro",
      icon: TriangleAlert,
      alert: true,
      panel: <p>{problem}</p>,
    },
    engaged && video &&
      canSpeak && {
        label: voice.cameraOn ? "Couper ma caméra" : "Activer ma caméra",
        icon: voice.cameraOn ? Video : VideoOff,
        pressed: voice.cameraOn,
        onClick: voice.toggleCamera,
      },
    engaged && talk && {
      label: incomingMuted ? "Écouter les autres" : "Ne plus écouter les autres",
      icon: incomingMuted ? HeadphoneOff : Headphones,
      pressed: !incomingMuted,
      onClick: voice.toggleIncoming,
    },
    {
      label: "Joueurs",
      icon: Users,
      pressed: playersOpen,
      onClick: onTogglePlayers,
    },
    !off.includes("chat") && {
      label: unread > 0 ? `Chat, ${unread} non lus` : "Chat",
      icon: MessageCircle,
      pressed: chatOpen,
      badge: unread > 0 ? (unread > 9 ? "9+" : unread) : undefined,
      onClick: onToggleChat,
    },
  ];

  const shown = actions.filter((action) => action !== false);
  // The first one starts or cuts the voice; without voice here, there is none.
  const first = folded && talk ? shown.slice(0, 1) : [];
  const rest = shown.slice(first.length);
  const watching = spectators > 1 ? `${spectators} personnes regardent` : "1 personne regarde";

  if (folded) {
    return (
      <div role="group" aria-label="Micro et chat" className="contents">
        {first.map((action) => (
          <ActionButton key="voice" action={action} />
        ))}
        <ActionButton
          key="menu"
          action={{
            label: unread > 0 ? `Chat et joueurs, ${unread} non lus` : "Chat et joueurs",
            icon: MessageCircle,
            alert: problem !== null,
            badge: problem !== null ? "!" : unread > 0 ? (unread > 9 ? "9+" : unread) : undefined,
            panel: (
              <div className="grid gap-2">
                {problem && <p>{problem}</p>}
                {rest.toReversed().map((action) =>
                  action.panel ? null : (
                    <PanelButton key={action.label} wide pressed={action.pressed} onClick={shut(action.onClick)}>
                      {action.label}
                    </PanelButton>
                  ),
                )}
                {spectators > 0 && <p className="text-center text-sm font-semibold">{watching}</p>}
              </div>
            ),
          }}
        />
        <p role="alert" className="sr-only">
          {problem}
        </p>
      </div>
    );
  }

  return (
    <div
      role="group"
      aria-label="Micro et chat"
      className="pointer-events-auto flex items-center gap-1.5"
    >
      {actions.map(
        (action, slot) =>
          // The slot is the key: the label follows the state of the button.
          action && <ActionButton key={slot} action={action} above />,
      )}
      {spectators > 0 && (
        <p className="flex h-9 items-center gap-1.5 rounded-xl bg-[#14102b]/85 px-2.5 font-bold md:h-11">
          <Eye aria-hidden strokeWidth={2.4} className="size-5" />
          {spectators}
          <span className="sr-only">
            {spectators > 1 ? "personnes regardent" : "personne regarde"}
          </span>
        </p>
      )}
      <p role="alert" className="sr-only">
        {problem}
      </p>
    </div>
  );
}
