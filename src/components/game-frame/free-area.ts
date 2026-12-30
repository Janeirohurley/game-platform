"use client";

import { createContext, useContext } from "react";
import type { PerspectiveCamera } from "three";

/** The part of the window that no zone of the frame covers, in pixels. */
export interface FreeArea {
  left: number;
  top: number;
  width: number;
  height: number;
  frameWidth: number;
  frameHeight: number;
}

export type Point = readonly [number, number, number];

export const FreeAreaContext = createContext<FreeArea | null>(null);

/** Null until the frame has been measured. */
export const useFreeArea = () => useContext(FreeAreaContext);

/**
 * Draws the scene on the whole window, but centres it in the free area. When
 * that area is narrower than `minAspect`, the camera steps back from `target`,
 * (at least by `minPull`), or sees wider without a `target` (a room whose walls are behind it).
 */
export function fitCamera(
  camera: PerspectiveCamera,
  area: FreeArea,
  target: Point | null,
  minAspect: number,
  minPull = 1,
): void {
  if (area.width < 1 || area.height < 1) return;

  const pull = Math.max(minPull, (minAspect * area.height) / area.width);
  if (target) {
    const [x, y, z] = target;
    const { position } = camera;
    const k = pull / pullOf(camera);
    position.set(
      x + (position.x - x) * k,
      y + (position.y - y) * k,
      z + (position.z - z) * k,
    );
    camera.userData.pull = pull;
  } else {
    camera.zoom = 1 / pull;
  }

  camera.setViewOffset(
    area.width,
    area.height,
    -area.left,
    -area.top,
    area.frameWidth,
    area.frameHeight,
  );
}

/** How far the camera stepped back: 1 on a wide screen. */
export function pullOf(camera: { userData: Record<string, unknown> }): number {
  return (camera.userData.pull as number | undefined) ?? 1;
}
