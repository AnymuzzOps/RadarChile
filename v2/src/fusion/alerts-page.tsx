import {useState} from 'react';
import {AlertTriangle,ArrowUpRight,Clock3,ChevronDown,CheckCircle2,Search} from 'lucide-react';
import type {Edition,Article} from '../shared/edition';
import {coverageAlerts,type MediaAuditRow} from '../shared/media-audit';
import {formatDay} from '../shared/coverage-insight';
import {localDay} from '../shared/coverage-chart';
import {stamp} from './utils';
import './coverage-alerts.css';

const hours=(h:number|null|undefined)=>h==null?'—':h<24?h+' h':Math.floor(h/24)+' d'+(h%24?' '+h%24+' h':'');
const articleDate=(a:Article)=>a.dateOnly?formatDay(localDay(a.date)):stamp(a.date);
const storyLink=(id:string)=>'/?caso='+encodeURIComponent(id)+'&vista=cobertura';
type AlertCard=ReturnType<typeof coverageAlerts>['cards'][number];

function MediaRow({row}:{row:MediaAuditRow}){
 return <div className="alertMedium"><span><i/>{row.name}</span><small>{row.channel?.checked?'Consulta: '+stamp(row.channel.checked):'Sin consulta verificable'}</small>{row.homepage&&<a href={row.homepage} aria-label={'Visitar '+row.name} title={'Visitar '+row.name} target="_blank" rel="noreferrer"><ArrowUpRight size={15}/></a>}</div>;
}
function CaseAlert({card}:{card:AlertCard}){
 const {story}=card,missing=card.rows.filter(r=>r.state==='review'),unknown=card.rows.filter(r=>r.state==='unknown'||r.state==='pending'),late=card.rows.filter(r=>r.afterBenchmark);
 const status=missing.length?'Alerta activa':!card.eligible?'Impacto bajo para alerta':!card.reviewReady?'En observación':'Sin faltantes localizados';
 return <article className={'alertCase '+(missing.length?'hasAlert':'')} data-story-id={story.id}>
  <div className="alertCaseTop"><div className="alertCaseTags"><span className="alertCaseStatus">{missing.length?<AlertTriangle size={13}/>:!card.reviewReady?<Clock3 size={13}/>:<CheckCircle2 size={13}/>} {status}</span><span>{story.category} · {story.region}</span></div><strong className="alertCaseScore">{story.score}<small>/100</small></strong></div>
  <h2>{story.title}</h2>
  <div className="alertReference">
    <div><small>Primer aviso reciente localizado</small>{card.recentReference?<a href={card.recentReference.link} target="_blank" rel="noreferrer"><strong>{articleDate(card.recentReference)} · {card.recentReference.source}</strong><ArrowUpRight size={14}/></a>:<strong>Sin fecha verificable</strong>}</div>
    <div><small>Plazo de referencia</small><strong>{card.thresholdHours} h · {card.urgent?'Urgencia pública':'Impacto alto'}</strong><span>{hours(card.elapsedHours)} transcurridas{card.recentReference?.dateOnly?' como mínimo':''}</span></div>
  </div>
  <div className="alertCaseCounts"><div className="alertCountMissing"><strong>{missing.length}</strong><small>Medios sin nota localizada</small></div><div><strong>{card.counts.early+card.counts.later}</strong><small>Con cobertura localizada</small></div><div><strong>{unknown.length}</strong><small>No evaluables aún</small></div></div>
  {missing.length?<div className="alertMissing"><h3><AlertTriangle size={16}/> Medios sin cobertura localizada</h3><p>Consulta posterior al plazo, accesible y con publicaciones disponibles, pero sin coincidencia del caso en la muestra.</p><div className="alertMediumGrid">{missing.map(row=><MediaRow key={row.name} row={row}/>)}</div></div>:<div className="alertNoMissing">{card.reviewReady?'No hay medios con faltantes evaluables en esta consulta.':!card.eligible?'No alcanza los criterios de relevancia para emitir una alerta.':!card.corroborated?'Falta corroboración de otras fuentes.':card.elapsedHours!==null&&card.elapsedHours<card.thresholdHours?'Todavía no vence el plazo de referencia.':'Aún no existe evidencia suficiente para emitir una alerta.'}</div>}
  {late.length>0&&<details className="alertExtra"><summary><div><strong>Primer registro después del plazo · {late.length}</strong><small>Fechas localizadas, no afirmación de retraso real</small></div><ChevronDown size={16}/></summary><div className="alertLateRows">{late.map(row=><a key={row.name} href={row.firstArticle?.link??row.homepage??'#'} target="_blank" rel="noreferrer"><div><strong>{row.name}</strong><small>{row.firstDay?formatDay(row.firstDay):'Fecha no confirmada'} · ≥ {hours(row.minimumLagHours)} desde el primer aviso localizado</small></div><ArrowUpRight size={14}/></a>)}</div></details>}
  {unknown.length>0&&<details className="alertExtra"><summary><div><strong>Fuentes que no pueden juzgarse · {unknown.length}</strong><small>Inaccesibles, vencidas o todavía en evaluación</small></div><ChevronDown size={16}/></summary><div className="alertUnknownRows">{unknown.map(row=><div key={row.name}><strong>{row.name}</strong><small>{row.reason}</small></div>)}</div></details>}
  <a className="alertDetailLink" href={storyLink(story.id)}>Ver curva, fechas y publicaciones <ArrowUpRight size={15}/></a>
 </article>
}

export function AlertsPage({edition}:{edition:Edition}){
 const requested=new URLSearchParams(location.search).get('caso');
 const [scope,setScope]=useState<'cover'|'direct'>(()=>requested&&!edition.cover.includes(requested)?'direct':'cover');
 const [view,setView]=useState<'story'|'media'>('story');
 const [showPending,setShowPending]=useState(Boolean(requested));
 const [query,setQuery]=useState('');
 const {cards,media,alertCases,missingPairs,unknownPairs}=coverageAlerts(edition,scope);
 const norm=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-CL');
 const q=norm(query.trim());
 const visible=cards.filter(c=>(scope==='cover'||showPending||c.counts.review>0||c.story.id===requested)&&(!q||norm(c.story.title+' '+c.story.region+' '+c.rows.filter(r=>r.state==='review').map(r=>r.name).join(' ')).includes(q)));
 const ordered=requested?[...visible].sort((a,b)=>Number(b.story.id===requested)-Number(a.story.id===requested)):visible;
 const filteredMedia=media.map(m=>({...m,cases:m.cases.filter(c=>!q||norm(m.name+' '+c.story.title+' '+c.story.region).includes(q))})).filter(m=>m.cases.length>0);
 return <section className="coverageAlertsPage" aria-label="Observatorio de alertas de cobertura">
  <div className="alertsStats" aria-label="Resumen de alertas"><div><small>Noticias con alertas</small><strong>{alertCases}<em>/{cards.length}</em></strong></div><div><small>Medios por revisar</small><strong>{media.length}</strong></div><div><small>Alertas medio–noticia</small><strong>{missingPairs}</strong></div><div><small>Evaluaciones pendientes o no disponibles</small><strong>{unknownPairs}</strong></div></div>
  <div className="alertMethod"><AlertTriangle size={20}/><div><strong>¿Cuándo se genera una alerta?</strong><p><b>6 horas</b> para alertas directas de salud, ambiente o emergencia (≥50/100), corroboradas por dos medios o un aviso oficial y un medio; <b>24 horas</b> para otros hechos de impacto alto (≥60/100) cubiertos por al menos tres medios. Solo si la fuente tuvo una consulta exitosa, vigente y posterior al plazo. Es un criterio editorial de seguimiento, no una obligación legal de publicar.</p></div></div>
  <div className="alertFilters"><div className="alertSwitch" role="group" aria-label="Alcance de noticias"><button type="button" aria-pressed={scope==='cover'} onClick={()=>setScope('cover')}>Las 5 destacadas</button><button type="button" aria-pressed={scope==='direct'} onClick={()=>setScope('direct')}>Todo impacto directo</button></div><div className="alertSwitch" role="group" aria-label="Vista de alertas"><button type="button" aria-pressed={view==='story'} onClick={()=>setView('story')}>Por noticia</button><button type="button" aria-pressed={view==='media'} onClick={()=>setView('media')}>Por medio</button></div><label className="alertSearch"><Search size={15}/><input aria-label="Buscar noticia o medio" placeholder="Buscar noticia o medio…" value={query} onChange={e=>setQuery(e.target.value)}/></label>{scope==='direct'&&view==='story'&&<label className="alertCheckbox"><input type="checkbox" checked={showPending} onChange={e=>setShowPending(e.target.checked)}/>Mostrar casos sin alerta activa</label>}</div>
  {view==='story'?<div className="alertCases">{ordered.length?ordered.map(c=><CaseAlert key={c.story.id} card={c}/>):<p className="alertNoMissing">No hay alertas que coincidan con este filtro.</p>}</div>:<div className="alertByMedia">{filteredMedia.length?filteredMedia.map(m=><article className="alertMediaCase" key={m.name}><div className="alertMediaHead"><h2>{m.name}</h2><b>{m.cases.length} noticia{m.cases.length===1?'':'s'} por revisar</b>{m.homepage&&<a href={m.homepage} target="_blank" rel="noreferrer" aria-label={'Visitar '+m.name}><ArrowUpRight size={17}/></a>}</div>{m.cases.map(c=><a className="alertMediaTopic" href={storyLink(c.story.id)} key={c.story.id}><div><strong>{c.story.title}</strong><small>{c.checked?'Consulta '+stamp(c.checked):''}{c.benchmarkAt?' · Plazo de referencia '+stamp(c.benchmarkAt):''}</small></div><ArrowUpRight size={15}/></a>)}</article>):<p className="alertNoMissing">No hay medios con alertas evaluables en esta selección al corte.</p>}</div>}
  <p className="alertFootnote">RadarChile observa una muestra parcial de publicaciones. No localizar una nota no demuestra que el medio nunca haya publicado, haya omitido deliberadamente el tema, ni su financiamiento o independencia. Los canales con errores o consultas insuficientes se excluyen de las alertas.</p>
 </section>
}
