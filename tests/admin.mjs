import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
mkdirSync('.local', { recursive: true })
const token = randomUUID()
const url = 'http://127.0.0.1:3417'
const app = spawn(process.execPath, ['--experimental-strip-types', 'local.ts', 'start'], {
  env: { ...process.env, MONITOR: 'off', RADAR_DB: ':memory:', PORT: '3417', ADMIN_TOKEN: token },
  stdio: 'inherit',
})
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/chromium' })
try {
  const page = await browser.newPage({ viewport: { width: 1365, height: 880 } })
  page.setDefaultTimeout(6000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const click = async (name) => page.getByRole('button', { name, exact: true }).first().click()
  for (let i = 0; i < 30; i++) {
    try {
      if ((await fetch(url)).ok) break
    } catch {}
    await new Promise((r) => setTimeout(r, 200))
  }
  await page.goto(url + '/admin')
  await page.locator('input[type=password]').fill('bad')
  await click('Ingresar')
  await page.getByText(/Acceso denegado/).waitFor()
  await page.locator('input[type=password]').fill(token)
  await click('Ingresar')
  await page.locator('.caseList button').first().click()
  await page.getByRole('textbox', { name: 'Titular', exact: true }).fill('Prueba interna de revisión')
  await page.screenshot({ path: '.local/editor.png' })
  await page.locator('.articleList input[type=checkbox]').nth(2).click()
  await click('Guardar cambios')
  await page.getByText('Cambios guardados.').waitFor()
  const get = async () => await (await fetch(url + '/api/edition')).json()
  assert.equal((await get()).stories[0].articles.length, 12)
  await click('Portada')
  for (const id of ['antofagasta', 'penaflor', 'puerto-montt', 'la-cruz', 'los-bronces'])
    await page.getByLabel('Fijar noticia').selectOption(id)
  await click('Bajar')
  await click('Guardar portada')
  await page.getByText('Cambios guardados.').waitFor()
  assert.deepEqual((await get()).cover, [
    'penaflor',
    'antofagasta',
    'puerto-montt',
    'la-cruz',
    'los-bronces',
  ])
  await click('Fuentes')
  await page.locator('summary').first().click()
  await page.setViewportSize({ width: 360, height: 760 })
  for (const tab of ['Fuentes', 'Historial', 'Portada', 'Revisión']) {
    await click(tab)
    assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth), tab)
  }
  await click('Salir')
  await page.getByText('Ingresar').waitFor()
  assert.deepEqual(errors, [])
  console.log('Panel OK')
} finally {
  app.kill()
  await browser.close()
}
