import type { LngLat } from "./geo.js";
import type { Household, Interest } from "./places.js";

export {
  bearingDegrees,
  haversineMeters,
  lerpAngle,
  resamplePath,
  withinMeters,
  type LngLat,
} from "./geo.js";
export {
  categoryLabels,
  discoverPlaces,
  householdLabels,
  households,
  interestLabels,
  interests,
  personalizePlaces,
  readOverpassPlaces,
  type Household,
  type Interest,
  type MappedPlace,
  type RankedPlace,
  type RankedStop,
} from "./places.js";
export { httpUserAgent, orthophoto, referenceProperty, terrain, territoryBounds } from "./reference.js";
export { frameRide, measurePath, sampleDistance, stepRide, type MeasuredPath, type Ride, type RideFrame } from "./ride.js";

export type IntelligenceMeta = {
  generationStatus: "disabled" | "unavailable" | "generated";
  providerId: string;
  modelId: string | null;
  generated: boolean;
  costUnits: number;
};

export type PublicPlace = {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  latitude: number;
  longitude: number;
  distanceMeters: number | null;
  durationSeconds: number | null;
  provider: string;
};

export type PublicStop = PublicPlace & {
  interest: Interest | null;
};

export type ExperienceView = {
  journey: import("./journey.js").JourneyScene[];
  experience: {
    id: string;
    organizationSlug: string;
    slug: string;
    title: string;
  };
  property: {
    id: string;
    title: string;
    address: string;
    neighborhood: string | null;
    city: string;
    state: string;
    condominiumName: string | null;
    latitude: number | null;
    longitude: number | null;
    locationSource: string | null;
    locationNote: string;
    sourceName: string | null;
    sourceUrl: string | null;
    sourceRef: string | null;
    priceReais: number | null;
    privateAreaSqm: number | null;
    builtAreaSqm: number | null;
    lotAreaSqm: number | null;
    bedrooms: number | null;
    suites: number | null;
    bathrooms: number | null;
    parkingSpaces: number | null;
    furnished: boolean | null;
    solarOrientation: string | null;
    ageLabel: string | null;
    condominiumFeeReais: number | null;
    propertyTaxCents: number | null;
    contactPhone: string | null;
    contactPhoneLabel: string | null;
  };
  imagery: {
    attribution: string;
    year: number;
    orthoTiles: string;
    terrainTiles: string;
    terrainMaxZoom: number;
  };
  places: PublicPlace[];
  stops: PublicStop[];
  scenes: Array<{
    type: string;
    title: string | null;
    position: number;
  }>;
  media: Array<{
    kind: string;
    url: string;
    label: string | null;
    sourceName: string;
  }>;
  intelligence: IntelligenceMeta;
};

export type RouteView = {
  provider: string;
  kind: string;
  distanceMeters: number;
  durationSeconds: number;
  coordinates: LngLat[];
};

export type ProfileView = {
  journey: import("./journey.js").JourneyScene[];
  shareToken: string;
  household: Household;
  interests: Interest[];
  commuteLabel: string | null;
  commuteLatitude: number | null;
  commuteLongitude: number | null;
  stops: PublicStop[];
  intelligence: IntelligenceMeta;
};

export { journeyScenes, type JourneyAsset, type JourneyPlace, type JourneyScene } from "./journey.js";
export type { ReconstructionManifest } from "./reconstruction.js";
