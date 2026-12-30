const BLOCK = "animate-pulse bg-white/10 motion-reduce:animate-none";

export default function ProfileLoading() {
  return (
    <div role="status">
      <p className="sr-only">On ouvre ton profil…</p>
      <div className={`${BLOCK} h-[298px] rounded-[26px] lg:h-[278px]`} />
      <div className={`${BLOCK} mt-3.5 h-11 rounded-full lg:mt-[18px] lg:h-[52px] lg:w-[428px]`} />
      <div className={`${BLOCK} mt-3 h-[268px] rounded-[22px] lg:mt-[18px] lg:h-[120px]`} />
      <div className="mt-3.5 grid gap-3.5 lg:mt-[18px] lg:grid-cols-[760fr_470fr] lg:gap-[18px]">
        <div className={`${BLOCK} h-[590px] rounded-[26px] lg:h-[404px]`} />
        <div className={`${BLOCK} h-[382px] rounded-[26px] lg:h-[430px]`} />
      </div>
    </div>
  );
}
