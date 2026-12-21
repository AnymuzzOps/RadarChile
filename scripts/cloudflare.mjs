import assert from 'node:assert/strict'
import { readFileSync, writeFileSync } from 'node:fs'
const mode = process.argv[2]
const config = JSON.parse(readFileSync('wrangler.jsonc', 'utf8'))
const expected = ['*/2 * * * *', '*/3 * * * *', '17 * * * *']
const verify = list => assert.deepEqual([...list].sort(), [...expected].sort(), 'Cron Triggers inesperados')
verify(config.triggers.crons)
assert.equal(config.name, 'radarchile')
assert.equal(config.main, 'worker.ts')
assert.equal(config.assets.directory, './dist')
assert.equal(config.assets.binding, 'ASSETS')
assert.equal(config.d1_databases.length, 1)
const [db] = config.d1_databases
assert.equal(db.database_name, 'radarchile')
assert.equal(db.binding, 'DB')
assert.equal(db.migrations_dir, 'migrations')
assert.ok(!config.ai && !config.provision, 'No activar servicios adicionales')
if (mode === 'check') {
  console.log('Configuración de Worker, assets, D1 y tres cron verificada')
} else {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token, D1_DATABASE_ID: id } = process.env
  if (!token || !/^[a-f0-9]{32}$/i.test(account || '') ||
      !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id || '')) {
    throw Error('Revisa los secretos de Cloudflare y la variable D1_DATABASE_ID')
  }
  async function get(path) {
    const res = await fetch('https://api.cloudflare.com/client/v4/accounts/' + account + path, {
      headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000),
    })
    if (!res.ok) throw Error('Error de Cloudflare HTTP ' + res.status)
    const body = await res.json()
    assert.equal(body.success, true)
    return body.result
  }
  if (mode === 'prepare') {
    const remote = await get('/d1/database/' + id)
    assert.equal(remote.name, db.database_name, 'La base remota no coincide')
    assert.equal(remote.uuid, id)
    db.database_id = id
    writeFileSync('wrangler.ci.json', JSON.stringify(config), { mode: 0o600 })
  } else if (mode === 'verify') {
    const result = await get('/workers/scripts/radarchile/schedules')
    verify((result.schedules ?? result).map(item => item.cron))
    console.log('Cloudflare confirma los tres horarios')
  } else throw Error('Modo desconocido')
}
