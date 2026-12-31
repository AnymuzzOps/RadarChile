import assert from 'node:assert/strict';
import {test} from 'node:test';
import {coverageInsight,parseChoices} from '../src/shared/coverage-insight.ts';
const a=(source:string,date:string,official=false)=>({source,date,official,link:'https://example.test/'+source+'/'+date});
test('separates verified occurrence from first press, later first reports and peak',()=>{
 const items=[a('Official','2026-11-25T10:00:00Z',true),a('T13','2026-11-27T00:00:00Z'),a('T13','2026-12-02T10:00:00Z'),a('Emol','2026-12-02T12:00:00Z'),a('Cooperativa','2026-12-02T13:00:00Z'),a('Emol','2026-12-03T10:00:00Z')];
 const result=coverageInsight('actual-los-bronces',items);
 assert.equal(result.start?.day,'2026-11-25');
 assert.equal(result.first?.day,'2026-11-26');
 assert.equal(result.gap,1);
 assert.deepEqual(result.later,[{day:'2026-12-02',names:['Cooperativa','Emol']}]);
 assert.equal(result.peak?.total,3);
 assert.equal(result.peak?.day,'2026-12-02');
 assert.match(result.paragraphs[0],/primera nota registrada/i);
});
test('unknown occurrence does not infer a start date, and official-only has no peak',()=>{
 const result=coverageInsight('unknown',[a('Gobierno','2026-12-03T10:00:00Z',true)]);
 assert.equal(result.start,undefined);assert.equal(result.first,null);assert.equal(result.peak,null);
 assert.match(result.paragraphs[0],/no ha verificado/i);
});
test('archive is explicitly labeled; ties and same-day reports do not fabricate later arrivals',()=>{
 const r=coverageInsight('old',[a('A','2026-09-01T10:00:00Z'),a('A','2026-09-02T10:00:00Z')],true);
 assert.equal(r.tied.length,2);assert.equal(r.later.length,0);assert.match(r.paragraphs[0],/archivo/);
});

test('AI selection only accepts an exact bounded list of existing variants',()=>{
 assert.deepEqual(parseChoices({response:'{"variants":[0,1]}'},2),[0,1]);
 assert.equal(parseChoices({response:'[1,2]'},2),null);
 assert.equal(parseChoices({response:'[0,1,1]'},2),null);
 assert.equal(parseChoices({response:'Invented statement'},2),null);
});

import {matchesVerifiedTopic,samePreventiveAlert} from '../src/shared/verified-topic.ts';
test('separates different fires instead of grouping by generic fire vocabulary',()=>{
 assert.equal(matchesVerifiedTopic('actual-paine',[], 'Incendio en Paine deja viviendas afectadas'),true);
 assert.equal(matchesVerifiedTopic('actual-paine',[], 'Helicóptero contra incendios forestales en Torres del Paine'),false);
 assert.equal(matchesVerifiedTopic('actual-lampa',[], 'Incendio forestal en Lampa'),true);
 assert.equal(samePreventiveAlert('Gobierno actualiza Botón Rojo','Incendio en Paine deja víctimas'),false);
 assert.equal(samePreventiveAlert('Gobierno actualiza Botón Rojo','Gobierno presenta Botón Rojo'),true);
});

test('food safety alerts match product as well as hazard, not another Minsal notice',()=>{assert.equal(matchesVerifiedTopic('actual-listeria',[],'Alerta por listeria en queso de cabeza'),true);assert.equal(matchesVerifiedTopic('actual-listeria',[],'MINSAL alerta por semilla tóxica en pimienta'),false);assert.equal(matchesVerifiedTopic('actual-listeria',[],'Alerta por listeria en salmón'),false);});
