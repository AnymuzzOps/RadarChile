import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
try {
 for(const width of [390,768,1440,1920]){
  const p=await browser.newPage({viewport:{width,height:width===1920?924:900}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://localhost:8791/');
  await p.getByRole('heading',{name:/Las 5 noticias clave de Chile/}).waitFor();
  await p.getByText(/Edición histórica|Muestra verificada|Edición directa/).first().waitFor();
  assert.equal(await p.locator(".thumbnail").count(),5);
  await p.locator('.heroCoverage').waitFor();
  // All five selectable news cards and the data preview must fit the first screen
  // at the user's 1920 x 924 viewport and on common responsive sizes.
  if(width===390||width>=1440){
    const cards=p.locator('.hero .thumbnail');
    for(let i=0;i<5;i++){
      await cards.nth(i).click();
      await p.evaluate(()=>window.scrollTo(0,0));
      assert.equal(await p.locator('.heroCoverage').evaluate(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1}),true,'Hero chart not visible '+width+' story '+i);
      assert.equal(await cards.evaluateAll(es=>es.every(e=>{const r=e.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1})),true,'Hero cards clipped '+width+' story '+i);
    }
    await cards.first().click();await p.evaluate(()=>window.scrollTo(0,0));
    await p.screenshot({path:`/tmp/fusion-hero-${width}.png`});
  }
  const scene=p.locator('.scene').first();await scene.waitFor();
  assert.ok(await scene.evaluate(el=>el.classList.contains('storyPhotoBlank')||(el instanceof HTMLImageElement&&el.src.startsWith('https://')&&!/unsplash|\/andes\.webp|\/bosque\.webp/.test(el.src))));
  assert.ok(await p.locator('a[href="/observatorio"]').count()>0);
  assert.ok(await p.locator('a[href="/ranking"]').count()>0);
  await p.getByRole("button",{name:"Ver cobertura"}).click();
  await p.getByRole("heading",{name:"Observatorio de medios"}).waitFor();
  await p.getByRole("heading",{name:"Comentario RadarChile"}).waitFor();
  await p.getByText("Inicio del acontecimiento",{exact:true}).waitFor();
  await p.getByRole("heading",{name:"¿Qué medios dieron más cobertura?"}).waitFor();
  await p.locator(".curvePath").waitFor();
  assert.equal(await p.locator(".curveImportanceLine").count(),1);
  await p.getByRole("button",{name:"Medios",exact:true}).click();
  await p.getByRole("button",{name:"%",exact:true}).click();
  assert.equal(await p.getByRole("button",{name:"%",exact:true}).getAttribute("aria-pressed"),"true");
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  // Long case: the documented day (before first press coverage) must be visible
  // at every viewport, and the full series must not overflow internally.
  await p.goto('http://localhost:8791/?caso=actual-los-bronces');
  await p.locator('.heroMiniGraph g[data-day="2026-11-26"]').hover();
  await p.locator('.heroMiniTooltip').waitFor();
  assert.match(await p.locator('.heroMiniTooltip').innerText(),/T13/i);
  await p.getByRole('button',{name:'Ver cobertura'}).click();
  const chart=p.locator('.coverageChart');
  await chart.waitFor();
  await chart.locator('.curvePath').waitFor();
  assert.equal(await chart.locator('.curveImportanceLine').count(),1);
  // Only days with press evidence get shaded, a solid dot and a daily marker.
  assert.equal(await chart.locator('.curveActiveBand[data-day="2026-11-25"]').count(),0);
  assert.equal(await chart.locator('.curveActiveBand[data-day="2026-11-26"]').count(),1);
  assert.equal(await chart.locator('.coverageStripNews[data-day="2026-11-25"]').count(),0);
  assert.equal(await chart.locator('.coverageStripNews[data-day="2026-11-26"]').count(),1);
  assert.equal(await chart.locator('.curveActiveBand').count(),await chart.locator('.coverageStripNews').count());
  assert.ok((await chart.locator('.curveFill').getAttribute('clip-path')).startsWith('url(#coverage-active-'));
  await chart.locator('.curveFrame g[data-day="2026-11-26"]').hover();
  await chart.getByRole('tooltip').waitFor();
  assert.match(await chart.getByRole('tooltip').innerText(),/T13/i);
  await chart.locator('.coverageDateChip[data-day="2026-11-26"]').click();
  assert.equal(await chart.locator('.coverageDateChip[data-day="2026-11-26"]').getAttribute('aria-pressed'),'true');
  assert.equal(await chart.locator('input[type=date]').inputValue(),'2026-11-26');
  assert.ok(await chart.locator('.coverageArticleLink[href^="https://"]').count()>0);
  assert.match(await chart.locator('.coverageArticleList').innerText(),/T13/i);
  await p.getByRole('heading',{name:'¿Qué medios requieren seguimiento?'}).waitFor();
  assert.equal(await p.getByText('Ver detalle por medio y enlaces',{exact:true}).count(),0);
  assert.ok(await p.locator('a.coverageSourcesLink[href="/fuentes"]').count()>0);
  if(width===390||width===1440)await chart.screenshot({path:`/tmp/fusion-curve-active-${width}.png`});
  await chart.getByRole('button',{name:'Medios',exact:true}).click();
  assert.ok(await chart.locator('.coverageDay').count()>=36,'Missing dates in full timeline');
  await chart.locator('.coverageStartCard').click();
  assert.equal(await chart.locator('.coverageDay[data-day="2026-11-25"]').getAttribute('aria-pressed'),'true');
  assert.equal(await chart.locator('.coverageStartCard b').innerText(),'0 publicaciones');
  assert.equal(await chart.locator('.coveragePlotBody').evaluate(el=>el.scrollWidth<=el.clientWidth+2),true,'Graph overflows at '+width);
  assert.equal(await chart.locator('.coverageBars').evaluate(el=>[...el.querySelectorAll('.coverageDay')].every(d=>d.getBoundingClientRect().left>=el.getBoundingClientRect().left-1&&d.getBoundingClientRect().right<=el.getBoundingClientRect().right+1)),true,'Dates clipped at '+width);
  await chart.locator('.coveragePeakCard').click();
  assert.equal(await chart.locator('.coverageDay.isPeak.isActive').count(),1);
  if(width===390||width===1440)await chart.screenshot({path:`/tmp/fusion-coverage-${width}.png`});
  // Grouped historical curves still show actual publication days in the daily strip.
  await p.goto('http://localhost:8791/?caso=actual-kimun');
  await p.getByRole('button',{name:'Ver cobertura'}).click();
  await p.locator('.coverageChart .coverageDayStrip').waitFor();
  assert.equal(await p.locator('.coverageStripNews[data-day="2023-06-27"]').count(),1);
  assert.equal(await p.locator('.coverageStripNews[data-day="2023-06-28"]').count(),0);
  assert.equal(await p.locator('.coverageStripNews[data-day="2026-12-30"]').count(),1);
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Historical date strip overflows '+width);
  // Ranking and observatory consume the exact same edition as the homepage.
  const api=await p.request.get('http://localhost:8791/api/edition');const ed=await api.json();
  await p.goto('http://localhost:8791/ranking');
  await p.getByRole('heading',{name:'Ranking completo',exact:true}).waitFor();
  assert.equal(await p.locator('.editionRankRow').first().getAttribute('data-story-id'),ed.cover[0]);
  if(ed.stories.some(s=>s.publicInterest)){
    const impact=p.getByRole('group',{name:'Enfoque de impacto ciudadano'});await impact.waitFor();
    assert.equal(await impact.getByRole('button',{name:/Impacto directo/}).getAttribute('aria-pressed'),'true');
    await impact.getByRole('button',{name:/Contexto/}).click();
    assert.equal(await impact.getByRole('button',{name:/Contexto/}).getAttribute('aria-pressed'),'true');
    const contextIds=await p.locator('.editionRankRow').evaluateAll(es=>es.map(e=>e.getAttribute('data-story-id')));
    assert.ok(contextIds.every(id=>ed.stories.find(s=>s.id===id)?.publicInterest?.level==='context'));
    await impact.getByRole('button',{name:/Impacto directo/}).click();
    await p.locator('.editionRankRow').first().waitFor();
  }
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Ranking overflow '+width);
  await p.locator('.editionRankRow').first().locator('.editionRankAction').click();
  await p.waitForURL(/\?caso=.*vista=cobertura/);
  await p.locator('#cobertura').getByRole('heading',{name:'Comentario RadarChile'}).waitFor();
  await p.goto('http://localhost:8791/observatorio');
  await p.getByRole('heading',{name:'Observatorio de las 5 noticias',exact:true}).waitFor();
  const cards=p.locator('.editionObservatoryCard');
  await cards.first().waitFor(); // The page heading renders before its asynchronous edition.
  assert.equal(await cards.count(),5);
  for(let n=0;n<5;n++){
    await cards.nth(n).click();
    assert.equal(await cards.nth(n).getAttribute('aria-pressed'),'true');
    await p.locator('.editionObsSelected').getByRole('heading',{name:'Comentario RadarChile'}).waitFor();
    await p.locator('.editionObsSelected').getByRole('heading',{name:'¿Qué medios dieron más cobertura?'}).waitFor();
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Observatorio overflow '+width+' '+n);
  }
  await p.goto('http://localhost:8791/fuentes');
  await p.getByRole('heading',{name:'Fuentes y medios',exact:true}).waitFor();
  await p.getByRole('heading',{name:'Estado de las fuentes directas'}).waitFor();
  await p.getByRole('heading',{name:'¿Qué medios cubren las noticias clave?'}).waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'Fuentes overflow '+width);
  if(width===390||width===1440){await p.goto('http://localhost:8791/ranking');await p.locator('.editionRankRow').first().waitFor();await p.screenshot({path:`/tmp/fusion-ranking-${width}.png`,fullPage:true});}
  for(const route of ['/metodologia']){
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
