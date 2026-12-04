"use client";

import {
  householdLabels,
  households,
  interestLabels,
  interests,
  territoryBounds,
  type ExperienceView,
  type Household,
  type Interest,
  type LngLat,
  type ProfileView,
  type RouteView,
} from "@adr/shared";
import type { GeoJSONSource } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { advanceIndex, poseAt } from "./motion";
import "maplibre-gl/dist/maplibre-gl.css";
import "./experience.css";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
const spacingMeters = 12;

function money(reais: number): string {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 0,
  }).format(reais);
}

function moneyCents(cents: number): string {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

function metersLabel(meters: number | null, seconds: number | null): string {
  if (meters === null) {
    return "";
  }
  const distance = meters >= 1000 ? `${(meters / 1000).toFixed(1)} km` : `${meters} m`;
  if (seconds === null) {
    return distance;
  }
  return `${distance} · ${Math.max(1, Math.round(seconds / 60))} min`;
}

async function failure(response: Response): Promise<string> {
  const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null;
  const message = body?.message;
  if (Array.isArray(message)) {
    return message[0] ?? "A experiência não respondeu";
  }
  return message || "A experiência não respondeu";
}

function line(route: RouteView | null) {
  return {
    type: "Feature" as const,
    geometry: {
      type: "LineString" as const,
      coordinates: route?.coordinates.map((point) => [point.longitude, point.latitude]) ?? [],
    },
    properties: {},
  };
}

export function Experience({ slug, visita }: { slug: string; visita?: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const indexRef = useRef(0);
  const bearingRef = useRef(0);
  const playingRef = useRef(false);
  const speedRef = useRef(70);
  const directionRef = useRef<1 | -1>(1);
  const modeRef = useRef<"approach" | "streets" | "detour" | "free">("approach");
  const pathRef = useRef<LngLat[]>([]);
  const anchorRef = useRef<LngLat | null>(null);
  const followRef = useRef<(id: string) => Promise<void>>(async () => undefined);
  const [experience, setExperience] = useState<ExperienceView | null>(null);
  const [profile, setProfile] = useState<ProfileView | null>(null);
  const [route, setRoute] = useState<RouteView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(70);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [mode, setMode] = useState<"approach" | "streets" | "detour" | "free">("approach");
  const [routeKind, setRouteKind] = useState<"approach" | "streets" | "detour">("approach");
  const [progress, setProgress] = useState(0);
  const [arrived, setArrived] = useState(false);
  const [visitOpen, setVisitOpen] = useState(false);
  const [household, setHousehold] = useState<Household>("couple");
  const [selected, setSelected] = useState<Interest[]>([]);
  const [commute, setCommute] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [activeName, setActiveName] = useState<string | null>(null);

  useEffect(() => {
    playingRef.current = playing;
  }, [playing]);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);
  useEffect(() => {
    directionRef.current = direction;
  }, [direction]);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  useEffect(() => {
    const sessionKey = "adr-session";
    const existing = window.sessionStorage.getItem(sessionKey);
    const sessionId = existing ?? crypto.randomUUID();
    if (!existing) {
      window.sessionStorage.setItem(sessionKey, sessionId);
    }
    const controller = new AbortController();

    async function load() {
      const response = await fetch(`${apiUrl}/experiences/${slug}`, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(await failure(response));
      }
      const body = (await response.json()) as ExperienceView;
      const approach = await fetch(`${apiUrl}/experiences/${slug}/routes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind: "approach" }),
        signal: controller.signal,
      });
      if (!approach.ok) {
        throw new Error(await failure(approach));
      }
      const driven = (await approach.json()) as RouteView;
      let nextProfile: ProfileView | null = null;
      if (visita) {
        const profileResponse = await fetch(`${apiUrl}/experiences/${slug}/profiles/${visita}`, {
          signal: controller.signal,
        });
        if (profileResponse.ok) {
          nextProfile = (await profileResponse.json()) as ProfileView;
        }
      }
      if (controller.signal.aborted) {
        return;
      }
      anchorRef.current =
        body.property.latitude !== null && body.property.longitude !== null
          ? { latitude: body.property.latitude, longitude: body.property.longitude }
          : null;
      pathRef.current = driven.coordinates;
      setExperience(body);
      setRoute(driven);
      setProfile(nextProfile);
      if (nextProfile) {
        setHousehold(nextProfile.household);
        setSelected(nextProfile.interests);
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setPlaying(!reduce);
      setArrived(reduce);
      void fetch(`${apiUrl}/experiences/${slug}/events`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "experience_open", sessionId }),
      });
    }

    load().catch((reason: unknown) => {
      if (!controller.signal.aborted) {
        setError(reason instanceof Error ? reason.message : "A experiência não respondeu");
      }
    });

    return () => controller.abort();
  }, [slug, visita]);

  useEffect(() => {
    if (!experience || !frame.current) {
      return;
    }
    const node = frame.current;
    let map: import("maplibre-gl").Map | null = null;
    let frameId = 0;
    let last = performance.now();
    let cancelled = false;

    async function mount() {
      const maplibre = await import("maplibre-gl");
      if (cancelled || !node) {
        return;
      }
      map = new maplibre.Map({
        container: node,
        attributionControl: { compact: true },
        maxPitch: 72,
        minZoom: 12,
        maxZoom: 19,
        maxBounds: [
          [territoryBounds.west, territoryBounds.south],
          [territoryBounds.east, territoryBounds.north],
        ],
        center: [
          experience?.property.longitude ?? referenceLongitude(),
          experience?.property.latitude ?? referenceLatitude(),
        ],
        zoom: 14.2,
        pitch: 52,
        bearing: 20,
        style: {
          version: 8,
          sources: {},
          layers: [{ id: "ground", type: "background", paint: { "background-color": "#17211c" } }],
          sky: {
            "sky-color": "#c9d7e6",
            "horizon-color": "#e6eee8",
            "fog-color": "#d7e2db",
            "sky-horizon-blend": 0.82,
            "horizon-fog-blend": 0.35,
            "fog-ground-blend": 0.08,
          },
        },
      });
      mapRef.current = map;
      map.dragPan.disable();
      map.scrollZoom.disable();
      map.boxZoom.disable();
      map.dragRotate.disable();
      map.keyboard.disable();
      map.touchZoomRotate.disable();
      map.doubleClickZoom.disable();

      map.on("load", () => {
        if (!map || !experience) {
          return;
        }
        const tiles = experience.imagery;
        map.addSource("ortho", {
          type: "raster",
          tiles: [tiles.orthoTiles],
          tileSize: 256,
          maxzoom: 22,
          attribution: `${tiles.attribution} · ${tiles.year}`,
        });
        map.addLayer({ id: "ortho", type: "raster", source: "ortho", paint: { "raster-opacity": 1 } });
        map.addSource("route", { type: "geojson", data: line(null) });
        map.addLayer({
          id: "route-case",
          type: "line",
          source: "route",
          paint: { "line-color": "#121a16", "line-width": 5, "line-opacity": 0.42 },
        });
        map.addLayer({
          id: "route-line",
          type: "line",
          source: "route",
          paint: { "line-color": "#f6f3ec", "line-width": 2.1, "line-opacity": 0.92 },
        });
        map.addSource("places", { type: "geojson", data: points([]) });
        map.addLayer({
          id: "places",
          type: "circle",
          source: "places",
          paint: {
            "circle-radius": 5.5,
            "circle-color": "#f6f3ec",
            "circle-stroke-width": 1,
            "circle-stroke-color": "#1b2822",
          },
        });
        const anchor = anchorRef.current;
        if (anchor) {
          map.addSource("home", {
            type: "geojson",
            data: {
              type: "Feature",
              geometry: { type: "Point", coordinates: [anchor.longitude, anchor.latitude] },
              properties: {},
            },
          });
          map.addLayer({
            id: "home",
            type: "circle",
            source: "home",
            paint: {
              "circle-radius": 7,
              "circle-color": "#d9c7a6",
              "circle-stroke-width": 1,
              "circle-stroke-color": "#f6f3ec",
            },
          });
        }
        paintRoute();
        paintPlaces();
      });

      map.on("click", "places", (event) => {
        const id = event.features?.[0]?.properties?.id;
        if (typeof id === "string") {
          void followRef.current(id);
        }
      });

      const tick = (now: number) => {
        frameId = requestAnimationFrame(tick);
        const delta = Math.min(0.05, (now - last) / 1000);
        last = now;
        if (!map || modeRef.current === "free" || !playingRef.current || pathRef.current.length < 2) {
          return;
        }
        const loop = modeRef.current !== "approach";
        indexRef.current = advanceIndex(
          indexRef.current,
          delta,
          speedRef.current / 3.6,
          spacingMeters,
          directionRef.current,
          pathRef.current.length,
          loop,
        );
        const pose = poseAt(
          pathRef.current,
          indexRef.current,
          anchorRef.current,
          modeRef.current === "approach",
          bearingRef.current,
        );
        bearingRef.current = pose.bearing;
        map.jumpTo({
          center: [pose.center.longitude, pose.center.latitude],
          bearing: pose.bearing,
          pitch: pose.pitch,
          zoom: pose.zoom,
        });
        if (pose.progress === 1 && modeRef.current === "approach" && directionRef.current === 1) {
          playingRef.current = false;
          setPlaying(false);
          setArrived(true);
          setProgress(1);
          return;
        }
        setProgress((current) => (Math.abs(current - pose.progress) > 0.012 ? pose.progress : current));
      };
      frameId = requestAnimationFrame(tick);
    }

    function paintRoute() {
      const source = geoJsonSource(map?.getSource("route"));
      source?.setData(line({ provider: "", kind: "", distanceMeters: 0, durationSeconds: 0, coordinates: pathRef.current }));
    }

    function paintPlaces() {
      const source = geoJsonSource(map?.getSource("places"));
      if (source && experience) {
        const stops = profile?.stops ?? experience.stops;
        source.setData(points(stops.length > 0 ? stops : experience.places));
      }
    }

    mount();
    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      map?.remove();
      mapRef.current = null;
    };
  }, [experience]);

  useEffect(() => {
    pathRef.current = route?.coordinates ?? [];
    geoJsonSource(mapRef.current?.getSource("route"))?.setData(line(route));
  }, [route]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !experience || !map.isStyleLoaded()) {
      return;
    }
    const source = geoJsonSource(map.getSource("places"));
    if (!source) {
      return;
    }
    const stops = profile?.stops ?? experience.stops;
    source.setData(points(stops.length > 0 ? stops : experience.places));
  }, [experience, profile]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    const enable = mode === "free";
    const handlers = [map.dragPan, map.scrollZoom, map.dragRotate, map.touchZoomRotate, map.doubleClickZoom];
    for (const handler of handlers) {
      if (enable) {
        handler.enable();
      } else {
        handler.disable();
      }
    }
  }, [mode]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === " ") {
        event.preventDefault();
        setPlaying((current) => !current);
        setArrived(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  async function followPlace(id: string) {
    const known = [...(experience?.places ?? []), ...(profile?.stops ?? [])].find((place) => place.id === id);
    const response = await fetch(`${apiUrl}/experiences/${slug}/routes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "detour", placeId: id }),
    });
    if (!response.ok) {
      setNotice(await failure(response));
      return;
    }
    const driven = (await response.json()) as RouteView;
    pathRef.current = driven.coordinates;
    indexRef.current = 0;
    setRoute(driven);
    setRouteKind("detour");
    setMode("detour");
    setPlaying(true);
    setArrived(false);
    setActiveName(known?.name ?? null);
    setVisitOpen(false);
  }

  async function followCommute() {
    if (!profile?.commuteLatitude || !profile.commuteLongitude) {
      return;
    }
    const response = await fetch(`${apiUrl}/experiences/${slug}/routes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "detour",
        to: { latitude: profile.commuteLatitude, longitude: profile.commuteLongitude },
      }),
    });
    if (!response.ok) {
      setNotice(await failure(response));
      return;
    }
    const driven = (await response.json()) as RouteView;
    pathRef.current = driven.coordinates;
    indexRef.current = 0;
    setRoute(driven);
    setRouteKind("detour");
    setMode("detour");
    setPlaying(true);
    setArrived(false);
    setActiveName(profile.commuteLabel);
    setVisitOpen(false);
  }

  async function saveVisit() {
    const response = await fetch(`${apiUrl}/experiences/${slug}/profiles`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        household,
        interests: selected,
        commuteQuery: commute.trim().length >= 3 ? commute.trim() : undefined,
      }),
    });
    if (!response.ok) {
      setNotice(await failure(response));
      return;
    }
    const body = (await response.json()) as ProfileView;
    setProfile(body);
    setNotice(null);
    const url = new URL(window.location.href);
    url.searchParams.set("visita", body.shareToken);
    window.history.replaceState(null, "", url);
  }

  async function share() {
    const url = new URL(window.location.href);
    if (profile?.shareToken) {
      url.searchParams.set("visita", profile.shareToken);
    }
    await navigator.clipboard.writeText(url.toString());
    setNotice("Link copiado");
    void fetch(`${apiUrl}/experiences/${slug}/events`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "share", sessionId: window.sessionStorage.getItem("adr-session") ?? undefined }),
    });
  }

  async function usePath(kind: "approach" | "streets") {
    const response = await fetch(`${apiUrl}/experiences/${slug}/routes`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    });
    if (!response.ok) {
      setNotice(await failure(response));
      return;
    }
    const driven = (await response.json()) as RouteView;
    pathRef.current = driven.coordinates;
    indexRef.current = 0;
    bearingRef.current = 0;
    setRoute(driven);
    setRouteKind(kind);
    setMode(kind);
    setPlaying(true);
    setArrived(kind === "approach" ? false : arrived);
    setActiveName(null);
  }

  followRef.current = followPlace;

  if (error) {
    return (
      <main className="status-screen">
        <div>
          <h1>Campo Comprido</h1>
          <p>{error}</p>
        </div>
      </main>
    );
  }

  if (!experience) {
    return (
      <main className="status-screen">
        <h1>Campo Comprido</h1>
      </main>
    );
  }

  const property = experience.property;
  const stops = profile?.stops ?? experience.stops;
  const caption = activeName
    ? activeName
    : progress < 0.22
      ? (property.neighborhood ?? property.city)
      : progress < 0.5
        ? property.city
        : progress < 0.76
          ? "Vias públicas"
          : (property.condominiumName ?? property.title);
  const showArrival = arrived || !playing;

  return (
    <main className="stage">
      <div ref={frame} className="stage-map" />
      <div className="veil" />
      <p className="mark">ADR</p>
      <p className="source">
        Ortofoto {experience.imagery.year} · {experience.imagery.attribution}
      </p>
      {playing && mode !== "free" ? <p className="caption">{caption}</p> : null}
      {showArrival ? (
        <section className="arrival">
          <h1>{property.condominiumName ?? property.title}</h1>
          <p>
            {property.neighborhood} · {property.city}/{property.state}
            {property.priceReais ? ` · ${money(property.priceReais)}` : ""}
          </p>
          <p>
            {[
              property.privateAreaSqm ? `${property.privateAreaSqm} m² privativos` : null,
              property.builtAreaSqm ? `${property.builtAreaSqm} m² construídos` : null,
              property.suites ? `${property.suites} suítes` : null,
              property.bathrooms ? `${property.bathrooms} banheiros` : null,
              property.parkingSpaces ? `${property.parkingSpaces} vagas` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p>
            {[
              property.furnished ? "Mobiliada" : null,
              property.solarOrientation ? `Sol ${property.solarOrientation.toLowerCase()}` : null,
              property.ageLabel,
              property.condominiumFeeReais ? `Condomínio ${money(property.condominiumFeeReais)}` : null,
              property.propertyTaxCents ? `IPTU ${moneyCents(property.propertyTaxCents)}` : null,
            ]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="note">{property.locationNote}</p>
          <p>
            {property.sourceUrl ? (
              <a href={property.sourceUrl} target="_blank" rel="noreferrer">
                Anúncio {property.sourceName} · ref. {property.sourceRef}
              </a>
            ) : null}
            {property.contactPhone ? (
              <>
                {" · "}
                <a href={`tel:${property.contactPhone}`}>{property.contactPhoneLabel}</a>
              </>
            ) : null}
          </p>
          {route ? (
            <p className="note">
              {routeKind === "streets" ? "Vias públicas" : routeKind === "detour" ? (activeName ?? "Deslocamento") : "Aproximação"} · {(route.distanceMeters / 1000).toFixed(1)} km ·{" "}
              {Math.max(1, Math.round(route.durationSeconds / 60))} min no percurso publicado
            </p>
          ) : null}
        </section>
      ) : null}
      {visitOpen ? (
        <aside className="visit">
          <p>Visita</p>
          <div className="choices">
            {households.map((item) => (
              <button key={item} className="choice" data-on={household === item} type="button" onClick={() => setHousehold(item)}>
                {householdLabels[item]}
              </button>
            ))}
          </div>
          <div className="choices">
            {interests.map((item) => (
              <button
                key={item}
                className="choice"
                data-on={selected.includes(item)}
                type="button"
                onClick={() =>
                  setSelected((current) => (current.includes(item) ? current.filter((entry) => entry !== item) : [...current, item]))
                }
              >
                {interestLabels[item]}
              </button>
            ))}
          </div>
          <input
            value={commute}
            placeholder="Destino do deslocamento"
            onChange={(event) => setCommute(event.target.value)}
          />
          <div className="choices">
            <button className="choice" type="button" onClick={() => void saveVisit()}>
              Aplicar
            </button>
            <button className="choice" type="button" onClick={() => void share()}>
              Enviar
            </button>
          </div>
          {profile?.commuteLabel ? (
            <p>
              <button type="button" onClick={() => void followCommute()}>
                {profile.commuteLabel}
              </button>
            </p>
          ) : null}
          <div className="stops">
            {stops.map((stop) => (
              <button key={stop.id} type="button" onClick={() => void followPlace(stop.id)}>
                {stop.name}
                <br />
                {stop.categoryLabel} · {metersLabel(stop.distanceMeters, stop.durationSeconds)}
              </button>
            ))}
          </div>
          {notice ? <p className="note">{notice}</p> : null}
          <p className="note">Estabelecimentos do OpenStreetMap. Nenhum texto foi gerado por modelo.</p>
        </aside>
      ) : null}
      <nav className="dock">
        <button type="button" data-on={playing} onClick={() => { setPlaying((current) => !current); setArrived(false); }}>
          {playing ? "Pausa" : "Seguir"}
        </button>
        <button type="button" data-on={direction === -1} onClick={() => { setDirection((current) => (current === 1 ? -1 : 1)); setPlaying(true); }}>
          Inverter
        </button>
        {[40, 70, 110].map((value) => (
          <button key={value} type="button" data-on={speed === value} onClick={() => setSpeed(value)}>
            {value}
          </button>
        ))}
        <button type="button" data-on={mode === "streets"} onClick={() => void usePath("streets")}>
          Ruas
        </button>
        <button type="button" data-on={mode === "approach"} onClick={() => void usePath("approach")}>
          Casa
        </button>
        <button
          type="button"
          data-on={mode === "free"}
          onClick={() => {
            setMode("free");
            setPlaying(false);
          }}
        >
          Livre
        </button>
        <button type="button" data-on={visitOpen} onClick={() => setVisitOpen((current) => !current)}>
          Visita
        </button>
      </nav>
    </main>
  );
}

function geoJsonSource(source: { type: string } | undefined): GeoJSONSource | null {
  if (source?.type !== "geojson") {
    return null;
  }
  return source as GeoJSONSource;
}

function points(places: Array<{ id: string; name: string; longitude: number; latitude: number }>) {
  return {
    type: "FeatureCollection" as const,
    features: places.map((place) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [place.longitude, place.latitude] },
      properties: { id: place.id, name: place.name },
    })),
  };
}

function referenceLongitude(): number {
  return -49.3379582;
}

function referenceLatitude(): number {
  return -25.4556388;
}
