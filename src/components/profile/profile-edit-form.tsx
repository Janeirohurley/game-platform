"use client";

import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";

import { BUTTON, BUTTON_YELLOW } from "@/components/arcade-styles";
import { PieceIcon } from "@/components/piece-icon";
import { BUTTON_MAUVE, FIELD, LILITA } from "@/components/wallet/wallet-shared";
import { gameName, listGames } from "@/lib/games/registry";
import { saveProfile } from "@/lib/profile/actions";
import {
  AVATARS,
  COVERS,
  DEFAULT_AVATAR,
  DEFAULT_COVER,
  isSiteImage,
} from "@/lib/profile/images";
import {
  capital,
  COUNTRY_CODES,
  countryName,
  languageName,
  MAIN_LANGUAGES,
  OTHER_LANGUAGE_CODES,
} from "@/lib/profile/places";
import type { PublicGamerProfileView } from "@/lib/profile/read-model";
import { profileSchema, type ProfileInput } from "@/lib/validation/profile";
import { cn } from "cn";
import { CARD, FOCUS_CARD, LINK_CARD } from "./profile-shared";
import { SearchList } from "./search-list";

const MAX_LANGUAGES = 5;
const MAX_BIO = 280;

const HEADING = cn(LILITA, "text-[24px] leading-[30px] lg:text-[30px] lg:leading-9");
const LABEL = "block text-[14.5px] leading-5 font-bold lg:text-base";
const SMALL = "text-[13px] leading-5 font-medium text-[#6b6380] lg:text-[15px]";
const INPUT = cn(
  FIELD,
  "h-[50px] border-2 border-[#d5cde8] px-3.5 text-base font-bold aria-invalid:border-[#e23a2b] lg:h-[52px] lg:rounded-[14px] lg:text-[18px]",
);
const LINE = "border-t-[1.5px] border-[#ece7f7]";

const byName = (codes: string[], name: (code: string) => string) =>
  codes
    .map((code) => ({ code, name: capital(name(code)) }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr"));

const countries = () => [
  { code: "", name: "Aucun pays" },
  ...byName(COUNTRY_CODES, countryName),
];

const chip = (on: boolean) =>
  cn(
    "relative flex h-[38px] cursor-pointer items-center gap-1.5 rounded-full border-2 px-4 text-sm after:absolute after:-inset-y-1.5 after:inset-x-0 disabled:cursor-not-allowed disabled:opacity-50 lg:h-[42px] lg:gap-2 lg:px-5 lg:text-base",
    FOCUS_CARD,
    on ? "border-[#b87c00] bg-[#ffd54a] font-bold" : "border-[#d5cde8] bg-white font-semibold",
  );

export function ProfileEditForm({
  data,
  onSaved,
}: {
  data: PublicGamerProfileView;
  onSaved: () => Promise<unknown>;
}) {
  const ids = useId();
  const [saved, setSaved] = useState(false);

  const defaultValues = useMemo<ProfileInput>(
    () => ({
      username: data.gamerTag,
      displayName: data.displayName,
      bio: data.bio ?? "",
      avatarUrl: data.avatarUrl ?? "",
      coverUrl: data.coverUrl ?? "",
      countryCode: data.country ?? "",
      languages: data.languages,
      favoriteGames: data.favoriteGameIds,
      isPublic: data.isPublic,
    }),
    [data],
  );

  const {
    register,
    handleSubmit,
    reset,
    control,
    setError,
    clearErrors,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<ProfileInput>({ resolver: zodResolver(profileSchema), defaultValues });

  const values = { ...defaultValues, ...useWatch({ control }) };
  const languages = values.languages ?? [];
  const favorites = values.favoriteGames ?? [];

  useEffect(() => {
    reset(defaultValues);
  }, [defaultValues, reset]);

  const set = <K extends keyof ProfileInput>(field: K, value: ProfileInput[K]) => {
    clearErrors("root.server");
    // @ts-expect-error -- the library cannot follow a generic field
    setValue(field, value, { shouldDirty: true, shouldValidate: true });
  };

  const toggle = (list: string[], item: string) =>
    list.includes(item) ? list.filter((other) => other !== item) : [...list, item];

  async function onSubmit(input: ProfileInput) {
    setSaved(false);
    const result = await saveProfile(input).catch(() => ({
      success: false as const,
      message: "Pas de réseau. Vérifie ta connexion, puis réessaie.",
    }));
    if (!result.success) {
      setError("root.server", { type: "server", message: result.message });
      return;
    }
    await onSaved();
    setSaved(true);
    reset(input);
  }

  const problem = (field: keyof ProfileInput) =>
    errors[field]?.message && (
      <p id={`${ids}-${field}-error`} role="alert" className="mt-1 text-sm font-semibold text-[#a92318]">
        {errors[field].message}
      </p>
    );
  const invalid = (field: keyof ProfileInput) => ({
    "aria-invalid": errors[field] ? true : undefined,
    "aria-describedby": errors[field] ? `${ids}-${field}-error` : undefined,
  });

  /** Shown on the left on a computer, at the end on a phone. */
  const visibility = (className: string) => (
    <label
      className={cn("flex cursor-pointer items-center justify-between gap-4", LINE, className)}
    >
      <span>
        <span className="block text-base font-bold lg:text-[19px]">Profil public</span>
        <span className="block text-[13.5px] font-medium text-[#6b6380] lg:text-base">
          {values.isPublic
            ? "Les autres joueurs peuvent le voir."
            : "Les autres joueurs ne le voient pas."}
        </span>
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={values.isPublic}
        onChange={(event) => set("isPublic", event.target.checked)}
        className={cn(
          "relative h-[30px] w-[52px] shrink-0 cursor-pointer appearance-none rounded-full bg-[#a59dbd] transition-colors before:absolute before:top-[3.5px] before:left-[3.5px] before:size-[23px] before:rounded-full before:bg-white before:transition-transform checked:bg-[#12a35a] checked:before:translate-x-[22px] lg:h-[37px] lg:w-[65px] lg:before:top-1 lg:before:left-1 lg:before:size-[29px] lg:checked:before:translate-x-7 motion-reduce:transition-none motion-reduce:before:transition-none",
          FOCUS_CARD,
        )}
      />
    </label>
  );

  return (
    <form
      noValidate
      onSubmit={handleSubmit(onSubmit)}
      onChange={() => clearErrors("root.server")}
      className="grid items-start gap-[18px] lg:grid-cols-[560fr_670fr] lg:items-stretch"
    >
      <div className={cn(CARD, "pt-3.5 pb-6 lg:px-9 lg:pt-[25px]")}>
        <h2 id={`${ids}-image`} className={HEADING}>
          Ton image
        </h2>
        <div
          role="group"
          aria-labelledby={`${ids}-image`}
          className="mt-3.5 grid grid-cols-5 gap-3 px-0.5 lg:mt-5 lg:gap-[22px]"
        >
          {AVATARS.map(({ src, label }) => (
            <button
              key={src}
              type="button"
              aria-label={label}
              aria-pressed={(values.avatarUrl || DEFAULT_AVATAR) === src}
              onClick={() => set("avatarUrl", src)}
              className="aspect-square cursor-pointer rounded-full outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-[7px] aria-pressed:ring-[5px] aria-pressed:ring-[#ffd54a] lg:aria-pressed:ring-[6px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- drawing */}
              <img src={src} alt="" className="size-full" />
            </button>
          ))}
        </div>
        <OwnAddress
          key={`avatar-${defaultValues.avatarUrl}`}
          label="Adresse de ton image"
          value={isSiteImage(AVATARS, values.avatarUrl) ? "" : values.avatarUrl}
          onChange={(value) => set("avatarUrl", value)}
          inputProps={invalid("avatarUrl")}
        >
          {problem("avatarUrl")}
        </OwnAddress>

        <h2
          id={`${ids}-cover`}
          className={cn(
            LINE,
            "mt-2 pt-4 text-[15px] leading-7 font-bold lg:mt-3 lg:pt-[23px] lg:font-(family-name:--font-lilita) lg:text-[30px] lg:leading-9 lg:font-normal",
          )}
        >
          Ta couverture
        </h2>
        <div
          role="group"
          aria-labelledby={`${ids}-cover`}
          className="mt-2 grid grid-cols-2 gap-3 px-1 lg:mt-[17px] lg:gap-3.5 lg:px-[5px]"
        >
          {COVERS.map(({ src, label }) => (
            <button
              key={src}
              type="button"
              aria-label={label}
              aria-pressed={(values.coverUrl || DEFAULT_COVER) === src}
              onClick={() => set("coverUrl", src)}
              className="h-[52px] cursor-pointer rounded-[13px] outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-[6px] aria-pressed:ring-[5px] aria-pressed:ring-[#ffd54a] lg:h-[100px]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- drawing */}
              <img
                src={src}
                alt=""
                className="size-full rounded-[13px] object-cover object-[69%_50%]"
              />
            </button>
          ))}
        </div>
        <OwnAddress
          key={`cover-${defaultValues.coverUrl}`}
          label="Adresse de ta couverture"
          value={isSiteImage(COVERS, values.coverUrl) ? "" : values.coverUrl}
          onChange={(value) => set("coverUrl", value)}
          inputProps={invalid("coverUrl")}
        >
          {problem("coverUrl")}
        </OwnAddress>

        {visibility("mt-3 pt-5 max-lg:hidden")}
      </div>

      <div className="lg:flex lg:flex-col lg:rounded-[26px] lg:bg-[#fffdf7] lg:px-9 lg:pt-[25px] lg:pb-8 lg:text-[#14102b] lg:shadow-[0_10px_18px_#0b05248c]">
        <div className="max-lg:rounded-[26px] max-lg:bg-[#fffdf7] max-lg:px-5 max-lg:pt-6 max-lg:pb-4 max-lg:text-[#14102b] max-lg:shadow-[0_10px_18px_#0b05248c]">
          <h2 className={cn(HEADING, "max-lg:sr-only")}>Ton identité de jeu</h2>

          <div className="grid gap-3 lg:mt-5 lg:grid-cols-2 lg:gap-[18px]">
            <div>
              <label htmlFor={`${ids}-username`} className={LABEL}>
                Pseudo
              </label>
              <input
                id={`${ids}-username`}
                autoComplete="off"
                {...register("username")}
                {...invalid("username")}
                className={cn(INPUT, "mt-1.5")}
              />
              {problem("username") || (
                <p className={cn(SMALL, "mt-1.5 lg:text-[14.5px]")}>
                  Unique. C’est ton nom en jeu.
                </p>
              )}
            </div>
            <div>
              <label htmlFor={`${ids}-name`} className={LABEL}>
                Nom affiché
              </label>
              <input
                id={`${ids}-name`}
                autoComplete="off"
                {...register("displayName")}
                {...invalid("displayName")}
                className={cn(INPUT, "mt-1.5")}
              />
              {problem("displayName")}
            </div>
          </div>

          <div className="mt-[17px] flex items-baseline justify-between lg:mt-4">
            <label htmlFor={`${ids}-bio`} className={LABEL}>
              Présentation
            </label>
            <span className={SMALL}>
              {values.bio.length} sur {MAX_BIO}
            </span>
          </div>
          <textarea
            id={`${ids}-bio`}
            maxLength={MAX_BIO}
            {...register("bio")}
            {...invalid("bio")}
            className={cn(
              INPUT,
              "mt-1.5 block h-[92px] resize-none py-2.5 text-[14.5px] leading-6 lg:h-24 lg:text-[17px]",
            )}
          />
          {problem("bio")}

          <p id={`${ids}-country`} className={cn(LABEL, "mt-[15px] lg:mt-6")}>
            Pays
          </p>
          <SearchList
            label="Chercher un pays"
            options={countries}
            selected={values.countryCode.toUpperCase()}
            onSelect={(code) => set("countryCode", code)}
            trigger={
              <button
                type="button"
                aria-labelledby={`${ids}-country ${ids}-country-value`}
                className={cn(INPUT, "mt-1.5 flex cursor-pointer items-center justify-between")}
              />
            }
          >
            <span
              id={`${ids}-country-value`}
              // The browser and the server may name a few countries differently.
              suppressHydrationWarning
              className={values.countryCode ? undefined : "text-[#6b6380]"}
            >
              {values.countryCode ? countryName(values.countryCode) : "Choisis ton pays"}
            </span>
            <PieceIcon name="ouvrir" className="text-[#6b6380]" />
          </SearchList>
          {problem("countryCode")}

          <div className="mt-[15px] flex items-baseline justify-between lg:mt-[18px]">
            <p id={`${ids}-languages`} className={LABEL}>
              Langues
            </p>
            <span className={SMALL}>{MAX_LANGUAGES} au plus</span>
          </div>
          <div
            role="group"
            aria-labelledby={`${ids}-languages`}
            className="mt-1.5 flex flex-wrap gap-2"
          >
            {[
              ...Object.keys(MAIN_LANGUAGES),
              ...languages.filter((code) => !(code in MAIN_LANGUAGES)),
            ].map((code) => {
              const on = languages.includes(code);
              return (
                <button
                  key={code}
                  type="button"
                  aria-pressed={on}
                  disabled={!on && languages.length >= MAX_LANGUAGES}
                  onClick={() => set("languages", toggle(languages, code))}
                  className={chip(on)}
                >
                  <span suppressHydrationWarning>
                    {MAIN_LANGUAGES[code] ?? capital(languageName(code))}
                  </span>
                  {on && <PieceIcon name="enlever" className="-mr-1 size-[17px]" />}
                </button>
              );
            })}
            <SearchList
              label="Chercher une langue"
              options={() =>
                byName(
                  OTHER_LANGUAGE_CODES.filter((code) => !languages.includes(code)),
                  languageName,
                )
              }
              onSelect={(code) => set("languages", [...languages, code])}
              trigger={
                <button
                  type="button"
                  disabled={languages.length >= MAX_LANGUAGES}
                  className={chip(false)}
                />
              }
            >
              Autre
            </SearchList>
          </div>
          {problem("languages")}

          <p id={`${ids}-games`} className={cn(LABEL, "mt-[30px] lg:mt-7")}>
            Jeux favoris
          </p>
          <div
            role="group"
            aria-labelledby={`${ids}-games`}
            className="mt-1.5 flex flex-wrap gap-2"
          >
            {listGames().map((game) => {
              const on = favorites.includes(game.id);
              return (
                <button
                  key={game.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set("favoriteGames", toggle(favorites, game.id))}
                  className={chip(on)}
                >
                  {gameName(game)}
                </button>
              );
            })}
          </div>
          {problem("favoriteGames")}

          {visibility("mt-[22px] pt-4 lg:hidden")}

          <div aria-live="polite" className="mt-3 lg:mt-6 lg:min-h-10">
            {errors.root?.server?.message ? (
              <p className="rounded-[10px] bg-[#fde8e5] px-3.5 py-2 text-[13.5px] font-bold text-[#a92318] lg:rounded-xl lg:text-[16.5px]">
                {errors.root.server.message}
              </p>
            ) : (
              saved &&
              !isDirty && (
                <p className="flex h-[30px] items-center gap-2 rounded-[10px] bg-[#e2f5ea] px-2.5 text-[13.5px] font-bold text-[#0a7540] lg:h-10 lg:rounded-xl lg:px-3 lg:text-[16.5px]">
                  <PieceIcon name="valide" className="size-5 lg:size-6" />
                  Profil enregistré
                </p>
              )
            )}
          </div>
        </div>

        <div className="mt-[26px] flex flex-col-reverse gap-4 lg:mt-auto lg:flex-row lg:pt-[26px]">
          <button
            type="button"
            disabled={!isDirty || isSubmitting}
            onClick={() => {
              reset(defaultValues);
              setSaved(false);
            }}
            className={cn(
              BUTTON_MAUVE,
              FOCUS_CARD,
              "h-[50px] rounded-[15px] text-[17px] disabled:cursor-not-allowed disabled:text-[#14102b]/50 lg:h-[58px] lg:w-[190px] lg:rounded-[17px] lg:text-[18px]",
            )}
          >
            Annuler
          </button>
          <button
            type="submit"
            disabled={!isDirty || isSubmitting}
            className={cn(
              BUTTON,
              BUTTON_YELLOW,
              FOCUS_CARD,
              "h-14 cursor-pointer text-[25px] shadow-[0_5px_0_#b87c00] disabled:cursor-not-allowed disabled:text-[#14102b]/60 lg:h-[60px] lg:flex-1 lg:text-[27px]",
            )}
          >
            {isSubmitting ? "On enregistre…" : "Enregistrer"}
          </button>
        </div>
      </div>
    </form>
  );
}

/** « J’ai déjà une image en ligne »: opens the field for its address. */
function OwnAddress({
  label,
  value,
  onChange,
  inputProps,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  inputProps: { "aria-invalid"?: boolean; "aria-describedby"?: string };
  children: ReactNode;
}) {
  const [open, setOpen] = useState(value !== "");

  return (
    <div className="mt-3 max-lg:text-center lg:mt-4">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={cn(LINK_CARD, "min-h-11 text-[14.5px] lg:text-[16.5px]")}
      >
        J’ai déjà une image en ligne
      </button>
      {open && (
        <div className="pb-3 text-left">
          <input
            type="url"
            aria-label={label}
            placeholder="https://…"
            value={value}
            onChange={(event) => onChange(event.target.value.trim())}
            {...inputProps}
            className={INPUT}
          />
          {children}
        </div>
      )}
    </div>
  );
}
