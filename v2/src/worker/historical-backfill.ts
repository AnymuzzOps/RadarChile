import type {Article,Edition,Story} from '../shared/edition';
import {SOURCES} from '../shared/sources.ts';
import {localDay} from '../shared/coverage-chart.ts';
import {eventStartFor,inferEventStart} from '../shared/event-starts.ts';
import {fetchSourceItems,type RawItem} from './parsers.ts';
import {buildTitleVector,cosine,extractEntities,sharedEntities,topTerms} from './similarity.ts';
import type {SqlDb} from './db';

const DAY=86400000;
const fold=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const generic=/^(chile|gobierno|region|caso|noticia|actualidad|presidente|nuevo|nueva|medida|anuncio|autoridad|fiscalia|incendio|accidente|crisis|tribunal)$/;
const specific:Record<string,string>={
 'actual-los-bronces':'Los Bronces',
 'actual-kimun':'Kimün',
 'actual-cobre':'cobre refinado arancel',
 'actual-lampa':'incendio Lampa',
 'actual-listeria':'listeria queso de cabeza',
 'actual-paine':'incendio Paine',
 'actual-peajes':'peajes TAG',
};
export function archiveQuery(story:Pick<Story,'id'|'title'>):string{
 if(specific[story.id])return specific[story.id];
 return topTerms(buildTitleVector(story.title),8).filter(t=>t.length>=4&&!generic.test(t)).slice(0,3).join(' ');
}
/** Historical matches must refer to the same topic. For unknown events use a
 * conservative title/identity match, and do not use broad recurring accidents. */
export function historicalMatch(story:Pick<Story,'id'|'title'|'articles'|'eventStart'>,item:Pick<RawItem,'title'|'summary'|'publishedAt'>):boolean{
 if(!Number.isFinite(Date.parse(item.publishedAt)))return false;
 const day=localDay(item.publishedAt), start=story.eventStart??eventStartFor(story.id);
 if(start&&day<start.day)return false;
 const newest=Math.max(...story.articles.map(a=>Date.parse(a.date)).filter(Number.isFinite));
 const age=newest-Date.parse(item.publishedAt);
 if(!Number.isFinite(newest)||age<0||(!start&&age>30*DAY))return false;
 const title=fold(item.title), context=fold(item.title+' '+item.summary);
 if(story.id==='actual-kimun')return /kimun|kimún/.test(context)&&/convenio|juicio|investigacion|ancalao|querella/.test(context);
 if(story.id==='actual-cobre')return /cobre/.test(title)&&/arancel|gravamen|tarifa/.test(context)&&/refinado|catodo/.test(context);
 if(story.id==='actual-listeria')return /listeria/.test(title)&&/queso de cabeza|hinojosa/.test(context);
 if(story.id==='actual-los-bronces')return /los bronces|mapocho/.test(title)&&/derram|contamina|emergencia|anglo american|minera/.test(context);
 if(story.id==='actual-lampa'||story.id==='actual-paine')return /incendio|fuego/.test(title)&&new RegExp('\\b'+story.id.slice(7)+'\\b').test(title)&&!/torres del paine/.test(title);
 if(story.id==='actual-peajes')return /peaje|tag/.test(title)&&/2027/.test(context);
 if(/incendio|accidente|choque|sismo|terremoto|homicidio|asalto/.test(fold(story.title))&&!start)return false;
 const candidate=buildTitleVector(item.title), entity=extractEntities(item.title,item.summary);
 return [story.title,...story.articles.slice(0,8).map(a=>a.title)].some(t=>{
   const common=sharedEntities(entity,extractEntities(t,'')).filter(x=>!x.startsWith('n:'));
   const sim=cosine(candidate,buildTitleVector(t));
   return common.length>=2&&sim>=.45||common.length>=1&&sim>=.72;
 });
}
function key(a:Pick<Article,'source'|'link'>){return a.source.replace(/^www\./,'')+'|'+a.link.replace(/\?.*$/,'').replace(/\/amp\//,'/').replace(/\/$/,'');}
export function mergeArchive(story:Story,records:Article[]){
 const seen=new Set(story.articles.map(key));
 const titleKey=(a:Article)=>a.source.toLowerCase()+'|'+fold(a.title).replace(/[^a-z0-9]+/g,' ').trim();
 const seenTitles=new Set(story.articles.map(titleKey));
 for(const a of [...records].sort((x,y)=>Date.parse(x.date)-Date.parse(y.date))){const t=titleKey(a);if(!seen.has(key(a))&&!seenTitles.has(t)){seen.add(key(a));seenTitles.add(t);story.articles.push(a);story.refs.push(a.ref);}}
 story.articles.sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
 const sources=[...new Set(story.articles.filter(a=>!a.official).map(a=>a.source))];
 story.count=sources.length;
 story.media=[...new Set([...story.media,...sources])];
 story.coverage={...story.coverage,...Object.fromEntries(sources.map(s=>[s,'covered' as const]))};
}
/** Bounded archive lookup for rotating cover cases; recheck urgent cases every six hours, others daily.
 * Only public WordPress RSS search endpoints, via the existing robots-aware
 * fetcher. No crawling blocked paths; evidence is cached in the same SQLite
 * database as hourly observations. Ranking scores never use archival volume. */
export async function enrichHistoricalCoverage(db:SqlDb,edition:Edition,now:Date,log=console.log){
 await db.run('CREATE TABLE IF NOT EXISTS historical_evidence (story_id TEXT NOT NULL, link TEXT NOT NULL, article TEXT NOT NULL, PRIMARY KEY(story_id,link))');
 await db.run('CREATE TABLE IF NOT EXISTS historical_checks (story_id TEXT PRIMARY KEY, checked_at TEXT NOT NULL)');
 await db.run('CREATE TABLE IF NOT EXISTS historical_onset (story_id TEXT PRIMARY KEY, start_json TEXT NOT NULL)');
 const wpIds=['ciper','theclinic','elciudadano','exante','diarioloslagos','noticiaslosrios','araucanianoticias','diarioeldia','vlnradio','ladiscusion','noticiasbiobio','laprensaaustral','radiosantamaria'];
 const liveNames=new Set(edition.channels.filter(s=>s.status==='ok').map(s=>s.name));
 for(const id of edition.cover){
  const story=edition.stories.find(s=>s.id===id);
  if(!story||!story.articles.length)continue;
  const query=archiveQuery(story);
  const prior=await db.first<{checked_at:string}>('SELECT checked_at FROM historical_checks WHERE story_id=?',[id]);
  const interval=story.publicInterest?.area==='salud, ambiente o emergencia'?6*3600000:DAY;
  if(query&&(!prior||now.getTime()-Date.parse(prior.checked_at)>=interval)){
    const candidates=SOURCES.filter(s=>wpIds.includes(s.id)&&liveNames.has(s.name)&&(s.type==='nacional'||s.region===story.region));
    const covered=new Set(story.articles.map(a=>a.source));
    const sources=[...candidates].sort((a,b)=>Number(covered.has(a.name))-Number(covered.has(b.name))||Number(b.type==='regional')-Number(a.type==='regional')).slice(0,4);
    let found=0,successful=0;
    let start=story.eventStart??eventStartFor(id);
    const oldDays=start?Math.max(30,Math.ceil((now.getTime()-Date.parse(start.day+'T00:00:00Z'))/DAY)+1):30;
    for(const source of sources){
      const url=new URL(source.homepage);url.searchParams.set('s',query);url.searchParams.set('feed','rss2');
      try{
       const result=await fetchSourceItems({...source,feedUrl:url.href,feedKind:'rss',maxItems:30},{now,maxAgeDays:Math.min(1500,oldDays),hydrationBudget:{remaining:0},rssHydrationLimit:0});
       if(result.error)continue;
       successful++;
       const items=result.items.filter(item=>historicalMatch(story,item));
       if(!start)start=inferEventStart(story.title,items.map(a=>({title:a.title,summary:a.summary,publishedAt:a.publishedAt,sourceName:source.name,url:a.url})));
       for(const item of items){
         const a:Article={ref:'historico:'+source.id+':'+item.canonicalUrl,source:source.name,title:item.title,link:item.url,date:item.publishedAt,observed:now.toISOString(),official:false};
         const r=await db.run('INSERT OR IGNORE INTO historical_evidence (story_id,link,article) VALUES (?,?,?)',[id,item.canonicalUrl,JSON.stringify(a)]);found+=r.changes;
       }
      }catch{ /* feed unavailable: leave coverage unchanged */ }
    }
    if(start&&!story.eventStart){story.eventStart=start;await db.run('INSERT OR REPLACE INTO historical_onset(story_id,start_json) VALUES(?,?)',[id,JSON.stringify(start)]);}
    await db.run('INSERT INTO historical_checks(story_id,checked_at) VALUES(?,?) ON CONFLICT(story_id) DO UPDATE SET checked_at=excluded.checked_at',[id,now.toISOString()]);
    log('Archivo '+id+': '+successful+'/'+sources.length+' búsquedas RSS, '+found+' enlaces nuevos.');
  }
 }
 // Retain the discovered history in both the cover and the ranking even after a case rotates out.
 for(const story of edition.stories){
  const rows=await db.all<{article:string}>('SELECT article FROM historical_evidence WHERE story_id=?',[story.id]);
  if(rows.length)mergeArchive(story,rows.flatMap(row=>{try{return [JSON.parse(row.article) as Article]}catch{return []}}));
  if(!story.eventStart){const onset=await db.first<{start_json:string}>('SELECT start_json FROM historical_onset WHERE story_id=?',[story.id]);if(onset)try{story.eventStart=JSON.parse(onset.start_json)}catch{}}
 }
}
