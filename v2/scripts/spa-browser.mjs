import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
const base='http://localhost:8791';
try{
 for(const width of [390,1440]){
  const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
  const errors=[];let documents=0,editions=0;
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',r=>{if(r.resourceType()==='document')documents++;if(new URL(r.url()).pathname==='/api/edition')editions++});
  await page.goto(base+'/');
  await page.getByRole('heading',{name:'Las 5 noticias clave de Chile'}).waitFor();
  await page.locator('.hero .thumbnail').first().waitFor();
  const firstRequestCount=editions;
  const originalHeight=await page.locator('header.appHeader').evaluate(e=>{window.__radarHeader=e;window.__radarWindowToken='preservado';return e.getBoundingClientRect().height});
  async function sameHeader(){
   const state=await page.evaluate(()=>({same:document.querySelector('header.appHeader')===window.__radarHeader,token:window.__radarWindowToken,height:document.querySelector('header.appHeader')?.getBoundingClientRect().height,overflow:document.documentElement.scrollWidth>innerWidth}));
   assert.equal(state.same,true,'Se reemplazó el nodo header');
   assert.equal(state.token,'preservado','Hubo recarga documental');
   assert.equal(state.height,originalHeight,'Cambió la altura del header');
   assert.equal(state.overflow,false,'Desbordamiento horizontal');
   assert.equal(documents,1,'Navegación recargó el documento');
   assert.equal(await page.locator('header').count(),1,'Header duplicado');
  }
  async function nav(label,section,heading){
   if(width===390){
    await page.locator('header').getByRole('button',{name:'Menú',exact:true}).click();
    await page.locator('dialog[open]').getByRole('link',{name:label,exact:true}).click();
   }else await page.locator('header nav').getByRole('link',{name:label,exact:true}).click();
   await page.waitForURL(url=>url.pathname===section);
   await page.getByRole('heading',{name:heading,exact:true}).waitFor();
   assert.equal(await page.locator('header nav a[aria-current="page"]').getAttribute('href'),section);
   assert.equal(await page.locator('dialog[open]').count(),0);
   await sameHeader();
  }
  await nav('Ranking','/ranking','Ranking completo');
  const first=page.locator('.editionRankRow').first();
  await first.waitFor();const caseId=await first.getAttribute('data-story-id');
  await first.locator('.editionRankAction').click();
  await page.waitForURL(url=>url.pathname==='/'&&url.searchParams.get('caso')===caseId&&url.searchParams.get('vista')==='cobertura');
  await page.locator('#cobertura').getByRole('heading',{name:'Comentario RadarChile'}).waitFor();
  await sameHeader();
  assert.ok(await page.evaluate(()=>document.getElementById('cobertura').getBoundingClientRect().top<200),'El enlace profundo no ubicó la ficha');
  await page.goBack();await page.getByRole('heading',{name:'Ranking completo',exact:true}).waitFor();await sameHeader();
  await page.goForward();await page.locator('#cobertura').getByRole('heading',{name:'Comentario RadarChile'}).waitFor();await sameHeader();
  await nav('Observatorio','/observatorio','Observatorio de las 5 noticias');
  await page.locator('.editionObservatoryCard').last().click();
  const selectedUrl=page.url();
  await nav('Fuentes','/fuentes','Fuentes y medios');
  await page.goBack();await page.waitForURL(selectedUrl);await page.locator('.editionObsSelected').waitFor();await sameHeader();
  assert.equal(await page.locator('.editionObservatoryCard').last().getAttribute('aria-pressed'),'true','La selección del caso no persistió en Atrás');
  await page.goForward();await page.getByRole('heading',{name:'Fuentes y medios',exact:true}).waitFor();await sameHeader();
  await nav('Alertas','/alertas','Alertas de cobertura');
  await page.getByRole('group',{name:'Alcance de noticias'}).waitFor();
  await page.locator('.alertByMedia').waitFor();await sameHeader();
  assert.equal(await page.locator('.alertCase').count(),0,'La página debe priorizar nombres de medios, no fichas de noticias');
  await nav('Metodología','/metodologia','Cómo medimos la cobertura mediática');
  await nav('Portada','/','Las 5 noticias clave de Chile');
  assert.equal(editions,firstRequestCount,'Se descargó una edición por cada ruta');
  assert.deepEqual(errors,[]);
  await page.close();
 }
 // Una URL pública abierta directamente sigue siendo navegable dentro de la misma app.
 const deep=await browser.newPage({viewport:{width:1200,height:900}});
 await deep.goto(base+'/ranking');await deep.getByRole('heading',{name:'Ranking completo',exact:true}).waitFor();
 await deep.locator('header').evaluate(e=>window.__directHeader=e);
 await deep.locator('header nav').getByRole('link',{name:'Portada',exact:true}).click();
 await deep.getByRole('heading',{name:'Las 5 noticias clave de Chile'}).waitFor();
 assert.equal(await deep.evaluate(()=>document.querySelector('header')===window.__directHeader),true);
 // Exercise a real alert card with controlled evidence in the browser, including
 // the critical distinction between a successful query and an inaccessible feed.
 const fixture=(await (await deep.request.get(base+'/api/edition')).json());
 const clock=Date.now(),iso=(minutes)=>new Date(clock-minutes*60000).toISOString();
 const activeId=fixture.cover[0],activeStory=fixture.stories.find(s=>s.id===activeId);
 activeStory.origin='RadarChile';activeStory.score=80;activeStory.region='Nacional';
 activeStory.publicInterest={level:'direct',area:'salud, ambiente o emergencia',reason:'Alerta comprobada'};
 activeStory.updated=iso(120);activeStory.articles=[
  {ref:'official',source:'Ministerio de Salud',title:'Alerta alimentaria',date:iso(600),link:'https://example.test/alerta',official:true},
  {ref:'a',source:'BioBioChile',title:'Alerta informada',date:iso(180),link:'https://example.test/a'},
  {ref:'b',source:'Cooperativa',title:'Alerta informada',date:iso(120),link:'https://example.test/b'}
 ];
 fixture.lastIngestAt=iso(1);fixture.cut=iso(1);fixture.channels=fixture.channels.map(s=>s.name==='T13'?{...s,status:'ok',checked:iso(5),success:iso(5),fetched:10}:s.name==='Emol'?{...s,status:'error',checked:iso(5),success:null,error:'HTTP 403',fetched:0}:{...s,status:'pending',checked:null,success:null,fetched:0});
 await deep.close();
 const ap=await browser.newPage({viewport:{width:1200,height:900}});
 await ap.route('**/api/edition',route=>route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(fixture)}));
 await ap.goto(base+'/alertas');await ap.getByRole('heading',{name:'Alertas de cobertura',exact:true}).waitFor();
 await ap.locator('.alertByMedia').waitFor();
 assert.match(await ap.locator('.alertByMedia').innerText(),/T13/);
 assert.doesNotMatch(await ap.locator('.alertByMedia').innerText(),/Emol/);
 await ap.getByRole('combobox',{name:'Filtrar alerta por noticia'}).selectOption(activeId);
 const medium=ap.locator('.alertMediaCase').filter({has:ap.getByRole('heading',{name:'T13',exact:true})});
 await medium.waitFor();
 assert.match(await medium.locator('.alertMetricCase.review').innerText(),/Plazo 6 h/);
 assert.ok(await medium.locator('.alertMediumMetrics').isVisible());
 assert.ok(await medium.locator('a.alertOriginal[href="https://example.test/alerta"]').count()>0);
 assert.equal(await ap.locator('.alertCase').count(),0);
 assert.ok(await ap.locator('.alertMetricCase.late').count()>0);
 await ap.close();
 console.log('SPA verificada: header idéntico, sin recargas, una edición, menú móvil, enlaces profundos y Atrás/Adelante.');
}finally{await browser.close()}
