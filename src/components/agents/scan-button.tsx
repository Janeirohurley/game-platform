"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ScanLine } from "lucide-react";

import { CardButton, FrameCard } from "@/components/game-frame/frame-card";
import { readScan, type Scanned } from "@/lib/agents/scan";
import { cn } from "cn";
import { MAUVE, Problem } from "./agent-shared";

const PHONE = "Ouvre l’appareil photo de ton téléphone et vise le QR code : il ouvre la bonne page.";

function Scanner<Kind extends Scanned["kind"]>({ kinds, onRead, onClose }: { kinds: readonly Kind[]; onRead: (read: Extract<Scanned, { kind: Kind }>) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [stopped, setStopped] = useState(false);
  const latest = useRef({ kinds, onRead });
  useEffect(() => {
    latest.current = { kinds, onRead };
  });

  useEffect(() => {
    let open = true;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const stop = (message: string) => {
      setProblem(message);
      setStopped(true);
    };

    async function start() {
      // The reader is only fetched by those who scan.
      const reader = await import("qr/decode.js").catch(() => null);
      if (!open) return;
      // The browser hides the camera from an address without https.
      if (!reader || !navigator.mediaDevices) return stop(`Le scanner ne marche pas ici. ${PHONE}`);
      try {
        const camera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (!open) return camera.getTracks().forEach((track) => track.stop());
        stream = camera;
        video.current!.srcObject = camera;
        await video.current!.play();
      } catch {
        if (open) stop(`La caméra est fermée. Autorise-la dans ton navigateur, puis réessaie. Ou bien : ${PHONE}`);
        return;
      }
      const detector = new reader.BarcodeDetector({ formats: ["qr_code"] });
      const look = async () => {
        const [found] = await detector.detect(video.current!).catch(() => []);
        if (!open) return;
        if (found) {
          const read = readScan(found.rawValue);
          if (read && latest.current.kinds.some((kind) => kind === read.kind)) return latest.current.onRead(read as Extract<Scanned, { kind: Kind }>);
          setProblem(read ? "Ce QR code n’est pas pour toi." : "Ce n’est pas un QR code de Game Arena.");
        }
        timer = setTimeout(look, 250);
      };
      void look();
    }
    void start();

    return () => {
      open = false;
      clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  return (
    <FrameCard title="Scanner" onClose={onClose} actions={<CardButton onClick={onClose}>Fermer</CardButton>}>
      {!stopped && (
        <>
          <p>Vise le QR code de l’autre téléphone.</p>
          <video ref={video} muted playsInline aria-label="Image de ta caméra" className="mt-3 aspect-square w-full rounded-[18px] bg-[#14102b] object-cover" />
        </>
      )}
      <Problem>{problem}</Problem>
    </FrameCard>
  );
}

export function ScanButton<Kind extends Scanned["kind"]>({ label, kinds, onRead, className }: { label: string; kinds: readonly Kind[]; onRead: (read: Extract<Scanned, { kind: Kind }>) => void; className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={cn(MAUVE, "flex cursor-pointer items-center justify-center gap-2.5", className)}>
        <ScanLine aria-hidden className="size-6" />
        {label}
      </button>
      {open && (
        <Scanner
          kinds={kinds}
          onClose={() => setOpen(false)}
          onRead={(read) => {
            setOpen(false);
            onRead(read);
          }}
        />
      )}
    </>
  );
}

const OF_A_PLAYER = ["deposit", "ticket"] as const;

/** For an agent: the deposit or the withdrawal a player shows. */
export function AgentScan({ onPlayer, className }: { onPlayer?: (name: string) => void; className?: string }) {
  const router = useRouter();
  return (
    <ScanButton
      label="Scanner le QR code du joueur"
      kinds={OF_A_PLAYER}
      className={className}
      onRead={(read) => {
        if (read.kind === "ticket") router.push(`/agent/retrait/${read.id}`);
        else if (onPlayer) onPlayer(read.player);
        else router.push(`/agent/depot?joueur=${encodeURIComponent(read.player)}`);
      }}
    />
  );
}
