import { bearingDegrees, haversineMeters, type LngLat } from "./geo.js";

export type MeasuredPath = {
  points: LngLat[];
  distance: number[];
  bearing: number[];
  length: number;
};

export type Ride = {
  distance: number;
  speed: number;
  bearing: number;
};

export type RideFrame = {
  center: LngLat;
  bearing: number;
  zoom: number;
  pitch: number;
  progress: number;
  speed: number;
};

export function measurePath(path: LngLat[]): MeasuredPath {
  if (path.length === 0) {
    return { points: [], distance: [], bearing: [], length: 0 };
  }
  const distance = [0];
  const bearing: number[] = [];
  for (let index = 1; index < path.length; index += 1) {
    const previous = path[index - 1];
    const current = path[index];
    distance.push(distance[index - 1] + haversineMeters(previous, current));
    bearing.push(bearingDegrees(previous, current));
  }
  bearing.push(bearing[bearing.length - 1] ?? 0);
  return { points: path, distance, bearing, length: distance[distance.length - 1] ?? 0 };
}

export function sampleDistance(path: MeasuredPath, distance: number): { point: LngLat; bearing: number; progress: number } {
  const first = path.points[0];
  if (!first || path.length <= 0) {
    return { point: first ?? { latitude: 0, longitude: 0 }, bearing: 0, progress: 0 };
  }
  const clamped = Math.min(Math.max(distance, 0), path.length);
  let index = 0;
  while (index < path.distance.length - 2 && path.distance[index + 1] < clamped) {
    index += 1;
  }
  const start = path.distance[index] ?? 0;
  const end = path.distance[index + 1] ?? start;
  const span = end - start;
  const ratio = span > 0 ? (clamped - start) / span : 0;
  const from = path.points[index];
  const to = path.points[Math.min(index + 1, path.points.length - 1)];
  return {
    point: {
      longitude: from.longitude + (to.longitude - from.longitude) * ratio,
      latitude: from.latitude + (to.latitude - from.latitude) * ratio,
    },
    bearing: path.bearing[index] ?? 0,
    progress: clamped / path.length,
  };
}

export function stepRide(
  ride: Ride,
  path: MeasuredPath,
  deltaSeconds: number,
  targetKmh: number,
  direction: 1 | -1,
  loop: boolean,
): Ride {
  const dt = Math.min(Math.max(deltaSeconds, 0), 0.05);
  if (path.length < 1 || path.points.length < 2) {
    return ride;
  }
  const target = Math.max(targetKmh, 0) / 3.6;
  const here = sampleDistance(path, ride.distance);
  const ahead = sampleDistance(path, ride.distance + direction * 40);
  const turn = Math.abs(angleDelta(here.bearing, ahead.bearing));
  const curveCap = target * Math.min(1, 16 / Math.max(turn, 8));
  const desired = target === 0 ? 0 : Math.max(2, Math.min(target, curveCap));
  const rate = desired >= ride.speed ? 1.7 : 3.4;
  const speed = moveToward(ride.speed, desired, rate * dt);
  const next = ride.distance + direction * speed * dt;
  let distance = next;
  let stopped = false;
  if (loop) {
    distance = ((next % path.length) + path.length) % path.length;
  } else if (next >= path.length || next <= 0) {
    distance = Math.min(Math.max(next, 0), path.length);
    stopped = true;
  }
  const sample = sampleDistance(path, distance);
  return {
    distance,
    speed: stopped ? 0 : speed,
    bearing: turnToward(ride.bearing, sample.bearing, 48 * dt),
  };
}

export function frameRide(ride: Ride, path: MeasuredPath, aerial: boolean, anchor: LngLat | null): RideFrame {
  const progress = path.length > 0 ? ride.distance / path.length : 0;
  const ahead = sampleDistance(path, ride.distance + (aerial ? 18 : 34));
  let center = ahead.point;
  if (aerial && anchor && progress > 0.86) {
    const blend = Math.min(1, (progress - 0.86) / 0.14);
    center = {
      longitude: center.longitude + (anchor.longitude - center.longitude) * blend,
      latitude: center.latitude + (anchor.latitude - center.latitude) * blend,
    };
  }
  return {
    center,
    bearing: ride.bearing,
    zoom: aerial ? 14.5 + progress * 2.7 : 17.15,
    pitch: aerial ? 48 + progress * 6 : 54,
    progress,
    speed: ride.speed,
  };
}

function moveToward(current: number, target: number, maxStep: number): number {
  const delta = target - current;
  if (Math.abs(delta) <= maxStep) {
    return target;
  }
  return current + Math.sign(delta) * maxStep;
}

function angleDelta(from: number, to: number): number {
  return ((to - from + 540) % 360 + 360) % 360 - 180;
}

function turnToward(from: number, to: number, maxDegrees: number): number {
  const delta = angleDelta(from, to);
  const step = Math.max(-maxDegrees, Math.min(maxDegrees, delta));
  return (from + step + 360) % 360;
}
