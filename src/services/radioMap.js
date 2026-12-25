import { createGeoJsonMap, loadMapLibrary } from './maplibreMap.js';
import { countryCode, countryLocation } from './countryLocations.js';
import { geolocationErrorMessage } from './userLocation.js';

export { loadMapLibrary };

function coordinate(value, min, max) {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= min && number <= max ? number : null;
}

/** Coordenadas reales primero; si faltan, centroide local del país sin geocodificación de red. */
export function stationLocation(station) {
  const lat = coordinate(station?.lat, -90, 90);
  const lon = coordinate(station?.lon, -180, 180);
  if (lat !== null && lon !== null && (lat !== 0 || lon !== 0)) {
    return { lat, lon, approximate: station.geoApprox ? 'city' : '' };
  }
  const country = countryLocation(station?.cc || station?.p);
  return country ? { ...country, approximate: 'country' } : null;
}

export function createRadioMap({ container, kind = 'radio', onPlay = () => {}, onState = () => {}, onVisible = () => {}, onLocate = () => {}, locationOf = stationLocation, popupFor: customPopupFor, overlayPopupFor, noun = 'emisora', readyText = 'Carga un conjunto para situar sus emisoras.', tr = value => value }) {
  let stations = [];
  let podcastItems = [];
  let podcastsVisible = false;
  let lastPhase = 'ready';
  let lastMessage = '';
  const verification = { verified: true, unverified: true };
  const selected = () => stations.filter(station => locationOf(station) && verification[station.k ? 'verified' : 'unverified']);
  const plural = n => n === 1 ? noun : (noun === 'canal' ? 'canales' : noun + 's');
  const feminine = noun === 'emisora';
  const addedText = n => `${n} ${plural(n)} ${feminine ? 'añadida' : 'añadido'}${n === 1 ? '' : 's'}`;
  const listedText = n => `${n} ${plural(n)} ${feminine ? 'lista' : 'listo'}${n === 1 ? '' : 's'} para el mapa`;

  function emit(phase, message) {
    lastPhase = phase;
    lastMessage = message;
    const located = stations.filter(locationOf).length;
    onState({
      phase, message, verification: { ...verification }, total: stations.length,
      located, added: selected().length, missing: Math.max(0, stations.length - located),
    });
  }

  function popupFor(station, closePopup) {
    if (customPopupFor) return customPopupFor(station, closePopup);
    const popup = document.createElement('div');
    popup.className = 'radioMapPopup';
    const title = document.createElement('strong');
    title.textContent = station.n || tr('Emisora');
    const place = document.createElement('span');
    place.textContent = [station.c, station.p].filter(Boolean).join(' · ') || tr('Ubicación facilitada por la fuente');
    popup.append(title, place);
    const location = locationOf(station);
    if (location?.approximate) {
      const approximate = document.createElement('small');
      approximate.textContent = tr(location.approximate === 'country'
        ? 'Posición aproximada del país; no es la ubicación real de la emisora.'
        : 'Posición aproximada de la ciudad');
      popup.append(approximate);
    }
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'btn primary';
    const hasPage = !!(station.w || station.o);
    action.textContent = tr(station.s ? '▶ Escuchar' : hasPage ? '↗ Abrir página' : 'Sin stream directo');
    action.disabled = !station.s && !hasPage;
    if (!action.disabled) action.addEventListener('click', () => { closePopup(); onPlay(station); });
    popup.append(action);
    return popup;
  }

  const map = createGeoJsonMap({
    container, kind, locationOf, popupFor, overlayPopupFor, onVisible, onLocate, tr,
    onLocateError: error => emit('error', geolocationErrorMessage(error)),
  });

  const syncPodcasts = () => map.setOverlayItems(podcastsVisible ? podcastItems : []);

  function update() {
    const candidates = selected();
    map.setItems(candidates);
    syncPodcasts();
    if (!candidates.length) emit(stations.length ? 'empty' : 'ready', stations.length
      ? 'No hay elementos con coordenadas o un país reconocido que coincidan con los filtros actuales.'
      : readyText);
    else emit('done', `Mapa completo: ${addedText(candidates.length)}.`);
  }

  return {
    async open() {
      if (!map) return;
      emit('loading', 'Cargando el visor del mapa…');
      try { await map.open(); update(); }
      catch (error) { console.error(error); emit('error', 'No se pudo cargar el mapa. Comprueba la conexión y pulsa «Cargar de nuevo».'); }
    },
    setStations(next) {
      stations = Array.isArray(next) ? [...next] : [];
      map.setItems(selected());
      emit('ready', selected().length ? `${listedText(selected().length)}.` : `No hay coordenadas ni países reconocidos que mostrar en este conjunto.`);
    },
    setVerification(key, enabled) {
      if (!(key in verification)) return;
      verification[key] = !!enabled;
      update();
    },
    setPodcastItems(next) { podcastItems = Array.isArray(next) ? [...next] : []; syncPodcasts(); },
    setPodcastsVisible(enabled) { podcastsVisible = !!enabled; syncPodcasts(); },
    fitPodcasts: map.fitOverlay,
    reload() { update(); return map.open(); },
    refresh() { map.refresh(); if (lastMessage) emit(lastPhase, lastMessage); },
    refreshTheme() { map.refreshTheme(); },
    fit: map.fit,
    async zone(target = {}) {
      if (!map) return;
      try { await map.open(); } catch { return; }
      const gps = target.gps;
      const lat = Number(gps?.lat), lon = Number(gps?.lon);
      if (Number.isFinite(lat) && Number.isFinite(lon) && (lat !== 0 || lon !== 0)) {
        map.focus({ lat, lon }, 11);
        return;
      }
      const code = String(target.code || '').toUpperCase();
      if (code) {
        const positions = selected()
          .filter(station => countryCode(station.cc || station.p) === code.toLowerCase())
          .map(locationOf)
          .filter(Boolean);
        if (positions.length) { map.fitPositions(positions, 8); return; }
        const center = countryLocation(code);
        if (center) { map.focus(center, 5); return; }
      }
      map.fit();
    },
    locate: map.locate,
    hide: map.hide,
    reset() { stations = []; podcastItems = []; podcastsVisible = false; map.reset(); emit('ready', 'Mapa reiniciado: esperando un conjunto de radios.'); },
  };
}
