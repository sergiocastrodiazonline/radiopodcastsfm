import { qualityImageUrl } from './dataSaver.js';

const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
const $ = id => document.getElementById(id);

export function installLibrary({ I18N, radio, podcast, confirm }) {
  const state = { view: 'favs', token: 0, radioFavs: [], podFavs: [], radioHist: { recents: [], songs: [], liked: [] }, podHist: [] };
  let keyHandler = null;

  const screen = () => $('libraryScreen');
  const body = () => $('libraryBody');
  const initial = text => (String(text || '').match(/[\p{L}\p{N}]/u) || [''])[0].toUpperCase();

  function stationRow(entry, index, deletable = false) {
    if (!entry.station) {
      return `<div class="hrow libraryMissingRow" data-lib-missing="${index}">
        <span class="hart" aria-hidden="true"><span>?</span></span>
        <div class="hmeta"><div class="hs"><b>Emisora no disponible</b><span>${esc(entry.datasetLabel || '')}</span></div></div>
        <div class="hactions"><button type="button" data-lib-act="radio-remove-missing" data-idx="${index}" title="Quitar de favoritas" aria-label="Quitar de favoritas">★</button>${deletable ? `<button type="button" data-lib-act="radio-del" data-idx="${index}" title="Quitar de Emisoras recientes" aria-label="Quitar de Emisoras recientes">🗑</button>` : ''}</div>
      </div>`;
    }
    const st = entry.station;
    const fav = radio.isFavorite(entry);
    const sub = radio.stationSubtitle(st, entry.datasetLabel || '');
    return `<div class="hrow" data-lib-station="${index}">
      <span class="hart" aria-hidden="true"><span>${esc(initial(st.n) || '📻')}</span><img class="lg" data-sid="${esc(st.id)}" alt="" referrerpolicy="no-referrer"></span>
      <div class="hmeta"><div class="hs"><b title="${esc(st.n)}">${esc(st.n)}</b><span>${esc(sub)}</span></div></div>
      <div class="hactions">
        <button type="button" data-lib-act="radio-play" data-idx="${index}" title="Escuchar" aria-label="Escuchar ${esc(st.n)}">▶</button>
        <button type="button" data-lib-act="radio-fav" data-idx="${index}" class="${fav ? 'fav' : ''}" title="${fav ? 'Quitar de favoritas' : 'Añadir a favoritas'}" aria-label="${fav ? 'Quitar de favoritas' : 'Añadir a favoritas'} ${esc(st.n)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
        <button type="button" data-lib-act="radio-info" data-idx="${index}" title="Más" aria-label="Más información sobre ${esc(st.n)}">⋯</button>
        ${deletable ? `<button type="button" data-lib-act="radio-del" data-idx="${index}" title="Quitar de Emisoras recientes" aria-label="Quitar de Emisoras recientes ${esc(st.n)}">🗑</button>` : ''}
      </div>
    </div>`;
  }

  function podcastRow(item, kind, index, fav = true, deletable = false) {
    const isEpisode = kind === 'episode';
    const podcast = isEpisode ? item.podcast : item;
    const episode = isEpisode ? item.episode : null;
    const title = episode ? (episode.title || 'Episodio sin título') : podcast.title;
    const sub = episode ? podcast.title : (podcast.author || 'Podcast');
    const image = qualityImageUrl(episode ? (episode.image || podcast.image) : podcast.image, 'podcast');
    const art = `<span class="hart" aria-hidden="true"><span>${esc(initial(title) || '🎙️')}</span>${image ? `<img src="${esc(image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}</span>`;
    const playAct = isEpisode ? 'pod-ep-play' : 'pod-play';
    const favAct = isEpisode ? 'pod-ep-fav' : 'pod-fav';
    const infoAct = isEpisode ? 'pod-ep-info' : 'pod-info';
    const epsAct = isEpisode ? 'pod-ep-episodes' : 'pod-episodes';
    const playLabel = episode ? 'Reproducir' : 'Reproducir';
    return `<div class="hrow" data-lib-podcast="${index}">
      ${art}
      <div class="hmeta"><div class="hs"><b title="${esc(title)}">${esc(title)}</b><span>${esc(sub)}</span></div></div>
      <div class="hactions">
        <button type="button" data-lib-act="${playAct}" data-idx="${index}" title="${playLabel}" aria-label="${playLabel} ${esc(title)}">▶</button>
        <button type="button" data-lib-act="${favAct}" data-idx="${index}" class="${fav ? 'fav' : ''}" title="${fav ? 'Quitar de favoritos' : 'Añadir a favoritos'}" aria-label="${fav ? 'Quitar de favoritos' : 'Añadir a favoritos'} ${esc(podcast.title)}" aria-pressed="${fav}">${fav ? '★' : '☆'}</button>
        <button type="button" data-lib-act="${epsAct}" data-idx="${index}" title="Episodios" aria-label="Episodios de ${esc(podcast.title)}">🎧</button>
        <button type="button" data-lib-act="${infoAct}" data-idx="${index}" title="Más información" aria-label="Más información sobre ${esc(podcast.title)}">⋯</button>
        ${deletable && episode ? `<button type="button" data-lib-act="pod-del" data-idx="${index}" title="Quitar del historial" aria-label="Quitar del historial ${esc(title)}">🗑</button>` : ''}
      </div>
    </div>`;
  }

  function section(title, content, emptyText) {
    return `<section class="librarySection">
      <h3 class="librarySectionTitle">${esc(title)}</h3>
      ${content || `<p class="librarySectionEmpty">${esc(emptyText)}</p>`}
    </section>`;
  }

  function renderFavorites() {
    const radioRows = state.radioFavs.map(stationRow).join('');
    const podRows = state.podFavs.map((item, index) => podcastRow(item, 'podcast', index)).join('');
    return `<div class="libraryHistoryTools"><button type="button" class="btn" data-lib-on-air>📡 Ahora en antena</button></div>`
      + section('Radios', radioRows, 'Aún no tienes favoritas. Pulsa ☆ en una tarjeta.')
      + section('Podcasts', podRows, 'Aún no tienes podcasts favoritos.');
  }

  function renderHistory() {
    const { recents, songs, liked } = state.radioHist;
    const recentRows = recents.map((entry, index) => stationRow(entry, index, true)).join('');
    const songRows = songs.map(item => radio.songHtml(item, 'hist')).join('');
    const likedRows = liked.map(item => radio.songHtml(item, 'liked')).join('');
    const podRows = state.podHist.map((entry, index) => podcastRow(entry, entry.episode ? 'episode' : 'podcast', index, podcast.libraryIsFavorite(entry.podcast), true)).join('');
    return `<div class="libraryHistory">
      <div class="libraryHistoryTools"><button type="button" class="btn" data-lib-clear-history>🗑️ Borrar historial</button></div>
      ${section('Emisoras recientes', recentRows, 'Todavía no has escuchado nada.')}
      <div class="librarySongSection" data-library-songs="hist">${section('Canciones escuchadas', songRows, 'Aún no hay canciones')}</div>
      <div class="librarySongSection" data-library-songs="liked">${section('Mis canciones', likedRows, 'Aún no tienes canciones guardadas')}</div>
      ${section('Episodios', podRows, 'Todavía no has escuchado nada.')}
    </div>`;
  }

  function hydrate() {
    const root = body(); if (!root) return;
    radio.hydrateLogos(root);
    if (state.view !== 'history') return;
    const histRoot = root.querySelector('[data-library-songs="hist"]');
    const likedRoot = root.querySelector('[data-library-songs="liked"]');
    if (histRoot) radio.hydrateSongs(histRoot, state.radioHist.songs, 'hist');
    if (likedRoot) radio.hydrateSongs(likedRoot, state.radioHist.liked, 'liked');
  }

  async function render() {
    const token = ++state.token;
    const title = state.view === 'history' ? 'Historial' : 'Favoritos';
    const titleEl = $('libraryTitle'); if (titleEl) titleEl.textContent = title;
    const screenEl = screen(); if (screenEl) screenEl.setAttribute('aria-label', title);
    const root = body(); if (!root) return;
    root.innerHTML = '<p class="libraryLoading">Cargando…</p>';
    if (state.view === 'favorites' || state.view === 'favs') {
      let radioFavs = [], podFavs = [];
      try { radioFavs = await radio.favorites(); } catch (error) { console.warn('Library radio favorites:', error); }
      try { podFavs = podcast.libraryFavorites(); } catch (error) { console.warn('Library podcast favorites:', error); }
      if (token !== state.token) return;
      state.radioFavs = radioFavs || []; state.podFavs = podFavs || [];
      root.innerHTML = renderFavorites();
    } else {
      let radioHist = { recents: [], songs: [], liked: [] }, podHist = [];
      try { radioHist = await radio.history(); } catch (error) { console.warn('Library radio history:', error); }
      try { podHist = podcast.libraryHistory(); } catch (error) { console.warn('Library podcast history:', error); }
      if (token !== state.token) return;
      state.radioHist = radioHist || { recents: [], songs: [], liked: [] };
      state.podHist = podHist || [];
      root.innerHTML = renderHistory();
    }
    if (screenEl) I18N.apply(screenEl);
    hydrate();
  }

  function open(view = 'favs') {
    state.view = view === 'history' ? 'history' : 'favs';
    const screenEl = screen(); if (!screenEl) return;
    screenEl.classList.remove('hidden');
    screenEl.dataset.view = state.view;
    document.body.classList.add('library-on');
    radio.onOpen?.();
    if (!keyHandler) {
      keyHandler = event => {
        if (event.key === 'Escape' && !screen()?.classList.contains('hidden') && !document.querySelector('.modal-bg.on')) close();
      };
      document.addEventListener('keydown', keyHandler);
    }
    render();
  }

  function close() {
    state.token++;
    const screenEl = screen(); if (!screenEl) return;
    screenEl.classList.add('hidden');
    document.body.classList.remove('library-on');
    radio.onClose?.();
    if (keyHandler) { document.removeEventListener('keydown', keyHandler); keyHandler = null; }
  }

  const back = $('libraryBack');
  if (back) back.onclick = close;

  const root = body();
  if (root) root.addEventListener('click', async event => {
    const onAir = event.target.closest('[data-lib-on-air]');
    if (onAir) { radio.openOnAir?.(); return; }
    const clear = event.target.closest('[data-lib-clear-history]');
    if (clear) { radio.clearHistory(); return; }
    const del = event.target.closest('[data-lib-del-song]');
    if (del) {
      radio.removeSong(del.dataset.libDelSong, del.dataset.t);
      render();
      return;
    }
    const button = event.target.closest('[data-lib-act]'); if (!button) return;
    const act = button.dataset.libAct, index = Number(button.dataset.idx) || 0;
    const isHistory = state.view === 'history';
    if (act.startsWith('radio-')) {
      const entry = (isHistory ? state.radioHist.recents : state.radioFavs)[index]; if (!entry) return;
      if (act === 'radio-play') { if (entry.station) radio.play(entry.station); return; }
      if (act === 'radio-fav') { radio.toggleFavorite(entry); render(); return; }
      if (act === 'radio-remove-missing') { radio.removeMissing(entry); render(); return; }
      if (act === 'radio-info') { if (entry.station) radio.openInfo(entry.station); return; }
      if (act === 'radio-del' && isHistory) { radio.removeRecent(entry); render(); return; }
      return;
    }
    if (isHistory) {
      const entry = state.podHist[index]; if (!entry) return;
      const pod = entry.podcast, ep = entry.episode;
      if (act === 'pod-ep-fav' || act === 'pod-fav') { await podcast.libraryToggleFavorite(pod); render(); return; }
      if (act === 'pod-del' && ep) {
        const ok = await confirm?.({
          title: 'Quitar del historial',
          text: '¿Quieres quitar este episodio del historial?',
          confirmLabel: 'Quitar',
        });
        if (!ok) return;
        podcast.libraryRemoveHistory(entry);
        render();
        return;
      }
      close();
      if (act === 'pod-ep-play') { await podcast.libraryPlayEpisode(pod, ep); return; }
      if (act === 'pod-play') { await podcast.libraryPlayPodcast(pod); return; }
      if (act === 'pod-ep-info' || act === 'pod-info') { await podcast.libraryOpenInfo(pod); return; }
      if (act === 'pod-ep-episodes' || act === 'pod-episodes') { await podcast.libraryOpenEpisodes(pod); return; }
      return;
    }
    const item = state.podFavs[index]; if (!item) return;
    if (act === 'pod-fav') { await podcast.libraryToggleFavorite(item); render(); return; }
    close();
    if (act === 'pod-play') { await podcast.libraryPlayPodcast(item); return; }
    if (act === 'pod-info') { await podcast.libraryOpenInfo(item); return; }
    if (act === 'pod-episodes') { await podcast.libraryOpenEpisodes(item); return; }
  });

  return { open, close, refresh: render, isOpen: () => !!screen() && !screen().classList.contains('hidden') };
}
