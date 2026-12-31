import type {Article,Edition,Story,SourceState} from './edition.ts';
import {SOURCES} from './sources.ts';
import {localDay} from './coverage-chart.ts';

export type AuditState='early'|'later'|'review'|'pending'|'unknown';
export interface MediaAuditRow {name:string;state:AuditState;firstDay?:string;delayDays?:number;notes:number;channel?:SourceState;homepage?:string;reason:string;firstArticle?:Article;benchmarkArticle?:Article;afterBenchmark?:boolean;minimumLagHours?:number}
const DAY=86400000;
const HOUR=3600000;
// Fecha sin hora: usar una cota conservadora (máximo UTC−5 para la muestra chilena), nunca inventar una hora exacta.
const latestPossible=(a:Article)=>a.dateOnly?Date.parse(localDay(a.date)+'T00:00:00Z')+29*HOUR:dateMs(a.date);
const earliestPossible=(a:Article)=>a.dateOnly?Date.parse(localDay(a.date)+'T00:00:00Z')+2*HOUR:dateMs(a.date);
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
 * of direct public impact, recent, corroborated, and past a stated editorial
 * benchmark: 6 hours for public-health/environmental emergencies, otherwise
 * 24 hours for high-impact cases. A fresh nonempty feed query must occur after
 * the benchmark, not merely before it. Never infer total absence or motives.
 */
export function mediaAudit(story:Story,edition:Pick<Edition,'channels'|'lastIngestAt'|'cut'>,now=new Date()){
 const articles=pressNotes(story.articles),first=articles[0],firstDay=first?localDay(first.date):undefined;
 const cut=dateMs(edition.lastIngestAt??edition.cut);
 const nowMs=now.getTime(),reference=Number.isFinite(cut)?Math.min(cut,nowMs):nowMs;
 const recent=articles.filter(a=>dateMs(a.date)>=reference-7*DAY&&dateMs(a.date)<=reference+5*60000);
 const recentFirst=recent[0],recentMedia=new Set(recent.map(a=>a.source));
 const recentDay=recentFirst?localDay(recentFirst.date):undefined;
 const direct=story.publicInterest?.level==='direct'||!story.publicInterest;
 const urgent=story.publicInterest?.level==='direct'&&story.publicInterest.area==='salud, ambiente o emergencia'&&story.score>=50;
 const thresholdHours=urgent?6:24;
 const eligible=direct&&story.origin!=='Kimün'&&(urgent||story.score>=60);
 // The official notices belong to this already grouped and linked story. For
 // safety alerts an official release corroborated by press is a public starting point.
 const official=urgent?story.articles.filter(a=>a.official&&a.link&&Number.isFinite(dateMs(a.date))).sort((a,b)=>dateMs(a.date)-dateMs(b.date)):[];
 const officialRecent=official.filter(a=>dateMs(a.date)>=reference-7*DAY&&dateMs(a.date)<=reference+5*60000);
 const recentReference=[...recent,...officialRecent].sort((a,b)=>latestPossible(a)-latestPossible(b))[0];
 const initialReference=[...articles,...official].sort((a,b)=>latestPossible(a)-latestPossible(b))[0];
 const corroborated=urgent?(recentMedia.size>=2||(officialRecent.length>0&&recentMedia.size>=1)):recentMedia.size>=3;
 const benchmarkAt=recentReference?latestPossible(recentReference)+thresholdHours*HOUR:NaN;
 const elapsedHours=recentReference?Math.max(0,Math.floor((reference-latestPossible(recentReference))/HOUR)):null;
 const reviewReady=eligible&&corroborated&&Number.isFinite(benchmarkAt)&&reference>=benchmarkAt;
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
   const benchmarkArticle=recent.find(a=>a.source===name);
   // Compare the current observation window, never a new episode against a years-old proposal.
   const minimumLagHours=recentReference&&benchmarkArticle?Math.max(0,Math.floor((earliestPossible(benchmarkArticle)-latestPossible(recentReference))/HOUR)):0;
   return {...base,state:delayDays===0?'early':'later',firstDay:found,delayDays,firstArticle,benchmarkArticle,minimumLagHours,afterBenchmark:reviewReady&&!!benchmarkArticle&&minimumLagHours>=thresholdHours,reason:delayDays===0?'Primera fecha localizada en la muestra':'Primera fecha localizada posterior a la de otros medios'};
  }
  if(story.origin==='Kimün')return {...base,state:'unknown',reason:'Archivo histórico, sin consulta original verificable'};
  if(!channel||!channel.checked)return {...base,state:'unknown',reason:'Canal sin consulta verificable'};
  if(channel.status!=='ok'&&channel.status!=='unchanged')return {...base,state:'unknown',reason:'Consulta inaccesible o con error'};
  const success=dateMs(channel.success),checked=dateMs(channel.checked);
  if(!Number.isFinite(success)||!Number.isFinite(checked)||nowMs-success>2*3600000||success>nowMs+5*60000)return {...base,state:'unknown',reason:'Consulta vencida o sin éxito reciente'};
  if(channel.fetched<=0)return {...base,state:'unknown',reason:'Consulta sin publicaciones utilizables'};
  if(!recentReference||success<latestPossible(recentReference)||checked<latestPossible(recentReference))return {...base,state:'unknown',reason:'Consulta anterior al aviso público reciente'};
  if(!reviewReady)return {...base,state:'pending',reason:'Aún no reúne los criterios de alerta de seguimiento'};
  if(success<benchmarkAt||checked<benchmarkAt)return {...base,state:'pending',reason:'Pendiente de una consulta posterior al plazo de referencia'};
  return {...base,state:'review',reason:'Sin coincidencia localizada en la consulta vigente'};
 });
 const order:Record<AuditState,number>={early:0,later:1,review:2,pending:3,unknown:4};
 rows.sort((a,b)=>order[a.state]-order[b.state]||(a.delayDays??0)-(b.delayDays??0)||b.notes-a.notes||a.name.localeCompare(b.name,'es'));
 const counts={early:0,later:0,review:0,pending:0,unknown:0};
 for(const row of rows)counts[row.state]++;
 return {rows,counts,firstDay,recentDay,reviewReady,recentMedia:recentMedia.size,eligible,urgent,thresholdHours,corroborated,recentReference,initialReference,elapsedHours,benchmarkAt:Number.isFinite(benchmarkAt)?new Date(benchmarkAt).toISOString():null};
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

/** Dashboard of alert pairs: only current direct-impact stories; no artificial zero rows. */
export function coverageAlerts(edition:Edition,scope:'cover'|'direct'='cover',now=new Date()){
 const byId=new Map(edition.stories.map(s=>[s.id,s]));
 const cut=dateMs(edition.lastIngestAt??edition.cut),reference=Number.isFinite(cut)?Math.min(cut,now.getTime()):now.getTime();
 const cases=(scope==='cover'?edition.cover.flatMap(id=>{const s=byId.get(id);return s?[s]:[]}):edition.stories.filter(s=>s.publicInterest?.level==='direct'&&s.origin!=='Kimün'&&dateMs(s.updated)>=reference-7*DAY));
 const cards=cases.map(story=>({story,...mediaAudit(story,edition,now)})).sort((a,b)=>b.counts.review-a.counts.review||b.story.score-a.story.score);
 const byMedium=new Map<string,{name:string;homepage?:string;cases:{story:Story;state:'review'|'late';checked:string|null;benchmarkAt:string|null;firstArticle?:Article;minimumLagHours?:number}[]}>();
 for(const card of cards)for(const row of card.rows.filter(r=>r.state==='review'||(r.afterBenchmark&&!!r.channel))){
  const entry=byMedium.get(row.name)??{name:row.name,homepage:row.homepage,cases:[]};
  entry.cases.push({story:card.story,state:row.state==='review'?'review':'late',checked:row.channel?.checked??null,benchmarkAt:card.benchmarkAt,firstArticle:row.benchmarkArticle,minimumLagHours:row.minimumLagHours});
  byMedium.set(row.name,entry);
 }
 const media=[...byMedium.values()].map(m=>({...m,missing:m.cases.filter(c=>c.state==='review').length,late:m.cases.filter(c=>c.state==='late').length})).sort((a,b)=>b.missing-a.missing||b.late-a.late||a.name.localeCompare(b.name,'es'));
 return {cards,media,alertCases:cards.filter(c=>c.counts.review>0).length,missingMedia:media.filter(m=>m.missing>0).length,lateMedia:media.filter(m=>m.late>0).length,missingPairs:cards.reduce((sum,c)=>sum+c.counts.review,0),unknownPairs:cards.reduce((sum,c)=>sum+c.counts.unknown+c.counts.pending,0)};
}
