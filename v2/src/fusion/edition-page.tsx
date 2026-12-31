import {type ReactNode} from 'react';
import { ArrowLeft, Radio, RefreshCw } from 'lucide-react';
import type { Edition } from '../shared/edition';
import { stamp } from './utils';
import './edition-page.css';

/** Content-only layout. The parent keeps the same header, footer, edition and refresh timer across public routes. */
export function EditionPage({title,subtitle,edition,error,loading,refresh,children}:{title:string;subtitle:string;edition:Edition;error:boolean;loading:boolean;refresh:()=>void;children:ReactNode}){
 const last=edition.lastIngestAt;
 const fresh=last&&Date.now()-Date.parse(last)<2*3600000;
 const ok=edition.channels.filter(s=>['ok','unchanged'].includes(s.status)&&s.success&&Date.now()-Date.parse(s.success)<2*3600000).length;
 return <div className="editionPage">
 <main className="wrap editionMain" id="contenido">
  <div className="editionHero"><a href="/" className="editionBack"><ArrowLeft size={15}/>Volver a portada</a><span className="editionEyebrow">RADARCHILE · OBSERVATORIO DE MEDIOS</span><h1>{title}</h1><p>{subtitle}</p><div className="editionStatus" role="status"><span className={fresh?'editionLive':'editionStale'}><Radio size={15}/>{fresh?'Edición actual':'Última edición disponible'}</span><span>{last?'Actualizado '+stamp(last):'Archivo · '+stamp(edition.cut)}</span>{edition.channels.length>0&&<a href="/fuentes">{ok} / {edition.channels.length} fuentes disponibles</a>}<button type="button" onClick={refresh} aria-label="Actualizar edición" disabled={loading}><RefreshCw size={15}/>{loading?'Actualizando…':'Actualizar'}</button></div></div>
  {error&&<div role="alert" className="editionNotice">No se pudo actualizar la edición. Se conserva el último resultado.</div>}
  {children}
 </main></div>;
}
