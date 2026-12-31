import evidence from '../shared/verified-news.json';
import { eventStartFor } from '../shared/event-starts';
import { matchesVerifiedTopic,samePreventiveAlert } from '../shared/verified-topic';
import { CATEGORY_LABELS } from '../shared/sources';
import type { Article, Story } from '../shared/edition';
import type { Category } from '../shared/types';
import { computeEventScores, recencyPoints } from './taxonomy';
const cut='2026-12-31T17:39:00Z';
// Explicit editorial assessment of the verified events as of the cut, using
// the same five dimensions and weights as the automatic classifier. Severity
// and impact floors reflect the documented facts, not the number of articles.
const editorial:Record<string,[number,number,number,number,number]>={
 'actual-los-bronces':[95,70,88,98,75],
 'actual-cobre':[65,55,78,15,95],
 'actual-paine':[95,60,52,15,20],
 'actual-kimun':[72,42,70,5,65],
 'actual-peajes':[35,52,72,5,78],
 'actual-lampa':[78,62,67,82,25],
 'actual-listeria':[65,61,76,40,4],
};

export function verifiedStories(now:Date,live:Story[]):Story[]{
  // This is a dated, independent sample. Never label it an automatic monitoring result.
  return evidence.map(t=>{
    const topicCut=t.id==='actual-listeria'?'2026-12-31T19:42:00Z':cut;
    const matching=live.filter(s=>s.articles.some(a=>matchesVerifiedTopic(t.id,t.patterns,a.title)));
    const seen=new Set<string>();
    const articles:Article[]=[...matching.flatMap(s=>s.articles.filter(a=>matchesVerifiedTopic(t.id,t.patterns,a.title))),...t.articles.map((a,i)=>({...a,ref:t.id+'-'+i}))].filter(a=>{const key=a.source.replace(/^www\./,'')+'|'+a.link.replace(/\?.*$/,'').replace(/\/amp\//,'/').replace(/\/$/,'');if(seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    const current=matching.filter(s=>s.articles.every(a=>matchesVerifiedTopic(t.id,t.patterns,a.title))&&matchesVerifiedTopic(t.id,t.patterns,s.title)&&Date.parse(s.updated)>Date.parse(topicCut));
    const updated=articles.at(-1)!.date;
    const media=[...new Set(articles.filter(a=>!a.official).map(a=>a.source))];
    const scores=computeEventScores({title:t.title,summaries:[t.summary,...articles.slice(-8).map(a=>a.title)],category:t.category as Category,scope:t.region==='Nacional'?'nacional':'regional',officialSourceIds:articles.filter(a=>a.official).map(a=>a.source),mediaSourceIds:media,lastArticleAt:updated,now});
    const summary=current.length?current.slice().sort((a,b)=>Date.parse(b.updated)-Date.parse(a.updated))[0].summary:t.summary;
    const floor=editorial[t.id];
    const dimensions=[Math.max(scores.severity,floor[0]),Math.max(scores.urgency,Math.min(100,floor[1]+recencyPoints(updated,now))),Math.max(scores.social,floor[2]),Math.max(scores.environmental,floor[3]),Math.max(scores.economic,floor[4])];
    const score=Math.round(dimensions.reduce((total,n,i)=>total+n*[.3,.2,.2,.15,.15][i],0));
    const sampleCut=matching.map(s=>s.cut).concat(topicCut).sort().at(-1)!;
    return {id:t.id,eventStart:eventStartFor(t.id),title:t.title,short:t.short,category:CATEGORY_LABELS[t.category as Category],region:t.region,summary,image:'',articles,media,evidence:articles.filter(a=>!a.official).slice(-3).map(a=>a.ref),refs:articles.map(a=>a.ref),score,scores:dimensions,reason:'Valoración editorial inicial de los hechos enlazados y cálculo de urgencia por fecha. Los medios y las notas no forman parte del puntaje de importancia.',updated,cut:sampleCut,origin:'Muestra verificada',credit:'',license:'',original:'',attribution:'',count:media.length,automatic:false,coverage:Object.fromEntries(media.map(name=>[name,'covered' as const]))};
  });
}
export function remainingLiveStories(live:Story[]):Story[]{
 return live.flatMap(s=>{
   // A known topic's representative is already represented by its verified story.
   if(evidence.some(t=>matchesVerifiedTopic(t.id,t.patterns,s.title)))return [];
   // Don't let individual emergencies inherit the dates of a generic prevention bulletin.
   const articles=s.articles.filter(a=>!evidence.some(t=>matchesVerifiedTopic(t.id,t.patterns,a.title))&&samePreventiveAlert(s.title,a.title));
   if(!articles.length)return [];
   if(articles.length===s.articles.length)return [s];
   const count=new Set(articles.filter(a=>!a.official).map(a=>a.source)).size;
   const refs=articles.map(a=>a.ref),ev=s.evidence.filter(ref=>refs.includes(ref));
   const coverage:Story['coverage']=s.coverage?Object.fromEntries(Object.entries(s.coverage).map(([name,state])=>[name,state==='covered'&&!articles.some(a=>a.source===name&&!a.official)?('pending' as const):state])):undefined;
   return [{...s,photo:undefined,eventStart:s.eventStart&&articles.some(a=>a.link===s.eventStart?.sourceUrl)?s.eventStart:undefined,articles,refs,evidence:ev.length?ev:[articles[0].ref],count,coverage,updated:articles.at(-1)!.date}];
 });
}
