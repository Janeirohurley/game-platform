"use client";

import { useEffect, useState } from "react";

const STEPS = ["Prêts ?", "3", "2", "1"];

/** Over the whole table until the server starts the match. */
export function Countdown({ seconds }: { seconds: number }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    const id = window.setInterval(
      () => setStep((old) => Math.min(old + 1, STEPS.length - 1)),
      (seconds * 1_000) / STEPS.length,
    );
    return () => window.clearInterval(id);
  }, [seconds]);

  return (
    <div className="absolute inset-0 z-20 grid place-items-center bg-[#14102b]/65">
      <p
        role="status"
        aria-live="assertive"
        className="font-(family-name:--font-lilita) text-[clamp(72px,20vw,180px)] leading-none text-[#ffd54a] [text-shadow:0_6px_0_#14102b]"
      >
        {STEPS[step]}
      </p>
    </div>
  );
}
