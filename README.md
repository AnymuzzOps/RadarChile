# RadarChile

Plataforma de monitoreo de medios en Chile con React, TypeScript, Workers y D1. Funciona también como proceso Node con SQLite. El navegador recibe información publicada y nunca necesita las credenciales de recolección o de administración.

## Estado de la entrega

- El monitor principal está configurado con seis medios y cuatro organismos. En este entorno de desarrollo las diez conexiones directas fueron bloqueadas. El estado «Inaccesible» describe el resultado desde este equipo. No indica que los sitios estén caídos. Faltan la validación desde la red de producción y la revisión de permisos por dominio.
- Mientras no existan fichas del monitor publicadas, la portada muestra el archivo del 19 al 21 de diciembre de 2026. Kimün no participa en los trabajos periódicos. El archivo tiene 7 sucesos seleccionados, 25 notas únicas y una muestra de 20 medios. Su alcance es histórico. Los enlaces individuales no se pudieron comprobar en vivo.
- El plan de costos y las limitaciones se detallan en [VIABILIDAD.md](VIABILIDAD.md). El despliegue de prueba se hizo con D1 y Workers locales. Hay una vista histórica pública en GitHub Pages; el servicio automático remoto no está configurado ni activado. No se usan servicios pagados.
- Las imágenes son fotografías de contexto con licencia documentada. La portada de Los Bronces usa una fotografía de Torres del Paine rotulada como referencial. No es una foto de la mina. Ver [créditos](FOTOGRAFIAS.md).

## Vista pública (GitHub Pages)

Abre [RadarChile](https://anymuzzops.github.io/RadarChile/) para explorar la edición histórica del 19 al 21 de diciembre de 2026. El flujo `Vista RadarChile en GitHub Pages` usa la compilación autocontenida de `offline.ts`, no requiere tokens ni base de datos y comprueba la navegación en la subruta `/RadarChile/` antes de desplegar. En Settings → Pages, selecciona GitHub Actions como origen.

Esta vista es de archivo: permite navegar, comparar cobertura, buscar, guardar y consultar fuentes y metodología. No incluye monitor en tiempo real, panel administrativo ni actualizaciones desde Cloudflare. El backend completo mantiene su flujo separado y su condición `DEPLOY_ENABLED`.

## Integración y despliegue continuo

[GitHub Actions](.github/workflows/deploy.yml) valida PR hacia main, pushes a main y ejecuciones manuales. Ejecuta npm ci, typecheck, pruebas, compilación, Chromium, migraciones locales y empaquetado sin publicar. Solo main puede desplegar tras superar todas las comprobaciones.

1. Preparar una única base D1 llamada `radarchile` y una cuenta Workers Free con tres horarios disponibles.
2. Crear el entorno GitHub `production` restringido a main. Registrar los secretos `CLOUDFLARE_API_TOKEN` y `CLOUDFLARE_ACCOUNT_ID` y la variable `D1_DATABASE_ID`. El token requiere edición de Workers Scripts y D1 y lectura de Account Settings, solo en esa cuenta.
3. Mantener la variable de repositorio `DEPLOY_ENABLED` ausente o en `false` hasta recibir autorización. Después, habilitarla con `true` y ejecutar el workflow desde main. Configurar `ADMIN_TOKEN` en el Worker.

Seguir la [guía de permisos, activación y recuperación](CLOUDFLARE.md). Frontend, API y tareas se publican juntos en un único Worker.

## Ejecución local

Se recomienda Node 24.22 o posterior y npm 11. En la raíz del proyecto, con una terminal Bash, ejecutar lo siguiente.

```bash
npm ci
npm run build
export ADMIN_TOKEN="$(node -p 'crypto.randomUUID()')"
npm start
```

Abrir http://localhost:3000 y http://localhost:3000/admin desde la máquina que ejecuta Node. El proceso lee ADMIN_TOKEN al arrancar. Para consultar la clave recién generada en la misma terminal privada, usar `printf '%s\\n' "$ADMIN_TOKEN"` antes de iniciar el servidor. No compartirla. Sin una clave de al menos 24 caracteres la API administrativa deniega el acceso. Para una clave preexistente utilizar el gestor de secretos del sistema. El servidor de este espacio usa la clave local de `.local/admin.key`, fuera del ZIP y del control de versiones.

El puerto se cambia con PORT. Para desarrollo, `npm run dev` inicia Vite junto con la misma API. Ambos modos crean tablas automáticamente, inician el monitor al arrancar y luego intentan una fuente vencida cada minuto. El proceso debe permanecer activo. MONITOR=off desactiva las tareas de Node. AUTO_PUBLISH=false pone todos los grupos nuevos en revisión. RADAR_DB permite elegir un archivo alternativo a `.local/direct.sqlite`.

| Comando | Resultado |
| --- | --- |
| `npm run sync` | Consulta los canales cuyo plazo ha vencido y procesa las novedades, sin ignorar los intervalos. |
| `npm run review` | Exporta propuestas TF-IDF de las últimas 3.500 notas a `.local/propuestas.json`. |
| `npm run backup` | Copia SQLite en línea a `.local/backups` y verifica la integridad. |
| `npm run sync -- --archivo` | Lee una copia de Kimün en una base histórica independiente. No publica ni actualiza el monitor. |
| `node --use-env-proxy data/import.mjs` | Reconstruye únicamente la muestra inicial desde su commit fijo. |
| `npm run offline` | Empaqueta la selección histórica con fuentes e imágenes locales en `.local/RadarChile.html`. Sincronización y administración requieren el servidor. |

## Operación editorial

La pestaña **Revisión** permite cambiar texto, región, prioridad, imagen y estado. Marcar o desmarcar artículos corrige la agrupación. El buscador permite incorporar otras notas de la misma colección. Para trasladar una nota revisar ambos grupos y conservar al menos una referencia de respaldo por ficha. Retirar un grupo vacío. Verificar que cada afirmación esté en las referencias y que el hecho corresponda a Chile. Guardar una ficha la protege de futuras reescrituras automáticas. La versión evita sobrescribir cambios de otra sesión. El panel carga hasta 400 fichas recientes y 300 notas directas para búsquedas. Una nota puede ser relevante para varios acontecimientos, por lo que las sumas por grupo no equivalen necesariamente a enlaces únicos del día.

En **Portada** se fijan hasta cinco noticias publicadas y su orden. Los espacios libres se llenan por prioridad entre fichas con cortes en las 72 horas anteriores al más reciente. Si hay menos de cinco fichas actuales, se muestran las disponibles. El archivo permanece accesible mediante Historial. La caché pública puede demorar 45 segundos en reflejar cambios. El cliente consulta la edición cada tres minutos cuando está visible.

**Fuentes** muestra última consulta, último éxito, última alta, intervalo previsto, siguiente intento, notas del día móvil, intervalo medio entre sus fechas de publicación, fallos y hasta 100 intentos recientes. El informe de una lectura 304 indica que el origen no cambió. La frecuencia observada describe los registros válidos disponibles, sin inferir la frecuencia de todos los contenidos del medio. **Historial** registra cambios de ficha y orden.

## Procedencia, cobertura y límites

1. `api/feeds.ts` define destinos fijos. El motor en `api/monitor.ts` comprueba robots.txt, admite canales RSS/Atom, WordPress JSON, sitemaps de noticias y listados HTML autorizados. Usa HTTPS, un agente identificable, consultas condicionales con ETag y Last-Modified, plazos máximos y respuestas limitadas a 1,5 MB. No sigue redirecciones. Revisa cambios permanentes de URL en la configuración. No extrae artículos completos.
2. Se intenta una alternativa preconfigurada del mismo origen ante una ruta ausente o un formato no utilizable. Ante exclusión, autenticación, bloqueo, límite HTTP 429 o redirección, se interrumpe el intento. Se respeta Retry-After y se conserva robots.txt hasta seis horas. Los fallos se reintentan con espera creciente desde 5 minutos hasta 6 horas. Las denegaciones y restricciones de robots esperan al menos 6 horas. Las consultas normales se espacian 30 minutos por canal. Con alta actividad pueden perderse publicaciones entre consultas.
3. Hay alternativas configuradas para El Mostrador, Diario Concepción y ChileCompra. Los índices HTML se mantienen desactivados hasta confirmar condiciones de uso y selector específico. Para un índice permitido añadir a alternatives un objeto con method igual a html, url HTTPS del mismo origen y selector CSS de la unidad de noticia. Se exige enlace de encabezado o de tipo bookmark y time con datetime y zona. Los sitemaps requieren la extensión de noticias con fecha de publicación. Nunca se reemplaza por lastmod.
4. Se persisten medio, título, URL normalizada, fecha publicada y primera detección UTC. La zona de presentación es America/Santiago. Se deduplica por medio y URL y, adicionalmente, por medio, titular normalizado y día UTC. Una URL reutilizada puede ocultar una actualización. En el archivo Kimün se conserva su marca temporal, que puede representar una lectura del agregador. No se inventan detecciones ni consultas anteriores.
5. La agrupación principal combina conceptos y sinónimos, términos, distancia temporal, comunas y regiones de @clregions/data. Horizonte de 48 horas, máximo 60 notas por ficha, comparación con 250 grupos no editados recientes. Se limita el procesamiento a 35 entradas por turno de Worker. Los criterios descartan conflictos geográficos conocidos. Hay homónimos y eventos cercanos que requieren revisión. El sistema de reglas no reemplaza una verificación de hechos.
6. La publicación provisional automática requiere una alerta temática localizada de organismo oficial o coincidencia de dos medios con categoría y región compatibles. Aplica filtros territoriales, comerciales y de lenguaje, y exige frescura. El titular y el extracto se atribuyen a las fuentes. No se redactan hechos libres con un modelo. La puntuación provisional depende de la categoría, con pesos de 30, 25, 20, 15 y 10 por ciento para gravedad, urgencia, impacto social, ambiental y económico. La prioridad puede corregirse en el panel. Los grupos de un solo medio se conservan para revisión. El número de artículos no interviene en el puntaje.
7. Los registros existentes siguen siendo evidencia aunque el canal falle. Sin registros, un canal directo con error, vencido o sin consulta posterior al inicio no se cuenta como «Sin detección». En el archivo solo se compara la selección conservada. La ausencia de coincidencias no prueba silencio, censura ni intención. Los intervalos son diferencias de fechas entre notas del grupo, nunca tiempo de reacción desde el acontecimiento.
8. La trazabilidad se conserva en items, attempts, channels, cases y audit. No hay eliminación automática. La edición pública limita la carga a 150 fichas directas recientes más el archivo. Historial permite paginar versiones publicadas anteriores. Se excluyen fichas retiradas de la consulta pública. Mantener el registro a largo plazo requiere copias externas y supervisar la capacidad disponible.

## API

| Método y ruta | Uso |
| --- | --- |
| GET /api/edition | Edición, enlaces, respaldo, prioridad y disponibilidad |
| GET /api/health | Estado y actividad de cada canal |
| GET /api/history?before=123 | Hasta 30 versiones públicas anteriores al identificador indicado. Omitir before para comenzar. |
| GET /api/admin | Fichas, fuentes, intentos y acciones recientes con autorización Bearer |
| POST /api/admin | Actualiza una ficha versionada o la selección de portada con el mismo control de acceso |

## Pruebas

```bash
npm test
npm run build
npm run test:admin
npm run test:wordpress
npm run test:browser
```

Las pruebas de navegador requieren Chromium. Definir CHROME si no se encuentra en /usr/bin/chromium. El panel usa una base efímera y el puerto 3417. test:browser usa una aplicación ya iniciada en http://localhost:3000 y admite otra URL tras `--`. test:wordpress requiere acceso al [espejo público de la API de ChileCompra](https://github.com/SergioMolinaM/radar-chilecompra-datos/tree/14c532511b0d96b85a8abbd7b43ae111805316d3). La captura se procesa en memoria y no se incorpora a la portada. Las pruebas unitarias de red usan respuestas controladas. Los pasos de despliegue se encuentran en [CLOUDFLARE.md](CLOUDFLARE.md).

## Diagnóstico de fuentes

El flujo `Diagnóstico de fuentes actuales de RadarChile` comprueba el acceso a los canales configurados en el motor, respeta robots.txt y usa SQLite en memoria. Sus resultados describen el entorno GitHub Actions; no publican noticias ni habilitan el monitor continuo. Para ello se requiere el Worker, D1 y sus tareas programadas. La portada identifica explícitamente si presenta archivo histórico o edición directa, y la hora de última consulta cuando existe.
