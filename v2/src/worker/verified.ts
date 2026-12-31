import evidence from '../shared/verified-news.json';
import { CATEGORY_LABELS } from '../shared/sources';
import { photos } from '../shared/photos';
import type { Article, Story } from '../shared/edition';
import type { Category } from '../shared/types';
import { computeEventScores } from './taxonomy';
const cut='2026-12-31T17:10:00Z';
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
    const scores=computeEventScores({title:t.title,summaries:[t.summary],category:t.category as Category,scope:t.region==='Nacional'?'nacional':'regional',officialSourceIds:articles.filter(a=>a.official).map(a=>a.source),mediaSourceIds:media,lastArticleAt:updated,now});
    const summary=current?matching[0].summary:t.summary;
    return {id:t.id,title:t.title,short:t.short,category:CATEGORY_LABELS[t.category as Category],region:t.region,summary,image:t.image,articles,media,evidence:articles.filter(a=>!a.official).slice(-3).map(a=>a.ref),refs:articles.map(a=>a.ref),score:Math.round(scores.score),scores:[scores.severity,scores.urgency,scores.social,scores.environmental,scores.economic],reason:'Relevancia temática estimada con gravedad, urgencia e impactos; la cobertura es una medida independiente.',updated,cut,origin:'Muestra verificada',...photos[t.image],count:media.length,automatic:false,coverage:Object.fromEntries(media.map(name=>[name,'covered' as const]))};
  });
}
export function isVerifiedDuplicate(s:Story):boolean{
 return evidence.some(t=>{const text=fold(s.title+' '+s.summary);return t.id==='actual-los-bronces'?/los bronces|mapocho/.test(text)&&/derram|contamina|emergencia|anglo american|minera/.test(text):t.patterns.every(term=>text.includes(term));});
}
