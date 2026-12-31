# RadarChile v2 · Observatorio de cobertura mediática
Base de OpenCode integrada sin sustituir la edición histórica de GitHub Pages. React, Vite, Hono, Workers, D1. 44 fuentes configuradas (19 nacionales, 15 regionales, 10 oficiales); su disponibilidad actual debe comprobarse independientemente.

## Pruebas y compilación
Node 24. `npm ci`, `npm test`, `npx tsx scripts/smoke-v2.ts`, `npm run build`.
Para probar local: `npm run db:migrate`, `npm run dev`. La ingesta local `npm run ingest:local` accede únicamente a páginas permitidas por robots.txt; no cambia D1 remoto.

## Producción gratis (Cloudflare Worker)
Worker separado `radar-chile`, raíz de compilación `v2` en GitHub, rama main. La configuración une la nueva base **radarchile** con el Worker y no accede a otras bases.
Build: `npm ci && npm run build`.
Deploy: `npx wrangler d1 migrations apply radarchile --remote && npx wrangler deploy` (si el token de compilación dispone de los permisos D1 mínimos). Si el token no permite migrar, aplicar el SQL de `migrations/0001_init.sql` a la nueva D1 desde su consola y usar `npx wrangler deploy`. No copiar secretos al repositorio.
Verificar `/api/health`, `/api/overview`, `/api/sources`, `/ranking`, `/observatorio` y la primera ingesta. La migración inicial es idempotente.
Configurar ADMIN_TOKEN como secreto de Cloudflare para ingestión manual autorizada. `INGEST_ENABLED=false` evita iniciar los ciclos hasta comprobar CPU y cuotas reales. El cron preparado es cada 5 minutos, cuatro fuentes por lote; una ronda nominal de 55 minutos (11 lotes). Tras medir una ingesta pequeña, habilitar INGEST_ENABLED=true. No aumentar el plan automáticamente. Si el CPU de Workers Free impide agrupar noticias, usar el procesamiento Node en GitHub Actions y un flujo de publicación separado.

## Interpretación
Con cobertura = nota detectada y enlazada. Sin detección = consulta reciente sin coincidencia. Pendiente, inaccesible o vencida = desconocido. Se excluyen estos estados del denominador de cobertura evaluada; solo se marca subcobertura si al menos el 60% del universo previsto está evaluado. No implica ausencia absoluta ni intención editorial. Las cifras históricas de cobertura configurada son distintos de la tasa evaluada en cada ficha.
Se respetan robots.txt, respuestas de bloqueo, límites de descarga y pausas; sin recursos gráficos de terceros redistribuidos.

## Actualización automática sin ampliar el plan de Cloudflare

El flujo `radar-edition.yml` consulta las fuentes cada hora (o manualmente desde Actions), procesa con SQLite en Node y escribe exclusivamente una edición JSON pública en la rama `radar-data`. No utiliza secretos de Cloudflare ni modifica D1; los detalles avanzados de D1 conservan sus propios datos. El Worker usa la edición programada más reciente cuando está disponible, y conserva la edición local o el archivo si falla. La agenda de GitHub Actions puede retrasarse; la portada muestra la hora de corte y el estado de las consultas. El cron del Worker permanece desactivado para evitar superar el presupuesto de CPU gratuito. La muestra inicial verificada del 31/12/2026 incluye fuentes enlazadas y fechas de publicación con precisión de día; no se cuenta como auditoría automática.

El gráfico de cada noticia agrupa publicaciones únicas por medio y día de Santiago; las fuentes oficiales se muestran aparte. El pico indica el día con más notas detectadas, no la posición en portada ni la audiencia.

### Comentario RadarChile y fecha del acontecimiento

La fecha de inicio se muestra solo cuando una fuente enlazada la confirma; no se confunde con el primer registro periodístico. El comentario de cobertura se calcula con las publicaciones fechadas de la muestra, las primeras fechas por medio y el máximo diario detectado. Los comunicados oficiales no cuentan como publicaciones de prensa. Si una fecha no está confirmada se indica explícitamente.

La redacción asistida por Workers AI selecciona la formulación más clara entre dos versiones factuales mediante una única inferencia acotada por hora, con el modelo incluido en Workers Free y sin ninguna llamada de IA por visita. Si la IA no está disponible, se supera una cuota o la edición cambia, se conserva la narración automática y la etiqueta se ajusta de forma honesta. No se amplía el plan de Cloudflare.
