import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('.local', { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
try {
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [320, 680],
    [820, 1000],
    [1280, 720],
  ]) {
    const page = await browser.newPage({ reducedMotion: 'reduce', viewport: { width, height } })
    page.setDefaultTimeout(4500)
    const errors = []
    page.on('pageerror', (e) => {
      errors.push(e.message)
      console.error(e)
    })
    page.on('requestfailed', (r) => errors.push(r.url()))
    const btn = (name) => page.getByRole('button', { name, exact: true }).first()
    const loc = (s) => page.locator(s).first()
    const check = async () =>
      assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), 'desborde ' + width)
    await page.goto(process.argv[2] || 'http://localhost:3000')
    await page.waitForSelector('h1');
    assert.match(await loc('h1').innerText(), /medios no registran cobertura/)
    assert.match(await loc('.monitorStatus').innerText(), /Edición histórica/)
    assert.match(await loc('.missionCaveat').innerText(), /Sin detección no equivale/)
    assert.ok(await loc('.mission').isVisible())
    await page.evaluate(() => document.fonts.ready)
    await check()
    await page.screenshot({ path: '.local/hero' + width + '.png' })
    await btn('Siguiente').click()
    assert.match(await loc('.storyTitle').innerText(), /La Cruz/)
    await btn('Anterior').click()
    await btn('Guardar noticia').click()
    await btn('Guardados').click()
    assert.equal(await page.locator('.result').count(), 1)
    await btn('Cerrar').click()
    await btn('Ver fuentes').click()
    assert.equal(await page.locator('dialog .article').count(), 16)
    await page.keyboard.press('Escape')
    await btn('Ver cobertura').click()
    await page.waitForTimeout(650)
    await check()
    await page.screenshot({ path: '.local/panel' + width + '.png' })
    await page.locator('summary').first().click()
    assert.equal(await page.locator('details[open] .article').count(), 1)
    await btn('Sin detección 9').click()
    assert.equal(await page.locator('.absent').count(), 9)
    await page.locator('.tabs button').nth(1).click()
    await btn('Primera por fuente').click()
    assert.equal(await page.locator('.moment').count(), 11)
    await check()
    await page.locator('.tabs button').nth(2).click()
    await page.getByRole('checkbox').check()
    assert.equal(await page.locator('.compare button').count(), 5)
    await page.locator('.days button').first().click()
    await check()
    await btn('Buscar').click()
    await page.locator('input[type=search]').fill('penaflor')
    await page.locator('.result button').first().click()
    assert.match(await loc('.storyTitle').innerText(), /Peñaflor/)
    await check()
    assert.deepEqual(errors, [])
    console.log(width, 'OK')
    await page.close()
  }
} finally {
  await browser.close()
}
