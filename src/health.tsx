import type { SourceState } from '../api/monitor'
import type { Story } from '../api/core'
import { stamp } from './utils'
import { state } from './availability'
export function HealthPanel({ channels }: { channels: SourceState[] }) {
  if (!channels?.length) return null
  return (
    <section className="health">
      <h3>Estado de las fuentes directas</h3>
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
              <span className={'status ' + c.status}>{state(c)}</span>
            </summary>
            <dl>
              {Object.entries({
                Método: c.method.toUpperCase() || 'Sin consulta',
                'Notas publicadas en 24 h': c.success ? c.activity?.n || 0 : 'Sin datos',
                'Intervalo medio de publicación (24 h)':
                  c.activity?.avgMinutes != null ? c.activity.avgMinutes + ' min' : 'Sin datos',
                'Última consulta': c.checked ? stamp(c.checked) : 'Sin consulta',
                'Último éxito': c.success ? stamp(c.success) : 'Sin registro',
                'Últimas altas': c.changed ? stamp(c.changed) : 'Sin registro',
                'Intervalo actual': c.interval + ' min',
                'Próxima consulta prevista': c.next ? stamp(c.next) : 'En cola',
                'Registros obtenidos':
                  c.status === 'error'
                    ? 'Sin datos'
                    : c.status === 'unchanged'
                      ? 'Sin cambios (304)'
                      : c.fetched,
                'Nuevos enlaces': c.status === 'error' ? 'Sin datos' : c.inserted,
                'Fallos consecutivos': c.failures,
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
