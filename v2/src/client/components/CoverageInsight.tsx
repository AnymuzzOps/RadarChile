import { useEffect, useState } from 'react';
import { coverageInsight,formatDay,type InsightArticle } from '../../shared/coverage-insight';
import type { EventStart } from '../../shared/event-starts';
import './coverage-insight.css';
type Choice={fingerprint:string;variant:number;generatedAt:string};
export function CoverageInsight({id,articles,archive=false,eventStart}:{id:string;articles:InsightArticle[];archive?:boolean;eventStart?:EventStart}){
 const insight=coverageInsight(id,articles,archive,eventStart);
 const [choice,setChoice]=useState<Choice|null>(null);
 useEffect(()=>{
  let active=true;
  // The API serves only already-generated, cached commentary. No AI inference on visits.
  if(archive){setChoice(null);return;}
  const refresh=()=>fetch('/api/commentary').then(r=>r.ok?r.json():null).then((data:{choices?:Record<string,Choice>}|null)=>{
    if(active)setChoice(data?.choices?.[id]??null);
  }).catch(()=>{if(active)setChoice(null);});
  void refresh();
  const timer=setInterval(()=>{if(!document.hidden)void refresh()},180000);
  return()=>{active=false;clearInterval(timer);};
 },[id,archive,insight.fingerprint]);
 const variant=choice?.fingerprint===insight.fingerprint&&Number.isInteger(choice.variant)&&choice.variant>=0&&choice.variant<insight.paragraphs.length?choice.variant:null;
 return <section className="radarInsight" aria-label="Comentario RadarChile">
  <div className="radarInsightHead"><span className="radarInsightMark" aria-hidden="true">✦</span><div><h3>Comentario RadarChile</h3><small>{variant!==null?'Redacción asistida por IA · datos comprobados':'Comentario automático · basado en datos de cobertura'}</small></div></div>
  <div className="radarInsightFacts">
    <div><small>Inicio del acontecimiento</small><strong>{insight.start?formatDay(insight.start.day):'No confirmado'}</strong>{insight.start&&<a href={insight.start.sourceUrl} target="_blank" rel="noreferrer">{insight.start.label} · {insight.start.sourceName} ↗</a>}</div>
    <div><small>{archive?'Primer registro del archivo':'Primera publicación registrada'}</small><strong>{insight.first?formatDay(insight.first.day):'Sin registro'}</strong>{insight.firstLink&&<a href={insight.firstLink} target="_blank" rel="noreferrer">Ver primera fuente ↗</a>}{insight.gap!==null&&insight.gap>0&&<span>{insight.gap} {insight.gap===1?'día':'días'} desde el inicio documentado</span>}</div>
    <div><small>Pico de cobertura observado</small><strong>{insight.peak?formatDay(insight.peak.day):'Sin registro'}</strong>{insight.peak&&<span>{insight.peak.total} {insight.peak.total===1?'publicación':'publicaciones'}{insight.tied.length>1?' · máximo compartido':''}</span>}</div>
  </div>
  <p>{insight.paragraphs[variant??0]}</p>
  <small className="radarInsightCaveat">{archive?'Las marcas de archivo pueden corresponder a la lectura de las notas. ':'Las fechas corresponden a publicaciones de la muestra. '}La reconstrucción histórica es parcial: una fecha sin registros no demuestra ausencia de cobertura ni permite afirmar que un medio informó tarde.</small>
 </section>;
}
