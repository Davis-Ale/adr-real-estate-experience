import { describe, expect, it } from "vitest";
import { frameRide, measurePath, stepRide, type Ride } from "../../../packages/shared/src/ride.ts";

function line(count: number, step: number): Array<{ latitude: number; longitude: number }> {
  return Array.from({ length: count }, (_, index) => ({
    latitude: -25.45,
    longitude: -49.34 + index * step,
  }));
}

describe("ride", () => {
  it("accelerates instead of jumping to the target speed", () => {
    const path = measurePath(line(8, 0.002));
    let ride: Ride = { distance: 0, speed: 0, bearing: 0 };
    for (let step = 0; step < 20; step += 1) {
      ride = stepRide(ride, path, 0.05, 40, 1, false);
    }
    expect(ride.speed).toBeGreaterThan(1);
    expect(ride.speed).toBeLessThan(40 / 3.6);
    expect(ride.distance).toBeGreaterThan(0);
    expect(ride.distance).toBeLessThan(path.length);
  });

  it("slows when the road turns", () => {
    const straight = measurePath(line(12, 0.001));
    const corner = measurePath([
      { latitude: -25.45, longitude: -49.34 },
      { latitude: -25.45, longitude: -49.339 },
      { latitude: -25.4492, longitude: -49.339 },
      { latitude: -25.4484, longitude: -49.339 },
    ]);
    const open = stepRide({ distance: 30, speed: 11, bearing: 90 }, straight, 0.05, 70, 1, false);
    const tight = stepRide({ distance: 85, speed: 11, bearing: 90 }, corner, 0.05, 70, 1, false);
    expect(tight.speed).toBeLessThan(open.speed);
  });

  it("stops at the end of a route that does not loop", () => {
    const path = measurePath(line(3, 0.0004));
    let ride: Ride = { distance: path.length - 0.2, speed: 8, bearing: 90 };
    ride = stepRide(ride, path, 0.05, 40, 1, false);
    expect(ride.distance).toBe(path.length);
    expect(ride.speed).toBe(0);
    const frame = frameRide(ride, path, false, null);
    expect(frame.pitch).toBeLessThan(60);
    expect(frame.progress).toBe(1);
  });
});
