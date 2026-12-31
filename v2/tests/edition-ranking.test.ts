import assert from 'node:assert/strict';
import {test} from 'node:test';
import {rankForCover} from '../src/shared/edition-ranking.ts';
test('rank all active press events by impact, even when an older case is more important',()=>{
 const now=new Date('2026-12-31T17:00:00Z');
 const story=(id:string,score:number,count:number,updated='2026-12-31T15:00:00Z')=>({id,score,count,updated});
 const results=rankForCover([story('official',95,0),story('impact',83,2),story('many',52,15),story('soon',71,4),story('older',99,2,'2026-12-27T10:00:00Z')],now);
 assert.deepEqual(results.map(s=>s.id),['older','impact','soon','many','official']);
});
