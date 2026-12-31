import { useState,useRef,useEffect } from 'react';
import type { Article } from '../../shared/edition';
import { coverageByDay } from '../../shared/coverage-chart';
import './coverage-chart.css';
const palette=['#16877b','#377be3','#f3a950','#a98ae9','#e06f82','#5da9c5'];
const pretty=(d:string)=>new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'));
export function CoverageByDate({articles,archive=false,priority}:{articles:Pick<Article,'source'|'date'|'link'|'official'>[];archive?:boolean;priority?:number}) {
 const {days,peak,totals}=coverageByDay(articles);
 const [selected,setSelected]=useState<string|null>(null);
 const [percent,setPercent]=useState(false);
 const active=days.find(d=>d.day===selected)??peak;
 const scroll=useRef<HTMLDivElement>(null);
 useEffect(()=>{const box=scroll.current;const button=box?.querySelector<HTMLElement>('.coverageDay.isActive');if(box&&button){box.scrollLeft+=button.getBoundingClientRect().left-box.getBoundingClientRect().left-box.clientWidth/2+button.offsetWidth/2;}},[active?.day]);
 if(!peak||!active)return <section className="coverageChart"><h3>Relevancia mediática por fecha</h3><p>Aún no hay publicaciones de medios para graficar.</p></section>;
 const top=totals.slice(0,6).map(s=>s.name);
 const color=(name:string)=>top.includes(name)?palette[top.indexOf(name)]:'#818b9a';
 const maximum=Math.max(1,peak.total);
 return <section className="coverageChart" aria-label="Evolución de cobertura por medio">
   <div className="coverageChartHead"><div><span className="coverageKicker">EVOLUCIÓN DE COBERTURA</span><h3>¿Qué medios dieron más cobertura?</h3><p>Publicaciones detectadas por día · hora de Chile{archive?' · marcas del archivo':''}</p></div>
   <div className="coverageModes" role="group" aria-label="Unidad del gráfico"><button type="button" aria-pressed={!percent} onClick={()=>setPercent(false)}>Notas</button><button type="button" aria-pressed={percent} onClick={()=>setPercent(true)}>% del día</button></div></div>
   {priority!==undefined&&<div className="coveragePriority"><b>Importancia del acontecimiento: {Math.round(priority)}/100</b><span>Valoración temática, independiente del volumen de prensa.</span></div>}
   <div className="coveragePeak"><b>Pico registrado · {pretty(peak.day)}</b><span>{peak.total} {peak.total===1?'nota':'notas'} · {peak.sources.length} medios</span></div>
   <div className="coverageJump"><button type="button" onClick={()=>setSelected(days[0].day)}>Primera fecha</button><button type="button" onClick={()=>setSelected(peak.day)}>Ir al pico</button></div>
   <div className="coveragePlot" aria-label="Gráfico de barras por fecha, selecciona un día">
    <div className="coverageAxis" aria-hidden="true"><span>{percent?'100%':maximum}</span><span>{percent?'50%':maximum/2}</span><span>0</span></div>
    <div className="coverageScroll" ref={scroll}><div className="coverageBars" style={{gridTemplateColumns:`repeat(${days.length},minmax(42px,1fr))`}}>
     {days.map(d=><button className={'coverageDay '+(active.day===d.day?'isActive':'')} type="button" key={d.day} aria-pressed={active.day===d.day} aria-label={`${pretty(d.day)}: ${d.total} publicaciones de ${d.sources.length} medios`} onClick={()=>setSelected(d.day)}>
      <span className="coverageCount">{d.total}</span><span className="coverageBarZone"><span className="coverageStack" style={{height:`${(percent?(d.total?100:0):d.total/maximum*100)}%`}}>
       {d.sources.filter(s=>top.includes(s.name)).map(s=><span key={s.name} title={s.name+': '+s.count} style={{background:color(s.name),flex:s.count}}/>)}
       {d.sources.some(s=>!top.includes(s.name))&&<span title="Otros medios" style={{background:'#818b9a',flex:d.sources.filter(s=>!top.includes(s.name)).reduce((t,s)=>t+s.count,0)}}/>}
      </span></span><span className="coverageDate">{pretty(d.day)}</span>
     </button>)}
    </div></div>
   </div>
   <div className="coverageLegend">{top.map(name=><span key={name}><i style={{background:color(name)}}/>{name}</span>)}{totals.length>6&&<span><i style={{background:'#818b9a'}}/>Otros medios</span>}</div>
   <div className="coverageDayDetail"><div><h4>{pretty(active.day)}{active.day===peak.day?' · Pico':''}</h4><small>{active.total} publicaciones registradas</small></div>
   {active.sources.length?active.sources.map(s=><div className="coverageSourceRank" key={s.name}><span><i style={{background:color(s.name)}}/>{s.name}</span><span className="coverageRankTrack"><i style={{width:`${s.count/active.total*100}%`,background:color(s.name)}}/></span><b>{s.count} · {Math.round(s.count/active.total*100)}%</b></div>):<p>No hay publicaciones registradas para este día en la muestra.</p>}
   </div><small className="coverageFootnote">Volumen observado, no audiencia, ubicación en portada ni intención editorial. Un día sin registros no demuestra ausencia de cobertura.</small>
 </section>;
}
