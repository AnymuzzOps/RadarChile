import {useState} from 'react';
import {ArrowUpRight,ChevronDown,AlertTriangle} from 'lucide-react';
import type {Edition,Story} from '../shared/edition';
import {mediaAudit,compareMedia,type AuditState} from '../shared/media-audit';
import {formatDay} from '../shared/coverage-insight';
import {stamp} from './utils';
import './coverage-gaps.css';

const labels:Record<AuditState,string>={early:'Primer día',later:'Días posteriores',review:'Por revisar',pending:'Aún en seguimiento',unknown:'Sin datos suficientes'};
export function CoverageGaps({story,edition}:{story:Story;edition:Edition}){
 const audit=mediaAudit(story,edition);
 const [filter,setFilter]=useState<AuditState>(()=>audit.counts.review?'review':audit.counts.early?'early':audit.counts.later?'later':'unknown');
 const groups:AuditState[]=['review','early','later','pending','unknown'];
 const rows=audit.rows.filter(row=>row.state===filter);
 return <section className="coverageGaps" aria-label="Alertas de seguimiento de medios">
  <div className="coverageGapsHead"><div><span className="coverageGapsKicker">VIGILANCIA CIUDADANA</span><h3>¿Qué medios requieren seguimiento?</h3><p>Compara cuándo aparece la primera publicación localizada de cada medio.</p></div><span className={'coverageAuditFlag '+(audit.reviewReady?'isReady':'')}>{audit.reviewReady?'Seguimiento evaluable':'Aún no evaluable'}</span></div>
  <div className="coverageGapTabs" role="group" aria-label="Filtrar seguimiento por medio">{groups.map(state=><button type="button" key={state} className={'coverageGapTab '+state} aria-pressed={filter===state} onClick={()=>setFilter(state)}><small>{labels[state]}</small><b>{audit.counts[state]}</b></button>)}</div>
  {filter==='review'&&<p className="coverageAuditHint">{audit.reviewReady?'Medios pertinentes con consulta vigente y registros disponibles donde no se localizó una coincidencia del caso.':'La alerta exige relevancia, corroboración, un plazo de '+audit.thresholdHours+' horas y una consulta vigente posterior. Todavía no se cumple.'}</p>}
  {filter==='early'||filter==='later'?<p className="coverageAuditHint">Comparación desde {audit.firstDay?formatDay(audit.firstDay):'el primer registro'}. No mide demoras reales de publicación fuera de la muestra.</p>:null}
  {!rows.length?<div className="coverageAuditEmpty">No hay medios en esta categoría.</div>:<div className="coverageAuditRows">{rows.map(row=><div className={'coverageAuditRow '+row.state} key={row.name}><span className="coverageAuditName"><i/><div><strong>{row.name}</strong><small>{row.reason}</small></div></span><div className="coverageAuditValue">{row.firstDay?<><b>{formatDay(row.firstDay)}</b><small>{row.delayDays===0?'Mismo día':'+'+row.delayDays+' día'+(row.delayDays===1?'':'s')} · {row.notes} nota{row.notes===1?'':'s'}</small></>:row.channel?.checked?<><b>Última consulta</b><small>{stamp(row.channel.checked)}</small></>:<small>Sin consulta verificable</small>}</div>{row.homepage&&<a href={row.homepage} target="_blank" rel="noopener noreferrer" title={'Visitar '+row.name} aria-label={'Visitar '+row.name}><ArrowUpRight size={16}/></a>}</div>)}</div>}
  <a className="coverageAlertCta" href={'/alertas?caso='+encodeURIComponent(story.id)}><AlertTriangle size={19}/><div><strong>Ver alertas de cobertura</strong><small>Medios sin coincidencia, plazos y comparación por noticia.</small></div><ArrowUpRight size={17}/></a>
  <small className="coverageAuditCaveat">Una fuente accesible no garantiza un archivo exhaustivo. Sin coincidencia no prueba silencio deliberado, sesgo, financiamiento estatal ni falta de independencia. Los canales bloqueados o vencidos quedan fuera de las alertas.</small>
 </section>
}

export function MediaComparison({edition}:{edition:Edition}){
 const rows=compareMedia(edition);
 const [sort,setSort]=useState<'covered'|'review'>('covered');
 const [all,setAll]=useState(false);
 if(!rows.length)return null;
 const ordered=sort==='review'?[...rows].sort((a,b)=>b.review-a.review||b.covered-a.covered||a.name.localeCompare(b.name,'es')):rows;
 return <section className="mediaComparison" aria-label="Comparador de cobertura de medios">
  <div className="coverageGapsHead"><div><span className="coverageGapsKicker">COMPARADOR DE PRENSA</span><h3>¿Qué medios cubren las noticias clave?</h3><p>Observaciones de las {edition.cover.length} noticias destacadas, no una calificación de independencia ni calidad.</p></div><div className="coverageComparisonSort" role="group" aria-label="Ordenar medios"><button aria-pressed={sort==='covered'} onClick={()=>setSort('covered')}>Con cobertura</button><button aria-pressed={sort==='review'} onClick={()=>setSort('review')}>Por revisar</button></div></div>
  <div className="coverageCompareTable"><div className="coverageCompareHeader"><span>Medio</span><span>Con notas</span><span>Primer día</span><span>Por revisar</span><span>Sin datos</span><span/></div>{(all?ordered:ordered.slice(0,10)).map(row=><details className="coverageCompareRow" key={row.name}><summary><strong>{row.name}</strong><b className="compareGreen">{row.covered}/{row.applicable}</b><span>{row.early}</span><b className={row.review?'compareAmber':''}>{row.review}</b><span>{row.insufficient}</span><ChevronDown size={15}/></summary><div className="coverageCompareCases">{row.observations.map(o=><a key={o.id} href={'/?caso='+encodeURIComponent(o.id)+'&vista=cobertura'}><div><small>{labels[o.state]}</small><b>{o.title}</b></div><ArrowUpRight size={15}/></a>)}</div></details>)}</div>
  {ordered.length>10&&<button type="button" className="coverageCompareMore" aria-expanded={all} onClick={()=>setAll(!all)}>{all?'Ver menos':'Ver los '+ordered.length+' medios'}</button>}
  <small className="coverageAuditCaveat">Solo se comparan medios nacionales o pertinentes a la región de cada noticia. “Sin datos” incluye fallas, consultas antiguas y hechos demasiado recientes para la alerta. Los resultados son una muestra, no una auditoría editorial.</small>
 </section>
}
