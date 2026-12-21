# Alcance de la verificación

Pruebas efectuadas en el espacio de desarrollo con Node 24.22.3, Chromium y Wrangler 4.176.1.

| Área | Comprobación | Resultado |
| --- | --- | --- |
| Compilación | TypeScript estricto y producción Vite | Correcta |
| Motor, reglas y API | 15 pruebas reproducibles con Node, SQLite en memoria y respuestas HTTP controladas | 15 aprobadas |
| Fuente de datos externa | Copia fija de 29 registros públicos de la API de ChileCompra, releída dos veces | 29 enlaces únicos y cero altas en la segunda lectura |
| Archivo | 2.376 registros iniciales, 20 medios, selección de siete casos, cinco destacados | 25 artículos únicos, con URL, referencia y fecha del archivo |
| Interfaz | 320, 390, 820, 1.280 y 1.440 px, en Node, HTML independiente y Worker local | Carrusel, guardado, buscador, enlaces, filtros, cronología e historial correctos |
| Administración | Acceso inválido y válido, cambio de titular y grupo, cinco posiciones, reordenación, fuentes, registro y salida | Correcta en base de prueba aislada |
| Datos | Dos migraciones D1 locales y copia SQLite con PRAGMA integrity_check | Correctas |
| Programación | Tres disparos manuales de Cron Triggers locales | Los tres respondieron HTTP 200. El fallo de red del canal quedó registrado |
| API del Worker | Portada, /admin, /api/edition, /api/health y /api/history | HTTP 200. /api/admin sin clave devolvió 401 |
| Publicación | Wrangler deploy con --dry-run | Paquete generado sin enviar a Cloudflare |

## Límites observados

- La configuración de red del espacio rechazó el acceso directo a los diez canales candidatos. Los errores de conexión se guardaron en SQLite. No se comprobó la validez actual de sus URL, selectores, términos de acceso o tiempos de respuesta desde producción.
- Las pruebas de éxito de RSS, API, sitemap, HTML, caché, bloqueo y reintento se hicieron con respuestas controladas. El archivo de ChileCompra se recuperó de un espejo público y se procesó en memoria. No constituye una consulta directa al organismo.
- Los resultados de cobertura del archivo pertenecen a una muestra editorial acotada. Los enlaces corresponden al archivo de origen y pueden usar redirecciones de Google Noticias. La disponibilidad actual de cada artículo no se verificó.
- No se provisionó una base remota, no se contrataron servicios, no se ejecutó Workers AI en la nube ni se midió el consumo real de CPU bajo carga. La publicación provisional requiere vigilancia de falsos positivos y sesgos territoriales.
- El historial crece sin caducidad programada. La retención depende del espacio disponible y de copias de seguridad verificadas. Faltan copias externas automatizadas y pruebas de recuperación remota.
