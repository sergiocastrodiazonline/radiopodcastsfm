import { useEffect, useRef, useState } from 'preact/hooks';
import { ArrowLeft, AudioLines, Mic, Music, Radio, Timer } from 'lucide-react';
import { useEmblaCarousel } from '../hooks/useEmblaCarousel.js';

const OPTIONS = {
  align: 'center',
  containScroll: false,
  dragFree: false,
  duration: 20,
  loop: false,
  startIndex: 1,
};

const EMPTY = { open: false, current: null, previous: null, next: null, recentStations: [], songs: [] };
const send = (name, detail) => window.dispatchEvent(new CustomEvent(name, { detail }));
const keepControlGesture = event => event.stopPropagation();
function Neighbour({ station }) {
  const initials = (station?.n || '').slice(0, 2).toUpperCase();
  return (
    <div class="pSlide pSlideNeighbour" aria-hidden="true">
      <div class="pNeighbour">
        <div class="pNeighbourCover">
          {initials ? <span>{initials}</span> : <Radio size={32} className="uiIcon" />}
          {station?.playerImage && <img src={station.playerImage} alt="" loading="eager" onError={event => { event.currentTarget.style.display = 'none'; }} />}
        </div>
        <div class="pNeighbourBody"></div>
      </div>
    </div>
  );
}

export default function Player() {
  const [model, setModel] = useState(EMPTY);
  const [emblaRef, emblaApi] = useEmblaCarousel(OPTIONS);
  const pending = useRef(false);
  const returnFocus = useRef(null);
  const playerRef = useRef(null);

  useEffect(() => {
    const sync = event => {
      const next = { ...EMPTY, ...event.detail };
      pending.current = false;
      setModel(next);
    };
    window.addEventListener('radio:player-sync', sync);
    return () => window.removeEventListener('radio:player-sync', sync);
  }, []);

  useEffect(() => {
    if (!emblaApi) return;
    const settle = () => {
      if (pending.current) return;
      const selected = emblaApi.selectedScrollSnap();
      if (selected === 1) return;
      pending.current = true;
      send('radio:player-step', { direction: selected === 0 ? -1 : 1 });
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
    if (!model.open) return;
    returnFocus.current = document.activeElement;
    const player = playerRef.current;
    player?.querySelector('#btnExit')?.focus({ preventScroll: true });
    const trap = event => {
      if (event.key !== 'Tab' || document.querySelector('.modal-bg.on')) return;
      const items = [...player.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),summary,[tabindex="0"]')]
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
  }, [model.open]);

  return (
    <div
      id="player"
      ref={playerRef}
      role="dialog"
      aria-modal={model.open ? 'true' : undefined}
      aria-labelledby="pName"
      aria-hidden={model.open ? 'false' : 'true'}
      hidden={!model.open}
    >
      <div class="pDedicated">
        <header class="pHead">
          <button type="button" class="pExit" id="btnExit" onClick={() => send('radio:player-close')} aria-label="Volver y cerrar la emisora" title="Volver">
            <ArrowLeft size={24} className="uiIcon" aria-hidden="true" />
          </button>
          <button type="button" class="pNow" id="btnNow" onClick={() => send('radio:now-toggle')} aria-label="Ahora suena" aria-controls="np" title="Ahora suena"><Music size={24} className="uiIcon" aria-hidden="true" /></button>
        </header>

        <div class="pCarousel" ref={emblaRef} aria-label="Carrusel de emisoras">
          <div class="pCarouselContainer">
            <Neighbour station={model.previous} />
            <div class="pSlide pSlideCurrent">
              <article class="pCurrent">
                <div class="pcover" id="pCover"><Radio size={32} className="uiIcon" aria-hidden="true" /></div>
                <div class="pBody">
                  <div class="pInfo">
                    <div class="pStatusRow">
                      <span class="pill" id="pPill"><i></i><span id="pState">EN ESPERA</span></span>
                      <span class="pnote" id="pNote">• Directo</span>
                    </div>
                    <h2 id="pName" class="pname">Selecciona una emisora</h2>
                    <div id="pSub" class="psub"><Mic size={16} className="uiIcon" aria-hidden="true" /> Radio Browser</div>
                  </div>

                  <div class="pTransport" aria-label="Controles de reproducción" onMouseDown={keepControlGesture} onTouchStart={keepControlGesture}>
                    <button type="button" class="pico" id="btnPrev" title="Emisora anterior" aria-label="Emisora anterior"></button>
                    <button type="button" class="pplay" id="btnPlay" title="Reproducir / pausa" aria-label="Reproducir o pausar"></button>
                    <button type="button" class="pico" id="btnNext" title="Siguiente emisora" aria-label="Siguiente emisora"></button>
                  </div>

                  <div class="pActions" id="pActions" aria-label="Opciones de la emisora" onMouseDown={keepControlGesture} onTouchStart={keepControlGesture}>
                    <button type="button" class="pAction" id="btnSleep" data-label="Temporizador" title="Temporizador de apagado" aria-label="Temporizador de apagado" aria-haspopup="dialog" aria-pressed="false"><Timer size={24} className="uiIcon" aria-hidden="true" /></button>
                    <button type="button" class="pAction" id="btnEq" data-label="Ecualizador" title="Ecualizador" aria-label="Ecualizador" aria-haspopup="dialog" aria-pressed="false"><AudioLines size={24} className="uiIcon" aria-hidden="true" /></button>
                    <button type="button" class="pAction" id="btnFav" data-label="Favorita" title="Añadir a favoritas" aria-label="Añadir a favoritas"></button>
                    <button type="button" class="pAction" id="btnCopyStream" data-label="Copiar stream" title="Copiar dirección del stream" aria-label="Copiar dirección del stream" onClick={() => send('radio:copy-stream')}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg></button>
                    <button type="button" class="pAction" id="btnShare" data-label="Compartir" title="Compartir emisora" aria-label="Compartir emisora"></button>
                    <button type="button" class="pAction" id="btnCast" data-label="Enviar" title="Enviar a Chromecast, Bluetooth o teléfono" aria-label="Enviar a Chromecast, Bluetooth o teléfono"></button>
                    <button type="button" class="pAction" id="btnRecord" data-label="Grabar" title="Iniciar grabación" aria-label="Iniciar grabación" aria-describedby="pRecordHint" aria-pressed="false"></button>
                  </div>

                  <p class="pRecordHint" id="pRecordHint" role="status" aria-live="polite" hidden>Sin proxy CORS no se puede grabar. Configúralo en Opciones.</p>

                  <div class="pRecord" id="pRecord" role="status" aria-live="polite" hidden>
                    <span class="pRecordDot" aria-hidden="true"></span>
                    <span id="pRecordState">Grabando</span>
                    <time id="pRecordTime">00:00</time>
                    <button type="button" class="pRecordBtn" id="btnRecordPause" title="Pausar grabación" aria-label="Pausar grabación"></button>
                    <button type="button" class="pRecordBtn stop" id="btnRecordStop" title="Detener y guardar" aria-label="Detener y guardar"></button>
                  </div>

                  <div class="pVolume" onMouseDown={keepControlGesture} onTouchStart={keepControlGesture}>
                    <button type="button" class="pAction" id="btnMute" title="Silenciar" aria-label="Silenciar"></button>
                    <input id="vol" type="range" min="0" max="1" step="0.01" defaultValue="1" title="Volumen" aria-label="Volumen" />
                    <output id="volPct" for="vol">100%</output>
                  </div>
                  <p class="pGestureHint">Desliza para cambiar de emisora</p>
                </div>
              </article>
            </div>
            <Neighbour station={model.next} />
          </div>
        </div>
      </div>
    </div>
  );
}
