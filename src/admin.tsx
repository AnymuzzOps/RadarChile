import { useState } from 'react'
import type { Desk, Entry } from '../api/newsroom'
import { HealthPanel } from './health'
import { photos } from '../api/photos'
import { stamp, criteria, words } from './utils'
import { ArrowDown, ArrowUp, RefreshCw, X } from 'lucide-react'
export function Admin() {
  const [token, key] = useState(''),
    [data, set] = useState<Desk>(),
    [error, message] = useState(''),
    [busy, wait] = useState(false)
  const [tab, go] = useState('Revisión'),
    [selection, select] = useState<Entry>(),
    [search, find] = useState(''),
    [filter, scope] = useState('Todos'),
    [pins, arrange] = useState<string[]>([]),
    [note, lookup] = useState('')
  async function load(action?: object) {
    wait(true)
    message('')
    try {
      const response = await fetch('/api/admin', {
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        method: action ? 'POST' : 'GET',
        body: action ? JSON.stringify(action) : undefined,
      })
      const result = (await response.json()) as Desk & { error?: string }
      if (!response.ok) throw Error(result.error || 'No se pudo guardar')
      set(result)
      const current = result.cases.some((r) => r.status === 'published' && r.data.origin !== 'Kimün')
      arrange(
        result.pins
          .filter((p) =>
            result.cases.some((r) => r.id === p.entry && (r.data.origin !== 'Kimün') === current),
          )
          .map((p) => p.entry),
      )
      select(undefined)
      if (action) message('Cambios guardados.')
    } catch (e) {
      message(e instanceof Error ? e.message : 'Error de conexión')
    } finally {
      wait(false)
    }
  }
  const s = selection?.data
  const published = data?.cases.filter((r) => r.status === 'published') || []
  const live = published.some((r) => r.data.origin !== 'Kimün')
  const options = published.filter((r) => (r.data.origin !== 'Kimün') === live)
  const candidates =
    !s || !data
      ? []
      : s.origin === 'Kimün'
        ? data.cases.filter((x) => x.data.origin === 'Kimün').flatMap((x) => x.data.articles)
        : data.items
  const all = [...new Map([...(s?.articles || []), ...candidates].map((a) => [a.ref, a])).values()]
  function move(i: number, d: number) {
    const copy = [...pins]
    ;[copy[i], copy[i + d]] = [copy[i + d], copy[i]]
    arrange(copy)
  }
  return (
    <main className="admin wrap">
      <div className="dashTitle">
        <a className="brand" href="/">
          <img src="/radar.svg" alt="" />
          Radar<span>Chile</span>
        </a>
        {data && (
          <div className="tools">
            <button onClick={() => load()} disabled={busy}>
              <RefreshCw size={17} /> Actualizar
            </button>
            <button
              onClick={() => {
                key('')
                set(undefined)
                select(undefined)
                message('')
                go('Revisión')
              }}
            >
              Salir
            </button>
          </div>
        )}
      </div>
      <h2>Administración</h2>
      {!data ? (
        <form
          className="login"
          onSubmit={(e) => {
            e.preventDefault()
            load()
          }}
        >
          <label>
            Clave de administración
            <input
              type="password"
              value={token}
              required
              autoComplete="current-password"
              onChange={(e) => key(e.target.value)}
            />
          </label>
          <button disabled={busy} className="mainAction">
            Ingresar
          </button>
        </form>
      ) : (
        <div className="tabs">
          {['Revisión', 'Portada', 'Fuentes', 'Historial'].map((t) => (
            <button
              key={t}
              className={t === tab ? 'current' : ''}
              onClick={() => {
                go(t)
                message('')
              }}
            >
              {t}
            </button>
          ))}
        </div>
      )}
      {error && <p role="status">{error}</p>}
      {data && tab === 'Revisión' && (
        <div className="workspace">
          <section>
            <div className="filter">
              <input
                placeholder="Buscar acontecimiento"
                value={search}
                onChange={(e) => find(e.target.value)}
              />
              <select aria-label="Estado" value={filter} onChange={(e) => scope(e.target.value)}>
                <option>Todos</option>
                <option value="pending">Pendientes</option>
                <option value="published">Publicados</option>
                <option value="rejected">Retirados</option>
              </select>
            </div>
            <div className="caseList">
              {data.cases
                .filter(
                  (r) =>
                    (filter === 'Todos' || filter === r.status) &&
                    words(r.data.title).includes(words(search)),
                )
                .map((r) => (
                  <button
                    className={r.id === selection?.id ? 'chosen' : ''}
                    key={r.id}
                    onClick={() => {
                      select(structuredClone(r))
                      message('')
                      lookup('')
                    }}
                  >
                    <small>
                      {r.status === 'pending'
                        ? 'Pendiente'
                        : r.status === 'published'
                          ? 'Publicado'
                          : 'Retirado'}{' '}
                      · {r.data.origin} · {r.data.articles.length}{' '}
                      {r.data.articles.length === 1 ? 'nota' : 'notas'}
                    </small>
                    {r.data.title}
                  </button>
                ))}
            </div>
          </section>
          {selection && s ? (
            <form
              key={s.id}
              className="editor"
              onSubmit={(e) => {
                e.preventDefault()
                load({ ...selection, action: 'save' }).then(() => window.scrollTo(0, 0))
              }}
            >
              <div className="dashTitle">
                <h3>Editar acontecimiento</h3>
                <select
                  aria-label="Publicación"
                  value={selection.status}
                  onChange={(e) => select({ ...selection, status: e.target.value })}
                >
                  <option value="pending">Pendiente</option>
                  <option value="published">Publicado</option>
                  <option value="rejected">Retirado</option>
                </select>
              </div>
              {(
                [
                  ['title', 'Titular'],
                  ['short', 'Título breve'],
                  ['summary', 'Resumen'],
                  ['region', 'Región'],
                  ['category', 'Categoría'],
                  ['reason', 'Justificación de prioridad'],
                ] as const
              ).map(([k, l]) => (
                <label key={k}>
                  {l}
                  <textarea
                    required
                    rows={k === 'summary' || k === 'reason' ? 3 : 1}
                    value={s[k]}
                    onChange={(e) => select({ ...selection, data: { ...s, [k]: e.target.value } })}
                  />
                </label>
              ))}
              <label>
                Foto de contexto
                <select
                  value={s.image}
                  onChange={(e) => select({ ...selection, data: { ...s, image: e.target.value } })}
                >
                  {Object.entries(photos).map(([k, v]) => (
                    <option value={k} key={k}>
                      {v.credit}
                    </option>
                  ))}
                </select>
              </label>
              <div className="scores">
                {criteria.map((c, i) => (
                  <label key={c}>
                    {c}
                    <input
                      type="number"
                      min="0"
                      max="4"
                      required
                      value={s.scores[i]}
                      onChange={(e) =>
                        select({
                          ...selection,
                          data: {
                            ...s,
                            scores: s.scores.map((n, j) => (i === j ? Number(e.target.value) : n)),
                          },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
              <h3>Corregir agrupación</h3>
              <p>
                Marca las notas de este hecho y elige las que respaldan el resumen. Las fichas editadas
                quedan bajo control editorial.
              </p>
              <input
                value={note}
                placeholder="Buscar otras notas por medio o titular"
                onChange={(e) => lookup(e.target.value)}
              />
              <div className="articleList">
                {all
                  .filter(
                    (a) =>
                      s.articles.some((x) => x.ref === a.ref) ||
                      s.refs.includes(a.ref) ||
                      (note && words(a.title + a.source).includes(words(note))),
                  )
                  .map((a) => (
                    <div key={a.ref}>
                      <a href={a.link} target="_blank" rel="noreferrer">
                        {a.source} · {stamp(a.date)} ↗
                      </a>
                      <p>{a.title}</p>
                      <label>
                        <input
                          type="checkbox"
                          checked={s.refs.includes(a.ref)}
                          onChange={(e) =>
                            select({
                              ...selection,
                              data: {
                                ...s,
                                refs: e.target.checked
                                  ? [...s.refs, a.ref]
                                  : s.refs.filter((n) => n !== a.ref),
                                evidence: e.target.checked
                                  ? s.evidence
                                  : s.evidence.filter((n) => n !== a.ref),
                              },
                            })
                          }
                        />
                        Incluir
                      </label>
                      <label>
                        <input
                          type="checkbox"
                          checked={s.evidence.includes(a.ref)}
                          disabled={!s.refs.includes(a.ref)}
                          onChange={(e) =>
                            select({
                              ...selection,
                              data: {
                                ...s,
                                evidence: e.target.checked
                                  ? [...s.evidence, a.ref]
                                  : s.evidence.filter((n) => n !== a.ref),
                              },
                            })
                          }
                        />
                        Respalda el resumen
                      </label>
                    </div>
                  ))}
              </div>
              <button disabled={busy || !s.evidence.length} className="mainAction">
                Guardar cambios
              </button>
            </form>
          ) : (
            <p>Selecciona un acontecimiento para revisar su agrupación, fuentes y prioridad.</p>
          )}
        </div>
      )}
      {data && tab === 'Portada' && (
        <section>
          <h3>{live ? 'Edición de monitoreo' : 'Edición histórica'}</h3>
          <p>
            Fija hasta cinco noticias. El ranking completa los espacios sin asignar. Una lista vacía
            restablece el orden automático.
          </p>
          {pins.map((id, i) => (
            <div key={id} className="rating">
              <strong>
                {i + 1} · {published.find((r) => r.id === id)?.data.short || id}
              </strong>
              <div className="tools">
                <button disabled={!i} aria-label="Subir" onClick={() => move(i, -1)}>
                  <ArrowUp />
                </button>
                <button disabled={i === pins.length - 1} aria-label="Bajar" onClick={() => move(i, 1)}>
                  <ArrowDown />
                </button>
                <button aria-label="Desfijar" onClick={() => arrange(pins.filter((v) => v !== id))}>
                  <X />
                </button>
              </div>
            </div>
          ))}
          <div className="filter">
            <select
              aria-label="Fijar noticia"
              disabled={pins.length >= 5}
              value=""
              onChange={(e) => arrange([...pins, e.target.value])}
            >
              <option disabled value="">
                Añadir a portada
              </option>
              {options
                .filter((r) => !pins.includes(r.id))
                .map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.data.short}
                  </option>
                ))}
            </select>
            <button
              className="mainAction"
              disabled={busy}
              onClick={() => load({ action: 'pin', ids: pins })}
            >
              Guardar portada
            </button>
          </div>
        </section>
      )}
      {data && tab === 'Fuentes' && (
        <>
          <HealthPanel channels={data.channels} />
          <h3>Últimos 100 intentos</h3>
          {data.attempts.map((a, i) => (
            <div className="rating" key={i}>
              <a href={a.url} target="_blank" rel="noreferrer">
                {a.channel} · {a.method}
              </a>
              <small>
                {stamp(a.at)} · {a.code || 'Sin respuesta'} ·{' '}
                {a.error || a.total + ' obtenidas, ' + a.added + ' nuevas'}
              </small>
            </div>
          ))}
        </>
      )}
      {data && tab === 'Historial' && (
        <>
          <h3>Últimas modificaciones</h3>
          {data.audit.map((a, i) => (
            <div key={i} className="rating">
              <span>
                {a.entry} · {a.action}
              </span>
              <small>{stamp(a.at)}</small>
            </div>
          ))}
        </>
      )}
    </main>
  )
}
