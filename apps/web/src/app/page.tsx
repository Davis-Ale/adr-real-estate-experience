"use client";

import { useEffect, useState } from "react";

type Stop = { title: string; subtitle: string; latitude: number; longitude: number; kind: "drive" | "visit" };
const stops: Stop[] = [
  { title: "Saindo do imóvel", subtitle: "Batel · início do percurso", latitude: -25.4425, longitude: -49.286, kind: "drive" },
  { title: "Pelas ruas do Batel", subtitle: "Observe a vizinhança no seu ritmo", latitude: -25.443, longitude: -49.285, kind: "drive" },
  { title: "Praça do Japão", subtitle: "Parada para conhecer a região", latitude: -25.445, longitude: -49.288, kind: "visit" },
  { title: "Seguindo pelo bairro", subtitle: "Mais um trecho do percurso", latitude: -25.442, longitude: -49.283, kind: "drive" },
  { title: "Pátio Batel", subtitle: "Parada para explorar o entorno", latitude: -25.443, longitude: -49.29, kind: "visit" },
];
const duration = 18000;

export default function Home() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [speed, setSpeed] = useState(1);
  const current = stops[index];

  useEffect(() => {
    if (!playing) return;
    let previous = 0;
    let frame = 0;
    const tick = (time: number) => {
      if (previous) setProgress((p) => Math.min(100, p + ((time - previous) / duration) * 100 * speed));
      previous = time;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, index]);

  useEffect(() => {
    if (progress < 100) return;
    if (index === stops.length - 1) { setPlaying(false); return; }
    setIndex((i) => i + 1);
    setProgress(0);
    if (stops[index + 1].kind === "visit") setPlaying(false);
  }, [progress, index]);

  const move = (next: number) => {
    setIndex(Math.max(0, Math.min(stops.length - 1, next)));
    setProgress(0);
    setPlaying(false);
  };
  const mapsUrl = `https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${current.latitude},${current.longitude}`;

  return (
    <main className="min-h-screen bg-[#080f1d] text-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 px-6 py-5 md:px-12">
        <div className="text-xl font-bold tracking-wide">ADR <span className="ml-2 inline-block border-l border-white/30 pl-3 align-middle text-xs font-normal leading-4">Real Estate<br />Experience</span></div>
        <span className="rounded-full border border-white/20 px-4 py-2 text-xs text-white/70">Protótipo de navegação · Curitiba</span>
      </header>
      <section className="mx-auto max-w-6xl px-5 py-10 md:px-12">
        <p className="mb-3 text-sm uppercase tracking-[.25em] text-sky-300">Experimente a vizinhança</p>
        <h1 className="max-w-3xl text-4xl font-semibold leading-tight md:text-6xl">Descubra como seria viver no Batel.</h1>
        <p className="mt-4 max-w-2xl text-white/60">Uma prévia navegável do ritmo da experiência: percursos lentos, paradas reais e controle nas suas mãos.</p>
        <div className="relative mt-8 overflow-hidden rounded-3xl border border-white/15 bg-[#17283b]">
          <div className="relative flex min-h-[390px] flex-col justify-between p-6 md:min-h-[520px] md:p-10" style={{background: current.kind === "drive" ? "radial-gradient(ellipse at 50% 110%,#506a76 0%,#203d55 40%,#0e2036 85%)" : "radial-gradient(ellipse at 50% 95%,#47645b 0%,#23434a 50%,#0d2435 100%)"}}>
            <div className="absolute inset-0 overflow-hidden opacity-70" aria-hidden="true">
              <div className="absolute left-1/2 top-[22%] h-[78%] w-[150%] -translate-x-1/2" style={{background: "linear-gradient(90deg,transparent 0%,#152d32 15%,transparent 16%,transparent 82%,#152d32 84%,transparent 100%)",transform: `translateX(calc(-50% - ${progress * 0.12}%))`}} />
              <div className="absolute bottom-0 left-1/2 h-[65%] w-[75%] -translate-x-1/2" style={{clipPath:"polygon(45% 0,55% 0,100% 100%,0 100%)",background:"linear-gradient(#354858,#131b2a)"}} />
              {current.kind === "drive" && <div className="absolute bottom-0 left-1/2 h-16 w-[85%] -translate-x-1/2 rounded-t-[90%] border-t-4 border-white/20 bg-[#0c1524]" />}
            </div>
            <div className="relative z-10 flex justify-between gap-4">
              <span className="rounded-full bg-black/45 px-4 py-2 text-sm backdrop-blur-md">{current.kind === "drive" ? "Percurso · visão de rua" : "Parada · explorar local"}</span>
              <span className="rounded-full bg-black/45 px-4 py-2 text-sm backdrop-blur-md">{index + 1} / {stops.length}</span>
            </div>
            <div className="relative z-10 max-w-xl">
              <h2 className="text-3xl font-semibold md:text-5xl">{current.title}</h2>
              <p className="mt-3 text-lg text-white/80">{current.subtitle}</p>
              <p className="mt-5 max-w-lg text-sm text-white/65">Esta visualização é ilustrativa. Para ver a rua real, abra a vista de rua no Google Maps.</p>
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer" className="mt-5 inline-flex rounded-full bg-white px-5 py-3 font-semibold text-slate-900">Ver rua real ↗</a>
            </div>
          </div>
          <div className="border-t border-white/10 bg-[#0d192a] p-5 md:p-7">
            <div className="mb-4 h-1.5 overflow-hidden rounded-full bg-white/15"><div className="h-full rounded-full bg-sky-400" style={{width:`${progress}%`}} /></div>
            <div className="flex flex-wrap items-center gap-3">
              <button onClick={() => move(index - 1)} disabled={index === 0} className="rounded-full border border-white/25 px-5 py-3 disabled:opacity-30">Anterior</button>
              <button onClick={() => { if (progress >= 100) setProgress(0); setPlaying(!playing); }} className="rounded-full bg-white px-7 py-3 font-semibold text-slate-900">{playing ? "Pausar" : "Continuar passeio"}</button>
              <button onClick={() => move(index + 1)} disabled={index === stops.length - 1} className="rounded-full border border-white/25 px-5 py-3 disabled:opacity-30">Próximo</button>
              <label className="ml-auto flex items-center gap-3 text-sm text-white/75">Ritmo <select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="rounded-xl border border-white/20 bg-[#1c3049] p-3 text-white"><option value={0.5}>Muito lento</option><option value={1}>Lento</option><option value={1.5}>Normal</option></select></label>
            </div>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-2">{stops.map((stop, i) => <button key={i} onClick={() => move(i)} className={`rounded-full border px-4 py-2 text-sm ${index === i ? "border-sky-300 bg-sky-300/15" : "border-white/15 text-white/60"}`}>{i + 1}. {stop.title}</button>)}</div>
        <p className="mt-7 text-sm text-white/50">Protótipo funcional do fluxo e do controle de velocidade. Ainda não é o motor 3D/Street View contínuo do produto final. Endereços e trajetos precisam ser validados antes de uma demonstração comercial.</p>
      </section>
    </main>
  );
}
