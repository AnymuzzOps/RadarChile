import assert from 'node:assert/strict';
import {test} from 'node:test';
import {coverageByDay,coveragePeriods} from '../src/shared/coverage-chart.ts';
import {eventStartFor} from '../src/shared/event-starts.ts';
import {historicalMatch,archiveQuery,mergeArchive} from '../src/worker/historical-backfill.ts';
import type {Story,Article} from '../src/shared/edition.ts';
const item=(title:string,publishedAt:string,summary='')=>({title,publishedAt,summary});
const article=(date:string,source='Medio',link='https://example.com/one'):Article=>({ref:link,source,title:'Noticia',link,date});
test('confirmed historical dates distinguish proposal and verdict from their preceding story',()=>{
 assert.equal(eventStartFor('actual-kimun')?.day,'2023-06-27');
 assert.equal(eventStartFor('actual-cobre')?.day,'2025-07-30');
 assert.equal(eventStartFor('actual-lampa')?.day,'2026-12-30');
});
test('long timeline groups every day into readable months without losing totals or daily peak',()=>{
 const r=coverageByDay([article('2023-06-27T15:00:00Z'),article('2026-12-30T13:00:00Z','A','https://example.com/two'),article('2026-12-30T15:00:00Z','B','https://example.com/three')],'2023-06-27');
 const p=coveragePeriods(r.days);
 assert.equal(p.unit,'mes');assert.equal(p.periods[0].day,'2023-06-27');assert.equal(p.periods.at(-1)?.end,'2026-12-30');
 assert.equal(p.periods.reduce((a,b)=>a+b.days.length,0),r.days.length);assert.equal(p.periods.reduce((a,b)=>a+b.total,0),3);assert.equal(r.peak?.day,'2026-12-30');assert.ok(p.periods.length<50);
});
test('rejects earlier unrelated fires and matches a recognizable ongoing story',()=>{
 const story={id:'actual-paine',title:'Incendio de Paine',articles:[article('2026-12-31T15:00:00Z')],eventStart:eventStartFor('actual-paine')};
 assert.equal(historicalMatch(story,item('Incendio en Paine','2026-12-15T15:00:00Z')),false);
 assert.equal(historicalMatch(story,item('Incendio en Torres del Paine','2026-12-31T10:00:00Z')),false);
 assert.equal(historicalMatch(story,item('Incendio en Paine','2026-12-31T10:00:00Z')),true);
 assert.equal(archiveQuery(story),'incendio Paine');
});
test('archive keeps article dates and links, deduplicates, and cannot alter importance',()=>{
 const a=article('2026-12-31T15:00:00Z');
 const b=article('2025-07-30T15:00:00Z','Otro','https://example.com/old');
 const story={score:71,articles:[a],refs:[a.ref],media:['Medio'],count:1} as Story;
 mergeArchive(story,[b,b,a,{...b,ref:'other-feed',link:'https://example.com/duplicate',date:'2025-07-31T15:00:00Z'}]);assert.equal(story.articles.length,2);assert.equal(story.articles[0].date,b.date);assert.equal(story.count,2);assert.equal(story.score,71);
});
