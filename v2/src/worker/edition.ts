import type { SqlDb } from './db';
import { listEvents } from './queries';
import { inferEventStart } from '../shared/event-starts';
import { rankForCover } from '../shared/edition-ranking';
import { assessPublicInterest,isKimunCourtCase } from '../shared/public-interest';
import { verifiedStories,remainingLiveStories } from './verified';
import { SOURCES, CATEGORY_LABELS } from '../shared/sources';
import { chooseStoryPhoto,sharedStoryImages } from '../shared/story-photos';
import { coverageState } from '../shared/coverage';
import type { Article, Story, Edition, SourceState } from '../shared/edition';
import archive from '../shared/classic-archive.json';
import archiveEvents from '../shared/classic-events.json';

const SCORE_WEIGHTS=[30,25,20,15,10];
export function historicalEdition():Edition {
 const stories:Story[]=archiveEvents.map(e=>{
   const articles=archive.articles.filter(a=>e.refs.includes(a.ref)).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
   return {...e,image:'',credit:'',license:'',original:'',attribution:'',articles,media:archive.media,cut:archive.cut,origin:'Kimün',
     score:Math.round(e.scores.reduce((sum,n,i)=>sum+n*SCORE_WEIGHTS[i]/4,0)),
     updated:articles.at(-1)!.date,count:new Set(articles.map(a=>a.source)).size};
 }).sort((a,b)=>b.score-a.score||Date.parse(b.updated)-Date.parse(a.updated));
 return {stories,cover:stories.slice(0,5).map(e=>e.id),cut:archive.cut,commit:archive.commit,total:archive.total,channels:[],direct:false};
}
type Poll={id:string;last_fetch_at:string|null;last_success_at:string|null;last_error:string|null;last_items:number;last_status:number|null}
type News={id:string;event_id:string;source_id:string;title:string;url:string;published_at:string;fetched_at:string;summary:string;name:string;type:string;photo_url:string|null}
async function collectRanking(db:SqlDb,now:Date,complete:boolean){
 const first=await listEvents(db,{limit:complete?100:80,windowDays:30},now);
 const events=[...first.events];
 // Node publication can include the complete current ranking. Worker fallback
 // limits query work; the UI identifies partial snapshots rather than concealing it.
 if(complete)while(events.length<first.total&&events.length<1000){
   const page=await listEvents(db,{limit:100,offset:events.length,windowDays:30},now);
   if(!page.events.length)break;
   events.push(...page.events);
 }
 return {...first,events,rankingComplete:events.length>=first.total};
}
export async function getEdition(db:SqlDb,now=new Date(),monitorEnabled=false,monitorRoundMinutes=55,fullRanking=false):Promise<Edition>{
 const [listed,polls,last]=await Promise.all([
   collectRanking(db,now,fullRanking),
   db.all<Poll>('SELECT id,last_fetch_at,last_success_at,last_error,last_items,last_status FROM sources'),
   db.first<{finished_at:string;status:string}>('SELECT finished_at,status FROM ingestion_runs WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1'),
 ]);
 const pollById=new Map(polls.map(p=>[p.id,p]));
 const channels:SourceState[]=SOURCES.map(s=>{
   const p=pollById.get(s.id);
   return {name:s.name,official:s.type==='oficial',regional:s.type==='regional',url:s.feedUrl,
     checked:p?.last_fetch_at??null,success:p?.last_success_at??null,changed:null,next:'',
     status:!p?.last_fetch_at?'pending':p.last_error?'error':'ok',method:s.feedKind,fetched:p?.last_items??0,inserted:0,failures:0,error:p?.last_error??'',interval:monitorRoundMinutes};
 });
 const historic=historicalEdition();

 const ids=listed.events.map(e=>e.id);
 const news:News[]=[],details:{id:string;summary_article_ids:string}[]=[];
 for(let offset=0;offset<ids.length;offset+=80){
   const batch=ids.slice(offset,offset+80),slots=batch.map(()=>'?').join(',');
   const [n,d]=await Promise.all([
     db.all<News>(`SELECT a.id,a.event_id,a.source_id,a.title,a.url,a.published_at,a.fetched_at,a.summary,s.name,s.type,p.value AS photo_url FROM articles a JOIN sources s ON a.source_id=s.id LEFT JOIN meta p ON p.key=('article-photo:' || a.id) WHERE a.event_id IN (${slots}) ORDER BY a.published_at ASC,a.id ASC`,batch),
     db.all<{id:string;summary_article_ids:string}>(`SELECT id,summary_article_ids FROM events WHERE id IN (${slots})`,batch),
   ]);
   news.push(...n);details.push(...d);
 }
 const groups=new Map<string,News[]>();
 for(const a of news){const g=groups.get(a.event_id)??[];g.push(a);groups.set(a.event_id,g);}
 const summaries=new Map(details.map(d=>[d.id,d.summary_article_ids]));
 const cut=last?.finished_at??now.toISOString();
 const stories:Story[]=[];
 for(const e of listed.events){
  const group=groups.get(e.id)??[];if(!group.length)continue;
  const articles:Article[]=group.map(a=>({ref:a.id,source:a.name,title:a.title,link:a.url,date:a.published_at,observed:a.fetched_at,official:a.type==='oficial',photoUrl:a.photo_url??undefined}));
  const expected=SOURCES.filter(s=>s.type==='nacional'||(s.type==='regional'&&s.region===e.region));
  const coverage=Object.fromEntries(expected.map(s=>[s.name,coverageState(group.some(a=>a.source_id===s.id),pollById.get(s.id),e.firstSeenAt,now)]));
  // Adicionales regionales con detección: se muestran como evidencia, sin alterar universo esperado.
  const extras=group.filter(a=>a.type!=='oficial'&&!expected.some(s=>s.id===a.source_id));
  for(const a of extras)coverage[a.name]='covered';
  let evidence:(string|number)[]=[];try{evidence=JSON.parse(summaries.get(e.id)??'[]').filter((id:string)=>articles.some(a=>a.ref===id));}catch{}
  if(!evidence.length)evidence=[articles[0].ref];
  const short=e.title.length>62?e.title.slice(0,59).replace(/\s+\S*$/,'')+'…':e.title;
  const scores=[e.scores.severity,e.scores.urgency,e.scores.social,e.scores.environmental,e.scores.economic];
  stories.push({id:e.id,category:CATEGORY_LABELS[e.category]??e.category,region:e.region,title:e.title,short,image:'',summary:e.summary||'Consulta las publicaciones vinculadas para conocer el acontecimiento.',
   evidence,scores,reason:'Puntaje automático de relevancia basado en indicadores verificables. No mide popularidad ni intención editorial.',refs:articles.map(a=>a.ref),
   articles,media:[...new Set([...expected.map(s=>s.name),...extras.map(a=>a.name)])],cut,origin:'RadarChile',credit:'',license:'',original:'',attribution:'',
   eventStart:inferEventStart(e.title,group.map(a=>({title:a.title,summary:a.summary,publishedAt:a.published_at,sourceName:a.name,url:a.url,official:a.type==='oficial'}))),score:Math.round(e.scores.score),updated:e.lastArticleAt,count:new Set(articles.filter(a=>!a.official).map(a=>a.source)).size,automatic:true,coverage});
 }
 const verified=verifiedStories(now,stories);
 const remaining=remainingLiveStories(stories);
 // Re-evaluate stored events without deleting collected articles or changing evidence.
 const eligible=[...remaining,...verified].flatMap(s=>{
   const fromVerified=s.origin==='Muestra verificada';
   const context=fromVerified?[s.short,s.summary,...s.articles.map(a=>a.title)].join(' '):s.summary;
   const publicInterest=assessPublicInterest({eventId:s.id,title:s.title,summary:context,urls:s.articles.map(a=>a.link),region:s.region,sourceType:s.articles.every(a=>a.official)?'oficial':'nacional'});
   if(publicInterest.level==='excluded')return [];
   return [{...s,publicInterest,reason:s.reason+' '+(publicInterest.level==='direct'?'Impacto directo: ':'Contexto: ')+publicInterest.reason}];
 });
 const current=eligible.filter(s=>Date.parse(s.updated)>=now.getTime()-7*86400000);
 const ordered=rankForCover(current,now);
 const archived=[...rankForCover(eligible.filter(s=>!current.includes(s)),now),...historic.stories];
 const photoStories=[...ordered,...archived];
 const blockedPhotos=sharedStoryImages(photoStories);
 for(const story of photoStories)story.photo=chooseStoryPhoto(story,blockedPhotos);
 const cover=[...ordered,...archived].filter(s=>s.id!=='actual-kimun'&&!isKimunCourtCase(s.title)).slice(0,5).map(s=>s.id);
 return {stories:[...ordered,...archived],cover,cut:ordered.length?last?.finished_at??verified[0].cut:historic.cut,commit:archive.commit,total:archive.total,channels,direct:ordered.some(s=>s.automatic),lastIngestStatus:last?.status??null,monitorEnabled,monitorRoundMinutes,lastIngestAt:last?.finished_at??null,rankingComplete:listed.rankingComplete};
}
