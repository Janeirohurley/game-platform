import ArcadeShell from "@/components/arcade-shell";
import HomeConsole from "@/components/home-console";
import { InstallInvite } from "@/components/install-app";
import { getClosedRules } from "@/lib/site-rules";

/** Seconds: coming back to the home page shows it at once. */
export const unstable_dynamicStaleTime = 30;

export default async function Home() {
  const closed = await getClosedRules();
  return (
    <ArcadeShell>
      <InstallInvite />
      <HomeConsole closed={closed} />
    </ArcadeShell>
  );
}
