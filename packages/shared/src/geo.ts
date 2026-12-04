export type LngLat = {
  longitude: number;
  latitude: number;
};

export function haversineMeters(from: LngLat, to: LngLat): number {
  const earth = 6371000;
  const latitudeDelta = ((to.latitude - from.latitude) * Math.PI) / 180;
  const longitudeDelta = ((to.longitude - from.longitude) * Math.PI) / 180;
  const fromLatitude = (from.latitude * Math.PI) / 180;
  const toLatitude = (to.latitude * Math.PI) / 180;
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(fromLatitude) * Math.cos(toLatitude) * Math.sin(longitudeDelta / 2) ** 2;
  return 2 * earth * Math.asin(Math.min(1, Math.sqrt(haversine)));
}

export function bearingDegrees(from: LngLat, to: LngLat): number {
  const longitudeDelta = ((to.longitude - from.longitude) * Math.PI) / 180;
  const fromLatitude = (from.latitude * Math.PI) / 180;
  const toLatitude = (to.latitude * Math.PI) / 180;
  const y = Math.sin(longitudeDelta) * Math.cos(toLatitude);
  const x =
    Math.cos(fromLatitude) * Math.sin(toLatitude) -
    Math.sin(fromLatitude) * Math.cos(toLatitude) * Math.cos(longitudeDelta);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function lerpAngle(from: number, to: number, amount: number): number {
  const delta = (((to - from + 540) % 360) + 360) % 360 - 180;
  return (from + delta * amount + 360) % 360;
}

export function resamplePath(coordinates: LngLat[], spacingMeters: number): LngLat[] {
  if (coordinates.length === 0) {
    return [];
  }

  const sampled: LngLat[] = [coordinates[0]];
  let remainder = 0;

  for (let index = 1; index < coordinates.length; index += 1) {
    const start = coordinates[index - 1];
    const end = coordinates[index];
    const segment = haversineMeters(start, end);
    if (segment === 0) {
      continue;
    }

    let traveled = spacingMeters - remainder;
    while (traveled <= segment) {
      const ratio = traveled / segment;
      sampled.push({
        longitude: start.longitude + (end.longitude - start.longitude) * ratio,
        latitude: start.latitude + (end.latitude - start.latitude) * ratio,
      });
      traveled += spacingMeters;
    }

    remainder = spacingMeters - (traveled - segment);
  }

  const last = coordinates[coordinates.length - 1];
  const previous = sampled[sampled.length - 1];
  if (haversineMeters(previous, last) > 1) {
    sampled.push(last);
  }

  return sampled;
}

export function withinMeters(from: LngLat, to: LngLat, meters: number): boolean {
  return haversineMeters(from, to) <= meters;
}
