import type { PeriodKey, Tab } from "@/lib/admin/dossier";
import type { DossierAccount, Situation } from "@/lib/admin/dossier-queries";

/** What every tab receives. */
export interface View {
  account: DossierAccount;
  situation: Situation;
  /** Read in the address. */
  tab: Tab;
  per: PeriodKey;
  du: string;
  au: string;
  type: string;
  q: string;
  parties: string;
  vie: string;
  voir: number;
  /** The address of the page, and the same with something else in it. */
  path: string;
  params: Record<string, string>;
  link: (changes: Record<string, string | number>) => string;
}
