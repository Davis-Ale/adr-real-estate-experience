export type JourneyAsset = {
  kind: "image" | "video" | "panorama" | "world";
  url: string;
  sourceName: string;
  sourceUrl?: string;
  licenseUrl?: string;
  fidelity: "documentary" | "illustrative";
  rights: "verified" | "unverified";
  generationId?: string;
};

export type JourneyPlace = {
  id: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
};

export type JourneyScene = {
  id: string;
  kind: "street" | "place" | "property";
  title: string;
  location: JourneyPlace | null;
  assets: JourneyAsset[];
  readiness: "available" | "missing";
};

export function journeyScenes(
  property: JourneyPlace,
  places: JourneyPlace[],
  assets: JourneyAsset[],
  streetAssets: JourneyAsset[] = [],
  placeAssets: Readonly<Record<string, JourneyAsset[]>> = {},
): JourneyScene[] {
  const scene = (id: string, kind: JourneyScene["kind"], title: string, location: JourneyPlace | null, media: JourneyAsset[]): JourneyScene => ({
    id, kind, title, location, assets: media.filter((asset) => asset.rights === "verified" && (asset.kind === "image" || asset.kind === "video")), readiness: media.some((asset) => asset.rights === "verified" && (asset.kind === "image" || asset.kind === "video")) ? "available" : "missing",
  });
  return [
    scene("street", "street", "Percurso pelo bairro", null, streetAssets),
    ...places.map((place) => scene("place:" + place.id, "place", place.name, place, placeAssets[place.id] ?? [])),
    scene("property:" + property.id, "property", property.name, property, assets),
  ];
}
