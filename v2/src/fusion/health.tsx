import { useState } from 'react'
import type { SourceState } from '../shared/edition'
import { stamp } from './utils'
import { state } from './availability'
export function HealthPanel({ channels,monitorEnabled,monitorRoundMinutes,lastIngestAt }: { channels: SourceState[];monitorEnabled?:boolean;monitorRoundMinutes?:number;lastIngestAt?:string|null }) {
  const [filter,setFilter]=useState('Todas')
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
      <p>La disponibilidad corresponde a la última consulta. Un bloqueo o error no significa que el medio no cubrió una noticia. Consultas vencidas: {expired}.</p>
      <div className="sourceStatusFilter" role="group" aria-label="Filtrar estado de fuentes">{['Todas','Disponible','Inaccesible','Consulta vencida','Pendiente'].map(label=><button key={label} type="button" aria-pressed={filter===label} onClick={()=>setFilter(label)}>{label==='Todas'?'Todas':label==='Disponible'?'Disponibles':label==='Inaccesible'?'Inaccesibles':label}</button>)}</div>
      <div className="sourcesGrid">
        {channels.filter(c=>filter==='Todas'||state(c)===filter).map((c) => (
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
                'Motivo': c.error ? (/robots_HTTP_(401|403|407|429|451)|ruta_excluida_por_robots|robots_ilegible|pausa_por_robots|pausa_por_estado_HTTP|HTTP (401|403|407|429|451)/i.test(c.error)?'Restricción o pausa de acceso del medio':/timeout|aborted/i.test(c.error)?'Tiempo de respuesta excedido':/redireccion|HTTP 30/i.test(c.error)?'Redirección no resuelta':'Error de consulta') : '—',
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

