import type { Edition } from '../shared/edition';
import { rankForCover } from '../shared/edition-ranking';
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
   const active=e.stories.filter(s=>s.origin!=='Kimün'&&Date.parse(s.updated)>=now.getTime()-7*86400000);
   const ordered=rankForCover(active,now);
   const cover=[...ordered,...e.stories.filter(s=>!active.includes(s))].slice(0,5).map(s=>s.id);
   return {...e,cover,monitorEnabled:true,monitorRoundMinutes:60};
 }catch{return null;}
}
