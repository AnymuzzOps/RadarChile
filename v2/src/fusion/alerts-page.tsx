import {useState} from 'react';
import {AlertTriangle,ArrowUpRight,ChevronDown,Search} from 'lucide-react';
import type {Edition,Article} from '../shared/edition';
import {coverageAlerts} from '../shared/media-audit';
import {formatDay} from '../shared/coverage-insight';
import {localDay} from '../shared/coverage-chart';
import {stamp} from './utils';
import './coverage-alerts.css';

const hours=(h:number|null|undefined)=>h==null?'—':h<24?h+' h':Math.floor(h/24)+' d'+(h%24?' '+h%24+' h':'');
const articleDate=(a:Article)=>a.dateOnly?formatDay(localDay(a.date)):stamp(a.date);
const storyLink=(id:string)=>'/?caso='+encodeURIComponent(id)+'&vista=cobertura';

export function AlertsPage({edition}:{edition:Edition}){
 const requested=new URLSearchParams(location.search).get('caso');
 const [scope,setScope]=useState<'cover'|'direct'>(()=>requested&&!edition.cover.includes(requested)?'direct':'cover');
 const [caseId,setCaseId]=useState(requested??'');
 const [query,setQuery]=useState('');
 const {cards,media,unknownPairs}=coverageAlerts(edition,scope);
 const casesWithAlerts=cards.filter(c=>c.counts.review>0||c.rows.some(r=>r.afterBenchmark));
 const effectiveCase=cards.some(c=>c.story.id===caseId)?caseId:'';
 const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-CL');
 const q=norm(query.trim());
 const filtered=media.map(m=>{const cases=m.cases.filter(c=>!effectiveCase||c.story.id===effectiveCase);return {...m,cases,missing:cases.filter(c=>c.state==='review').length,late:cases.filter(c=>c.state==='late').length};}).filter(m=>m.cases.length>0&&(!q||norm(m.name).includes(q))).sort((a,b)=>b.missing-a.missing||b.late-a.late||a.name.localeCompare(b.name,'es'));
 const missingPairs=filtered.reduce((n,m)=>n+m.missing,0),latePairs=filtered.reduce((n,m)=>n+m.late,0);
 const missingMedia=filtered.filter(m=>m.missing>0).length,lateMedia=filtered.filter(m=>m.late>0).length;
 return <section className="coverageAlertsPage" aria-label="Medios sin cobertura localizada">
  <div className="alertsStats alertsStatsMedia" aria-label="Resumen de alertas"><div><small>Medios sin nota localizada</small><strong>{missingMedia}<em> · {missingPairs} casos</em></strong></div><div><small>Medios con registro posterior al plazo</small><strong>{lateMedia}<em> · {latePairs} casos</em></strong></div><div><small>Evaluaciones pendientes o no disponibles</small><strong>{unknownPairs}</strong></div></div>
  <div className="alertMethod"><AlertTriangle size={19}/><div><strong>¿Cuándo aparece un medio en esta lista?</strong><p><b>6 horas</b> para alertas directas de salud, ambiente o emergencia (≥50/100), corroboradas por dos medios o un aviso oficial y un medio; <b>24 horas</b> para otros hechos de impacto alto (≥60/100) cubiertos por al menos tres medios. El plazo se calcula desde el primer aviso localizado dentro de los últimos siete días; una fase nueva no se compara con anuncios históricos. Solo cuentan consultas exitosas, vigentes y posteriores al plazo.</p></div></div>
  <div className="alertFilters"><div className="alertSwitch" role="group" aria-label="Alcance de noticias"><button type="button" aria-pressed={scope==='cover'} onClick={()=>{setScope('cover');setCaseId('')}}>Las 5 destacadas</button><button type="button" aria-pressed={scope==='direct'} onClick={()=>{setScope('direct');setCaseId('')}}>Todo impacto directo</button></div><label className="alertCaseFilter"><span>Noticia</span><select aria-label="Filtrar alerta por noticia" value={effectiveCase} onChange={e=>setCaseId(e.target.value)}><option value="">Todas las noticias evaluadas</option>{casesWithAlerts.map(c=><option key={c.story.id} value={c.story.id}>{c.story.title}</option>)}{effectiveCase&&!casesWithAlerts.some(c=>c.story.id===effectiveCase)&&<option value={effectiveCase}>{cards.find(c=>c.story.id===effectiveCase)?.story.title} · sin alerta</option>}</select></label><label className="alertSearch"><Search size={15}/><input aria-label="Buscar medio" placeholder="Buscar medio…" value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
  <div className="alertListHeading"><strong>Medios con alertas ({filtered.length})</strong><span>Ordenados por notas no localizadas; luego registros posteriores.</span></div>
  <div className="alertByMedia alertMetricGrid">{filtered.length?filtered.map(m=><article className="alertMediaCase alertMetricCard" key={m.name}><div className="alertMetricHeader"><h2>{m.name}</h2>{m.homepage&&<a href={m.homepage} target="_blank" rel="noreferrer" aria-label={'Visitar '+m.name}><ArrowUpRight size={16}/></a>}</div><div className="alertMediumMetrics"><div className="alertMetricMissing"><strong>{m.missing}</strong><small>Sin nota localizada</small></div><div className="alertMetricLate"><strong>{m.late}</strong><small>Registro posterior</small></div></div><div className="alertMetricCases">{[...m.cases].sort((a,b)=>Number(a.state==='late')-Number(b.state==='late')).map(c=>{const card=cards.find(a=>a.story.id===c.story.id);return <div className={'alertMetricCase '+c.state} key={c.story.id}><span className="alertCaseTag">{c.state==='review'?'Sin nota':'Registro reciente posterior'}</span><a className="alertTopicTitle" href={storyLink(c.story.id)}><strong>{c.story.short||c.story.title}</strong><ArrowUpRight size={13}/></a>{c.state==='review'?<small>Plazo {card?.thresholdHours??24} h · {hours(card?.elapsedHours)} transcurridas{card?.recentReference?.dateOnly?' mín.':''}{c.checked?' · Consulta '+stamp(c.checked):''}</small>:<small>≥ {hours(c.minimumLagHours)} desde el aviso reciente localizado{c.firstArticle?' · '+articleDate(c.firstArticle):''}</small>}{c.state==='late'&&c.firstArticle?<a className="alertOriginal" href={c.firstArticle.link} target="_blank" rel="noreferrer">Ver primera nota reciente localizada <ArrowUpRight size={11}/></a>:card?.recentReference&&<a className="alertOriginal" href={card.recentReference.link} target="_blank" rel="noreferrer">Aviso: {card.recentReference.source} · {articleDate(card.recentReference)} <ArrowUpRight size={11}/></a>}</div>})}</div></article>):<p className="alertNoMissing">No hay medios con alertas evaluables en esta selección al corte.</p>}</div>
  <div className="alertExcluded"><span>{unknownPairs} evaluaciones sin condiciones suficientes quedan fuera de la lista.</span><a href="/fuentes">Ver estado de fuentes <ArrowUpRight size={14}/></a></div>
  <p className="alertFootnote">Una alerta significa que no se localizó una nota en la muestra consultada, no prueba que el medio nunca haya publicado ni permite atribuirle intención, financiamiento o falta de independencia. El plazo es un criterio editorial de RadarChile, no una obligación legal.</p>
 </section>
}
