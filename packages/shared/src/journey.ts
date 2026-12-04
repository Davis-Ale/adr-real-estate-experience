export type JourneyAsset = {
  kind: "image" | "video" | "panorama" | "world";
  url: string;
  sourceName: string;
  fidelity: "documentary" | "illustrative";
};

export type JourneyPlace = {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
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
    id, kind, title, location, assets: media, readiness: media.length ? "available" : "missing",
  });
  return [
    scene("street", "street", "Percurso pelo bairro", null, streetAssets),
    ...places.map((place) => scene("place:" + place.id, "place", place.name, place, placeAssets[place.id] ?? [])),
    scene("property:" + property.id, "property", property.name, property, assets),
  ];
}
