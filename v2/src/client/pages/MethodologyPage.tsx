import { Link } from 'react-router-dom';
import { ShieldCheck, TriangleAlert } from 'lucide-react';
import { ANALYSIS_WINDOW_DAYS, CLUSTER_WINDOW_DAYS, HISTORY_DAYS, SOURCES } from '../../shared/sources';
import { useDocumentTitle } from '../api';

const TOC = [
  { id: 'que-es', label: 'Qué es Radar Chile' },
  { id: 'relevancia', label: 'Ranking de relevancia' },
  { id: 'agrupacion', label: 'Agrupación de noticias' },
  { id: 'cobertura', label: 'Cobertura y subcobertura' },
  { id: 'captura', label: 'Captura y fuentes' },
  { id: 'resumenes', label: 'Resúmenes con respaldo' },
  { id: 'historial', label: 'Historial y persistencia' },
  { id: 'limitaciones', label: 'Limitaciones y ética' },
  { id: 'datos', label: 'Datos abiertos y API' },
];

export default function MethodologyPage() {
  useDocumentTitle('Metodología');
  const national = SOURCES.filter((s) => s.type === 'nacional').length;
  const regional = SOURCES.filter((s) => s.type === 'regional').length;
  const official = SOURCES.filter((s) => s.type === 'oficial').length;

  return (
    <main className="container container--wide page">
      <div className="page-head">
        <div>
          <span className="eyebrow">Transparencia</span>
          <h1>Cómo medimos la cobertura mediática</h1>
          <p className="lede">
            Radar Chile es un observatorio independiente que cruza lo que publican medios nacionales, regionales y
            organismos oficiales de Chile. Esta página explica cada regla del sistema para que cualquier persona pueda
            auditar los resultados.
          </p>
        </div>
      </div>

      <div className="meth-layout">
        <nav className="meth-toc" aria-label="Contenido de la metodología">
          {TOC.map((item) => (
            <a key={item.id} href={`#${item.id}`}>
              {item.label}
            </a>
          ))}
        </nav>

        <div className="meth-body">
          <section className="meth-section" id="que-es">
            <h2>Qué es Radar Chile</h2>
            <p>
              Radar Chile responde tres preguntas con datos verificables: <strong>qué acontecimientos importan</strong> en
              Chile, <strong>qué medios los cubren</strong> y <strong>cuáles no</strong>. Para eso captura
              automáticamente notas de medios chilenos, agrupa las que describen el mismo hecho y mide la cobertura de
              cada acontecimiento contra un universo esperado de medios.
            </p>
            <p>
              No publicamos opinión propia, no rankeamos por audiencia ni atribuimos intenciones a los medios. Cuando
              decimos que un medio no tiene cobertura detectada, describimos únicamente lo que encontramos en las fuentes
              que monitoreamos.
            </p>
            <div className="callout">
              <ShieldCheck size={18} />
              <span>
                Cada acontecimiento enlaza a las notas originales que lo respaldan, con su fuente, titular, fecha y URL.
                El resumen es un extracto verificable o una síntesis con IA limitada a las notas citadas.
              </span>
            </div>
            <div className="steps-grid">
              <div className="step-card">
                <div className="step-card__num">01 · CAPTURA</div>
                <h3>Recolección automática</h3>
                <p>RSS/Atom, sitemaps de noticias y descubrimiento en portadas con hidratación de metadatos.</p>
              </div>
              <div className="step-card">
                <div className="step-card__num">02 · AGRUPACIÓN</div>
                <h3>Un hecho, varias notas</h3>
                <p>Similitud de texto y entidades para unir coberturas del mismo acontecimiento dentro de una ventana.</p>
              </div>
              <div className="step-card">
                <div className="step-card__num">03 · MEDICIÓN</div>
                <h3>Cobertura y demora</h3>
                <p>Qué medios esperados publicaron, cuándo lo hicieron y cuáles no tienen cobertura detectada.</p>
              </div>
            </div>
          </section>

          <section className="meth-section" id="relevancia">
            <h2>Ranking de relevancia</h2>
            <p>
              Cada acontecimiento recibe un puntaje de 0 a 100 calculado con una rúbrica fija de cinco dimensiones. El
              puntaje no usa clics, visitas, audiencia, tamaño del medio ni cantidad de notas como señal de importancia:
              la popularidad queda fuera de la fórmula.
            </p>
            <div className="formula-box">
              <b>score</b> = 0.30·gravedad + 0.20·urgencia + 0.20·impacto social + 0.15·impacto ambiental + 0.15·impacto
              económico
            </div>
            <table className="weight-table">
              <thead>
                <tr>
                  <th>Dimensión</th>
                  <th>Peso</th>
                  <th>Qué mide</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Gravedad</td>
                  <td>30%</td>
                  <td>Magnitud del daño o riesgo: víctimas, evacuados, alertas vigentes, afectación de servicios básicos.</td>
                </tr>
                <tr>
                  <td>Urgencia</td>
                  <td>20%</td>
                  <td>Ventana temporal del hecho. Combina una base por tipo de evento con la recencia de la última nota.</td>
                </tr>
                <tr>
                  <td>Impacto social</td>
                  <td>20%</td>
                  <td>Personas y comunidades afectadas, derechos comprometidos, alcance territorial del hecho.</td>
                </tr>
                <tr>
                  <td>Impacto ambiental</td>
                  <td>15%</td>
                  <td>Afectación de ecosistemas, agua, aire, biodiversidad o áreas protegidas.</td>
                </tr>
                <tr>
                  <td>Impacto económico</td>
                  <td>15%</td>
                  <td>Actividad productiva, empleo, infraestructura, precios y cuentas públicas.</td>
                </tr>
              </tbody>
            </table>
            <p>
              La urgencia se recalcula al momento de cada consulta: parte de una base asociada al tipo de hecho y suma
              puntos de recencia según cuánto tiempo pasó desde la última nota. Por eso el ranking cambia lentamente con
              el tiempo aunque no se publiquen notas nuevas.
            </p>
            <p>
              Quedan fuera del ranking los contenidos que no son acontecimientos públicos: deportes, espectáculos,
              opinión y columnas, guías de servicio, recetas, autos, viajes, tecnología de consumo, agenda cultural,
              pronósticos del tiempo, trámites y notas internacionales sin señal de relevancia para Chile.
            </p>
          </section>

          <section className="meth-section" id="agrupacion">
            <h2>Cómo agrupamos las noticias</h2>
            <p>
              Un mismo hecho suele generar decenas de notas con titulares distintos. Para no confundir volumen con
              importancia, cada nota se asigna a un único acontecimiento mediante un agrupamiento incremental y
              determinista:
            </p>
            <ul>
              <li>
                <strong>Representación TF-IDF:</strong> cada nota se convierte en un vector de términos ponderados. Se
                construyen dos vistas normalizadas por separado: titular (62% de la similitud) y resumen truncado (38%).
              </li>
              <li>
                <strong>Entidades y cifras:</strong> se extraen personas, organizaciones, lugares, montos y cifras
                relevantes. Los años y números redondos no cuentan como entidades.
              </li>
              <li>
                <strong>Perfil del acontecimiento:</strong> el evento mantiene un perfil acumulado con su vocabulario,
                entidades y hasta 16 subperfiles temáticos por ángulo (por ejemplo, una arista judicial y otra
                económica del mismo caso).
              </li>
              <li>
                <strong>Reglas de coincidencia:</strong> se exige similitud suficiente y, cuando no hay entidades
                compartidas, se rechaza la unión si existen entidades fuertes en conflicto. Cada nota se compara contra
                el perfil global y contra cada subperfil.
              </li>
              <li>
                <strong>Ventana de {CLUSTER_WINDOW_DAYS} días:</strong> una nota solo puede sumarse a acontecimientos con
                actividad reciente. Cada ingesta consolida eventos compatibles dentro de la ventana para corregir
                fragmentaciones.
              </li>
              <li>
                <strong>Identificadores estables:</strong> los eventos y artículos usan identificadores derivados de
                hash, de modo que una reingesta no duplica registros ni rompe enlaces.
              </li>
            </ul>
            <p>
              La agrupación es automática y puede equivocarse: un hecho con cobertura escasa puede quedar como evento de
              una sola nota, y dos hechos distintos con vocabulario muy similar podrían unirse. Por eso cada ficha
              muestra todas las notas que componen el acontecimiento para que el agrupamiento sea auditable.
            </p>
          </section>

          <section className="meth-section" id="cobertura">
            <h2>Cobertura esperada y subcobertura</h2>
            <p>
              La cobertura de un acontecimiento se mide contra un universo esperado de medios: todos los medios
              nacionales monitoreados ({national}) más los medios regionales de la región del hecho. Los organismos
              oficiales ({official}) no se mezclan en el cálculo: se reportan aparte como cobertura oficial.
            </p>
            <div className="formula-box">
              <b>cobertura</b> = medios esperados con al menos una nota / medios esperados
            </div>
            <p>
              Para cada medio se registran la cantidad de notas publicadas, la hora de su primera nota, la demora
              respecto de la primera publicación detectada en todo el monitoreo y el enlace a la nota. La demora mediana
              del acontecimiento resume cuánto tardó el ecosistema en instalarlo.
            </p>
            <p>Un acontecimiento se marca como subcobertura cuando cumple una de estas dos condiciones:</p>
            <div className="formula-box">
              (score ≥ 55 y cobertura ≤ 25%) <b>o</b> (score ≥ 65 y cobertura ≤ 34%)
            </div>
            <p>
              El universo de medios es acotado: incluye solo las {SOURCES.length} fuentes del catálogo (actualmente{' '}
              {national} nacionales, {regional} regionales y {official} oficiales). Si un medio no está monitoreado, o
              si publicó el hecho por un canal que no capturamos, una consulta reciente podría mostrar «sin detección» aunque haya
              informado. Los medios regionales solo se consideran esperados en su propia región; si cubren hechos de
              otras regiones se muestran como cobertura adicional.
            </p>
          </section>

          <section className="meth-section" id="captura">
            <h2>Captura automática y fuentes</h2>
            <p>
              El catálogo actual tiene {SOURCES.length} fuentes: {national} medios nacionales, {regional} regionales y{' '}
              {official} organismos oficiales. Se eligieron fuentes con acceso público y gratuito, priorizando RSS,
              sitemaps de noticias y portadas HTML antes que APIs comerciales.
            </p>
            <ul>
              <li>
                <strong>RSS y Atom:</strong> lectura directa de los feeds públicos de cada medio.
              </li>
              <li>
                <strong>Sitemaps de noticias:</strong> descubrimiento de URLs recientes en medios cuyo feed no está
                disponible, con hidratación de metadatos.
              </li>
              <li>
                <strong>Portadas HTML:</strong> para medios sin feed utilizable (por ejemplo, Emol y T13) se descubren
                enlaces desde la portada y se hidratan título, resumen, fecha e imagen con Open Graph y JSON-LD.
              </li>
              <li>
                <strong>Límite de presupuesto:</strong> cada invocación del Worker tiene un máximo de peticiones de
                hidratación. En producción, un cron cada 2 minutos procesa 4 fuentes por turno en rotación, de modo que
                todas se revisan varias veces por hora sin agotar el límite de subrequests de Cloudflare.
              </li>
              <li>
                <strong>Sin APIs comerciales:</strong> no hay dependencia de servicios pagos de noticias. Todo el
                monitoreo se apoya en fuentes públicas y en la capa gratuita de Cloudflare.
              </li>
            </ul>
            <p>
              Cada fuente tiene un estado visible en la página de <Link to="/fuentes">Fuentes</Link>: operativa,
              degradada, inactiva o sin datos, junto con su última lectura, latencia e ítems almacenados.
            </p>
          </section>

          <section className="meth-section" id="resumenes">
            <h2>Resúmenes con respaldo</h2>
            <p>
              El resumen de cada acontecimiento se construye por defecto de forma extractiva a partir de las notas más
              representativas del grupo, priorizando el texto más informativo y limpio. Cada resumen indica de cuántas
              notas proviene y enlaza a las fuentes utilizadas.
            </p>
            <p>
              Opcionalmente puede activarse un resumen con IA (<code>AI_SUMMARY=true</code>) usando Workers AI de
              Cloudflare. La IA recibe únicamente los titulares y resúmenes de las notas agrupadas y debe ceñirse a ellos:
              no busca información externa ni agrega opiniones. Por defecto está desactivada para no añadir costo ni
              riesgo de error, y cada ficha indica si el resumen es extractivo o generado con IA.
            </p>
          </section>

          <section className="meth-section" id="historial">
            <h2>Historial y persistencia</h2>
            <p>
              Todos los datos viven en Cloudflare D1 (SQLite). El sistema guarda las fuentes, los artículos, los
              acontecimientos, la relación entre ambos, los perfiles de agrupamiento, el historial diario y el registro
              de cada corrida de ingesta.
            </p>
            <ul>
              <li>
                <strong>Ventana de análisis:</strong> los rankings y la matriz usan los últimos {ANALYSIS_WINDOW_DAYS}{' '}
                días.
              </li>
              <li>
                <strong>Historial diario:</strong> se mantienen {HISTORY_DAYS} días de series agregadas (eventos, notas,
                cobertura media y medios activos) para comparar la evolución de la agenda.
              </li>
              <li>
                <strong>Corridas de ingesta:</strong> cada ejecución registra fuentes OK o fallidas, ítems recibidos,
                incluidos, excluidos, nuevos, duplicados, eventos creados o actualizados, resúmenes IA y duración.
              </li>
              <li>
                <strong>Snapshots:</strong> las métricas diarias se recalculan en cada ingesta, de modo que el historial
                refleja también la consolidación posterior de eventos.
              </li>
            </ul>
          </section>

          <section className="meth-section" id="limitaciones">
            <h2>Limitaciones y ética</h2>
            <div className="callout">
              <TriangleAlert size={18} />
              <span>
                Radar Chile es una herramienta de transparencia, no un veredicto. Sus datos deben leerse como indicios
                acotados a las fuentes monitoreadas y a las reglas descritas.
              </span>
            </div>
            <ul>
              <li>
                <strong>Monitoreo parcial:</strong> trabajamos con {SOURCES.length} fuentes. Radio, televisión, prensa
                impresa y medios no monitoreados pueden tener coberturas distintas a las observadas.
              </li>
              <li>
                <strong>«Sin cobertura detectada» no es «no informó»:</strong> indica ausencia de notas capturadas en las
                fuentes revisadas durante la ventana de análisis.
              </li>
              <li>
                <strong>La cobertura no mide calidad ni intención:</strong> no evaluamos sesgo editorial, tono,
                profundidad ni razones de una decisión periodística.
              </li>
              <li>
                <strong>Errores de automatización:</strong> la clasificación temática, la detección de región, el filtro
                de contenidos y el agrupamiento son heurísticas. Pueden existir falsos positivos y negativos.
              </li>
              <li>
                <strong>Dependencia de terceros:</strong> si un medio cambia su feed, bloquea solicitudes o elimina una
                nota, la cobertura puede variar entre ciclos.
              </li>
              <li>
                <strong>Resúmenes:</strong> el resumen extractivo no reemplaza la lectura de las notas; el resumen con IA
                puede contener imprecisiones y siempre debe contrastarse con las fuentes enlazadas.
              </li>
            </ul>
          </section>

          <section className="meth-section" id="datos">
            <h2>Datos abiertos y API</h2>
            <p>
              Toda la información que ves en el sitio se expone mediante una API JSON pública de solo lectura. No hay
              cookies, cuentas ni rastreo publicitario.
            </p>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ruta</th>
                  <th>Contenido</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>
                    <code>GET /api/overview</code>
                  </td>
                  <td>Portada: hero, ranking, subcobertura, estadísticas, series diarias y últimas notas.</td>
                </tr>
                <tr>
                  <td>
                    <code>GET /api/events</code>
                  </td>
                  <td>
                    Listado filtrable de acontecimientos (<code>category</code>, <code>region</code>, <code>q</code>,{' '}
                    <code>sort</code>, <code>window</code>, <code>undercovered</code>, <code>limit</code>,{' '}
                    <code>offset</code>).
                  </td>
                </tr>
                <tr>
                  <td>
                    <code>GET /api/events/:id</code>
                  </td>
                  <td>Ficha completa: notas, cobertura por medio, resumen de cobertura y series.</td>
                </tr>
                <tr>
                  <td>
                    <code>GET /api/timeline?event=…</code>
                  </td>
                  <td>Cronología: primera publicación, incorporación de cada medio y notas ordenadas.</td>
                </tr>
                <tr>
                  <td>
                    <code>GET /api/observatory</code>
                  </td>
                  <td>Matriz de eventos por medios nacionales y resumen de cobertura.</td>
                </tr>
                <tr>
                  <td>
                    <code>GET /api/sources</code>
                  </td>
                  <td>Catálogo de fuentes con estado, latencia y métricas de captura.</td>
                </tr>
                <tr>
                  <td>
                    <code>GET /api/stats</code>
                  </td>
                  <td>Historial diario, distribución de cobertura, fuentes con más notas y corridas de ingesta.</td>
                </tr>
                <tr>
                  <td>
                    <code>GET /api/health</code>
                  </td>
                  <td>Estado del servicio y de la base de datos.</td>
                </tr>
              </tbody>
            </table>
            <p>
              Puedes ver ejemplos y descargar los datos desde la sección <Link to="/datos">Datos y API</Link>.
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
