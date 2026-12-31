import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
try {
 for(const width of [390,768,1440]){
  const p=await browser.newPage({viewport:{width,height:900}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://localhost:8791/');
  await p.getByRole('heading',{name:/Las 5 noticias clave de Chile/}).waitFor();
  await p.getByText(/Edición histórica|Muestra verificada|Edición directa/).first().waitFor();
  assert.equal(await p.locator(".thumbnail").count(),5);
  await p.getByRole("button",{name:"Ver cobertura"}).click();
  await p.getByRole("heading",{name:"Observatorio de medios"}).waitFor();
  await p.getByRole("heading",{name:"Comentario RadarChile"}).waitFor();
  await p.getByText("Inicio del acontecimiento",{exact:true}).waitFor();
  await p.getByRole("heading",{name:"¿Qué medios dieron más cobertura?"}).waitFor();
  await p.getByRole("button",{name:"% del día"}).click();
  assert.equal(await p.getByRole("button",{name:"% del día"}).getAttribute("aria-pressed"),"true");
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  // Long case: the documented day (before first press coverage) must be visible
  // at every viewport, and the full series must not overflow internally.
  await p.goto('http://localhost:8791/?caso=actual-los-bronces');
  await p.getByRole('button',{name:'Ver cobertura'}).click();
  const chart=p.locator('.coverageChart');
  await chart.waitFor();
  assert.ok(await chart.locator('.coverageDay').count()>=36,'Missing dates in full timeline');
  await chart.locator('.coverageStartCard').click();
  assert.equal(await chart.locator('.coverageDay[data-day="2026-11-25"]').getAttribute('aria-pressed'),'true');
  assert.equal(await chart.locator('.coverageStartCard b').innerText(),'0 publicaciones');
  assert.equal(await chart.locator('.coveragePlotBody').evaluate(el=>el.scrollWidth<=el.clientWidth+2),true,'Graph overflows at '+width);
  assert.equal(await chart.locator('.coverageBars').evaluate(el=>[...el.querySelectorAll('.coverageDay')].every(d=>d.getBoundingClientRect().left>=el.getBoundingClientRect().left-1&&d.getBoundingClientRect().right<=el.getBoundingClientRect().right+1)),true,'Dates clipped at '+width);
  await chart.locator('.coveragePeakCard').click();
  assert.equal(await chart.locator('.coverageDay.isPeak.isActive').count(),1);
  if(width===390||width===1440)await chart.screenshot({path:`/tmp/fusion-coverage-${width}.png`});
  for(const route of ['/ranking','/observatorio','/fuentes','/metodologia']){
    await p.goto('http://localhost:8791'+route);
    await p.locator('h1').first().waitFor();
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,route+' '+width);
  }
  assert.deepEqual(errors,[]);
  await p.goto('http://localhost:8791/');await p.getByRole('heading',{name:/Las 5 noticias clave de Chile/}).waitFor();
  if(width===390||width===1440)await p.screenshot({path:`/tmp/fusion-${width}.png`,fullPage:true});
  await p.close();
 }
 console.log('Navegación y responsive: 390, 768, 1440 px');
} finally {await browser.close();}
