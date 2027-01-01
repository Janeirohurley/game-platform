import ArcadeShell from "@/components/arcade-shell";
import HomeConsole from "@/components/home-console";
import { getClosedRules } from "@/lib/site-rules";

export default async function Home() {
  const closed = await getClosedRules();
  return (
    <ArcadeShell>
      <HomeConsole closed={closed} />
    </ArcadeShell>
  );
}
