import { writeAuditLog } from "@/lib/admin/audit";
import { requireAdminSession } from "@/lib/admin/session";
import { BackupError, callBackup } from "@/lib/backup/client";

// Outside /admin on purpose: proxy.ts would cut a large file.
const LONG = 30 * 60_000;

/** A copy leaves closed: without the key, nobody reads it. */
export async function GET(request: Request) {
  const session = await requireAdminSession();
  const name = new URL(request.url).searchParams.get("name") ?? "";
  const actor = { id: session.user.id, email: session.user.email };
  try {
    const file = await callBackup(`/file?name=${encodeURIComponent(name)}`, { ms: LONG });
    await writeAuditLog({ action: "backup.download", actor, status: "ok", details: { copy: name } });
    return new Response(file.body, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": file.headers.get("content-length") ?? "",
        // The program only knows names made of letters, digits, `_`, `-` and `.`.
        "Content-Disposition": `attachment; filename="${name}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof BackupError ? error.message : "Le téléchargement n’a pas marché.";
    await writeAuditLog({ action: "backup.download", actor, status: "error", errorMessage: message, details: {} });
    return new Response(message, { status: 502, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  }
}

export async function POST(request: Request) {
  const session = await requireAdminSession();
  const actor = { id: session.user.id, email: session.user.email };
  try {
    if (!request.body) throw new BackupError("Choisis un fichier.");
    const answer = await callBackup("/import", { method: "POST", body: request.body, ms: LONG });
    const { name } = (await answer.json()) as { name: string };
    await writeAuditLog({ action: "backup.import", actor, status: "ok", details: { copy: name } });
    return Response.json({ ok: true, message: "Le fichier est importé. Il est dans la liste, à sa date." });
  } catch (error) {
    const message = error instanceof BackupError ? error.message : "L’import n’a pas marché.";
    await writeAuditLog({ action: "backup.import", actor, status: "error", errorMessage: message });
    return Response.json({ ok: false, message });
  }
}
