import { Injectable } from '@nestjs/common';
import { httpUserAgent, withinMeters, type LngLat } from '@adr/shared';

export type DriveRoute = {
  distanceMeters: number;
  durationSeconds: number;
  coordinates: LngLat[];
};

type OsrmRouteResponse = {
  code?: string;
  routes?: Array<{
    distance?: number;
    duration?: number;
    geometry?: { coordinates?: number[][] };
  }>;
};

type OsrmTableResponse = {
  code?: string;
  distances?: Array<Array<number | null>>;
  durations?: Array<Array<number | null>>;
};

@Injectable()
export class GeoService {
  async drive(points: LngLat[]): Promise<DriveRoute | null> {
    if (points.length < 2) {
      return null;
    }

    const path = points.map((point) => `${point.longitude},${point.latitude}`).join(';');
    const url = `https://router.project-osrm.org/route/v1/driving/${path}?overview=full&geometries=geojson`;
    const body = await this.readJson<OsrmRouteResponse>(url);
    const route = body?.routes?.[0];
    const geometry = route?.geometry?.coordinates;

    if (!route || body?.code !== 'Ok' || !geometry?.length || route.distance === undefined || route.duration === undefined) {
      return null;
    }

    return {
      distanceMeters: Math.round(route.distance),
      durationSeconds: Math.round(route.duration),
      coordinates: geometry.flatMap((pair) =>
        pair.length >= 2 ? [{ longitude: pair[0], latitude: pair[1] }] : [],
      ),
    };
  }

  async travelTable(origin: LngLat, destinations: LngLat[]): Promise<Array<{ distanceMeters: number; durationSeconds: number } | null>> {
    if (destinations.length === 0) {
      return [];
    }

    const path = [origin, ...destinations].map((point) => `${point.longitude},${point.latitude}`).join(';');
    const url = `https://router.project-osrm.org/table/v1/driving/${path}?sources=0&annotations=duration,distance`;
    const body = await this.readJson<OsrmTableResponse>(url);
    if (body?.code !== 'Ok' || !body.distances?.[0] || !body.durations?.[0]) {
      return destinations.map(() => null);
    }

    return destinations.map((_, index) => {
      const distance = body.distances?.[0]?.[index + 1];
      const duration = body.durations?.[0]?.[index + 1];
      if (distance === null || distance === undefined || duration === null || duration === undefined) {
        return null;
      }
      return {
        distanceMeters: Math.round(distance),
        durationSeconds: Math.round(duration),
      };
    });
  }

  async geocode(query: string, near: LngLat): Promise<{ label: string; position: LngLat } | null> {
    const url = new URL('https://nominatim.openstreetmap.org/search');
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('limit', '1');
    url.searchParams.set('q', query);
    const body = await this.readJson<Array<{ display_name?: string; lat?: string; lon?: string }>>(url);
    const hit = body?.[0];
    if (!hit?.display_name || !hit.lat || !hit.lon) {
      return null;
    }

    const position = { latitude: Number(hit.lat), longitude: Number(hit.lon) };
    if (!Number.isFinite(position.latitude) || !Number.isFinite(position.longitude) || !withinMeters(near, position, 80000)) {
      return null;
    }

    return { label: hit.display_name, position };
  }

  private async readJson<T>(url: string | URL): Promise<T | null> {
    try {
      const response = await fetch(url, {
        headers: { 'User-Agent': httpUserAgent, Accept: 'application/json' },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) {
        return null;
      }
      return (await response.json()) as T;
    } catch {
      return null;
    }
  }
}
