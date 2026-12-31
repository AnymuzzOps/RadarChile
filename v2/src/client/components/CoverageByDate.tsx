import { useId,useState } from 'react';
import type { Article } from '../../shared/edition';
import { coverageByDay,coveragePeriods,localDay } from '../../shared/coverage-chart';
import { eventStartFor,type EventStart } from '../../shared/event-starts';
import { formatDay } from '../../shared/coverage-insight';
import './coverage-chart.css';

const palette=['#20b8a5','#6095ed','#f3ba62','#ad96eb','#ed8597','#68b8d2'];
const pretty=(d:string)=>new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z')).replaceAll('.','');
const distance=(from:string,to:string)=>Math.round((Date.parse(to+'T00:00:00Z')-Date.parse(from+'T00:00:00Z'))/86400000);
const labelNotes=(n:number)=>n===1?'1 publicación':n+' publicaciones';

export function CoverageByDate({id,articles,archive=false,priority,eventStart}:{id?:string;articles:(Pick<Article,'source'|'date'|'link'|'official'>&Partial<Pick<Article,'title'|'ref'>>)[];archive?:boolean;priority?:number;eventStart?:EventStart}) {
 const documented=eventStart??(id?eventStartFor(id):undefined);
 const {days,peak,totals}=coverageByDay(articles,documented?.day);
 const first=days.find(d=>d.total>0);
 const beginning=documented?days.find(d=>d.day===documented.day):first;
 const [selected,setSelected]=useState<string|null>(null);
 const [percent,setPercent]=useState(false);
 const [mode,setMode]=useState<'curve'|'bars'>('curve');
 const [allActiveDays,setAllActiveDays]=useState(false);
 const [hover,setHover]=useState<{day:string;end:string;total:number;sources:{name:string;count:number}[];position:number;surface:'plot'|'strip'}|null>(null);
 const activeClip='coverage-active-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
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
 const daysWithNews=days.filter(d=>d.total>0);
 const visibleNewsDays=allActiveDays?daysWithNews:daysWithNews.slice(0,18);
 const selectableDays=days.filter(d=>d.total>0||d.day===beginning?.day||d.day===active.day||d.day===days.at(-1)?.day);
 const rangeLabel=days.length===1?formatDay(days[0].day):formatDay(days[0].day)+' – '+formatDay(days.at(-1)!.day);
 // Five time-axis ticks, with the entire daily series still represented as bars.
 // Exact milestone dates are identified above and highlighted on the plot.
 const {periods,unit}=coveragePeriods(days);
 const plotMaximum=Math.max(1,...periods.map(p=>p.total));
 const ticks=[...new Set(Array.from({length:Math.min(5,periods.length)},(_,i)=>Math.round(i*(periods.length-1)/Math.max(1,Math.min(5,periods.length)-1))))];
 const contains=(p:typeof periods[number],day:string|undefined)=>!!day&&p.day<=day&&day<=p.end;
 const periodLabel=(p:typeof periods[number])=>unit==='día'?formatDay(p.day):formatDay(p.day)+' – '+formatDay(p.end);
 const selectedDay=(p:typeof periods[number])=>contains(p,peak?.day)?peak!.day:contains(p,beginning?.day)?beginning!.day:p.selectDay;
 const bandWidth=940/periods.length;
 const points=periods.map((p,i)=>({x:30+(i+.5)*bandWidth,y:205-180*p.total/plotMaximum}));
 const smooth=points.map((p,i)=>{if(!i)return 'M '+p.x+' '+p.y;const last=points[i-1],mid=(last.x+p.x)/2;return 'C '+mid+' '+last.y+' '+mid+' '+p.y+' '+p.x+' '+p.y}).join(' ');
 const areaPath='M 30 205 L 30 '+points[0].y+' L '+points[0].x+' '+points[0].y+smooth.replace(/^M [\d.]+ [\d.]+/,'')+' L 970 '+points.at(-1)!.y+' L 970 205 Z';
 const score=priority===undefined?null:Math.min(100,Math.max(0,Math.round(priority)));
 const showPeriod=(p:typeof periods[number],i:number)=>setHover({day:p.day,end:p.end,total:p.total,sources:[...p.sources].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'es')),position:(i+.5)/periods.length*100,surface:'plot'});
 const showDay=(d:typeof days[number],i:number)=>setHover({day:d.day,end:d.day,total:d.total,sources:d.sources,position:(i+.5)/days.length*100,surface:'strip'});
 const seenLinks=new Set<string>();
 const dateArticles=articles.filter(a=>{if(!a.link||!Number.isFinite(Date.parse(a.date))||localDay(a.date)!==active.day)return false;const key=a.source+'|'+a.link.replace(/#.*$/,'');if(seenLinks.has(key))return false;seenLinks.add(key);return true;}).sort((a,b)=>Number(Boolean(a.official))-Number(Boolean(b.official))||a.source.localeCompare(b.source,'es')||Date.parse(a.date)-Date.parse(b.date));
 const press=dateArticles.filter(a=>!a.official),official=dateArticles.filter(a=>a.official);
 const articleLinks=(list:typeof dateArticles)=>list.map(a=><a className="coverageArticleLink" key={a.source+'|'+a.link} href={a.link} target="_blank" rel="noopener noreferrer"><div><small><i style={{background:color(a.source)}}/>{a.source}{a.official?' · Oficial':''}</small><strong>{a.title||'Abrir publicación'}</strong></div><span aria-hidden="true">↗</span></a>);
 const tooltip=hover?<div role="tooltip" className="coverageHoverTooltip" style={{left:'clamp(130px, '+hover.position+'%, calc(100% - 130px))'}}><strong>{hover.day===hover.end?formatDay(hover.day):pretty(hover.day)+' – '+pretty(hover.end)}</strong><small>{labelNotes(hover.total)} · {hover.sources.length} medios</small>{hover.sources.length?<div className="coverageHoverSources">{hover.sources.slice(0,12).map(s=><span key={s.name}><i style={{background:color(s.name)}}/><b>{s.name}</b><em>{s.count}</em></span>)}{hover.sources.length>12&&<span>+ {hover.sources.length-12} medios en el detalle</span>}</div>:<p>Sin publicaciones registradas</p>}<small>{hover.day===hover.end?'Selecciona la fecha para ver las notas.':'Selecciona el período o una fecha concreta.'}</small></div>:null;
 return <section className="coverageChart" aria-label="Evolución de cobertura por medio">
   <div className="coverageChartHead"><div><span className="coverageKicker">EVOLUCIÓN COMPLETA</span><h3>¿Qué medios dieron más cobertura?</h3><p>{rangeLabel} · {days.length} {days.length===1?'día':'días'}{archive?' · marcas del archivo':''}</p></div>
   <div className="coverageModes" role="group" aria-label="Tipo de gráfico"><button type="button" aria-pressed={mode==='curve'} onClick={()=>setMode('curve')}>Curvas</button><button type="button" aria-pressed={mode==='bars'} onClick={()=>setMode('bars')}>Medios</button></div></div>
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
   <div className="coveragePlotIntro"><span>{mode==='curve'?'Cobertura registrada por '+unit+' · escala izquierda':percent?'Composición por '+unit+' (no volumen)':'Publicaciones registradas por '+unit}</span>{mode==='bars'&&<div className="coverageModes" role="group" aria-label="Unidad del gráfico"><button type="button" aria-pressed={!percent} onClick={()=>setPercent(false)}>Notas</button><button type="button" aria-pressed={percent} onClick={()=>setPercent(true)}>%</button></div>}</div>
   {mode==='curve'?<div className="coverageCurve"><div className="curveLegend"><span><i className="curveCoverage"/> Cobertura ({unit})</span><span><i className="curveActiveLegend"/> {unit==='día'?'Día':'Período'} con publicaciones</span><span><i className="curveEmptyLegend"/> Sin registros</span>{score!==null&&<span><i className="curveImportance"/> Importancia actual ({score}/100) · referencia</span>}</div><div className="coverageHoverFrame" onPointerLeave={()=>setHover(null)}><div className="curveFrame"><div className="curveAxisLabels"><span>{plotMaximum}</span><span>{Math.round(plotMaximum/2)}</span><span>0</span></div><svg viewBox="30 20 940 190" role="img" aria-label="Curva de cobertura comparada con la importancia actual del acontecimiento" preserveAspectRatio="none">
    <defs><clipPath id={activeClip}>{periods.map((p,i)=>p.total>0&&<rect key={p.day} x={30+i*bandWidth} y="24" width={bandWidth} height="182"/>)}</clipPath></defs>
    {periods.map((p,i)=>p.total>0&&<rect key={p.day} data-day={p.day} className="curveActiveBand" x={30+i*bandWidth+Math.min(.6,bandWidth*.08)} y="25" width={Math.max(0,bandWidth-Math.min(1.2,bandWidth*.16))} height="180"><title>{periodLabel(p)} · {labelNotes(p.total)}</title></rect>)}
    {[0,.5,1].map(f=><g key={f}><line x1="30" x2="970" y1={205-180*f} y2={205-180*f} stroke="currentColor" opacity=".13"/></g>)}
    {score!==null&&<g><line className="curveImportanceLine" x1="30" x2="970" y1={205-1.8*score} y2={205-1.8*score}/><circle cx="30" cy={205-1.8*score} r="5" fill="#f3ba62"/></g>}
    <path d={areaPath} clipPath={'url(#'+activeClip+')'} className="curveFill"/><path d={smooth} className="curvePath"/>
    {periods.map((p,i)=>{const pt=points[i],start=contains(p,beginning?.day),isPeak=contains(p,peak?.day),chosen=contains(p,active.day);return <g key={p.day} data-day={p.day} data-has-news={p.total>0?'true':'false'} role="button" tabIndex={0} aria-label={periodLabel(p)+': '+labelNotes(p.total)} onPointerEnter={e=>{if(e.pointerType!=='touch')showPeriod(p,i)}} onFocus={()=>showPeriod(p,i)} onBlur={()=>setHover(null)} onClick={()=>{setSelected(selectedDay(p));setHover(null)}} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(selectedDay(p))}}}><title>{periodLabel(p)} · {labelNotes(p.total)}</title>{(start||isPeak||chosen)&&<line x1={pt.x} x2={pt.x} y1="25" y2="205" stroke={start?'#f3ba62':isPeak?'#20b8a5':'#818b9a'} strokeDasharray="4 4" opacity=".8"/>}{p.total>0?<circle className="curveNewsDot" cx={pt.x} cy={pt.y} r={isPeak||chosen?7:4.5} fill="#20b8a5" stroke={start?'#f3ba62':undefined}/>: (start||chosen)&&<circle className="curveZeroDot" cx={pt.x} cy={pt.y} r="5.5" stroke={start?'#e8a44a':'#818b9a'}/>}<rect x={pt.x-470/periods.length} y="24" width={940/periods.length} height="182" fill="transparent"/></g>})}
    </svg>{score!==null&&<div className="curveAxisLabels curveAxisImportance"><span>100</span><span>50</span><span>0</span></div>}</div>{hover?.surface==='plot'&&tooltip}</div><div className="curveDates">{ticks.map(i=><span key={i}>{pretty(periods[i].day)}</span>)}</div><small>La línea naranja representa el puntaje temático actual, no un historial de puntajes calculados en cada fecha. {unit!=='día'?'Vista agrupada por '+unit+' para mostrar todo el historial; abajo puedes explorar cada día.':''}</small></div>:
   <div className="coverageHoverFrame" onPointerLeave={()=>setHover(null)}><div className="coveragePlot" aria-label="Cronología completa sin desplazamiento lateral">
     <div className="coverageAxis" aria-hidden="true"><span>{percent?'100%':plotMaximum}</span><span>{percent?'50%':Number((plotMaximum/2).toFixed(1))}</span><span>0</span></div>
     <div className="coveragePlotBody">
       <div className="coverageBars" style={{gridTemplateColumns:`repeat(${periods.length},minmax(0,1fr))`,columnGap:periods.length>50?'0':undefined}}>
       {periods.map((d,i)=>{
         const isStart=contains(d,beginning?.day),isFirst=contains(d,first?.day),isPeak=peakDays.some(p=>contains(d,p));
         const classes=['coverageDay',contains(d,active.day)?'isActive':'',isStart?'isStart':'',isFirst?'isFirst':'',isPeak?'isPeak':''].join(' ');
         return <button className={classes} type="button" key={d.day} aria-pressed={contains(d,active.day)} data-day={d.day}
           title={periodLabel(d)+' · '+labelNotes(d.total)+(milestoneName(d.day)?' · '+milestoneName(d.day):'')}
           aria-label={periodLabel(d)+': '+labelNotes(d.total)+(milestoneName(d.day)?'. '+milestoneName(d.day):'')} onPointerEnter={e=>{if(e.pointerType!=='touch')showPeriod(d,i)}} onFocus={()=>showPeriod(d,i)} onBlur={()=>setHover(null)} onClick={()=>{setSelected(selectedDay(d));setHover(null)}}>
           <span className="coverageStack" style={{height:`${percent?(d.total?100:0):d.total/plotMaximum*100}%`}}>
             {d.sources.filter(s=>top.includes(s.name)).map(s=><span key={s.name} title={s.name+': '+s.count} style={{background:color(s.name),flex:s.count}}/>)}
             {d.sources.some(s=>!top.includes(s.name))&&<span title="Otros medios" style={{background:'#818b9a',flex:d.sources.filter(s=>!top.includes(s.name)).reduce((t,s)=>t+s.count,0)}}/>}
           </span>
           {!d.total&&<span className="coverageZeroMark"/>}
         </button>
       })}
       </div>
       <div className="coverageXAxis" aria-hidden="true">{ticks.map(i=><span key={i} style={{left:((i+.5)/periods.length)*100+'%',transform:i===0?'translateX(0)':i===periods.length-1?'translateX(-100%)':'translateX(-50%)'}}>{pretty(periods[i].day)}</span>)}</div>
     </div>
   </div>{hover?.surface==='plot'&&tooltip}</div>}
   <section className="coverageActiveDates" aria-label="Días con publicaciones registradas">
    <div className="coverageActiveHead"><strong><i/> Días con publicaciones</strong><span>{daysWithNews.length} de {days.length} días</span></div>
    <div className="coverageHoverFrame coverageDailyHover" onPointerLeave={()=>setHover(null)}><svg className="coverageDayStrip" viewBox="0 0 1000 22" preserveAspectRatio="none" role="img" aria-label={daysWithNews.length+' fechas con publicaciones de '+days.length+' días del historial'}>
      <rect className="coverageStripBase" x="0" y="2" width="1000" height="18" rx="3"/>
      {days.map((d,index)=>d.total>0&&<rect key={d.day} data-day={d.day} className="coverageStripNews" onPointerEnter={e=>{if(e.pointerType!=='touch')showDay(d,index)}} onClick={()=>{setSelected(d.day);setHover(null)}} x={Math.max(0,Math.min(1000-Math.max(2.1,1000/days.length-0.6),index*1000/days.length))} y="2" width={Math.max(2.1,1000/days.length-.6)} height="18" rx=".8"><title>{formatDay(d.day)} · {labelNotes(d.total)}</title></rect>)}
      <line className="coverageStripSelected" x1={(days.findIndex(d=>d.day===active.day)+.5)*1000/days.length} x2={(days.findIndex(d=>d.day===active.day)+.5)*1000/days.length} y1="0" y2="22"/>
    </svg>{hover?.surface==='strip'&&tooltip}</div>
    <div className="coverageStripBounds"><span>{pretty(days[0].day)}</span><span>{pretty(days.at(-1)!.day)}</span></div>
    {daysWithNews.length?<div className="coverageDateChips">{visibleNewsDays.map(d=><button className="coverageDateChip" key={d.day} type="button" aria-pressed={d.day===active.day} data-day={d.day} onClick={()=>setSelected(d.day)} title={formatDay(d.day)+' · '+labelNotes(d.total)} aria-label={formatDay(d.day)+': '+labelNotes(d.total)}><span>{pretty(d.day)}</span><b>{d.total}</b></button>)}{daysWithNews.length>18&&<button className="coverageMoreDates" type="button" aria-expanded={allActiveDays} onClick={()=>setAllActiveDays(v=>!v)}>{allActiveDays?'Ver menos':'Ver '+(daysWithNews.length-18)+' fechas más'}</button>}</div>:<small>Sin publicaciones registradas en la muestra.</small>}
   </section>
   <div className="coverageLegend">{top.map(name=><span key={name}><i style={{background:color(name)}}/>{name}</span>)}{totals.length>6&&<span><i style={{background:'#818b9a'}}/>Otros medios</span>}</div>
   <div className="coverageDayDetail">
     <div className="coverageDetailHeader"><div><h4>{formatDay(active.day)}{milestoneName(active.day)?' · '+milestoneName(active.day):''}</h4><small>{labelNotes(active.total)} registradas · {active.sources.length} medios</small></div>
       <label className="coverageDatePicker">Explorar fecha<select aria-label="Seleccionar fecha de cobertura" value={active.day} onChange={e=>setSelected(e.target.value)}>{selectableDays.map(d=><option value={d.day} key={d.day}>{pretty(d.day)} · {d.total} notas{milestoneName(d.day)?' · '+milestoneName(d.day):''}</option>)}</select><input type="date" aria-label="Elegir cualquier fecha del historial" min={days[0].day} max={days.at(-1)!.day} value={active.day} onChange={e=>{if(days.some(d=>d.day===e.target.value))setSelected(e.target.value)}}/></label></div>
     {active.sources.length?active.sources.map(s=><div className="coverageSourceRank" key={s.name}><span><i style={{background:color(s.name)}}/>{s.name}</span><span className="coverageRankTrack"><i style={{width:`${s.count/active.total*100}%`,background:color(s.name)}}/></span><b>{s.count} · {Math.round(s.count/active.total*100)}%</b></div>):<p>No hay publicaciones registradas para este día en la muestra.</p>}
     {(press.length>0||official.length>0)&&<section className="coverageArticleList" aria-label="Publicaciones de la fecha seleccionada"><h4>Noticias publicadas ese día <small>{press.length}</small></h4>{press.length?articleLinks(press):<p>Sin notas de prensa registradas.</p>}{official.length>0&&<><h4 className="coverageOfficialHeading">Comunicados oficiales <small>{official.length}</small></h4>{articleLinks(official)}</>}</section>}
   </div><small className="coverageFootnote">Volumen observado, no audiencia ni ubicación en portada. Un día sin registros no demuestra ausencia de cobertura.</small>
 </section>;
}
