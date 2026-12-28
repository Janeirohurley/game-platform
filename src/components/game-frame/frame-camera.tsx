"use client";

import { useLayoutEffect } from "react";
import { useThree } from "@react-three/fiber";
import type { PerspectiveCamera } from "three";

import { fitCamera, useFreeArea, type FreeArea, type Point } from "./free-area";

function take(
  camera: PerspectiveCamera & { manual?: boolean },
  area: FreeArea,
  target: Point | null,
  minAspect: number,
  minPull?: number,
) {
  // Otherwise the canvas resets the view at every resize.
  camera.manual = true;
  fitCamera(camera, area, target, minAspect, minPull);
}

/** To put inside the `<Canvas>` of a game shown in the frame. */
export function FrameCamera({
  target,
  minAspect,
  minPull,
}: {
  /** A constant: another array would place the camera again. */
  target: Point | null;
  minAspect: number;
  /** Steps back even on a wide screen, for a bigger board. */
  minPull?: number;
}) {
  const area = useFreeArea();
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);

  useLayoutEffect(() => {
    if (area) take(camera, area, target, minAspect, minPull);
  }, [area, camera, size, target, minAspect, minPull]);

  return null;
}
