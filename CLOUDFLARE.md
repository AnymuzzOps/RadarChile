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

## 2. Preparar GitHub Actions

La publicación queda deshabilitada si falta la variable de repositorio `DEPLOY_ENABLED` o su valor es distinto de `true`. Mantenerla ausente hasta la autorización del primer despliegue. Tanto el evento push como la ejecución manual comprueban esta condición. El PR solo ejecuta validaciones.

1. En Cloudflare, elegir la cuenta del plan Workers Free, copiar su **Account ID** y comprobar que hay un subdominio workers.dev disponible. En **Storage & databases → D1 SQL** buscar la base `radarchile`. Si existe, copiar su UUID. Solo si no existe, crearla una vez con **Create database** y el nombre exacto `radarchile`. Reservar el nombre del Worker del mismo modo. Si ya existe, confirmar que pertenece a esta aplicación antes de habilitar la publicación. Desactivar compilaciones automáticas paralelas en Cloudflare.
2. En **My Profile → API Tokens → Create Token → Custom token**, limitar **Account Resources** a esa cuenta. Conceder **Account → Workers Scripts → Edit** para publicar y consultar horarios, **Account → D1 → Edit** para verificar la base y migrar y **Account → Account Settings → Read** para la información de cuenta. Usar workers.dev sin rutas de zona. No conceder permisos de DNS ni usar la clave global.
3. En GitHub, **Settings → Actions → General**, permitir Actions y las acciones oficiales de GitHub. Mantener permisos de lectura de contenido. En **Settings → Environments** crear `production`, limitar los despliegues a la rama `main` y, si el plan lo permite, añadir revisores requeridos. En **Environment secrets** añadir `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID`. En **Environment variables** añadir `D1_DATABASE_ID` con el UUID. Si el plan no admite entornos en un repositorio privado, comprobar disponibilidad antes de habilitar CD. No contratar mejoras automáticamente.
4. En **Settings → Secrets and variables → Actions → Variables** mantener `DEPLOY_ENABLED` en `false` durante las pruebas. Configurar la regla de protección de main para exigir el trabajo `checks`. Para evitar cargos de GitHub Actions, revisar minutos incluidos y fijar presupuesto cero con bloqueo de gastos en repositorios privados.
5. Una vez autorizado el primer despliegue, cambiar la variable de repositorio `DEPLOY_ENABLED` a `true`. En **Actions → RadarChile CI y despliegue → Run workflow** seleccionar `main`. A partir de entonces cada push a main ejecuta el proceso. Volver a false para impedir nuevas publicaciones. No cancela una ejecución en curso.
6. Después de la primera publicación, en Cloudflare **Workers & Pages → radarchile → Settings → Variables and Secrets** añadir `ADMIN_TOKEN` de tipo Secret, aleatorio y de al menos 24 caracteres. Guardarlo en un gestor de secretos. La API administrativa queda cerrada si falta. Restringir el panel con Access si está disponible. Este secreto es del Worker y no se entrega al frontend.

### Seguridad de la publicación

El flujo usa Node 24 y Wrangler del lockfile. El grupo de concurrencia por referencia serializa main sin cancelar migraciones en curso. GitHub puede sustituir ejecuciones pendientes. Una comprobación de SHA rechaza la repetición de commits anteriores. El trabajo de publicación recompila el mismo commit tras las pruebas y usa credenciales solo en el paso remoto.

Mantener `wrangler.jsonc` en formato JSON estricto y conservar el marcador local. El script valida por API que nombre e ID coincidan y genera `wrangler.ci.json` temporal. El flujo nunca crea bases. Aplica solo migraciones pendientes de migrations/ y después publica una sola vez el Worker con dist/ y sus cron. El primer despliegue crea el Worker si no existe. La comprobación posterior consulta los horarios registrados por Cloudflare. Una discrepancia marca el trabajo como fallido aunque la versión ya esté publicada. La propagación puede tardar unos minutos.

Usar migraciones aditivas, numeradas e inmutables, compatibles con la versión anterior. Probar restauración y exportar antes de cambios de riesgo. Si la publicación falla después de migrar, el esquema permanece aplicado. Corregir hacia delante y reejecutar main. Para las operaciones manuales de diagnóstico y respaldo de las secciones siguientes, usar Wrangler con una sesión autorizada y el UUID real en una copia local de la configuración, pasando `--config wrangler.ci.json` a los comandos remotos. Nunca subir esa copia.

Seleccionar Workers Free y D1 Free, mantener Workers AI desactivado y reservar los tres cron de la cuenta para esta instalación. El flujo no modifica planes ni aprovisiona servicios de pago. El consumo depende de las visitas, las fuentes y el espacio acumulado. Al superar cuotas gratuitas puede interrumpirse el servicio.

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
