import type { Edition } from '../shared/edition';
const SNAPSHOT='https://raw.githubusercontent.com/AnymuzzOps/RadarChile/radar-data/v2-edition.json';
/** A signed-in runner writes only this public data branch, not production credentials. */
export async function readScheduledEdition(now:Date):Promise<Edition|null>{
 try {
   const res=await fetch(SNAPSHOT,{headers:{accept:'application/json'},signal:AbortSignal.timeout(3500)});
   if(!res.ok)return null;
   const size=Number(res.headers.get('content-length')??0);
   if(size>4_000_000)return null;
   const raw=await res.text();
   if(raw.length>4_000_000)return null;
   const e=JSON.parse(raw) as Edition;
   const timestamp=Date.parse(e.lastIngestAt??'');
   if(!Number.isFinite(timestamp)||timestamp>now.getTime()+300_000||now.getTime()-timestamp>7*86400000)return null;
   if(!Array.isArray(e.stories)||!Array.isArray(e.channels)||!Array.isArray(e.cover)||e.cover.length!==5||!e.cover.every(id=>e.stories.some(s=>s.id===id&&Array.isArray(s.articles)&&s.articles.length)))return null;
   // The edition's published cover is the single source of truth for all views.
   return {...e,monitorEnabled:true,monitorRoundMinutes:60};
 }catch{return null;}
}
