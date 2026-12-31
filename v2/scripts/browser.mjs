import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--no-sandbox']});
try {
 for(const width of [390,768,1440]){
  const p=await browser.newPage({viewport:{width,height:900}});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.goto('http://localhost:8791/');
  await p.getByRole('heading',{name:/Qué medios no registran cobertura/}).waitFor();
  await p.getByText(/Monitoreo aún sin ingestas/).waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  for(const route of ['/ranking','/observatorio','/fuentes','/metodologia']){
    await p.goto('http://localhost:8791'+route);
    await p.locator('h1').first().waitFor();
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,route+' '+width);
  }
  assert.deepEqual(errors,[]);
  await p.close();
 }
 console.log('Navegación y responsive: 390, 768, 1440 px');
} finally {await browser.close();}
