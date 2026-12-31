import { coverageByDay, localDay } from './coverage-chart.ts';
import { eventStartFor,type EventStart } from './event-starts.ts';
import type { Article } from './edition.ts';
export type InsightArticle = Pick<Article,'source'|'date'|'link'|'official'>;
const dateFormatter = new Intl.DateTimeFormat('es-CL',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
export const formatDay=(day:string)=>dateFormatter.format(new Date(day+'T00:00:00Z'));
const listFormatter = new Intl.ListFormat('es-CL',{style:'long',type:'conjunction'});
const plural=(n:number)=> n===1?'publicación':'publicaciones';
const daysBetween=(a:string,b:string)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
type SourceFirst={day:string;names:string[]};
export function coverageInsight(id:string,articles:InsightArticle[],archive=false,eventStart?:EventStart){
  const start=eventStart??eventStartFor(id);
  const {days,peak}=coverageByDay(articles);
  const firstBySource=new Map<string,string>();
  for(const a of articles){
    if(a.official||!a.link||!Number.isFinite(Date.parse(a.date)))continue;
    const day=localDay(a.date);
    const prev=firstBySource.get(a.source);
    if(!prev||day<prev)firstBySource.set(a.source,day);
  }
  const grouped=new Map<string,string[]>();
  for(const [name,day] of firstBySource)grouped.set(day,[...(grouped.get(day)??[]),name]);
  const groups:SourceFirst[]=[...grouped].sort(([a],[b])=>a.localeCompare(b)).map(([day,names])=>({day,names:names.sort((a,b)=>a.localeCompare(b,'es'))}));
  const first=groups[0]??null;
  // Show two distinct later dates and at most three outlets per date.
  // This illustrates observed additions, not unobserved absences.
  const later=groups.slice(1,3);
  const firstLink=first?articles.find(a=>!a.official&&a.link.startsWith("https://")&&Number.isFinite(Date.parse(a.date))&&localDay(a.date)===first.day)?.link:undefined;
  const tied=peak?days.filter(d=>d.total===peak.total):[];
  const names=(a:string[])=>a.length>3?a.slice(0,3).join(', ')+' y '+(a.length-3)+' más':listFormatter.format(a);
  const startText=start?`El primer hito documentado fue el ${formatDay(start.day)} (${start.label}).`:'RadarChile no ha verificado la fecha exacta del hecho.';
  const firstText=first?`La primera ${archive?'marca de prensa en el archivo':'publicación de prensa localizada'} en esta muestra es del ${formatDay(first.day)}, con ${names(first.names)}.`:'No hay publicaciones de prensa fechadas en la muestra.';
  const between=later.length?`La primera nota registrada de ${later.map(g=>`${names(g.names)} es del ${formatDay(g.day)}`).join('; la de ')}.`:'';
  const peakText=peak?(tied.length>1?`El máximo diario observado fue de ${peak.total} ${plural(peak.total)}, en ${tied.length} días empatados (el primero, ${formatDay(peak.day)}).`:`El pico observado fue el ${formatDay(peak.day)}, con ${peak.total} ${plural(peak.total)}.`):'Todavía no hay un pico de cobertura de prensa.';
  const gap=start&&first&&daysBetween(start.day,first.day)>=0?daysBetween(start.day,first.day):null;
  const paragraphs=[
    [startText,firstText,between,peakText].filter(Boolean).join(' '),
    [startText,firstText,between,peakText.replace('El pico observado fue','La mayor concentración de publicaciones se registró')].filter(Boolean).join(' ')
  ];
  // The key changes whenever narrative facts change. It is for matching cached AI wording,
  // not authentication. Include dates/names/counts, and no article text.
  const fingerprint=JSON.stringify([id,archive,start?.day,start?.label,first,later,peak?.day,peak?.total,tied.length]);
  return {start,first,later,peak,tied,paragraphs,fingerprint,gap,archive,firstLink};
}

/** Parse an exact list of variant indexes. Never publish prose supplied by a model
 * without a fact guard; all permissible narratives are grounded in the graph data. */
export function parseChoices(raw:unknown,count:number):number[]|null{
 const r=raw as {response?:string;choices?:{message?:{content?:string}}[]};
 const text=typeof raw==='string'?raw:r?.response??r?.choices?.[0]?.message?.content??'';
 if(typeof text!=='string')return null;
 const clean=text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,'').replace(/\s*\x60\x60\x60$/,'');
 try{
  const result=JSON.parse(clean);
  const values=Array.isArray(result)?result:result.variants;
  return Array.isArray(values)&&values.length===count&&values.every(v=>v===0||v===1)?values:null;
 }catch{return null;}
}
