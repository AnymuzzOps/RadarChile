import { sqlite } from '../api/sqlite.ts'
import { due, health } from '../api/monitor.ts'
import { feeds } from '../api/feeds.ts'

// Diagnóstico aislado: usa exactamente las fuentes y reglas del monitor,
// respeta robots.txt, no altera la base productiva ni publica titulares.
const db = sqlite(':memory:')
await due(db, feeds.length)
const channels = await health(db)
const summary = channels.map(c => ({ fuente:c.name, oficial:c.official, estado:c.status, consultada:c.checked, exitosa:c.success, notasDetectadas:c.fetched, nuevas:c.inserted, error:c.error, metodo:c.method }))
console.log('RADAR_DIAGNOSTICO ' + JSON.stringify({ fecha:new Date().toISOString(), entorno:'GitHub Actions', fuentes:summary, consultasExitosas:summary.filter(c=>c.exitosa).length }))
console.table(summary.map(({fuente,estado,notasDetectadas,nuevas,error})=>({fuente,estado,notasDetectadas,nuevas,error})))
