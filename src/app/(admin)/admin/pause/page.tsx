import type { Metadata } from "next";

import { OpenSite, PauseForm } from "@/components/admin/pause-form";
import { PageHeader } from "@/components/admin/ui";
import { formatDate } from "@/lib/admin/format";
import { requireAdminSession } from "@/lib/admin/session";
import { readPause } from "@/lib/site-pause";

export const metadata: Metadata = { title: "Mettre en pause — Administration" };

/** The site closed to everyone but the administrators, until a date. */
export default async function AdminPausePage() {
  await requireAdminSession();
  const until = await readPause();
  return (
    <>
      <PageHeader title="Mettre en pause" subtitle="Fermer le site pour un moment. L’administration reste ouverte." />
      {until && (
        <div className="mb-4 flex max-w-[640px] flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-[18px] bg-[#fff0bf] px-4 py-4 font-semibold text-[#6e4a00] lg:px-6">
          <p className="min-w-0 flex-1 basis-56">Le site est en pause jusqu’au {formatDate(until)}.</p>
          <OpenSite />
        </div>
      )}
      <PauseForm key={until?.toISOString()} until={until?.toISOString() ?? null} />
    </>
  );
}
