import evidence from '../shared/verified-news.json';
import { CATEGORY_LABELS } from '../shared/sources';
import { photos } from '../shared/photos';
import type { Article, Story } from '../shared/edition';
import type { Category } from '../shared/types';
import { computeEventScores, recencyPoints } from './taxonomy';
const cut='2026-12-31T17:10:00Z';
// Explicit editorial assessment of the verified events as of the cut, using
// the same five dimensions and weights as the automatic classifier. Severity
// and impact floors reflect the documented facts, not the number of articles.
const editorial:Record<string,[number,number,number,number,number]>={
 'actual-los-bronces':[95,70,88,98,75],
 'actual-cobre':[65,55,78,15,95],
 'actual-paine':[95,60,52,15,20],
 'actual-kimun':[72,42,70,5,65],
 'actual-peajes':[35,52,72,5,78],
};
const fold=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
export function verifiedStories(now:Date,live:Story[]):Story[]{
  // This is a dated, independent sample. Never label it an automatic monitoring result.
  return evidence.map(t=>{
    const matching=live.filter(s=>{const text=fold(s.title+' '+s.summary);return t.id==='actual-los-bronces'?/los bronces|mapocho/.test(text)&&/derram|contamina|emergencia|anglo american|minera/.test(text):t.patterns.every(term=>text.includes(term));});
    const seen=new Set<string>();
    const articles:Article[]=[...matching.flatMap(s=>s.articles),...t.articles.map((a,i)=>({...a,ref:t.id+'-'+i}))].filter(a=>{const key=a.source+'|'+a.link.replace(/\?.*$/,'');if(seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
    const current=matching.some(s=>Date.parse(s.updated)>Date.parse(cut));
    const updated=articles.at(-1)!.date;
    const media=[...new Set(articles.filter(a=>!a.official).map(a=>a.source))];
    const scores=computeEventScores({title:t.title,summaries:[t.summary,...articles.slice(-8).map(a=>a.title)],category:t.category as Category,scope:t.region==='Nacional'?'nacional':'regional',officialSourceIds:articles.filter(a=>a.official).map(a=>a.source),mediaSourceIds:media,lastArticleAt:updated,now});
    const summary=current?matching.slice().sort((a,b)=>Date.parse(b.updated)-Date.parse(a.updated))[0].summary:t.summary;
    const floor=editorial[t.id];
    const dimensions=[Math.max(scores.severity,floor[0]),Math.max(scores.urgency,Math.min(100,floor[1]+recencyPoints(updated,now))),Math.max(scores.social,floor[2]),Math.max(scores.environmental,floor[3]),Math.max(scores.economic,floor[4])];
    const score=Math.round(dimensions.reduce((total,n,i)=>total+n*[.3,.2,.2,.15,.15][i],0));
    const sampleCut=matching.map(s=>s.cut).concat(cut).sort().at(-1)!;
    return {id:t.id,title:t.title,short:t.short,category:CATEGORY_LABELS[t.category as Category],region:t.region,summary,image:t.image,articles,media,evidence:articles.filter(a=>!a.official).slice(-3).map(a=>a.ref),refs:articles.map(a=>a.ref),score,scores:dimensions,reason:'Valoración editorial inicial de los hechos enlazados y cálculo de urgencia por fecha. Los medios y las notas no forman parte del puntaje de importancia.',updated,cut:sampleCut,origin:'Muestra verificada',...photos[t.image],count:media.length,automatic:false,coverage:Object.fromEntries(media.map(name=>[name,'covered' as const]))};
  });
}
export function isVerifiedDuplicate(s:Story):boolean{
 return evidence.some(t=>{const text=fold(s.title+' '+s.summary);return t.id==='actual-los-bronces'?/los bronces|mapocho/.test(text)&&/derram|contamina|emergencia|anglo american|minera/.test(text):t.patterns.every(term=>text.includes(term));});
}
