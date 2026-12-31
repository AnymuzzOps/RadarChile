import { useEffect,useState,type ReactNode } from 'react';
import { ArrowLeft, Radio, RefreshCw } from 'lucide-react';
import type { Edition } from '../shared/edition';
import { readEdition,asset } from './assets';
import { stamp } from './utils';
import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/manrope/wght.css';
import './style.css';
import './edition-page.css';

export function EditionPage({title,subtitle,section,children}:{title:string;subtitle:string;section:'ranking'|'fuentes'|'observatorio';children:(edition:Edition)=>ReactNode}){
 const [edition,setEdition]=useState<Edition|null>(null),[error,setError]=useState(false),[loading,setLoading]=useState(true);
 async function refresh(){setLoading(true);try{setEdition(await readEdition());setError(false);}catch{setError(true);}finally{setLoading(false);}}
 useEffect(()=>{document.title=title+' | RadarChile';let active=true;const load=()=>readEdition().then(e=>{if(active){setEdition(e);setError(false);}}).catch(()=>{if(active)setError(true);}).finally(()=>{if(active)setLoading(false);});void load();const timer=setInterval(()=>{if(!document.hidden)void load()},180000);return()=>{active=false;clearInterval(timer);};},[title]);
 const last=edition?.lastIngestAt;
 const fresh=last&&Date.now()-Date.parse(last)<2*3600000;
 const ok=edition?.channels.filter(s=>['ok','unchanged'].includes(s.status)&&s.success&&Date.now()-Date.parse(s.success)<2*3600000).length??0;
 return <div className="editionPage"><header className="solid"><div className="wrap head editionHeader"><a href="/" className="brand" aria-label="RadarChile, inicio"><img src={asset('/radar.svg')} width="39" alt=""/>Radar<span>Chile</span></a><nav className="editionNav" aria-label="Navegación principal"><a href="/">Portada</a><a href="/ranking" className={section==='ranking'?'current':''} aria-current={section==='ranking'?'page':undefined}>Ranking</a><a href="/observatorio" className={section==='observatorio'?'current':''} aria-current={section==='observatorio'?'page':undefined}>Observatorio</a><a href="/fuentes" className={section==='fuentes'?'current':''} aria-current={section==='fuentes'?'page':undefined}>Fuentes</a></nav></div></header>
 <main className="wrap editionMain">
  <div className="editionHero"><a href="/" className="editionBack"><ArrowLeft size={15}/>Volver a portada</a><span className="editionEyebrow">RADARCHILE · OBSERVATORIO DE MEDIOS</span><h1>{title}</h1><p>{subtitle}</p><div className="editionStatus" role="status"><span className={fresh?'editionLive':'editionStale'}><Radio size={15}/>{fresh?'Edición actual':'Última edición disponible'}</span>{edition&&<span>{last?'Actualizado '+stamp(last):'Archivo · '+stamp(edition.cut)}</span>}{edition&&edition.channels.length>0&&<a href="/fuentes">{ok} / {edition.channels.length} fuentes disponibles</a>}<button type="button" onClick={refresh} aria-label="Actualizar edición" disabled={loading}><RefreshCw size={15}/>{loading?'Actualizando…':'Actualizar'}</button></div></div>
  {error&&<div role="alert" className="editionNotice">No se pudo cargar la edición. {edition?'Se conserva el último resultado.':'Intenta actualizar.'}</div>}
  {edition?children(edition):loading?<div className="editionNotice">Cargando edición…</div>:null}
 </main>
 <footer className="wrap editionFooter"><a href="/">RadarChile ↑</a><a href="/ranking">Ranking completo</a><a href="/observatorio">Observatorio</a><a href="/fuentes">Estado de fuentes</a><a href="/metodologia">Metodología</a></footer></div>;
}
