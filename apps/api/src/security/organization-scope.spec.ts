import { describe, expect, it } from 'vitest';
import { personalizePlaces, readOverpassPlaces } from '@adr/shared';
import { organizationScopeMatches } from './organization-scope.js';

describe('organization scope', () => {
  it('accepts only the same organization', () => {
    expect(organizationScopeMatches('org_a', 'org_a')).toBe(true);
    expect(organizationScopeMatches('org_a', 'org_b')).toBe(false);
    expect(organizationScopeMatches(undefined, 'org_a')).toBe(false);
  });
});

describe('public places', () => {
  const origin = { latitude: -25.4556388, longitude: -49.3379582 };

  it('keeps named public places and drops everything else', () => {
    const places = readOverpassPlaces(
      {
        elements: [
          {
            type: 'node',
            id: 1,
            lat: -25.458,
            lon: -49.338,
            tags: { name: 'Padaria da Neide', shop: 'bakery' },
          },
          {
            type: 'node',
            id: 2,
            lat: -25.46,
            lon: -49.33,
            tags: { name: 'Sem categoria' },
          },
          {
            type: 'way',
            id: 3,
            center: { lat: -25.456, lon: -49.349 },
            tags: { name: 'Parque Túlio Vargas', leisure: 'park' },
          },
          {
            type: 'way',
            id: 4,
            center: { lat: origin.latitude, lon: origin.longitude },
            tags: { name: 'Condomínio West Side II', landuse: 'residential' },
          },
        ],
      },
      origin,
    );

    expect(places.map((place) => place.name)).toEqual(['Padaria da Neide', 'Parque Túlio Vargas']);
  });

  it('personalizes only with places that were supplied', () => {
    const stops = personalizePlaces(
      [
        {
          id: 'bakery',
          name: 'Padaria da Neide',
          category: 'bakery',
          latitude: -25.458,
          longitude: -49.338,
          distanceMeters: 900,
          durationSeconds: 180,
        },
        {
          id: 'park',
          name: 'Parque Túlio Vargas',
          category: 'park',
          latitude: -25.456,
          longitude: -49.349,
          distanceMeters: 1400,
          durationSeconds: 240,
        },
      ],
      'family',
      ['cafe', 'park'],
    );

    expect(stops.map((stop) => stop.name)).toEqual(['Padaria da Neide', 'Parque Túlio Vargas']);
    expect(stops.every((stop) => stop.name !== 'Lugar imaginário')).toBe(true);
  });
});
