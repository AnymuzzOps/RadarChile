import type { Edition, Story } from './edition.ts';
import {mediaAudit} from './media-audit.ts';
export type RankSort='relevance'|'recent'|'articles'|'coverage'|'urgency'|'severity';
export interface RankFilters{q:string;category:string;region:string;period:'3'|'7'|'all';sort:RankSort;undercovered:boolean;impact?:'direct'|'context'|'all'}
export const rankFold=(v:string)=>v.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase('es-CL');
export function editionTime(data:Edition):number{
 const d=Date.parse(data.lastIngestAt??data.cut);
 return Number.isFinite(d)?d:Date.now();
}
export function isRecentStory(s:Story,cut:number,days=7):boolean{
 return s.origin!=='Kimün'&&Date.parse(s.updated)>=cut-days*86400000;
}
export function auditedCoverage(s:Story){
 if(s.origin==='Muestra verificada'||s.origin==='Kimün'||!s.coverage)return null;
 const states=Object.values(s.coverage);
 const covered=states.filter(x=>x==='covered').length,undetected=states.filter(x=>x==='undetected').length;
 const audited=covered+undetected;
 return {covered,undetected,audited,unknown:states.length-audited,rate:audited?covered/audited:null,adequate:audited>=Math.max(3,Math.ceil(states.length*.6))};
}
/** Start with the exact homepage ordering, then the rest of the edition. */
export function editionRanking(data:Edition):{story:Story;rank:number}[]{
 const byId=new Map(data.stories.map(s=>[s.id,s]));
 const ids=[...new Set([...data.cover,...data.stories.map(s=>s.id)])];
 return ids.flatMap(id=>{const story=byId.get(id);return story?[story]:[]}).map((story,i)=>({story,rank:i+1}));
}
export function filterRanking(data:Edition,f:RankFilters){
 const cut=editionTime(data);
 const classified=data.stories.some(s=>!!s.publicInterest);
 const audits=new Map<string,ReturnType<typeof mediaAudit>>();
 const auditFor=(s:Story)=>{if(!data.channels?.length)return null;if(!audits.has(s.id))audits.set(s.id,mediaAudit(s,data));return audits.get(s.id)!;};
 const rateFor=(s:Story)=>{const audit=auditFor(s);if(!audit?.reviewReady)return Infinity;const comparable=audit.rows.filter(r=>r.channel&&(r.state==='early'||r.state==='later'||r.state==='review'));return comparable.length?comparable.filter(r=>r.state==='early'||r.state==='later').length/comparable.length:Infinity;};
 const rows=editionRanking(data).filter(({story:s})=>{
   if(f.period!=='all'&&!isRecentStory(s,cut,Number(f.period)))return false;
   if(classified&&f.impact&&f.impact!=='all'&&s.publicInterest?.level!==f.impact)return false;
   if(f.category&&s.category!==f.category)return false;
   if(f.region&&s.region!==f.region)return false;
   if(f.q&&!rankFold([s.title,s.summary,s.category,s.region,...s.articles.map(a=>a.source)].join(' ')).includes(rankFold(f.q.trim())))return false;
   if(f.undercovered){const a=auditFor(s);if(!a?.reviewReady||a.counts.review===0)return false;}
   return true;
 });
 if(f.sort==='recent')rows.sort((a,b)=>Date.parse(b.story.updated)-Date.parse(a.story.updated)||a.rank-b.rank);
 if(f.sort==='articles')rows.sort((a,b)=>b.story.count-a.story.count||b.story.articles.length-a.story.articles.length||a.rank-b.rank);
 if(f.sort==='coverage')rows.sort((a,b)=>rateFor(a.story)-rateFor(b.story)||a.rank-b.rank);
 if(f.sort==='urgency'||f.sort==='severity'){
   const i=f.sort==='urgency'?1:0;
   const score=(s:Story)=>(s.scores[i]??0)*(s.origin==='Kimün'?25:1);
   rows.sort((a,b)=>score(b.story)-score(a.story)||a.rank-b.rank);
 }
 return rows;
}
