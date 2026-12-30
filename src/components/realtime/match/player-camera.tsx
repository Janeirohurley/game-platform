"use client";

import { useState, type ReactNode } from "react";
import { Track } from "livekit-client";
import {
  VideoTrack,
  isTrackReference,
  useTracks,
  type TrackReference,
} from "@livekit/components-react";

import { Pawn } from "@/components/pawn";
import { cn } from "cn";

/**
 * The camera of a player in the bubble of their label. Their pawn stays
 * behind until a first picture arrives: never a black square. Needs the
 * media room (`RoomContext`).
 */
export function PlayerCamera({
  userId,
  color,
  face,
}: {
  userId: string;
  color: string;
  /** Instead of the pawn, until a first picture arrives. */
  face?: ReactNode;
}) {
  const track = useTracks([Track.Source.Camera])
    .filter(isTrackReference)
    .find(
      ({ participant, publication }) =>
        participant.identity === `user-${userId}` && !publication.isMuted,
    );
  return (
    <span className="grid size-full place-items-center [&>*]:[grid-area:1/1]">
      {face ?? <Pawn color={color} className="h-[78%]" />}
      {track && (
        <Picture
          key={track.publication.trackSid}
          track={track}
          mirrored={track.participant.isLocal}
        />
      )}
    </span>
  );
}

function Picture({
  track,
  mirrored,
}: {
  track: TrackReference;
  mirrored: boolean;
}) {
  const [playing, setPlaying] = useState(false);

  return (
    <VideoTrack
      trackRef={track}
      onPlaying={() => setPlaying(true)}
      className={cn(
        "size-full object-cover",
        mirrored && "-scale-x-100",
        !playing && "opacity-0",
      )}
    />
  );
}
