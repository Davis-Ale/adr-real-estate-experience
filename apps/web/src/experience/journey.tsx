"use client";

import { CinematicPlayer } from "./cinematic-player";
import type { ExperienceView, JourneyScene, ProfileView } from "@adr/shared";
import { useEffect, useEffectEvent, useRef, useState } from "react";

export function Journey({ experience, profile, onMap, onPlaceRoute, onPersonalize, onShare }: { experience: ExperienceView; profile: ProfileView | null; onMap: () => void; onPlaceRoute: (id: string) => void; onPersonalize: () => void; onShare: () => void }) {
  const scenes = profile?.journey ?? experience.journey;
  const [current, setCurrent] = useState("street");
  const [returnTo, setReturnTo] = useState("street");
  const [mediaFailed, setMediaFailed] = useState(false);
  const detour = useRef(false);
  const scene = scenes.find((item) => item.id === current) ?? scenes[0];
  const key = `adr-journey:${experience.experience.id}`;

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
    if (cancelled) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(key) ?? "null") as { current?: string; returnTo?: string; detour?: boolean } | null;
      if (saved?.current && scenes.some((item) => item.id === saved.current)) setCurrent(saved.current);
      if (saved?.returnTo && scenes.some((item) => item.id === saved.returnTo)) setReturnTo(saved.returnTo);
      detour.current = saved?.detour === true;
    } catch { sessionStorage.removeItem(key); }
    });
    return () => { cancelled = true; };
  }, [key, scenes]);

  function select(next: JourneyScene, returning = false, automatic = false) {
    detour.current = !returning && !automatic && next.kind === "place";
    if (detour.current) setReturnTo(scene?.id ?? "street");
    const origin = detour.current ? scene?.id ?? "street" : returnTo;
    try { sessionStorage.setItem(key, JSON.stringify({ current: next.id, returnTo: origin, detour: detour.current })); } catch {}
    setCurrent(next.id);
    setMediaFailed(false);
    void fetch(`${process.env.NEXT_PUBLIC_API_URL ?? ""}/experiences/${encodeURIComponent(experience.experience.slug)}/events?org=${encodeURIComponent(experience.experience.organizationSlug)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: returning ? "journey_return" : "journey_scene", sessionId: sessionStorage.getItem("adr-session") ?? undefined, metadata: { sceneId: next.id, returnTo: origin, readiness: next.readiness } }),
    }).catch(() => undefined);
  }

  const asset = scene?.assets.find((item) => item.rights === "verified" && item.kind === "video") ?? scene?.assets.find((item) => item.rights === "verified" && item.kind === "image");

  function finishScene() {
    if (!scene || scene.kind === "property") return;
    const next = detour.current ? scenes.find((item) => item.id === returnTo) : scenes[scenes.indexOf(scene) + 1];
    if (next) select(next, detour.current, true);
  }
  const finishMissingScene = useEffectEvent(() => finishScene());
  useEffect(() => {
    if (scene?.kind !== "place" || asset || mediaFailed || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let visibleMs = 0;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (!document.hidden) visibleMs += now - previous;
      previous = now;
      if (visibleMs >= 5000) { window.clearInterval(timer); finishMissingScene(); }
    }, 250);
    return () => window.clearInterval(timer);
  }, [scene?.id, scene?.kind, asset, mediaFailed]);

  if (!scene) return null;
  const stop = (profile?.stops ?? experience.stops).find((item) => `place:${item.id}` === scene.id);
  const property = experience.property;
  return <section className="journey" data-scene={scene.id} aria-label="Jornada pelo bairro">
    <header className="journey-header"><span className="journey-brand">ADR <small>REAL ESTATE EXPERIENCE</small></span><button onClick={onShare}>Compartilhar</button></header>
    {asset && !mediaFailed ? <CinematicPlayer key={scene.id} assets={scene.assets} title={scene.title} storageKey={key + ":playback:" + scene.id} onError={() => setMediaFailed(true)} onComplete={finishScene} /> : null}
    <div className="journey-copy">
      <p className="journey-eyebrow">{String(scenes.indexOf(scene) + 1).padStart(2, "0")} · {scene.kind === "street" ? "O bairro" : scene.kind === "property" ? "Chegada" : stop?.categoryLabel ?? "Entorno"} · {property.city}</p>
      <h1>{scene.kind === "street" ? property.neighborhood ?? property.city : scene.title}</h1>
      <p>{scene.kind === "street" ? `Conheça os lugares do entorno antes de chegar ao ${property.condominiumName ?? property.title}.` : scene.kind === "place" ? `${stop?.categoryLabel ?? "Lugar do entorno"}${stop?.distanceMeters != null ? ` · ${stop.distanceMeters < 1000 ? `${stop.distanceMeters} m` : `${(stop.distanceMeters / 1000).toFixed(1)} km`}` : " · Distância indisponível"}${stop?.durationSeconds != null ? ` · ${Math.max(1, Math.round(stop.durationSeconds / 60))} min de carro` : " · Tempo de percurso indisponível"}` : property.locationNote}</p>
      {(!asset || mediaFailed) && <p className="journey-availability" role="status">{mediaFailed ? "Não foi possível carregar esta mídia." : scene.kind === "street" ? "Percurso visual em nível de rua ainda indisponível." : scene.kind === "place" ? "Interior ainda indisponível para visita visual. A jornada seguirá automaticamente." : "Imagens com autorização de uso ainda indisponíveis."}</p>}
      {scene.kind === "property" && <dl className="journey-facts">{[
        ["Área privativa", property.privateAreaSqm == null ? null : `${property.privateAreaSqm} m²`],
        ["Área construída", property.builtAreaSqm == null ? null : `${property.builtAreaSqm} m²`],
        ["Suítes", property.suites],
        ["Vagas", property.parkingSpaces],
        ["Condomínio", property.condominiumFeeReais == null ? null : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(property.condominiumFeeReais)],
        ["IPTU", property.propertyTaxCents == null ? null : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(property.propertyTaxCents / 100)],
      ].filter(([, value]) => value != null).map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>}
      <div className="journey-actions">
        {stop && <button onClick={() => onPlaceRoute(stop.id)}>Traçar desvio</button>}
        {scene.kind === "property" && <button onClick={onShare}>Compartilhar visita</button>}
        {scene.kind === "property" && property.contactPhone && <a href={`tel:${property.contactPhone}`}>Entrar em contato</a>}
        {scene.kind === "place" ? <button className="journey-primary" onClick={() => select(scenes.find((item) => item.id === returnTo) ?? scenes[0]!, true)}>Voltar à jornada</button> : <button className="journey-primary" onClick={onPersonalize}>Escolher meus interesses</button>}
        <button onClick={onMap}>Ver localização</button>
        {scene.kind !== "property" && <button onClick={() => { const next = scenes[scenes.indexOf(scene) + 1]; if (next) select(next); }}>Continuar jornada</button>}
        {scene.kind === "property" && property.sourceUrl ? <a href={property.sourceUrl} target="_blank" rel="noreferrer">Consultar anúncio e agendar visita</a> : null}
      </div>
      {scene.kind === "place" && <p className="journey-source">Fonte: {stop?.provider ?? "Catálogo do entorno"}. Distâncias a partir do condomínio; não do lote da casa.</p>}
    </div>
    <footer className="journey-footer"><div className="journey-stop-list" aria-label="Etapas da jornada">{scenes.map((item, index) => <button key={item.id} aria-current={scene.id === item.id ? "step" : undefined} onClick={() => select(item)}><small>{String(index + 1).padStart(2, "0")}</small>{item.kind === "street" ? "O bairro" : item.title}</button>)}</div><div className="journey-footnote"><span>{property.condominiumName ?? property.title}</span><span>{(profile?.intelligence ?? experience.intelligence).generated ? "Roteiro personalizado com IA" : (profile?.intelligence ?? experience.intelligence).generationStatus === "unavailable" ? "IA indisponível · Preferências preservadas" : "Personalização por preferências · IA generativa desativada"}</span></div></footer>
  </section>;
}
