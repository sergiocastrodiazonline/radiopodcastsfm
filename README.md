# Navegación, onboarding, carruseles y exportación M3U

Cambios aplicados directamente sobre el proyecto, conservando el diseño y el código no relacionados. Las novedades funcionan en Desktop/Web Desktop, móvil y iPad; el carrusel de países y las barras inferiores son específicos de móvil/iPad.

## Archivos nuevos y modificados

| Ruta / reemplazo | Qué hace |
| --- | --- |
| `src/components/templates/experience.html` — `#radioBottom` | Elimina el botón inferior **Buscar Top 100** de Radio en móvil/iPad y conserva Países, Mapa, Locales y Grabaciones. |
| `src/components/templates/experience.html` — `#tvBottom` | Deja la barra de TV en este orden: **Buscar / Qué Echan / Países / Mapa / Favoritos**. |
| `src/components/templates/media-modals.html` — `#mTvEpg` | Añade los selectores `#tePais` y `#teGrupo` a Qué Echan. Permite combinar país, género, palabra clave, franja horaria y búsqueda en descripciones; también permite consultar la guía sin palabra clave si hay un país o género elegido. |
| `src/components/templates/header.html` — `#countryFilterBrowser` | Sustituye visualmente el selector de países de Radio en móvil/iPad por un carrusel Embla con «Todos», banderas, nombres localizados y todos los países del conjunto cargado. |
| `src/services/experience.js` — selección de idioma y `finishTour()` | La selección de idioma y la lectura/omisión de las viñetas ya no escriben su avance en `localStorage`. El idioma se aplica temporalmente durante el onboarding. |
| `src/services/experience.js` — `#tvBottom.onclick` y `#radioBottom.onclick` | Conecta **Qué Echan** con la guía de TV y elimina la acción inferior de búsqueda de Radio. Países sigue mostrando banderas y abriendo los canales/emisoras del país elegido; Buscar conserva los filtros de lives por palabra clave, país y género. |
| `src/runtime/runtime.js` — `I18N.set()`, `I18N.persist()` y `openMenu()` | Evita la persistencia automática del idioma durante el inicio y el onboarding. Al acceder al menú principal guarda el idioma elegido y marca como completados el selector y las viñetas. |
| `src/runtime/runtime.js` — `GENRE_PRESETS`, `genreDetails()`, `stationHasGenre()` y `renderFilterFacets()` | Limita el carrusel a las 12 familias principales: Pop, Rock, Dance, Jazz, Latin, Electrónica, Hip Hop, Clásica, Reggae, Indie, Metal y Noticias. Agrupa sus variantes, evita conteos duplicados y filtra emisoras por familia en todas las búsquedas. |
| `src/runtime/runtime.js` — `genreCarouselOptions()` y rueda de `#genreCarousel` | Desactiva el arrastre con ratón en Desktop/Web Desktop para impedir selecciones accidentales. El carrusel se recorre con la rueda o las flechas; en móvil/iPad mantiene el gesto táctil. La rueda solo cancela el evento cuando el carrusel puede avanzar o retroceder, por lo que al llegar a un extremo se recupera el scroll vertical de las radios. |
| `src/runtime/runtime.js` — `renderCountryFilterCarousel()` y evento de `#countryFilterTrack` | Genera el carrusel desde `countryEntries()`, usando todas las emisoras cargadas y no solo las del filtro vigente. Seleccionar un país abre sus emisoras; «Todos» restablece la vista principal. |
| `src/runtime/runtime.js` — `rellenarCombos()` y `buscarEpg()` | Rellena los filtros de Qué Echan con los países y géneros reales de los canales y los aplica a los resultados EPG antes de mostrarlos. |
| `src/runtime/runtime.js` — `cardHtml()`, `openInfo()` y `exportStationM3u()` | Añade el botón **M3U** a cada tarjeta y **Exportar esta emisora a M3U** a su detalle. Reutiliza `stRec()`, `serializePlaylist()` y `download()` para descargar una única emisora con sus metadatos; avisa si no tiene un stream directo válido. |
| `src/runtime/runtime.js` — `animatePanel()`, `openModal()`, `openMenu()` y `renderNp()` | Activa una entrada ligera y reutilizable en los modales de Radio y TV, el menú de selección y el panel «Ahora suena». |
| `src/styles/legacy.css` — `#dsRadio`, botones de Radio y `panel-in` | Añade un hover ligero de elevación, borde y fondo al botón Radio del menú y a los controles de Radio. Define la animación de entrada de paneles y la desactiva con `prefers-reduced-motion`. |
| `src/styles/responsive.css` — `.countryFilterBrowser` y `.countryFilterSlide` | Da formato responsive al carrusel de países, muestra las banderas con `flag-icons`, oculta el antiguo `#fPais` en móvil/iPad y mantiene el carrusel fuera de Desktop/Web Desktop. |
| `README.md` | Documenta las rutas modificadas, el comportamiento resultante y las comprobaciones realizadas. |

## Comportamiento resultante

- **TV en móvil/iPad:** los cinco accesos inferiores están en el orden solicitado. Buscar filtra canales en directo; Qué Echan consulta programación por país, género y texto; Países abre canales por país; Mapa y Favoritos conservan su comportamiento.
- **Onboarding:** recargar antes de llegar al menú vuelve a mostrar el proceso inicial porque su avance no se ha guardado. Al llegar al menú se persisten el idioma elegido y la finalización del recorrido.
- **Radio:** los controles tienen un hover discreto en dispositivos con hover, sin alterar la identidad visual ni los estados activos.
- **Paneles:** los modales y paneles principales entran con una transición de 200 ms, respetando la preferencia de movimiento reducido.
- **Géneros:** no se muestran tags secundarios en el carrusel. Las variantes se agrupan dentro de su familia principal y el filtrado sigue funcionando con los demás filtros.
- **Países en Radio:** el carrusel táctil contiene todos los países disponibles, con bandera y selección directa; el directorio de países ya existente se conserva.
- **Exportación individual:** cada emisora puede descargarse como archivo `.m3u` tanto desde su tarjeta como desde su detalle.

## Validación

- Sintaxis de `src/runtime/runtime.js` y `src/services/experience.js`: correcta mediante `node --check`.
- Tests unitarios existentes: **12 superados, 0 fallidos**.
- Comprobaciones estáticas: orden de la barra TV, ausencia del botón Buscar Top 100, ausencia de escrituras de onboarding durante el recorrido, controles de rueda/arrastre y presencia de la exportación individual.
- Serialización individual M3U comprobada con `#EXTM3U`, metadatos y URL de stream.
- Compilación de producción validada con Vite 8.4.2: **132 módulos transformados**, usando `build.write: false`.
- No se han realizado pruebas con Chromium ni navegadores.
- No se han creado tests E2E, `dist/`, archivos ZIP, ficheros sueltos de entrega ni respaldos `.parquet`.
