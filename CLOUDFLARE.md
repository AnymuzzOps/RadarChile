# Puesta en servicio de RadarChile

El repositorio está preparado para un Worker con recursos estáticos y una base D1. No incluye claves ni identificadores reales. Las pruebas locales no crean recursos remotos. Las operaciones de esta guía requieren una cuenta con permisos de Workers y D1.

## 1. Verificar antes de publicar

Usar la versión de Wrangler del archivo de bloqueo. No introducir credenciales en Git. Revisar el acceso a los dominios configurados en `api/feeds.ts`, licencias, términos de archivo y presupuesto antes de poner en servicio cada canal.

```bash
npm ci
npm test
npm run build
npx wrangler d1 migrations apply radarchile --local
npx wrangler deploy --dry-run --outdir .local/worker
npx wrangler dev --local --port 8787 --test-scheduled
```

En otra terminal ejecutar las comprobaciones locales.

```bash
curl -fsS http://localhost:8787/api/edition
curl -fsS http://localhost:8787/api/health
curl -fsS 'http://localhost:8787/__scheduled?cron=*/2+*+*+*+*'
curl -fsS 'http://localhost:8787/__scheduled?cron=*/3+*+*+*+*'
curl -fsS 'http://localhost:8787/__scheduled?cron=17+*+*+*+*'
npm run test:browser -- http://localhost:8787
```

Para la administración local de Wrangler, definir ADMIN_TOKEN en un archivo privado `.dev.vars`. Usar claves independientes para pruebas y producción. Una respuesta satisfactoria del programador indica ejecución. Verificar por separado el resultado de cada descarga en /api/health. Un fallo documentado de acceso también es una ejecución válida del monitor.

## 2. Configurar recursos remotos

```bash
npx wrangler login
npx wrangler whoami
npx wrangler d1 create radarchile
```

Introducir el database_id devuelto en `wrangler.jsonc`, conservando el binding DB. Si ya existe una base adecuada, utilizar su identificador. Las migraciones numeradas son la autoridad del esquema. No usar solo schema.sql, que conserva la estructura inicial para las pruebas. La primera migración crea las observaciones y la segunda añade salud, incidencias, caché de permisos, agrupaciones, orden editorial y auditoría.

```bash
npx wrangler d1 migrations apply radarchile --remote
npx wrangler d1 migrations list radarchile --remote
npx wrangler deploy --dry-run --outdir .local/worker
```

En la primera puesta en servicio se recomienda cambiar AUTO_PUBLISH a "false" hasta validar calidad en la región y revisar casos fronterizos. El valor incluido "true" permite publicación provisional automática. Si la cuenta está en el plan gratuito no activar opciones pagadas. El siguiente bloque realiza una publicación real cuando se ejecuta en una cuenta autorizada.

```bash
npx wrangler deploy
npx wrangler secret put ADMIN_TOKEN
```

Introducir una clave aleatoria larga en el prompt y guardarla en un gestor seguro. Sin el secreto no se habilita el acceso a datos de administración. Restringir /admin y /api/admin con Cloudflare Access, limitar intentos de acceso y usar HTTPS en producción. El panel incluye un secreto compartido y auditoría por ficha, sin identidades individuales ni permisos por rol. No usar una variable con prefijo VITE para secretos.

## 3. Calendario y verificación

| UTC | Trabajo |
| --- | --- |
| */2 * * * * | Una fuente vencida por turno. Con diez fuentes disponibles y frecuencia de 30 minutos hay capacidad para recorridos completos y reintentos. |
| */3 * * * * | Procesa hasta 35 registros posteriores al cursor y persiste agrupaciones. |
| 17 * * * * | Genera propuestas de revisión de hasta 40 titulares de las últimas 48 horas en reviews. |

El tercer trabajo usa TF-IDF si falta el binding AI. La integración opcional usa el modelo indicado en worker.ts para seleccionar índices validados de titulares. Las propuestas se guardan en D1 y no sustituyen el algoritmo de publicación. No se habilitó Workers AI ni se probó su servicio remoto. Para controlar costos dejar el binding desactivado. El ranking automático principal funciona sin IA externa.

Tras dejar transcurrir un recorrido, revisar el panel y el estado de consultas. Comprobar desde producción que los dominios devuelvan sus formatos previstos y que los enlaces abran el medio correcto. Dar de baja temporalmente en la configuración un canal retirado o sin permiso. Verificar que 403 y 429 no deriven en recolección alternativa. Medir tiempos de CPU, memoria, latencia y operaciones en el panel de Cloudflare.

```bash
npx wrangler tail
npx wrangler d1 execute radarchile --remote --command "SELECT name, status, checked, success, next, failures, fetched, inserted FROM channels ORDER BY name"
npx wrangler d1 execute radarchile --remote --command "SELECT status, count(*) FROM cases GROUP BY status"
npx wrangler d1 execute radarchile --remote --command "SELECT count(*) FROM items WHERE id > coalesce((SELECT value FROM cursors WHERE key='last'),0)"
```

Hay 1.224 activaciones programadas por día. Un máximo teórico de 480 consultas normales de canales al día implica lecturas adicionales de robots.txt, intentos fallidos y rutas de respaldo. El máximo de 100 artículos procesados por descarga, la caché por canal y los lotes de escritura limitan costo y tamaño. El consumo real de CPU del XML y las consultas de estadísticas requieren medición con las fuentes accesibles. Si se supera el límite gratuito, disminuir primero tamaño y frecuencia, separar fuentes pesadas y medir la cola antes de valorar un cambio de plan.

## 4. Continuidad y recuperación

La base conserva todas las observaciones y revisiones. Sin gestión de capacidad el crecimiento acabará agotando el espacio de D1. Revisar alertas por cola creciente, canales sin éxito, lecturas facturables y tamaño semanal. La caché de edición se mantiene 45 segundos y la de salud 60 segundos. Los contadores históricos no se reinician al reiniciar el Worker.

Configurar exportaciones periódicas en infraestructura autorizada, con cifrado, rotación y validación de recuperación. El siguiente comando crea una copia manual. No se ha enviado ninguna copia a servicios externos.

```bash
mkdir -p .local/backups
npx wrangler d1 export radarchile --remote --output ".local/backups/radar-$(date -u +%Y%m%dT%H%M%SZ).sql"
```

Practicar primero una restauración en una base separada. Comparar totales y la revisión más reciente antes de cambiar el binding. Para incidentes recientes consultar [Time Travel de D1](https://developers.cloudflare.com/d1/reference/time-travel/) y sus límites de retención. Para cambios de esquema añadir migraciones compatibles hacia delante. Si falla una versión, restaurar el código anterior manteniendo el historial y revisar los cursores antes de reactivar las tareas. Para conservar años de datos presupuestar archivo externo o particionar antes del límite por base.
