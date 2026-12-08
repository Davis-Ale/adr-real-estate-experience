import { haversineMeters, type LngLat } from "./geo.js";

export const interests = ["cafe", "school", "market", "park", "fitness", "health"] as const;

export type Interest = (typeof interests)[number];

export const households = ["solo", "couple", "family"] as const;

export type Household = (typeof households)[number];

const allowedCategories = new Set([
  "cafe",
  "restaurant",
  "fast_food",
  "bar",
  "bakery",
  "school",
  "kindergarten",
  "university",
  "college",
  "supermarket",
  "convenience",
  "mall",
  "park",
  "playground",
  "fitness_centre",
  "sports_centre",
  "pitch",
  "pharmacy",
  "clinic",
  "hospital",
]);

const interestCategories: Record<Interest, string[]> = {
  cafe: ["cafe", "restaurant", "fast_food", "bar", "bakery"],
  school: ["school", "kindergarten", "university", "college"],
  market: ["supermarket", "convenience", "mall"],
  park: ["park", "playground"],
  fitness: ["fitness_centre", "sports_centre", "pitch"],
  health: ["pharmacy", "clinic", "hospital"],
};

export const categoryLabels: Record<string, string> = {
  cafe: "Café",
  restaurant: "Restaurante",
  fast_food: "Lanche",
  bar: "Bar",
  bakery: "Padaria",
  school: "Escola",
  kindergarten: "Educação infantil",
  university: "Universidade",
  college: "Faculdade",
  supermarket: "Supermercado",
  convenience: "Conveniência",
  mall: "Shopping",
  park: "Parque",
  playground: "Playground",
  fitness_centre: "Academia",
  sports_centre: "Esporte",
  pitch: "Quadra",
  pharmacy: "Farmácia",
  clinic: "Clínica",
  hospital: "Hospital",
};

export const interestLabels: Record<Interest, string> = {
  cafe: "Comer e beber",
  school: "Escola",
  market: "Mercado",
  park: "Parque",
  fitness: "Esporte",
  health: "Saúde",
};

export const householdLabels: Record<Household, string> = {
  solo: "Sozinho",
  couple: "Casal",
  family: "Família",
};

const dayOrder: Interest[] = ["cafe", "school", "market", "health", "park", "fitness"];

export type MappedPlace = {
  provider: "openstreetmap";
  providerPlaceId: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  straightLineMeters: number;
};

type OverpassElement = {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  center?: { lat?: number; lon?: number };
  tags?: Record<string, string>;
};

export function readOverpassPlaces(payload: unknown, origin: LngLat): MappedPlace[] {
  const elements = (payload as { elements?: OverpassElement[] } | null)?.elements;
  if (!Array.isArray(elements)) {
    return [];
  }

  const places: MappedPlace[] = [];

  for (const element of elements) {
    const tags = element.tags;
    const name = tags?.name?.trim();
    const category = tags?.amenity || tags?.shop || tags?.leisure;
    const latitude = element.lat ?? element.center?.lat;
    const longitude = element.lon ?? element.center?.lon;
    if (!name || !category || !allowedCategories.has(category)) {
      continue;
    }
    if (typeof latitude !== "number" || typeof longitude !== "number" || element.id === undefined || !element.type) {
      continue;
    }
    if (tags?.landuse === "residential") {
      continue;
    }

    places.push({
      provider: "openstreetmap",
      providerPlaceId: `${element.type}/${element.id}`,
      name,
      category,
      latitude,
      longitude,
      straightLineMeters: Math.round(haversineMeters(origin, { latitude, longitude })),
    });
  }

  places.sort((left, right) => left.straightLineMeters - right.straightLineMeters);
  const seen = new Set<string>();
  return places.filter((place) => {
    if (seen.has(place.providerPlaceId)) {
      return false;
    }
    seen.add(place.providerPlaceId);
    return true;
  }).slice(0, 24);
}

export type RankedPlace = {
  id: string;
  name: string;
  category: string;
  latitude: number;
  longitude: number;
  distanceMeters: number | null;
  durationSeconds: number | null;
  straightLineMeters?: number;
};

export type RankedStop = RankedPlace & {
  interest: Interest | null;
};

function travelMeters(place: RankedPlace): number {
  return place.distanceMeters ?? place.straightLineMeters ?? Number.POSITIVE_INFINITY;
}

function weight(household: Household, interest: Interest): number {
  if (household === "family" && (interest === "school" || interest === "park")) {
    return 0.72;
  }
  if (household === "solo" && (interest === "cafe" || interest === "fitness")) {
    return 0.78;
  }
  if (household === "couple" && (interest === "cafe" || interest === "park")) {
    return 0.8;
  }
  return 1;
}

function closestForInterest(places: RankedPlace[], interest: Interest, household: Household): RankedPlace | null {
  const categories = new Set(interestCategories[interest]);
  let selected: RankedPlace | null = null;
  let best = Number.POSITIVE_INFINITY;

  for (const place of places) {
    if (!categories.has(place.category)) {
      continue;
    }
    const score = travelMeters(place) * weight(household, interest);
    if (!selected || score < best || (score === best && place.id.localeCompare(selected.id) < 0)) {
      best = score;
      selected = place;
    }
  }

  return selected;
}

export function discoverPlaces(places: RankedPlace[]): RankedStop[] {
  const stops: RankedStop[] = [];
  const used = new Set<string>();

  for (const interest of dayOrder) {
    const place = closestForInterest(places, interest, "couple");
    if (!place || used.has(place.id)) {
      continue;
    }
    used.add(place.id);
    stops.push({ ...place, interest });
  }

  for (const place of [...places].sort((a, b) => travelMeters(a) - travelMeters(b) || a.id.localeCompare(b.id))) {
    if (stops.length >= 6) break;
    if (!used.has(place.id)) { used.add(place.id); stops.push({ ...place, interest: null }); }
  }
  return stops;
}

export function personalizePlaces(
  places: RankedPlace[],
  household: Household,
  selected: Interest[],
): RankedStop[] {
  const unique = [...new Set(selected)];
  const stops: RankedStop[] = [];
  const used = new Set<string>();

  const ordered = [...dayOrder].sort((a, b) => Number(unique.includes(b)) - Number(unique.includes(a)) || weight(household, a) - weight(household, b) || dayOrder.indexOf(a) - dayOrder.indexOf(b));
  for (const interest of ordered) {
    if (!unique.includes(interest) && stops.length >= 6) {
      continue;
    }
    const place = closestForInterest(places, interest, household);
    if (!place || used.has(place.id)) {
      continue;
    }
    used.add(place.id);
    stops.push({ ...place, interest });
  }

  for (const stop of discoverPlaces(places)) {
    if (stops.length >= 6) break;
    if (!used.has(stop.id)) { used.add(stop.id); stops.push(stop); }
  }
  for (const place of [...places].sort((a, b) => travelMeters(a) - travelMeters(b) || a.id.localeCompare(b.id))) {
    if (stops.length >= 6) break;
    if (!used.has(place.id)) { used.add(place.id); stops.push({ ...place, interest: null }); }
  }
  return stops;
}
