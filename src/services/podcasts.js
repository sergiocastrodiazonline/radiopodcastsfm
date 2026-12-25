import { LS, IDB } from './storage.js';
import { isDataSaver, qualityImageUrl } from './dataSaver.js';
import { $, $$ } from '../utils/dom.js';
import { esc, norm, hash, cleanUrl } from '../utils/text.js';
import EmblaCarousel from 'embla-carousel';
import { createSleepTimer, SLEEP_CUSTOM_LIMITS } from './sleepTimer.js';
import { OPFS } from './opfsCache.js';
import { PODCAST_CATALOG } from './podcastCatalog.js';

const PREFIX = 'podcasts:v2:';
const FEED_PREFIX = PREFIX + 'feed:';
const FEED_TTL = 6 * 3600e3;
const DOWNLOADS_KEY = PREFIX + 'downloads';
const MEM_MAX = 6;
const PAGE_SIZE = 100;
const SEARCH_CAP = 5000;
const SEARCH_MIN_CHARS = 2;
const searchTermsOf = value => norm(value).split(/[^\p{L}\p{N}]+/u).filter(term => term.length >= 2).slice(0, 8);

const CATEGORY_LABELS = {
  society: 'Sociedad', education: 'Educación', business: 'Empresa', arts: 'Arte', religion: 'Religión',
  music: 'Música', health: 'Salud', comedy: 'Comedia', news: 'Noticias', sports: 'Deportes',
  leisure: 'Ocio', tv: 'Televisión', kids: 'Infantil', technology: 'Tecnología', history: 'Historia',
  science: 'Ciencia', fiction: 'Ficción', government: 'Gobierno', 'true crime': 'True crime', games: 'Juegos',
  politics: 'Política', christianity: 'Cristianismo', pets: 'Mascotas', entertainment: 'Entretenimiento',
  food: 'Gastronomía', social: 'Social', travel: 'Viajes', 'self improvement': 'Crecimiento personal',
  culture: 'Cultura', entrepreneurship: 'Emprendimiento', books: 'Libros', personal: 'Personal',
  places: 'Lugares', philosophy: 'Filosofía', family: 'Familia', mental: 'Salud mental',
  visual: 'Artes visuales', medicine: 'Medicina', hobbies: 'Aficiones', performing: 'Artes escénicas',
  fantasy: 'Fantasía', spirituality: 'Espiritualidad', alternative: 'Alternativo', careers: 'Carrera',
  management: 'Gestión',
};
const CATEGORY_ICONS = {
  society: '🌍', education: '🎓', business: '💼', arts: '🎨', religion: '🛐', music: '🎵', health: '🩺',
  comedy: '😂', news: '📰', sports: '🏅', leisure: '🌴', tv: '📺', kids: '🧸', technology: '💻', history: '🏛️',
  science: '🔬', fiction: '📖', government: '🏛️', 'true crime': '🕵️', games: '🎮', politics: '🗳️',
  christianity: '✝️', pets: '🐾', entertainment: '🎬', food: '🍽️', social: '💬', travel: '✈️',
  'self improvement': '🌱', culture: '🎭', entrepreneurship: '🚀', books: '📚', personal: '🧠',
  places: '📍', philosophy: '💭', family: '👨‍👩‍👧', mental: '🧘', visual: '🖼️', medicine: '💊',
  hobbies: '🧩', performing: '🎤', fantasy: '🐉', spirituality: '🧘', alternative: '🌀', careers: '📈', management: '📊',
};
const LANGUAGE_FLAGS = {
  en: 'gb', 'en-us': 'us', es: 'es', 'es-es': 'es', pt: 'pt', 'pt-br': 'br', fr: 'fr', de: 'de', it: 'it',
  hi: 'in', id: 'id', ar: 'sa', ja: 'jp', 'zh-cn': 'cn', ru: 'ru',
};
const languageFlagCode = value => {
  const key = String(value || '').toLowerCase();
  return LANGUAGE_FLAGS[key] || key.split('-').pop() || 'gb';
};
const FREQ_LABELS = { 1: 'Siempre', 2: 'Cada hora', 3: 'Diaria', 4: 'Semanal', 5: 'Mensual', 6: 'Anual', 7: 'Irregular' };

const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
let podLocale = () => 'es';
const fmtN = value => Number(value || 0).toLocaleString(podLocale());
const categoryLabel = value => CATEGORY_LABELS[value] || String(value || '').replace(/\b\w/g, char => char.toUpperCase());
const htmlToText = value => {
  const source = String(value || '').trim();
  if (!source) return '';
  try {
    return new DOMParser().parseFromString(source, 'text/html').body.textContent.replace(/\s+/g, ' ').trim();
  } catch {
    return source.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  }
};
const fmtDuration = seconds => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};
const fmtDate = value => {
  const date = new Date((Number(value) || 0) * 1000);
  if (!value || Number.isNaN(date.getTime())) return '—';
  try { return date.toLocaleDateString(podLocale(), { year: 'numeric', month: 'short', day: 'numeric' }); } catch { return date.toISOString().slice(0, 10); }
};
const initialOf = title => (String(title || '').match(/[\p{L}\p{N}]/u) || ['🎙'])[0].toUpperCase();
const isDesktop = () => matchMedia('(min-width:1024px)').matches;
const useScrollMode = () => matchMedia('(max-width:1023px), (pointer: coarse)').matches;

export function installPodcasts(deps = {}) {
  if (deps.locale) podLocale = deps.locale;
  const tr = (text, ...args) => {
    try { return deps.tr ? deps.tr(text, ...args) : text; } catch { return text; }
  };
  const mem = new Map();
  const pending = new Map();
  const decodedCache = new WeakMap();
  const P = {
    open: false, manifest: null, categories: [], languages: [], catLabels: new Map(), langLabels: new Map(),
    tab: 'home', returnTab: 'home', part: null, partition: null, items: [], filtered: [], rendered: 0,
    loading: false, error: '', query: '', favOnly: false, sort: 'popular', catFilter: '', langFilter: '',
    hideExplicit: LS.get('pod:noexplicit', false) === true, limit: PAGE_SIZE, queue: [],
    current: null, playerOpen: false, playing: false, loadingAudio: false, seeking: false, historyMark: null,
    muted: LS.get('pod:muted', false) === true, volume: clamp(Math.round(Number(LS.get('pod:vol', 80)) || 0), 0, 100),
    partitionToken: 0, prefetched: false, infoItem: null, favIds: new Set(), manifestPromise: null,
    bootPromise: null, bootGen: 0, searchTimer: 0, audioErrorShown: false, page: 1, pageLoading: false,
    search: { active: false, query: '', terms: [], token: 0, loading: false, error: '', results: [], scanned: 0, candidates: 0, done: false, capped: false },
    searchBuckets: new Map(), searchPending: new Map(), searchProgressAt: 0,
    allNextChunk: 0, allChunks: 0, allChunkSize: 1000, allTotal: 0, allExhausted: false, allLoading: false, allPrefetchedChunk: -1,
    episodes: null, feedMem: new Map(), langCarSig: '',
    downloads: new Map(), dlBusy: new Map(), dlUrls: new Map(), downloadsReady: null, downloadsGen: 0,
  };
  try { P.favIds = new Set((LS.get('pod:favs', []) || []).filter(raw => raw && raw.i != null).map(raw => String(raw.i))); } catch {}

  /* ---------- Audio ---------- */
  let audio = $('#podAudio');
  if (!audio) {
    audio = document.createElement('audio');
    audio.id = 'podAudio';
    audio.preload = 'none';
    $('#podcasts')?.appendChild(audio);
  }
  audio.volume = P.volume / 100;
  audio.muted = P.muted;
  const LONG_AUDIO = 900;
  const POS_KEY = 'pod:pos';
  const LAST_KEY = 'pod:last';
  let activeSourceId = null, activeResumeTime = 0, lastProgressAt = 0;

  /* ---------- Progreso de audios largos y última reproducción ---------- */
  function itemKey(item) {
    if (!item || item.id == null) return '';
    return item.podcastId ? `e:${item.podcastId}:${item.id}` : `p:${item.id}`;
  }
  function readPositions() {
    const value = LS.get(POS_KEY, {});
    return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  }
  function savedPosition(item, duration = 0) {
    const key = itemKey(item);
    if (!key) return 0;
    const entry = readPositions()[key];
    if (!entry || !Number.isFinite(Number(entry.t))) return 0;
    const total = Number(duration) > 0 ? Number(duration) : Number(entry.d) || 0;
    if (!(total > LONG_AUDIO)) return 0;
    const time = Number(entry.t);
    if (!(time > 0) || time >= total - 3) return 0;
    return time;
  }
  function saveProgress(force = false) {
    if (!P.current || !audio) return;
    const item = P.current;
    if (activeSourceId !== item.id) return;
    const now = Date.now();
    if (!force && now - lastProgressAt < 4000) return;
    lastProgressAt = now;
    const duration = currentDuration();
    if (!(duration > 0)) return;
    const positions = readPositions();
    const key = itemKey(item);
    if (!key) return;
    const time = Math.max(0, Number(audio.currentTime) || 0);
    if (activeResumeTime > 0 && time < activeResumeTime - 1.5) return;
    if (duration > LONG_AUDIO && time >= 5 && time < duration - 3) {
      positions[key] = { t: Math.round(time), d: Math.round(duration), updated: now };
    } else if (positions[key]) {
      delete positions[key];
    } else return;
    const keys = Object.keys(positions);
    if (keys.length > 200) {
      keys.sort((a, b) => (Number(positions[a]?.updated) || 0) - (Number(positions[b]?.updated) || 0));
      keys.slice(0, keys.length - 200).forEach(k => delete positions[k]);
    }
    LS.set(POS_KEY, positions);
  }
  function clearPosition(item) {
    const key = itemKey(item);
    if (!key) return;
    const positions = readPositions();
    if (!positions[key]) return;
    delete positions[key];
    LS.set(POS_KEY, positions);
  }
  function snapshotItem(item) {
    if (!item || typeof item !== 'object' || item.id == null || !cleanUrl(item.audio)) return null;
    const podcast = item.podcastItem && typeof item.podcastItem === 'object' ? {
      id: item.podcastItem.id, title: item.podcastItem.title, image: item.podcastItem.image,
      author: item.podcastItem.author, link: item.podcastItem.link, feed: item.podcastItem.feed,
    } : null;
    const copy = { ...item };
    delete copy.raw;
    delete copy.episodesList;
    if (podcast) copy.podcastItem = podcast;
    return copy;
  }
  function readLastSession() {
    const raw = LS.get(LAST_KEY, null);
    if (!raw || typeof raw !== 'object' || raw.closed) return null;
    const item = snapshotItem(raw.item);
    if (!item) return null;
    const queue = Array.isArray(raw.queue) ? raw.queue.map(snapshotItem).filter(Boolean).slice(0, 100) : [];
    if (!queue.some(row => row.id === item.id)) queue.unshift(item);
    return {
      item, queue, playing: raw.playing === true, playerOpen: raw.playerOpen !== false,
      t: Math.max(0, Number(raw.t) || 0), updated: Number(raw.updated) || 0,
    };
  }
  function persistCurrentState(force = false) {
    if (!P.current) return;
    const now = Date.now();
    if (!force && now - lastProgressAt < 4000) return;
    lastProgressAt = now;
    saveProgress(true);
    const item = snapshotItem(P.current);
    if (!item) return;
    const queue = P.queue.map(snapshotItem).filter(Boolean).slice(0, 100);
    if (!queue.some(row => row.id === item.id)) queue.unshift(item);
    let time = activeSourceId === item.id ? Math.max(0, Number(audio?.currentTime) || 0) : savedPosition(item);
    if (activeSourceId === item.id && activeResumeTime > 0 && time < activeResumeTime - 1.5) time = activeResumeTime;
    const duration = activeSourceId === item.id ? currentDuration() : Number(item.duration) || 0;
    LS.set(LAST_KEY, {
      item, queue, playing: isPlayingNow(), playerOpen: !!P.playerOpen,
      t: Math.round(time), d: Math.round(duration || 0), updated: now,
    });
  }
  function clearLastSession() {
    LS.set(LAST_KEY, null);
  }
  function restoreLastSession(last) {
    if (!P.open || !last?.item || P.current) return false;
    P.current = null; P.playerOpen = false;
    playItem(last.item, { queue: last.queue, autoplay: last.playing, startAt: last.t, restoring: true });
    return !!P.current;
  }
  function resumeLastSession() {
    const last = readLastSession();
    if (!last || !last.playing) return false;
    if (P.open) return restoreLastSession(last);
    open().then(() => { if (P.open && !P.current) restoreLastSession(last); }).catch(() => {});
    return true;
  }
  window.__miRadioPodcastResume = () => {
    if (P.open && P.current) {
      if (POD_SLEEP.active) startPodcastSleepTicker();
      return;
    }
    resumeLastSession();
  };

  /* Temporizador de apagado propio de Podcasts */
  let podSleepTotal = 0, podSleepTicker = 0, podSleepFactor = 1, podSleepActive = false;
  function nativePodcastSleep(until) {
    try {
      const bridge = window.AndroidRadio;
      if (!bridge) return;
      if (until > 0 && typeof bridge.scheduleSleep === 'function') bridge.scheduleSleep(Number(until), 'pod');
      else if (until <= 0 && typeof bridge.cancelSleep === 'function') bridge.cancelSleep('pod');
    } catch {}
  }
  function expirePodcastSleep({ showToast = true } = {}) {
    const wasActive = !!(podSleepActive || POD_SLEEP.active || (Number(LS.get('podSleepUntil', 0)) || 0) > 0);
    try { POD_SLEEP.cancel(); } catch {}
    LS.set('podSleepUntil', 0); LS.set('podSleepTotal', 0); podSleepTotal = 0;
    nativePodcastSleep(0);
    clearInterval(podSleepTicker); podSleepTicker = 0;
    podSleepFactor = 0; applyPodcastVolume();
    try { audio.pause(); } catch {}
    P.playing = false; P.loadingAudio = false;
    podSleepFactor = 1; applyPodcastVolume();
    podSleepActive = false;
    if (P.current) persistCurrentState(true);
    markPlaying(); syncPlayerUI();
    if (wasActive && showToast) deps.toast?.('🌙 Temporizador: podcast pausado', 5000);
    return true;
  }
  function applyPodcastVolume() {
    if (audio) audio.volume = clamp((P.volume / 100) * podSleepFactor, 0, 1);
  }
  function stopPodcastSleepFade(restore = true) {
    clearInterval(podSleepTicker); podSleepTicker = 0;
    if (restore) { podSleepFactor = 1; applyPodcastVolume(); }
  }
  function startPodcastSleepTicker() {
    clearInterval(podSleepTicker);
    if (!POD_SLEEP.active) return;
    podSleepTicker = setInterval(() => {
      if (!POD_SLEEP.active) { stopPodcastSleepFade(false); return; }
      applyPodcastSleepFade(POD_SLEEP.remaining());
    }, 250);
  }
  function applyPodcastSleepFade(remaining) {
    podSleepFactor = podSleepTotal > 0 && remaining > 0 ? clamp(remaining / podSleepTotal, 0, 1) : 1;
    applyPodcastVolume();
  }
  const POD_SLEEP = createSleepTimer({
    onExpire: () => expirePodcastSleep({ showToast: true }),
    onChange: ({ remaining }) => {
      const active = remaining > 0;
      const seconds = Math.ceil(remaining / 1000);
      const countdown = active ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0') : '';
      const button = $('#podFullSleep');
      if (button) {
        button.classList.toggle('sleep-on', active);
        button.setAttribute('aria-pressed', String(active));
        button.title = active ? `Apagado automático en ${countdown}` : 'Temporizador de apagado';
        button.setAttribute('aria-label', active ? `Temporizador activo: apagado en ${countdown}` : 'Temporizador de apagado');
      }
      const status = $('#podSleepStatus');
      if (status) status.textContent = active ? `El volumen bajará gradualmente y se pausará en ${countdown}.` : 'Elige cuánto tiempo quieres que siga sonando.';
      const cancel = $('#podSleepCancel');
      if (cancel) cancel.classList.toggle('hidden', !active);
      if (active) applyPodcastSleepFade(remaining); else if (podSleepFactor !== 1) { podSleepFactor = 1; applyPodcastVolume(); }
      if (podSleepActive !== active) { podSleepActive = active; syncPlayerUI(); }
    },
  });
  function schedulePodcastSleep(minutes, custom = false) {
    try {
      if (custom) POD_SLEEP.startCustom(minutes); else POD_SLEEP.start(minutes);
      podSleepTotal = Math.max(1, POD_SLEEP.deadline - Date.now());
      LS.set('podSleepUntil', POD_SLEEP.deadline); LS.set('podSleepTotal', podSleepTotal);
      nativePodcastSleep(POD_SLEEP.deadline);
      applyPodcastSleepFade(POD_SLEEP.remaining()); startPodcastSleepTicker();
      syncPlayerUI();
      deps.closeModals?.();
      deps.toast?.(`🌙 Apagado programado en ${Number(minutes)} minutos`);
    } catch (error) {
      deps.toast?.(error.message || 'Introduce una duración válida', 4500);
      if (custom) $('#podSleepCustomMinutes')?.focus();
    }
  }
  function cancelPodcastSleep({ silent = false } = {}) {
    POD_SLEEP.cancel();
    LS.set('podSleepUntil', 0); LS.set('podSleepTotal', 0);
    nativePodcastSleep(0);
    podSleepTotal = 0; podSleepActive = false;
    stopPodcastSleepFade(true);
    syncPlayerUI();
    if (!silent) deps.toast?.('Temporizador cancelado');
  }

  {
    const savedUntil = Number(LS.get('podSleepUntil', 0)) || 0;
    if (savedUntil > 0) {
      podSleepTotal = Math.max(1, Number(LS.get('podSleepTotal', 0)) || (savedUntil - Date.now()));
      if (POD_SLEEP.restore(savedUntil) > 0) {
        podSleepActive = true;
        nativePodcastSleep(savedUntil);
        applyPodcastSleepFade(POD_SLEEP.remaining());
        startPodcastSleepTicker();
      } else {
        LS.set('podSleepUntil', 0); LS.set('podSleepTotal', 0);
        nativePodcastSleep(0);
        const last = readLastSession();
        if (last && last.playing) LS.set(LAST_KEY, { ...last, playing: false, updated: Date.now() });
        podSleepTotal = 0; podSleepActive = false;
      }
    }
  }
  window.__miRadioPodcastSleepExpired = () => expirePodcastSleep({ showToast: true });

  /* ---------- Datos y caché (DuckDB-Wasm + Parquet + OPFS) ---------- */
  function memSet(key, data) {
    if (mem.has(key)) mem.delete(key);
    mem.set(key, data);
    while (mem.size > MEM_MAX) mem.delete(mem.keys().next().value);
  }
  function memGet(key) {
    if (!mem.has(key)) return null;
    const data = mem.get(key);
    mem.delete(key); mem.set(key, data);
    return data;
  }
  const partCacheKey = id => 'part:' + (P.manifest?.generatedAt || 'v1') + ':' + id;
  function applyManifest(data) {
    P.manifest = data;
    P.categories = [...(data.categories || [])].sort((a, b) => Number(b.count || 0) - Number(a.count || 0));
    P.languages = [...(data.languages || [])].sort((a, b) => Number(b.count || 0) - Number(a.count || 0));
    P.catLabels = new Map(P.categories.map(row => [row.category, categoryLabel(row.category)]));
    P.langLabels = new Map(P.languages.map(row => [row.code, row.label]));
  }
  function findPartition(id) {
    return P.manifest?.partitions?.find(part => part.id === id) || null;
  }
  function findAllPartition() {
    return P.manifest?.partitions?.find(part => part.kind === 'all' || part.id === 'all') || null;
  }
  function invalidateCatalogMemory() {
    try { shelfCache?.clear?.(); } catch {}
    try { quickCache?.clear?.(); quickItems?.clear?.(); } catch {}
  }
  async function fetchManifest(force = false, notify = true) {
    if (P.manifestPromise) return P.manifestPromise;
    P.manifestPromise = (async () => {
      try {
        const data = await PODCAST_CATALOG.manifest({ force });
        if (!data || !Array.isArray(data.partitions)) throw new Error('El catálogo de podcasts no es válido');
        const previous = P.manifest?.generatedAt || '';
        applyManifest(data);
        const changed = !!previous && previous !== data.generatedAt;
        if (changed) { mem.clear(); P.prefetched = false; invalidateCatalogMemory(); }
        if (notify && changed && P.open && P.part) {
          P.part = findPartition(P.part.id) || P.part;
          loadCurrentView({ force: true });
        }
        return data;
      } finally { P.manifestPromise = null; }
    })();
    return P.manifestPromise;
  }
  async function ensureManifest({ force = false } = {}) {
    if (P.manifest && !force) return P.manifest;
    return fetchManifest(force, true);
  }
  async function getPartition(part, force = false) {
    const key = partCacheKey(part.id);
    if (!force) {
      const memory = memGet(key);
      if (memory) return { data: memory, cached: true };
    }
    if (pending.has(key)) return { data: await pending.get(key), cached: false };
    const promise = (async () => {
      let rows = [];
      if (part.kind === 'featured' || part.kind === 'recent') {
        rows = await PODCAST_CATALOG.shelf(part.kind, { limit: 600, force });
      } else if (part.kind === 'category' || part.category) {
        rows = await PODCAST_CATALOG.shelf('cat:' + String(part.category || '').toLowerCase(), { limit: 600, force });
      } else if (part.kind === 'language') {
        const code = String(part.code || part.language || '').toLowerCase();
        rows = await PODCAST_CATALOG.shelf('lang:' + code, { limit: 600, force });
        if (!rows.length) rows = await PODCAST_CATALOG.shelf('recent', { limit: 600, force });
      }
      const data = { items: rows.map(rowToRaw).filter(Boolean) };
      memSet(key, data);
      return data;
    })();
    pending.set(key, promise);
    try { return { data: await promise, cached: false }; } finally { pending.delete(key); }
  }
  function isCategoryChunkPart(part) {
    return !!(part && (part.kind === 'category' || part.category));
  }
  function chunkedPartForCurrent() {
    if (P.tab === 'home' || P.tab === 'all') return findAllPartition();
    if ((P.tab === 'category' || P.tab === 'language') && P.part && Number(P.part.chunks) > 0) return P.part;
    return null;
  }
  function canChunkPart(part) {
    return !!(part && (part.kind === 'all' || isCategoryChunkPart(part) || part.kind === 'language') && Number(part.chunks) > 0);
  }
  function partitionQuery(part) {
    if (!part || part.kind === 'all') return { where: '', params: [], order: 'p DESC, e DESC, d DESC, i' };
    if (part.kind === 'category' || part.category) {
      return { where: 'cat = ?', params: [String(part.category || '').toLowerCase()], order: 'p DESC, e DESC, d DESC, i' };
    }
    return { where: 'l = ?', params: [String(part.code || part.language || '').toLowerCase()], order: 'p DESC, e DESC, d DESC, i' };
  }
  async function getPartitionPage(part, index, force = false) {
    const size = Math.max(1, Number(part?.chunkSize) || 1000);
    const start = Math.max(0, Math.floor(Number(index) || 0)) * size;
    const query = partitionQuery(part);
    const result = await PODCAST_CATALOG.cards({
      where: query.where, params: query.params, order: query.order, limit: size, offset: start, force,
      cacheTag: `page|${part?.id || 'all'}|${query.where}|${query.params.join(',')}|${start}|${size}`,
    });
    return { rows: result.rows, cached: result.cached };
  }
  function scheduleAllPrefetch(index) {
    const part = chunkedPartForCurrent();
    const key = part ? `${part.id}:${index}` : '';
    if (!part || P.allPrefetchedChunk === key) return;
    if (index >= (Number(part.chunks) || 0)) return;
    const conn = navigator.connection || {};
    if (conn.saveData || isDataSaver() || /(^|-)(2g|slow-2g)$/.test(String(conn.effectiveType || ''))) return;
    P.allPrefetchedChunk = key;
    const run = () => { getPartitionPage(part, index).catch(() => { if (P.allPrefetchedChunk === key) P.allPrefetchedChunk = -1; }); };
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 2500 });
    else setTimeout(run, 900);
  }
  function schedulePrefetch() {
    if (P.prefetched) return;
    P.prefetched = true;
    const conn = navigator.connection || {};
    if (conn.saveData || isDataSaver() || /(^|-)2g$/.test(String(conn.effectiveType || ''))) return;
    const run = () => {
      const part = P.manifest?.partitions?.find(row => row.kind === 'recent');
      if (part) getPartition(part).catch(() => {});
    };
    if ('requestIdleCallback' in window) requestIdleCallback(run, { timeout: 3500 });
    else setTimeout(run, 1200);
  }

  /* ---------- Artículos ---------- */
  function rowToRaw(row) {
    if (!row || row.i == null) return null;
    const raw = {
      i: row.i, t: row.t, a: row.a, cover: row.cover ?? row.u ?? row.image ?? '', l: row.l,
      c: Array.isArray(row.c) ? row.c : String(row.c || '').split('|').filter(Boolean),
      e: row.e, p: row.p, d: row.d, o: row.o, x: row.x, n: row.n,
      k: row.k, r: row.r, h: row.h, f: row.f, q: row.q, z: row.z,
    };
    if (row.s != null) raw.s = row.s;
    if (row.g != null) raw.g = row.g;
    if (row.m != null) raw.m = row.m;
    return raw;
  }
  function cardsFromRows(rows) {
    const out = [];
    for (const row of rows || []) {
      const item = decodeItem(rowToRaw(row));
      if (item) out.push(item);
    }
    return out;
  }
  async function enrichItem(item) {
    if (!item) return item;
    const raw = item.raw;
    if (item.detailsLoaded || !raw || ('s' in raw && 'g' in raw && 'm' in raw)) {
      item.detailsLoaded = true;
      return item;
    }
    try {
      const details = await PODCAST_CATALOG.details([item.id]);
      const row = details.get(String(item.id)) || null;
      raw.s = row?.s != null ? String(row.s) : '';
      raw.g = row?.g != null ? String(row.g) : '';
      raw.m = row?.m != null ? String(row.m) : '';
      item.description = raw.s;
      item.guid = raw.g;
      item.itunesId = raw.m;
      item.detailsLoaded = true;
    } catch {}
    return item;
  }
  function decodeItem(raw) {
    if (!raw || typeof raw !== 'object' || raw.i == null) return null;
    const cached = decodedCache.get(raw);
    if (cached) return cached;
    const title = String(raw.t || '').trim() || 'Podcast sin título';
    const cats = Array.isArray(raw.c)
      ? raw.c.filter(Boolean).map(value => String(value).toLowerCase())
      : String(raw.c || '').split('|').filter(Boolean).map(value => String(value).toLowerCase());
    const cover = cleanUrl(raw.cover ?? raw.u ?? raw.image ?? '');
    const item = {
      id: String(raw.i), title, author: String(raw.a || '').trim(), cover, image: cover, lang: String(raw.l || '').trim().toLowerCase(),
      cats, episodes: Number(raw.e) || 0, popularity: Number(raw.p) || 0, newest: Number(raw.d) || 0, oldest: Number(raw.o) || 0,
      audio: cleanUrl(raw.x), duration: Number(raw.n) || 0, description: raw.s || '',
      link: cleanUrl(raw.k), feed: cleanUrl(raw.r), guid: String(raw.g || ''), type: String(raw.h || ''),
      frequency: String(raw.f || ''), explicit: Number(raw.q) === 1 || raw.q === true,
      created: Number(raw.z) || 0, itunesId: String(raw.m || ''), raw,
    };
    let textValue, textSource, searchValue, searchSource;
    Object.defineProperty(item, 'text', {
      enumerable: true,
      get() {
        if (textSource !== raw.s) { textSource = raw.s; textValue = htmlToText(raw.s).slice(0, 700); }
        return textValue;
      },
    });
    Object.defineProperty(item, 'search', {
      enumerable: true,
      get() {
        if (searchSource !== raw.s) {
          searchSource = raw.s;
          searchValue = norm([title, item.author, cats.map(categoryLabel).join(' '), cats.join(' '), item.lang, langLabel(item.lang), item.text].join(' '));
        }
        return searchValue;
      },
    });
    decodedCache.set(raw, item);
    return item;
  }
  function langLabel(code) {
    const key = String(code || '').toLowerCase();
    return P.langLabels.get(key) || key.toUpperCase() || 'Idioma desconocido';
  }
  function readFavRaws() {
    try {
      const rows = LS.get('pod:favs', []);
      return Array.isArray(rows) ? rows.filter(raw => raw && raw.i != null) : [];
    } catch { return []; }
  }
  function readHistory() {
    try {
      const rows = LS.get('pod:hist', []);
      return Array.isArray(rows) ? rows.filter(row => row && row.item && row.item.i != null) : [];
    } catch { return []; }
  }
  function pushHistory(item) {
    if (!item?.raw) return;
    const isEpisode = !!item.podcastId;
    const rows = readHistory().filter(row => {
      if (isEpisode) {
        if (row.episode && row.episode.id != null) return String(row.episode.id) !== String(item.id);
        return String(row.item.i) !== String(item.podcastId);
      }
      return String(row.item.i) !== item.id;
    });
    const row = { at: Date.now(), item: item.raw };
    if (isEpisode) {
      row.episode = {
        id: String(item.id),
        title: item.title || '',
        audio: item.audio || '',
        image: item.image || '',
        link: item.link || '',
        date: Number(item.date) || 0,
        duration: Number(item.duration) || 0,
        description: item.description || '',
      };
    }
    rows.unshift(row);
    LS.set('pod:hist', rows.slice(0, 100));
  }
  function clearHistory() {
    LS.set('pod:hist', []);
    if (P.open && P.tab === 'history') { loadHistoryItems(); populateFilters(); applyFilters(); }
  }
  function removeHistoryEntry(entry) {
    if (!entry?.podcast?.id) return;
    const podId = String(entry.podcast.id);
    const epId = entry.episode?.id != null ? String(entry.episode.id) : '';
    const at = Number(entry.at) || 0;
    const rows = readHistory().filter(row => {
      if (String(row.item.i) !== podId) return true;
      if (at && (Number(row.at) || 0) !== at) return true;
      if (epId) return !(row.episode && String(row.episode.id) === epId);
      return !!row.episode;
    });
    LS.set('pod:hist', rows.slice(0, 100));
    if (P.open && P.tab === 'history') { loadHistoryItems(); populateFilters(); applyFilters(); }
  }
  function isFav(id) { return P.favIds.has(String(id)); }
  function toggleFavorite(item) {
    const target = item?.podcastItem || item;
    if (!target?.raw) return;
    const id = target.id, raw = target.raw;
    const rows = readFavRaws();
    const index = rows.findIndex(row => String(row.i) === id);
    let added;
    if (index >= 0) { rows.splice(index, 1); P.favIds.delete(id); added = false; }
    else { rows.unshift(raw); P.favIds.add(id); added = true; if (rows.length > 1000) rows.length = 1000; }
    LS.set('pod:favs', rows);
    updateFavUI(id, added);
    if (P.tab === 'favorites') { loadFavoritesItems(); populateFilters(); applyFilters(); }
    else if (P.favOnly && P.open) applyFilters();
    if (P.infoItem && P.infoItem.id === id) fillInfo(P.infoItem);
  }
  function updateFavUI(id, on) {
    $$('#podGrid .podCard, #podHome .podCard').forEach(card => {
      if (card.dataset.podId !== id) return;
      const button = card.querySelector('[data-pod-act="fav"]');
      if (button) { button.classList.toggle('fav', on); button.textContent = on ? '★' : '☆'; button.setAttribute('aria-pressed', String(on)); }
    });
    if (P.current && currentPodcastId() === id) syncPlayerUI();
  }

  /* ---------- Vistas ---------- */
  const carousels = new Map();
  function renderCarousel(id, signature, html, onSelect, { scrollOnly = false } = {}) {
    const mount = $('#' + id); if (!mount) return;
    const existing = carousels.get(id);
    if (existing && existing.signature === signature) { existing.onSelect = onSelect; return; }
    existing?.embla?.destroy();
    const prev = scrollOnly ? '' : '<button type="button" class="podCarNav" data-pod-car-dir="prev" aria-label="Anterior">‹</button>';
    const next = scrollOnly ? '' : '<button type="button" class="podCarNav" data-pod-car-dir="next" aria-label="Siguiente">›</button>';
    mount.innerHTML = `<div class="podCarRow">${prev}<div class="podCarView"><div class="podCarTrack">${html}</div></div>${next}</div>`;
    const entry = { embla: null, signature, onSelect };
    carousels.set(id, entry);
    if (scrollOnly) {
      const view = mount.querySelector('.podCarView');
      mount.onwheel = event => {
        if (event.ctrlKey) return;
        const unit = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? view.clientWidth : 1;
        const delta = (Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY) * unit;
        if (!delta) return;
        const max = view.scrollWidth - view.clientWidth;
        if (max <= 1) return;
        if (delta > 0 ? view.scrollLeft >= max - 1 : view.scrollLeft <= 1) return;
        event.preventDefault();
        view.scrollBy({ left: delta, behavior: 'smooth' });
      };
      mount.onclick = event => {
        const item = event.target.closest('[data-car-val]');
        if (item) entry.onSelect?.(item.dataset.carVal || '');
      };
      return;
    }
    const view = mount.querySelector('.podCarView');
    const embla = EmblaCarousel(view, { align: 'start', containScroll: 'trimSnaps', dragFree: true, draggable: matchMedia('(any-pointer: coarse)').matches });
    entry.embla = embla;
    const syncNav = () => {
      const prevBtn = mount.querySelector('[data-pod-car-dir="prev"]');
      const nextBtn = mount.querySelector('[data-pod-car-dir="next"]');
      if (prevBtn) prevBtn.disabled = !embla.canScrollPrev();
      if (nextBtn) nextBtn.disabled = !embla.canScrollNext();
    };
    embla.on('select', syncNav).on('reInit', syncNav).on('scroll', syncNav);
    syncNav();
    mount.onclick = event => {
      const nav = event.target.closest('[data-pod-car-dir]');
      if (nav) { if (nav.dataset.podCarDir === 'prev') embla.scrollPrev(); else embla.scrollNext(); return; }
      const item = event.target.closest('[data-car-val]');
      if (item && embla.clickAllowed?.() !== false) entry.onSelect?.(item.dataset.carVal || '');
    };
  }
  const HOME_GENRE_SHELVES = [
    ['comedy', 'Comedia', '😂'],
    ['true crime', 'True crime', '🕵️'],
    ['news', 'Noticias', '📰'],
    ['politics', 'Política', '🗳️'],
    ['sports', 'Deportes', '🏅'],
    ['history', 'Historia', '🏛️'],
    ['self improvement', 'Crecimiento personal', '🌱'],
  ];
  const HOME_LANGUAGE_SHELVES = [
    ['en', 'Inglés', 'Aprender inglés'],
    ['es', 'Español', 'Aprender español'],
    ['fr', 'Francés', 'Aprender francés'],
    ['pt-br', 'Portugués (Brasil)', 'Aprender portugués (Brasil)'],
    ['ja', 'Japonés', 'Aprender japonés'],
    ['de', 'Alemán', 'Aprender alemán'],
    ['zh-cn', 'Chino simplificado', 'Aprender chino'],
  ];
  const homeShelfItems = new Map();
  let homeShelfToken = 0;
  const shelfCache = new Map();
  const cachedShelf = (key, loader) => {
    if (!shelfCache.has(key)) {
      const promise = loader().catch(() => { shelfCache.delete(key); return []; });
      shelfCache.set(key, promise);
    }
    return shelfCache.get(key);
  };
  function shelfCardHtml(item, badgeHtml) {
    const isCurrent = !!P.current && currentPodcastId() === item.id;
    const playingNow = isCurrent && audio && !audio.paused && !audio.ended;
    const loadingNow = isCurrent && P.loadingAudio && !playingNow;
    const fav = isFav(item.id), h = hash(item.title) % 360;
    const subParts = [item.author, item.cats.slice(0, 2).map(categoryLabel).join(', ')].filter(Boolean);
    const sub = subParts.join(' · ') || 'Podcast';
    const imageUrl = qualityImageUrl(item.image, 'podcast');
    const image = imageUrl ? `<img class="podArt" src="${esc(imageUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
    return `<div class="card podCard podShelfCard${playingNow ? ' playing' : ''}" data-pod-id="${esc(item.id)}" data-pod-title="${esc(item.title)}" role="group" aria-label="${esc(item.title)}">
      <div class="cover" style="--h:${h}"><span>${esc(initialOf(item.title))}</span>${image}<div class="eq"><i></i><i></i><i></i></div></div>
      <div class="cname" title="${esc(item.title)}"><span class="podShelfBadge" aria-hidden="true">${badgeHtml}</span><span class="podShelfTitle">${esc(item.title)}</span></div>
      <div class="csub" title="${esc(sub)}">${esc(sub)}</div>
      <div class="cbtns">
        <button type="button" class="ib" data-pod-act="play" title="${playingNow ? 'Pausar' : 'Reproducir'}" aria-label="${playingNow ? 'Pausar' : 'Reproducir'} ${esc(item.title)}">${loadingNow ? '⏳' : playingNow ? '⏸' : '▶'}</button>
        <button type="button" class="ib${fav ? ' fav' : ''}" data-pod-act="fav" title="Favorito" aria-label="Favorito ${esc(item.title)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
        <button type="button" class="ib" data-pod-act="episodes" title="Episodios" aria-label="Episodios de ${esc(item.title)}">🎧</button>
        <button type="button" class="ib" data-pod-act="info" title="Más información" aria-label="Más información sobre ${esc(item.title)}">⋯</button>
      </div>
    </div>`;
  }
  async function renderHomeCarousels() {
    const home = $('#podHome');
    if (!home || !P.manifest) return;
    const token = ++homeShelfToken;
    const countryCode = String(deps.countryInfo?.()?.code || '').toUpperCase();
    const countryName = String(deps.countryInfo?.()?.name || '');
    const shelves = [];
    if (countryCode) {
      const items = await cachedShelf('country:' + countryCode, () => countryTop(countryCode, 10));
      shelves.push({
        id: 'podShelfCountry', see: 'country', seeKey: countryCode, seeLabel: countryName,
        title: `Popular en ${countryName || countryCode}`,
        icon: `<span class="fi fi-${esc(String(countryCode).toLowerCase()) === 'uk' ? 'gb' : esc(String(countryCode).toLowerCase())}"></span>`,
        badge: `<span class="fi fi-${esc(String(countryCode).toLowerCase()) === 'uk' ? 'gb' : esc(String(countryCode).toLowerCase())}"></span>`,
        items,
      });
    }
    const genreResults = await Promise.all(HOME_GENRE_SHELVES.map(async ([key, label, icon]) => ({
      id: 'podShelfGenre-' + key.replace(/[^a-z]+/g, '-'), see: 'genre', seeKey: key, seeLabel: label,
      title: key === 'comedy' ? `Tendencias en ${label}` : `${label}`,
      icon: `<span class="podShelfEmoji">${icon}</span>`, badge: `<span class="podShelfEmoji">${icon}</span>`,
      items: await cachedShelf('genre:' + key, () => categoryTop(key, 10)),
    })));
    shelves.push(...genreResults);
    const languageResults = await Promise.all(HOME_LANGUAGE_SHELVES.map(async ([code, label, title]) => ({
      id: 'podShelfLang-' + code.replace(/[^a-z]+/g, '-'), see: 'language', seeKey: code, seeLabel: label,
      title, icon: `<span class="fi fi-${esc(languageFlagCode(code))}"></span>`,
      badge: `<span class="fi fi-${esc(languageFlagCode(code))}"></span>`,
      items: await cachedShelf('learn:' + code, () => learningTop(code, 20)),
    })));
    shelves.push(...languageResults);
    if (token !== homeShelfToken) return;
    homeShelfItems.clear();
    for (const shelf of shelves) for (const item of shelf.items) homeShelfItems.set(String(item.id), item);
    const visible = shelves.filter(shelf => shelf.items.length);
    if (!visible.length) { home.hidden = true; home.innerHTML = ''; return; }
    for (const [id, entry] of carousels) {
      if (id.startsWith('podShelf')) { entry.embla?.destroy?.(); carousels.delete(id); }
    }
    home.hidden = false;
    home.innerHTML = visible.map(shelf => `<section class="podShelfBlock" data-pod-shelf="${esc(shelf.id)}">
      <div class="podCarHead">
        <h3><span class="carouselTitleIcon" aria-hidden="true">${shelf.icon}</span><span>${esc(shelf.title)}</span></h3>
        <button type="button" class="podCarSeeAll" data-pod-see="${esc(shelf.see)}" data-pod-see-key="${esc(shelf.seeKey || '')}" data-pod-see-label="${esc(shelf.seeLabel || '')}" aria-label="Ver todo: ${esc(shelf.title)}">Ver todo</button>
      </div>
      <div id="${esc(shelf.id)}" class="podCarouselMount podShelfMount"></div>
    </section>`).join('');
    for (const shelf of visible) {
      const sig = 'shelf:' + shelf.title + ':' + shelf.items.map(item => item.id).join('|');
      renderCarousel(shelf.id, sig, shelf.items.map(item => `<div class="podShelfSlide">${shelfCardHtml(item, shelf.badge)}</div>`).join(''), null);
    }
  }
  const CAROUSEL_TABS = new Set(['home']);
  function carouselsVisible() {
    return !P.search.active && CAROUSEL_TABS.has(P.tab);
  }
  function syncCarousels() {
    const carouselEl = $('#podHome');
    const listWrap = $('#podListWrap');
    const visible = carouselsVisible();
    if (carouselEl) carouselEl.hidden = !visible;
    if (listWrap) listWrap.hidden = visible;
    if (visible) renderHomeCarousels();
  }
  function showListMode() {
    const listWrap = $('#podListWrap'); if (listWrap) listWrap.hidden = false;
    syncCarousels();
  }
  function updateChrome() {
    const labels = { home: 'Podcasts', featured: 'Populares', recent: 'Recientes', favorites: 'Favoritos', history: 'Historial' };
    let subtitle = labels[P.tab] || 'Podcasts';
    if (P.tab === 'category' || P.tab === 'language') subtitle = P.part ? partitionLabel(P.part) : subtitle;
    if (P.search.active) subtitle = 'Búsqueda';
    const sub = $('#podSubtitle'); if (sub) sub.textContent = P.tab === 'home' && !P.search.active ? 'Podcasts' : `Podcasts · ${subtitle}`;
    syncCarousels();
  }
  function partitionLabel(part) {
    if (!part) return '';
    if (part.kind === 'category' || part.category) return categoryLabel(part.category || part.label);
    if (part.kind === 'language' || part.language) return part.label || langLabel(part.language);
    return part.label || part.id;
  }
  function populateFilters() {}
  function defaultSort(tab) {
    return tab === 'recent' || tab === 'history' ? 'recent' : 'popular';
  }
  function resetFilters() {
    P.query = ''; P.catFilter = ''; P.langFilter = ''; P.limit = PAGE_SIZE; P.rendered = 0; P.error = '';
    P.page = 1; P.pageLoading = false;
    const q = $('#podQ'); if (q) q.value = '';
    const sort = $('#podSort'); P.sort = defaultSort(P.tab); if (sort) sort.value = P.sort;
    const favOnly = $('#podFavOnly'); if (favOnly) favOnly.checked = P.favOnly;
  }
  function loadFavoritesItems() {
    P.items = readFavRaws().map(decodeItem).filter(Boolean);
    P.loading = false; P.error = ''; P.partition = null;
  }
  function loadHistoryItems() {
    const seen = new Set();
    const items = [];
    for (const row of readHistory()) {
      const item = decodeItem(row.item);
      if (!item) continue;
      const id = String(item.id);
      if (seen.has(id)) continue;
      seen.add(id);
      const entry = { ...item, _playedAt: Number(row.at) || 0 };
      if (row.episode) entry._episode = row.episode;
      items.push(entry);
    }
    P.items = items;
    P.loading = false; P.error = ''; P.partition = null;
  }
  function sortItems(list, sort) {
    if (sort === 'recent') return list.sort((a, b) => (Number(b._playedAt) || b.newest || 0) - (Number(a._playedAt) || a.newest || 0));
    if (sort === 'episodes') return list.sort((a, b) => (b.episodes - a.episodes) || (b.popularity - a.popularity) || (b.newest - a.newest));
    if (sort === 'az') return list.sort((a, b) => a.title.localeCompare(b.title, podLocale(), { sensitivity: 'base' }));
    return list.sort((a, b) => (b.popularity - a.popularity) || (b.episodes - a.episodes) || (b.newest - a.newest));
  }
  function hasActiveFilters() {
    return !!(P.query || P.catFilter || P.langFilter || P.hideExplicit || P.favOnly);
  }
  function computeFiltered() {
    let list;
    if (P.favOnly && !P.search.active) list = readFavRaws().map(decodeItem).filter(Boolean);
    else list = P.search.active ? P.search.results : P.items;
    if (P.favOnly && P.search.active) list = list.filter(item => isFav(item.id));
    if (P.hideExplicit) list = list.filter(item => !item.explicit);
    if (P.catFilter) list = list.filter(item => item.cats.includes(P.catFilter));
    if (P.langFilter) list = list.filter(item => item.lang === P.langFilter);
    if (!P.search.active) {
      const terms = searchTermsOf(P.query);
      if (terms.length) list = list.filter(item => matchSearchTerms(item.search, terms));
    }
    P.filtered = sortItems(list.slice(), P.sort);
  }
  function applyFilters({ keepLimit = false, keepPage = false } = {}) {
    if (!keepPage) P.page = 1;
    if (!keepLimit) { P.limit = PAGE_SIZE; P.rendered = 0; }
    computeFiltered();
    renderCount();
    renderGrid();
  }
  function renderCount() {
    const el = $('#podCount'); if (!el) return;
    if (!P.search.active && (P.tab === 'categories' || P.tab === 'languages')) return;
    const filtered = P.filtered.length;
    if (P.search.active) {
      const unit = filtered === 1 ? 'resultado' : 'resultados';
      if (P.search.loading && !filtered) el.textContent = 'Buscando…';
      else el.textContent = `${fmtN(filtered)} ${unit}`;
      return;
    }
    const total = P.items.length;
    const unit = filtered === 1 ? 'podcast' : 'podcasts';
    if (chunkedPartForCurrent() && P.allTotal) {
      if (filtered !== total || hasActiveFilters()) el.textContent = `${fmtN(filtered)} de ${fmtN(P.allTotal)} ${unit}`;
      else el.textContent = `${fmtN(total)} de ${fmtN(P.allTotal)} ${unit}`;
      return;
    }
    el.textContent = total && filtered !== total ? `${fmtN(filtered)} de ${fmtN(total)} ${unit}` : `${fmtN(filtered)} ${unit}`;
  }
  function cardHtml(item, eager = false) {
    const isCurrent = !!P.current && currentPodcastId() === item.id;
    const playingNow = isCurrent && audio && !audio.paused && !audio.ended;
    const loadingNow = isCurrent && P.loadingAudio && !playingNow;
    const fav = isFav(item.id), h = hash(item.title) % 360;
    const subParts = [item.author, item.cats.slice(0, 2).map(categoryLabel).join(', '), item.episodes ? `${fmtN(item.episodes)} episodios` : ''].filter(Boolean);
    const sub = subParts.join(' · ') || 'Podcast';
    const imageUrl = qualityImageUrl(item.image, 'podcast');
    const image = imageUrl ? `<img class="podArt" src="${esc(imageUrl)}" alt="" loading="${eager ? 'eager' : 'lazy'}" decoding="async" referrerpolicy="no-referrer">` : '';
    return `<div class="card podCard${playingNow ? ' playing' : ''}" data-pod-id="${esc(item.id)}" data-pod-title="${esc(item.title)}" role="group" aria-label="${esc(item.title)}">
      <div class="cover" style="--h:${h}"><span>${esc(initialOf(item.title))}</span>${image}<div class="eq"><i></i><i></i><i></i></div></div>
      <div class="cname" title="${esc(item.title)}">${esc(item.title)}</div>
      <div class="csub" title="${esc(sub)}">${esc(sub)}</div>
      <div class="cbtns">
        <button type="button" class="ib" data-pod-act="play" title="${playingNow ? 'Pausar' : 'Reproducir'}" aria-label="${playingNow ? 'Pausar' : 'Reproducir'} ${esc(item.title)}">${loadingNow ? '⏳' : playingNow ? '⏸' : '▶'}</button>
        <button type="button" class="ib${fav ? ' fav' : ''}" data-pod-act="fav" title="Favorito" aria-label="Favorito ${esc(item.title)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
        <button type="button" class="ib" data-pod-act="episodes" title="Episodios" aria-label="Episodios de ${esc(item.title)}">🎧</button>
        <button type="button" class="ib" data-pod-act="info" title="Más información" aria-label="Más información sobre ${esc(item.title)}">⋯</button>
      </div>
    </div>`;
  }
  function totalPages() {
    if (!P.search.active && (P.tab === 'categories' || P.tab === 'languages')) return 1;
    if (chunkedPartForCurrent() && !P.search.active && !hasActiveFilters()) {
      const total = Number(P.allTotal || 0) || P.items.length;
      return Math.max(1, Math.ceil(total / PAGE_SIZE));
    }
    return Math.max(1, Math.ceil(P.filtered.length / PAGE_SIZE));
  }
  function canLoadMoreForNext() {
    return !!chunkedPartForCurrent() && !P.search.active && hasActiveFilters() && !P.allExhausted && !P.favOnly;
  }
  function updateMore() {
    const more = $('#podMore'); if (!more) return;
    const stream = !!chunkedPartForCurrent() && !(P.favOnly && !P.search.active);
    if (!useScrollMode() || (!P.search.active && (P.tab === 'categories' || P.tab === 'languages')) || P.loading || P.error) { more.innerHTML = ''; return; }
    if (P.search.active) {
      if (P.search.loading) { more.innerHTML = '<button type="button" class="btn" disabled aria-busy="true"><span class="podSpinner podSpinnerSm" aria-hidden="true"></span></button>'; return; }
      const remaining = Math.max(0, P.filtered.length - P.rendered);
      more.innerHTML = remaining ? `<button type="button" class="btn" data-pod-more>Cargar más (${fmtN(remaining)})</button>` : '';
      return;
    }
    if (!P.filtered.length) {
      if (stream && !P.allExhausted) {
        more.innerHTML = P.allLoading || P.pageLoading ? '<button type="button" class="btn" disabled aria-busy="true"><span class="podSpinner podSpinnerSm" aria-hidden="true"></span></button>' : '<button type="button" class="btn" data-pod-more>Cargar más</button>';
        return;
      }
      more.innerHTML = ''; return;
    }
    const remaining = Math.max(0, P.filtered.length - P.rendered);
    if (remaining) { more.innerHTML = `<button type="button" class="btn" data-pod-more>Cargar más (${fmtN(remaining)})</button>`; return; }
    if (stream && !P.allExhausted) {
      more.innerHTML = P.allLoading || P.pageLoading ? '<button type="button" class="btn" disabled aria-busy="true"><span class="podSpinner podSpinnerSm" aria-hidden="true"></span></button>' : '<button type="button" class="btn" data-pod-more>Cargar más</button>';
      return;
    }
    more.innerHTML = '';
  }
  function renderPager() {
    const pager = $('#podPager'); if (!pager) return;
    const stream = !!chunkedPartForCurrent() && !(P.favOnly && !P.search.active);
    if (useScrollMode() || (!P.search.active && (P.tab === 'categories' || P.tab === 'languages')) || P.error || (P.loading && !P.items.length && !P.search.active)) {
      pager.hidden = true; pager.innerHTML = ''; return;
    }
    if (P.search.active && P.search.loading && !P.filtered.length) {
      pager.hidden = true; pager.innerHTML = ''; return;
    }
    if (!P.filtered.length && !(stream && !P.search.active && !P.allExhausted)) {
      pager.hidden = true; pager.innerHTML = ''; return;
    }
    const pages = totalPages();
    P.page = clamp(P.page, 1, pages);
    pager.hidden = false;
    const prevDisabled = P.page <= 1 || P.pageLoading;
    const nextDisabled = P.pageLoading || (!(P.page < pages) && !canLoadMoreForNext());
    pager.innerHTML = `<button type="button" class="btn" data-pod-page="prev"${prevDisabled ? ' disabled' : ''}>Anterior</button><span class="podPagerInfo" aria-live="polite">Página ${fmtN(P.page)} de ${fmtN(pages)}</span><button type="button" class="btn" data-pod-page="next"${nextDisabled ? ' disabled' : ''}>Siguiente</button>`;
  }
  function renderGrid(append = false) {
    const grid = $('#podGrid'), empty = $('#podEmpty'), more = $('#podMore');
    if (!grid || !empty) return;
    if (!P.search.active && (P.tab === 'categories' || P.tab === 'languages')) return;
    if (P.loading && !P.items.length && !P.search.active) {
      grid.innerHTML = ''; more.innerHTML = ''; P.rendered = 0;
      empty.hidden = false; empty.className = 'podEmpty';
      empty.innerHTML = '<div class="podSpinner" aria-hidden="true"></div>';
      renderPager();
      return;
    }
    if (P.search.active) {
      if (P.search.error && !P.filtered.length) {
        grid.innerHTML = ''; more.innerHTML = ''; P.rendered = 0;
        empty.hidden = false; empty.className = 'podEmpty';
        const message = P.search.error === 'no-index'
          ? 'El índice de búsqueda de podcasts no está disponible.'
          : 'No se pudo buscar en la base de datos. Comprueba tu conexión e inténtalo de nuevo.';
        empty.innerHTML = `<div class="text-4xl mb-2">🔎</div><div class="font-bold text-lg mb-1">No se pudo completar la búsqueda</div><div class="text-sm text-slate-400 mb-4">${esc(message)}</div><button type="button" class="btn primary" data-pod-search-retry>Reintentar</button>`;
        renderPager();
        return;
      }
      if (P.search.loading && !P.filtered.length) {
        grid.innerHTML = ''; more.innerHTML = ''; P.rendered = 0;
        empty.hidden = false; empty.className = 'podEmpty';
        empty.innerHTML = '<div class="podSpinner" aria-hidden="true"></div><div class="font-bold mb-1">Buscando en toda la base de datos…</div><div class="text-sm text-slate-400">Recorriendo los bloques del catálogo completo.</div>';
        renderPager();
        return;
      }
    }
    if (P.error) {
      grid.innerHTML = ''; more.innerHTML = ''; P.rendered = 0;
      empty.hidden = false; empty.className = 'podEmpty';
      empty.innerHTML = `<div class="text-4xl mb-2">🎙️</div><div class="font-bold text-lg mb-1">No se pudo cargar esta sección</div><div class="text-sm text-slate-400 mb-4">${esc(P.error)}</div><button type="button" class="btn primary" data-pod-retry>Reintentar</button>`;
      renderPager();
      return;
    }
    if (!P.filtered.length) {
      grid.innerHTML = ''; more.innerHTML = ''; P.rendered = 0;
      empty.hidden = false; empty.className = 'podEmpty';
      const isFavs = P.tab === 'favorites', isHist = P.tab === 'history';
      const hasFilters = hasActiveFilters();
      const localEmpty = (isFavs || isHist) && !P.items.length;
      empty.innerHTML = localEmpty
        ? (isFavs
          ? '<div class="text-4xl mb-2">★</div><div class="font-bold text-lg mb-1">Todavía no tienes podcasts favoritos</div><div class="text-sm text-slate-400">Pulsa la estrella de cualquier podcast para guardarlo aquí.</div>'
          : '<div class="text-4xl mb-2">🕘</div><div class="font-bold text-lg mb-1">Aún no has escuchado podcasts</div><div class="text-sm text-slate-400">Los podcasts que reproduzcas aparecerán en este historial.</div>')
        : chunkedPartForCurrent() && !P.search.active && hasFilters && !P.allExhausted && !P.favOnly
            ? `<div class="text-4xl mb-2">🔎</div><div class="font-bold text-lg mb-1">Sin resultados en los podcasts cargados</div><div class="text-sm text-slate-400 mb-4">Carga más bloques para seguir buscando en la base de datos.</div><div class="flex flex-wrap justify-center gap-2"><button type="button" class="btn primary" data-pod-more>Cargar más</button><button type="button" class="btn" data-pod-clear-filters>Limpiar filtros</button></div>`
          : hasFilters
            ? '<div class="text-4xl mb-2">🔎</div><div class="font-bold text-lg mb-1">Sin resultados</div><div class="text-sm text-slate-400 mb-4">Prueba con otra búsqueda o cambia los filtros.</div><button type="button" class="btn" data-pod-clear-filters>Limpiar filtros</button>'
            : '<div class="text-4xl mb-2">🎙️</div><div class="font-bold text-lg mb-1">No hay podcasts disponibles</div><div class="text-sm text-slate-400">Esta sección todavía no contiene podcasts.</div>';
      renderPager();
      return;
    }
    empty.hidden = true;
    if (useScrollMode()) {
      if (append) {
        const from = P.rendered, to = Math.min(P.limit, P.filtered.length);
        if (to > from) grid.insertAdjacentHTML('beforeend', P.filtered.slice(from, to).map(cardHtml).join(''));
        P.rendered = to;
      } else {
        const to = Math.min(P.limit, P.filtered.length);
        grid.innerHTML = P.filtered.slice(0, to).map(cardHtml).join('');
        P.rendered = to;
      }
    } else {
      const pages = Math.max(1, Math.ceil(P.filtered.length / PAGE_SIZE));
      P.page = clamp(P.page, 1, pages);
      const from = (P.page - 1) * PAGE_SIZE, to = Math.min(from + PAGE_SIZE, P.filtered.length);
      grid.innerHTML = P.filtered.slice(from, to).map(cardHtml).join('');
      P.rendered = to;
    }
    renderPager();
    updateMore();
  }
  function renderLoading() {
    P.rendered = 0;
    if (P.tab !== 'categories' && P.tab !== 'languages') {
      const grid = $('#podGrid'), empty = $('#podEmpty'), more = $('#podMore'), pager = $('#podPager');
      if (grid) grid.innerHTML = '';
      if (more) more.innerHTML = '';
      if (pager) { pager.hidden = true; pager.innerHTML = ''; }
      if (empty) {
        empty.hidden = false; empty.className = 'podEmpty';
        empty.innerHTML = '<div class="podSpinner" aria-hidden="true"></div>';
      }
      const count = $('#podCount'); if (count) count.textContent = '';
    }
  }
  function renderPartHead() { updateChrome(); }
  function updateStatus(text) {
    const el = $('#podEstado'); if (el) el.textContent = text || '';
    if (text) deps.onStatus?.(text);
  }

  function resetAllState() {
    P.allNextChunk = 0; P.allChunks = 0; P.allTotal = 0; P.allExhausted = false; P.allLoading = false; P.allPrefetchedChunk = -1;
    P.page = 1; P.pageLoading = false;
  }
  async function loadAllView({ force = false } = {}) {
    const token = ++P.partitionToken;
    const part = chunkedPartForCurrent();
    if (!part || !Number(part.chunks)) {
      P.loading = false; P.items = []; P.filtered = [];
      P.error = 'El catálogo no contiene la sección completa de podcasts.';
      updateStatus('Sin conexión'); renderGrid(); return;
    }
    const chunks = Math.max(1, Number(part.chunks) || 1);
    const chunkSize = Math.max(1, Number(part.chunkSize) || 1000);
    P.allChunks = chunks; P.allChunkSize = chunkSize; P.allTotal = Number(part.total) || 0;
    P.allNextChunk = 0; P.allExhausted = false; P.allLoading = false; P.allPrefetchedChunk = -1;
    P.loading = true; P.items = []; P.filtered = []; P.rendered = 0; P.limit = PAGE_SIZE; P.page = 1; P.pageLoading = false; P.error = '';
    renderPartHead(); renderLoading(); updateStatus('');
    try {
      const { rows, cached } = await getPartitionPage(part, 0, force);
      if (token !== P.partitionToken) return;
      const items = cardsFromRows(rows);
      P.items = items; P.allNextChunk = 1; P.allExhausted = P.allNextChunk >= P.allChunks;
      if (!P.allTotal) P.allTotal = P.allExhausted ? items.length : Math.max(items.length, Number(part.total) || 0);
      P.loading = false; P.error = '';
      populateFilters(); updateChrome(); applyFilters();
      updateStatus(cached ? '⚡ En caché' : 'Actualizado');
      if (!P.allExhausted) scheduleAllPrefetch(P.allNextChunk);
    } catch (error) {
      if (token !== P.partitionToken) return;
      P.loading = false; P.items = []; P.filtered = [];
      P.error = 'No se pudo cargar esta sección. Comprueba tu conexión e inténtalo de nuevo.';
      updateStatus('Sin conexión'); renderGrid();
    }
  }
  async function loadNextAllChunk() {
    const part = chunkedPartForCurrent();
    if (!part || P.allLoading || P.allExhausted) return false;
    const token = P.partitionToken;
    P.allLoading = true;
    try {
      const index = P.allNextChunk;
      const { rows } = await getPartitionPage(part, index);
      if (token !== P.partitionToken || chunkedPartForCurrent()?.id !== part.id) return false;
      const items = cardsFromRows(rows);
      P.items = P.items.concat(items);
      P.allNextChunk = index + 1;
      P.allExhausted = P.allNextChunk >= P.allChunks;
      P.allLoading = false;
      populateFilters();
      if (!P.allExhausted) scheduleAllPrefetch(P.allNextChunk);
      return true;
    } catch (error) {
      if (token !== P.partitionToken) return false;
      P.allLoading = false;
      updateStatus('Sin conexión');
      updateMore(); renderPager();
      deps.toast?.('❌ No se pudo cargar esta sección. Comprueba tu conexión e inténtalo de nuevo.', 4500);
      return false;
    }
  }
  async function loadMoreAllDesktop() {
    if (!chunkedPartForCurrent() || P.allLoading || P.pageLoading || P.allExhausted || P.search.active) return;
    P.pageLoading = true; updateMore(); renderPager(); updateStatus('');
    try {
      const ok = await loadNextAllChunk();
      if (!ok || !chunkedPartForCurrent() || P.search.active) return;
      computeFiltered();
      const pages = totalPages();
      if (P.page > pages) P.page = pages;
      renderCount(); renderGrid(); updateStatus('Actualizado');
    } finally {
      P.pageLoading = false;
      if (chunkedPartForCurrent() && !P.search.active) { updateMore(); renderPager(); }
    }
  }
  async function loadNextMobileBatch() {
    if (!useScrollMode() || (!P.search.active && (P.tab === 'categories' || P.tab === 'languages')) || P.loading || P.error) return;
    if (P.search.active) {
      if (P.search.loading) return;
      if (P.rendered < P.filtered.length) {
        P.limit = Math.min(P.filtered.length, P.rendered + PAGE_SIZE);
        renderGrid(true);
      }
      return;
    }
    if (chunkedPartForCurrent()) {
      if (P.allLoading || P.pageLoading) return;
      if (P.rendered < P.filtered.length) {
        P.limit = Math.min(P.filtered.length, P.rendered + PAGE_SIZE);
        renderGrid(true);
        return;
      }
      if (P.allExhausted) return;
      const before = P.rendered;
      P.pageLoading = true; updateMore();
      try {
        const ok = await loadNextAllChunk();
        if (!ok || !chunkedPartForCurrent() || P.search.active) return;
        computeFiltered();
        P.limit = Math.min(P.filtered.length, Math.max(PAGE_SIZE, before + PAGE_SIZE));
        renderCount(); renderGrid(false); updateStatus('');
      } finally {
        P.pageLoading = false;
        if (chunkedPartForCurrent() && !P.search.active) { updateMore(); renderPager(); }
      }
      return;
    }
    if (P.rendered < P.filtered.length) {
      P.limit = Math.min(P.filtered.length, P.rendered + PAGE_SIZE);
      renderGrid(true);
    }
  }
  function scrollPodBodyTop() {
    const body = $('#podBody'); if (body) body.scrollTop = 0;
  }
  async function goToPage(target) {
    if (useScrollMode() || P.pageLoading) return;
    const page = Math.max(1, Math.floor(Number(target) || 1));
    if (P.search.active) {
      P.page = clamp(page, 1, totalPages());
      renderGrid(); scrollPodBodyTop();
      return;
    }
    if (chunkedPartForCurrent()) {
      const filteredMode = hasActiveFilters();
      const need = page * PAGE_SIZE;
      const needItems = filteredMode ? need : Math.min(Number(P.allTotal || Infinity), (page - 1) * PAGE_SIZE + 1);
      const needsMore = filteredMode ? P.filtered.length < need : P.items.length < needItems;
      if (needsMore && !P.allExhausted) {
        P.pageLoading = true; renderPager(); updateMore(); updateStatus('');
        try {
          while (!P.allExhausted && (filteredMode ? P.filtered.length < need : P.items.length < needItems)) {
            const ok = await loadNextAllChunk();
            if (!ok) break;
            computeFiltered();
          }
        } finally {
          P.pageLoading = false;
        }
        if (P.search.active || !chunkedPartForCurrent()) return;
        renderCount(); updateStatus('');
      }
    }
    P.page = clamp(page, 1, totalPages());
    renderGrid();
    scrollPodBodyTop();
  }

  /* ---------- Búsqueda global en toda la base de datos ---------- */
  function pruneSearchResults(force = false) {
    const results = P.search.results;
    if (!results.length) return;
    if (results.length > SEARCH_CAP) {
      sortItems(results, 'popular');
      results.length = SEARCH_CAP;
      P.search.capped = true;
    } else if (force) {
      sortItems(results, 'popular');
    }
  }
  function finishSearch(token) {
    if (token !== P.search.token || !P.search.active) return;
    pruneSearchResults(true);
    P.search.loading = false; P.search.done = true; P.search.error = '';
    computeFiltered();
    const pages = Math.max(1, Math.ceil(P.filtered.length / PAGE_SIZE));
    if (P.page > pages) P.page = pages;
    renderCount(); renderGrid(); renderPager();
    updateStatus(P.search.capped ? 'Mostrando los resultados más populares de la base de datos' : 'Búsqueda completada en toda la base de datos');
  }
  function failSearch(error) {
    if (!P.search.active) return;
    try { console.error('[podcasts] búsqueda fallida', error); } catch {}
    P.search.loading = false; P.search.done = true;
    P.search.error = error?.message === 'no-index' ? 'no-index' : 'load';
    updateStatus('Sin conexión');
    renderCount(); renderGrid(); renderPager();
    deps.toast?.('❌ No se pudo completar la búsqueda en la base de datos', 4500);
  }
  function cancelSearch({ restore = false } = {}) {
    const wasActive = P.search.active;
    P.search.token += 1;
    Object.assign(P.search, { active: false, query: '', terms: [], loading: false, error: '', results: [], scanned: 0, candidates: 0, done: false, capped: false });
    P.searchProgressAt = 0;
    if (!restore || !wasActive) return false;
    P.loading = false; P.error = ''; P.page = 1; P.pageLoading = false; P.limit = PAGE_SIZE; P.rendered = 0;
    showListMode();
    updateChrome();
    if (P.tab === 'favorites' || P.tab === 'history') {
      loadCurrentView();
      return true;
    }
    if (P.items.length) {
      populateFilters(); computeFiltered(); renderCount(); renderGrid(); updateStatus('');
    } else {
      P.loading = true; renderLoading(); loadCurrentView();
    }
    return true;
  }
  async function startGlobalSearch(q, terms) {
    const cleanTerms = (terms && terms.length ? terms : searchTermsOf(q)).slice();
    if (!cleanTerms.length) return;
    P.query = q;
    P.partitionToken += 1;
    P.loading = false; P.error = ''; P.pageLoading = false; P.allLoading = false;
    P.search.token += 1;
    const token = P.search.token;
    Object.assign(P.search, { active: true, query: q, terms: cleanTerms, token, loading: true, error: '', results: [], scanned: 0, candidates: 0, done: false, capped: false });
    P.searchProgressAt = 0;
    P.page = 1; P.limit = PAGE_SIZE; P.rendered = 0; P.filtered = [];
    showListMode();
    updateChrome();
    if (P.manifest) populateFilters();
    renderCount(); renderGrid(); renderPager();
    updateStatus('Buscando en toda la base de datos…');
    try {
      if (!P.manifest) await ensureManifest();
      if (token !== P.search.token) return;
      if (!P.manifest?.search) throw new Error('no-index');
    } catch (error) {
      if (token !== P.search.token) return;
      failSearch(error);
      return;
    }
    populateFilters();
    updateChrome();
    const langFilter = P.langFilter || (P.tab === 'language' && P.part ? String(P.part.code || P.part.language || '') : '');
    const categoryFilter = P.tab === 'category' && P.part ? String(P.part.category || '').toLowerCase() : '';
    try {
      const rows = await PODCAST_CATALOG.searchCards({
        terms: cleanTerms, limit: SEARCH_CAP, lang: langFilter, category: categoryFilter, hideExplicit: P.hideExplicit,
      });
      if (token !== P.search.token || !P.search.active) return;
      P.search.results = cardsFromRows(rows);
      P.search.scanned = rows.length;
      P.search.candidates = rows.length;
      P.search.capped = rows.length >= SEARCH_CAP;
    } catch (error) {
      if (token !== P.search.token) return;
      failSearch(error);
      return;
    }
    if (token !== P.search.token || !P.search.active) return;
    finishSearch(token);
  }
  async function handleSearchInput(value) {
    const q = String(value ?? '').trim();
    const terms = searchTermsOf(q);
    const localOnly = P.tab === 'favorites' || P.tab === 'history';
    const canGlobal = !localOnly && terms.length > 0 && terms.join('').length >= SEARCH_MIN_CHARS;
    if (!canGlobal) {
      const wasActive = P.search.active;
      if (wasActive) cancelSearch({ restore: true });
      P.query = q;
      if (!wasActive) showListMode();
      if (P.tab === 'favorites') loadFavoritesItems();
      else if (P.tab === 'history') loadHistoryItems();
      if (P.manifest) populateFilters();
      applyFilters();
      if (!q) updateStatus('');
      return;
    }
    await startGlobalSearch(q, terms);
  }

  async function loadCurrentView({ force = false } = {}) {
    const token = ++P.partitionToken;
    P.error = ''; P.page = 1; P.pageLoading = false;
    if (P.tab === 'favorites') {
      loadFavoritesItems(); populateFilters(); updateChrome(); applyFilters(); updateStatus('Guardados en este dispositivo'); return;
    }
    if (P.tab === 'history') {
      loadHistoryItems(); populateFilters(); updateChrome(); applyFilters(); updateStatus('Últimos escuchados'); return;
    }
    if (!P.manifest) {
      try { await ensureManifest(); } catch (error) {
        if (token !== P.partitionToken) return;
        P.loading = false; P.items = []; P.filtered = []; P.error = 'No se pudo cargar el catálogo de podcasts. Comprueba tu conexión e inténtalo de nuevo.';
        updateStatus('Sin conexión'); renderGrid(); return;
      }
      if (token !== P.partitionToken) return;
    }
    if (P.tab === 'home') {
      P.loading = false; P.items = []; P.filtered = []; P.error = '';
      showListMode(); updateChrome(); updateStatus('');
      return;
    }
    if ((P.tab === 'category' || P.tab === 'language') && P.part) P.part = findPartition(P.part.id) || P.part;
    if (P.tab === 'all' || ((P.tab === 'category' || P.tab === 'language') && P.part && Number(P.part.chunks) > 0)) { await loadAllView({ force }); return; }
    if (P.tab === 'featured' || P.tab === 'recent') {
      P.part = P.manifest.partitions.find(part => part.id === P.tab || part.kind === P.tab) || P.manifest.partitions.find(part => part.kind === 'featured') || P.manifest.partitions[0];
    } else if (!P.part) {
      P.part = P.manifest.partitions.find(part => part.kind === 'featured') || P.manifest.partitions[0];
    } else P.part = findPartition(P.part.id) || P.part;
    if (!P.part) {
      P.loading = false; P.error = 'El catálogo no contiene secciones de podcasts.'; renderGrid(); return;
    }
    P.loading = true; P.items = []; P.filtered = []; P.rendered = 0; P.limit = PAGE_SIZE;
    renderPartHead(); renderLoading(); updateStatus('');
    try {
      const { data, cached } = await getPartition(P.part, force);
      if (token !== P.partitionToken) return;
      P.partition = data;
      P.items = data.items.map(decodeItem).filter(Boolean);
      P.loading = false;
      populateFilters();
      updateChrome();
      applyFilters();
      updateStatus(cached ? '⚡ En caché' : 'Actualizado');
      schedulePrefetch();
    } catch (error) {
      if (token !== P.partitionToken) return;
      P.loading = false; P.items = []; P.filtered = [];
      P.error = 'No se pudo cargar esta sección. Comprueba tu conexión e inténtalo de nuevo.';
      updateStatus('Sin conexión');
      renderGrid();
    }
  }
  function switchTab(tab) {
    if (tab === 'all') tab = 'home';
    if (!['home', 'featured', 'recent', 'favorites', 'history'].includes(tab)) return;
    cancelSearch();
    P.tab = tab; P.part = null; P.partition = null; P.items = []; P.filtered = []; P.loading = false; P.error = '';
    P.allLoading = false; P.pageLoading = false; P.page = 1;
    P.returnTab = 'home';
    if (tab === 'home') resetAllState();
    resetFilters();
    showListMode();
    updateChrome();
    if (tab === 'favorites') { loadFavoritesItems(); populateFilters(); applyFilters(); updateStatus('Guardados en este dispositivo'); }
    else if (tab === 'history') { loadHistoryItems(); populateFilters(); applyFilters(); updateStatus('Últimos escuchados'); }
    else loadCurrentView();
    const body = $('#podBody'); if (body) body.scrollTop = 0;
  }
  function openPartition(part) {
    if (!part) return;
    cancelSearch();
    const returnTab = 'home';
    const kind = part.kind === 'category' || part.category ? 'category' : 'language';
    const keepLang = kind === 'category' ? String(P.langFilter || '') : String(part.language || '');
    P.tab = kind; P.returnTab = returnTab; P.part = part; P.partition = null; P.items = []; P.filtered = []; P.error = '';
    P.catFilter = kind === 'category' ? String(part.category || '') : '';
    P.langFilter = keepLang;
    P.query = ''; P.limit = PAGE_SIZE; P.rendered = 0; P.page = 1;
    P.loading = false; P.allLoading = false; P.pageLoading = false;
    const q = $('#podQ'); if (q) q.value = '';
    P.sort = defaultSort(kind); const sort = $('#podSort'); if (sort) sort.value = P.sort;
    if (kind === 'category') resetAllState();
    showListMode();
    updateChrome();
    loadCurrentView();
    const body = $('#podBody'); if (body) body.scrollTop = 0;
  }
  function navTo(action) {
    if (action === 'exit') { close(); return; }
    if (action === 'home' || action === 'featured' || action === 'recent' || action === 'all' || action === 'favorites' || action === 'history') switchTab(action);
  }
  async function bootstrap() {
    if (P.bootPromise) return P.bootPromise;
    const gen = ++P.bootGen;
    const run = (async () => {
      try {
        await ensureManifest();
        if (!P.open || gen !== P.bootGen) return;
        if (P.search.active) return;
        if (P.tab === 'favorites') { loadFavoritesItems(); populateFilters(); updateChrome(); applyFilters(); updateStatus('Guardados en este dispositivo'); return; }
        if (P.tab === 'history') { loadHistoryItems(); populateFilters(); updateChrome(); applyFilters(); updateStatus('Últimos escuchados'); return; }
        await loadCurrentView();
      } catch (error) {
        if (!P.open || gen !== P.bootGen) return;
        P.loading = false; P.items = []; P.filtered = []; P.error = 'No se pudo cargar el catálogo de podcasts. Comprueba tu conexión e inténtalo de nuevo.';
        updateStatus('Sin conexión'); updateChrome();
        renderGrid();
      }
    })();
    P.bootPromise = run;
    try { await run; } finally { if (P.bootPromise === run) P.bootPromise = null; }
  }
  function retryCurrent() {
    P.error = '';
    if (P.search.active) { startGlobalSearch(P.search.query, P.search.terms.slice()); return; }
    if (!P.manifest) { bootstrap(); return; }
    if (P.tab === 'favorites' || P.tab === 'history') { loadCurrentView(); return; }
    loadCurrentView({ force: true });
  }

  /* ---------- Utilidades de apertura/cierre ---------- */
  function syncSideUi() {
    const desktop = isDesktop();
    const openSide = desktop && P.open && document.body.classList.contains('side-on');
    const toggle = $('#podNavToggle'); if (toggle) toggle.setAttribute('aria-expanded', String(openSide));
  }
  async function open() {
    if (P.open) return;
    try { await deps.requestConsent?.(); } catch {}
    if (document.querySelector('#experienceDenied:not(.hidden)')) return;
    if (P.open) return;
    deps.closeMenu?.(); deps.closeModals?.();
    try { deps.onEnter?.(); } catch (error) { console.warn(error); }
    P.open = true;
    cancelSearch();
    P.tab = 'home'; P.returnTab = 'home'; P.favOnly = false; P.part = null; P.partition = null; P.items = []; P.filtered = []; P.loading = true; P.error = '';
    P.allLoading = false; P.pageLoading = false; P.page = 1; P.playerOpen = false;
    resetAllState();
    P.queue = []; resetFilters();
    try { P.favIds = new Set(readFavRaws().map(raw => String(raw.i))); } catch {}
    try { sessionStorage.setItem('microapp', 'podcasts'); sessionStorage.removeItem('dsOpen'); } catch {}
    document.body.classList.add('podcast-on');
    if (!isDesktop()) document.body.classList.remove('side-on');
    syncSideUi();
    deps.onOpen?.();
    const explicit = $('#podNoExplicit'), gearExplicit = $('#gearPodNoExplicit');
    if (explicit) explicit.checked = P.hideExplicit;
    if (gearExplicit) gearExplicit.checked = P.hideExplicit;
    showListMode(); updateChrome(); renderLoading(); updateStatus('');
    const body = $('#podBody'); if (body) body.scrollTop = 0;
    const restoreCandidate = readLastSession();
    if (restoreCandidate && !P.current) restoreLastSession(restoreCandidate);
    await bootstrap();
  }
  function close() {
    if (!P.open) return;
    saveProgress(true);
    cancelPodcastSleep({ silent: true });
    stopAudio();
    P.current = null; P.queue = []; clearLastSession(); P.playerOpen = false;
    cancelSearch();
    P.open = false; P.playing = false; P.loadingAudio = false; P.rendered = 0;
    P.partitionToken++;
    P.bootGen++;
    P.bootPromise = null;
    document.body.classList.remove('podcast-on', 'pod-ep-open');
    try { sessionStorage.removeItem('microapp'); } catch {}
    deps.closeModals?.();
    syncPlayerUI();
    syncSideUi();
    deps.onClose?.();
  }

  /* ---------- Episodios (feed RSS/Atom bajo demanda) ---------- */
  const localNameOf = node => String(node?.localName || node?.nodeName || '').toLowerCase().split(':').pop();
  function childElements(node, names) {
    const wanted = new Set(names.map(name => name.toLowerCase()));
    const out = [];
    for (let child = node?.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 1 && wanted.has(localNameOf(child))) out.push(child);
    }
    return out;
  }
  function textOfChild(node, names) {
    const child = childElements(node, names)[0];
    return child ? String(child.textContent || '').trim() : '';
  }
  function parseFeedDuration(value) {
    const raw = String(value || '').trim();
    if (!raw) return 0;
    if (/^\d+(?:[.,]\d+)?$/.test(raw)) return Math.max(0, Math.round(Number(raw.replace(',', '.'))));
    const parts = raw.split(':').map(part => Number(part.trim()));
    if (parts.some(part => !Number.isFinite(part))) return 0;
    if (parts.length === 3) return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
    if (parts.length === 2) return Math.round(parts[0] * 60 + parts[1]);
    return 0;
  }
  function parseFeedDate(value) {
    const raw = String(value || '').trim();
    if (!raw) return 0;
    const time = Date.parse(raw);
    return Number.isFinite(time) ? time : 0;
  }
  function parseFeedEpisodes(xmlText, podcast) {
    const source = String(xmlText || '').trim();
    if (!source) throw new Error('feed');
    let doc;
    try { doc = new DOMParser().parseFromString(source, 'application/xml'); } catch { throw new Error('feed'); }
    const root = doc?.documentElement;
    if (!root || localNameOf(root) === 'parsererror') throw new Error('feed');
    let nodes = Array.from(doc.getElementsByTagName('item') || []);
    if (!nodes.length) nodes = Array.from(doc.getElementsByTagName('entry') || []);
    const episodes = [];
    const seen = new Set();
    nodes.forEach((node, index) => {
      const title = textOfChild(node, ['title']) || 'Episodio sin título';
      let audio = '', link = '';
      for (const enclosure of childElements(node, ['enclosure'])) {
        audio = cleanUrl(enclosure.getAttribute('url') || enclosure.getAttribute('href')) || audio;
        if (audio) break;
      }
      for (const anchor of childElements(node, ['link'])) {
        const rel = String(anchor.getAttribute('rel') || '').toLowerCase();
        const type = String(anchor.getAttribute('type') || '').toLowerCase();
        const href = cleanUrl(anchor.getAttribute('href') || anchor.getAttribute('url') || anchor.textContent);
        if (!audio && href && (rel === 'enclosure' || type.startsWith('audio/'))) audio = href;
        if (!link && href && (!rel || rel === 'alternate')) link = href;
        if (!link && !href) link = cleanUrl(anchor.textContent);
      }
      if (!audio) {
        for (const el of Array.from(node.getElementsByTagName('*') || [])) {
          const name = localNameOf(el);
          if (name !== 'content' && name !== 'enclosure') continue;
          const url = cleanUrl(el.getAttribute('url') || el.getAttribute('href'));
          const type = String(el.getAttribute('type') || '').toLowerCase();
          if (url && (type.startsWith('audio/') || /\.(mp3|m4a|aac|ogg|opus|wav)(\?|#|$)/i.test(url))) { audio = url; break; }
        }
      }
      if (!link) link = cleanUrl(textOfChild(node, ['link']));
      const guid = textOfChild(node, ['guid', 'id']);
      const date = parseFeedDate(textOfChild(node, ['pubdate', 'published', 'updated', 'date']));
      const duration = parseFeedDuration(textOfChild(node, ['duration']));
      const description = htmlToText(textOfChild(node, ['description', 'summary', 'encoded', 'content'])).slice(0, 700);
      let image = '';
      for (const el of childElements(node, ['image'])) {
        image = cleanUrl(el.getAttribute('href') || el.getAttribute('url')) || image;
        if (image) break;
      }
      if (!image && audio) {
        for (const el of Array.from(node.getElementsByTagName('*') || [])) {
          if (localNameOf(el) !== 'image') continue;
          image = cleanUrl(el.getAttribute('href') || el.getAttribute('url')) || '';
          if (image) break;
        }
      }
      let id = `${podcast.id}:${hash([guid, audio, title, date].join('|'))}`;
      if (seen.has(id)) id = `${id}:${index}`;
      seen.add(id);
      episodes.push({
        id, guid: guid || '', title, audio, link: link || podcast.link || '',
        date, duration, description, image: image || podcast.image || '',
      });
    });
    episodes.sort((a, b) => (b.date || 0) - (a.date || 0));
    return episodes;
  }
  async function fetchFeedText(url) {
    const feedUrl = cleanUrl(url);
    if (!feedUrl) throw new Error('no-feed');
    if (deps.fetchText) return await deps.fetchText(feedUrl, { timeout: 15000 });
    const response = await fetch(feedUrl, { headers: { Accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml, */*' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.text();
  }
  async function getPodcastEpisodes(podcast, force = false) {
    if (!podcast?.feed) throw new Error('no-feed');
    const cacheName = `feed-${hash(`${P.manifest?.generatedAt || 'v1'}:${podcast.id}`).toString(36)}.json`;
    if (!force) {
      const memory = P.feedMem.get(podcast.id);
      if (memory) return { episodes: memory, cached: true };
      const cached = await OPFS.getJSON(cacheName, { ttl: FEED_TTL });
      if (cached?.episodes && Date.now() - Number(cached.at || 0) < FEED_TTL) {
        P.feedMem.set(podcast.id, cached.episodes);
        return { episodes: cached.episodes, cached: true };
      }
    }
    const xml = await fetchFeedText(podcast.feed);
    const episodes = parseFeedEpisodes(xml, podcast);
    P.feedMem.set(podcast.id, episodes);
    OPFS.setJSON(cacheName, { at: Date.now(), episodes }).catch(() => {});
    return { episodes, cached: false };
  }
  function saveDownloads() {
    const data = {};
    for (const [id, row] of P.downloads) data[id] = row;
    return IDB.set(DOWNLOADS_KEY, data).catch(() => {});
  }
  function refreshDownloadUi() {
    if (P.episodes) renderEpisodes();
  }
  function loadDownloads() {
    const gen = P.downloadsGen;
    if (!P.downloadsReady) {
      P.downloadsReady = (async () => {
        let raw = null;
        try { raw = await IDB.get(DOWNLOADS_KEY); } catch {}
        if (gen !== P.downloadsGen) return;
        if (raw && typeof raw === 'object') {
          for (const [id, row] of Object.entries(raw)) {
            if (row && row.file) P.downloads.set(String(id), row);
          }
        }
        refreshDownloadUi();
      })().finally(() => { P.downloadsReady = null; });
    }
    return P.downloadsReady;
  }
  function resetDownloads() {
    P.downloadsGen += 1;
    P.downloadsReady = null;
    for (const url of P.dlUrls.values()) { try { URL.revokeObjectURL(url); } catch {} }
    P.dlUrls.clear(); P.dlBusy.clear(); P.downloads.clear();
  }
  async function fetchAudioBlob(url) {
    const clean = cleanUrl(url);
    if (!clean) throw new Error('no-audio');
    if (deps.fetchBinary) return await deps.fetchBinary(clean);
    const response = await fetch(clean);
    if (!response.ok) throw new Error('HTTP ' + response.status);
    return await response.blob();
  }
  function audioExt(url, mime) {
    const type = String(mime || '').toLowerCase();
    if (type.includes('mpeg') || type.includes('mp3')) return 'mp3';
    if (type.includes('mp4') || type.includes('m4a') || type.includes('aac')) return 'm4a';
    if (type.includes('ogg') || type.includes('opus')) return 'ogg';
    const found = (String(url || '').split(/[?#]/)[0].match(/\.([a-z0-9]{2,5})$/i) || [])[1];
    return found && /^(mp3|m4a|aac|ogg|opus|wav)$/i.test(found) ? found.toLowerCase() : 'mp3';
  }
  function downloadFilename(podcast, episode, ext) {
    const clean = value => String(value || '').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim();
    const title = [clean(podcast?.title), clean(episode?.title)].filter(Boolean).join(' - ') || 'episodio';
    return `${title.slice(0, 160)}.${ext}`;
  }
  function saveBlobToDevice(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = filename; link.rel = 'noopener';
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch {} }, 30000);
  }
  async function downloadedUrl(id) {
    if (P.dlUrls.has(id)) return P.dlUrls.get(id);
    const meta = P.downloads.get(id);
    if (!meta?.file) return '';
    const buffer = await OPFS.get(meta.file);
    if (!buffer) return '';
    const url = URL.createObjectURL(new Blob([buffer], { type: meta.mime || 'audio/mpeg' }));
    P.dlUrls.set(id, url);
    return url;
  }
  async function removeDownload(id, { silent = false } = {}) {
    const meta = P.downloads.get(id);
    if (meta?.file) OPFS.del(meta.file).catch(() => {});
    if (P.current && P.current.id === id && P.dlUrls.has(id)) stopAudio();
    const url = P.dlUrls.get(id);
    if (url) { try { URL.revokeObjectURL(url); } catch {} P.dlUrls.delete(id); }
    P.downloads.delete(id);
    await saveDownloads();
    refreshDownloadUi();
    if (!silent) deps.toast?.(tr('Descarga eliminada'), 3000);
  }
  async function downloadEpisode(podcast, episode, action = 'cache') {
    if (!episode?.audio) { deps.toast?.(tr('Este episodio no tiene audio disponible'), 4000); return; }
    const id = episode.id;
    if (action === 'cache' && P.downloads.has(id)) { await removeDownload(id); return; }
    if (P.dlBusy.has(id)) return;
    P.dlBusy.set(id, action);
    refreshDownloadUi();
    try {
      let blob = null;
      if (action === 'device' && P.downloads.has(id)) {
        const meta = P.downloads.get(id);
        const buffer = meta?.file ? await OPFS.get(meta.file).catch(() => null) : null;
        if (buffer) blob = new Blob([buffer], { type: meta.mime || 'audio/mpeg' });
      }
      if (!blob) blob = await fetchAudioBlob(episode.audio);
      const mime = blob.type || 'audio/mpeg';
      const ext = audioExt(episode.audio, mime);
      const filename = downloadFilename(podcast, episode, ext);
      if (action === 'device') {
        saveBlobToDevice(blob, filename);
        deps.toast?.(tr('MP3 descargado al dispositivo'), 3500);
      } else {
        const buffer = await blob.arrayBuffer();
        const file = `dl-${hash(id).toString(36)}.${ext}`;
        const saved = await OPFS.set(file, buffer);
        if (!saved) throw new Error('storage');
        const previous = P.downloads.get(id);
        const oldUrl = P.dlUrls.get(id);
        if (oldUrl) { try { URL.revokeObjectURL(oldUrl); } catch {} P.dlUrls.delete(id); }
        if (previous?.file && previous.file !== file) OPFS.del(previous.file).catch(() => {});
        P.downloads.set(id, {
          id, podcastId: podcast?.id || '', podcastTitle: podcast?.title || '', title: episode.title || '',
          audio: episode.audio || '', file, mime, size: buffer.byteLength || 0, at: Date.now(),
        });
        await saveDownloads();
        deps.toast?.(tr('Episodio descargado para escuchar sin conexión'), 3500);
      }
    } catch (error) {
      console.warn('Podcast download:', error);
      deps.toast?.(tr('No se pudo descargar el episodio. Comprueba tu conexión.'), 4500);
    } finally {
      P.dlBusy.delete(id);
      refreshDownloadUi();
    }
  }
  function episodePlayable(podcast, episode) {
    return {
      id: episode.id, episodeId: episode.id, podcastId: podcast.id, podcastItem: podcast,
      title: episode.title, author: podcast.title, image: episode.image || podcast.image,
      cats: podcast.cats, lang: podcast.lang, explicit: podcast.explicit,
      audio: episode.audio, duration: Number(episode.duration) || 0, link: episode.link || podcast.link,
      feed: podcast.feed, raw: podcast.raw, date: Number(episode.date) || 0, description: episode.description || '',
      itunesId: podcast.itunesId, type: podcast.type, frequency: podcast.frequency,
    };
  }
  function playEpisode(podcast, episode) {
    if (!episode || !episode.audio) { deps.toast?.('Este episodio no tiene audio disponible', 4000); return; }
    const state = P.episodes;
    const list = state && state.podcast.id === podcast.id ? state.episodes : [episode];
    const queue = list.filter(row => row && row.audio).map(row => episodePlayable(podcast, row));
    const item = queue.find(row => row.id === episode.id) || episodePlayable(podcast, episode);
    playItem(item, { queue: queue.length ? queue : [item] });
  }
  function episodeHtml(episode) {
    const playing = !!P.current && P.current.id === episode.id && isPlayingNow();
    const loading = !!P.current && P.current.id === episode.id && P.loadingAudio && !playing;
    const meta = [episode.date ? fmtDate(Math.floor(episode.date / 1000)) : '', episode.duration ? fmtDuration(episode.duration) : ''].filter(Boolean).join(' · ');
    const noAudio = !episode.audio;
    const disabled = noAudio ? ' disabled' : '';
    const label = noAudio ? tr('Este episodio no tiene audio disponible') : `${playing ? tr('Pausar') : tr('Reproducir')} ${episode.title}`;
    const downloaded = P.downloads.has(episode.id);
    const busy = P.dlBusy.get(episode.id) || '';
    const cacheLabel = downloaded ? tr('Eliminar descarga') : tr('Descargar para escuchar sin conexión');
    const deviceLabel = tr('Descargar MP3 al dispositivo');
    const toolsDisabled = noAudio || busy ? ' disabled' : '';
    return `<article class="podEpItem${playing ? ' playing' : ''}${downloaded ? ' downloaded' : ''}" data-ep-id="${esc(episode.id)}" data-ep-title="${esc(episode.title)}">
      <div class="podEpText">
        <strong>${esc(episode.title)}</strong>
        ${meta ? `<small>${esc(meta)}${downloaded ? ` · ${esc(tr('Descargado'))}` : ''}</small>` : (downloaded ? `<small>${esc(tr('Descargado'))}</small>` : '')}
        ${episode.description ? `<p>${esc(episode.description)}</p>` : ''}
      </div>
      <div class="podEpActions">
        <button type="button" class="btn podEpTool${downloaded ? ' done' : ''}" data-pod-ep-act="download" data-ep-id="${esc(episode.id)}" title="${esc(cacheLabel)}" aria-label="${esc(`${cacheLabel}: ${episode.title}`)}" aria-pressed="${downloaded ? 'true' : 'false'}"${toolsDisabled}>${busy === 'cache' ? '⏳' : downloaded ? '✓' : '⬇'}</button>
        <button type="button" class="btn podEpTool" data-pod-ep-act="device" data-ep-id="${esc(episode.id)}" title="${esc(deviceLabel)}" aria-label="${esc(`${deviceLabel}: ${episode.title}`)}"${toolsDisabled}>${busy === 'device' ? '⏳' : '💾'}</button>
      </div>
      <button type="button" class="btn podEpPlay" data-pod-ep-act="play" data-ep-id="${esc(episode.id)}" title="${noAudio ? esc(tr('Este episodio no tiene audio disponible')) : esc(playing ? tr('Pausar') : tr('Reproducir'))}" aria-label="${esc(label)}"${disabled}>${loading ? '⏳' : playing ? '⏸' : '▶'}</button>
    </article>`;
  }
  function visibleEpisodes(state) {
    if (!state) return [];
    const query = norm(String(state.query || '').trim());
    if (!query) return state.episodes;
    return state.episodes.filter(episode => norm(String(episode.title || '')).includes(query));
  }
  function updateEpisodeMore() {
    const state = P.episodes;
    if (!state) return;
    const remaining = Math.max(0, visibleEpisodes(state).length - state.rendered);
    $$('.podEpMore').forEach(more => {
      more.innerHTML = remaining ? `<button type="button" class="btn" data-pod-ep-more>Cargar más (${fmtN(remaining)})</button>` : '';
    });
  }
  function markEpisodePlaying() {
    $$('.podEpList .podEpItem').forEach(row => {
      const id = row.dataset.epId;
      const playing = !!P.current && P.current.id === id && isPlayingNow();
      const loading = !!P.current && P.current.id === id && P.loadingAudio && !playing;
      row.classList.toggle('playing', playing);
      const button = row.querySelector('[data-pod-ep-act="play"]');
      if (!button || button.disabled) return;
      button.textContent = loading ? '⏳' : playing ? '⏸' : '▶';
      button.title = playing ? 'Pausar' : 'Reproducir';
      button.setAttribute('aria-label', `${playing ? 'Pausar' : 'Reproducir'} ${row.dataset.epTitle || 'episodio'}`);
    });
  }
  function renderEpisodes() {
    const state = P.episodes;
    if (!state) return;
    const bodies = [$('#podEpBody'), $('#podFullEpBody')].filter(Boolean);
    if (!bodies.length) return;
    const title = $('#podEpTitle'), sub = $('#podEpSub');
    const panelTitle = $('#podFullEpTitle'), panelSub = $('#podFullEpSub');
    const searchValue = String(state.query || '');
    [$('#podEpSearch'), $('#podFullEpSearch')].forEach(input => {
      if (input && input.value !== searchValue) input.value = searchValue;
    });
    const count = state.loading ? '' : `${fmtN(state.episodes.length)} ${state.episodes.length === 1 ? 'episodio' : 'episodios'}`;
    const subText = [state.podcast.author, count].filter(Boolean).join(' · ') || 'Podcast';
    if (title) title.textContent = state.podcast.title || 'Podcast';
    if (sub) sub.textContent = subText;
    if (panelTitle) panelTitle.textContent = state.podcast.title || 'Episodios';
    if (panelSub) panelSub.textContent = subText;
    if (state.loading) {
      const loading = '<div class="podEmpty"><div class="podSpinner" aria-hidden="true"></div></div>';
      bodies.forEach(body => { body.innerHTML = loading; });
      return;
    }
    if (state.error) {
      const message = state.error === 'no-feed'
        ? 'No se encontró el feed RSS de este podcast.'
        : 'No se pudieron cargar los episodios. Comprueba tu conexión o configura el proxy CORS en Opciones.';
      const html = `<div class="podEmpty"><div class="text-4xl mb-2">🎧</div><div class="font-bold text-lg mb-1">No se pudieron cargar los episodios</div><div class="text-sm text-slate-400 mb-4">${esc(message)}</div>${state.error === 'no-feed' ? '' : '<button type="button" class="btn primary" data-pod-ep-retry>Reintentar</button>'}</div>`;
      bodies.forEach(body => { body.innerHTML = html; });
      return;
    }
    const episodes = visibleEpisodes(state);
    if (!state.episodes.length || !episodes.length) {
      const empty = '<div class="podEmpty"><div class="text-4xl mb-2">🎧</div><div class="font-bold text-lg mb-1">No hay episodios disponibles en este podcast</div></div>';
      bodies.forEach(body => { body.innerHTML = empty; });
      return;
    }
    state.rendered = Math.max(1, Math.min(episodes.length, state.rendered || 40));
    const list = episodes.slice(0, state.rendered);
    const html = `<div class="podEpList">${list.map(episodeHtml).join('')}</div><div class="podMore podEpMore"></div>`;
    bodies.forEach(body => { body.innerHTML = html; });
    updateEpisodeMore();
  }
  async function loadPodcastEpisodes(podcast, force = false) {
    const state = P.episodes;
    if (!state || state.podcast.id !== podcast.id) return;
    state.loading = true; state.error = ''; renderEpisodes();
    try {
      await enrichItem(podcast).catch(() => {});
      const { episodes } = await getPodcastEpisodes(podcast, force);
      if (P.episodes !== state) return;
      state.episodes = episodes; state.rendered = Math.min(episodes.length, 40); state.loading = false; state.error = '';
      renderEpisodes();
    } catch (error) {
      if (P.episodes !== state) return;
      state.loading = false;
      state.error = error?.message === 'no-feed' ? 'no-feed' : 'load';
      renderEpisodes();
    }
  }
  function prepareEpisodes(podcast) {
    if (!podcast) return;
    if (P.episodes && P.episodes.podcast.id === podcast.id) {
      renderEpisodes();
      if (!P.episodes.loading && !P.episodes.episodes.length && !P.episodes.error) loadPodcastEpisodes(podcast, false);
      return;
    }
    P.episodes = { podcast, episodes: [], rendered: 0, loading: true, error: '', query: '', token: (P.episodes?.token || 0) + 1 };
    renderEpisodes();
    loadPodcastEpisodes(podcast, false);
  }
  function openEpisodes(podcast) {
    if (!podcast) return;
    prepareEpisodes(podcast);
    deps.closeModals?.();
    deps.openModal?.('mPodEpisodes');
  }

  /* ---------- Reproductor ---------- */
  function syncPodcastMedia() {
    const item = P.current;
    if (!item) {
      try { if (window.AndroidRadio?.updateMedia) window.AndroidRadio.updateMedia('', '', '', '', false); } catch {}
      if ('mediaSession' in navigator) {
        try { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } catch {}
      }
      return;
    }
    const isEpisode = !!item.podcastId;
    const podcast = item.podcastItem || (isEpisode && P.episodes?.podcast?.id === item.podcastId ? P.episodes.podcast : null);
    const title = isEpisode ? (item.title || podcast?.title || 'Podcast') : (item.title || 'Podcast');
    const artist = isEpisode ? (podcast?.title || item.author || '') : (item.author || '');
    const image = qualityImageUrl(cleanUrl(item.image) || cleanUrl(podcast?.image) || '', 'podcast');
    const absImage = image ? new URL(image, location.href).href : '';
    const playing = isPlayingNow();
    try {
      if (window.AndroidRadio?.updateMedia) window.AndroidRadio.updateMedia(title, artist || 'Podcasts', podcast?.title || 'Podcasts', absImage, playing);
    } catch {}
    if (!('mediaSession' in navigator)) return;
    const artwork = absImage ? [{ src: absImage, sizes: isDataSaver() ? '100x100' : '512x512' }] : [];
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title, artist, album: podcast?.title || 'Podcasts', artwork });
      navigator.mediaSession.playbackState = playing ? 'playing' : 'paused';
    } catch {}
  }
  function bindPodcastMedia() {
    window.__miRadioPodcastAction = action => {
      if (!P.current) return false;
      if (action === 'play') { if (audio?.paused) togglePlay(); return true; }
      if (action === 'pause') { if (audio && !audio.paused) audio.pause(); return true; }
      if (action === 'toggle') { togglePlay(); return true; }
      if (action === 'next') { nextTrack(false); return true; }
      if (action === 'prev') { prevTrack(); return true; }
      if (action === 'stop') { closePodcastPlayer(); return true; }
      return false;
    };
    if (!('mediaSession' in navigator)) return;
    const set = (action, handler) => { try { navigator.mediaSession.setActionHandler(action, handler); } catch {} };
    set('play', () => { if (P.current && audio?.paused) togglePlay(); });
    set('pause', () => { if (P.current && audio && !audio.paused) audio.pause(); });
    set('previoustrack', () => { if (P.current) prevTrack(); });
    set('nexttrack', () => { if (P.current) nextTrack(false); });
    set('stop', () => { if (!P.current) return; closePodcastPlayer(); });
    set('seekto', details => {
      if (!P.current || !audio) return;
      const duration = currentDuration();
      const target = Number(details?.seekTime);
      if (!duration || !Number.isFinite(target)) return;
      try {
        const time = clamp(target, 0, duration);
        if (details.fastSeek && typeof audio.fastSeek === 'function') audio.fastSeek(time);
        else audio.currentTime = time;
        syncTime();
      } catch {}
    });
    set('seekbackward', details => {
      if (!P.current || !audio) return;
      const offset = Math.max(1, Number(details?.seekOffset) || 10);
      try { audio.currentTime = Math.max(0, (Number(audio.currentTime) || 0) - offset); syncTime(); } catch {}
    });
    set('seekforward', details => {
      if (!P.current || !audio) return;
      const offset = Math.max(1, Number(details?.seekOffset) || 10);
      const duration = currentDuration();
      try { audio.currentTime = Math.max(0, Math.min(duration || Infinity, (Number(audio.currentTime) || 0) + offset)); syncTime(); } catch {}
    });
  }
  function currentDuration() {
    const real = Number(audio?.duration);
    if (Number.isFinite(real) && real > 0) return real;
    return Number(P.current?.duration) || 0;
  }
  function isPlayingNow() { return !!(P.current && audio && !audio.paused && !audio.ended); }
  function currentPodcastId() { return P.current ? (P.current.podcastId || P.current.id) : null; }
  function markPlaying() {
    const playing = isPlayingNow();
    const activePodcast = currentPodcastId();
    $$('#podGrid .podCard').forEach(card => {
      const isCurrent = !!activePodcast && card.dataset.podId === activePodcast;
      const on = isCurrent && playing;
      card.classList.toggle('playing', on);
      const button = card.querySelector('[data-pod-act="play"]');
      if (button) {
        const loading = isCurrent && P.loadingAudio && !on;
        button.textContent = loading ? '⏳' : on ? '⏸' : '▶';
        button.title = on ? 'Pausar' : 'Reproducir';
        button.setAttribute('aria-label', `${on ? 'Pausar' : 'Reproducir'} ${card.dataset.podTitle || 'podcast'}`);
      }
    });
    markEpisodePlaying();
  }
  function syncTime() {
    const cur = P.current && audio ? Math.max(0, Number(audio.currentTime) || 0) : 0;
    const duration = currentDuration();
    const seek = document.querySelector('#podFullSeek');
    const curEl = document.querySelector('#podFullCur'), durEl = document.querySelector('#podFullDur');
    if (durEl) durEl.textContent = duration ? fmtDuration(duration) : '--:--';
    if (curEl) curEl.textContent = fmtDuration(cur);
    if (seek) {
      seek.disabled = !P.current || !duration;
      if (!P.seeking) seek.value = duration ? String(Math.round(clamp(cur / duration, 0, 1) * 1000)) : '0';
    }
  }
  function playerMeta(item) {
    if (!item) return null;
    const podcast = item.podcastItem || (item.podcastId && P.episodes?.podcast?.id === item.podcastId ? P.episodes.podcast : null) || item;
    const image = qualityImageUrl(cleanUrl(item.image) || cleanUrl(podcast?.image) || '', 'podcast');
    const catLabel = item.cats?.[0] ? categoryLabel(item.cats[0]) : '';
    const note = item.podcastId ? (podcast?.title || item.author || 'Episodio') : (catLabel || 'Podcast');
    const sub = item.podcastId
      ? [item.author, item.date ? fmtDate(Math.floor(item.date / 1000)) : '', item.duration ? fmtDuration(item.duration) : '']
      : [item.author, catLabel, item.episodes ? `${fmtN(item.episodes)} episodios` : '', item.explicit ? 'Explícito' : ''];
    return {
      id: item.id, title: item.title || 'Podcast', note,
      sub: sub.filter(Boolean).join(' · ') || 'Podcast',
      image, h: hash(item.title || '') % 360,
    };
  }
  function playerNeighbour(direction) {
    if (!P.current || P.queue.length <= 1) return null;
    let index = P.queue.findIndex(row => row.id === P.current.id);
    if (index < 0 && P.current.podcastId) index = P.queue.findIndex(row => row.podcastId === P.current.podcastId);
    if (index < 0) return null;
    const target = P.queue[(index + direction + P.queue.length) % P.queue.length];
    return target && target.id !== P.current.id ? playerMeta(target) : null;
  }
  function syncPlayerUI() {
    const has = !!(P.open && P.current && P.playerOpen);
    const favTarget = P.current ? (P.current.podcastItem || P.current) : null;
    const detail = {
      open: has,
      current: has ? playerMeta(P.current) : null,
      previous: has ? playerNeighbour(-1) : null,
      next: has ? playerNeighbour(1) : null,
      playing: has && isPlayingNow(),
      loading: has && !!P.loadingAudio && !isPlayingNow(),
      favorite: has && favTarget ? isFav(favTarget.id) : false,
      sleepActive: !!(POD_SLEEP.active || podSleepActive),
      time: has && audio ? Math.max(0, Number(audio.currentTime) || 0) : 0,
      duration: has ? currentDuration() : 0,
      volume: clamp(P.volume / 100, 0, 1),
      muted: !!(audio?.muted || P.muted),
    };
    window.dispatchEvent(new CustomEvent('podcast:player-sync', { detail }));
    if (P.infoItem) {
      const infoPlay = document.querySelector('#mPodcastInfo.on [data-pod-info-act="play"]');
      const infoCurrent = P.current && (P.current.podcastId || P.current.id) === P.infoItem.id;
      if (infoPlay) infoPlay.textContent = infoCurrent && isPlayingNow() ? '⏸ Pausar' : '▶ Reproducir';
    }
    syncTime();
    syncPodcastMedia();
  }
  function handleAudioError() {
    if (!P.current) return;
    P.loadingAudio = false; P.playing = false;
    markPlaying(); syncPlayerUI(); syncTime();
    if (!P.audioErrorShown) { P.audioErrorShown = true; deps.toast?.(P.current.podcastId ? '❌ No se pudo reproducir este episodio' : '❌ No se pudo reproducir este podcast', 4500); }
  }
  function playItem(item, { queue = null, autoplay = true, startAt = null } = {}) {
    if (!item || !item.audio) { deps.toast?.('Este podcast no tiene audio disponible', 4000); return; }
    if (!P.open) return;
    if (P.current && P.current.id === item.id) {
      P.playerOpen = true;
      syncPlayerUI();
      togglePlay(); return;
    }
    if (P.current) { saveProgress(true); persistCurrentState(true); }
    if (queue && queue.length) P.queue = queue.filter(row => row && row.audio);
    else if (!P.queue.some(row => row.id === item.id)) P.queue = [item];
    if (!P.queue.some(row => row.id === item.id)) P.queue.unshift(item);
    P.playerOpen = true;
    P.current = item; P.currentTime = 0; P.seeking = false; P.loadingAudio = !!autoplay; P.playing = false;
    P.historyMark = null; P.audioErrorShown = false;
    activeSourceId = null; activeResumeTime = 0;
    const resumeAt = startAt == null ? 0 : Math.max(0, Number(startAt) || 0);
    const podcast = item.podcastItem || (item.podcastId && P.episodes?.podcast?.id === item.podcastId ? P.episodes.podcast : null) || (!item.podcastId ? item : null);
    if (podcast) prepareEpisodes(podcast);
    bindPodcastMedia(); syncPlayerUI(); markPlaying();
    try { audio.pause(); } catch {}
    const startSource = source => {
      if (P.current !== item) return;
      let finalSource = source;
      if (!/^blob:/i.test(finalSource)) {
        try { finalSource = deps.audioUrl?.(finalSource) || finalSource; } catch {}
      }
      activeSourceId = item.id;
      activeResumeTime = resumeAt > 0 ? resumeAt : savedPosition(item, 0);
      audio.preload = autoplay ? 'auto' : 'metadata';
      audio.src = finalSource;
      let resumeApplied = false;
      const applyResume = () => {
        if (P.current !== item || resumeApplied) return;
        resumeApplied = true;
        const duration = currentDuration();
        const target = resumeAt > 0 ? resumeAt : savedPosition(item, duration);
        if (target > 0 && duration > LONG_AUDIO && target < duration - 3) {
          try { audio.currentTime = target; } catch {}
        }
        activeResumeTime = 0;
        syncTime();
      };
      audio.addEventListener('loadedmetadata', applyResume, { once: true });
      audio.load();
      if (!autoplay) {
        P.loadingAudio = false; P.playing = false;
        markPlaying(); syncPlayerUI(); persistCurrentState(true);
        return;
      }
      const promise = audio.play();
      if (promise?.catch) promise.catch(error => {
        if (error?.name === 'AbortError') return;
        if (error?.name === 'NotAllowedError') { P.loadingAudio = false; syncPlayerUI(); markPlaying(); persistCurrentState(true); return; }
        handleAudioError();
      });
    };
    const playNetwork = () => startSource(item.audio);
    if (item.podcastId && P.downloads.has(item.id)) {
      downloadedUrl(item.id).then(url => {
        if (P.current !== item) return;
        if (url) startSource(url); else playNetwork();
      }).catch(playNetwork);
      return;
    }
    playNetwork();
  }
  function togglePlay() {
    if (!P.current || !audio) return;
    if (audio.paused) {
      if (currentDuration() && audio.currentTime >= currentDuration() - 0.2 && audio.readyState >= 1) audio.currentTime = 0;
      P.loadingAudio = true; P.audioErrorShown = false; syncPlayerUI(); markPlaying();
      const promise = audio.play();
      if (promise?.catch) promise.catch(error => { if (error?.name === 'NotAllowedError') { P.loadingAudio = false; syncPlayerUI(); markPlaying(); } else if (error?.name !== 'AbortError') handleAudioError(); });
    } else audio.pause();
  }
  function queueStep(direction, auto = false) {
    if (!P.queue.length) return;
    if (!P.current) { playItem(P.queue[0], { queue: P.queue }); return; }
    if (auto && P.queue.length === 1) { P.playing = false; P.loadingAudio = false; markPlaying(); syncPlayerUI(); return; }
    let index = P.queue.findIndex(row => row.id === P.current.id);
    if (index < 0 && P.current.podcastId) index = P.queue.findIndex(row => row.podcastId === P.current.podcastId);
    const next = ((index < 0 ? 0 : index) + direction + P.queue.length) % P.queue.length;
    const target = P.queue[next];
    if (!target || target.id === P.current.id) { syncPlayerUI(); return; }
    playItem(target, { queue: P.queue });
  }
  function prevTrack() {
    if (!P.current) return;
    if (audio && audio.currentTime > 3 && audio.readyState >= 1) { try { audio.currentTime = 0; } catch {} syncTime(); return; }
    queueStep(-1);
  }
  function nextTrack(auto = false) { queueStep(1, auto); }
  function stopAudio() {
    try { audio.pause(); } catch {}
    activeSourceId = null; activeResumeTime = 0;
    try { audio.removeAttribute('src'); audio.load(); } catch {}
    P.playing = false; P.loadingAudio = false; P.seeking = false; P.historyMark = null;
    try { if ('mediaSession' in navigator) { navigator.mediaSession.metadata = null; navigator.mediaSession.playbackState = 'none'; } } catch {}
    try { deps.releaseMedia?.(); } catch {}
    const seek = document.querySelector('#podFullSeek'); if (seek) { seek.value = '0'; seek.disabled = true; }
    const cur = document.querySelector('#podFullCur'); if (cur) cur.textContent = '00:00';
    const dur = document.querySelector('#podFullDur'); if (dur) dur.textContent = '--:--';
    markPlaying();
  }
  function closePodcastPlayer() {
    if (!P.current && !P.playerOpen) return;
    saveProgress(true);
    stopAudio();
    cancelPodcastSleep({ silent: true });
    P.current = null; P.queue = []; clearLastSession(); P.playerOpen = false; P.playing = false; P.loadingAudio = false;
    syncPlayerUI();
  }
  async function copyTextSafe(text) {
    try {
      const bridge = window.AndroidRadio;
      if (bridge && typeof bridge.copy === 'function') {
        const ok = bridge.copy(String(text));
        if (ok !== false) return true;
      }
    } catch {}
    try {
      if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(String(text)); return true; }
    } catch {}
    return false;
  }
  async function shareCurrent() {
    if (!P.current) return;
    const target = P.current.podcastItem || (P.current.podcastId && P.episodes?.podcast?.id === P.current.podcastId ? P.episodes.podcast : null) || P.current;
    const url = cleanUrl(target.link) || cleanUrl(target.feed) || location.href;
    const title = target.title || P.current.title || 'Podcast';
    if (navigator.share) {
      navigator.share({ title, url }).catch(error => { if (error?.name !== 'AbortError') deps.toast?.('No se pudo compartir este podcast', 3500); });
      return;
    }
    if (await copyTextSafe(url)) deps.toast?.('🔗 Enlace copiado al portapapeles', 3000);
    else deps.toast?.(url, 5000);
  }
  function setVolume(value, { unmute = true } = {}) {
    const volume = clamp(Math.round(Number(value) || 0), 0, 100);
    P.volume = volume;
    LS.set('pod:vol', volume);
    if (audio) {
      if (unmute && volume > 0 && audio.muted) { audio.muted = false; P.muted = false; LS.set('pod:muted', false); }
      applyPodcastVolume();
    }
    const gear = $('#gearVolume'), gearOut = $('#gearVolumeValue');
    if (gear) gear.value = String(volume);
    if (gearOut) gearOut.textContent = `${volume}%`;
    const mobile = $('#mobileVolume'), mobileOut = $('#mobileVolumeValue');
    if (mobile) mobile.value = String(volume);
    if (mobileOut) mobileOut.textContent = `${volume}%`;
    syncPlayerUI();
  }
  function setHideExplicit(value) {
    P.hideExplicit = !!value;
    LS.set('pod:noexplicit', P.hideExplicit);
    const a = $('#podNoExplicit'), b = $('#gearPodNoExplicit'), c = $('#mobilePodNoExplicit');
    if (a) a.checked = P.hideExplicit;
    if (b) b.checked = P.hideExplicit;
    if (c) c.checked = P.hideExplicit;
    if (P.open) {
      if (P.search.active) { startGlobalSearch(P.search.query, P.search.terms.slice()); return; }
      if (P.tab === 'categories' || P.tab === 'languages') return;
      if (P.tab === 'favorites') loadFavoritesItems();
      else if (P.tab === 'history') loadHistoryItems();
      applyFilters();
    }
  }

  /* ---------- Modal de información ---------- */
  function fillInfo(item) {
    const body = $('#podInfoBody'); if (!body || !item) return;
    const title = $('#podInfoTitle'); if (title) title.textContent = item.title;
    const fav = isFav(item.id);
    const coverUrl = qualityImageUrl(item.image, 'podcast');
    const cover = coverUrl
      ? `<img class="podArt podInfoImg" src="${esc(coverUrl)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">`
      : '';
    const chips = [
      ...item.cats.map(cat => `<span class="chip on">${esc(categoryLabel(cat))}</span>`),
      item.lang ? `<span class="chip">${esc(langLabel(item.lang))}</span>` : '',
      item.explicit ? '<span class="chip podExplicit">🔞 Explícito</span>' : '',
    ].filter(Boolean).join('');
    const freq = FREQ_LABELS[Number(item.frequency)] || (item.frequency ? item.frequency : '—');
    const type = item.type === 'serial' ? 'Serie' : item.type === 'episodic' ? 'Episódico' : (item.type || '—');
    const link = item.link ? `<a class="btn" href="${esc(item.link)}" target="_blank" rel="noopener noreferrer">🌐 Web</a>` : '';
    const feed = item.feed ? `<a class="btn" href="${esc(item.feed)}" target="_blank" rel="noopener noreferrer">📡 Feed RSS</a>` : '';
    body.innerHTML = `
      <div class="podInfoHead">
        <div class="podInfoCover" style="--h:${hash(item.title) % 360}"><span>${esc(initialOf(item.title))}</span>${cover}</div>
        <div class="podInfoMain">
          <p class="podInfoAuthor">${esc(item.author || 'Autor desconocido')}</p>
          <div class="podInfoTags">${chips || '<span class="chip">Podcast</span>'}</div>
          <div class="podInfoActs">
            <button type="button" class="btn primary" data-pod-info-act="play">${P.current && (P.current.podcastId || P.current.id) === item.id && isPlayingNow() ? '⏸ Pausar' : '▶ Reproducir'}</button>
            <button type="button" class="btn" data-pod-info-act="episodes">🎧 Episodios</button>
            <button type="button" class="btn${fav ? ' podFavOn' : ''}" data-pod-info-act="fav" aria-pressed="${fav}">${fav ? '★ Quitar de favoritos' : '☆ Añadir a favoritos'}</button>
          </div>
        </div>
      </div>
      <p class="podInfoDesc">${esc(item.text || 'Sin descripción disponible.')}</p>
      <div class="podInfoGrid">
        <span><small>Episodios</small><strong>${item.episodes ? fmtN(item.episodes) : '—'}</strong></span>
        <span><small>Popularidad</small><strong>${item.popularity ? `${item.popularity}/9` : '—'}</strong></span>
        <span><small>Último episodio</small><strong>${fmtDate(item.newest)}</strong></span>
        <span><small>Primer episodio</small><strong>${fmtDate(item.oldest)}</strong></span>
        <span><small>Última duración</small><strong>${item.duration ? fmtDuration(item.duration) : '—'}</strong></span>
        <span><small>Tipo</small><strong>${esc(type)}</strong></span>
        <span><small>Frecuencia</small><strong>${esc(freq)}</strong></span>
        <span><small>Actualizado</small><strong>${fmtDate(item.created)}</strong></span>
      </div>
      ${(link || feed) ? `<div class="podInfoLinks">${link}${feed}</div>` : ''}`;
  }
  function openInfo(item) {
    if (!item) return;
    const podcast = item.podcastItem || item;
    P.infoItem = podcast;
    fillInfo(podcast);
    deps.openModal?.('mPodcastInfo');
    enrichItem(podcast).then(() => { if (P.infoItem === podcast) fillInfo(podcast); }).catch(() => {});
  }

  /* ---------- Caché ---------- */
  async function clearPodcastCache({ silent = false } = {}) {
    await IDB.clearPodcastCache?.();
    if (P.current && P.downloads.has(P.current.id)) stopAudio();
    resetDownloads();
    await IDB.del(DOWNLOADS_KEY).catch(() => {});
    cancelSearch();
    mem.clear(); pending.clear(); P.feedMem.clear(); P.episodes = null;
    P.searchBuckets.clear(); P.searchPending.clear();
    await OPFS.clear().catch(() => {});
    await PODCAST_CATALOG.reset({ clearCache: true, close: true });
    shelfCache.clear(); invalidateCatalogMemory();
    const qInput = $('#podQ'); if (qInput) qInput.value = '';
    P.query = '';
    resetAllState(); P.allPrefetchedChunk = -1;
    P.manifest = null; P.categories = []; P.languages = []; P.partition = null; P.prefetched = false;
    if (P.open) {
      P.items = []; P.filtered = []; P.error = ''; P.loading = true;
      showListMode(); renderLoading();
      updateChrome();
      await bootstrap();
    }
    if (!silent) deps.toast?.('🧹 Caché de Podcasts vaciada', 3500);
  }
  async function refreshCatalog() {
    deps.toast?.('⟳ Actualizando catálogo de podcasts…', 3000);
    mem.clear(); pending.clear(); P.prefetched = false; P.searchBuckets.clear(); P.searchPending.clear();
    shelfCache.clear(); invalidateCatalogMemory();
    await PODCAST_CATALOG.reset({ close: true });
    try {
      await fetchManifest(true, false);
      if (P.open) {
        if (P.search.active) {
          const q = P.search.query, terms = P.search.terms.slice();
          await startGlobalSearch(q, terms);
        } else if (P.tab === 'favorites') { loadFavoritesItems(); populateFilters(); applyFilters(); }
        else if (P.tab === 'history') { loadHistoryItems(); populateFilters(); applyFilters(); }
        else if (chunkedPartForCurrent()) { if ((P.tab === 'category' || P.tab === 'language') && P.part) P.part = findPartition(P.part.id) || P.part; await loadAllView({ force: true }); }
        else {
          P.part = P.part ? (findPartition(P.part.id) || P.part) : null;
          await loadCurrentView({ force: true });
        }
      }
      deps.toast?.('✅ Catálogo de podcasts actualizado', 3500);
    } catch (error) {
      deps.toast?.('❌ No se pudo actualizar el catálogo de podcasts', 4500);
      updateStatus('Sin conexión');
      if (P.open && !P.items.length) { P.loading = false; P.error = 'No se pudo actualizar el catálogo. Comprueba tu conexión e inténtalo de nuevo.'; renderGrid(); }
    }
  }
  async function onCacheCleared() {
    if (P.current && P.downloads.has(P.current.id)) stopAudio();
    resetDownloads();
    await IDB.del(DOWNLOADS_KEY).catch(() => {});
    cancelSearch();
    mem.clear(); pending.clear(); P.feedMem.clear(); P.episodes = null;
    P.searchBuckets.clear(); P.searchPending.clear();
    await OPFS.clear().catch(() => {});
    await PODCAST_CATALOG.reset({ close: true });
    shelfCache.clear(); quickCache.clear(); quickItems.clear();
    const qInput = $('#podQ'); if (qInput) qInput.value = '';
    P.query = '';
    resetAllState(); P.allPrefetchedChunk = -1;
    P.manifest = null; P.categories = []; P.languages = []; P.partition = null; P.prefetched = false;
    if (!P.open) return;
    P.items = []; P.filtered = []; P.error = ''; P.loading = true;
    showListMode(); renderLoading();
    updateChrome();
    await bootstrap();
  }

  /* ---------- Eventos de audio ---------- */
  audio.addEventListener('loadedmetadata', () => { syncTime(); syncPlayerUI(); });
  audio.addEventListener('durationchange', () => { syncTime(); });
  audio.addEventListener('timeupdate', () => {
    if (!P.seeking) syncTime();
    if (P.current && activeSourceId === P.current.id) {
      saveProgress(false);
      persistCurrentState(false);
    }
  });
  audio.addEventListener('seeked', () => { if (P.current) persistCurrentState(true); });
  audio.addEventListener('play', () => {
    P.loadingAudio = false; P.playing = true;
    if (P.current && P.historyMark !== P.current.id) { P.historyMark = P.current.id; pushHistory(P.current); }
    markPlaying(); syncPlayerUI();
    if (P.current) persistCurrentState(true);
  });
  audio.addEventListener('playing', () => { P.loadingAudio = false; P.playing = true; markPlaying(); syncPlayerUI(); if (P.current) persistCurrentState(true); });
  audio.addEventListener('pause', () => {
    P.playing = false; P.loadingAudio = false; markPlaying(); syncPlayerUI();
    if (P.current && activeSourceId === P.current.id) persistCurrentState(true);
  });
  audio.addEventListener('waiting', () => { if (!audio.paused) { P.loadingAudio = true; syncPlayerUI(); markPlaying(); } });
  audio.addEventListener('stalled', () => { if (!audio.paused) { P.loadingAudio = true; syncPlayerUI(); markPlaying(); } });
  audio.addEventListener('ended', () => {
    P.playing = false; P.loadingAudio = false;
    if (P.current) { clearPosition(P.current); persistCurrentState(true); }
    if (P.queue.length > 1) { nextTrack(true); return; }
    if (P.current) persistCurrentState(true);
    syncTime(); markPlaying(); syncPlayerUI();
  });
  audio.addEventListener('error', handleAudioError);
  const persistNow = () => { if (P.current) { saveProgress(true); persistCurrentState(true); } };
  window.addEventListener('pagehide', persistNow);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') persistNow(); });
  window.addEventListener('beforeunload', persistNow);

  /* ---------- Eventos de interfaz ---------- */
  const dsButton = $('#dsPodcasts');
  if (dsButton) {
    dsButton.onclick = () => open();
    dsButton.onkeydown = event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } };
  }
  const bind = (id, handler) => { const el = $('#' + id); if (el) el.onclick = handler; };
  bind('podNavToggle', () => {
    if (!isDesktop()) return;
    const next = !document.body.classList.contains('side-on');
    document.body.classList.toggle('side-on', next);
    LS.set('radioSideOpen', next);
    syncSideUi();
  });
  bind('podMenuBtn', () => { deps.openGear?.('app'); });
  const listen = (id, type, handler) => { const el = document.getElementById(id); if (el) el.addEventListener(type, handler); };
  listen('podFullPlay', 'click', togglePlay);
  listen('podFullPrev', 'click', prevTrack);
  listen('podFullNext', 'click', () => nextTrack(false));
  listen('podFullMute', 'click', () => {
    if (!audio) return;
    audio.muted = !audio.muted; P.muted = audio.muted; LS.set('pod:muted', P.muted);
    applyPodcastVolume();
    syncPlayerUI();
  });
  listen('podFullFav', 'click', () => { if (P.current) toggleFavorite(P.current.podcastItem || P.current); });
  listen('podFullShare', 'click', shareCurrent);
  listen('podFullSleep', 'click', () => { deps.closeModals?.(); deps.openModal?.('mPodSleep'); });
  const grid = $('#podGrid');
  if (grid) grid.addEventListener('click', event => {
    const card = event.target.closest('.podCard'); if (!card) return;
    const id = card.dataset.podId;
    const item = P.filtered.find(row => row.id === id) || P.items.find(row => row.id === id);
    if (!item) return;
    const action = event.target.closest('[data-pod-act]')?.dataset.podAct;
    if (action === 'fav') { toggleFavorite(item); return; }
    if (action === 'info') { openInfo(item); return; }
    if (action === 'episodes') { openEpisodes(item); return; }
    if (P.current?.podcastId === item.id) { togglePlay(); return; }
    playItem(item, { queue: P.filtered });
  });
  const podHome = $('#podHome');
  if (podHome) podHome.addEventListener('click', event => {
    const see = event.target.closest('[data-pod-see]');
    if (see) {
      deps.openPodcastShelf?.(see.dataset.podSee, see.dataset.podSeeKey || '', see.dataset.podSeeLabel || '');
      return;
    }
    const card = event.target.closest('.podCard');
    if (!card) return;
    const item = homeShelfItems.get(String(card.dataset.podId));
    if (!item) return;
    const action = event.target.closest('[data-pod-act]')?.dataset.podAct;
    if (action === 'fav') { toggleFavorite(item); return; }
    if (action === 'info') { openInfo(item); return; }
    if (action === 'episodes') { openEpisodes(item); return; }
    if (P.current?.podcastId === item.id) { togglePlay(); return; }
    playItem(item, { queue: [item] });
  });
  const more = $('#podMore');
  if (more) more.addEventListener('click', event => {
    if (!event.target.closest('[data-pod-more]')) return;
    if (useScrollMode()) loadNextMobileBatch();
    else if (chunkedPartForCurrent()) loadMoreAllDesktop();
  });
  const pager = $('#podPager');
  if (pager) pager.addEventListener('click', event => {
    const button = event.target.closest('[data-pod-page]');
    if (!button || button.disabled) return;
    if (button.dataset.podPage === 'prev') goToPage(P.page - 1);
    else if (button.dataset.podPage === 'next') goToPage(P.page + 1);
  });
  const podBody = $('#podBody');
  if (podBody) podBody.addEventListener('scroll', () => {
    if (!useScrollMode() || P.loading || P.error || P.pageLoading) return;
    if (!P.search.active && (P.tab === 'categories' || P.tab === 'languages')) return;
    if (podBody.scrollTop + podBody.clientHeight < podBody.scrollHeight - 300) return;
    if (P.search.active) {
      if (!P.search.loading && P.rendered < P.filtered.length) loadNextMobileBatch();
      return;
    }
    if (chunkedPartForCurrent()) {
      if (P.allLoading) return;
      if (P.rendered < P.filtered.length || !P.allExhausted) loadNextMobileBatch();
      return;
    }
    if (P.rendered < P.filtered.length) loadNextMobileBatch();
  }, { passive: true });
  const empty = $('#podEmpty');
  if (empty) empty.addEventListener('click', event => {
    if (event.target.closest('[data-pod-retry]') || event.target.closest('[data-pod-search-retry]')) { retryCurrent(); return; }
    if (event.target.closest('[data-pod-more]')) {
      if (useScrollMode()) loadNextMobileBatch();
      else if (chunkedPartForCurrent()) loadMoreAllDesktop();
      return;
    }
    if (event.target.closest('[data-pod-clear-filters]')) {
      cancelSearch({ restore: true });
      P.query = '';
      P.favOnly = false;
      P.catFilter = P.tab === 'category' && P.part ? String(P.part.category || '') : '';
      P.langFilter = P.tab === 'language' && P.part ? String(P.part.language || '') : '';
      const q = $('#podQ'); if (q) q.value = '';
      const favOnly = $('#podFavOnly'); if (favOnly) favOnly.checked = false;
      syncHomeCarouselSelection();
      applyFilters();
    }
  });
  const infoBody = $('#podInfoBody');
  if (infoBody) infoBody.addEventListener('click', event => {
    const action = event.target.closest('[data-pod-info-act]')?.dataset.podInfoAct;
    if (!action || !P.infoItem) return;
    if (action === 'fav') { toggleFavorite(P.infoItem); return; }
    if (action === 'episodes') { openEpisodes(P.infoItem); return; }
    if (action === 'play') {
      const item = P.infoItem, same = P.current && currentPodcastId() === item.id;
      deps.closeModals?.();
      if (same) togglePlay();
      else {
        const queue = P.filtered.some(row => row.id === item.id) ? P.filtered : [item];
        playItem(item, { queue });
      }
    }
  });
  const episodeClick = event => {
    if (!P.episodes) return;
    const state = P.episodes;
    if (event.target.closest('[data-pod-ep-retry]')) { loadPodcastEpisodes(state.podcast, true); return; }
    if (event.target.closest('[data-pod-ep-more]')) {
      const episodes = visibleEpisodes(state);
      const from = state.rendered;
      state.rendered = Math.min(episodes.length, state.rendered + 40);
      const chunk = episodes.slice(from, state.rendered).map(episodeHtml).join('');
      $$('.podEpList').forEach(list => list.insertAdjacentHTML('beforeend', chunk));
      updateEpisodeMore();
      return;
    }
    const downloadButton = event.target.closest('[data-pod-ep-act="download"], [data-pod-ep-act="device"]');
    if (downloadButton) {
      const id = downloadButton.dataset.epId;
      const episode = state.episodes.find(row => row.id === id);
      if (episode) downloadEpisode(state.podcast, episode, downloadButton.dataset.podEpAct === 'device' ? 'device' : 'cache');
      return;
    }
    const playButton = event.target.closest('[data-pod-ep-act="play"]');
    if (playButton) {
      const id = playButton.dataset.epId;
      const episode = state.episodes.find(row => row.id === id);
      if (episode) playEpisode(state.podcast, episode);
    }
  };
  $('#mPodEpisodes')?.addEventListener('click', episodeClick);
  $('#podFullEpPanel')?.addEventListener('click', episodeClick);
  const episodeSearch = event => {
    const state = P.episodes;
    if (!state) return;
    state.query = String(event.target.value || '');
    state.rendered = 40;
    renderEpisodes();
  };
  ['podEpSearch', 'podFullEpSearch'].forEach(id => {
    const input = document.getElementById(id);
    if (!input) return;
    input.addEventListener('input', episodeSearch);
    input.addEventListener('search', episodeSearch);
  });

  const seek = document.querySelector('#podFullSeek');
  if (seek) {
    const preview = () => {
      const duration = currentDuration();
      if (!duration) return;
      const time = clamp((Number(seek.value) || 0) / 1000, 0, 1) * duration;
      const cur = document.querySelector('#podFullCur'); if (cur) cur.textContent = fmtDuration(time);
    };
    const commit = () => {
      const duration = currentDuration();
      P.seeking = false;
      if (!duration || !P.current || audio.readyState < 1) { syncTime(); return; }
      try { audio.currentTime = clamp((Number(seek.value) || 0) / 1000, 0, 1) * duration; } catch {}
      syncTime();
    };
    seek.addEventListener('pointerdown', () => { P.seeking = true; });
    seek.addEventListener('touchstart', () => { P.seeking = true; }, { passive: true });
    seek.addEventListener('input', () => { P.seeking = true; preview(); });
    seek.addEventListener('change', commit);
    seek.addEventListener('pointerup', () => { if (P.seeking) commit(); });
  }
  const vol = document.querySelector('#podFullVol');
  if (vol) vol.addEventListener('input', event => setVolume(Math.round((Number(event.target.value) || 0) * 100)));
  const sleepModal = $('#mPodSleep');
  if (sleepModal) sleepModal.addEventListener('click', event => {
    const choice = event.target.closest('[data-pod-sleep]');
    if (choice) { schedulePodcastSleep(Number(choice.dataset.podSleep), false); return; }
    if (event.target.closest('#podSleepCancel')) cancelPodcastSleep();
  });
  const sleepForm = $('#podSleepCustomForm');
  if (sleepForm) sleepForm.addEventListener('submit', event => {
    event.preventDefault();
    const input = $('#podSleepCustomMinutes');
    schedulePodcastSleep(Number(input?.value), true);
  });
  window.addEventListener('podcast:player-step', event => { queueStep(Number(event.detail?.direction) || 1, false); });
  window.addEventListener('podcast:player-close', closePodcastPlayer);
  window.addEventListener('podcast:episodes-open', () => {
    if (!P.current) return;
    const podcast = P.current.podcastItem || (P.current.podcastId && P.episodes?.podcast?.id === P.current.podcastId ? P.episodes.podcast : null) || (!P.current.podcastId ? P.current : null);
    if (podcast) prepareEpisodes(podcast);
  });

  const qInput = $('#podQ');
  if (qInput) {
    qInput.addEventListener('input', () => {
      clearTimeout(P.searchTimer);
      const value = qInput.value;
      P.searchTimer = setTimeout(() => { handleSearchInput(value); }, 240);
    });
    qInput.addEventListener('search', () => {
      clearTimeout(P.searchTimer);
      handleSearchInput(qInput.value);
    });
  }
  /* Opciones de Podcasts en Ajustes */
  const gearGo = async action => {
    deps.closeModals?.();
    if (!P.open) await open();
    if (action === 'exit') { close(); return; }
    navTo(action);
  };
  bind('gearPodFavs', () => gearGo('favorites'));
  const gearExplicit = $('#gearPodNoExplicit');
  if (gearExplicit) gearExplicit.addEventListener('change', () => setHideExplicit(gearExplicit.checked));
  if (gearExplicit) gearExplicit.checked = P.hideExplicit;

  /* Imágenes: si una portada falla se oculta y queda el marcador de respaldo */
  $('#podcasts')?.addEventListener('error', event => {
    const target = event.target;
    if (target instanceof HTMLImageElement && target.classList.contains('podArt')) target.hidden = true;
  }, true);

  /* Atajos de teclado y navegación */
  document.addEventListener('keydown', event => {
    if (!P.open) return;
    const modalOpen = !!document.querySelector('.modal-bg.on');
    if (P.playerOpen) {
      if (modalOpen) return;
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopImmediatePropagation();
        if (document.body.classList.contains('pod-ep-open')) window.dispatchEvent(new CustomEvent('podcast:episodes-close'));
        else closePodcastPlayer();
        return;
      }
    } else if (modalOpen) return;
    if (event.key === 'Escape') {
      event.preventDefault(); event.stopImmediatePropagation();
      if (P.tab === 'category' || P.tab === 'language') switchTab(P.returnTab === 'all' ? 'all' : 'home');
      else close();
      return;
    }
    const tag = event.target?.tagName || '';
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || event.target?.isContentEditable) return;
    if (event.key === ' ' && tag !== 'BUTTON' && P.playerOpen) { event.preventDefault(); event.stopPropagation(); togglePlay(); }
  }, true);
  matchMedia('(min-width:1024px)').addEventListener?.('change', () => { if (P.open) syncSideUi(); });
  matchMedia('(max-width:1023px), (pointer: coarse)').addEventListener?.('change', () => {
    if (!P.open || (!P.search.active && (P.tab === 'categories' || P.tab === 'languages')) || P.error) return;
    P.limit = PAGE_SIZE; P.rendered = 0;
    renderCount(); renderGrid(); renderPager();
  });
  syncSideUi();

  async function openTabFromApp(name) {
    if (name === 'exit') { close(); return; }
    if (!['home', 'all', 'favorites', 'history'].includes(name)) return;
    if (!P.open) await open();
    navTo(name);
  }
  async function searchFromApp(query) {
    const q = String(query ?? '').trim();
    const terms = searchTermsOf(q);
    if (!terms.length || terms.join('').length < SEARCH_MIN_CHARS) return;
    if (!P.open) await open();
    const input = $('#podQ');
    if (input) input.value = q;
    await startGlobalSearch(q, terms);
  }

  const quickCache = new Map();
  let quickItems = new Map();
  async function quickSearch(query, limit = 8) {
    const q = String(query ?? '').trim(), terms = searchTermsOf(q);
    if (!terms.length || terms.join('').length < SEARCH_MIN_CHARS) return [];
    const key = terms.join(' ');
    if (quickCache.has(key)) return quickCache.get(key);
    try {
      if (!P.manifest) await ensureManifest();
      if (!P.manifest?.search) return [];
      const max = Math.max(8, Math.floor(Number(limit) || 8));
      const rows = await PODCAST_CATALOG.searchCards({ terms, limit: Math.min(200, max * 4) });
      const out = cardsFromRows(rows);
      sortItems(out, 'popular');
      const result = out.slice(0, max);
      for (const item of result) quickItems.set(item.id, item);
      while (quickCache.size >= 16) quickCache.delete(quickCache.keys().next().value);
      quickCache.set(key, result);
      return result;
    } catch (error) {
      console.warn('Podcast quick search:', error);
      return [];
    }
  }
  async function openSearchResult(id) {
    const key = String(id ?? '');
    if (!key) return false;
    let item = quickItems.get(key);
    if (!item) for (const list of quickCache.values()) { item = list.find(row => row.id === key); if (item) break; }
    if (!item) item = P.filtered.find(row => row.id === key) || P.items.find(row => row.id === key);
    if (!item) return false;
    if (!P.open) await open();
    openEpisodes(item);
    return true;
  }

  function cleanStateRaw(raw) {
    if (!raw || typeof raw !== 'object' || raw.i == null) return null;
    const text = (v, n) => v == null ? '' : String(v).slice(0, n);
    const url = v => { const clean = cleanUrl(v); return clean ? clean.slice(0, 1000) : ''; };
    return {
      i: text(raw.i, 120), t: text(raw.t, 300), a: text(raw.a, 200), cover: url(raw.cover ?? raw.u ?? raw.image), l: text(raw.l, 20),
      c: Array.isArray(raw.c) ? raw.c.slice(0, 12).map(x => text(x, 60)) : [], e: Math.max(0, Number(raw.e) || 0),
      p: Number(raw.p) || 0, d: Number(raw.d) || 0, o: Number(raw.o) || 0, x: url(raw.x), n: Number(raw.n) || 0,
      s: text(raw.s, 4000), k: url(raw.k), r: url(raw.r), g: text(raw.g, 300), h: text(raw.h, 60),
      f: text(raw.f, 120), q: raw.q === 1 || raw.q === true ? 1 : 0, z: Number(raw.z) || 0, m: text(raw.m, 120),
    };
  }
  function cleanEpisodeState(raw) {
    if (!raw || typeof raw !== 'object' || raw.id == null) return null;
    const text = (v, n) => v == null ? '' : String(v).slice(0, n);
    const url = v => { const clean = cleanUrl(v); return clean ? clean.slice(0, 1000) : ''; };
    const audio = url(raw.audio);
    if (!audio) return null;
    return {
      id: text(raw.id, 200), title: text(raw.title, 300), audio, image: url(raw.image),
      link: url(raw.link), date: Number(raw.date) || 0, duration: Number(raw.duration) || 0, description: text(raw.description, 4000),
    };
  }
  function exportState() {
    return {
      favs: readFavRaws().slice(0, 1000).map(cleanStateRaw).filter(Boolean),
      history: readHistory().slice(0, 100).map(row => {
        const episode = row.episode ? cleanEpisodeState(row.episode) : null;
        return { at: Number(row.at) || Date.now(), item: cleanStateRaw(row.item), ...(episode ? { episode } : {}) };
      }).filter(row => row.item),
    };
  }
  function importState(data) {
    const favIn = Array.isArray(data?.favs) ? data.favs : [], histIn = Array.isArray(data?.history) ? data.history : [];
    const favs = readFavRaws(), seen = new Set(favs.map(row => String(row.i)));
    let addedFavs = 0;
    for (const raw of favIn) {
      const clean = cleanStateRaw(raw); if (!clean || seen.has(clean.i)) continue;
      seen.add(clean.i); favs.push(clean); addedFavs++;
    }
    if (addedFavs) LS.set('pod:favs', favs.slice(0, 1000));
    const histMap = new Map(readHistory().map(row => {
      const key = row.episode && row.episode.id != null ? `e:${row.episode.id}` : `p:${row.item.i}`;
      return [key, row];
    }));
    let addedHist = 0;
    for (const row of histIn) {
      const clean = cleanStateRaw(row?.item); if (!clean) continue;
      const episode = cleanEpisodeState(row?.episode);
      const at = Number(row?.at) || Date.now();
      const key = episode ? `e:${episode.id}` : `p:${clean.i}`;
      const prev = histMap.get(key);
      if (!prev) addedHist++;
      if (!prev || at > (Number(prev.at) || 0)) histMap.set(key, { at, item: clean, ...(episode ? { episode } : {}) });
    }
    if (addedHist || histIn.length) LS.set('pod:hist', [...histMap.values()].sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, 100));
    P.favIds = new Set([...readFavRaws()].map(row => String(row.i)));
    if (P.open) {
      if (P.tab === 'favorites') { loadFavoritesItems(); populateFilters(); applyFilters(); }
      if (P.tab === 'history') { loadHistoryItems(); populateFilters(); applyFilters(); }
      updateChrome();
    }
    return { favs: addedFavs, history: addedHist };
  }

  function libraryPodcast(item) {
    const target = item?.podcast || item?.podcastItem || item;
    if (!target) return null;
    return target.raw ? decodeItem(target.raw) : target;
  }
  async function ensureLibraryOpen() {
    if (!P.open) await open();
    return P.open;
  }
  function libraryIsFavorite(item) {
    const podcast = libraryPodcast(item);
    return !!podcast && isFav(podcast.id);
  }
  function libraryFavorites() {
    return readFavRaws().map(decodeItem).filter(Boolean);
  }
  function libraryHistory() {
    return readHistory().map(row => ({
      at: Number(row.at) || 0,
      podcast: decodeItem(row.item),
      episode: row.episode ? { ...row.episode } : null,
    })).filter(row => row.podcast);
  }
  async function libraryToggleFavorite(item) {
    const podcast = libraryPodcast(item);
    if (!podcast) return;
    toggleFavorite(podcast);
  }
  function libraryClearHistory() { clearHistory(); }
  function libraryRemoveHistory(entry) { removeHistoryEntry(entry); }
  async function libraryPlayPodcast(item) {
    const podcast = libraryPodcast(item);
    if (!podcast) return;
    if (!await ensureLibraryOpen()) return;
    playItem(podcast);
  }
  async function libraryPlayEpisode(podcastItem, episode) {
    const podcast = libraryPodcast(podcastItem);
    const stored = episode?.episode || episode;
    if (!podcast || !stored || stored.id == null) return;
    if (!await ensureLibraryOpen()) return;
    const episodeData = {
      id: String(stored.id), title: stored.title || '', audio: stored.audio || '',
      image: stored.image || '', link: stored.link || '', date: Number(stored.date) || 0,
      duration: Number(stored.duration) || 0, description: stored.description || '',
    };
    playItem(episodePlayable(podcast, episodeData));
  }
  async function libraryOpenInfo(item) {
    const podcast = libraryPodcast(item);
    if (!podcast) return;
    if (!await ensureLibraryOpen()) return;
    openInfo(podcast);
  }
  async function libraryOpenEpisodes(item) {
    const podcast = libraryPodcast(item);
    if (!podcast) return;
    if (!await ensureLibraryOpen()) return;
    openEpisodes(podcast);
  }

  /* ---------- Ranked podcast shelves (Home / See All) ---------- */
  let locationRows = null;
  let locationsPromise = null;
  const locationById = new Map();
  const locationCountryCounts = new Map();
  function parseLocationRow(row) {
    if (!row || row.feedId == null) return null;
    const id = String(row.feedId);
    const country = String(row.country || '').trim().toUpperCase();
    const latlon = String(row.latlon || '').split(',');
    const lat = Number(latlon[0]), lon = Number(latlon[1]);
    const hasCoords = latlon.length === 2 && Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180 && (lat !== 0 || lon !== 0);
    return {
      id, country, title: String(row.title || '').trim() || 'Podcast',
      locale: String(row.locale || '').trim(), url: String(row.url || '').trim(),
      medium: String(row.medium || '').trim(), lat: hasCoords ? lat : null, lon: hasCoords ? lon : null,
    };
  }
  async function ensureLocations() {
    if (locationRows) return locationRows;
    if (locationsPromise) return locationsPromise;
    locationsPromise = (async () => {
      const rawRows = await PODCAST_CATALOG.locations();
      const rows = rawRows.map(parseLocationRow).filter(Boolean);
      const merged = new Map();
      for (const row of rows) {
        const id = String(row.id), prev = merged.get(id);
        if (!prev) { merged.set(id, { ...row });
          continue;
        }
        if (!prev.country && row.country) prev.country = row.country;
        if (!prev.title && row.title) prev.title = row.title;
        if (!prev.locale && row.locale) prev.locale = row.locale;
        if (!prev.url && row.url) prev.url = row.url;
        if (!prev.medium && row.medium) prev.medium = row.medium;
        if ((prev.lat === null || prev.lon === null) && row.lat !== null && row.lon !== null) { prev.lat = row.lat; prev.lon = row.lon; }
      }
      const list = [...merged.values()];
      locationById.clear(); locationCountryCounts.clear();
      for (const row of list) {
        locationById.set(String(row.id), row);
        if (row.country) locationCountryCounts.set(row.country, (locationCountryCounts.get(row.country) || 0) + 1);
      }
      locationRows = list;
      return list;
    })().catch(error => {
      console.warn('Ubicaciones de podcasts:', error);
      locationsPromise = null;
      return [];
    });
    return locationsPromise;
  }
  async function podcastLocations() {
    const rows = await ensureLocations();
    return rows.filter(row => row.lat !== null && row.lon !== null);
  }
  const COUNTRY_LANG = {
    ES: ['es-es', 'es'], MX: ['es'], AR: ['es'], CO: ['es'], CL: ['es'], PE: ['es'], VE: ['es'], EC: ['es'],
    GT: ['es'], CR: ['es'], PA: ['es'], DO: ['es'], PR: ['es'], UY: ['es'], PY: ['es'], BO: ['es'], SV: ['es'],
    HN: ['es'], NI: ['es'], CU: ['es'], GQ: ['es'], BZ: ['en', 'es'], BR: ['pt-br', 'pt'], PT: ['pt-br', 'pt'],
    US: ['en-us', 'en'], GB: ['en'], IE: ['en'], CA: ['en-us', 'en', 'fr'], AU: ['en'], NZ: ['en'], ZA: ['en'],
    FR: ['fr'], BE: ['fr', 'nl', 'de'], CH: ['de', 'fr', 'it'], DE: ['de'], AT: ['de'], IT: ['it'],
    NL: ['nl', 'en'], SE: ['sv', 'en'], NO: ['no', 'en'], DK: ['da', 'en'], FI: ['fi', 'en'], IS: ['is', 'en'],
    TR: ['tr'], RU: ['ru'], UA: ['uk', 'ru'], PL: ['pl'], CZ: ['cs'], SK: ['sk'], HU: ['hu'], RO: ['ro'], GR: ['el'],
    IL: ['he', 'en'], AE: ['ar', 'en'], SA: ['ar', 'en'], EG: ['ar', 'en'], MA: ['ar', 'fr'], DZ: ['ar', 'fr'], TN: ['ar', 'fr'],
    NG: ['en'], KE: ['en'], GH: ['en'], IN: ['hi', 'en'], PK: ['ur', 'en'], ID: ['id'], MY: ['ms', 'en'],
    PH: ['tl', 'en'], SG: ['en'], TH: ['th'], VN: ['vi'], JP: ['ja'], KR: ['ko'], CN: ['zh'], TW: ['zh'], HK: ['zh', 'en']
  };
  const languageCandidates = ({ countryCode = '', language = '' } = {}) => {
    const out = [];
    for (const code of COUNTRY_LANG[String(countryCode || '').toUpperCase()] || []) out.push(code);
    const raw = String(language || '').toLowerCase();
    if (raw) { out.push(raw); if (raw.includes('-')) out.push(raw.split('-')[0]); }
    return [...new Set(out.filter(Boolean))];
  };
  const languagePartition = code => P.manifest?.partitions?.find(part => part.kind === 'language' && (part.code === code || part.id === 'lang-' + code));
  const partitionItems = async part => {
    if (!part) return [];
    const { data } = await getPartition(part);
    return (data.items || []).map(decodeItem).filter(Boolean);
  };
  const dedupeItems = list => {
    const seen = new Set();
    return list.filter(item => {
      if (!item || seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    });
  };
  async function fallbackPodcastPool() {
    const parts = ['recent', 'featured'].map(findPartition).filter(Boolean);
    const lists = await Promise.all(parts.map(part => partitionItems(part).catch(() => [])));
    return dedupeItems(lists.flat());
  }
  async function languagePodcastPool(preferredLanguage, countryCode) {
    const codes = languageCandidates({ language: preferredLanguage, countryCode });
    for (const code of codes) {
      const part = languagePartition(code);
      if (!part) continue;
      try {
        const items = await partitionItems(part);
        if (items.length) return items;
      } catch {}
    }
    return fallbackPodcastPool();
  }
  async function homeTop({ limit = 20, countryCode = '', countryName = '', language = '' } = {}) {
    try {
      await ensureManifest();
      const pool = await languagePodcastPool(language, countryCode);
      const list = pool.slice().sort((a, b) => (b.popularity - a.popularity) || (b.newest - a.newest) || a.title.localeCompare(b.title, podLocale(), { sensitivity: 'base' }));
      return list.slice(0, Math.max(0, Number(limit) || 20));
    } catch { return []; }
  }
  async function recommendations(limit = 100) {
    try {
      const favs = readFavRaws().map(decodeItem).filter(Boolean);
      if (!favs.length) return [];
      const favIds = new Set(favs.map(item => item.id));
      const cats = new Map(), langs = new Map(), authors = new Map();
      for (const item of favs) {
        if (item.lang) langs.set(item.lang, (langs.get(item.lang) || 0) + 1);
        if (item.author) { const key = norm(item.author); authors.set(key, (authors.get(key) || 0) + 1); }
        for (const cat of item.cats) cats.set(cat, (cats.get(cat) || 0) + 1);
      }
      await ensureManifest();
      const topLang = [...langs.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([code]) => code);
      const langParts = topLang.map(languagePartition).filter(Boolean);
      const fallback = ['recent', 'featured'].map(findPartition).filter(Boolean);
      const lists = await Promise.all([...new Set([...langParts, ...fallback])].map(part => partitionItems(part).catch(() => [])));
      const pool = dedupeItems(lists.flat()).filter(item => !favIds.has(item.id));
      const scored = pool.map(item => {
        let score = 0;
        for (const cat of item.cats) score += (cats.get(cat) || 0) * 2;
        score += (langs.get(item.lang) || 0) * 1.5;
        if (item.author && authors.has(norm(item.author))) score += 1;
        score += Math.min(1.5, Number(item.popularity || 0) / 100);
        return { item, score };
      }).filter(row => row.score > 0).sort((a, b) => (b.score - a.score) || (b.item.popularity - a.item.popularity) || (b.item.newest - a.item.newest));
      return scored.slice(0, Math.max(0, Number(limit) || 100)).map(row => row.item);
    } catch { return []; }
  }
  async function newPodcasts(limit = 100) {
    try {
      await ensureManifest();
      const part = findPartition('recent') || P.manifest?.partitions?.find(row => row.kind === 'recent') || findAllPartition();
      const pool = await partitionItems(part);
      return pool.slice().sort((a, b) => (b.newest - a.newest) || (b.created - a.created) || (b.popularity - a.popularity)).slice(0, Math.max(0, Number(limit) || 100));
    } catch { return []; }
  }
  async function categoryTop(category, limit = 100) {
    try {
      await ensureManifest();
      const key = String(category || '').toLowerCase();
      const part = P.manifest?.partitions?.find(row => row.kind === 'category' && row.category === key) || findPartition('category-' + key);
      const pool = await partitionItems(part);
      return pool.slice().sort((a, b) => (b.popularity - a.popularity) || (b.episodes - a.episodes) || (b.newest - a.newest)).slice(0, Math.max(0, Number(limit) || 100));
    } catch { return []; }
  }
  async function categories() {
    try {
      await ensureManifest();
      return P.categories.map(row => ({ ...row, label: categoryLabel(row.category), icon: CATEGORY_ICONS[row.category] || '🎙️' }));
    } catch { return []; }
  }
  async function languages() {
    try {
      await ensureManifest();
      return P.languages.map(row => ({ code: String(row.code || '').toLowerCase(), label: row.label || String(row.code || '').toUpperCase(), count: Number(row.count) || 0, flag: languageFlagCode(row.code) })).filter(row => row.code);
    } catch { return []; }
  }
  async function totalCount() {
    try {
      await ensureManifest();
      return Number(P.manifest?.valid || P.manifest?.total || 0);
    } catch { return 0; }
  }
  async function countryCounts() {
    try {
      await ensureManifest();
      return await PODCAST_CATALOG.countryCounts();
    } catch { return {}; }
  }
  async function countryTop(countryCode, limit = 100) {
    try {
      await ensureManifest();
      const code = String(countryCode || '').toUpperCase();
      const max = Math.max(0, Number(limit) || 100);
      if (!code) {
        const pool = await fallbackPodcastPool();
        return pool.slice().sort((a, b) => (b.popularity - a.popularity) || (b.newest - a.newest) || a.title.localeCompare(b.title, podLocale(), { sensitivity: 'base' })).slice(0, max);
      }
      const { rows } = await PODCAST_CATALOG.cards({
        where: "i IN (SELECT CAST(feedId AS VARCHAR) FROM read_parquet('locations.parquet') WHERE upper(trim(country)) = ?)",
        params: [code],
        order: 'p DESC, e DESC, d DESC, i',
        limit: max,
        cacheTag: `country-top|${code}|${max}`,
      });
      return cardsFromRows(rows);
    } catch { return []; }
  }
  async function languageTop(languageCode, limit = 20) {
    try {
      await ensureManifest();
      const code = String(languageCode || '').toLowerCase();
      const part = languagePartition(code);
      let pool = part ? await partitionItems(part).catch(() => []) : [];
      if (!pool.length) pool = await fallbackPodcastPool();
      return pool.slice().sort((a, b) => (b.popularity - a.popularity) || (b.newest - a.newest) || a.title.localeCompare(b.title, podLocale(), { sensitivity: 'base' })).slice(0, Math.max(0, Number(limit) || 20));
    } catch { return []; }
  }
  const LEARNING_RE = /\b(learn|learning|aprender|aprende|aprendizaje|apprendre|impara|lernen|öğren|study|course|lesson|english|español|spanish|french|français|portugujapon|japanese|german|deutsch|chinese)\b|学|英语|日本語/i;
  async function learningTop(languageCode, limit = 20) {
    try {
      await ensureManifest();
      const code = String(languageCode || '').toLowerCase();
      const count = Math.max(0, Number(limit) || 20);
      const part = languagePartition(code);
      let pool = part ? await partitionItems(part).catch(() => []) : [];
      if (!pool.length) pool = await fallbackPodcastPool();
      const score = item => {
        if ((item.cats.includes('language') && item.cats.includes('learning')) || item.cats.includes('language learning')) return 3;
        if (LEARNING_RE.test(item.title)) return 2;
        if (item.cats.includes('education')) return 1;
        return 0;
      };
      const ranked = pool.map(item => ({ item, score: score(item) }))
        .sort((a, b) => (b.score - a.score) || (b.item.popularity - a.item.popularity) || (b.item.newest - a.item.newest));
      return ranked.slice(0, count).map(row => row.item);
    } catch { return []; }
  }

  async function openCollection({ section = 'genres', key = '', query = '' } = {}) {
    await ensureManifest();
    const countries = section === 'countries';
    const languages = section === 'languages';
    const code = String(key || '').toUpperCase();
    const langCode = String(key || '').toLowerCase();
    const category = String(key || '').toLowerCase();
    const cleanQuery = String(query || '').trim();
    const terms = searchTermsOf(cleanQuery);
    const queryActive = terms.length > 0 && terms.join('').length >= SEARCH_MIN_CHARS;
    let where = '', params = [], total = null, shelfKey = '';
    let searchBase = null;
    if (queryActive) {
      searchBase = {
        terms, limit: 5000,
        lang: languages ? langCode : '',
        category: !countries && !languages ? category : '',
        countryCode: countries ? code : '',
      };
    } else if (countries) {
      if (!code) {
        total = Number(P.manifest?.valid || P.manifest?.total || 0);
      } else {
        const counts = await PODCAST_CATALOG.countryCounts();
        total = Number(counts[code] || 0);
        where = "i IN (SELECT CAST(feedId AS VARCHAR) FROM read_parquet('locations.parquet') WHERE upper(trim(country)) = ?)";
        params = [code];
      }
    } else if (languages) {
      if (langCode) {
        total = Number(P.languages.find(item => String(item.code || '').toLowerCase() === langCode)?.count || 0);
        where = 'l = ?'; params = [langCode]; shelfKey = 'lang:' + langCode;
      } else total = Number(P.manifest?.valid || P.manifest?.total || 0);
    } else {
      if (category) {
        total = Number(P.categories.find(item => item.category === category)?.count || 0);
        where = 'cat = ?'; params = [category]; shelfKey = 'cat:' + category;
      } else total = Number(P.manifest?.valid || P.manifest?.total || 0);
    }
    const state = {
      items: [], seen: new Set(), scanned: 0, totalChunks: 0,
      total: Number.isFinite(total) && total >= 0 ? total : null,
      estimated: (countries || languages) && !!key && !queryActive,
      busy: null, done: false, cancelled: false, query: cleanQuery,
    };
    const pageSize = 100;
    let offset = 0;
    let searchPromise = null;
    if (!queryActive && shelfKey) {
      try {
        const rows = await PODCAST_CATALOG.shelf(shelfKey, { limit: 600 });
        const items = cardsFromRows(rows);
        for (const item of items) {
          if (!item || state.seen.has(item.id)) continue;
          state.seen.add(item.id); state.items.push(item);
        }
        offset = rows.length;
      } catch {}
      if (state.total !== null && offset >= state.total) state.done = true;
    }
    async function fetchPage() {
      if (state.done || state.cancelled) return;
      const result = await PODCAST_CATALOG.cards({
        where, params, order: 'p DESC, e DESC, d DESC, i', limit: pageSize, offset,
        cacheTag: `coll|${section}|${key}|${cleanQuery ? '' : 'all'}|${offset}|${pageSize}`,
      });
      if (state.cancelled) return;
      offset += result.rows.length;
      state.scanned += 1;
      for (const item of cardsFromRows(result.rows)) {
        if (!item || state.seen.has(item.id)) continue;
        state.seen.add(item.id); state.items.push(item);
      }
      if (result.rows.length < pageSize) state.done = true;
      if (state.total !== null && offset >= state.total) state.done = true;
    }
    async function loadMore(minItems = 0) {
      const target = Math.max(0, Number(minItems) || 0);
      if (state.cancelled || state.done) return state.items;
      if (target > 0 && state.items.length >= target) return state.items;
      if (queryActive) {
        if (!searchPromise) {
          searchPromise = (async () => {
            const rows = await PODCAST_CATALOG.searchCards(searchBase);
            if (state.cancelled) return;
            for (const item of cardsFromRows(rows)) {
              if (!item || state.seen.has(item.id)) continue;
              state.seen.add(item.id); state.items.push(item);
            }
            state.total = state.items.length;
            state.scanned = 1;
            state.done = true;
          })();
        }
        state.busy = searchPromise;
        try { await searchPromise; } catch (error) { console.warn('Podcast collection search:', error); state.done = true; }
        state.busy = null;
        return state.items;
      }
      while (!state.done && !state.cancelled && state.items.length < target) {
        state.busy = fetchPage();
        try { await state.busy; } catch (error) { console.warn('Podcast collection:', error); state.done = true; }
        state.busy = null;
      }
      if (state.done && state.estimated) state.total = state.items.length;
      return state.items;
    }
    return {
      loadMore,
      cancel() { state.cancelled = true; state.done = true; },
      get items() { return state.items; },
      get total() { return state.total; },
      get totalChunks() { return state.totalChunks; },
      get scanned() { return state.scanned; },
      get done() { return state.done; },
      get query() { return state.query; },
    };
  }

  async function collectionCount({ section = 'genres', key = '' } = {}) {
    try {
      await ensureManifest();
      const countries = section === 'countries';
      const code = String(key || '').toUpperCase();
      if (section === 'languages') {
        const langCode = String(key || '').toLowerCase();
        return Number(P.languages.find(row => String(row.code || '').toLowerCase() === langCode)?.count || 0);
      }
      if (countries) {
        if (!code) return Number(P.manifest?.valid || P.manifest?.total || 0);
        const counts = await PODCAST_CATALOG.countryCounts();
        return Number(counts[code] || 0);
      }
      const category = String(key || '').toLowerCase();
      return Number(P.categories.find(row => row.category === category)?.count || 0);
    } catch { return 0; }
  }

  function refreshQuality() {
    if (!P.open) return;
    if (P.infoItem) fillInfo(P.infoItem);
    syncPlayerUI();
    if (!P.search.active && P.tab === 'home') renderHomeCarousels();
    renderGrid();
  }

  loadDownloads();
  return {
    open, close,
    resumeLast: resumeLastSession,
    get abierto() { return P.open; },
    exportState, importState,
    volume: () => P.volume,
    setVolume,
    explicitHidden: () => P.hideExplicit,
    setHideExplicit,
    tab: name => { if (P.open) navTo(name); },
    openTab: openTabFromApp,
    search: searchFromApp,
    quickSearch, openResult: openSearchResult,
    refresh: refreshCatalog,
    refreshQuality,
    clearCache: clearPodcastCache,
    onCacheCleared,
    downloads: () => [...P.downloads.values()].map(row => ({ ...row })),
    searchStats: () => PODCAST_CATALOG.searchStats?.() || null,
    isOpen: () => P.open,
    libraryIsFavorite, libraryFavorites, libraryHistory, libraryToggleFavorite,
    libraryClearHistory, libraryRemoveHistory,
    libraryPlayPodcast, libraryPlayEpisode, libraryOpenInfo, libraryOpenEpisodes,
    itemCard: (item, eager = false) => cardHtml(item, eager),
    homeTop, recommendations, newPodcasts, categoryTop, categories, languages, countryCounts, totalCount, countryTop, languageTop, learningTop, openCollection, collectionCount, podcastLocations,
  };
}
