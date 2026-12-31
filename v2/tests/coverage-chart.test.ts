import assert from 'node:assert/strict';
import {test} from 'node:test';
import {coverageByDay,localDay} from '../src/shared/coverage-chart.ts';
test('deduplicates URLs within each source, excludes officials and uses Santiago dates',()=>{
 const items=[
 {source:'A',date:'2026-12-20T02:00:00Z',link:'https://a/1'},
 {source:'A',date:'2026-12-20T02:00:00Z',link:'https://a/1#fragment'},
 {source:'B',date:'2026-12-20T02:10:00Z',link:'https://b/1'},
 {source:'B',date:'2026-12-22T10:00:00Z',link:'https://b/2'},
 {source:'Gov',date:'2026-12-20T12:00:00Z',link:'https://gov/1',official:true}
 ];
 const r=coverageByDay(items);
 assert.equal(localDay(items[0].date),'2026-12-19');
 assert.deepEqual(r.days.map(d=>d.total),[2,0,0,1]);
 assert.equal(r.peak?.day,'2026-12-19');
 assert.deepEqual(r.totals,[{name:'B',count:2},{name:'A',count:1}]);
});
test('empty or official-only sample never creates fake peak',()=>assert.equal(coverageByDay([]).peak,null));
