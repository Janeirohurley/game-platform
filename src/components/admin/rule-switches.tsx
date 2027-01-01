"use client";

import { useState } from "react";

import { Switch } from "@/components/ui/switch";
import { setRuleAction, setTableTalkAction } from "@/lib/admin/rule-actions";
import { TALK, TALK_NAMES, type Talk } from "@/lib/realtime/talk";
import { cn } from "cn";
import { Modal, useAdminAction } from "./modal";
import { BUTTON_MAUVE, HINT, LINES, SMALL } from "./ui";

/** Green: open. The place around it is as large as a finger. */
function Toggle({ label, open, disabled, onChange }: { label: string; open: boolean; disabled?: boolean; onChange: (open: boolean) => void }) {
  return (
    <span className="grid h-11 w-16 shrink-0 place-items-center">
      <Switch
        aria-label={label}
        checked={open}
        disabled={disabled}
        onCheckedChange={onChange}
        className="scale-[1.45] after:-inset-x-2 after:-inset-y-2 data-checked:bg-[#12a35a] data-unchecked:bg-[#c9bfe0]"
      />
    </span>
  );
}

/** One thing of the site, open or closed. `held`: closed by a larger switch. */
export function RuleSwitch({ rule, label, open, held }: { rule: string; label: string; open: boolean; held?: boolean }) {
  const { pending, run } = useAdminAction();
  return (
    <Toggle
      label={held ? `${label}, fermé pour tous les jeux` : label}
      open={(pending ? !open : open) && !held}
      disabled={pending || held}
      onChange={(next) => void run(() => setRuleAction(rule, next))}
    />
  );
}

/** The chat, the sound and the picture of one table under way. */
export function TableTalk({ table }: { table: { roomId: string; gameId: string; name: string; siteOff: Talk[]; hostOff: Talk[]; adminOff: Talk[] } }) {
  const [shown, setShown] = useState(false);
  const { pending, error, run } = useAdminAction({ inWindow: true });
  const { roomId, gameId, adminOff } = table;
  return (
    <>
      <button type="button" onClick={() => setShown(true)} className={cn(BUTTON_MAUVE, SMALL)} aria-label={`Chat, audio et vidéo de la table de ${table.name}`}>
        Chat et vidéo
      </button>
      {shown && (
        <Modal title={`Table de ${table.name}`} subtitle="Pour cette table seulement, tout de suite." onClose={() => setShown(false)}>
          <ul className={cn(LINES, "mt-3")}>
            {TALK.map((name) => {
              const mine = adminOff.includes(name);
              const held = !mine && table.siteOff.includes(name);
              return (
                <li key={name} className="flex items-center justify-between gap-3 py-1.5">
                  <span className="font-bold">
                    {TALK_NAMES[name].title}
                    {held ? (
                      <span className={cn(HINT, "block font-medium")}>Fermé dans la page Jeux</span>
                    ) : (
                      table.hostOff.includes(name) && <span className={cn(HINT, "block font-medium")}>Fermé par l’hôte de la table</span>
                    )}
                  </span>
                  <Toggle
                    label={`${TALK_NAMES[name].title} à cette table`}
                    open={!mine && !held}
                    disabled={pending || held}
                    onChange={(open) =>
                      void run(() =>
                        setTableTalkAction({ roomId, gameId, off: open ? adminOff.filter((one) => one !== name) : [...adminOff, name] }),
                      )
                    }
                  />
                </li>
              );
            })}
          </ul>
          {error && (
            <p role="alert" className="mt-3 rounded-xl bg-[#fde8e5] px-3.5 py-2.5 text-[15px] font-semibold text-[#a92318]">
              {error}
            </p>
          )}
        </Modal>
      )}
    </>
  );
}
