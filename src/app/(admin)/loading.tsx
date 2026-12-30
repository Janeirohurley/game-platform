import { BLOCK } from "@/components/admin/ui";
import { cn } from "cn";

/** One waiting screen for every page of the administration. */
export default function AdminLoading() {
  const grey = "animate-pulse rounded-lg bg-[#e2dbf1] motion-reduce:animate-none";
  return (
    <div role="status" aria-label="Chargement…">
      <div className={cn(grey, "mt-1 h-8 w-56 max-w-[70%]")} />
      <div className={cn(grey, "mt-3 h-4 w-80 max-w-[90%]")} />
      <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className={cn(BLOCK, "h-[86px] lg:h-[108px]")} />
        ))}
      </div>
      <div className={cn(BLOCK, "mt-4 grid gap-5 p-5")}>
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="flex items-center gap-3">
            <div className={cn(grey, "size-9 rounded-full")} />
            <div className={cn(grey, "h-4 flex-1")} />
          </div>
        ))}
      </div>
    </div>
  );
}
