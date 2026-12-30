import type { ReactNode } from "react";
import { headers } from "next/headers";
import Link from "next/link";

import ArcadeShell from "@/components/arcade-shell";
import { LegalSummary } from "@/components/legal-summary";
import { isAgent } from "@/lib/agents/agents";
import { auth } from "@/lib/auth";
import { LEGAL } from "@/lib/legal";
import s from "./legal.module.css";

const PAGES = [
  { id: "terms", href: "/terms", tab: "Conditions", full: "Lire les conditions d’utilisation" },
  { id: "privacy", href: "/privacy", tab: "Confidentialité", full: "Lire la politique de confidentialité" },
] as const;

export interface LegalSection {
  id: string;
  title: string;
  content: ReactNode;
}

/** « 19 septembre 2026 » */
const longDate = (day: string) =>
  new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(day));

/** A text of src/lib/legal.ts: what still stands between [brackets] is shown in orange. */
export function Fill({ children }: { children: string }) {
  return children
    .split(/(\[[^\]]*\])/)
    .map((part, index) => (part.startsWith("[") ? <mark key={index}>{part}</mark> : part));
}

/** The address to write to; a link once it is a real one. */
export function Contact() {
  const { contact } = LEGAL;
  return /^[^[\s]+@\S+$/.test(contact) ? <a href={`mailto:${contact}`}>{contact}</a> : <Fill>{contact}</Fill>;
}

/** Names on the left, their value on the right. */
export function Facts({ rows }: { rows: [name: string, value: ReactNode][] }) {
  return (
    <dl className={s.facts}>
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** With `next dev` only, while something stands between [brackets]. */
function WorkNote() {
  const left = JSON.stringify(LEGAL).match(/\[[^\]"{]+\]/g)?.length ?? 0;
  if (process.env.NODE_ENV === "production" || left === 0) return null;
  return (
    <aside className={s.work}>
      <strong>
        Encore {left} exemple{left > 1 ? "s" : ""} à remplacer
      </strong>
      <p>
        Ils sont en orange dans les deux textes. Tout se change dans <code>src/lib/legal.ts</code>. Les joueurs ne
        voient pas ce cadre.
      </p>
    </aside>
  );
}

/** The two long texts of the site: a sheet to read, and a summary like a board. */
export default async function LegalPage({
  page,
  title,
  description,
  sections,
}: {
  page: (typeof PAGES)[number]["id"];
  title: string;
  description: string;
  sections: LegalSection[];
}) {
  const other = PAGES.find(({ id }) => id !== page)!;
  const updated = LEGAL.updated[page];
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <ArcadeShell agent={session !== null && (await isAgent(session.user.id))}>
      <div className={s.page}>
        <header className={s.header}>
          <h1>{title}</h1>
          <p>{description}</p>
          <p className={s.date}>
            Dernière mise à jour : <time dateTime={updated}>{longDate(updated)}</time>
          </p>
          <nav aria-label="Les deux textes" className={s.tabs}>
            {PAGES.map(({ id, href, tab }) => (
              <Link key={id} href={href} aria-current={id === page ? "page" : undefined}>
                {tab}
              </Link>
            ))}
          </nav>
        </header>

        <LegalSummary items={sections.map(({ id, title }) => ({ id, title }))} />

        <div className={s.reading}>
          <WorkNote />
          <article className={s.sheet}>
            {sections.map(({ id, title, content }, index) => (
              <section key={id} id={id} aria-labelledby={`${id}-titre`}>
                <h2 id={`${id}-titre`}>
                  <span>{index + 1}</span>
                  {title}
                </h2>
                {content}
              </section>
            ))}
          </article>
          <Link href={other.href} className={s.other}>
            {other.full}
          </Link>
        </div>
      </div>
    </ArcadeShell>
  );
}
