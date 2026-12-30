"use client";

import { ONLINE_VIEWS } from "@/games/online-views";

import { MatchScreen, type MatchScreenProps } from "./match-screen";

/** A table and its game. */
export function OnlineMatch(props: Omit<MatchScreenProps, "children">) {
  const View = ONLINE_VIEWS[props.gameId];

  return (
    <MatchScreen {...props}>
      {View && <View room={props.room} viewerUserId={props.viewerUserId} />}
    </MatchScreen>
  );
}
