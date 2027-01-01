import type { Metadata } from "next";

import { MailPreview } from "@/components/admin/mail-preview";
import { RuleSwitch } from "@/components/admin/rule-switches";
import { BLOCK, HINT, LINES, PageHeader, TITLE } from "@/components/admin/ui";
import { requireAdminSession } from "@/lib/admin/session";
import { mailRule, MAILS } from "@/lib/mails/kinds";
import { readClosedRules } from "@/lib/site-rules";
import { cn } from "cn";

export const metadata: Metadata = {
  title: "Mails — Administration",
};

const GROUPS = ["Compte", "Sécurité", "Points et argent", "Agents", "Parrainage"] as const;

const ALWAYS = [
  "Confirmer une adresse",
  "Changer un mot de passe oublié",
  "Se connecter avec un lien",
  "Confirmer la suppression de son compte",
  "Choisir un nouveau code secret",
];

/** Which mails leave by themselves when something happens to an account. */
export default async function AdminMailsPage() {
  await requireAdminSession();
  const closed = await readClosedRules();
  const all = Object.entries(MAILS);
  const on = all.filter(([kind]) => !closed.includes(mailRule(kind))).length;
  const summary = `${on} sur ${all.length} allumés`;
  return (
    <>
      <PageHeader title="Mails" subtitle={`Choisis quand une personne reçoit un mail. ${summary}.`} phoneSubtitle={summary} />
      {GROUPS.map((group) => (
        <section key={group} className={cn(BLOCK, "mb-4 px-4 py-3.5 lg:px-6 lg:py-5")}>
          <h2 className={TITLE}>{group}</h2>
          <ul className={cn(LINES, "mt-1.5")}>
            {all
              .filter(([, mail]) => mail.group === group)
              .map(([kind, mail]) => (
                <li key={kind} className="flex items-center gap-1 py-1.5 lg:gap-3">
                  <span className="min-w-0 flex-1 font-bold">
                    {mail.when}
                    <span className={cn(HINT, "block font-medium")}>« {mail.title} »</span>
                  </span>
                  <MailPreview kind={kind} />
                  <RuleSwitch rule={mailRule(kind)} label={`Mail : ${mail.when}`} open={!closed.includes(mailRule(kind))} />
                </li>
              ))}
          </ul>
        </section>
      ))}
      <section className={cn(BLOCK, "px-4 py-3.5 lg:px-6 lg:py-5")}>
        <h2 className={TITLE}>Toujours envoyés</h2>
        <p className={cn(HINT, "mt-1")}>Sans ces mails, une personne ne peut plus entrer ou se protéger.</p>
        <ul className={cn(LINES, "mt-1.5 font-bold")}>
          {ALWAYS.map((name) => (
            <li key={name} className="py-2.5">
              {name}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
