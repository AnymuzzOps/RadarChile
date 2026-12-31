import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mediaAudit,compareMedia,coverageAlerts} from '../src/shared/media-audit.ts';
import type {Article,Edition,Story,SourceState} from '../src/shared/edition.ts';
const now=new Date('2026-12-31T18:00:00Z');
const a=(source:string,date:string,official=false,dateOnly=false):Article=>({source,date,official,dateOnly,ref:source+'-'+date,link:'https://example.com/'+encodeURIComponent(source)+'/'+date,title:'Noticia'});
const channel=(name:string,options:Partial<SourceState>={}):SourceState=>({name,official:false,regional:false,url:'https://example.com/feed',checked:'2026-12-31T17:30:00Z',success:'2026-12-31T17:30:00Z',changed:null,next:'',status:'ok',method:'rss',fetched:20,inserted:0,failures:0,error:'',interval:60,...options});
const story=(overrides:Partial<Story>={}):Story=>({id:'case',title:'Contaminación de río en Los Lagos',region:'Los Lagos',category:'Medio ambiente',score:92,origin:'Muestra verificada',articles:[a('BioBioChile','2026-12-28T12:00:00Z'),a('Cooperativa','2026-12-28T13:00:00Z'),a('La Tercera','2026-12-29T14:00:00Z'),a('SMA','2026-12-27T12:00:00Z',true)],...overrides} as Story);
const edition=(channels:SourceState[],s=story()):Edition=>({channels,lastIngestAt:'2026-12-31T17:31:00Z',cut:'2026-12-31T17:31:00Z',stories:[s],cover:[s.id]} as Edition);
test('compares located dates, identifies a fresh nonempty unmatching feed, and never counts blocked or old queries as misses',()=>{
 const s=story(),d=edition([channel('BioBioChile'),channel('Cooperativa'),channel('La Tercera'),channel('T13'),channel('Emol',{status:'error',error:'HTTP 403'}),channel('CNN Chile',{success:'2026-12-31T10:00:00Z'}),channel('ADN Radio',{fetched:0}),channel('Ministerio de Salud',{official:true})],s);
 const r=mediaAudit(s,d,now),row=(name:string)=>r.rows.find(x=>x.name===name);
 assert.equal(r.reviewReady,true);
 assert.equal(r.firstDay,'2026-12-28');assert.equal(row('BioBioChile')?.state,'early');assert.equal(row('La Tercera')?.delayDays,1);
 assert.equal(row('T13')?.state,'review');assert.equal(row('Emol')?.state,'unknown');assert.equal(row('CNN Chile')?.state,'unknown');assert.equal(row('ADN Radio')?.state,'unknown');assert.equal(row('Ministerio de Salud'),undefined);assert.equal(row('SMA'),undefined);
});
test('no alerts for brand-new, low-impact, archive or fewer than three recent outlets; precise and date-only timestamps are handled conservatively',()=>{
 const d=edition([channel('T13')]);
 const fresh=story({articles:[a('A','2026-12-31T10:00:00Z'),a('B','2026-12-31T11:00:00Z'),a('C','2026-12-31T12:00:00Z')]});
 assert.equal(mediaAudit(fresh,d,now).rows.find(x=>x.name==='T13')?.state,'pending');
 assert.equal(mediaAudit(story({score:40}),d,now).reviewReady,false);
 assert.equal(mediaAudit(story({origin:'Kimün'}),d,now).reviewReady,false);
 assert.equal(mediaAudit(story({articles:[a('A','2026-12-27T08:00:00Z')]}),d,now).reviewReady,false);
 const dateOnly=story({articles:[a('A','2026-12-30T09:00:00Z',false,true),a('B','2026-12-30T10:00:00Z',false,true),a('C','2026-12-30T11:00:00Z',false,true)]});
 assert.equal(mediaAudit(dateOnly,d,now).reviewReady,false);
});
test('does not expect unrelated regional feeds; comparative counts preserve unknowns',()=>{
 const s=story(),d=edition([channel('Diario Los Lagos',{regional:true}),channel('Noticias Los Ríos',{regional:true}),channel('T13'),channel('BioBioChile'),channel('Emol',{status:'error'})],s);
 const rows=mediaAudit(s,d,now).rows;
 assert.ok(rows.some(x=>x.name==='Diario Los Lagos'));assert.ok(!rows.some(x=>x.name==='Noticias Los Ríos'));
 const c=compareMedia(d,now);
 assert.equal(c.find(x=>x.name==='BioBioChile')?.early,1);assert.equal(c.find(x=>x.name==='T13')?.review,1);assert.equal(c.find(x=>x.name==='Emol')?.insufficient,1);
});

test('urgent public-health alert uses corroborated official notice and six-hour benchmark, even below 60 importance',()=>{
 const s=story({score:54,publicInterest:{level:'direct',area:'salud, ambiente o emergencia',reason:'Alerta alimentaria'},articles:[a('Ministerio de Salud','2026-12-29T19:00:00Z',true),a('BioBioChile','2026-12-31T10:00:00Z'),a('Cooperativa','2026-12-31T11:00:00Z')]});
 const e=edition([channel('BioBioChile'),channel('Cooperativa'),channel('T13'),channel('Emol',{status:'error',error:'HTTP 403'})],s);
 const audit=mediaAudit(s,e,now);
 assert.equal(audit.urgent,true);assert.equal(audit.thresholdHours,6);assert.equal(audit.recentReference?.source,'Ministerio de Salud');assert.equal(audit.benchmarkAt,'2026-12-30T01:00:00.000Z');
 assert.equal(audit.reviewReady,true);assert.equal(audit.rows.find(x=>x.name==='T13')?.state,'review');assert.equal(audit.rows.find(x=>x.name==='Emol')?.state,'unknown');
 assert.equal(audit.rows.find(x=>x.name==='BioBioChile')?.afterBenchmark,true);
 const dashboard=coverageAlerts(e,'cover',now);assert.equal(dashboard.alertCases,1);assert.equal(dashboard.missingPairs,1);assert.equal(dashboard.media[0].name,'T13');
 assert.equal(dashboard.media.some(x=>x.name==='Emol'),false);
});
test('a recent accessible feed checked before the deadline remains pending, not an alert',()=>{
 const s=story({score:56,publicInterest:{level:'direct',area:'salud, ambiente o emergencia',reason:'Alerta urgente'},articles:[a('BioBioChile','2026-12-31T10:00:00Z'),a('Cooperativa','2026-12-31T11:00:00Z')]});
 const time=new Date('2026-12-31T17:45:00Z');
 const d=edition([channel('T13',{checked:'2026-12-31T15:55:00Z',success:'2026-12-31T15:55:00Z'}),channel('ADN Radio',{checked:'2026-12-31T17:10:00Z',success:'2026-12-31T17:10:00Z'})],s);
 const audit=mediaAudit(s,d,time);assert.equal(audit.reviewReady,true);assert.equal(audit.rows.find(r=>r.name==='T13')?.state,'pending');assert.equal(audit.rows.find(r=>r.name==='ADN Radio')?.state,'review');
});

test('a new announcement is not marked late by comparison with an old policy proposal',()=>{const s=story({score:71,publicInterest:{level:'direct',area:'economía real',reason:'Medida actual'},articles:[a('BioBioChile','2025-07-30T14:00:00Z'),a('T13','2026-12-31T10:00:00Z'),a('Emol','2026-12-31T11:00:00Z'),a('Cooperativa','2026-12-31T12:00:00Z')]});const d=edition([channel('BioBioChile'),channel('T13'),channel('Emol'),channel('Cooperativa')],s);const audit=mediaAudit(s,d,now);assert.equal(audit.reviewReady,false);assert.ok(audit.rows.every(r=>!r.afterBenchmark));assert.equal(coverageAlerts(d).lateMedia,0);});
