import { ARCADE_FONTS } from "@/components/arcade-fonts";
import { cn } from "cn";

/** Full screen, in the colours of the frame that comes next. */
export function GameLoading({ text }: { text?: string }) {
  return (
    <main
      lang="fr"
      className={cn(
        ARCADE_FONTS,
        "fixed inset-0 grid place-items-center bg-[#1f1250] p-6 text-center text-white",
      )}
    >
      <p role="status" className="font-(family-name:--font-lilita) text-2xl">
        {text ?? "Un instant, le jeu arrive…"}
      </p>
    </main>
  );
}
