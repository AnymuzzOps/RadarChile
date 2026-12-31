import {useId,useState} from 'react';
import {ArrowUpRight} from 'lucide-react';
import type {Story} from '../shared/edition';
import {coverageByDay,coveragePeriods} from '../shared/coverage-chart';

const compactDay=(d:string)=>new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'short',year:'2-digit',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z')).replaceAll('.','');

export function HeroCoverage({story,start,onOpen}:{story:Story;start?:string;onOpen:()=>void}){
 const clip='hero-coverage-'+useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const {days,peak}=coverageByDay(story.articles,start);
 const {periods,unit}=coveragePeriods(days);
 const [hover,setHover]=useState<string|null>(null);
 const hovered=periods.find(p=>p.day===hover);
 const hoverSources=hovered?[...hovered.sources].sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'es')):[];
 const newsDays=days.filter(d=>d.total>0).length;
 const startDay=start??days.find(d=>d.total>0)?.day;
 const startVolume=days.find(d=>d.day===startDay)?.total??0;
 const maximum=Math.max(1,...periods.map(p=>p.total));
 const width=466/Math.max(1,periods.length);
 const points=periods.map((p,i)=>({x:7+(i+.5)*width,y:116-100*p.total/maximum}));
 const score=Math.max(0,Math.min(100,Math.round(story.score)));
 const smooth=points.map((p,i)=>{if(i===0)return 'M '+p.x+' '+p.y;const last=points[i-1],mid=(last.x+p.x)/2;return 'C '+mid+' '+last.y+' '+mid+' '+p.y+' '+p.x+' '+p.y}).join(' ');
 const area=points.length?'M 7 116 L 7 '+points[0].y+' L '+points[0].x+' '+points[0].y+smooth.replace(/^M [\d.]+ [\d.]+/,'')+' L 473 '+points.at(-1)!.y+' L 473 116 Z':'';
 return <aside className="heroCoverage" aria-label="Vista rápida de cobertura">
   <div className="heroCoverageHead"><h3>Cobertura en el tiempo</h3><button type="button" className="heroCoverageLink" onClick={onOpen} aria-label="Abrir gráfico completo">Ver detalle <ArrowUpRight size={15}/></button></div>
   <div className="heroCoverageStats"><div><small>Importancia</small><strong>{score}<em>/100</em></strong></div><div><small>Días con noticias</small><strong>{newsDays}<em>/{days.length}</em></strong></div></div>
   {periods.length?<div className="heroMiniGraph" onPointerLeave={()=>setHover(null)}>
     <svg viewBox="0 0 480 128" role="img" aria-label={'Cobertura registrada por '+unit+' e importancia actual. '+newsDays+' días con noticias.'} preserveAspectRatio="none">
      <defs><clipPath id={clip}>{periods.map((p,i)=>p.total>0&&<rect key={p.day} x={7+i*width} y="14" width={width} height="104"/>)}</clipPath></defs>
      {periods.map((p,i)=>p.total>0&&<rect key={p.day} className="heroMiniBand" data-day={p.day} x={7+i*width+Math.min(.4,width*.08)} y="16" width={Math.max(.2,width-Math.min(.8,width*.16))} height="100"/>)}
      {[16,66,116].map(y=><line key={y} x1="7" x2="473" y1={y} y2={y} className="heroMiniGrid"/>)}
      <line x1="7" x2="473" y1={116-score} y2={116-score} className="heroMiniImportance"/>
      <path d={area} clipPath={'url(#'+clip+')'} className="heroMiniFill"/><path d={smooth} className="heroMiniLine"/>
      {periods.map((p,i)=>{
       const point=points[i],isStart=!!startDay&&p.day<=startDay&&startDay<=p.end,isPeak=!!peak&&p.day<=peak.day&&peak.day<=p.end;
       return <g key={p.day} data-day={p.day} onPointerEnter={e=>{if(e.pointerType!=='touch')setHover(p.day)}}><title>{compactDay(p.day)} · {p.total} publicaciones{p.sources.length?' · '+p.sources.map(s=>s.name+' ('+s.count+')').join(', '):''}</title>{(isStart||isPeak)&&<line x1={point.x} x2={point.x} y1="16" y2="116" className={isStart?'heroMiniStart':'heroMiniPeak'}/>}
        {p.total>0&&<circle className="heroMiniDot" cx={point.x} cy={point.y} r={isPeak?4.5:2.6}/>}
        {p.total===0&&isStart&&<circle cx={point.x} cy={point.y} r="3.6" className="heroMiniStartDot"/>}
        <rect className="heroMiniHit" x={7+i*width} y="14" width={width} height="104" fill="transparent"/>
       </g>
      })}
     </svg>
     {hovered&&<div className="heroMiniTooltip" role="tooltip"><strong>{compactDay(hovered.day)}{hovered.end!==hovered.day?' – '+compactDay(hovered.end):''}</strong><small>{hovered.total} notas · {hovered.sources.length} medios</small>{hoverSources.length?<div>{hoverSources.slice(0,8).map(s=><span key={s.name}>{s.name} <b>{s.count}</b></span>)}{hoverSources.length>8&&<small>+ {hoverSources.length-8} medios en el gráfico completo</small>}</div>:<small>Sin publicaciones registradas.</small>}</div>}
     <div className="heroMiniLegend"><span><i/> Notas/{unit}</span><span><i className="heroLegendImportance"/> Importancia actual</span></div>
   </div>:<p className="heroMiniEmpty">Aún no hay publicaciones fechadas.</p>}
   <div className="heroCoverageDates"><div><small>{start?'Inicio documentado':'Primer registro'}</small><strong>{startDay?compactDay(startDay):'Sin fecha'}</strong><span>{startVolume} notas</span></div><div><small>Pico diario</small><strong>{peak?compactDay(peak.day):'—'}</strong><span>{peak?.total??0} notas</span></div></div>
 </aside>;
}
