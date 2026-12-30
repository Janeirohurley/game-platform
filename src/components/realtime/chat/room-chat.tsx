"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import type { Room } from "@colyseus/sdk";
import { SendHorizontal } from "lucide-react";

import { SidePanel } from "@/components/game-frame/game-frame";
import { useRoomChat } from "@/lib/realtime";
import { CHAT_MAX_CONTENT_LENGTH } from "@/lib/realtime/types";

import { MessageList } from "./message-list";

/**
 * The chat of a table, the same for every game. It stays mounted while closed
 * to count the unread messages. Messages last as long as the table does:
 * nothing is stored.
 */
export function RoomChat({
  room,
  viewerUserId,
  open,
  onClose,
  onUnreadChange,
}: {
  room: Room;
  viewerUserId: string;
  open: boolean;
  onClose: () => void;
  onUnreadChange: (unread: number) => void;
}) {
  const { messages, error, send, dismissError, typingUsers, notifyTyping } =
    useRoomChat(room);
  const [draft, setDraft] = useState("");
  const inputId = useId();

  // Opening the panel marks everything as seen, adjusted during render.
  const [seen, setSeen] = useState(0);
  if (open && seen !== messages.length) setSeen(messages.length);
  const unread = open ? 0 : Math.max(0, messages.length - seen);

  useEffect(() => onUnreadChange(unread), [unread, onUnreadChange]);

  if (!open) return null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (draft.trim().length === 0) return;
    send(draft);
    setDraft("");
  };

  return (
    <SidePanel title="Chat" onClose={onClose}>
      <MessageList messages={messages} viewerUserId={viewerUserId} />

      {typingUsers.length > 0 && (
        <p className="px-4 py-1 text-sm text-[#5d5679]" aria-live="polite">
          {typingUsers.length === 1
            ? `${typingUsers[0].name} écrit…`
            : typingUsers.length === 2
              ? `${typingUsers[0].name} et ${typingUsers[1].name} écrivent…`
              : `${typingUsers[0].name} et ${typingUsers.length - 1} autres écrivent…`}
        </p>
      )}

      {error && (
        <button
          type="button"
          role="alert"
          onClick={dismissError}
          className="cursor-pointer bg-[#fde8e6] px-4 py-2 text-left text-sm text-[#a51d12]"
        >
          {error}
        </button>
      )}

      <form onSubmit={submit} className="flex gap-2 p-2.5">
        <label htmlFor={inputId} className="sr-only">
          Ton message
        </label>
        {/* 16px at least: smaller, phones zoom on the page. */}
        <input
          id={inputId}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            notifyTyping();
          }}
          maxLength={CHAT_MAX_CONTENT_LENGTH}
          autoComplete="off"
          placeholder="Écris un message"
          className="h-11 min-w-0 flex-1 rounded-xl border-2 border-[#a79fc9] bg-white px-3 text-base outline-[#5b3fd0] placeholder:text-[#6b6380] focus-visible:outline-3"
        />
        <button
          type="submit"
          disabled={draft.trim().length === 0}
          aria-label="Envoyer"
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl bg-[#ffd54a] outline-[#5b3fd0] focus-visible:outline-3 disabled:cursor-default disabled:opacity-50"
        >
          <SendHorizontal aria-hidden strokeWidth={2.4} className="size-5" />
        </button>
      </form>
    </SidePanel>
  );
}
