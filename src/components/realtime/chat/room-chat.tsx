"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import type { Room } from "@colyseus/sdk";
import { SendHorizontal } from "lucide-react";

import { SidePanel } from "@/components/game-frame/game-frame";
import { useRoomChat } from "@/lib/realtime";
import { CHAT_MAX_CONTENT_LENGTH } from "@/lib/realtime/types";

import { cn } from "cn";

import styles from "./chat.module.css";
import { MessageList } from "./message-list";

/**
 * The chat of a table, the same for every game. It stays mounted while closed
 * to count the unread messages. Messages last as long as the table does:
 * nothing is stored.
 */
export function RoomChat({
  room,
  viewerUserId,
  faces,
  open,
  onClose,
  onUnreadChange,
}: {
  room: Room;
  viewerUserId: string;
  /** The picture of each person, by user id. */
  faces: Record<string, string>;
  open: boolean;
  onClose: () => void;
  onUnreadChange: (unread: number) => void;
}) {
  const { messages, error, send, dismissError, typingUsers, notifyTyping } =
    useRoomChat(room);
  const [draft, setDraft] = useState("");
  /** How many were sent: each one makes the plane take off. */
  const [sent, setSent] = useState(0);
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
    setSent((count) => count + 1);
  };

  return (
    <SidePanel title="Chat" onClose={onClose}>
      <MessageList messages={messages} viewerUserId={viewerUserId} faces={faces} typingUsers={typingUsers} />

      {error && (
        <button
          type="button"
          role="alert"
          onClick={dismissError}
          className={cn("shrink-0 cursor-pointer bg-[#fde8e6] px-4 py-2 text-left text-sm text-[#a51d12]", styles.refused)}
        >
          {error}
        </button>
      )}

      <form onSubmit={submit} className="flex shrink-0 gap-2 border-t-[1.5px] border-[#ece7f7] p-2.5">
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
          className="h-11 min-w-0 flex-1 rounded-full border-2 border-[#a79fc9] bg-white px-4 text-base outline-none placeholder:text-[#6b6380] focus-visible:border-[#5b3fd0] focus-visible:ring-2 focus-visible:ring-[#5b3fd0]"
        />
        <button
          type="submit"
          disabled={draft.trim().length === 0}
          aria-label="Envoyer"
          className={cn(
            "grid size-11 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-full bg-linear-to-b from-[#ffd54a] to-[#f6b71c] outline-[#5b3fd0] transition-transform focus-visible:outline-3 active:scale-90 disabled:cursor-default disabled:bg-none disabled:bg-[#ece7f7] disabled:text-[#6b6380] motion-reduce:transition-none",
            draft.trim().length > 0 && styles.ready,
          )}
        >
          <SendHorizontal key={sent} aria-hidden strokeWidth={2.4} className={cn("size-5", sent > 0 && styles.plane)} />
        </button>
      </form>
    </SidePanel>
  );
}
