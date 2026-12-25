import 'maplibre-gl/dist/maplibre-gl.css';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import { requestUserPosition } from './userLocation.js';

let libraryPromise;

export async function loadMapLibrary() {
  if (!libraryPromise) {
    libraryPromise = import('maplibre-gl').then(maplibre => {
      maplibre.setWorkerUrl(maplibreWorkerUrl);
      return maplibre;
    }).catch(error => {
      libraryPromise = undefined;
      throw error;
    });
  }
  return libraryPromise;
}

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const coarsePointer = () => window.matchMedia?.('(pointer: coarse)').matches;
const roundCoordinate = value => Math.round(value * 1e6) / 1e6;

function mapThemePaint() {
  const light = typeof document !== 'undefined' && document.documentElement.dataset.theme === 'light';
  return {
    background: light ? '#E5E7EB' : '#08111f',
    osm: light ? {
      'raster-brightness-max': 1,
      'raster-brightness-min': 0.08,
      'raster-contrast': 0.04,
      'raster-saturation': -0.12,
    } : {
      'raster-brightness-max': 0.58,
      'raster-brightness-min': 0.04,
      'raster-contrast': 0.12,
      'raster-saturation': -0.72,
    },
  };
}
function osmStyle() {
  const theme = mapThemePaint();
  return {
    version: 8,
    glyphs: 'https://demotiles.maplibre.org/font/{fontstack}/{range}.pbf',
    sources: {
      osm: {
        type: 'raster',
        tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
        tileSize: 256,
        maxzoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': theme.background } },
      {
        id: 'osm', type: 'raster', source: 'osm',
        paint: theme.osm,
      },
    ],
  };
}

/** Visor WebGL compartido: una fuente GeoJSON y tres capas, sin miles de nodos DOM. */
export function createGeoJsonMap({ container, kind, locationOf, popupFor, overlayPopupFor, onVisible, onLocate = () => {}, onLocateError = () => {}, tr = value => value }) {
  let maplibre;
  let map;
  let loadPromise;
  let loadVersion = 0;
  let cancelLoad;
  let resizeObserver;
  let popup;
  let userMarker;
  let visible = false;
  let items = [];
  let overlayItems = [];
  let features = { type: 'FeatureCollection', features: [] };
  let overlayFeatures = { type: 'FeatureCollection', features: [] };
  let visibleFrame = 0;
  const sourceId = `${kind}-points`;
  const clusterLayer = `${kind}-clusters`;
  const countLayer = `${kind}-cluster-count`;
  const pointLayer = `${kind}-unclustered`;
  const overlaySourceId = `${kind}-podcast-points`;
  const overlayClusterLayer = `${kind}-podcast-clusters`;
  const overlayCountLayer = `${kind}-podcast-cluster-count`;
  const overlayPointLayer = `${kind}-podcast-unclustered`;

  function featureData(next) {
    return {
      type: 'FeatureCollection',
      features: next.flatMap((item, index) => {
        const position = locationOf(item);
        if (!position) return [];
        return [{
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [roundCoordinate(position.lon), roundCoordinate(position.lat)] },
          properties: { index, status: item.k === undefined ? 'default' : item.k ? 'verified' : 'unverified' },
        }];
      }),
    };
  }

  function overlayFeatureData(next) {
    return {
      type: 'FeatureCollection',
      features: next.flatMap((item, index) => {
        const position = locationOf(item);
        if (!position) return [];
        return [{
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [roundCoordinate(position.lon), roundCoordinate(position.lat)] },
          properties: { index, status: 'podcast' },
        }];
      }),
    };
  }

  function renderVisible() {
    visibleFrame = 0;
    if (!map || !visible || container.dataset.mapEngine !== 'maplibre') return;
    const bounds = map.getBounds();
    const inView = items.filter(item => {
      const position = locationOf(item);
      return position && bounds.contains([position.lon, position.lat]);
    });
    const overlayInView = overlayItems.filter(item => {
      const position = locationOf(item);
      return position && bounds.contains([position.lon, position.lat]);
    });
    onVisible(inView, {
      total: inView.length,
      overlay: overlayInView,
      overlayTotal: overlayInView.length,
      overlayActive: overlayItems.length > 0,
    });
  }

  function scheduleVisible() {
    if (!visibleFrame) visibleFrame = requestAnimationFrame(renderVisible);
  }

  function closePopup() {
    popup?.remove();
    popup = undefined;
  }

  function abortError() {
    const error = new Error('Carga del mapa cancelada.');
    error.name = 'AbortError';
    return error;
  }

  function clearMap() {
    cancelLoad?.();
    cancelLoad = undefined;
    closePopup();
    userMarker?.remove();
    userMarker = undefined;
    resizeObserver?.disconnect();
    resizeObserver = undefined;
    if (visibleFrame) cancelAnimationFrame(visibleFrame);
    visibleFrame = 0;
    if (map) map.remove();
    map = undefined;
    delete container.dataset.mapEngine;
    container.replaceChildren();
  }

  function localizeMap() {
    if (!map) return;
    for (const [selector, label] of [['.maplibregl-ctrl-zoom-in', 'Acercar'], ['.maplibregl-ctrl-zoom-out', 'Alejar']]) {
      const control = container.querySelector(selector);
      if (control) { control.title = tr(label); control.setAttribute('aria-label', tr(label)); }
    }
  }

  function addDataLayers() {
    map.addSource(sourceId, {
      type: 'geojson',
      data: features,
      cluster: true,
      clusterMaxZoom: 12,
      clusterRadius: coarsePointer() ? 60 : 50,
      maxzoom: 18,
    });
    map.addLayer({
      id: clusterLayer, type: 'circle', source: sourceId, filter: ['has', 'point_count'],
      paint: {
        'circle-color': ['step', ['get', 'point_count'], '#34d399', 100, '#22c55e', 750, '#16a34a'],
        'circle-radius': ['step', ['get', 'point_count'], coarsePointer() ? 22 : 19, 100, 27, 750, 34],
        'circle-stroke-color': 'rgba(5, 32, 28, .88)',
        'circle-stroke-width': 3,
      },
    });
    map.addLayer({
      id: countLayer, type: 'symbol', source: sourceId, filter: ['has', 'point_count'],
      layout: {
        'text-field': '{point_count_abbreviated}',
        'text-font': ['Open Sans Semibold'],
        'text-size': 12,
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#052e2b' },
    });
    map.addLayer({
      id: pointLayer, type: 'circle', source: sourceId, filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': ['match', ['get', 'status'], 'verified', '#22d3ee', 'unverified', '#fbbf24', '#38bdf8'],
        'circle-radius': coarsePointer() ? 10 : 8,
        'circle-stroke-color': '#e6fffa',
        'circle-stroke-width': 2,
      },
    });

    map.addSource(overlaySourceId, {
      type: 'geojson',
      data: overlayFeatures,
      cluster: true,
      clusterMaxZoom: 12,
      clusterRadius: coarsePointer() ? 60 : 50,
      maxzoom: 18,
    });
    map.addLayer({
      id: overlayClusterLayer, type: 'circle', source: overlaySourceId, filter: ['has', 'point_count'],
      paint: {
        'circle-color': ['step', ['get', 'point_count'], '#c084fc', 100, '#a855f7', 750, '#9333ea'],
        'circle-radius': ['step', ['get', 'point_count'], coarsePointer() ? 22 : 19, 100, 27, 750, 34],
        'circle-stroke-color': 'rgba(46, 16, 101, .9)',
        'circle-stroke-width': 3,
      },
    });
    map.addLayer({
      id: overlayCountLayer, type: 'symbol', source: overlaySourceId, filter: ['has', 'point_count'],
      layout: {
        'text-field': '{point_count_abbreviated}',
        'text-font': ['Open Sans Semibold'],
        'text-size': 12,
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#2e1065' },
    });
    map.addLayer({
      id: overlayPointLayer, type: 'circle', source: overlaySourceId, filter: ['!', ['has', 'point_count']],
      paint: {
        'circle-color': ['match', ['get', 'status'], 'podcast', '#c084fc', '#38bdf8'],
        'circle-radius': coarsePointer() ? 9 : 7,
        'circle-stroke-color': '#f5f3ff',
        'circle-stroke-width': 2,
      },
    });

    map.on('click', clusterLayer, async event => {
      const feature = event.features?.[0];
      const target = event.target;
      const source = target.getSource(sourceId);
      if (!feature || !source) return;
      try {
        const zoom = await source.getClusterExpansionZoom(feature.properties.cluster_id);
        if (map === target && visible) target.easeTo({ center: feature.geometry.coordinates, zoom, duration: reducedMotion() ? 0 : 240 });
      } catch {
        if (map === target && visible) target.easeTo({ center: feature.geometry.coordinates, zoom: Math.min(18, target.getZoom() + 1), duration: reducedMotion() ? 0 : 240 });
      }
    });
    map.on('click', overlayClusterLayer, async event => {
      const feature = event.features?.[0];
      const target = event.target;
      const source = target.getSource(overlaySourceId);
      if (!feature || !source) return;
      try {
        const zoom = await source.getClusterExpansionZoom(feature.properties.cluster_id);
        if (map === target && visible) target.easeTo({ center: feature.geometry.coordinates, zoom, duration: reducedMotion() ? 0 : 240 });
      } catch {
        if (map === target && visible) target.easeTo({ center: feature.geometry.coordinates, zoom: Math.min(18, target.getZoom() + 1), duration: reducedMotion() ? 0 : 240 });
      }
    });
    map.on('click', pointLayer, event => {
      const feature = event.features?.[0];
      const item = feature && items[feature.properties.index];
      if (!item) return;
      closePopup();
      popup = new maplibre.Popup({ closeButton: true, closeOnClick: true, maxWidth: 'min(310px, 88vw)', className: `${kind}MapPopupShell` })
        .setLngLat(feature.geometry.coordinates)
        .setDOMContent(popupFor(item, closePopup))
        .addTo(map);
    });
    map.on('click', overlayPointLayer, event => {
      const feature = event.features?.[0];
      const item = feature && overlayItems[feature.properties.index];
      if (!item) return;
      closePopup();
      const content = overlayPopupFor
        ? overlayPopupFor(item, closePopup)
        : Object.assign(document.createElement('div'), { className: 'radioMapPopup', textContent: item.n || 'Podcast' });
      popup = new maplibre.Popup({ closeButton: true, closeOnClick: true, maxWidth: 'min(310px, 88vw)', className: `${kind}MapPopupShell` })
        .setLngLat(feature.geometry.coordinates)
        .setDOMContent(content)
        .addTo(map);
    });
    for (const layer of [clusterLayer, pointLayer, overlayClusterLayer, overlayPointLayer]) {
      map.on('mouseenter', layer, event => { event.target.getCanvas().style.cursor = 'pointer'; });
      map.on('mouseleave', layer, event => { event.target.getCanvas().style.cursor = ''; });
    }
    map.on('moveend', scheduleVisible);
    map.on('idle', scheduleVisible);
    localizeMap();
  }

  async function ensureMap() {
    if (loadPromise) return loadPromise;
    const version = ++loadVersion;
    const pending = (async () => {
      maplibre = await loadMapLibrary();
      if (version !== loadVersion) throw abortError();
      const nextMap = new maplibre.Map({
        container,
        style: osmStyle(),
        center: [0, 22],
        zoom: 1.6,
        minZoom: 1.4,
        maxZoom: 18,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        touchPitch: false,
        fadeDuration: 0,
        renderWorldCopies: true,
      });
      map = nextMap;
      nextMap.addControl(new maplibre.NavigationControl({ showCompass: false, visualizePitch: false }), 'top-right');
      nextMap.addControl(new maplibre.ScaleControl({ maxWidth: 90, unit: 'metric' }), 'bottom-left');
      await new Promise((resolve, reject) => {
        let finished = false;
        let timeout;
        const onLoad = () => {
          if (finished) return;
          finished = true;
          clearTimeout(timeout);
          cancelLoad = undefined;
          resolve();
        };
        cancelLoad = (reason = abortError()) => {
          if (finished) return;
          finished = true;
          clearTimeout(timeout);
          nextMap.off('load', onLoad);
          cancelLoad = undefined;
          reject(reason);
        };
        timeout = setTimeout(() => cancelLoad(new Error('El mapa no respondió a tiempo.')), 20000);
        nextMap.once('load', onLoad);
        if (nextMap.loaded()) onLoad();
      });
      if (version !== loadVersion) throw abortError();
      addDataLayers();
      resizeObserver = window.ResizeObserver ? new ResizeObserver(() => { if (map && visible) map.resize(); }) : null;
      resizeObserver?.observe(container);
      container.dataset.mapEngine = 'maplibre';
    })();
    loadPromise = pending;
    try { await pending; }
    catch (error) {
      if (loadPromise === pending) loadPromise = undefined;
      if (version === loadVersion) clearMap();
      throw error;
    }
    return pending;
  }

  async function open() {
    visible = true;
    try { await ensureMap(); }
    catch (error) { if (error.name === 'AbortError') return; throw error; }
    if (!visible || !map) return;
    map.resize();
    requestAnimationFrame(() => { if (map && visible) { map.resize(); scheduleVisible(); } });
    scheduleVisible();
  }

  function setItems(next) {
    items = Array.isArray(next) ? next : [];
    features = featureData(items);
    closePopup();
    const source = map?.getSource(sourceId);
    if (source) source.setData(features);
    scheduleVisible();
  }

  function setOverlayItems(next) {
    overlayItems = Array.isArray(next) ? next : [];
    overlayFeatures = overlayFeatureData(overlayItems);
    const source = map?.getSource(overlaySourceId);
    if (source) source.setData(overlayFeatures);
    scheduleVisible();
  }

  function fitPositions(positions, maxZoom = 9) {
    if (!map || !visible || container.dataset.mapEngine !== 'maplibre') return;
    const list = (positions || []).filter(Boolean);
    if (!list.length) return;
    const bounds = new maplibre.LngLatBounds();
    for (const position of list) bounds.extend([position.lon, position.lat]);
    if (bounds.isEmpty()) return;
    const sheet = window.matchMedia?.('(max-width: 1023px)').matches;
    map.fitBounds(bounds, {
      padding: { top: sheet ? 120 : 40, right: 40, bottom: sheet ? 150 : 40, left: 40 },
      maxZoom,
      duration: reducedMotion() ? 0 : 260,
    });
  }

  function fit() {
    fitPositions([...items, ...overlayItems].map(locationOf).filter(Boolean), 9);
  }

  function fitOverlay() {
    fitPositions(overlayItems.map(locationOf).filter(Boolean), 9);
  }

  function focus(position, zoom = 10) {
    if (!map || !visible || container.dataset.mapEngine !== 'maplibre' || !position) return;
    map.easeTo({
      center: [position.lon, position.lat],
      zoom,
      duration: reducedMotion() ? 0 : 450,
    });
  }

  async function locate() {
    if (!visible) return;
    if (!map || container.dataset.mapEngine !== 'maplibre') {
      try { await open(); } catch (error) { onLocateError(error); return; }
    }
    const target = map;
    if (!target || !visible || container.dataset.mapEngine !== 'maplibre') return;
    try {
      const position = await requestUserPosition();
      onLocate(position);
      if (map !== target || !visible) return;
      const center = [position.coords.longitude, position.coords.latitude];
      const markerElement = document.createElement('div');
      markerElement.className = 'userLocationMarker';
      markerElement.title = tr('Tu ubicación');
      markerElement.setAttribute('aria-label', tr('Tu ubicación'));
      userMarker?.remove();
      userMarker = new maplibre.Marker({ element: markerElement }).setLngLat(center).addTo(target);
      target.easeTo({ center, zoom: Math.max(target.getZoom(), 14), duration: reducedMotion() ? 0 : 500 });
    } catch (error) {
      onLocateError(error);
    }
  }

  function refreshTheme() {
    if (!map || !map.getLayer('background') || !map.getLayer('osm')) return;
    const theme = mapThemePaint();
    map.setPaintProperty('background', 'background-color', theme.background);
    for (const [key, value] of Object.entries(theme.osm)) map.setPaintProperty('osm', key, value);
  }

  return {
    open,
    setItems,
    setOverlayItems,
    fit,
    fitOverlay,
    fitPositions,
    focus,
    locate,
    refreshTheme,
    reload() { setItems(items); },
    refresh() { localizeMap(); if (map && visible) map.resize(); scheduleVisible(); },
    hide() { visible = false; closePopup(); if (visibleFrame) cancelAnimationFrame(visibleFrame); visibleFrame = 0; },
    reset() {
      visible = false;
      loadVersion += 1;
      clearMap();
      loadPromise = undefined;
      items = [];
      overlayItems = [];
      features = { type: 'FeatureCollection', features: [] };
      overlayFeatures = { type: 'FeatureCollection', features: [] };
      onVisible([], { total: 0, overlay: [], overlayTotal: 0, overlayActive: false });
    },
  };
}
