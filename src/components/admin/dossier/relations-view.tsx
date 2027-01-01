import { count, signedPoints } from "@/components/wallet/wallet-shared";
import { several } from "@/lib/admin/dossier";
import { getRelations } from "@/lib/admin/dossier-queries";
import { cn } from "cn";
import { AdminIcon } from "../icons";
import s from "./dossier.module.css";
import { Amount, Avatar, Badge, IN, OUT } from "./parts";
import { tagsOf } from "./tags";
import type { View } from "./view";
import { OpenButton } from "./windows-context";

/** « Avec qui »: what each player won from or lost to this one. */
export async function RelationsView({ view }: { view: View }) {
  const { rows, site, result, gap } = await getRelations(view.account.user.id);
  const top = Math.max(1, ...rows.map(({ net }) => Math.abs(net)));
  const together = rows.reduce((sum, { net }) => sum + net, 0) + site;
  const wrong = gap !== 0 || together !== result;

  return (
    <section className={s.block}>
      <h2>Avec qui ses points circulent</h2>
      <p className={s.sub}>Le bilan des parties payantes avec chaque joueur. Touche un nom pour voir leurs parties.</p>
      <div className={s.rows}>
        {rows.map((row) => {
          const { net, won, lost, matches } = row;
          const tags = tagsOf(row);
          return (
            <OpenButton key={row.userId} name="rel" arg={row.userId} className={s.row}>
              <Avatar image={row.image} gone={row.gone} robot={row.isBot} />
              <span className={s.m}>
                <b>{row.name}</b>
                <span>
                  {matches.length
                    ? `${several(matches.length, "partie")}, ${several(won, "gagnée")}, ${several(lost, "perdue")}`
                    : "aucune partie payante"}
                </span>
                {tags.length > 0 && (
                  // The style of `.m span` would stack them.
                  <span className="mt-1 flex! flex-wrap gap-[5px]">
                    {tags.map((tag) => (
                      <Badge key={tag} tone={tag === "Même connexion" ? "yellow" : "mauve"}>
                        {tag}
                      </Badge>
                    ))}
                  </span>
                )}
              </span>
              <span className={s.bar} aria-hidden>
                {net !== 0 && (
                  <i style={{ [net > 0 ? "left" : "right"]: "50%", width: `${(48 * Math.abs(net)) / top}%`, background: net > 0 ? IN : OUT }} />
                )}
              </span>
              <span className={s.e}>
                <Amount value={net} />
              </span>
            </OpenButton>
          );
        })}
        {rows.length === 0 && <p className={s.empty}>Il n’a joué avec personne en payant.</p>}
      </div>
      {rows.length > 0 && (
        <p className={cn(s.ok, wrong && s.red)} role={wrong ? "alert" : undefined}>
          <AdminIcon name={wrong ? "warning" : "done"} className={s.ic} />
          <span>
            {wrong
              ? `Il y a un écart : ensemble ${signedPoints(together)}, mais le grand livre dit ${signedPoints(result + gap)}.`
              : `Ensemble : ${signedPoints(together)}${site ? `, avec ${count(Math.abs(site))} pris par la part du site` : ""}. C’est bien son résultat aux parties payantes finies.`}
          </span>
        </p>
      )}
      <p className={s.hint}>À quatre joueurs, le gain du gagnant est partagé entre ceux qui ont perdu. La part du site est déjà enlevée.</p>
    </section>
  );
}
