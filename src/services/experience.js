import { LS, IDB } from './storage.js';
import { listRecordings, isPlayableRecording, deleteRecordingRecord, deleteAllRecordings, buildRecordingBlob, recordingSize, recordingDuration, recordingExtension, formatBytes, getStorageInfo } from './recordings.js';
import EmblaCarousel from 'embla-carousel';
import { LANGUAGE_FLAGS } from '../utils/languageFlags.js';
import { countryCode } from './countryLocations.js';

const $ = id => document.getElementById(id);
const $$ = selector => [...document.querySelectorAll(selector)];
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const FLAGS = LANGUAGE_FLAGS;
const TOUR = [
  ['🗺️', 'Explora el mapa', 'Encuentra emisoras por su ubicación y abre su señal directamente.'],
  ['📻', 'Más de 30.000 radios', 'Escucha Radio Browser online o abre tus copias y listas sin conexión.'],
  ['★', 'Todo lo que te gusta', 'Guarda favoritos, recupera el historial y lleva tus datos a otro dispositivo.'],
  ['🔎', 'Busca sin perderte', 'Combina palabra clave, país, ciudad, género y disponibilidad de señal.'],
];
const downloadBlob = (name, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000); };

export function installExperience({ I18N, openModal, closeModals, openGear, openGlobalSearch, radio, podcast = {}, genres = {}, countryScreen = {}, lists = {} }) {
  let consentResolve, tourIndex = 0, scheduleTimer = 0, scheduleStationId = '', optionsMode = 'radio';
  let currentStation = null, languageResolve, tourResolve, tourCarousel = null;
  const consent = { promise: null };
  const setGate = (id, visible) => {
    $(id).classList.toggle('hidden', !visible);
    const locked = !!document.querySelector('.experienceGate:not(.hidden)');
    document.body.classList.toggle('experience-locked', locked);
    for (const region of $$('#app > .preact-region')) {
      if (region.classList.contains('preact-region-experience')) continue;
      region.inert = locked;
      if (locked) region.setAttribute('aria-hidden', 'true'); else region.removeAttribute('aria-hidden');
    }
    if (visible) $(id).querySelector('select,button')?.focus({ preventScroll: true });
  };
  const setLanguage = value => {
    I18N.set(value, false, false);
    $('experienceLang').value = value;
    $('experienceFlag').src = FLAGS[value] || FLAGS.en;
    $('experienceFlag').classList.remove('flag-change'); void $('experienceFlag').offsetWidth; $('experienceFlag').classList.add('flag-change');
    if ($('mMobileCountries').classList.contains('on')) { openCountries(); return; }
    renderTour();
  };
  const languageOptions = Object.entries(I18N.LANGS).map(([code, item]) => `<option value="${code}">${esc(item[0])}</option>`).join('');
  $('experienceLang').innerHTML = languageOptions;
  $('experienceLang').value = I18N.lang;
  $('experienceFlag').src = FLAGS[I18N.lang] || FLAGS.en;
  $('experienceLang').onchange = event => setLanguage(event.target.value);
  $('experienceLangNext').onclick = () => {
    setLanguage($('experienceLang').value);
    I18N.persist(); LS.set('onboardingLanguage', $('experienceLang').value);
    setGate('experienceLanguage', false);
    if (!LS.get('onboardingTour', false)) showTour();
    languageResolve?.(); languageResolve = null;
  };
  function syncTour(index) {
    tourIndex = Math.max(0, Math.min(TOUR.length - 1, index));
    [...$('tourSlides').children].forEach((slide, i) => {
      const current = i === tourIndex;
      slide.setAttribute('aria-hidden', String(!current));
      if (current) slide.setAttribute('aria-live', 'polite'); else slide.removeAttribute('aria-live');
      for (const [selector, id] of [['[data-tour-icon]', 'tourIcon'], ['[data-tour-title]', 'tourTitle'], ['[data-tour-text]', 'tourText']]) {
        const element = slide.querySelector(selector);
        if (current) element.id = id; else element.removeAttribute('id');
      }
    });
    [...$('tourDots').children].forEach((dot, i) => {
      dot.classList.toggle('on', i === tourIndex);
      if (i === tourIndex) dot.setAttribute('aria-current', 'step'); else dot.removeAttribute('aria-current');
    });
    $('tourNext').textContent = tourIndex === TOUR.length - 1 ? 'Empezar' : 'Siguiente';
    I18N.apply($('experienceTour'));
  }
  function renderTour() {
    if ($('tourSlides').children.length !== TOUR.length) {
      $('tourSlides').innerHTML = TOUR.map(([icon, title, text], i) => `<article id="tourSlide${i}" class="tourSlide"><span data-tour-icon aria-hidden="true">${esc(icon)}</span><h2 data-tour-title>${esc(title)}</h2><p data-tour-text>${esc(text)}</p></article>`).join('');
      $('tourDots').innerHTML = TOUR.map((_, i) => `<button type="button" data-tour-step="${i}" aria-label="Paso ${i + 1} de ${TOUR.length}" aria-controls="tourSlide${i}"></button>`).join('');
    }
    syncTour(tourIndex);
  }
  function showTour() {
    tourIndex = 0;
    renderTour();
    setGate('experienceTour', true);
    if (!tourCarousel) {
      tourCarousel = EmblaCarousel($('tourCarousel'), { align: 'start', containScroll: false });
      const sync = () => syncTour(tourCarousel.selectedScrollSnap());
      tourCarousel.on('select', sync).on('reInit', sync);
    } else tourCarousel.reInit();
    tourCarousel.scrollTo(0, true);
    syncTour(0);
  }
  const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  $('tourDots').onclick = event => {
    const dot = event.target.closest('[data-tour-step]');
    if (!dot) return;
    const index = Number(dot.dataset.tourStep);
    if (tourCarousel) tourCarousel.scrollTo(index, reducedMotion()); else syncTour(index);
  };
  const finishTour = () => {
    LS.set('onboardingTour', true);
    setGate('experienceTour', false);
    tourCarousel?.destroy(); tourCarousel = null;
    tourResolve?.(); tourResolve = null;
  };
  $('tourNext').onclick = () => {
    if (tourIndex === TOUR.length - 1) finishTour();
    else if (tourCarousel) tourCarousel.scrollNext(reducedMotion());
    else syncTour(tourIndex + 1);
  };
  $('tourSkip').onclick = finishTour;
  async function ready() {
    if (!LS.get('onboardingLanguage', '')) {
      try { localStorage.removeItem('lang'); } catch {}
      setLanguage(I18N.lang);
      setGate('experienceLanguage', true);
      await new Promise(resolve => { languageResolve = resolve; });
    } else setLanguage(I18N.lang);
    if (!LS.get('onboardingTour', false)) { if ($('experienceTour').classList.contains('hidden')) showTour(); await new Promise(resolve => { tourResolve = resolve; }); }
  }
  function privacyReadState() {
    const box = $('privacyText'), end = box.scrollHeight - box.clientHeight - box.scrollTop < 16;
    $('privacyRead').disabled = !end;
    $('privacyProgress').textContent = end ? 'Marca la casilla para confirmar la lectura.' : 'Desplázate hasta el final para poder aceptar.';
    $('privacyAccept').disabled = !end;
  }
  $('privacyText').onscroll = privacyReadState;
  $('privacyRead').onchange = () => { if ($('privacyRead').checked) $('privacyError').classList.add('hidden'); privacyReadState(); };
  function requestConsent() {
    if (LS.get('privacyAccepted', false)) return Promise.resolve();
    if (consent.promise) { openModal('mPrivacy'); return consent.promise; }
    closeModals();
    $('mPrivacy').classList.add('privacy-required');
    $('mPrivacy').querySelector('[data-close]').classList.add('hidden');
    for (const id of ['privacyAccept', 'privacyConfirmRow', 'privacyProgress']) $(id).classList.remove('hidden');
    $('privacyError').classList.add('hidden');
    $('privacyText').scrollTop = 0; $('privacyRead').checked = false; $('privacyRead').disabled = true; $('privacyAccept').disabled = true;
    $('privacyProgress').textContent = 'Desplázate hasta el final para poder aceptar.';
    openModal('mPrivacy'); requestAnimationFrame(privacyReadState);
    consent.promise = new Promise(resolve => { consentResolve = resolve; });
    return consent.promise;
  }
  $('privacyAccept').onclick = () => {
    if ($('privacyAccept').disabled) return;
    if (!$('privacyRead').checked) {
      $('privacyError').classList.remove('hidden'); I18N.apply($('privacyError')); $('privacyRead').focus({ preventScroll: true });
      return;
    }
    $('privacyError').classList.add('hidden'); LS.set('privacyAccepted', true); consent.promise = null;
    $('mPrivacy').classList.remove('privacy-required'); closeModals(); consentResolve?.(); consentResolve = null;
  };
  $('mPrivacy').addEventListener('click', event => {
    if (!$('mPrivacy').classList.contains('privacy-required') || event.target !== $('mPrivacy')) return;
    event.preventDefault(); event.stopImmediatePropagation();
  }, true);
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && $('mPrivacy').classList.contains('privacy-required') && $('mPrivacy').classList.contains('on')) { event.preventDefault(); event.stopImmediatePropagation(); }
    const gate = document.querySelector('.experienceGate:not(.hidden)'); if (!gate) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (event.key !== 'Tab') return;
    const items = [...gate.querySelectorAll('button:not([disabled]),select:not([disabled]),input:not([disabled]),a[href]')].filter(el => el.getClientRects().length);
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1], index = items.indexOf(document.activeElement);
    if (event.shiftKey && index <= 0) { event.preventDefault(); last.focus({ preventScroll: true }); }
    else if (!event.shiftKey && (index < 0 || document.activeElement === last)) { event.preventDefault(); first.focus({ preventScroll: true }); }
  }, true);

  const showOptions = mode => {
    const tab = mode === 'podcast' ? 'podcast' : mode === 'app' ? 'app' : 'radio';
    if (typeof openGear === 'function') openGear(tab);
  };

  function scheduleState() {
    const value = LS.get('radioSchedule', null), date = value ? new Date(value.at) : null;
    $('scheduleStatus').textContent = date && date > new Date() ? `Programada: ${radio.stationName(value.stationId)} · ${date.toLocaleString(I18N.loc)}` : 'No hay ninguna reproducción programada.';
    if (value) { const d = new Date(value.at); $('scheduleTime').value = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
  }
  function armSchedule() {
    clearTimeout(scheduleTimer); const value = LS.get('radioSchedule', null); if (!value) return;
    const delay = new Date(value.at).getTime() - Date.now();
    if (delay < -60000) { LS.set('radioSchedule', null); return; }
    scheduleTimer = setTimeout(async () => { await radio.play(value.stationId); LS.set('radioSchedule', null); scheduleState(); }, Math.max(0, delay));
  }
  function openSchedule(stationId = '') {
    const stations = radio.stations();
    const selected = stations.find(st => String(st.id) === String(stationId)) || stations.find(st => currentStation && String(st.id) === String(currentStation.id)) || stations[0];
    scheduleStationId = selected ? selected.id : '';
    const picked = $('scheduleStationPicked'); if (picked) picked.textContent = selected ? `Emisora: ${selected.n}` : '';
    if (!$('scheduleTime').value) { const d = new Date(Date.now() + 3600000); $('scheduleTime').value = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
    scheduleState(); openModal('mRadioSchedule');
  }
  $('scheduleSave').onclick = () => {
    const [hours, minutes] = $('scheduleTime').value.split(':').map(Number), stationId = scheduleStationId;
    if (!stationId || !Number.isInteger(hours) || !Number.isInteger(minutes)) return;
    const date = new Date(); date.setHours(hours, minutes, 0, 0); if (date <= new Date()) date.setDate(date.getDate() + 1);
    LS.set('radioSchedule', { stationId, at: date.toISOString() }); armSchedule(); scheduleState();
  };
  $('scheduleCancel').onclick = () => { clearTimeout(scheduleTimer); LS.set('radioSchedule', null); scheduleState(); };
  armSchedule();

  let recordingAudioUrl = '', recordingPlayingId = '', recordingLoadingId = '', recordingLoadToken = 0;
  let resolveDeletePrompt = null;
  const formatRecordingTime = ms => {
    const total = Math.floor(Math.max(0, Number(ms) || 0) / 1000), h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
    const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
    return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
  };
  const recordingFilename = record => (String(record.name || '').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'grabacion') + '.' + recordingExtension(record);
  const recordingDetails = record => `${new Date(record.created || Date.now()).toLocaleString(I18N.loc)} · ${formatRecordingTime(recordingDuration(record))} · ${formatBytes(recordingSize(record))}`;
  const recordingCodecLabel = record => recordingExtension(record).toLowerCase() === 'wav' ? 'WAV' : 'Opus';
  function updateRecordingFreeSpace(id = 'recordingFree') {
    const freeEl = $(id); if (!freeEl) return;
    getStorageInfo().then(info => { if (info) freeEl.textContent = `💾 Libre: ${formatBytes(info.free)}`; else freeEl.textContent = ''; }).catch(() => {});
  }
  function syncRecordingButtons() {
    const list = $('recordingList'), audioEl = $('recordingAudio'); if (!list) return;
    list.querySelectorAll('[data-rec-play]').forEach(button => {
      if (button.dataset.recPlay === recordingLoadingId) {
        button.textContent = '⏳'; button.disabled = true; button.title = 'Preparando…';
        return;
      }
      button.disabled = false;
      const on = button.dataset.recPlay === recordingPlayingId && audioEl && !audioEl.paused;
      button.textContent = on ? '⏸' : '▶';
      button.title = on ? 'Pausar' : 'Reproducir';
    });
  }
  function stopRecordingAudio() {
    recordingLoadToken += 1;
    recordingLoadingId = '';
    const audioEl = $('recordingAudio');
    if (audioEl) { try { audioEl.pause(); } catch {} audioEl.removeAttribute('src'); audioEl.load(); audioEl.hidden = true; }
    if (recordingAudioUrl) { URL.revokeObjectURL(recordingAudioUrl); recordingAudioUrl = ''; }
    recordingPlayingId = '';
    syncRecordingButtons();
  }
  function promptRecordingsDelete(records, options = {}) {
    if (resolveDeletePrompt) resolveDeletePrompt({ confirmed: false });
    const modal = $('mRecordDelete');
    if (!modal) return Promise.resolve({ confirmed: false });
    const list = records.filter(isPlayableRecording);
    const listEl = $('recDeleteList'), selectAll = $('recDeleteSelectAll');
    const downloadBtn = $('recDeleteDownload'), onlyBtn = $('recDeleteOnly'), cancelBtn = $('recDeleteCancel');
    closeModals();
    $('recDeleteTitle').textContent = options.title || 'Eliminar grabaciones';
    $('recDeleteHint').textContent = options.hint || 'Selecciona las grabaciones que quieres descargar a tu dispositivo antes de eliminarlas.';
    downloadBtn.textContent = options.confirmLabel || 'Descargar seleccionadas y borrar';
    onlyBtn.textContent = options.deleteLabel || 'Borrar sin descargar';
    listEl.innerHTML = list.length ? list.map(record => `<label class="recDeleteItem"><input type="checkbox" data-rec-choice value="${esc(record.id)}" checked><span><strong>${esc(record.name)}</strong><small>${esc(recordingDetails(record))}</small></span></label>`).join('') : '<p class="optionHint">No hay grabaciones.</p>';
    const freeEl = $('recDeleteFree'); if (freeEl) freeEl.textContent = '';
    updateRecordingFreeSpace('recDeleteFree');
    openModal('mRecordDelete');
    return new Promise(resolve => {
      const state = { settled: false, busy: false, observer: null };
      const boxes = () => [...modal.querySelectorAll('[data-rec-choice]')];
      const updateSelectAll = () => {
        const all = boxes(), checked = all.filter(box => box.checked).length;
        selectAll.checked = !!all.length && checked === all.length;
        selectAll.indeterminate = checked > 0 && checked < all.length;
        selectAll.disabled = state.busy || !all.length;
      };
      const finish = result => {
        if (state.settled) return;
        state.settled = true;
        state.observer?.disconnect();
        modal.classList.remove('busy');
        if (resolveDeletePrompt === finish) resolveDeletePrompt = null;
        resolve(result);
      };
      resolveDeletePrompt = finish;
      state.observer = new MutationObserver(() => { if (!modal.classList.contains('on')) finish({ confirmed: false }); });
      state.observer.observe(modal, { attributes: true, attributeFilter: ['class'] });
      const setBusy = busy => {
        state.busy = busy;
        modal.classList.toggle('busy', busy);
        modal.querySelectorAll('button, input').forEach(el => { el.disabled = busy; });
        if (!busy) updateSelectAll();
      };
      selectAll.checked = !!list.length;
      selectAll.indeterminate = false;
      updateSelectAll();
      selectAll.onchange = () => {
        if (state.busy) return;
        boxes().forEach(box => { box.checked = selectAll.checked; });
        updateSelectAll();
      };
      listEl.onchange = () => { if (!state.busy) updateSelectAll(); };
      cancelBtn.onclick = () => { if (state.busy) return; closeModals(); finish({ confirmed: false }); };
      onlyBtn.onclick = () => { if (state.busy) return; closeModals(); finish({ confirmed: true, selectedIds: [] }); };
      downloadBtn.onclick = async () => {
        if (state.busy) return;
        const selectedIds = boxes().filter(box => box.checked).map(box => box.value);
        setBusy(true);
        try {
          for (const id of selectedIds) {
            if (state.settled) return;
            const record = list.find(item => item.id === id); if (!record) continue;
            try {
              const blob = await buildRecordingBlob(record);
              downloadBlob(recordingFilename(record), blob);
            } catch {
              radio.toast?.('No se pudo preparar una grabación para descargar.');
            }
            await new Promise(done => setTimeout(done, 350));
          }
          if (state.settled) return;
          closeModals();
          finish({ confirmed: true, selectedIds });
        } finally {
          if (!state.settled) setBusy(false);
        }
      };
    });
  }
  async function renderRecordings() {
    stopRecordingAudio();
    const records = (await listRecordings()).filter(isPlayableRecording);
    const list = $('recordingList'), clearAll = $('recordingDeleteAll'), audioEl = $('recordingAudio');
    list.innerHTML = records.length ? records.map(record => `<article class="recordingItem"><span><strong>${esc(record.name)}</strong><small>${esc(recordingDetails(record))}</small></span><span class="recordingActions"><button type="button" data-rec-play="${esc(record.id)}" aria-label="Reproducir o pausar ${esc(record.name)}" title="Reproducir">▶</button><button type="button" data-rec-download="${esc(record.id)}" aria-label="Descargar ${esc(record.name)} en ${recordingCodecLabel(record)}" title="Descargar en ${recordingCodecLabel(record)}">⬇️ ${recordingCodecLabel(record)}</button><button type="button" data-rec-delete="${esc(record.id)}" aria-label="Borrar ${esc(record.name)}" title="Borrar">🗑️</button></span></article>`).join('') : '<p class="optionHint">No hay grabaciones guardadas.</p>';
    updateRecordingFreeSpace('recordingFree');
    if (audioEl) {
      audioEl.onplay = audioEl.onpause = audioEl.onended = syncRecordingButtons;
    }
    if (clearAll) {
      clearAll.disabled = !records.length;
      clearAll.onclick = async () => {
        if (!records.length) return;
        await radio.stopRecording?.();
        const fresh = (await listRecordings()).filter(isPlayableRecording);
        if (!fresh.length) { await renderRecordings(); return; }
        const choice = await promptRecordingsDelete(fresh, {
          title: 'Eliminar todas las grabaciones',
          hint: 'Selecciona las grabaciones que quieres descargar a tu dispositivo antes de borrarlas. Las no seleccionadas se eliminarán sin descargar.',
          confirmLabel: 'Descargar seleccionadas y borrar todas',
          deleteLabel: 'Borrar todas sin descargar',
        });
        if (!choice?.confirmed) return;
        stopRecordingAudio();
        await deleteAllRecordings();
        await renderRecordings();
        openModal('mRecordings');
      };
    }
    list.onclick = async event => {
      const play = event.target.closest('[data-rec-play]'), download = event.target.closest('[data-rec-download]'), remove = event.target.closest('[data-rec-delete]');
      if (play) {
        if (recordingLoadingId) return;
        const record = records.find(item => item.id === play.dataset.recPlay); if (!record || !audioEl) return;
        if (recordingPlayingId === record.id) {
          if (audioEl.paused) audioEl.play().catch(() => {}); else audioEl.pause();
          return;
        }
        stopRecordingAudio();
        const token = ++recordingLoadToken;
        recordingLoadingId = record.id;
        syncRecordingButtons();
        try {
          const blob = await buildRecordingBlob(record);
          if (token !== recordingLoadToken || !$('mRecordings')?.classList.contains('on')) return;
          recordingLoadingId = '';
          recordingAudioUrl = URL.createObjectURL(blob);
          audioEl.src = recordingAudioUrl; audioEl.hidden = false; recordingPlayingId = record.id;
          syncRecordingButtons();
          audioEl.play().catch(() => {});
        } catch {
          if (token === recordingLoadToken) { recordingLoadingId = ''; syncRecordingButtons(); radio.toast?.('No se pudo reproducir la grabación.'); }
        }
        return;
      }
      if (download) {
        const record = records.find(item => item.id === download.dataset.recDownload);
        if (!record) return;
        const previous = download.innerHTML;
        download.disabled = true; download.textContent = '⏳';
        try { const blob = await buildRecordingBlob(record); downloadBlob(recordingFilename(record), blob); }
        catch { radio.toast?.('No se pudo preparar la grabación para descargar.'); }
        finally { download.disabled = false; download.innerHTML = previous; }
        return;
      }
      if (remove) {
        const record = records.find(item => item.id === remove.dataset.recDelete); if (!record) return;
        const choice = await promptRecordingsDelete([record], {
          title: 'Eliminar grabación',
          hint: 'Selecciona si quieres descargar esta grabación a tu dispositivo antes de eliminarla.',
          confirmLabel: 'Descargar y borrar',
          deleteLabel: 'Borrar sin descargar',
        });
        if (!choice?.confirmed) return;
        if (recordingPlayingId === record.id) stopRecordingAudio();
        await deleteRecordingRecord(record.id);
        await renderRecordings();
        openModal('mRecordings');
      }
    };
  }
  const openRecordings = () => { closeModals(); renderRecordings(); openModal('mRecordings'); };
  window.addEventListener('radio:recordings-changed', () => { if ($('mRecordings')?.classList.contains('on')) renderRecordings(); });
  const recordingsModal = $('mRecordings');
  if (recordingsModal) new MutationObserver(() => { if (!recordingsModal.classList.contains('on')) stopRecordingAudio(); }).observe(recordingsModal, { attributes: true, attributeFilter: ['class'] });

  const syncSideButton = () => {
    const open = document.body.classList.contains('side-on');
    const desktop = matchMedia('(min-width:1024px)').matches;
    $('appLogo').setAttribute('aria-expanded', String(desktop && open));
    $('side').inert = !open;
  };
  $('appLogo').onclick = () => {
    if (!matchMedia('(min-width:1024px)').matches || document.body.classList.contains('podcast-on')) return;
    $('appLogo').classList.remove('logo-toggle'); void $('appLogo').offsetWidth; $('appLogo').classList.add('logo-toggle');
    document.body.classList.toggle('side-on'); LS.set('radioSideOpen', document.body.classList.contains('side-on')); syncSideButton();
  };
  matchMedia('(min-width:1024px)').addEventListener?.('change', syncSideButton);
  if (matchMedia('(min-width:1024px)').matches) document.body.classList.toggle('side-on', LS.get('radioSideOpen', true));
  syncSideButton();
  new MutationObserver(syncSideButton).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  $('radioBack').onclick = () => {
    if (document.querySelector('.experienceGate:not(.hidden)')) return;
    if (lists.isOpen?.()) { lists.back?.(); return; }
    if (countryScreen.isOpen?.()) { countryScreen.back?.(); return; }
    if (genres.isOpen?.()) { genres.back?.(); return; }
    const modal = document.querySelector('.modal-bg.on:not(.privacy-required)');
    if (modal) { closeModals(); return; }
    if (document.body.classList.contains('side-on')) { document.body.classList.remove('side-on'); return; }
    if (document.body.classList.contains('np-open')) { $('npClose').click(); return; }
    if ($('dsMenu').classList.contains('on')) { $('dsClose').click(); return; }
    if (!$('radioMapView').classList.contains('hidden')) { $('radioMapClose').click(); return; }
    if (!radio.isHome()) { radio.home(); return; }
  };
  let countryRows = [];
  const searchNorm = value => String(value ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
  const countryIso = value => {
    const original = String(value || '').toUpperCase(), code = countryCode(value).toUpperCase() || original;
    return code === 'UK' ? 'GB' : code === 'EL' ? 'GR' : code;
  };
  const countryNames = value => {
    const iso = countryIso(value), names = new Set([value, String(value || '').toUpperCase(), iso]);
    if (/^[A-Z]{2}$/.test(iso)) for (const language of ['es', 'en', 'fr', 'de', 'it', 'pt']) { try { names.add(new Intl.DisplayNames([language], { type: 'region' }).of(iso)); } catch {} }
    return [...names].filter(Boolean);
  };
  const flagIconFor = code => {
    const iso = countryIso(code);
    return /^[A-Z]{2}$/.test(iso) ? `<span class="fi fi-${iso.toLowerCase()}"></span>` : '<span>🌍</span>';
  };
  const flagTextFor = code => {
    const iso = countryIso(code);
    return /^[A-Z]{2}$/.test(iso) ? String.fromCodePoint(...[...iso].map(letter => 127397 + letter.charCodeAt(0))) : '🌍';
  };
  function openSearch() {
    const provider = radio, filters = provider.filters();
    $('mobileSearchTitle').textContent = 'Buscar Top 100';
    $('mobileSearchQ').value = filters.query;
    const countries = filters.countries.map(value => ({ value, name: provider.countryName(value) })).sort((a, b) => a.name.localeCompare(b.name, I18N.loc));
    $('mobileSearchCountry').innerHTML = '<option value="">🌍 Todos los países</option>' + countries.map(({ value, name }) => `<option value="${esc(value)}">${flagTextFor(value)} ${esc(name)}</option>`).join('');
    $('mobileSearchCountry').value = filters.country;
    const updateGenres = (selected = $('mobileSearchGenre').value) => {
      const country = $('mobileSearchCountry').value;
      const genres = provider.genresForCountry(country);
      const main = provider.mainGenresForCountry?.(country) || [];
      const mainValues = new Set(main.map(item => item.value));
      const mainOptions = main.map(item => `<option value="${esc(item.value)}">${esc(item.label)}</option>`).join('');
      const otherGenres = genres.filter(value => !mainValues.has(value));
      const allOptions = otherGenres.map(value => `<option value="${esc(value)}">${esc(value)}</option>`).join('');
      $('mobileSearchGenre').innerHTML = '<option value="">Todos los géneros</option>'
        + (mainOptions ? `<optgroup label="Géneros principales">${mainOptions}</optgroup>` : '')
        + (allOptions ? (mainOptions ? `<optgroup label="Todos los géneros">${allOptions}</optgroup>` : allOptions) : '');
      const availableGenres = new Set([...genres, ...mainValues]);
      $('mobileSearchGenre').value = availableGenres.has(selected) ? selected : '';
    };
    $('mobileSearchGenreGroup').classList.remove('hidden');
    $('mobileSearchCountry').onchange = () => updateGenres();
    updateGenres(filters.genre);
    openModal('mMobileSearch');
  }
  $('mobileSearchApply').onclick = () => {
    radio.search({ query: $('mobileSearchQ').value, country: $('mobileSearchCountry').value, genre: $('mobileSearchGenre').value });
    closeModals();
  };
  const countryItemHtml = row => `<button type="button" class="countryItem${row.code ? '' : ' countryItemAll'}"${row.code ? ` data-country-code="${esc(row.code)}"` : ' data-country-all'}><span class="countryItemCode" aria-hidden="true">${flagIconFor(row.code)}</span><span class="countryItemName">${esc(row.name)}</span><span class="countryItemCount">${esc(row.count.toLocaleString(I18N.loc))}</span></button>`;
  function renderCountries() {
    const q = searchNorm($('mobileCountryQ').value);
    const all = { code: '', name: 'Todas', count: radio.stations().length };
    const rows = [all, ...countryRows].filter(row => !q || countryNames(row.code).concat(row.name, ...(row.aliases || [])).some(name => searchNorm(name).includes(q)));
    $('mobileCountryList').innerHTML = rows.map(countryItemHtml).join('') || '<p class="countryListEmpty">Ningún país coincide con la búsqueda.</p>';
  }
  function openCountries() {
    if (podcast.isOpen?.()) podcast.close?.();
    lists.close?.();
    countryScreen.close?.();
    closeModals();
    genres.openCountries?.('radio');
  }
  function closeCountriesScreen() {}
  $('mobileCountryQ').oninput = renderCountries;
  $('mobileCountryList').onclick = event => {
    const button = event.target.closest('.countryItem'); if (!button) return;
    const code = button.dataset.countryCode || '';
    if (!code) radio.all();
    else radio.country(code);
    closeModals();
  };
  const openExplore = () => { lists.close?.(); countryScreen.close?.(); genres.close?.(); closeCountriesScreen(); closeModals(); openModal('mExplore'); };
  const exploreCountries = $('exploreCountries');
  if (exploreCountries) exploreCountries.onclick = () => {
    if (podcast.isOpen?.()) podcast.close?.();
    lists.close?.();
    countryScreen.close?.();
    genres.close?.();
    closeModals();
    openCountries();
  };
  const exploreGenres = $('exploreGenres');
  if (exploreGenres) exploreGenres.onclick = () => {
    if (podcast.isOpen?.()) podcast.close?.();
    lists.close?.();
    countryScreen.close?.();
    closeCountriesScreen();
    closeModals();
    genres.open?.('radio');
  };
  const exploreLists = $('exploreLists');
  if (exploreLists) exploreLists.onclick = () => {
    if (podcast.isOpen?.()) podcast.close?.();
    countryScreen.close?.();
    genres.close?.();
    closeCountriesScreen();
    closeModals();
    lists.open?.();
  };
  const appBottom = $('appBottom');
  if (appBottom) appBottom.onclick = event => {
    const action = event.target.closest('[data-app-nav]')?.dataset.appNav; if (!action) return;
    lists.close?.(); countryScreen.close?.(); genres.close?.(); closeCountriesScreen();
    if (action === 'search') { openGlobalSearch?.(); return; }
    if (action === 'explore') { openExplore(); return; }
    if (action === 'radio') {
      if (document.body.classList.contains('podcast-on')) podcast.close?.();
      else radio.home();
      return;
    }
    if (action === 'map') {
      if (document.body.classList.contains('podcast-on')) podcast.close?.();
      radio.tab('map');
      return;
    }
    if (action === 'podcasts') { podcast.open?.(); }
  };
  window.addEventListener('radio:player-sync', event => { currentStation = event.detail?.current || null; });
  document.addEventListener('input', event => {
    if (!event.target.closest('#filters,#fToggles')) return;
    document.body.classList.remove('filter-working'); void document.body.offsetWidth; document.body.classList.add('filter-working');
  });
  document.addEventListener('change', event => {
    if (!event.target.closest('#filters,#fToggles')) return;
    document.body.classList.remove('filter-working'); void document.body.offsetWidth; document.body.classList.add('filter-working');
  });
  return { ready, requestConsent, showOptions, openSchedule, openRecordings, openRadioCountries: () => openCountries(), closeDiscovery: () => { closeCountriesScreen(); lists.close?.(); countryScreen.close?.(); }, chooseRecordingsToDelete: (records, options) => promptRecordingsDelete(records, options), syncOptions: () => { const autoLast = $('gearAutoLast'); if (autoLast) autoLast.checked = LS.get('autoLast', false); const histAuto = $('gearHistAuto'); if (histAuto) histAuto.checked = LS.get('histAutoExport', true) !== false; const podNoExplicit = $('gearPodNoExplicit'); if (podNoExplicit) podNoExplicit.checked = !!podcast.explicitHidden?.(); } };
}
