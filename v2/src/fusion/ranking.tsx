import { useState } from 'react';
import { ArrowUpRight, ChartNoAxesColumn, ChevronDown, MapPin, Search, SlidersHorizontal } from 'lucide-react';
import type { Edition,Story } from '../shared/edition';
import { filterRanking,isRecentStory,editionTime,type RankFilters,type RankSort } from '../shared/ranking-model';
import { CATEGORY_LABELS } from '../shared/sources';
import { coverageInsight,formatDay } from '../shared/coverage-insight';
import { StoryImage } from './story-image';
import { displayStoryPhoto } from '../shared/story-photos';
import { full,plural } from './utils';
const SORTS:{value:RankSort,label:string}[]=[{value:'relevance',label:'Impacto e importancia'},{value:'recent',label:'Más recientes'},{value:'articles',label:'Más medios detectados'},{value:'coverage',label:'Menor cobertura observada'},{value:'urgency',label:'Urgencia'},{value:'severity',label:'Gravedad'}];
const PAGE_SIZE=24;
const defaultFilters:RankFilters={q:'',category:'',region:'',period:'7',sort:'relevance',undercovered:false,impact:'direct'};
function initialFilters():RankFilters{
 const p=new URLSearchParams(location.search),raw=p.get('category')??'',sort=p.get('sort') as RankSort,window=p.get('window');
 return {q:p.get('q')??'',category:CATEGORY_LABELS[raw as keyof typeof CATEGORY_LABELS]??raw,region:p.get('region')??'',period:window==='3'?'3':window&&window!=='7'?'all':'7',sort:SORTS.some(s=>s.value===sort)?sort:'relevance',undercovered:p.get('undercovered')==='1'||p.get('undercovered')==='true',impact:p.get('impact')==='context'?'context':p.get('impact')==='all'?'all':'direct'};
}
function RankingRow({story:s,rank,current}:{story:Story;rank:number;current:boolean}){
 const figures=coverageInsight(s.id,s.articles,s.origin==='Kimün',s.eventStart);
 const notes=new Set(s.articles.filter(a=>!a.official).map(a=>a.source+'|'+a.link.replace(/#.*$/,''))).size;
 const score=Math.max(0,Math.min(100,Math.round(s.score)));
 return <article className="editionRankRow" data-story-id={s.id}>
  <span className="editionRankNum" aria-label={'Puesto '+rank}>{String(rank).padStart(2,'0')}</span>
  <StoryImage story={s} className="editionRankImage"/>
  <div className="editionRankStory"><div className="editionRankChips"><span>{s.category}</span><small><MapPin size={12}/>{s.region}</small>{!current&&<small className="editionArchive">Archivo</small>}{s.publicInterest&&<small className={'editionImpactBadge '+s.publicInterest.level} title={s.publicInterest.reason}>{s.publicInterest.level==='direct'?'Impacto directo':'Contexto'} · {s.publicInterest.area}</small>}{displayStoryPhoto(s)&&<small>Foto · {displayStoryPhoto(s)?.source}</small>}</div>
  <h2>{s.title}</h2><div className="editionRankDate">{figures.start?'Inicio documentado · '+formatDay(figures.start.day):figures.first?'Primera nota registrada · '+formatDay(figures.first.day):'Inicio no confirmado'}<span>Actualización · {full(s.updated)}</span></div></div>
  <div className="editionRankScore"><small>Importancia</small><strong>{score}<em>/100</em></strong><span className="editionRankTrack"><i style={{width:score+'%'}}/></span></div>
  <div className="editionRankMedia"><small>Cobertura detectada</small><strong>{plural(s.count,'medio')}</strong><span>{notes+' '+(notes===1?'publicación':'publicaciones')}</span></div>
  <a className="editionRankAction" href={'/?caso='+encodeURIComponent(s.id)+'&vista=cobertura'} aria-label={'Ver cobertura: '+s.title}><ChartNoAxesColumn size={17}/> <span>Ver cobertura</span><ArrowUpRight size={14}/></a>
 </article>;
}
export function Ranking({edition}:{edition:Edition}){
 const [filters,setFilters]=useState<RankFilters>(initialFilters);
 const [limit,setLimit]=useState(PAGE_SIZE);
 const [advanced,setAdvanced]=useState(false);
 const categories=[...new Set(edition.stories.map(s=>s.category))].sort((a,b)=>a.localeCompare(b,'es'));
 const regions=[...new Set(edition.stories.map(s=>s.region))].sort((a,b)=>a.localeCompare(b,'es'));
 const items=filterRanking(edition,filters);
 const ref=editionTime(edition);
 const current=edition.stories.filter(s=>isRecentStory(s,ref));
 const classified=edition.stories.some(s=>!!s.publicInterest);
 const directCount=current.filter(s=>s.publicInterest?.level==='direct').length,contextCount=current.filter(s=>s.publicInterest?.level==='context').length;
 function change<K extends keyof RankFilters>(key:K,value:RankFilters[K]){setFilters(f=>({...f,[key]:value}));setLimit(PAGE_SIZE);}
 return <>
  <div className="editionOverview"><div><small>{classified?'Impacto directo en Chile':'Acontecimientos recientes'}</small><strong>{classified?directCount:current.length}</strong></div><div><small>{classified?'Contexto de interés público':'Con cobertura periodística'}</small><strong>{classified?contextCount:current.filter(s=>s.count>0).length}</strong></div><div><small>Noticias de portada</small><strong>{edition.cover.length}</strong></div></div>
  {classified&&<div className="editionImpactFilters" role="group" aria-label="Enfoque de impacto ciudadano"><button type="button" aria-pressed={filters.impact==='direct'} onClick={()=>change('impact','direct')}>Impacto directo <b>{directCount}</b></button><button type="button" aria-pressed={filters.impact==='context'} onClick={()=>change('impact','context')}>Contexto <b>{contextCount}</b></button><button type="button" aria-pressed={filters.impact==='all'} onClick={()=>change('impact','all')}>Todas las relevantes</button></div>}
  <div className="editionFilters">
    <label className="editionSearch"><Search size={19}/><input aria-label="Buscar acontecimientos" placeholder="Buscar por noticia, medio o región…" value={filters.q} onChange={e=>change('q',e.target.value)}/></label>
    <label>Período<select value={filters.period} onChange={e=>change('period',e.target.value as RankFilters['period'])}><option value="7">Edición actual · 7 días</option><option value="3">Últimos 3 días</option><option value="all">Toda la edición y archivo</option></select></label>
    <label>Ordenar<select value={filters.sort} onChange={e=>change('sort',e.target.value as RankSort)}>{SORTS.map(s=><option value={s.value} key={s.value}>{s.label}</option>)}</select></label>
    <button type="button" className="editionFilterToggle" aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}><SlidersHorizontal size={16}/>Filtros</button>
    {(advanced||filters.category||filters.region||filters.undercovered)&&<div className="editionAdvancedFilters"><label>Categoría<select value={filters.category} onChange={e=>change('category',e.target.value)}><option value="">Todas</option>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>Región<select value={filters.region} onChange={e=>change('region',e.target.value)}><option value="">Todas</option>{regions.map(c=><option key={c}>{c}</option>)}</select></label><label className="editionCheckbox"><input type="checkbox" checked={filters.undercovered} onChange={e=>change('undercovered',e.target.checked)}/>Alertas de seguimiento con fuentes vigentes</label><button type="button" onClick={()=>{setFilters(defaultFilters);setLimit(PAGE_SIZE);}}>Limpiar filtros</button></div>}
  </div>
  <div className="editionListHead"><strong>{items.length} {items.length===1?'acontecimiento':'acontecimientos'}</strong><span>El impacto ciudadano se valora por sus efectos, no por la cantidad de notas.</span></div>
  {edition.rankingComplete===false&&<p className="editionNotice">La última edición disponible incluye una selección limitada. El monitor conserva la evidencia detectada.</p>}
  {!items.length?<div className="editionNotice">No se encontraron acontecimientos para esos filtros. <button type="button" onClick={()=>{setFilters({...defaultFilters,period:'all',impact:'all'});setLimit(PAGE_SIZE);}}>Ver toda la edición</button></div>:<div className="editionRankList">{items.slice(0,limit).map(({story,rank})=><RankingRow key={story.id} story={story} rank={rank} current={isRecentStory(story,ref)}/>)}</div>}
  {limit<items.length&&<button className="editionMore" type="button" onClick={()=>setLimit(v=>v+PAGE_SIZE)}>Mostrar más · {items.length-limit} restantes <ChevronDown size={18}/></button>}
 </>;
}
