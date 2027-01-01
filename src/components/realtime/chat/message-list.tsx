"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { ArrowDown } from "lucide-react";

import { Face } from "@/components/profile/profile-shared";
import type { RoomChatMessage } from "@/lib/realtime/types";
import type { TypingUser } from "@/lib/realtime/use-room-chat";
import { cn } from "cn";

import styles from "./chat.module.css";

interface MessageListProps {
  messages: RoomChatMessage[];
  viewerUserId: string;
  faces: Record<string, string>;
  typingUsers: TypingUser[];
}

/** Distinct, readable hue per speaker, derived from the user id. */
function nameColor(userId: string): string {
  let hash = 0;
  for (let index = 0; index < userId.length; index++) {
    hash = (hash * 31 + userId.charCodeAt(index)) % 360;
  }
  return `hsl(${hash} 70% 32%)`;
}

const time = new Intl.DateTimeFormat("fr-FR", {
  hour: "2-digit",
  minute: "2-digit",
});

/** Messages of one person sent close together share one name and one picture. */
const GROUP_MS = 5 * 60_000;

/**
 * The message list, newest at the bottom.
 *
 * It follows new messages only while the reader is already at the
 * bottom: someone scrolled up reading older messages is never yanked
 * back down. Content is rendered as text — never as HTML.
 */
export function MessageList({ messages, viewerUserId, faces, typingUsers }: MessageListProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const glide = useRef<Animation>(null);
  /** Those already there when the panel opens do not make an entrance. */
  const [old] = useState(() => messages.at(-1)?.sequence ?? 0);
  const [typing, typingLeft] = useLeaving(typingUsers, messages.length);
  const [pinned, setPinned] = useState(true);

  // Track whether the reader is at the bottom, with a small tolerance.
  useEffect(() => {
    const node = scroller.current;
    if (!node) return;

    const onScroll = () => {
      // The glide moves the messages, not the reader.
      if (glide.current?.playState === "running") return;
      const distance =
        node.scrollHeight - node.scrollTop - node.clientHeight;
      setPinned(distance < 40);
    };

    node.addEventListener("scroll", onScroll, { passive: true });
    return () => node.removeEventListener("scroll", onScroll);
  }, []);

  useLayoutEffect(() => {
    const node = scroller.current;
    if (!node || !pinned) return;
    const follow = () => {
      node.scrollTop = node.scrollHeight;
    };
    glide.current?.cancel();
    const before = node.scrollTop;
    follow();
    const moved = node.scrollTop - before;
    // The list makes room for what comes in, instead of jumping.
    if (moved && before && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      glide.current = content.current!.animate(
        [{ transform: `translateY(${moved}px)` }, { transform: "none" }],
        { duration: 280, easing: "cubic-bezier(0.2, 0.9, 0.3, 1)" },
      );
    }
    // A phone that turns, a keyboard that opens: the last message stays seen.
    const resized = new ResizeObserver(follow);
    resized.observe(node);
    return () => resized.disconnect();
  }, [messages, pinned, typing]);

  return (
    <div className="relative min-h-0 flex-1">
      <div
        ref={scroller}
        role="log"
        aria-live="polite"
        aria-label="Messages de la partie"
        className={cn(styles.list, "h-full overflow-x-clip overflow-y-auto overscroll-contain")}
      >
        <div ref={content} className="flex min-h-full flex-col px-3 pb-3">
        {messages.length === 0 ? (
          <div className="m-auto flex flex-col items-center px-3 pt-3 text-center">
            <p className="font-(family-name:--font-lilita) text-[22px] leading-tight">Dis bonjour !</p>
            <p className="mt-1 text-[15px] leading-5 text-[#6b6380]">
              Les messages s’effacent quand la table ferme.
            </p>
          </div>
        ) : (
          messages.map((message, index) => {
            const mine = message.userId === viewerUserId;
            const fresh = message.sequence > old;
            const before = messages[index - 1];
            const first =
              before?.userId !== message.userId ||
              message.createdAt - before.createdAt > GROUP_MS;

            return (
              <div
                key={message.id}
                className={cn(
                  "flex flex-col",
                  first ? "mt-3" : "mt-1",
                  mine ? "items-end pl-9" : "relative items-start pr-5 pl-9",
                )}
              >
                {first && !mine && (
                  <Face src={faces[message.userId] ?? null} className={cn("absolute top-0 left-0 size-7 bg-[#33207a]", fresh && styles.face)} />
                )}
                <p className={first ? cn("mb-1 max-w-full truncate text-sm leading-4", fresh && styles.name) : "sr-only"}>
                  <span
                    className="font-bold"
                    style={mine ? undefined : { color: nameColor(message.userId) }}
                  >
                    {mine ? "Toi" : message.username}
                  </span>
                  <span className="ml-1.5 text-xs tabular-nums text-[#6b6380]">
                    {time.format(new Date(message.createdAt))}
                  </span>
                </p>
                {/* Plain text: user content is never injected as HTML. */}
                <p
                  className={cn(
                    "max-w-full rounded-[18px] px-3 py-1.5 text-[15px] leading-5 wrap-anywhere",
                    mine ? "bg-[#ffd54a]" : "bg-[#ece7f7]",
                    first && (mine ? "rounded-tr-md" : "rounded-tl-md"),
                    fresh && (mine ? styles.mine : styles.theirs),
                  )}
                >
                  {message.content}
                </p>
              </div>
            );
          })
        )}
          {typing.length > 0 && (
            <TypingBubble
              users={typing}
              faces={faces}
              leaving={typingUsers.length === 0}
              onLeft={typingLeft}
            />
          )}
        </div>
      </div>

      {!pinned && messages.length > 0 && (
        <button
          type="button"
          aria-label="Aller au dernier message"
          onClick={() => setPinned(true)}
          className="absolute right-2 bottom-2 grid size-11 cursor-pointer place-items-center rounded-full bg-[#14102b] text-white shadow-lg outline-[#5b3fd0] focus-visible:outline-3 focus-visible:outline-offset-2"
        >
          <ArrowDown aria-hidden strokeWidth={2.4} className="size-5" />
        </button>
      )}
    </div>
  );
}

/** Those who type, kept a moment after they stop: time for the dots to leave. */
function useLeaving(typingUsers: TypingUser[], count: number) {
  const [kept, setKept] = useState({ users: typingUsers, count });
  if (typingUsers.length > 0) {
    if (kept.users !== typingUsers || kept.count !== count) setKept({ users: typingUsers, count });
  } else if (kept.users.length > 0 && kept.count !== count) {
    // Their message is there: it replaces the dots at once.
    setKept({ users: typingUsers, count });
  }
  return [kept.users, () => setKept({ users: [], count })] as const;
}

/** The three dots, next to the faces of those who type. */
function TypingBubble({
  users,
  faces,
  leaving,
  onLeft,
}: {
  users: TypingUser[];
  faces: Record<string, string>;
  leaving: boolean;
  onLeft: () => void;
}) {
  const names =
    users.length === 1
      ? `${users[0].name} écrit…`
      : users.length === 2
        ? `${users[0].name} et ${users[1].name} écrivent…`
        : `${users[0].name} et ${users.length - 1} autres écrivent…`;

  return (
    <div
      className={cn("mt-3 flex max-w-full items-center gap-2 self-start", styles.typing, leaving && styles.leaving)}
      onAnimationEnd={(event) => {
        if (leaving && event.target === event.currentTarget) onLeft();
      }}
    >
      <span className="flex shrink-0 -space-x-3">
        {users.slice(0, 3).map(({ userId }) => (
          <Face key={userId} src={faces[userId] ?? null} className="size-7 bg-[#33207a] ring-2 ring-[#fffdf7]" />
        ))}
      </span>
      <span aria-hidden className="flex h-8 shrink-0 items-center gap-1 rounded-[18px] rounded-bl-md bg-[#ece7f7] px-3">
        <i />
        <i />
        <i />
      </span>
      <span className="truncate text-sm text-[#5d5679]">{names}</span>
    </div>
  );
}
