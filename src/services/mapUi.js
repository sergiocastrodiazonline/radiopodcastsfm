const listStates = new WeakMap();
const PAGE_SIZE = 60;

/** Pagina solo el DOM de la lista; no recorta puntos ni resultados del mapa. */
export function renderPagedMapList(list, items, itemHtml, emptyHtml) {
  const previous = listStates.get(list);
  if (previous?.items !== items) listStates.set(list, { items, shown: PAGE_SIZE });
  const state = listStates.get(list);
  const visible = items.slice(0, state.shown);
  const remaining = Math.max(0, items.length - visible.length);
  list.innerHTML = items.length
    ? visible.map(itemHtml).join('') + (remaining ? `<button type="button" class="mapListMore" data-map-more>Mostrar ${Math.min(PAGE_SIZE, remaining)} más · quedan ${remaining}</button>` : '')
    : emptyHtml;
  if (!previous) list.addEventListener('click', event => {
    if (!event.target.closest('[data-map-more]')) return;
    const current = listStates.get(list);
    current.shown += PAGE_SIZE;
    renderPagedMapList(list, current.items, itemHtml, emptyHtml);
  });
}

/** Bottom sheet táctil y con botón; en escritorio la lista permanece lateral. */
export function setupMapSheet(root, toggle) {
  const panel = root.querySelector('.radioMapStations,.tvMapStations');
  if (!panel || !toggle) return () => {};
  let startY = 0;
  let lastY = 0;
  let dragging = false;
  let activePointer;
  let suppressClick = false;
  let suppressTimer;
  const mobile = () => window.matchMedia('(max-width: 1023px)').matches;
  const setOpen = open => {
    panel.classList.toggle('is-open', open);
    root.classList.toggle('sheet-open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  toggle.addEventListener('click', event => {
    if (suppressClick) { suppressClick = false; event.preventDefault(); return; }
    if (mobile()) setOpen(!panel.classList.contains('is-open'));
  });
  toggle.addEventListener('pointerdown', event => {
    if (!mobile() || event.button !== 0 || !event.isPrimary) return;
    startY = lastY = event.clientY;
    activePointer = event.pointerId;
    dragging = true;
    toggle.setPointerCapture?.(event.pointerId);
    panel.classList.add('is-dragging');
  });
  toggle.addEventListener('pointermove', event => {
    if (!dragging || event.pointerId !== activePointer) return;
    lastY = event.clientY;
    const delta = lastY - startY;
    const open = panel.classList.contains('is-open');
    panel.style.setProperty('--sheet-drag', `${open ? Math.max(0, delta) : Math.min(0, delta)}px`);
  });
  const finish = (event, cancelled = false) => {
    if (!dragging || event.pointerId !== activePointer) return;
    dragging = false;
    activePointer = undefined;
    panel.classList.remove('is-dragging');
    panel.style.removeProperty('--sheet-drag');
    const delta = lastY - startY;
    if (!cancelled && Math.abs(delta) > 12) {
      suppressClick = true;
      clearTimeout(suppressTimer);
      suppressTimer = setTimeout(() => { suppressClick = false; }, 0);
      setOpen(delta < -45 || (panel.classList.contains('is-open') && delta < 45));
    }
  };
  toggle.addEventListener('pointerup', finish);
  toggle.addEventListener('pointercancel', event => finish(event, true));
  return () => {
    clearTimeout(suppressTimer);
    dragging = false;
    activePointer = undefined;
    panel.classList.remove('is-dragging');
    panel.style.removeProperty('--sheet-drag');
    setOpen(false);
  };
}
