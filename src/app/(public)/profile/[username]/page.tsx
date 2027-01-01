import type { Metadata } from "next";
import { headers } from "next/headers";

import { isAgent } from "@/lib/agents/agents";
import { auth } from "@/lib/auth";
import { getProfileByUsername } from "@/lib/profile/queries";
import { readPublicGamerProfile } from "@/lib/profile/read-model";
import ArcadeShell from "@/components/arcade-shell";
import { GamerProfileHeader } from "@/components/profile/gamer-profile-header";
import { PrivateProfileNotice } from "@/components/profile/private-profile-notice";
import { ProfileOverview } from "@/components/profile/profile-overview";
import { ReportButton } from "@/components/reports/report-button";
import { canBeReported } from "@/lib/reports/reports";

interface PublicProfilePageProps {
  params: Promise<{ username: string }>;
}

export async function generateMetadata({
  params,
}: PublicProfilePageProps): Promise<Metadata> {
  const { username } = await params;
  return {
    title: `@${username} | Game Arena`,
    description: `Profil de @${username} sur Game Arena : parties, cotes et succès.`,
  };
}

/**
 * Public gamer profile — /profile/<gamerTag>.
 *
 * The route resolves case-insensitively; the canonical casing lives on
 * the profile row. Only what `readPublicGamerProfile` shapes is ever
 * exposed: no email, no internal ids beyond the tag itself, no auth
 * data, nothing private.
 */
export default async function PublicProfilePage({
  params,
}: PublicProfilePageProps) {
  const { username } = await params;
  const session = await auth.api.getSession({ headers: await headers() });
  const viewerUserId = session?.user.id ?? null;

  const profile = await getProfileByUsername(username);
  // An agent is not a player: only « Trouver un agent » shows them.
  if (!profile || (await isAgent(profile.userId))) {
    return (
      <ArcadeShell>
        <PrivateProfileNotice variant="not-found" gamerTag={username} />
      </ArcadeShell>
    );
  }

  const isOwner = viewerUserId !== null && viewerUserId === profile.userId;

  if (!profile.isPublic && !isOwner) {
    return (
      <ArcadeShell>
        <PrivateProfileNotice
          variant="private"
          gamerTag={profile.username}
          targetUserId={profile.userId}
        />
      </ArcadeShell>
    );
  }

  const canReport = viewerUserId !== null && !isOwner && (await canBeReported(profile.userId));
  const data = await readPublicGamerProfile(profile.userId, {
    viewerUserId,
    isOwner,
  });

  return (
    <ArcadeShell>
      <div className="flex-1 px-3 pb-12 lg:px-10 lg:pt-[9px] lg:pb-10">
        <div className="mx-auto flex max-w-[1248px] flex-col gap-3.5 lg:gap-[18px]">
          <GamerProfileHeader data={data} isOwner={isOwner}>
            {canReport && <ReportButton player={{ gamerTag: data.gamerTag, name: data.displayName }} />}
          </GamerProfileHeader>
          <ProfileOverview data={data} />
        </div>
      </div>
    </ArcadeShell>
  );
}
