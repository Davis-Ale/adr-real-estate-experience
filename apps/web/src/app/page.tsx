"use client";
import {useEffect,useRef,useState} from "react";

type Link={pano:string;heading:number};
type Data={location?:{pano?:string};links?:Link[]};
type Panorama={getPano:()=>string;setPano:(id:string)=>void;getPov:()=>{heading:number;pitch:number};setPov:(p:{heading:number;pitch:number})=>void};
type Service={getPanorama:(r:Record<string,unknown>,cb:(d:Data|null,s:string)=>void)=>void};
type Maps={StreetViewPanorama:new(el:HTMLElement,options:Record<string,unknown>)=>Panorama;StreetViewService:new()=>Service};
declare global {interface Window{google?:{maps:Maps}}}
const origin={lat:-25.445,lng:-49.288};
const stops=[{name:"Praça do Japão",position:{lat:-25.445,lng:-49.288}},{name:"Pátio Batel",position:{lat:-25.443,lng:-49.29}}];
const difference=(a:number,b:number)=>Math.abs(((a-b+540)%360)-180);
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));

export default function Home(){
 const host=useRef<HTMLDivElement>(null),pano=useRef<Panorama|null>(null),svc=useRef<Service|null>(null),run=useRef(0);
 const [ready,setReady]=useState(false),[running,setRunning]=useState(false),[speed,setSpeed]=useState(2800),[status,setStatus]=useState("Preparando a navegação real"),[error,setError]=useState("");
 const apiKey=process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
 useEffect(()=>{
  if(!apiKey){setError("Configure NEXT_PUBLIC_GOOGLE_MAPS_API_KEY para visualizar ruas reais.");return}
  const initialize=()=>{
   if(!host.current||!window.google?.maps)return;
   pano.current=new window.google.maps.StreetViewPanorama(host.current,{position:origin,pov:{heading:90,pitch:0},zoom:1,addressControl:false,fullscreenControl:true,linksControl:true,panControl:true,motionTracking:false});
   svc.current=new window.google.maps.StreetViewService();setReady(true);setStatus("Praça do Japão · Curitiba");
  };
  if(window.google?.maps){initialize();return}
  const script=document.createElement("script");
  script.src="https://maps.googleapis.com/maps/api/js?key="+encodeURIComponent(apiKey)+"&v=weekly";
  script.async=true;script.onload=initialize;script.onerror=()=>setError("Falha ao carregar Google Maps. Confira a chave, faturamento e domínios autorizados.");
  document.head.appendChild(script);
  return()=>{run.current++;script.onload=null;script.onerror=null};
 },[apiKey]);
 const cancel=()=>{run.current++;setRunning(false)};
 const lookup=(request:Record<string,unknown>)=>new Promise<Data>((resolve,reject)=>{
  if(!svc.current){reject(new Error("Street View não carregado"));return}
  svc.current.getPanorama(request,(data,status)=>status==="OK"&&data?resolve(data):reject(new Error("Sem panorama disponível para este ponto")));
 });
 const visit=async(name:string,position:{lat:number;lng:number})=>{
  cancel();setError("");setStatus("Localizando "+name);
  try{const data=await lookup({location:position,radius:120,source:"outdoor"});if(data.location?.pano)pano.current?.setPano(data.location.pano);setStatus(name+" · explore o local livremente")}catch(e){setError(String(e))}
 };
 const drive=async()=>{
  if(!pano.current||!svc.current)return;
  cancel();const token=run.current;setRunning(true);setError("");setStatus("Percorrendo ruas reais · pausa a qualquer momento");
  const visited=new Set<string>();
  try{
   for(let step=0;step<50&&run.current===token;step++){
    const current=pano.current.getPano();if(!current||visited.has(current))break;
    visited.add(current);
    const data=await lookup({pano:current});if(run.current!==token)break;
    const heading=pano.current.getPov().heading;
    const links=(data.links??[]).filter(l=>!visited.has(l.pano)).sort((a,b)=>difference(a.heading,heading)-difference(b.heading,heading));
    if(!links.length){setStatus("Fim do trecho disponível. Escolha outro ponto.");break}
    const next=links[0],from=pano.current.getPov(),delta=((next.heading-from.heading+540)%360)-180;
    for(let f=1;f<=14&&run.current===token;f++){pano.current.setPov({heading:from.heading+delta*f/14,pitch:from.pitch});await pause(60)}
    if(run.current!==token)break;
    await pause(speed);if(run.current!==token)break;
    pano.current.setPano(next.pano);
   }
  }catch(e){if(run.current===token)setError(String(e))}
  if(run.current===token)setRunning(false);
 };
 return <main className="min-h-screen bg-[#091424] text-white">
  <header className="border-b border-white/10 px-6 py-5 text-lg font-semibold">ADR <span className="ml-3 border-l border-white/30 pl-3 text-sm font-normal">Real Estate Experience</span></header>
  <section className="mx-auto max-w-6xl px-5 py-10">
   <p className="text-xs uppercase tracking-[.25em] text-sky-300">Protótipo técnico · Curitiba</p>
   <h1 className="mt-3 text-3xl font-semibold md:text-5xl">Conheça a vizinhança em primeira pessoa.</h1>
   <p className="mt-4 max-w-3xl text-white/65">Ruas reais do Google Street View. Avance no seu ritmo, pause e explore os destinos.</p>
   <div className="relative mt-8 overflow-hidden rounded-2xl border border-white/15 bg-[#16283a]">
    <div ref={host} className="h-[58vh] min-h-[380px] w-full" aria-label="Passeio Street View"/>
    {!ready&&<div className="absolute inset-0 flex items-center justify-center bg-[#16283a] p-8 text-center">{error||"Carregando ruas reais..."}</div>}
   </div>
   <div className="mt-5 flex flex-wrap items-center gap-3">
    <button disabled={!ready} onClick={running?cancel:drive} className="rounded-full bg-white px-7 py-3 font-semibold text-slate-900 disabled:opacity-40">{running?"Pausar passeio":"Iniciar passeio lento"}</button>
    <button disabled={!ready} onClick={()=>void visit("Praça do Japão",origin)} className="rounded-full border border-white/25 px-5 py-3 disabled:opacity-40">Reiniciar</button>
    <label className="ml-auto flex items-center gap-2 text-sm text-white/70">Velocidade <select value={speed} onChange={e=>setSpeed(Number(e.target.value))} className="rounded-lg bg-[#1e324d] p-3 text-white"><option value={5000}>Muito lento</option><option value={2800}>Lento</option><option value={1300}>Normal</option></select></label>
   </div>
   <p className="mt-4 text-sm text-sky-200">{status}</p>
   <h2 className="mt-9 text-xl font-semibold">Parar para explorar</h2>
   <div className="mt-3 grid gap-3 md:grid-cols-2">{stops.map(s=><button key={s.name} disabled={!ready} onClick={()=>void visit(s.name,s.position)} className="rounded-xl border border-white/15 bg-white/5 p-5 text-left hover:bg-white/10 disabled:opacity-40"><span className="text-lg font-semibold">{s.name}</span><span className="mt-2 block text-sm text-white/60">Abrir vista real e explorar sem movimento automático</span></button>)}</div>
   {ready&&error&&<p role="alert" className="mt-5 text-amber-300">{error}</p>}
   <p className="mt-8 text-sm leading-6 text-white/50">Esta é uma prova de navegação com panoramas conectados, não vídeo contínuo nem réplica concluída da Mirai. O percurso segue conexões disponíveis, não uma rota calculada; as paradas são selecionadas manualmente. Requer Google Maps JavaScript API e faturamento habilitado.</p>
  </section>
 </main>
}
