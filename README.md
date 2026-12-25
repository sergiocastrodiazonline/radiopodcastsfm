# 📻 Radio Podcasts FM

Aplicación web progresiva y app Android para escuchar emisoras de radio en directo y podcasts desde el móvil, la tablet, el iPad o el ordenador. La web se publica en GitHub Pages y la APK se compila y firma automáticamente en GitHub Actions; la app Android carga la misma web dentro de un WebView y añade reproducción en segundo plano, notificación multimedia, Android Auto, temporizador nativo, descargas y comprobación de actualizaciones.

- **Web / PWA:** https://sergiocastrodiazonline.github.io/radiopodcastsfm/
- **Última APK:** https://github.com/sergiocastrodiazonline/radiopodcastsfm/releases/latest
- **Repositorio:** https://github.com/sergiocastrodiazonline/radiopodcastsfm
- **Versión web (`package.json`):** 2.0.0
- **Versión Android:** `1.0.<número de ejecución del workflow>` (`versionCode` = número de ejecución)
- **Idiomas:** español, inglés, francés, alemán, italiano y portugués

> **Nombre del proyecto:** el repositorio, la APK y el workflow usan «Radio Podcasts FM», mientras que la web y parte del código aún muestran «Mi Radio FM». Es una inconsistencia de marca conocida, no dos aplicaciones distintas.

## Características

### Radio en directo

- Catálogo de **Radio Browser** en línea o desde archivos Parquet locales, con selector previo de países y etiquetas para no descargar más datos de los necesarios.
- Top 100, emisoras populares, géneros, países, regiones, búsqueda global y filtros combinables.
- Favoritas, emisoras recientes, canciones escuchadas, historial y sincronización de la estación seleccionada.
- Mapa interactivo de emisoras (MapLibre) con agrupación, lista de estaciones visibles, geolocalización opcional y apertura de emisoras desde el mapa.
- Reproductor con múltiples direcciones de reserva, reconexión ante cortes de red, recuperación de streams caídos, soporte HLS y control de volumen.
- Ecualizador por bandas cuando el navegador y la emisora permiten CORS; con el proxy local opcional se reintenta saltar esa restricción.
- Panel «Ahora suena», título de canción en directo mediante ICY/ID3 y adaptadores externos, portada del artista, letra y programas por horario.
- Compartir emisora, enviar a Chromecast/AirPlay, salida de audio del sistema o a otro teléfono mediante QR.
- Copiar la dirección del stream de la emisora actual desde la web y desde la APK.

### Podcasts

- Catálogo propio en Parquet con portadas, categorías, países, idiomas, búsqueda, populares, recientes, novedades y estantes temáticos.
- Ficha de podcast con episodios, favoritos, historial, cola de reproducción, anterior/siguiente y descarga del episodio al dispositivo.
- Guardado de episodios para escuchar sin conexión en OPFS cuando el navegador/WebView lo permite.
- Temporizador de apagado propio del reproductor de podcasts.
- **Reanudación de audios largos:** recuerda la posición por episodio a partir de 15 minutos, guarda la última sesión y permite continuar donde se dejó al volver a abrir la app.
- En Android, el temporizador de podcasts se programa con alarma nativa para que actúe aunque la app esté cerrada.

### Favoritos, listas y herramientas

- Favoritos e historial de Radio y Podcasts, con vista de biblioteca y opción de quitar elementos.
- Añadir emisoras manualmente con nombre, stream principal, direcciones alternativas, género y web.
- Importar listas TXT, M3U, M3U8, PLS, CSV, XML, JSON, XSPF y TTL, además de directorios/repositorios de listas M3U.
- Exportar emisoras en CSV, XML, JSON, M3U, M3U8, PLS, TXT, XSPF, TTL o Parquet.
- Copia de seguridad, restauración, transferencia entre dispositivos con QR/enlace y restauración de la lista original.
- Programación de reproducción de radio, grabaciones de la emisión actual, gestión de grabaciones y descarga antes de borrarlas.
- Proxy CORS local opcional (`server/server.py`) para emisoras con cabeceras restrictivas, listas HLS, metadatos y ecualizador.

### Accesibilidad y experiencia

- Interfaz adaptable a escritorio, móvil y tablet, con tamaños de texto ajustables y zoom habilitado en Android.
- Modales con `role="dialog"`, `aria-modal`, cierre con Escape, aislamiento del fondo y gestión de foco.
- Etiquetas en formularios, botones con `type`, nombres accesibles y textos alternativos.
- Respeto de `prefers-reduced-motion`.
- Onboarding de idioma, consentimiento de privacidad, términos de uso y ubicación solicitada solo con permiso del usuario.
- Seis idiomas gestionados mediante el diccionario `I18N` del runtime.

### Web, PWA y actualizaciones

- Service Worker v4: precaché del shell, estrategia network-first para navegación con fallback offline, caché de estáticos y stale-while-revalidate.
- El Service Worker no almacena audio, vídeo, peticiones con `Range`, `/data`, Parquet ni WebAssembly.
- Comprobación periódica de actualizaciones de la web; recarga cuando no hay audio sonando para no cortar la reproducción.
- La web intenta usar primero `data/` y, si un archivo no existe, lo descarga del dataset de Hugging Face `Sercadi/podcastsindex`.
- Compatible con instalación como PWA y con rutas base de GitHub Pages.

### App Android (WebView + código nativo)

- `MainActivity` con WebView, JavaScript, DOM Storage, autoplay, zoom, insets edge-to-edge, selector de archivos, enlaces externos con lista permitida y deep links de la web publicada.
- Puente JavaScript `AndroidRadio` para portapapeles, compartir, descargas, selector de archivos, guardado por chunks, notificación multimedia, estaciones, alarma y actualizaciones.
- Servicio en primer plano `MediaPlaybackService` con tipo `mediaPlayback` para mantener la radio/podcast en segundo plano.
- `MediaNotifier` con `MediaSession`, controles play/pausa/stop y notificación media.
- `SleepAlarm` con `AlarmManager` exacto y fallback a `setAndAllowWhileIdle`; receptor para temporizador, arranque y actualización del paquete.
- `RadioBrowserService` (`MediaBrowserService`) para Android Auto: expone todas las emisoras sincronizadas desde la web.
- `UpdateChecker`: consulta la última release de GitHub, compara la versión instalada y lanza una notificación o enlace de descarga restringido a `https://github.com/`.
- `Downloads`: descargas HTTP(S) mediante `DownloadManager`.
- Shim nativo `native-shim.js` para clipboard, compartir y descargas `blob:`/`data:`.
- Permisos declarados: Internet, estado de red, notificaciones, servicio en primer plano de reproducción multimedia, wake lock, alarma exacta, reinicio, ubicación aproximada y precisa.

### Privacidad

- No hay cuentas ni backend propio. Favoritos, historial, ajustes, grabaciones, descargas y progreso se guardan en el dispositivo.
- La app se conecta a servicios de terceros necesarios para su funcionamiento: Radio Browser, Hugging Face, GitHub, emisoras, feeds de podcasts, imágenes/letras y, si se configura, un proxy CORS propio.
- La ubicación solo se solicita para funciones de proximidad/mapa y requiere aceptación del usuario.
- «Borrar datos» permite descargar una copia antes de eliminar la información local.

## Estructura del proyecto

```text
app-radio/
├─ .github/workflows/deploy.yml   # Pages + APK firmada y release
├─ index.html                     # Shell HTML, CSP y metadatos PWA
├─ package.json                   # Vite 8 + Preact 11 + Tailwind + dependencias
├─ vite.config.js                 # Base de Pages, versión y alias
├─ public/
│  ├─ sw.js                       # Service Worker
│  ├─ manifest.webmanifest        # Manifiesto PWA
│  └─ flags/, iconos, font-scale.js
├─ src/
│  ├─ main.jsx, App.jsx           # Arranque Preact
│  ├─ components/                 # Componentes Preact y plantillas HTML
│  ├─ hooks/                      # Hooks, incluido Embla
│  ├─ runtime/runtime.js          # Núcleo funcional de radio (≈11.000 líneas)
│  ├─ services/                   # Podcasts, Parquet, mapas, proxy, grabaciones…
│  ├─ styles/                     # Tailwind + CSS legacy, responsive y podcasts
│  ├─ utils/                      # DOM, iconos, texto, banderas
│  └─ workers/                    # Parquet, grabación y captura PCM
├─ data/                          # Catálogo Parquet/binario (ignorado por Git)
├─ scripts/                       # Generadores del catálogo (ignorados por Git)
├─ server/server.py               # Proxy CORS local opcional
├─ tests/unit/, tests/e2e/        # Node Test + Playwright
├─ android/                       # Proyecto Android Gradle/Kotlin
├─ package-lock.json
└─ README.md
```

### Capas principales

1. **Entrada Vite/Preact:** `index.html`, `src/main.jsx` y `src/App.jsx` montan la aplicación y los componentes visuales.
2. **Runtime imperativo:** `src/runtime/runtime.js` concentra el estado de radio, filtros, reproductor, modales, ranking, favoritos, grabaciones, proxy, sincronización nativa y gran parte de la traducción. Es el componente más grande y acoplado del proyecto.
3. **Servicios:** `podcasts.js` implementa catálogo, feeds, cola, descargas, OPFS y reanudación; `parquetSource.js`, `opfsCache.js`, `dataSource.js` y `radioCatalog.js` gestionan datos; `maplibreMap.js` y `radioMap.js` gestionan mapas; `experience.js` y `library.js` añaden onboarding, grabaciones, programación y biblioteca.
4. **Trabajadores:** los Parquet pesados se leen en `parquet.worker.js`; la grabación usa un worker y un `AudioWorklet`.
5. **Datos:** catálogos Parquet en `data/` con respaldo en Hugging Face. El catálogo actual pesa alrededor de 1,1 GB, con varios archivos de cientos de MB.
6. **Capa nativa Android:** WebView + puente JavaScript + servicios/receivers Kotlin. La web sigue siendo la fuente de verdad de la interfaz; Kotlin aporta reproducción persistente, notificaciones, alarma, Android Auto, descargas y actualizaciones.

### Flujo de publicación

- Push a `main`/`master` o ejecución manual del workflow.
- Job `web`: `npm ci`, pruebas unitarias, `npm run build` con `VITE_BASE`, copia de `data/` si existe y despliegue en GitHub Pages.
- Job `apk`: instala Android SDK 34, prepara la keystore desde secretos, ejecuta `gradle assembleRelease`, borra la keystore, publica `RADIOPODCASTSFM.apk` como artefacto y crea la release `app-android-<run_number>`.
- Secretos necesarios para firmar: `KEYSTORE_BASE64` y `KEYSTORE_PASSWORD` (alias `miradio`). La keystore nunca debe subirse al repositorio.

## Instalación y uso

### Requisitos

- Node.js 22.12.0 o superior (recomendado 22 LTS).
- npm.
- Python 3.8+ solo si se quiere usar el proxy local opcional.

### Desarrollo web

```bash
npm install --legacy-peer-deps
npm run dev
```

Abre la dirección que muestre Vite (por defecto en el puerto 5173).

### Compilación y vista previa

```bash
npm run build
npm run preview
```

La compilación genera `dist/`. No hace falta versionar `dist/` ni generar copias ZIP.

### Proxy CORS local opcional

```bash
python server/server.py
# o
python server/server.py --local -p 8787
python server/server.py -p 8787 --cert c.pem --key k.pem
```

El proxy añade CORS, sigue redirecciones, conserva cabeceras útiles de radio, reescribe HLS, admite `Range` y expone `/__localproxy`. Es opcional: la app funciona sin él, aunque algunas emisoras, metadatos o el ecualizador pueden fallar por CORS.

### Pruebas

```bash
npm run test:unit    # Node Test: 12 pruebas unitarias
npm test             # Playwright E2E (requiere build/preview)
npm run check        # unitarias + build + E2E
```

### Instalar la APK

1. Descarga `RADIOPODCASTSFM.apk` desde la última release de GitHub.
2. Activa la instalación de aplicaciones de fuera de la tienda en Android.
3. Instala la APK. Las actualizaciones deben firmarse con la misma keystore para poder instalarse encima.
4. La app comprueba la última release y muestra un aviso cuando detecta una versión más nueva.

Para compilar la APK desde el repositorio, el camino recomendado es el workflow de GitHub Actions. Una compilación local requiere Android SDK 34, Gradle 8.9, Java 17 y las variables de firma `KEYSTORE_BASE64`/`KEYSTORE_PASSWORD` o una keystore `android/app/release.keystore` con alias `miradio`.

## Defectos y limitaciones conocidas

Los siguientes puntos son observaciones reales del código y de la configuración actual; conviene revisarlos antes de considerar la app estable para publicación general.

| Área | Hallazgo | Impacto | Recomendación |
|---|---|---|---|
| Marca | La web, el manifiesto, el título y el runtime dicen «Mi Radio FM»; la APK, strings y workflow dicen «Radio Podcasts FM». | Confusión de marca y de soporte. | Unificar nombre, iconos, `application-name`, manifiesto, título y textos de producto. |
| Mantenibilidad | `src/runtime/runtime.js` concentra más de 10.000 líneas con estado global, DOM manual, traducciones, reproductor y lógica nativa. | Alto riesgo de regresiones y difícil de probar. | Dividir en módulos por dominio y migrar gradualmente la lógica a componentes/servicios con APIs explícitas. |
| Datos y deploy | `.gitignore` ignora `data/*.parquet`, `data/*.bin` y `scripts/`. Un checkout limpio solo contiene `data/index.json`; el workflow copia `data/` pero no dispone de los Parquet si no se publican por otro medio. | La web publicada depende por completo del fallback de Hugging Face; los scripts de generación no forman parte del repositorio. | Versionar los scripts, documentar el origen de datos y publicar/descargar los Parquet como artefacto o en un job reproducible. |
| Índice de datos | `data/index.json` declara `total: 5` y solo enumera un archivo de radio, mientras `data/` contiene nueve archivos y varios pesan cientos de MB. | Índice engañoso para herramientas o mantenimiento; el runtime debe compensar combinando fuentes. | Regenerar `index.json` en cada construcción y validar que coincide con los archivos reales. |
| Peso | El catálogo local supera 1 GB (`podcasts.parquet` ≈ 444 MB, `podcasts-details.parquet` ≈ 486 MB, `podcasts-rank.parquet` ≈ 148 MB). | Consumo alto de red, memoria y tiempo de arranque en dispositivos modestos. | Dividir por país/categoría, comprimir columnas, servir rangos y cargar solo particiones necesarias. |
| `dist/` | Existe una carpeta `dist/` local desactualizada; está ignorada por Git. | Riesgo de desplegar o inspeccionar una compilación antigua. | No usarla como fuente de verdad; reconstruir siempre con `npm run build` o usar el workflow. |
| Seguridad | La CSP permite `http:` en imágenes, medios y conexiones; el manifiesto Android usa `usesCleartextTraffic="true"`. | Tráfico mixto y contenido no cifrado permitido; mayor superficie de ataque en redes hostiles. | Hacer una lista de dominios permitidos o exigir HTTPS cuando el catálogo lo permita; justificar excepciones HTTP por emisoras concretas. |
| APK | `release` tiene `isMinifyEnabled = false` y `lint` está desactivado (`abortOnError = false`, `checkReleaseBuilds = false`). | APK más grande y sin cheques estáticos de release. | Activar R8/ProGuard con reglas para el WebView y ejecutar lint en CI. |
| Versiones | La web usa `2.0.0`; Android usa `1.0.<run_number>`. El texto de versión del menú del engranaje también depende de la plataforma. | Soporte y diagnóstico más difíciles; no existe una versión única de producto. | Derivar ambas versiones de una misma etiqueta o documentar la correspondencia en cada release. |
| Actualizaciones | La APK consulta GitHub Releases y notifica, pero no verifica un hash/firma antes de ofrecer la descarga; el instalador de Android sí exige la misma firma para actualizar. | Si GitHub o el canal de release se comprometen, la notificación puede apuntar a un APK manipulado. | Publicar SHA-256 y verificar el APK descargado; usar releases firmadas y protección de rama/entorno. |
| Android Auto | `RadioBrowserService` lee las emisoras de `StationStore`, que se llena cuando la web sincroniza las estaciones. | En una instalación nueva o antes de abrir/cargar la app, Android Auto puede mostrar una lista vacía. | Sincronizar un catálogo inicial en segundo plano o incluir emisoras de arranque. |
| Temporizador nativo | `SCHEDULE_EXACT_ALARM` puede ser denegado o revocado por Android; el código usa `setAndAllowWhileIdle` como fallback. | El apagado puede retrasarse si no hay permiso de alarmas exactas o el fabricante limita el reposo. | Guiar al usuario a Ajustes de alarmas exactas y mostrar el estado real de la alarma. |
| Web en segundo plano | En navegadores/PWA el audio y los temporizadores dependen de las políticas de cada navegador y del sistema; cerrar la pestaña o suspender el dispositivo puede cortar la reproducción. | La continuidad total solo está garantizada de forma nativa en la APK. | Dejar clara la diferencia en la UI y usar la APK para reproducción persistente. |
| Offline | El Service Worker cachea el shell, pero no los Parquet ni el audio; la descarga offline de podcasts depende de OPFS y de que el WebView/navegador lo soporte. | La app puede abrir sin red, pero el catálogo y algunos episodios no estarán disponibles offline. | Cachear catálogos ligeros por país/categoría y mostrar estado de almacenamiento disponible. |
| Grabación | La grabación de radio depende de captura en tiempo real en el navegador/WebView y de permisos/limitaciones de audio en segundo plano. | Puede detenerse al suspender la app o fallar con emisoras protegidas por CORS. | Documentar alcance y añadir aviso visible de grabación en curso. |
| Accesibilidad | Hay mejoras de teclado, foco, etiquetas y reducción de movimiento, pero no consta una auditoría completa con TalkBack, lector de pantalla y dispositivos reales. | Pueden quedar barreras en componentes dinámicos, mapas y modales anidados. | Auditoría manual con TalkBack/teclado y pruebas automatizadas de accesibilidad. |
| Pruebas | Hay 31 especificaciones E2E y 12 pruebas unitarias; las funciones nativas Kotlin recientes no tienen pruebas automáticas y la compilación/instalación real de la APK no está verificada en este entorno. | Riesgo de errores específicos de Android, Android Auto, alarma exacta o actualización. | Añadir tests instrumentados/UI de Android, compilar el APK en CI y probar en dispositivos reales. |
| Dependencias externas | La app depende de Radio Browser, Hugging Face, GitHub, feeds, logos, letras y servidores de emisoras; algunos pueden fallar, cambiar o bloquear CORS. | Funciones incompletas o lentas según el servicio y la red. | Mostrar mensajes de degradación claros, cachés con caducidad y reintentos acotados. |
| Código legado | Quedan referencias a «TV/IPTV», `mpegts.js`, plantillas antiguas y compatibilidad oculta de radio que no forman parte de la interfaz principal actual. | Aumenta el tamaño y confunde sobre las funciones reales del producto. | Revisar dependencias no usadas, retirar plantillas obsoletas y actualizar `package.json`/descripción. |
| Licencia | No hay archivo `LICENSE` en el repositorio. | No se concede una licencia explícita de uso, copia o redistribución. | Añadir la licencia deseada si el proyecto va a ser reutilizado por terceros. |

## Estado de verificación

- Las pruebas unitarias disponibles pasan: **12 de 12**.
- Las comprobaciones estáticas de sintaxis JavaScript (`node --check`) pasan en los archivos revisados.
- No se generó una nueva compilación `dist/`, APK ni se ejecutaron pruebas E2E de navegador durante la revisión que originó este README.
- La compilación Gradle, la firma, la instalación en un dispositivo, Android Auto, el temporizador con la app cerrada y la actualización de la APK deben validarse en CI y en dispositivos reales antes de dar por cerrada una release.

## Apoyo y contribución

No hay enlaces de donación configurados en este proyecto. Para mejoras o errores, usa el repositorio de GitHub y adjunta versión de la app, plataforma, emisora/podcast y pasos para reproducir el problema.

## Licencia

No se incluye un archivo de licencia. Salvo que se añada uno, el código y los datos del repositorio no conceden permisos explícitos de redistribución; consulta al titular del repositorio antes de reutilizarlos.
