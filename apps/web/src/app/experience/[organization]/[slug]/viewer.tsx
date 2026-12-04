"use client";

import { useState } from "react";

type Location = { latitude: number | null; longitude: number | null };
type Place = Location & { id: string; name: string; category: string | null };
type Scene = Location & { id: string; title: string | null; description: string | null; type: string; places: Place[] };
type Experience = { title: string; property: Location & { title: string; city: string; state: string }; scenes: Scene[] };

export default function Viewer({ experience }: { experience: Experience }) {
  const [index, setIndex] = useState(0);
  const [place, setPlace] = useState<Place | null>(null);
  const scene = experience.scenes[index];
  const location = place ?? scene ?? experience.property;
  const lat = location.latitude;
  const lng = location.longitude;
  const valid = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  const key = process.env.NEXT_PUBLIC_GOOGLE_MAPS_EMBED_KEY;
  const url = valid && key ? "https://www.google.com/maps/embed/v1/streetview?" + new URLSearchParams({ key, location: lat + "," + lng }) : null;
  return <main style={{minHeight:"100dvh",background:"#f5f3ee",color:"#242b27",padding:"clamp(16px,4vw,48px)"}}>
    <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:24}}><strong>ADR · REAL ESTATE</strong><span>{experience.property.city}, {experience.property.state}</span></header>
    <h1 style={{fontSize:"clamp(28px,4vw,52px)",marginBottom:16}}>{experience.title}</h1>
    <section style={{position:"relative",minHeight:"55vh",background:"#e5e2da",borderRadius:16,overflow:"hidden"}}>
      {url ? <iframe key={url} src={url} title="Vista panorâmica real" style={{width:"100%",height:"65vh",border:0,display:"block"}} allowFullScreen referrerPolicy="strict-origin-when-cross-origin"/> : <div style={{padding:32}}><h2>Vista panorâmica indisponível</h2><p>{valid ? "Provedor de imagens não configurado." : "Localização da cena não confirmada."}</p>{valid && <a target="_blank" rel="noreferrer" href={"https://www.google.com/maps?api=1&map_action=pano&viewpoint="+lat+","+lng}>Explorar imagens reais no Google Maps</a>}</div>}
    </section>
    <section style={{display:"flex",gap:16,alignItems:"center",justifyContent:"space-between",marginTop:24}}>
      <button disabled={index===0} onClick={()=>{setIndex(index-1);setPlace(null)}}>Anterior</button>
      <div><strong>{place?.name ?? scene?.title ?? experience.property.title}</strong><p>{scene?.description}</p></div>
      <button disabled={index>=experience.scenes.length-1} onClick={()=>{setIndex(index+1);setPlace(null)}}>Próximo</button>
    </section>
    <nav aria-label="Cenas" style={{display:"flex",gap:12,overflowX:"auto",marginTop:24}}>{experience.scenes.map((s,i)=><button key={s.id} aria-pressed={i===index} onClick={()=>{setIndex(i);setPlace(null)}} style={{padding:16,border:"1px solid #a9afa7",borderRadius:8,background:i===index?"#d4ded2":"transparent",whiteSpace:"nowrap"}}>{s.title ?? s.type}</button>)}</nav>
    {!!scene?.places.length && <section style={{marginTop:24}}><h2>Explore o entorno</h2>{scene.places.map(p=><button key={p.id} onClick={()=>setPlace(p)} style={{padding:12,margin:4,border:"1px solid #a9afa7",borderRadius:8}}>{p.name}</button>)}</section>}
  </main>;
}
