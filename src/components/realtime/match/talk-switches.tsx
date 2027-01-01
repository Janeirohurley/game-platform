"use client";

import { Switch } from "@/components/ui/switch";
import { TALK, TALK_NAMES, type Talk } from "@/lib/realtime/talk";
import type { LobbySnapshot } from "@/lib/realtime/types";

/** The host decides what can be said at their own table, before and during the match. */
export function TalkSwitches({
  lobby,
  editable,
  onChange,
}: {
  lobby: LobbySnapshot;
  editable: boolean;
  onChange: (name: Talk, open: boolean) => void;
}) {
  const { siteOff, hostOff } = lobby;
  return (
    <fieldset className="text-left text-[#14102b]">
      <legend className="mb-1 font-semibold">Se parler à cette table</legend>
      {TALK.map((name) => {
        const held = siteOff.includes(name);
        const open = !held && !hostOff.includes(name);
        return (
          <label key={name} className="flex min-h-11 items-center justify-between gap-3 not-has-data-disabled:cursor-pointer">
            <span>
              {TALK_NAMES[name].title}
              {held && <span className="block text-sm text-[#6b6380]">Fermé par le système</span>}
            </span>
            <Switch
              checked={open}
              disabled={!editable || held}
              onCheckedChange={(next) => onChange(name, next)}
              className="mr-2 scale-[1.45] data-checked:bg-[#12a35a] data-unchecked:bg-[#c9bfe0]"
            />
          </label>
        );
      })}
    </fieldset>
  );
}
