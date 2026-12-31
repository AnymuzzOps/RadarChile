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
