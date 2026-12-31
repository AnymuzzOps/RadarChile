/** Full ingestion on a GitHub runner, not in the Free Worker CPU budget. */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { normalizeParams, type SqlDb } from '../src/worker/db';
import { runIngest } from '../src/worker/ingest';
import { getEdition } from '../src/worker/edition';
import { enrichHistoricalCoverage } from '../src/worker/historical-backfill';
import { enrichCoverPhotos } from '../src/worker/edition-photos';

async function main(){
 mkdirSync('.radar-state',{recursive:true});
 const sql=new DatabaseSync('.radar-state/observations.sqlite');
 try {
   sql.exec(readFileSync('migrations/0001_init.sql','utf8'));
   const db:SqlDb={
     async all<T>(q:string,p:unknown[]=[]){return sql.prepare(q).all(...normalizeParams(p)) as T[];},
     async first<T>(q:string,p:unknown[]=[]){return (sql.prepare(q).get(...normalizeParams(p))??null) as T|null;},
     async run(q:string,p:unknown[]=[]){return {changes:Number(sql.prepare(q).run(...normalizeParams(p)).changes)};}
   };
   const now=new Date();
   const outcome=await runIngest({db,trigger:'local',full:true,now,maxAgeDays:30,hydrationBudget:250,sitemapHydrationLimit:18,rssHydrationLimit:3,fetchConcurrency:4,onProgress:console.log});
   if(outcome.run.sourcesOk===0)throw Error('No hubo consultas exitosas: se conserva la edición anterior.');
   const edition=await getEdition(db,now,true,60,true);
   await enrichHistoricalCoverage(db,edition,now);
   await enrichCoverPhotos(edition);
   const coverPhotos=edition.cover.filter(id=>edition.stories.find(s=>s.id===id)?.photo).length;
   console.log('Fotografías de publicaciones vinculadas: '+coverPhotos+'/'+edition.cover.length+' en portada.');
   if(!edition.stories.some(s=>s.automatic||s.articles.some(a=>a.observed)))throw Error('Sin acontecimientos automáticos: se conserva la edición anterior.');
   if(edition.cover.length!==5)throw Error('Portada incompleta.');
   let body=JSON.stringify(edition);
   while(Buffer.byteLength(body)>3_800_000&&edition.stories.length>edition.cover.length){
     // Keep the front page and current leaders if a large edition exceeds the
     // publishing size budget; the ranking explicitly indicates this limit.
     const keep=new Set(edition.cover);
     const limit=Math.max(edition.cover.length,Math.floor(edition.stories.length*.8));
     const older=edition.stories.filter(s=>!keep.has(s.id)).slice(0,limit-edition.cover.length);
     const retained=new Set([...keep,...older.map(s=>s.id)]);
     edition.stories=edition.stories.filter(s=>retained.has(s.id));
     edition.rankingComplete=false;
     body=JSON.stringify(edition);
   }
   writeFileSync('.radar-state/edition.json',body);
   console.log(`Edición generada: ${outcome.run.sourcesOk} fuentes consultadas, ${outcome.run.itemsNew} publicaciones nuevas.`);
 }finally{sql.close();}
}
main().catch(e=>{console.error(e instanceof Error?e.message:e);process.exitCode=1;});
