import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { getEdition } from '../src/worker/edition';
import { getEventDetail, getOverview, getObservatory } from '../src/worker/queries';
import { SOURCES } from '../src/shared/sources';
import { classifyArticle } from '../src/worker/taxonomy';
import { normalizeParams, type SqlDb } from '../src/worker/db';
const raw=new DatabaseSync(':memory:');
raw.exec(readFileSync(new URL('../migrations/0001_init.sql',import.meta.url),'utf8'));
const db:SqlDb={
  async all<T>(sql:string,params:unknown[]=[]){return raw.prepare(sql).all(...normalizeParams(params)) as T[];},
  async first<T>(sql:string,params:unknown[]=[]){return (raw.prepare(sql).get(...normalizeParams(params))??null) as T|null;},
  async run(sql:string,params:unknown[]=[]){return {changes:Number(raw.prepare(sql).run(...normalizeParams(params)).changes)};}
};
const now=new Date('2026-12-31T16:00:00Z'),first='2026-12-31T14:00:00Z',recent='2026-12-31T15:00:00Z';
let ix=0;
for(const s of SOURCES){
 const n=ix++; const available=n<12;
 await db.run('INSERT INTO sources(id,name,short_name,type,region,homepage,feed_url,feed_kind,created_at,updated_at,last_fetch_at,last_success_at,last_error) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',[s.id,s.name,s.shortName,s.type,s.region,s.homepage,s.feedUrl,s.feedKind,first,first,available?recent:n===12?recent:null,available?recent:null,n===12?'403':null]);
}
const media=SOURCES.filter(s=>s.type==='nacional');
await db.run(`INSERT INTO events(id,slug,title,first_seen_at,last_seen_at,last_article_at,created_at,updated_at,expected_media,article_count,media_count,score,severity,urgency_base,urgency,social,environmental,economic) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,['test','test','Alerta sanitaria en Santiago por contaminación de agua potable',first,first,first,first,first,19,1,1,90,95,95,95,95,95,95]);
await db.run(`INSERT INTO articles(id,source_id,event_id,url,canonical_url,title,published_at,fetched_at,created_at,title_hash) VALUES(?,?,?,?,?,?,?,?,?,?)`,['a1',media[0].id,'test','https://example.test/a','https://example.test/a','Alerta sanitaria en Santiago por contaminación de agua potable',first,first,first,'hash']);
await db.run(`INSERT INTO event_sources(event_id,source_id,first_article_at,last_article_at,article_count,first_article_id,top_article_id) VALUES(?,?,?,?,?,?,?)`,['test',media[0].id,first,first,1,'a1','a1']);
const e=await getEventDetail(db,'test',now);assert.ok(e);assert.equal(e.mediaCount,1);assert.equal(e.auditedMedia,12);assert.equal(e.unknownMedia,7);assert.equal(e.coverageSummary.silent,11);assert.equal(e.coverage.find(x=>x.sourceId===media[12].id)?.status,'unavailable');
const o=await getObservatory(db,now);assert.equal(o.summary.coveredPairs,1);assert.equal(o.summary.silentPairs,11);assert.equal(o.summary.unknownPairs,7);
const h=await getOverview(db,now);assert.equal(h.ranking[0]?.auditedMedia,12);
const edition=await getEdition(db,now);assert.equal(edition.direct,true);assert.equal(edition.cover[0],'test');assert.equal(edition.stories[0].coverage?.[media[12].name],'unavailable');assert.equal(edition.stories[0].count,1);assert.equal(edition.stories[0].photo,undefined);assert.equal(edition.stories[0].image,'');
await db.run('INSERT INTO meta(key,value) VALUES (?,?)',['article-photo:a1','https://img.example.test/evento.jpg']);
const photographed=await getEdition(db,now);assert.deepEqual(photographed.stories[0].photo,{url:'https://img.example.test/evento.jpg',articleUrl:'https://example.test/a',articleRef:'a1',source:media[0].name,title:'Alerta sanitaria en Santiago por contaminación de agua potable'});
assert.equal(classifyArticle({title:'Nueva alza de la PGU entra en vigencia en enero',summary:'Pensionados chilenos recibirán un aumento de ingresos.',url:'https://example.test/servicios/nota',categories:['servicios'],source:media[0]}).included,true);
assert.equal(classifyArticle({title:'Alud de nieve en Cachemira deja víctimas',summary:'Autoridades de India reportan evacuaciones.',url:'https://example.test/internacional/nota',categories:['internacional'],source:media[0]}).included,false);
await db.run('INSERT INTO events (id,slug,title,first_seen_at,last_seen_at,last_article_at,created_at,updated_at,article_count,media_count,score) VALUES (?,?,?,?,?,?,?,?,?,?,?)',['foreign','foreign','Alud de nieve en Cachemira deja víctimas',first,first,first,first,first,1,1,99]);
await db.run('INSERT INTO articles (id,source_id,event_id,url,canonical_url,title,published_at,fetched_at,created_at,title_hash) VALUES (?,?,?,?,?,?,?,?,?,?)',['a2',media[0].id,'foreign','https://example.test/internacional/alud','https://example.test/internacional/alud','Alud de nieve en Cachemira deja víctimas',first,first,first,'hash-2']);
const filtered=await getEdition(db,now);
assert.equal(filtered.stories.some(s=>s.id==='foreign'),false);
assert.equal((await db.first<{n:number}>('SELECT COUNT(*) AS n FROM articles WHERE id=?',['a2']))?.n,1);
assert.equal(filtered.stories.find(s=>s.id==='test')?.publicInterest?.level,'direct');
assert.equal(filtered.stories.find(s=>s.id==='actual-kimun')?.publicInterest?.level,'context');
assert.ok(!filtered.cover.includes('actual-kimun'));
assert.equal(filtered.cover.length,5);
console.log('Migración SQL y API: medios detectados, no detectados y desconocidos separados correctamente.');
