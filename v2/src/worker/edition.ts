import type { SqlDb } from './db';
import { listEvents } from './queries';
import { verifiedStories,isVerifiedDuplicate } from './verified';
import { SOURCES, CATEGORY_LABELS } from '../shared/sources';
import { photos } from '../shared/photos';
import { coverageState } from '../shared/coverage';
import type { Article, Story, Edition, SourceState } from '../shared/edition';
import archive from '../shared/classic-archive.json';
import archiveEvents from '../shared/classic-events.json';

const SCORE_WEIGHTS=[30,25,20,15,10];
export function historicalEdition():Edition {
 const stories:Story[]=archiveEvents.map(e=>{
   const articles=archive.articles.filter(a=>e.refs.includes(a.ref)).sort((a,b)=>Date.parse(a.date)-Date.parse(b.date));
   return {...e,...photos[e.image],articles,media:archive.media,cut:archive.cut,origin:'Kimün',
     score:Math.round(e.scores.reduce((sum,n,i)=>sum+n*SCORE_WEIGHTS[i]/4,0)),
     updated:articles.at(-1)!.date,count:new Set(articles.map(a=>a.source)).size};
 }).sort((a,b)=>b.score-a.score||Date.parse(b.updated)-Date.parse(a.updated));
 return {stories,cover:stories.slice(0,5).map(e=>e.id),cut:archive.cut,commit:archive.commit,total:archive.total,channels:[],direct:false};
}
type Poll={id:string;last_fetch_at:string|null;last_success_at:string|null;last_error:string|null;last_items:number;last_status:number|null}
type News={id:string;event_id:string;source_id:string;title:string;url:string;published_at:string;fetched_at:string;name:string;type:string}
function photoKey(title:string,category:string,region:string):string{
 const words=title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
 if(/incendio|forestal|bosque/.test(words))return 'bosque';
 if(/calor|temperatura|ola de calor/.test(words))return 'sol';
 if(/agua|lluvia|inundacion|rio|marejada/.test(words))return 'agua';
 if(/arica|tarapaca|antofagasta|atacama|coquimbo/i.test(region))return 'norte';
 if(/los lagos|aysen|magallanes|araucania|los rios/i.test(region))return 'sur';
 if(category==='ambiente')return 'andes';
 return 'andes';
}
export async function getEdition(db:SqlDb,now=new Date(),monitorEnabled=false,monitorRoundMinutes=55):Promise<Edition>{
 const [listed,polls,last]=await Promise.all([
   listEvents(db,{limit:50,windowDays:14},now),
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

 const ids=listed.events.map(e=>e.id),slots=ids.map(()=>'?').join(',');
 const [news,details]=ids.length?await Promise.all([
  db.all<News>(`SELECT a.id,a.event_id,a.source_id,a.title,a.url,a.published_at,a.fetched_at,s.name,s.type FROM articles a JOIN sources s ON a.source_id=s.id WHERE a.event_id IN (${slots}) ORDER BY a.published_at ASC,a.id ASC`,ids),
  db.all<{id:string;summary_article_ids:string}>(`SELECT id,summary_article_ids FROM events WHERE id IN (${slots})`,ids),
 ]):[[],[]] as [News[],{id:string;summary_article_ids:string}[]];
 const groups=new Map<string,News[]>();
 for(const a of news){const g=groups.get(a.event_id)??[];g.push(a);groups.set(a.event_id,g);}
 const summaries=new Map(details.map(d=>[d.id,d.summary_article_ids]));
 const cut=last?.finished_at??now.toISOString();
 const stories:Story[]=[];
 for(const e of listed.events){
  const group=groups.get(e.id)??[];if(!group.length)continue;
  const articles:Article[]=group.map(a=>({ref:a.id,source:a.name,title:a.title,link:a.url,date:a.published_at,observed:a.fetched_at,official:a.type==='oficial'}));
  const expected=SOURCES.filter(s=>s.type==='nacional'||(s.type==='regional'&&s.region===e.region));
  const coverage=Object.fromEntries(expected.map(s=>[s.name,coverageState(group.some(a=>a.source_id===s.id),pollById.get(s.id),e.firstSeenAt,now)]));
  // Adicionales regionales con detección: se muestran como evidencia, sin alterar universo esperado.
  const extras=group.filter(a=>a.type!=='oficial'&&!expected.some(s=>s.id===a.source_id));
  for(const a of extras)coverage[a.name]='covered';
  let evidence:(string|number)[]=[];try{evidence=JSON.parse(summaries.get(e.id)??'[]').filter((id:string)=>articles.some(a=>a.ref===id));}catch{}
  if(!evidence.length)evidence=[articles[0].ref];
  const image=photoKey(e.title,e.category,e.region);
  const short=e.title.length>62?e.title.slice(0,59).replace(/\s+\S*$/,'')+'…':e.title;
  const scores=[e.scores.severity,e.scores.urgency,e.scores.social,e.scores.environmental,e.scores.economic];
  stories.push({id:e.id,category:CATEGORY_LABELS[e.category]??e.category,region:e.region,title:e.title,short,image,summary:e.summary||'Consulta las publicaciones vinculadas para conocer el acontecimiento.',
   evidence,scores,reason:'Puntaje automático de relevancia basado en indicadores verificables. No mide popularidad ni intención editorial.',refs:articles.map(a=>a.ref),
   articles,media:[...new Set([...expected.map(s=>s.name),...extras.map(a=>a.name)])],cut,origin:'RadarChile',...photos[image],
   score:Math.round(e.scores.score),updated:e.lastArticleAt,count:new Set(articles.filter(a=>!a.official).map(a=>a.source)).size,automatic:true,coverage});
 }
 const verified=verifiedStories(now,stories);
 const current=[...stories.filter(s=>!isVerifiedDuplicate(s)),...verified].filter(s=>Date.parse(s.updated)>=now.getTime()-7*86400000);
 const recent=current.filter(s=>Date.parse(s.updated)>=now.getTime()-72*3600000);
 const ranking=(list:Story[])=>[...list].sort((a,b)=>b.score-a.score||Date.parse(b.updated)-Date.parse(a.updated)||b.count-a.count);
 const ordered=[...ranking(recent),...ranking(current.filter(s=>!recent.includes(s)))];
 const archived=[...stories.filter(s=>!isVerifiedDuplicate(s)&&!current.includes(s)),...verified.filter(s=>!current.includes(s)),...historic.stories];
 const cover=[...ordered,...archived].slice(0,5).map(s=>s.id);
 return {stories:[...ordered,...archived],cover,cut:ordered.length?last?.finished_at??verified[0].cut:historic.cut,commit:archive.commit,total:archive.total,channels,direct:ordered.some(s=>s.automatic),lastIngestStatus:last?.status??null,monitorEnabled,monitorRoundMinutes,lastIngestAt:last?.finished_at??null};
}
