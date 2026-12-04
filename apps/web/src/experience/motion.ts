import { bearingDegrees, lerpAngle, type LngLat } from "@adr/shared";

export function advanceIndex(
  index: number,
  deltaSeconds: number,
  metersPerSecond: number,
  spacingMeters: number,
  direction: 1 | -1,
  length: number,
  loop: boolean,
): number {
  if (length < 2 || metersPerSecond <= 0) {
    return index;
  }

  const span = length - 1;
  let next = index + (direction * metersPerSecond * deltaSeconds) / spacingMeters;
  if (loop) {
    next = ((next % span) + span) % span;
    return next;
  }

  return Math.min(Math.max(next, 0), span);
}

export function poseAt(
  path: LngLat[],
  index: number,
  anchor: LngLat | null,
  aerial: boolean,
  previousBearing: number,
): {
  center: LngLat;
  bearing: number;
  zoom: number;
  pitch: number;
  progress: number;
} {
  const span = Math.max(path.length - 1, 1);
  const clamped = Math.min(Math.max(index, 0), span);
  const progress = clamped / span;
  const baseIndex = Math.min(Math.floor(clamped), path.length - 1);
  const nextIndex = Math.min(baseIndex + 1, path.length - 1);
  const local = clamped - baseIndex;
  const current = path[baseIndex];
  const next = path[nextIndex];
  let center = {
    longitude: current.longitude + (next.longitude - current.longitude) * local,
    latitude: current.latitude + (next.latitude - current.latitude) * local,
  };

  if (aerial && anchor && progress > 0.84) {
    const blend = (progress - 0.84) / 0.16;
    center = {
      longitude: center.longitude + (anchor.longitude - center.longitude) * blend,
      latitude: center.latitude + (anchor.latitude - center.latitude) * blend,
    };
  }

  const target = bearingDegrees(current, nextIndex === baseIndex ? center : next);
  return {
    center,
    bearing: lerpAngle(previousBearing, Number.isFinite(target) ? target : previousBearing, 0.16),
    zoom: aerial ? 14.1 + progress * 3.7 : 17.55,
    pitch: aerial ? 52 + progress * 12 : 64,
    progress,
  };
}
