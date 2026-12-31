import type {Article,Edition,Story,SourceState} from './edition.ts';
import {SOURCES} from './sources.ts';
import {localDay} from './coverage-chart.ts';

export type AuditState='early'|'later'|'review'|'pending'|'unknown';
export interface MediaAuditRow {name:string;state:AuditState;firstDay?:string;delayDays?:number;notes:number;channel?:SourceState;homepage?:string;reason:string}
const DAY=86400000;
const dateMs=(s:string|undefined|null)=>s?Date.parse(s):NaN;
const calendarDiff=(a:string,b:string)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/DAY);
const pressNotes=(articles:Article[])=>{
 const seen=new Set<string>();
 return articles.filter(a=>{
  if(a.official||!a.link||!Number.isFinite(dateMs(a.date)))return false;
  const key=a.source+'|'+a.link.replace(/#.*$/,'');
  if(seen.has(key))return false;seen.add(key);return true;
 }).sort((a,b)=>dateMs(a.date)-dateMs(b.date));
};

/**
 * Compare observed first reports against one another, not against a presumed
 * duty to publish. A missed match is only labelled for review when the event is
 * material, recent, independently reported by ≥3 outlets and has had ≥24h
 * since its first recent report, AND the outlet's latest nonempty feed was
 * accessible after that report. Never infer absence, ownership or motive.
 */
export function mediaAudit(story:Story,edition:Pick<Edition,'channels'|'lastIngestAt'|'cut'>,now=new Date()){
 const articles=pressNotes(story.articles),first=articles[0],firstDay=first?localDay(first.date):undefined;
 const cut=dateMs(edition.lastIngestAt??edition.cut);
 const nowMs=now.getTime(),reference=Number.isFinite(cut)?Math.min(cut,nowMs):nowMs;
 const recent=articles.filter(a=>dateMs(a.date)>=reference-7*DAY&&dateMs(a.date)<=reference+5*60000);
 const recentFirst=recent[0],recentMedia=new Set(recent.map(a=>a.source));
 const recentDay=recentFirst?localDay(recentFirst.date):undefined;
 const elapsed=recentFirst?(recentFirst.dateOnly?calendarDiff(recentDay!,localDay(new Date(reference).toISOString()))>=2:reference-dateMs(recentFirst.date)>=DAY):false;
 const reviewReady=story.origin!=='Kimün'&&story.score>=60&&recentMedia.size>=3&&elapsed&&!!recentFirst;
 const names=new Set<string>();
 for(const source of edition.channels){
  if(source.official)continue;
  const def=SOURCES.find(s=>s.name===source.name);
  if(!source.regional||def?.region===story.region)names.add(source.name);
 }
 for(const a of articles)names.add(a.source);
 const rows:MediaAuditRow[]=[...names].map((name):MediaAuditRow=>{
  const channel=edition.channels.find(c=>c.name===name&&!c.official),def=SOURCES.find(s=>s.name===name&&s.type!=='oficial');
  const matching=articles.filter(a=>a.source===name),firstArticle=matching[0];
  const base={name,notes:matching.length,channel,homepage:def?.homepage};
  if(firstArticle&&firstDay){
   const found=localDay(firstArticle.date),delayDays=calendarDiff(firstDay,found);
   return {...base,state:delayDays===0?'early':'later',firstDay:found,delayDays,reason:delayDays===0?'Primera fecha localizada en la muestra':'Primera fecha localizada posterior a la de otros medios'};
  }
  if(story.origin==='Kimün')return {...base,state:'unknown',reason:'Archivo histórico, sin consulta original verificable'};
  if(!channel||!channel.checked)return {...base,state:'unknown',reason:'Canal sin consulta verificable'};
  if(channel.status!=='ok'&&channel.status!=='unchanged')return {...base,state:'unknown',reason:'Consulta inaccesible o con error'};
  const success=dateMs(channel.success),checked=dateMs(channel.checked);
  if(!Number.isFinite(success)||!Number.isFinite(checked)||nowMs-success>2*3600000||success>nowMs+5*60000)return {...base,state:'unknown',reason:'Consulta vencida o sin éxito reciente'};
  if(channel.fetched<=0)return {...base,state:'unknown',reason:'Consulta sin publicaciones utilizables'};
  if(!recentFirst||success<dateMs(recentFirst.date)||checked<dateMs(recentFirst.date))return {...base,state:'unknown',reason:'Consulta anterior al registro reciente del hecho'};
  if(!reviewReady)return {...base,state:'pending',reason:'Aún no reúne los criterios de alerta de seguimiento'};
  return {...base,state:'review',reason:'Sin coincidencia localizada en la consulta vigente'};
 });
 const order:Record<AuditState,number>={early:0,later:1,review:2,pending:3,unknown:4};
 rows.sort((a,b)=>order[a.state]-order[b.state]||(a.delayDays??0)-(b.delayDays??0)||b.notes-a.notes||a.name.localeCompare(b.name,'es'));
 const counts={early:0,later:0,review:0,pending:0,unknown:0};
 for(const row of rows)counts[row.state]++;
 return {rows,counts,firstDay,recentDay,reviewReady,recentMedia:recentMedia.size};
}

export function compareMedia(edition:Edition,now=new Date()){
 const cases=edition.cover.map(id=>edition.stories.find(s=>s.id===id)).filter((s):s is Story=>!!s);
 const audits=cases.map(s=>({story:s,...mediaAudit(s,edition,now)}));
 return edition.channels.filter(c=>!c.official).map(channel=>{
   const observations=audits.flatMap(a=>{const row=a.rows.find(r=>r.name===channel.name);return row?[{title:a.story.title,id:a.story.id,state:row.state}]:[]});
   const covered=observations.filter(o=>o.state==='early'||o.state==='later').length;
   const early=observations.filter(o=>o.state==='early').length;
   const review=observations.filter(o=>o.state==='review').length;
   const insufficient=observations.filter(o=>o.state==='pending'||o.state==='unknown').length;
   return {name:channel.name,covered,early,review,insufficient,applicable:observations.length,observations};
 }).filter(r=>r.applicable>0).sort((a,b)=>b.covered-a.covered||b.early-a.early||a.review-b.review||a.name.localeCompare(b.name,'es'));
}
