"use client";

import { Tabs } from "@base-ui/react/tabs";
import { useSearchParams } from "next/navigation";

import { FOCUS } from "@/components/arcade-styles";
import { GamerProfileHeader } from "@/components/profile/gamer-profile-header";
import { ProfileEditForm } from "@/components/profile/profile-edit-form";
import { ProfileOverview } from "@/components/profile/profile-overview";
import { ProfileSecurity } from "@/components/profile/profile-security";
import { CARD, plural, TITLE } from "@/components/profile/profile-shared";
import { LILITA, LINES } from "@/components/wallet/wallet-shared";
import { useHydrated } from "@/hooks/use-hydrated";
import { authClient } from "@/lib/auth-client";
import type { PublicGamerProfileView } from "@/lib/profile/read-model";
import { cn } from "cn";

/** The id is what the address carries: /profile?onglet=modifier. */
const TABS = [
  { id: "profil", label: "Mon profil", width: "lg:w-[150px]" },
  { id: "modifier", label: "Modifier", width: "lg:w-[130px]" },
  { id: "securite", label: "Sécurité", width: "lg:w-[140px]" },
];

const openTab = (id: string) =>
  window.history.pushState(null, "", id === "profil" ? "/profile" : `/profile?onglet=${id}`);

export default function ProfilePageClient({ data: profile }: { data: PublicGamerProfileView }) {
  // Only the mail address and « Cet appareil » wait for it.
  const { data, refetch } = authClient.useSession();
  const session = useHydrated() ? data : null;

  const asked = useSearchParams().get("onglet");
  const tab = TABS.find(({ id }) => id === asked)?.id ?? "profil";

  return (
    <Tabs.Root value={tab} onValueChange={openTab}>
      {tab === "profil" ? (
        <GamerProfileHeader data={profile} isOwner />
      ) : (
        <h1
          className={cn(
            LILITA,
            "px-1 text-[34px] leading-[43px] lg:-mt-[1px] lg:px-0 lg:text-[54px] lg:leading-[68px]",
          )}
        >
          Ton profil
        </h1>
      )}

      <Tabs.List
        className={cn(
          "flex rounded-full bg-[#14102b]/60 p-1 lg:w-fit",
          tab === "profil" ? "mt-3.5 lg:mt-[18px]" : "mt-[9px] lg:mt-[19px]",
        )}
      >
        {TABS.map(({ id, label, width }) => (
          <Tabs.Tab
            key={id}
            value={id}
            className={cn(
              "h-9 grow cursor-pointer rounded-full px-2 text-[15px] font-semibold transition-colors not-data-active:hover:bg-white/10 data-active:bg-[#ffd54a] data-active:font-bold data-active:text-[#14102b] lg:h-11 lg:text-[17.5px] motion-reduce:transition-none",
              width,
              FOCUS,
            )}
          >
            {label}
          </Tabs.Tab>
        ))}
      </Tabs.List>

      <Tabs.Panel value="profil" className="mt-3 outline-none lg:mt-[18px]">
        <ProfileOverview data={profile} account={<Account data={profile} user={session?.user} />} />
      </Tabs.Panel>
      {/* Kept in place: what is typed survives a look at another tab. */}
      <Tabs.Panel value="modifier" keepMounted className="mt-[18px] outline-none lg:mt-[26px]">
        <ProfileEditForm data={profile} onSaved={refetch} />
      </Tabs.Panel>
      <Tabs.Panel value="securite" className="mt-[18px] outline-none lg:mt-[26px]">
        <ProfileSecurity
          currentToken={session?.session.token}
          gamerTag={profile.gamerTag}
          isPublic={profile.isPublic}
          onChangeVisibility={() => openTab("modifier")}
        />
      </Tabs.Panel>
    </Tabs.Root>
  );
}

function Account({
  data,
  user,
}: {
  data: PublicGamerProfileView;
  user: { email: string; emailVerified: boolean } | undefined;
}) {
  const { currentStreak: streak, bestStreak } = data;
  const lines = [
    ["Adresse mail", user?.email ?? "…"],
    ["Adresse confirmée", user ? (user.emailVerified ? "Oui" : "Non") : "…"],
    ["Profil", data.isPublic ? "Public" : "Privé"],
    [
      "Série en cours",
      streak === 0 ? "—" : plural(Math.abs(streak), streak > 0 ? "victoire" : "défaite"),
    ],
    ["Meilleure série", bestStreak === 0 ? "—" : plural(bestStreak, "victoire")],
  ];

  return (
    <section className={cn(CARD, "pt-[18px] pb-2.5 max-lg:order-3 lg:px-7 lg:pt-[25px] lg:pb-3.5")}>
      <h2 className={TITLE}>Mon compte</h2>
      <dl className={cn(LINES, "mt-1 lg:mt-[9px]")}>
        {lines.map(([name, value]) => (
          <div
            key={name}
            className="flex min-h-[38px] flex-wrap items-center justify-between gap-x-4 lg:min-h-10"
          >
            <dt className="text-[15px] font-medium text-[#6b6380] lg:text-[17px]">{name}</dt>
            <dd
              className={cn(
                "text-base font-bold wrap-anywhere lg:text-[19px]",
                value === "Oui" && "text-[#0a7540]",
              )}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
