"use client";

import {
  frameRide,
  householdLabels,
  households,
  interestLabels,
  interests,
  measurePath,
  sampleDistance,
  stepRide,
  territoryBounds,
  type ExperienceView,
  type Household,
  type Interest,
  type LngLat,
  type MeasuredPath,
  type ProfileView,
  type Ride,
  type RouteView,
} from "@adr/shared";
import Image from "next/image";
import type { GeoJSONSource } from "maplibre-gl";
import { useCallback, useEffect, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import "./experience.css";
import { Journey } from "./journey";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "";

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

export function Experience({ slug, visita, org }: { slug: string; visita?: string; org?: string }) {
  const [mapEnabled, setMapEnabled] = useState(false);
  const autoStarted = useRef<string | null>(null);
  const visited = useRef(new Set<string>());
  const autoReturn = useRef<() => void>(() => undefined);
  const [automatic, setAutomatic] = useState(true);
  const [activePlaceId, setActivePlaceId] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [mediaFailed, setMediaFailed] = useState<string | null>(null);
  const wakeRef = useRef<() => void>(() => undefined);
  const frame = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("maplibre-gl").Map | null>(null);
  const rideRef = useRef<Ride>({ distance: 0, speed: 0, bearing: 0 });
  const measuredRef = useRef<MeasuredPath>(measurePath([]));
  const pathRef = useRef<LngLat[]>([]);
  const anchorRef = useRef<LngLat | null>(null);
  const playingRef = useRef(false);
  const speedRef = useRef(70);
  const directionRef = useRef<1 | -1>(1);
  const modeRef = useRef<"approach" | "streets" | "detour" | "free">("approach");
  const followRef = useRef<(id: string) => Promise<void>>(async () => undefined);
  const [experience, setExperience] = useState<ExperienceView | null>(null);
  const scope = experience?.experience.organizationSlug ?? org;
  const endpoint = useCallback((suffix = "") => `${apiUrl}/experiences/${encodeURIComponent(slug)}${suffix}${scope ? `?org=${encodeURIComponent(scope)}` : ""}`, [slug, scope]);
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
  const [canResume, setCanResume] = useState(false);
  const [fade, setFade] = useState(false);
  const resumeRef = useRef<{ kind: "approach" | "streets"; route: RouteView; ride: Ride; playing: boolean; direction: 1 | -1; speed: number; progress: number; arrived: boolean } | null>(null);
  const requestRef = useRef(0);
  const pendingPlace = useRef<string | null>(null);
  const lastEvent = useRef("");

  useEffect(() => {
    playingRef.current = playing;
    if (!playing) rideRef.current.speed = 0;
    wakeRef.current();
  }, [playing]);
  useEffect(() => {
    speedRef.current = speed;
  }, [speed]);
  useEffect(() => {
    directionRef.current = direction;
  }, [direction]);
  useEffect(() => {
    modeRef.current = mode;
    wakeRef.current();
  }, [mode]);

  useEffect(() => {
    if (!experience) {
      return;
    }
    const key = `${experience.experience.id}:${mode}`;
    const timer = window.setTimeout(() => {
    if (lastEvent.current === key) return;
    lastEvent.current = key;
    void fetch(endpoint("/events"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        type: "scene",
        sessionId: window.sessionStorage.getItem("adr-session") ?? undefined,
        metadata: { scene: mode },
      }),
    }).catch(() => undefined);
    }, 800);
    return () => window.clearTimeout(timer);
  }, [experience, mode, endpoint]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    const apply = () => {
      if (!map.getLayer("route-line")) {
        return;
      }
      const guide = playing && mode !== "free";
      map.setPaintProperty("route-line", "line-opacity", guide ? 0 : 0.88);
      map.setPaintProperty("route-case", "line-opacity", guide ? 0 : 0.38);
      const marks = guide ? "none" : "visible";
      if (map.getLayer("places")) {
        map.setLayoutProperty("places", "visibility", marks);
      }
      if (map.getLayer("home")) {
        map.setLayoutProperty("home", "visibility", marks);
      }
    };
    apply();
    map.on("load", apply);
    return () => {
      map.off("load", apply);
    };
  }, [playing, mode, route, experience]);

  useEffect(() => {
    const sessionKey = "adr-session";
    const existing = window.sessionStorage.getItem(sessionKey);
    const sessionId = existing ?? crypto.randomUUID();
    if (!existing) {
      window.sessionStorage.setItem(sessionKey, sessionId);
    }
    const controller = new AbortController();

    async function load() {
      const response = await fetch(`${apiUrl}/experiences/${encodeURIComponent(slug)}${org ? `?org=${encodeURIComponent(org)}` : ""}`, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(await failure(response));
      }
      const body = (await response.json()) as ExperienceView;
      let nextProfile: ProfileView | null = null;
      if (visita) {
        const profileResponse = await fetch(`${apiUrl}/experiences/${encodeURIComponent(slug)}/profiles/${encodeURIComponent(visita)}?org=${encodeURIComponent(body.experience.organizationSlug)}`, {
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
      pathRef.current = [];
      measuredRef.current = measurePath([]);
      rideRef.current = { distance: 0, speed: 0, bearing: 0 };
      setExperience(body);

      setProfile(nextProfile);
      if (nextProfile) {
        setHousehold(nextProfile.household);
        setSelected(nextProfile.interests);
      }
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setPlaying(false);
      setArrived(reduce);
      void fetch(`${apiUrl}/experiences/${encodeURIComponent(slug)}/events?org=${encodeURIComponent(body.experience.organizationSlug)}`, {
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
  }, [slug, visita, org]);

  useEffect(() => {
    if (!mapEnabled || !experience || !frame.current) {
      return;
    }
    const node = frame.current;
    let map: import("maplibre-gl").Map | null = null;
    let frameId = 0;
    let lastRendered = performance.now();
    let cancelled = false;

    async function mount() {
      const maplibre = await import("maplibre-gl");
      if (cancelled || !node) {
        return;
      }
      map = new maplibre.Map({
        container: node,
        attributionControl: { compact: true },
        maxPitch: 60,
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
        frameId = 0;
        if (!map || document.hidden || modeRef.current === "free" || measuredRef.current.points.length < 2 || !playingRef.current) {
          return;
        }
        if (now - lastRendered < 1000 / 30) { frameId = requestAnimationFrame(tick); return; }
        const renderDelta = Math.min(0.1, (now - lastRendered) / 1000);
        lastRendered = now;
        const target = playingRef.current ? speedRef.current : 0;
        rideRef.current = stepRide(
          rideRef.current,
          measuredRef.current,
          renderDelta,
          target,
          directionRef.current,
          modeRef.current === "streets",
        );
        const pose = frameRide(rideRef.current, measuredRef.current, modeRef.current === "approach", anchorRef.current);
        if (pose.progress >= 0.995 && modeRef.current !== "streets" && directionRef.current === 1 && target > 0) {
          playingRef.current = false;
          setPlaying(false);
          setArrived(true);
          setProgress(1);
        }
        try {
          const alpha = 1 - Math.exp(-renderDelta * 12);
          const center = map.getCenter();
          const bearing = map.getBearing();
          const turn = ((pose.bearing - bearing + 540) % 360) - 180;
          map.jumpTo({
            center: [center.lng + (pose.center.longitude - center.lng) * alpha, center.lat + (pose.center.latitude - center.lat) * alpha],
            bearing: bearing + turn * alpha,
            pitch: map.getPitch() + (Math.min(pose.pitch, map.getMaxPitch()) - map.getPitch()) * alpha,
            zoom: map.getZoom() + (pose.zoom - map.getZoom()) * alpha,
          });
        } catch {
          return;
        }
        setProgress((current) => (Math.abs(current - pose.progress) > 0.012 ? pose.progress : current));
        if (playingRef.current && !document.hidden) frameId = requestAnimationFrame(tick);
      };
      const wake = () => {
        if (document.hidden || !playingRef.current || modeRef.current === "free" || measuredRef.current.points.length < 2) { cancelAnimationFrame(frameId); frameId = 0; return; }
        if (!frameId) { lastRendered = performance.now(); frameId = requestAnimationFrame(tick); }
      };
      wakeRef.current = wake;
      document.addEventListener("visibilitychange", wake);
      wake();
    }

    function paintRoute() {
      const source = geoJsonSource(map?.getSource("route"));
      source?.setData(line({ provider: "", kind: "", distanceMeters: 0, durationSeconds: 0, coordinates: pathRef.current }));
    }

    function paintPlaces() {
      const source = geoJsonSource(map?.getSource("places"));
      if (source && experience) {
        const stops = experience.stops;
        source.setData(points(stops.length > 0 ? stops : experience.places));
      }
    }

    mount();
    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      document.removeEventListener("visibilitychange", wakeRef.current);
      wakeRef.current = () => undefined;
      map?.remove();
      mapRef.current = null;
    };
  }, [experience, mapEnabled]);

  useEffect(() => {
    pathRef.current = route?.coordinates ?? [];
    measuredRef.current = measurePath(pathRef.current);
    wakeRef.current();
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
      if (!mapEnabled || (event.target instanceof HTMLElement && (event.target.isContentEditable || /INPUT|TEXTAREA|BUTTON|SELECT/.test(event.target.tagName)))) return;
      if (event.key === " ") {
        event.preventDefault();
        setPlaying((current) => !current);
        setArrived(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mapEnabled]);

  function rememberResume() {
    if (resumeRef.current || (modeRef.current !== "approach" && modeRef.current !== "streets") || !route) {
      return;
    }
    resumeRef.current = { kind: modeRef.current, route, ride: { ...rideRef.current }, playing: playingRef.current, direction: directionRef.current, speed: speedRef.current, progress: sampleDistance(measuredRef.current, rideRef.current.distance).progress, arrived };
    setCanResume(true);
  }

  function resumePath() {
    const saved = resumeRef.current;
    if (!saved) {
      return;
    }
    requestRef.current += 1;
    setFade(false);
    pathRef.current = saved.route.coordinates;
      measuredRef.current = measurePath(saved.route.coordinates);
      rideRef.current = { ...saved.ride };
      setRoute(saved.route);
      setRouteKind(saved.kind);
      setMode(saved.kind);
      setActiveName(null);
      setActivePlaceId(null);
      setArrived(saved.arrived);
      setDirection(saved.direction);
      setProgress(saved.progress);
      setSpeed(saved.speed);
      setPlaying(saved.playing);
      const pose = frameRide(rideRef.current, measuredRef.current, saved.kind === "approach", anchorRef.current);
      mapRef.current?.jumpTo({ center: [pose.center.longitude, pose.center.latitude], bearing: pose.bearing, pitch: Math.min(pose.pitch, mapRef.current.getMaxPitch()), zoom: pose.zoom });
      resumeRef.current = null;
      setCanResume(false);
  }

  async function followPlace(id: string) {
    const known = [...(experience?.places ?? []), ...(profile?.stops ?? [])].find((place) => place.id === id);
    const request = ++requestRef.current;
    rememberResume();
    const from = pathRef.current.length ? sampleDistance(measuredRef.current, rideRef.current.distance).point : undefined;
    playingRef.current = false;
    wakeRef.current();
    setPlaying(false);
    setFade(true);
    const response = await fetch(endpoint("/routes"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind: "detour", placeId: id, from }),
    }).catch(() => null);
    if (request !== requestRef.current) return;
    if (!response) { resumePath(); setFade(false); setNotice("Percurso indisponível"); return; }
    if (!response.ok) {
      setFade(false);
      setNotice(await failure(response));
      if (request === requestRef.current) resumePath();
      return;
    }
    const driven = (await response.json()) as RouteView;
    if (request !== requestRef.current) return;
    pathRef.current = driven.coordinates;
    measuredRef.current = measurePath(driven.coordinates);
    rideRef.current = { distance: 0, speed: 0, bearing: 0 };
    setRoute(driven);
    setRouteKind("detour");
    setMode("detour");
    setDirection(1);
    setProgress(0);
    setPlaying(true);
    setArrived(false);
    setSpeed(40);
    setActiveName(known?.name ?? null);
    setActivePlaceId(id);
    setVisitOpen(false);
    window.setTimeout(() => setFade(false), 280);
  }

  async function followCommute() {
    if (!profile?.commuteLatitude || !profile.commuteLongitude) {
      return;
    }
    rememberResume();
    setFade(true);
    const response = await fetch(endpoint("/routes"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "detour",
        to: { latitude: profile.commuteLatitude, longitude: profile.commuteLongitude },
      }),
    });
    if (!response.ok) {
      setFade(false);
      setNotice(await failure(response));
      return;
    }
    const driven = (await response.json()) as RouteView;
    pathRef.current = driven.coordinates;
    measuredRef.current = measurePath(driven.coordinates);
    rideRef.current = { distance: 0, speed: 0, bearing: 0 };
    setRoute(driven);
    setRouteKind("detour");
    setMode("detour");
    setDirection(1);
    setProgress(0);
    setPlaying(true);
    setArrived(false);
    setSpeed(40);
    setActiveName(profile.commuteLabel);
    setActivePlaceId(null);
    setVisitOpen(false);
    window.setTimeout(() => setFade(false), 280);
  }

  async function saveVisit() {
    const response = await fetch(endpoint("/profiles"), {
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
    if (scope) url.searchParams.set("org", scope);
    url.searchParams.set("visita", body.shareToken);
    window.history.replaceState(null, "", url);
  }

  async function share() {
    const url = new URL(window.location.href);
    if (scope) url.searchParams.set("org", scope);
    if (profile?.shareToken) {
      url.searchParams.set("visita", profile.shareToken);
    }
    await navigator.clipboard.writeText(url.toString());
    setNotice("Link copiado");
    void fetch(endpoint("/events"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "share", sessionId: window.sessionStorage.getItem("adr-session") ?? undefined }),
    });
  }

  async function selectPath(kind: "approach" | "streets") {
    setFade(true);
    const response = await fetch(endpoint("/routes"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind }),
    });
    if (!response.ok) {
      setFade(false);
      setNotice(await failure(response));
      return;
    }
    const driven = (await response.json()) as RouteView;
    pathRef.current = driven.coordinates;
    measuredRef.current = measurePath(driven.coordinates);
    rideRef.current = { distance: 0, speed: 0, bearing: 0 };
    setRoute(driven);
    setRouteKind(kind);
    setMode(kind);
    setDirection(1);
    setProgress(0);
    setPlaying(true);
    setArrived(false);
    setSpeed(kind === "streets" ? 40 : 70);
    setActiveName(null);
    setActivePlaceId(null);
    window.setTimeout(() => setFade(false), 320);
  }

  useEffect(() => {
    followRef.current = followPlace;
    autoReturn.current = resumePath;
    if (mapEnabled && experience && autoStarted.current !== experience.experience.id) {
      autoStarted.current = experience.experience.id;
      visited.current.clear();
      if (!pendingPlace.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        void selectPath("approach").catch(() => { setFade(false); setNotice("Percurso indisponível"); });
      }
    }
    if (mapEnabled && pendingPlace.current) {
      const id = pendingPlace.current;
      pendingPlace.current = null;
      void followPlace(id);
    }
  });

  useEffect(() => {
    if (!automatic || !mapEnabled || !experience || document.hidden || !playing || mode !== "approach" || !route || progress < 0.08 || progress > 0.85 || canResume) return;
    const stops = profile?.stops ?? experience.stops;
    const next = stops.find((stop, index) => !visited.current.has(stop.id) && progress >= 0.08 + index * 0.12);
    if (!next) return;
    visited.current.add(next.id);
    void followRef.current(next.id);
  }, [automatic, mapEnabled, experience, profile, playing, mode, route, progress, canResume]);

  useEffect(() => {
    if (!mapEnabled || !automatic || !arrived || playing || routeKind !== "detour" || !canResume) return;
    let timer = 0;
    const schedule = () => {
      window.clearTimeout(timer);
      if (!document.hidden) timer = window.setTimeout(() => autoReturn.current(), 6000);
    };
    schedule();
    document.addEventListener("visibilitychange", schedule);
    return () => { window.clearTimeout(timer); document.removeEventListener("visibilitychange", schedule); };
  }, [mapEnabled, automatic, arrived, playing, routeKind, canResume]);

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
  const activeStop = stops.find((stop) => stop.id === activePlaceId);
  const scenes = profile?.journey ?? experience.journey;
  const activeScene = scenes.find((scene) => arrived && activePlaceId ? scene.id === `place:${activePlaceId}` : arrived && routeKind !== "detour" ? scene.kind === "property" : scene.kind === "street");
  const media = activeScene?.assets.find((asset) => asset.rights === "verified" && (asset.kind === "image" || asset.kind === "video"));
  const caption =
    activeName ?? (mode === "approach" && progress > 0.84 ? (property.condominiumName ?? property.title) : null);

  return (
    <main className="stage">
      {mapEnabled ? <button className="scene-return" onClick={() => { setAutomatic(false); requestRef.current += 1; if (resumeRef.current) resumePath(); playingRef.current = false; wakeRef.current(); setPlaying(false); setMapEnabled(false); }}>Detalhes</button> : <Journey experience={experience} profile={profile} onMap={() => { setMapEnabled(true); setPlaying(false); if (!route) setMode("free"); }} onPlaceRoute={(id) => { pendingPlace.current = id; setMapEnabled(true); }} onPersonalize={() => setVisitOpen((open) => !open)} onShare={() => void share().catch(() => setNotice("Não foi possível compartilhar o link"))} />}
      <div ref={frame} className="stage-map" />
      {mapEnabled && media && mediaFailed !== media.url ? <div key={media.url} style={{position:"absolute",inset:0}}>{media.kind === "video" ? <video src={media.url} autoPlay={playing || arrived} muted playsInline style={{width:"100%",height:"100%",objectFit:"cover"}} onError={() => setMediaFailed(media.url)} /> : <Image src={media.url} alt={activeScene?.title ?? ""} unoptimized fill sizes="100vw" style={{objectFit:"cover"}} onError={() => setMediaFailed(media.url)} />}<p style={{position:"absolute",bottom:"6rem",right:"1rem",fontSize:11,background:"#121a16",padding:6}}>{media.sourceName} · {media.fidelity === "illustrative" ? "Representação ilustrativa" : "Registro documental"}</p></div> : null}
      <div className="veil" />
      <div className="cross" data-on={fade} />
      {mapEnabled ? <p className="mark">ADR <small style={{display:"block",letterSpacing:".08em",marginTop:".5rem"}}>{media && mediaFailed !== media.url ? "Experiência visual" : "Vista geográfica aérea"}</small></p> : null}
      {mapEnabled && playing && mode !== "free" && caption ? <p className="caption">{caption}</p> : null}
      {mapEnabled && arrived && !playing && routeKind === "detour" && activeName ? (
        <section className="arrival">
          <h1>{activeName}</h1>
          {activeStop ? <p>{activeStop.categoryLabel} · {metersLabel(activeStop.distanceMeters, activeStop.durationSeconds)} do condomínio</p> : null}
          {!media || mediaFailed === media.url ? <p className="note">Contexto geográfico · imagens autorizadas de visita indisponíveis.</p> : null}
          {canResume ? <button className="choice" onClick={resumePath}>Retornar ao percurso</button> : null}
        </section>
      ) : null}
      {mapEnabled && arrived && !playing && routeKind !== "detour" ? (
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
                {property.sourceName} · {property.sourceRef}
              </a>
            ) : null}
            {property.contactPhone ? (
              <>
                {" · "}
                <a href={`tel:${property.contactPhone}`}>{property.contactPhoneLabel}</a>
              </>
            ) : null}
          </p>
        </section>
      ) : null}
      {notice && !visitOpen ? <p role="status" style={{position: "absolute", zIndex: 6, right: "1rem", top: "5rem"}}>{notice}</p> : null}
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
        </aside>
      ) : null}
      {mapEnabled ? <nav className="dock">
        <button type="button" data-on={playing} onClick={() => { setAutomatic(false); setPlaying((current) => !current); setArrived(false); }}>
          {playing ? "Pausa" : "Seguir"}
        </button>
        <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>Opções</button>
        {expanded ? <>
        <button type="button" data-on={direction === -1} onClick={() => { setDirection((current) => (current === 1 ? -1 : 1)); setPlaying(true); }}>
          Inverter
        </button>
        {[40, 70, 110].map((value) => (
          <button key={value} type="button" aria-label={`${value} km/h`} data-on={speed === value} onClick={() => setSpeed(value)}>
            {value}
          </button>
        ))}
        {canResume ? (
          <button type="button" onClick={resumePath}>
            Percurso
          </button>
        ) : null}
        <button type="button" data-on={mode === "streets"} onClick={() => void selectPath("streets")}>
          Ruas
        </button>
        <button type="button" data-on={mode === "approach"} onClick={() => void selectPath("approach")}>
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
        </> : null}
      </nav> : null}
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
