import assert from 'node:assert/strict';
import {test} from 'node:test';
import {inferEventStart} from '../src/shared/event-starts.ts';
const article={title:'Incendio forestal afecta a la comuna',summary:'El incendio comenzó el miércoles 30 de diciembre de 2026.',publishedAt:'2026-12-31T16:00:00Z',sourceName:'Medio',url:'https://example.com/noticia'};
test('extracts an explicit occurrence date from a relevant source, not the publication date',()=>{
 const e=inferEventStart(article.title,[article]);
 assert.equal(e?.day,'2026-12-30');
 assert.equal(e?.sourceUrl,article.url);
});
test('does not guess onset, accept dates after publication, or combine conflicting accounts',()=>{
 assert.equal(inferEventStart(article.title,[{...article,summary:'La autoridad publicó información.'}]),undefined);
 assert.equal(inferEventStart(article.title,[{...article,summary:'El incendio comenzó el 1 de enero de 2027.'}]),undefined);
 assert.equal(inferEventStart(article.title,[article,{...article,summary:'El incendio comenzó el 29 de diciembre de 2026.'}]),undefined);
});
test('does not infer the start of a different event from an article',()=>{
 assert.equal(inferEventStart('Accidente de tránsito',[article]),undefined);
});

test('a named trial can have begun months earlier, when the date is explicit',()=>{
 const trial={...article,title:'Juicio de la arista Kimün',summary:'El juicio comenzó el 23 de julio de 2026.'};
 assert.equal(inferEventStart(trial.title,[trial])?.day,'2026-07-23');
});
