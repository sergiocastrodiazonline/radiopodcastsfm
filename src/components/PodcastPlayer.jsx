import { useEffect, useRef, useState } from 'preact/hooks';
import { ArrowLeft, Headphones, Mic, Pause, Play, Share2, SkipBack, SkipForward, Star, Timer, Volume2, VolumeX, X } from 'lucide-react';
import { useEmblaCarousel } from '../hooks/useEmblaCarousel.js';

const OPTIONS = {
  align: 'center',
  containScroll: false,
  dragFree: false,
  duration: 20,
  loop: false,
  startIndex: 1,
};

const EMPTY = {
  open: false, current: null, previous: null, next: null,
  playing: false, loading: false, favorite: false, sleepActive: false,
  time: 0, duration: 0, volume: 0.8, muted: false,
};

const send = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
const keepGesture = event => event.stopPropagation();
const fmtTime = seconds => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600), m = Math.floor((total % 3600) / 60), s = total % 60;
  const mm = String(m).padStart(2, '0'), ss = String(s).padStart(2, '0');
  return h ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
};

function Neighbour({ item }) {
  const initials = (item?.title || '').slice(0, 2).toUpperCase();
  return (
    <div class="pSlide pSlideNeighbour" aria-hidden="true">
      <div class="pNeighbour">
        <div class="pNeighbourCover podNeighbourCover" style={{ '--h': item?.h ?? 210 }}>
          {initials ? <span>{initials}</span> : <Mic size={32} className="uiIcon" />}
          {item?.image && <img src={item.image} alt="" loading="eager" onError={event => { event.currentTarget.style.display = 'none'; }} />}
        </div>
        <div class="pNeighbourBody"></div>
      </div>
    </div>
  );
}

export default function PodcastPlayer() {
  const [model, setModel] = useState(EMPTY);
  const [epOpen, setEpOpen] = useState(false);
  const [emblaRef, emblaApi] = useEmblaCarousel(OPTIONS);
  const pending = useRef(false);
  const returnFocus = useRef(null);
  const playerRef = useRef(null);
  const apiRef = useRef(null);

  useEffect(() => { apiRef.current = emblaApi; }, [emblaApi]);

  useEffect(() => {
    const sync = event => {
      const next = { ...EMPTY, ...event.detail };
      const wasPending = pending.current;
      pending.current = false;
      setModel(next);
      if (wasPending) requestAnimationFrame(() => apiRef.current?.scrollTo(1, true));
    };
    const closeEpisodes = () => setEpOpen(false);
    window.addEventListener('podcast:player-sync', sync);
    window.addEventListener('podcast:episodes-close', closeEpisodes);
    return () => {
      window.removeEventListener('podcast:player-sync', sync);
      window.removeEventListener('podcast:episodes-close', closeEpisodes);
    };
  }, []);

  useEffect(() => {
    if (!emblaApi) return;
    const settle = () => {
      if (pending.current) return;
      const selected = emblaApi.selectedScrollSnap();
      if (selected === 1) return;
      pending.current = true;
      send('podcast:player-step', { direction: selected === 0 ? -1 : 1 });
    };
    emblaApi.on('settle', settle);
    return () => emblaApi.off('settle', settle);
  }, [emblaApi]);

  useEffect(() => {
    if (!emblaApi) return;
    let frame = 0;
    const body = playerRef.current?.querySelector('.pBody');
    const syncGeometry = () => {
      if (body) playerRef.current?.style.setProperty('--p-body-height', `${body.offsetHeight}px`);
    };
    const centerCurrent = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const viewport = emblaApi.rootNode();
        if (!model.open || !viewport.clientWidth || !viewport.clientHeight) return;
        syncGeometry();
        emblaApi.reInit();
        emblaApi.scrollTo(1, true);
      });
    };
    centerCurrent();
    const observer = window.ResizeObserver ? new ResizeObserver(centerCurrent) : null;
    observer?.observe(emblaApi.rootNode());
    if (body) observer?.observe(body);
    window.addEventListener('resize', centerCurrent);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', centerCurrent);
    };
  }, [emblaApi, model.open, model.current?.id]);

  useEffect(() => {
    const active = !!model.open && epOpen;
    document.body.classList.toggle('pod-ep-open', active);
    return () => document.body.classList.remove('pod-ep-open');
  }, [model.open, epOpen]);

  useEffect(() => {
    if (!model.open) { setEpOpen(false); return; }
    if (epOpen) send('podcast:episodes-open');
  }, [model.open, model.current?.id, epOpen]);

  useEffect(() => {
    if (!model.open) return;
    returnFocus.current = document.activeElement;
    const player = playerRef.current;
    player?.querySelector('#podFullExit')?.focus({ preventScroll: true });
    const trap = event => {
      if (event.key !== 'Tab' || document.querySelector('.modal-bg.on')) return;
      const scope = epOpen ? player?.querySelector('#podFullEpPanel') : player;
      if (!scope) return;
      const items = [...scope.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),[tabindex="0"]')]
        .filter(element => element.getClientRects().length);
      if (!items.length) return;
      const first = items[0], last = items.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', trap);
    return () => {
      document.removeEventListener('keydown', trap);
      const target = returnFocus.current;
      if (target?.isConnected) target.focus({ preventScroll: true });
    };
  }, [model.open, epOpen]);

  useEffect(() => {
    if (!model.open) return;
    const root = playerRef.current;
    const seek = root?.querySelector('#podFullSeek');
    if (seek) {
      const duration = Number(model.duration) || 0;
      seek.disabled = !duration;
      seek.value = duration ? String(Math.round(Math.max(0, Math.min(1, (Number(model.time) || 0) / duration)) * 1000)) : '0';
    }
    const curEl = root?.querySelector('#podFullCur');
    if (curEl) curEl.textContent = fmtTime(model.time);
    const durEl = root?.querySelector('#podFullDur');
    if (durEl) durEl.textContent = model.duration ? fmtTime(model.duration) : '--:--';
    const vol = root?.querySelector('#podFullVol');
    if (vol && document.activeElement !== vol) vol.value = String(model.muted ? 0 : Number(model.volume) || 0);
    const volPct = root?.querySelector('#podFullVolPct');
    if (volPct) volPct.textContent = `${Math.round((model.muted ? 0 : Number(model.volume) || 0) * 100)}%`;
  }, [model.open, model.current?.id, model.time, model.duration, model.volume]);

  const current = model.current;
  const loading = !!model.loading;
  const playing = !!model.playing;
  const stateText = loading ? 'CARGANDO…' : playing ? 'EN REPRODUCCIÓN' : 'EN PAUSA';

  return (
    <div
      id="podcastPlayer"
      ref={playerRef}
      class={epOpen ? 'podEpOpen' : ''}
      role="dialog"
      aria-modal={model.open ? 'true' : undefined}
      aria-labelledby="podFullName"
      aria-hidden={model.open ? 'false' : 'true'}
      hidden={!model.open}
    >
      <div class="pDedicated podDedicated">
        <header class="pHead">
          <button type="button" class="pExit" id="podFullExit" onClick={() => send('podcast:player-close')} aria-label="Volver y cerrar el podcast" title="Volver">
            <ArrowLeft size={24} className="uiIcon" aria-hidden="true" />
          </button>
          <button type="button" class="pNow" id="podFullEpsBtn" onClick={() => setEpOpen(value => !value)} aria-label="Episodios" aria-controls="podFullEpPanel" aria-expanded={epOpen ? 'true' : 'false'} aria-pressed={epOpen ? 'true' : 'false'} title="Episodios"><Headphones size={24} className="uiIcon" aria-hidden="true" /></button>
        </header>

        <div class="pCarousel" ref={emblaRef} aria-label="Carrusel de podcasts">
          <div class="pCarouselContainer">
            <Neighbour item={model.previous} />
            <div class="pSlide pSlideCurrent">
              <article class="pCurrent">
                <div class="pcover podPcover" id="podFullCover" style={{ '--h': current?.h ?? 210 }}>
                  {current?.title ? <span>{current.title.slice(0, 2).toUpperCase()}</span> : <Mic size={32} className="uiIcon" aria-hidden="true" />}
                  {current?.image && <img src={current.image} alt="" loading="eager" onError={event => { event.currentTarget.style.display = 'none'; }} />}
                </div>
                <div class="pBody">
                  <div class="pInfo">
                    <div class="pStatusRow">
                      <span class={`pill${playing ? ' live' : loading ? ' busy' : ''}`} id="podFullPill"><i></i><span>{stateText}</span></span>
                      <span class="pnote" id="podFullNote">{current?.note || 'Podcast'}</span>
                    </div>
                    <h2 id="podFullName" class="pname">{current?.title || 'Podcast'}</h2>
                    <div id="podFullSub" class="psub">{current?.sub || ''}</div>
                  </div>

                  <div class="pTransport" aria-label="Controles de reproducción" onMouseDown={keepGesture} onTouchStart={keepGesture}>
                    <button type="button" class="pico" id="podFullPrev" title="Podcast anterior" aria-label="Podcast anterior">
                      <SkipBack size={24} className="uiIcon" fill="currentColor" aria-hidden="true" />
                    </button>
                    <button type="button" class="pplay" id="podFullPlay" title="Reproducir / pausa" aria-label={playing ? 'Pausar podcast' : 'Reproducir podcast'}>
                      {loading
                        ? <span aria-hidden="true">…</span>
                        : playing
                          ? <Pause size={28} className="uiIcon" fill="currentColor" aria-hidden="true" />
                          : <Play size={28} className="uiIcon" fill="currentColor" aria-hidden="true" />}
                    </button>
                    <button type="button" class="pico" id="podFullNext" title="Siguiente podcast" aria-label="Siguiente podcast">
                      <SkipForward size={24} className="uiIcon" fill="currentColor" aria-hidden="true" />
                    </button>
                  </div>

                  <div class="pSeekRow podFullSeekRow" onMouseDown={keepGesture} onTouchStart={keepGesture}>
                    <span id="podFullCur">00:00</span>
                    <input id="podFullSeek" type="range" min="0" max="1000" step="1" defaultValue="0" disabled aria-label="Progreso del podcast" />
                    <span id="podFullDur">--:--</span>
                  </div>

                  <div class="pActions" aria-label="Opciones del podcast" onMouseDown={keepGesture} onTouchStart={keepGesture}>
                    <button type="button" class={`pAction${model.sleepActive ? ' on sleep-on' : ''}`} id="podFullSleep" title="Temporizador de apagado" aria-label="Temporizador de apagado" aria-haspopup="dialog" aria-pressed={model.sleepActive ? 'true' : 'false'}><Timer size={24} className="uiIcon" aria-hidden="true" /></button>
                    <button type="button" class={`pAction${model.favorite ? ' on fav' : ''}`} id="podFullFav" title="Añadir a favoritos" aria-label="Añadir a favoritos" aria-pressed={model.favorite ? 'true' : 'false'}>
                      <Star size={24} className="uiIcon" fill={model.favorite ? 'currentColor' : 'none'} aria-hidden="true" />
                    </button>
                    <button type="button" class="pAction" id="podFullShare" title="Compartir podcast" aria-label="Compartir podcast">
                      <Share2 size={24} className="uiIcon" aria-hidden="true" />
                    </button>
                  </div>

                  <div class="pVolume" onMouseDown={keepGesture} onTouchStart={keepGesture}>
                    <button type="button" class="pAction" id="podFullMute" title="Silenciar" aria-label="Silenciar">
                      {model.muted || !Number(model.volume) ? <VolumeX size={24} className="uiIcon" aria-hidden="true" /> : <Volume2 size={24} className="uiIcon" aria-hidden="true" />}
                    </button>
                    <input id="podFullVol" type="range" min="0" max="1" step="0.01" defaultValue="0.8" title="Volumen" aria-label="Volumen" />
                    <output id="podFullVolPct" for="podFullVol">80%</output>
                  </div>
                  <p class="pGestureHint">Desliza para cambiar de podcast</p>
                </div>
              </article>
            </div>
            <Neighbour item={model.next} />
          </div>
        </div>
      </div>

      <aside id="podFullEpPanel" aria-label="Episodios del podcast" aria-hidden={epOpen ? 'false' : 'true'}>
        <div class="podEpPanelHead">
          <div class="min-w-0 flex-1">
            <h3 id="podFullEpTitle">Episodios</h3>
            <p id="podFullEpSub" class="podEpSub"></p>
          </div>
          <button type="button" class="btn" id="podFullEpClose" onClick={() => setEpOpen(false)} aria-label="Cerrar episodios"><X size={24} className="uiIcon" aria-hidden="true" /></button>
        </div>
        <div class="podSearchBox podEpSearchBox">
          <span aria-hidden="true">🔎</span>
          <input id="podFullEpSearch" class="inp" type="search" inputmode="search" enterkeyhint="search" placeholder="Buscar episodio por título…" aria-label="Buscar episodios" autocomplete="off" />
        </div>
        <div id="podFullEpBody" class="podFullEpBody"></div>
      </aside>
    </div>
  );
}
