"use client";

import Image from "next/image";
import type { JourneyAsset } from "@adr/shared";
import { useEffect, useEffectEvent, useRef, useState } from "react";

type Checkpoint = { version: 1; url: string; index: number; time: number; playing: boolean };

export function CinematicPlayer({ assets, title, storageKey, onComplete, onError }: { assets: JourneyAsset[]; title: string; storageKey: string; onComplete: () => void; onError: () => void }) {
  const playable = assets.filter((item) => item.rights === "verified" && (item.kind === "video" || item.kind === "image"));
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [restored, setRestored] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const position = useRef(0);
  const intent = useRef(false);
  const asset = playable[index];

  function save() {
    if (!asset || !restored) return;
    const checkpoint: Checkpoint = { version: 1, url: asset.url, index, time: position.current, playing: intent.current };
    try { sessionStorage.setItem(storageKey, JSON.stringify(checkpoint)); } catch {}
  }

  function complete() {
    if (document.hidden || !intent.current) return;
    position.current = 0;
    setReady(false);
    if (index + 1 < playable.length) setIndex(index + 1);
    else {
      intent.current = false;
      setPlaying(false);
      try { sessionStorage.removeItem(storageKey); } catch {}
      onComplete();
    }
  }

  const saveFromEffect = useEffectEvent(() => save());
  const completeFromEffect = useEffectEvent(() => complete());

  const restore = useEffectEvent(() => {
    let saved: Checkpoint | null = null;
    try { saved = JSON.parse(sessionStorage.getItem(storageKey) ?? "null") as Checkpoint | null; } catch {}
    const valid = saved?.version === 1 && Number.isInteger(saved.index) && saved.index >= 0 && saved.index < playable.length && playable[saved.index]?.url === saved.url && Number.isFinite(saved.time) && saved.time >= 0 && typeof saved.playing === "boolean";
    if (valid && saved) {
      setIndex(saved.index);
      position.current = saved.time;
    }
    intent.current = !window.matchMedia("(prefers-reduced-motion: reduce)").matches && (!valid || saved?.playing === true);
    setPlaying(intent.current);
    setRestored(true);
  });

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => { if (!cancelled) restore(); });
    const visibility = () => {
      if (document.hidden) video.current?.pause();
      else if (intent.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) void video.current?.play().catch(() => undefined);
    };
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reduce = () => {
      if (!motion.matches) return;
      intent.current = false;
      video.current?.pause();
      setPlaying(false);
    };
    document.addEventListener("visibilitychange", visibility);
    motion.addEventListener("change", reduce);
    return () => { cancelled = true; saveFromEffect(); document.removeEventListener("visibilitychange", visibility); motion.removeEventListener("change", reduce); };
  }, [storageKey]);

  useEffect(() => {
    if (!restored || !ready) return;
    if (asset?.kind === "video") {
      if (playing && !document.hidden) void video.current?.play().catch(() => { intent.current = false; setPlaying(false); });
      else video.current?.pause();
      return;
    }
    if (asset?.kind !== "image" || !playing) return;
    let previous = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (!document.hidden) position.current += (now - previous) / 1000;
      previous = now;
      saveFromEffect();
      if (position.current >= 8) completeFromEffect();
    }, 250);
    return () => window.clearInterval(timer);
  }, [asset?.url, asset?.kind, playing, ready, restored]);

  function toggle() {
    intent.current = !playing;
    setPlaying(!playing);
    save();
  }

  if (!asset || !restored) return null;
  return <div className="journey-media" data-playing={playing}>
    <div className="cinematic-shot" key={asset.url}>
      {asset.kind === "video" ? <video ref={video} src={asset.url} muted playsInline preload="auto" onLoadedMetadata={() => {
        const player = video.current;
        if (player && Number.isFinite(player.duration)) player.currentTime = Math.min(position.current, Math.max(0, player.duration - 0.05));
        setReady(true);
      }} onTimeUpdate={() => { position.current = video.current?.currentTime ?? 0; save(); }} onEnded={() => complete()} onError={onError} aria-label={title} /> : <Image unoptimized fill sizes="100vw" src={asset.url} alt={title} onLoad={() => setReady(true)} onError={onError} />}
    </div>
    <div className="cinematic-shade" />
    <div className="cinematic-controls"><button onClick={toggle} aria-pressed={!playing}>{playing ? "Pausar visita" : "Reproduzir visita"}</button><span>{index + 1} / {playable.length}</span></div>
    <p>{asset.sourceUrl ? <a href={asset.sourceUrl} target="_blank" rel="noreferrer">{asset.sourceName}</a> : asset.sourceName} · {asset.generationId ? "Visualização gerada por IA · Ilustrativa" : asset.fidelity === "illustrative" ? "Conteúdo ilustrativo" : "Registro documental"}</p>
  </div>;
}
