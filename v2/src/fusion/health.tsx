import type { SourceState } from '../shared/edition'
import { stamp } from './utils'
import { state } from './availability'
export function HealthPanel({ channels,monitorEnabled,monitorRoundMinutes,lastIngestAt }: { channels: SourceState[];monitorEnabled?:boolean;monitorRoundMinutes?:number;lastIngestAt?:string|null }) {
  if (!channels?.length) return null
  const checked=channels.filter(c=>c.checked).length
  const available=channels.filter(c=>state(c)==='Disponible').length
  const unavailable=channels.filter(c=>state(c)==='Inaccesible').length
  const expired=channels.filter(c=>state(c)==='Consulta vencida').length
  return (
    <section className="health">
      <h3>Estado de las fuentes directas</h3>
      <div className="metrics" aria-label="Avance de consultas"><div><small>Consultadas</small><strong>{checked} <em>/ {channels.length}</em></strong></div><div><small>Disponibles</small><strong>{available}</strong></div><div><small>Inaccesibles</small><strong>{unavailable}</strong></div><div><small>Sin consultar</small><strong>{channels.length-checked}</strong></div></div>
      <p role="status"><b>{monitorEnabled===false?'Monitor pausado':monitorEnabled?'Monitor automático habilitado':'Estado del monitor no confirmado'}</b> · {lastIngestAt?'Última ingesta: '+stamp(lastIngestAt):'Todavía no hay ingestas registradas.'}{monitorEnabled&&monitorRoundMinutes? ' Una ronda nominal de fuentes tarda '+monitorRoundMinutes+' minutos; se consultan por lotes.':''}</p>
      <p><b>Sin consultar</b>: aún no hay registro de una consulta. <b>Inaccesible</b>: la última consulta falló. <b>Consulta vencida</b>: la fuente fue consultada, pero la información ya no es reciente ({expired}). Ninguno de estos estados prueba que el medio no cubrió un hecho.</p>
      <p>
        La disponibilidad refleja la última consulta de RadarChile. Una falla de acceso solo describe el
        resultado del monitor. Los datos históricos de Kimün se evalúan por separado.
      </p>
      <div className="sourcesGrid">
        {channels.map((c) => (
          <details key={c.name}>
            <summary>
              <div>
                <b>{c.name}</b>
                <small>
                  {c.official ? 'Organismo oficial' : c.regional ? 'Medio regional' : 'Medio nacional'}
                </small>
              </div>
              <span className={'status ' + c.status}>{!c.checked?'Sin consultar':state(c)}</span>
            </summary>
            <dl>
              {Object.entries({
                Método: c.method.toUpperCase() || 'Sin consulta',
                'Notas publicadas en 24 h': c.activity?.n ?? 'Sin datos',
                'Intervalo medio de publicación (24 h)':
                  c.activity?.avgMinutes != null ? c.activity.avgMinutes + ' min' : 'Sin datos',
                'Última consulta': c.checked ? stamp(c.checked) : 'Sin consulta',
                'Último éxito': c.success ? stamp(c.success) : 'Sin registro',
                'Últimas altas': c.changed ? stamp(c.changed) : 'Sin registro',
                'Ronda nominal': monitorEnabled&&monitorRoundMinutes ? monitorRoundMinutes+' min' : 'Monitor pausado',
                'Próxima consulta prevista': c.next ? stamp(c.next) : monitorEnabled?'En cola':'No programada',
                'Registros obtenidos':
                  !c.checked || c.status === 'error'
                    ? 'Sin datos'
                    : c.status === 'unchanged'
                      ? 'Sin cambios (304)'
                      : c.fetched,
                'Nuevos enlaces': 'Consultar historial',
                'Estado de consulta': !c.checked?'Sin consultar':state(c),
                'Último error': c.error || '—',
              }).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
            <a className="link" target="_blank" rel="noreferrer" href={c.url}>
              Canal de origen ↗
            </a>
          </details>
        ))}
      </div>
    </section>
  )
}

