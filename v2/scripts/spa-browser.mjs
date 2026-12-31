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
 await deep.close();
 console.log('SPA verificada: header idéntico, sin recargas, una edición, menú móvil, enlaces profundos y Atrás/Adelante.');
}finally{await browser.close()}
