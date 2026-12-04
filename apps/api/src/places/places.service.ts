import { Injectable, Logger } from '@nestjs/common';
import { httpUserAgent, readOverpassPlaces, type LngLat, type MappedPlace } from '@adr/shared';

@Injectable()
export class PlacesService {
  private readonly logger = new Logger(PlacesService.name);

  async collect(origin: LngLat): Promise<MappedPlace[]> {
    const latitude = origin.latitude;
    const longitude = origin.longitude;
    const query = `[out:json][timeout:25];(node(around:1600,${latitude},${longitude})["name"]["amenity"];node(around:1600,${latitude},${longitude})["name"]["shop"];way(around:1800,${latitude},${longitude})["name"]["leisure"];);out center tags;`;
    const endpoints = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

    for (const endpoint of endpoints) {
      try {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: {
            'User-Agent': httpUserAgent,
            'Content-Type': 'text/plain; charset=utf-8',
            Accept: 'application/json',
          },
          body: query,
          signal: AbortSignal.timeout(8000),
        });
        const text = await response.text();
        if (!response.ok || !text.trimStart().startsWith('{')) {
          this.logger.warn(`Overpass ${endpoint} responded ${response.status}`);
          continue;
        }
        const places = readOverpassPlaces(JSON.parse(text) as unknown, origin);
        if (places.length > 0) {
          return places;
        }
      } catch (error) {
        this.logger.warn(`Overpass ${endpoint} unavailable: ${error instanceof Error ? error.message : 'unknown'}`);
      }
    }

    return [];
  }
}
