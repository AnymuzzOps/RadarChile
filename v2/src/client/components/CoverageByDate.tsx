import { useState } from 'react';
import type { Article } from '../../shared/edition';
import { coverageByDay } from '../../shared/coverage-chart';
import { eventStartFor,type EventStart } from '../../shared/event-starts';
import { formatDay } from '../../shared/coverage-insight';
import './coverage-chart.css';

const palette=['#20b8a5','#6095ed','#f3ba62','#ad96eb','#ed8597','#68b8d2'];
const pretty=(d:string)=>new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z')).replaceAll('.','');
const distance=(from:string,to:string)=>Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000);
const labelNotes=(n:number)=>n===1?'1 publicación':n+' publicaciones';

export function CoverageByDate({id,articles,archive=false,priority,eventStart}:{id?:string;articles:Pick<Article,'source'|'date'|'link'|'official'>[];archive?:boolean;priority?:number;eventStart?:EventStart}) {
 const documented=eventStart??(id?eventStartFor(id):undefined);
 const {days,peak,totals}=coverageByDay(articles,documented?.day);
 const first=days.find(d=>d.total>0);
 const beginning=documented?days.find(d=>d.day===documented.day):first;
 const [selected,setSelected]=useState<string|null>(null);
 const [percent,setPercent]=useState(false);
 const active=days.find(d=>d.day===selected)??peak??beginning;
 if(!days.length||!active)return <section className="coverageChart"><h3>¿Qué medios dieron más cobertura?</h3><p>Aún no hay publicaciones fechadas de medios para graficar.</p></section>;

 const top=totals.slice(0,6).map(s=>s.name);
 const color=(name:string)=>top.includes(name)?palette[top.indexOf(name)]:'#818b9a';
 const maximum=Math.max(1,peak?.total??0);
 const peakDays=peak?days.filter(d=>d.total===peak.total).map(d=>d.day):[];
 const startVolume=beginning?.total??0;
 const elapsed=beginning&&peak?distance(beginning.day,peak.day):null;
 const firstDelay=beginning&&first?distance(beginning.day,first.day):null;
 const milestoneName=(day:string)=>[beginning?.day===day?documented?'Inicio documentado':'Primer registro':'',first?.day===day?'Primera nota':'',peakDays.includes(day)?'Pico':''].filter(Boolean).join(' · ');
 const rangeLabel=days.length===1?formatDay(days[0].day):pretty(days[0].day)+' – '+formatDay(days.at(-1)!.day);
 // Five time-axis ticks, with the entire daily series still represented as bars.
 // Exact milestone dates are identified above and highlighted on the plot.
 const ticks=[...new Set(Array.from({length:Math.min(5,days.length)},(_,i)=>Math.round(i*(days.length-1)/Math.max(1,Math.min(5,days.length)-1))))];
 const score=priority===undefined?null:Math.min(100,Math.max(0,Math.round(priority)));
 return <section className="coverageChart" aria-label="Evolución de cobertura por medio">
   <div className="coverageChartHead"><div><span className="coverageKicker">EVOLUCIÓN COMPLETA</span><h3>¿Qué medios dieron más cobertura?</h3><p>{rangeLabel} · {days.length} {days.length===1?'día':'días'}{archive?' · marcas del archivo':''}</p></div>
   <div className="coverageModes" role="group" aria-label="Unidad del gráfico"><button type="button" aria-pressed={!percent} onClick={()=>setPercent(false)}>Notas</button><button type="button" aria-pressed={percent} onClick={()=>setPercent(true)}>% del día</button></div></div>
   <div className="coverageSummary">
     {score!==null&&<div className="coverageImportance"><div><small>Importancia del acontecimiento</small><strong>{score}<em>/100</em></strong></div><div className="coverageImportanceMeter"><span className="coverageImportanceTrack"><i style={{width:score+'%'}}/></span><small>Puntaje temático independiente de las publicaciones</small></div></div>}
     <div className="coverageMilestones">
       <button type="button" className="coverageMilestone coverageStartCard" disabled={!beginning} onClick={()=>beginning&&setSelected(beginning.day)}>
         <span className="coverageMilestoneLabel"><i/> {documented?'Inicio documentado':'Primer registro'}</span><strong>{beginning?pretty(beginning.day):'—'}</strong><b>{beginning?labelNotes(startVolume):'Sin fecha'}</b><small>{documented?'Volumen en el día del hecho':'No equivale a la fecha del hecho'}</small>
       </button>
       <button type="button" className="coverageMilestone coverageFirstCard" disabled={!first} onClick={()=>first&&setSelected(first.day)}>
         <span className="coverageMilestoneLabel"><i/> Primera nota detectada</span><strong>{first?pretty(first.day):'—'}</strong><b>{first?labelNotes(first.total):'Sin registro'}</b><small>{firstDelay!==null&&firstDelay>0?firstDelay+' '+(firstDelay===1?'día':'días')+' después del inicio':firstDelay===0?'En el mismo día':'Fecha no comprobada'}</small>
       </button>
       <button type="button" className="coverageMilestone coveragePeakCard" disabled={!peak} onClick={()=>peak&&setSelected(peak.day)}>
         <span className="coverageMilestoneLabel"><i/> Pico observado</span><strong>{peak?pretty(peak.day):'—'}</strong><b>{peak?labelNotes(peak.total):'Sin registro'}</b><small>{peakDays.length>1?'Máximo compartido · '+peakDays.length+' días':elapsed!==null&&elapsed>0?elapsed+' días desde '+(documented?'el inicio':'el primer registro'):peak?'Mismo día':'—'}</small>
       </button>
     </div>
     {peak&&beginning&&<div className="coverageContrast"><div className="coverageContrastHead"><strong>{documented?'Inicio vs. pico de cobertura':'Primer registro vs. pico de cobertura'}</strong><span>{peak.total>startVolume?'+'+(peak.total-startVolume)+' '+((peak.total-startVolume)===1?'nota':'notas')+' en el pico':'Mismo volumen máximo'}</span></div>
       <div className="coverageContrastRow"><span>{documented?'Inicio':'Primera'}</span><span className="coverageContrastTrack"><i className="coverageContrastStart" style={{width:(100*startVolume/maximum)+'%'}}/></span><b>{startVolume} / {maximum}</b></div>
       <div className="coverageContrastRow"><span>Pico</span><span className="coverageContrastTrack"><i className="coverageContrastPeak" style={{width:'100%'}}/></span><b>{peak.total} / {maximum}</b></div>
       <small>{startVolume===0?'Sin publicaciones registradas al inicio; esto no prueba ausencia de cobertura real.':(documented?'El inicio representa el ':'El primer registro representa el ')+Math.round(100*startVolume/maximum)+'% del volumen máximo de la muestra.'}</small>
     </div>}
   </div>
   <div className="coveragePlotIntro"><span>{percent?'Composición de cada día (no volumen)':'Publicaciones registradas por día'}</span><span className="coveragePlotKey"><i className="coverageKeyStart"/> Inicio/primer registro <i className="coverageKeyPeak"/> Pico</span></div>
   <div className="coveragePlot" aria-label="Cronología completa sin desplazamiento lateral">
     <div className="coverageAxis" aria-hidden="true"><span>{percent?'100%':maximum}</span><span>{percent?'50%':Number((maximum/2).toFixed(1))}</span><span>0</span></div>
     <div className="coveragePlotBody">
       <div className="coverageBars" style={{gridTemplateColumns:`repeat(${days.length},minmax(0,1fr))`,columnGap:days.length>50?'0':undefined}}>
       {days.map(d=>{
         const isStart=d.day===beginning?.day,isFirst=d.day===first?.day,isPeak=peakDays.includes(d.day);
         const classes=['coverageDay',active.day===d.day?'isActive':'',isStart?'isStart':'',isFirst?'isFirst':'',isPeak?'isPeak':''].join(' ');
         return <button className={classes} type="button" key={d.day} aria-pressed={active.day===d.day} data-day={d.day}
           title={formatDay(d.day)+' · '+labelNotes(d.total)+(milestoneName(d.day)?' · '+milestoneName(d.day):'')}
           aria-label={formatDay(d.day)+': '+labelNotes(d.total)+(milestoneName(d.day)?'. '+milestoneName(d.day):'')} onClick={()=>setSelected(d.day)}>
           <span className="coverageStack" style={{height:`${percent?(d.total?100:0):d.total/maximum*100}%`}}>
             {d.sources.filter(s=>top.includes(s.name)).map(s=><span key={s.name} title={s.name+': '+s.count} style={{background:color(s.name),flex:s.count}}/>)}
             {d.sources.some(s=>!top.includes(s.name))&&<span title="Otros medios" style={{background:'#818b9a',flex:d.sources.filter(s=>!top.includes(s.name)).reduce((t,s)=>t+s.count,0)}}/>}
           </span>
           {!d.total&&<span className="coverageZeroMark"/>}
         </button>
       })}
       </div>
       <div className="coverageXAxis" aria-hidden="true">{ticks.map(i=><span key={i} style={{left:((i+.5)/days.length)*100+'%',transform:i===0?'translateX(0)':i===days.length-1?'translateX(-100%)':'translateX(-50%)'}}>{pretty(days[i].day)}</span>)}</div>
     </div>
   </div>
   <div className="coverageLegend">{top.map(name=><span key={name}><i style={{background:color(name)}}/>{name}</span>)}{totals.length>6&&<span><i style={{background:'#818b9a'}}/>Otros medios</span>}</div>
   <div className="coverageDayDetail">
     <div className="coverageDetailHeader"><div><h4>{formatDay(active.day)}{milestoneName(active.day)?' · '+milestoneName(active.day):''}</h4><small>{labelNotes(active.total)} registradas · {active.sources.length} medios</small></div>
       <label className="coverageDatePicker">Explorar fecha<select aria-label="Seleccionar fecha de cobertura" value={active.day} onChange={e=>setSelected(e.target.value)}>{days.map(d=><option value={d.day} key={d.day}>{pretty(d.day)} · {d.total} notas{milestoneName(d.day)?' · '+milestoneName(d.day):''}</option>)}</select></label></div>
     {active.sources.length?active.sources.map(s=><div className="coverageSourceRank" key={s.name}><span><i style={{background:color(s.name)}}/>{s.name}</span><span className="coverageRankTrack"><i style={{width:`${s.count/active.total*100}%`,background:color(s.name)}}/></span><b>{s.count} · {Math.round(s.count/active.total*100)}%</b></div>):<p>No hay publicaciones registradas para este día en la muestra.</p>}
   </div><small className="coverageFootnote">Volumen observado, no audiencia ni ubicación en portada. Un día sin registros no demuestra ausencia de cobertura.</small>
 </section>;
}
