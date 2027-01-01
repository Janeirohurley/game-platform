"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, LogOut, Menu, RefreshCw } from "lucide-react";

import { Coin } from "@/components/coins";
import { LiveCount } from "@/components/parties/live-count";
import Dice from "@/components/dice";
import { WifiOff } from "lucide-react";
import { useResilientSession } from "@/components/auth/use-resilient-session";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOut } from "@/lib/auth-client";
import { loadReferralMenu } from "@/lib/referral/client";
import { DEFAULT_AVATAR } from "@/lib/profile/images";
import { cn } from "cn";

const navigation = [
  {
    label: "Games",
    href: "/games",
  },
  {
    label: "Matches",
    href: "/parties",
  },
  {
    label: "How it works",
    href: "/how-it-works",
  },
  {
    label: "Community",
    href: "/community",
  },
  {
    label: "Leaderboard",
    href: "/leaderboard",
  },
];

const homeNavigation = [
  { label: "Jeux", href: "/games" },
  { label: "Parties", href: "/parties" },
  { label: "En ce moment", href: "/community" },
  { label: "Classement", href: "/leaderboard" },
  { label: "Comment jouer", href: "/how-it-works" },
];

/** `home` : textes français, blanc sur violet, dé fixe (pas de WebGL). */
type NavbarVariant = "default" | "home";

const TEXT = {
  default: {
    offline: "Offline",
    reconnecting: "Reconnecting…",
    offlineHint: "You are offline. Waiting for the network to come back.",
    reconnectingHint: "Connection lost. Reconnecting to the server.",
    navigation: "Main navigation",
    profile: "Open your profile",
    signIn: "Sign in",
    signOut: "Sign out",
    signingOut: "Logging out...",
  },
  home: {
    offline: "Hors ligne",
    reconnecting: "Reconnexion…",
    offlineHint: "Tu es hors ligne. En attente du retour du réseau.",
    reconnectingHint: "Connexion perdue. Reconnexion au serveur.",
    navigation: "Navigation principale",
    profile: "Ouvrir ton profil",
    signIn: "Connexion",
    signOut: "Se déconnecter",
    signingOut: "Déconnexion…",
  },
};

/**
 * Placeholder du tout premier aller-retour de session.
 *
 * Volontairement muet : à ce stade on ne sait pas encore si le visiteur est
 * connecté, et annoncer quoi que ce soit serait un mensonge une fois sur
 * deux. Il occupe EXACTEMENT le gabarit de ce qui va le remplacer (avatar +
 * bouton, ou lien « Sign in »), pour que le header ne sursaute pas à
 * l'arrivée de la réponse.
 */
function SessionSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex items-center gap-3"
      data-testid="session-skeleton"
    >
      <span className="size-9 animate-pulse rounded-full bg-muted" />
      <span className="hidden h-4 w-16 animate-pulse rounded bg-muted sm:block" />
    </div>
  );
}

/**
 * État de panne réseau, affiché à la place (ou à côté) du bloc profil.
 *
 * N'apparaît QUE sur un échec réel — requête en erreur ou navigateur
 * hors-ligne. Un visiteur simplement déconnecté voit « Sign in », jamais
 * ceci : c'est précisément la confusion que corrige `useResilientSession`.
 *
 * Deux variantes, parce que les deux situations n'appellent pas la même
 * réaction de l'utilisateur :
 *   - hors-ligne  → c'est SON réseau, il peut agir. Point fixe, pas
 *     d'animation : rien n'est en cours, on attend le retour du réseau.
 *   - reconnexion → c'est NOUS qui réessayons. Point pulsé : quelque chose
 *     se passe, il n'a rien à faire.
 *
 * `aria-live="polite"` annonce le changement sans interrompre la navigation
 * au clavier ou la lecture en cours.
 */
function ConnectionStatus({
  offline,
  compact = false,
  text,
}: {
  offline: boolean;
  compact?: boolean;
  text: (typeof TEXT)[NavbarVariant];
}) {
  const label = offline ? text.offline : text.reconnecting;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={
        offline ? text.offlineHint : text.reconnectingHint
      }
      title={label}
      className={cn(
        "flex h-9 items-center gap-2 rounded-full border px-2.5 text-xs font-medium",
        "transition-colors",
        offline
          ? "border-border bg-muted/60 text-muted-foreground"
          : "border-amber-500/30 bg-amber-500/10 text-amber-600 dark:text-amber-400",
      )}
    >
      <span className="relative grid size-2.5 shrink-0 place-items-center">
        {!offline && (
          <span
            aria-hidden="true"
            className="absolute inset-0 animate-ping rounded-full bg-amber-500/60"
          />
        )}
        <span
          aria-hidden="true"
          className={cn(
            "relative size-2 rounded-full",
            offline ? "bg-muted-foreground/60" : "bg-amber-500",
          )}
        />
      </span>

      {offline ? (
        <WifiOff className="size-3.5 shrink-0 sm:hidden" aria-hidden="true" />
      ) : (
        <RefreshCw
          className="size-3.5 shrink-0 animate-spin sm:hidden"
          aria-hidden="true"
        />
      )}

      {/* Le libellé disparaît sous `sm` (l'icône porte alors le sens) et dans
          la variante compacte, qui vit à côté d'un avatar déjà présent. */}
      <span
        aria-hidden="true"
        className={cn("hidden whitespace-nowrap", !compact && "sm:inline")}
      >
        {label}
      </span>
    </div>
  );
}

export default function Navbar({
  variant = "default",
}: {
  variant?: NavbarVariant;
}) {
  const home = variant === "home";
  const text = TEXT[variant];
  const pathname = usePathname();
  const { session, isLoadingSession, isReconnecting, isOffline } =
    useResilientSession();
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [referral, setReferral] = useState({ open: false, gift: false, agent: false });

  const baseLinks = home ? homeNavigation : navigation;

  // Only a way in: the server checks the role and the code on every admin page.
  const isAdmin = session?.user.role === "admin";
  const links = session
    ? [...baseLinks, { label: "Points", href: "/wallet" }, ...(isAdmin ? [{ label: "Admin", href: "/admin" }] : [])]
    : baseLinks;

  const onPoints = home && pathname === "/wallet";
  /** The leaderboard and the pages of the player: a larger header, « Points » as a pill. */
  const large = home && /^\/(parties|wallet|agent|profile|parrainage|invite|leaderboard)(\/|$)/.test(pathname);
  const itemStyle =
    "min-h-11 rounded-xl px-3 text-base font-medium text-[#14102b] focus:bg-[#ffd54a] focus:text-[#14102b]";
  /** The pages, in the menu of a phone. */
  const pageItems = baseLinks.map((item) => (
    <DropdownMenuItem
      key={item.href}
      className={cn(itemStyle, "min-[1120px]:hidden")}
      render={
        <Link
          href={item.href}
          aria-current={pathname === item.href ? "page" : undefined}
        />
      }
    >
      {item.label}
      {item.href === "/parties" && <LiveCount />}
    </DropdownMenuItem>
  ));

  const handleSignOut = async () => {
    if (isLoggingOut) return;

    setIsLoggingOut(true);

    try {
      await signOut();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <header className="relative z-30">
      <div className={cn(
          "mx-auto flex items-center justify-between bg-transparent px-4 sm:px-6",
          home
            ? "h-16 max-w-[1520px] lg:h-[88px] lg:px-10 xl:px-16"
            : "h-16 max-w-7xl lg:px-8",
          large && "h-[70px] px-[18px] lg:h-[101px] xl:px-12",
        )}>
        {/* Logo */}
        <Link
          href="/"
          className={cn(
            "flex items-center gap-2",
            home
              ? "font-(family-name:--font-lilita) text-xl lg:text-2xl"
              : "text-sm font-semibold tracking-wide sm:text-base",
            large && "lg:gap-3 lg:text-[28px]",
          )}
          aria-label="Game Arena"
        >
          <span className={cn("relative size-9 shrink-0", large && "size-8 lg:size-[42px]")}>
            {home ? (
              <Image src="/home/dice.svg" alt="" fill sizes="36px" />
            ) : (
              <Dice
                size={2.4}
                clickable={false}
                autoRotate
                autoRotateSpeed={0.5}
                style={{
                  minHeight: 0,
                  width: "100%",
                  height: "100%",
                }}
                colorAnimation={{
                  enabled: true,
                  duration: 4000,
                  palettes: [
                    {
                      body: "#5bd8f3",
                      pip: "#07101b",
                      light: "#63dcff",
                    },
                    {
                      body: "#bd67ff",
                      pip: "#08040e",
                      light: "#c77dff",
                    },
                    {
                      body: "#ffad4d",
                      pip: "#161006",
                      light: "#ffb45c",
                    },
                  ],
                }}
              />
            )}
          </span>

          <span className={home ? undefined : "hidden sm:inline"}>
            Game Arena
          </span>
        </Link>

        {/* Navigation */}
        <nav
          className={cn(
            "hidden items-center gap-5",
            home ? "mr-5 ml-auto min-[1120px]:flex xl:mr-8 xl:gap-8" : "md:flex lg:gap-8",
          )}
          aria-label={text.navigation}
        >
          {links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              // The library comes in full ahead of the press: it opens at once.
              prefetch={item.href === "/games" ? true : undefined}
              aria-current={pathname === item.href ? "page" : undefined}
              className={cn(
                "transition-colors",
                home
                  ? "text-base font-medium text-white/85 hover:text-white aria-[current=page]:font-bold aria-[current=page]:text-white"
                  : "text-sm text-slate-500 hover:text-slate-950 dark:text-white/65 dark:hover:text-white",
                large && "text-[17px]",
                // No room for one more on a tablet; the foot of the page has it too.
                (item.href === "/leaderboard" || item.href === "/parties") && !home && "max-lg:hidden",
                item.href === "/parties" && "flex items-center gap-[7px]",
                item.href === "/parties" && home && "aria-[current=page]:text-[#ffd54a]",
                item.href === "/leaderboard" &&
                  home &&
                  "relative aria-[current=page]:text-[#ffd54a] aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-0 aria-[current=page]:after:-bottom-[7px] aria-[current=page]:after:h-[3px] aria-[current=page]:after:rounded-sm aria-[current=page]:after:bg-[#ffd54a]",
                large &&
                  item.href === "/wallet" &&
                  "flex h-11 items-center gap-2 rounded-full bg-white/15 pr-5 pl-[13px] font-bold text-white aria-[current=page]:bg-[#ffd54a] aria-[current=page]:text-[#14102b]",
              )}
            >
              {large && item.href === "/wallet" && <Coin className="w-[22px]" />}
              {item.label}
              {item.href === "/parties" && <LiveCount />}
            </Link>
          ))}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Ordre des cas, et il compte:
              1. premier chargement        → squelette muet
              2. panne SANS session connue → pastille de statut seule
              3. session                   → profil (+ pastille si panne, car
                                             les données affichées datent
                                             alors du dernier aller-retour)
              4. rien de tout ça           → visiteur anonyme → « Sign in »

              Le cas 4 est celui qui était inatteignable avant le correctif
              de `useResilientSession`. */}
          {isLoadingSession ? (
            <SessionSkeleton />
          ) : isReconnecting && !session ? (
            <ConnectionStatus offline={isOffline} text={text} />
          ) : session ? (
            <div className={cn("flex items-center", home ? "gap-3" : "gap-4")}>
              {isReconnecting && (
                <ConnectionStatus offline={isOffline} compact text={text} />
              )}

              {home ? (
                <>
                  <Link
                    href="/wallet"
                    aria-current={onPoints ? "page" : undefined}
                    className="flex h-[34px] items-center gap-2 rounded-full bg-white/15 pr-3 pl-2.5 text-sm font-bold focus-visible:outline-3 focus-visible:outline-white aria-[current=page]:bg-[#ffd54a] aria-[current=page]:text-[#14102b] min-[1120px]:hidden"
                  >
                    <Coin className="w-4" />
                    Points
                  </Link>
                  <DropdownMenu
                    onOpenChange={(open) => {
                      if (open) void loadReferralMenu().then(setReferral);
                    }}
                  >
                    <DropdownMenuTrigger
                      aria-label="Ton menu"
                      className="flex cursor-pointer items-center gap-2.5 rounded-full focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white lg:ml-3"
                    >
                      <Avatar
                        className={cn(
                          "size-8 lg:size-[46px]",
                          pathname === "/profile" &&
                            "outline-3 outline-offset-1 outline-[#ffd54a] lg:outline-[3.5px]",
                        )}
                      >
                        <AvatarImage
                          className="object-cover"
                          src={session.user.image || DEFAULT_AVATAR}
                          alt=""
                        />
                      </Avatar>
                      <ChevronDown
                        className="size-5 max-lg:hidden"
                        strokeWidth={2.5}
                        aria-hidden="true"
                      />
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align="end"
                      sideOffset={8}
                      className="w-52 rounded-2xl bg-white p-2 text-[#14102b]"
                    >
                      {pageItems}
                      <DropdownMenuItem
                        className={itemStyle}
                        render={<Link href="/profile" />}
                      >
                        Ton profil
                      </DropdownMenuItem>
                      {isAdmin && (
                        <DropdownMenuItem className={itemStyle} render={<Link href="/admin" />}>
                          Administration
                        </DropdownMenuItem>
                      )}
                      {referral.agent && (
                        <DropdownMenuItem className={itemStyle} render={<Link href="/agent" />}>
                          Espace agent
                        </DropdownMenuItem>
                      )}
                      {referral.open && (
                        <DropdownMenuItem className={itemStyle} render={<Link href="/parrainage" />}>
                          Invite tes amis
                        </DropdownMenuItem>
                      )}
                      {referral.gift && (
                        <DropdownMenuItem className={itemStyle} render={<Link href="/parrainage/cadeau" />}>
                          Ton cadeau
                        </DropdownMenuItem>
                      )}
                      <DropdownMenuItem className={itemStyle} render={<Link href="/terms" />}>
                        Conditions
                      </DropdownMenuItem>
                      <DropdownMenuItem className={itemStyle} render={<Link href="/privacy" />}>
                        Confidentialité
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        className={itemStyle}
                        disabled={isLoggingOut}
                        onClick={handleSignOut}
                      >
                        {isLoggingOut ? text.signingOut : text.signOut}
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              ) : (
                <>
                  {/* Profile Avatar */}
                  <Link
                    href="/profile"
                    className="flex items-center rounded-full border border-border bg-card p-1 transition hover:border-ring/60"
                    aria-label={text.profile}
                  >
                    <Avatar className="size-8 transition hover:ring-2 hover:ring-ring">
                      {session.user.image ? (
                        <AvatarImage
                          className="object-cover"
                          src={session.user.image}
                          alt={session.user.name ?? "Profile"}
                        />
                      ) : (
                        <AvatarFallback className="text-xs font-semibold">
                          {session.user.name?.charAt(0).toUpperCase() ?? "?"}
                        </AvatarFallback>
                      )}
                    </Avatar>
                  </Link>

                  {/* Logout */}
                  <button
                    type="button"
                    onClick={handleSignOut}
                    disabled={isLoggingOut}
                    aria-label={isLoggingOut ? text.signingOut : text.signOut}
                    title={isLoggingOut ? text.signingOut : text.signOut}
                    className="flex size-9 items-center justify-center rounded-full border border-border bg-card text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isLoggingOut ? (
                      <span className="flex size-4 items-center justify-center">
                        <svg
                          className="size-4 animate-spin"
                          viewBox="0 0 24 24"
                          fill="none"
                          xmlns="http://www.w3.org/2000/svg"
                          aria-hidden="true"
                        >
                          <circle
                            className="opacity-25"
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="3"
                          />
                          <path
                            className="opacity-75"
                            fill="currentColor"
                            d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                          />
                        </svg>
                      </span>
                    ) : (
                      <LogOut className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </>
              )}
            </div>
          ) : (
            <Link
              href="/sign-in"
              className={cn(
                "transition-colors",
                home
                  ? "rounded-full bg-white/15 px-5 py-2.5 text-base font-semibold text-white hover:bg-white/25"
                  : "rounded-lg px-3 py-2 text-sm text-slate-600 hover:text-slate-950 dark:text-white/70 dark:hover:text-white",
                large && "max-lg:px-3 max-lg:py-[7px] max-lg:text-sm lg:px-6 lg:text-[17px]",
              )}
            >
              {text.signIn}
            </Link>
          )}

          {/* Sous 1120 px, la navigation ci-dessus est masquée. */}
          {home && !session && (
            <DropdownMenu>
              <DropdownMenuTrigger
                aria-label="Menu"
                className="grid size-11 cursor-pointer place-items-center rounded-full bg-white/15 transition-colors hover:bg-white/25 focus-visible:outline-3 focus-visible:outline-white min-[1120px]:hidden"
              >
                <Menu className="size-5" aria-hidden="true" />
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={8}
                className="w-52 rounded-2xl bg-white p-2 text-[#14102b]"
              >
                {pageItems}
              </DropdownMenuContent>
            </DropdownMenu>
          )}

          {/* Play Now : l'accueil a son propre grand bouton. */}
          {!home && (
            <Link
              href="/games"
              className="rounded-lg bg-slate-950 px-3 py-2 text-sm font-semibold text-white transition-transform hover:scale-[1.02] dark:bg-white dark:text-black sm:px-4"
            >
              Play now
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
