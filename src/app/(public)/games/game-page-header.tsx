import Link from "next/link";
import { ArrowLeft, Gamepad2 } from "lucide-react";

export function GamePageHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#101521] backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1600px] items-center gap-3 px-3 sm:px-5">
        <Link href="/" className="flex shrink-0 items-center gap-2 pr-2">
          <Gamepad2
            className="size-5 text-violet-400"
            strokeWidth={1.5}
            aria-hidden
          />
          <span className="text-[15px] font-semibold tracking-tight text-white">
            Game Arena
          </span>
        </Link>

        <div className="ml-auto flex items-center gap-2">
          <Link
            href="/games"
            className="inline-flex h-9 items-center gap-1.5 rounded-[10px] bg-white/[0.05] px-3 text-sm font-medium text-white/70 ring-1 ring-inset ring-white/[0.06] transition-colors hover:bg-white/[0.08] hover:text-white"
          >
            <ArrowLeft className="size-4" strokeWidth={1.5} aria-hidden />
            Catalogue
          </Link>
        </div>
      </div>
    </header>
  );
}
