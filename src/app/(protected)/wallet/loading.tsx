import ArcadeShell from "@/components/arcade-shell";

const BLOCK = "animate-pulse bg-white/10 motion-reduce:animate-none";

export default function WalletLoading() {
  return (
    <ArcadeShell>
      <div role="status" className="flex-1 px-3 pb-12 lg:px-10 lg:pt-3 lg:pb-16">
        <div className="mx-auto max-w-[1249px]">
          <p className="px-[5px] font-(family-name:--font-lilita) text-[34px] leading-[43px] lg:px-0 lg:text-[54px] lg:leading-[68px]">
            Tes points
          </p>
          <p className="sr-only">On compte tes points…</p>
          <div className={`${BLOCK} mt-[9px] h-11 rounded-full lg:mt-[15px] lg:h-[52px] lg:w-[522px]`} />
          <div className="mt-[18px] grid gap-5 lg:mt-[39px] lg:grid-cols-[minmax(0,1fr)_minmax(0,472px)] lg:gap-16">
            <div className={`${BLOCK} h-[400px] rounded-[28px] lg:h-[500px]`} />
            <div className={`${BLOCK} h-[210px] rounded-[28px] lg:h-[334px]`} />
          </div>
        </div>
      </div>
    </ArcadeShell>
  );
}
