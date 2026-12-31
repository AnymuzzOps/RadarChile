import assert from 'node:assert/strict';
import {test} from 'node:test';
import {editionRanking,filterRanking,auditedCoverage,type RankFilters} from '../src/shared/ranking-model.ts';
import type {Edition,Story} from '../src/shared/edition.ts';
const mk=(id:string,score:number,updated='2026-12-31T12:00:00Z',origin='RadarChile',count=2)=>({id,title:id,score,updated,origin,count,category:'Emergencia',region:'Metropolitana',articles:[],scores:[score,score],summary:'',coverage:{A:'covered',B:'undetected',C:'pending'}} as unknown as Story);
const a=mk('a',70),b=mk('b',80),c=mk('c',90),archived=mk('old',99,'2026-12-10T12:00:00Z','Kimün');
const edition={stories:[c,b,a,archived],cover:['a','b'],cut:'2026-12-31T17:00:00Z',lastIngestAt:'2026-12-31T17:00:00Z'} as Edition;
const filters:RankFilters={q:'',category:'',region:'',period:'7',sort:'relevance',undercovered:false};
test('ranking follows the published cover and includes all other current events',()=>{
 assert.deepEqual(editionRanking(edition).map(r=>r.story.id),['a','b','c','old']);
 assert.deepEqual(filterRanking(edition,filters).map(r=>r.story.id),['a','b','c']);
 assert.equal(filterRanking(edition,{...filters,period:'all'}).length,4);
});
test('search, region and ordering work without requerying a stale database',()=>{
 assert.deepEqual(filterRanking(edition,{...filters,q:'b'}).map(r=>r.story.id),['b']);
 assert.equal(filterRanking(edition,{...filters,region:'Atacama'}).length,0);
 assert.deepEqual(filterRanking(edition,{...filters,sort:'severity'}).map(r=>r.story.id),['c','b','a']);
});
test('unknown sources never become undetected or low-coverage claims',()=>{
 const x=auditedCoverage(a);
 assert.equal(x?.unknown,1);assert.equal(x?.adequate,false);
 assert.equal(filterRanking(edition,{...filters,undercovered:true}).length,0);
});

test('impact filter separates direct effects in Chile from relevant context, keeps legacy editions usable',()=>{
 const direct={...a,publicInterest:{level:'direct' as const,area:'ambiente',reason:'Impacto en la población'}},context={...b,publicInterest:{level:'context' as const,area:'política',reason:'Contexto'}};
 const data={...edition,stories:[direct,context,archived],cover:['a','b']};
 assert.deepEqual(filterRanking(data,{...filters,impact:'direct'}).map(r=>r.story.id),['a']);
 assert.deepEqual(filterRanking(data,{...filters,impact:'context'}).map(r=>r.story.id),['b']);
 assert.deepEqual(filterRanking(data,{...filters,impact:'all'}).map(r=>r.story.id),['a','b']);
 assert.deepEqual(filterRanking(edition,{...filters,impact:'direct'}).map(r=>r.story.id),['a','b','c']);
});
