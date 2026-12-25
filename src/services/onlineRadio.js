export const RADIO_FILTERS = Object.freeze([
  { id: 'top100', label: 'Top 100 mundial', description: 'Las 100 más votadas; con países, el top de tu selección.' },
  { id: '247', label: '24/7', description: 'Emisoras que identifican su programación como continua.', tag: '24/7' },
  { id: 'music', label: 'Música', description: 'Emisoras etiquetadas como musicales.', tag: 'music' },
  { id: 'pop', label: 'Pop', description: 'Pop nacional e internacional.', tag: 'pop' },
  { id: 'rock', label: 'Rock', description: 'Rock y sus distintos estilos.', tag: 'rock' },
  { id: 'jazz', label: 'Jazz', description: 'Jazz, swing y estilos relacionados.', tag: 'jazz' },
  { id: 'classical', label: 'Clásica', description: 'Música clásica y ópera.', tag: 'classical' },
  { id: 'electronic', label: 'Electrónica', description: 'Dance, techno y música electrónica.', tag: 'electronic' },
  { id: 'news', label: 'Noticias', description: 'Actualidad e información.', tag: 'news' },
  { id: 'sports', label: 'Deportes', description: 'Deportes y retransmisiones.', tag: 'sports' },
]);

export function emptyRadioSelection() {
  return { all: false, countries: [], filters: [] };
}

export function normalizeRadioSelection(value) {
  const source = value && typeof value === 'object' ? value : {};
  if (source.all === true) return { all: true, countries: [], filters: [] };
  const valid = new Set(RADIO_FILTERS.map(filter => filter.id));
  return {
    all: false,
    countries: [...new Set(Array.isArray(source.countries) ? source.countries.map(String).filter(Boolean) : [])].sort(),
    filters: [...new Set(Array.isArray(source.filters) ? source.filters.filter(id => valid.has(id)) : [])].sort(),
  };
}

/** «Conjunto completo» es exclusivo; el resto de opciones se puede combinar. */
export function toggleRadioSelection(value, group, option, selected) {
  const current = normalizeRadioSelection(value);
  if (group === 'all') return selected ? { all: true, countries: [], filters: [] } : emptyRadioSelection();
  if (current.all || (group !== 'countries' && group !== 'filters')) return current;
  const values = new Set(current[group]);
  if (selected) values.add(String(option)); else values.delete(String(option));
  return normalizeRadioSelection({ ...current, [group]: [...values] });
}

export function radioSelectionKey(value) {
  return JSON.stringify(normalizeRadioSelection(value));
}

/**
 * Una consulta por cada pareja país/etiqueta. Los resultados se unen después.
 * Top 100 limita cada consulta y también el resultado final, no descarga el catálogo entero.
 */
export function radioBrowserRequests(value) {
  const selection = normalizeRadioSelection(value);
  const base = { hidebroken: 'true', order: 'votes', reverse: 'true' };
  if (selection.all) return [{ params: { ...base }, limit: 10000, paginate: true }];
  if (!selection.countries.length && !selection.filters.length) return [];
  const top100 = selection.filters.includes('top100');
  const tags = RADIO_FILTERS.filter(filter => selection.filters.includes(filter.id) && filter.tag).map(filter => filter.tag);
  const countries = selection.countries.length ? selection.countries : [''];
  const queries = tags.length ? tags : [''];
  const limit = top100 ? 100 : 10000;
  const requests = [];
  for (const countrycode of countries) {
    for (const tag of queries) {
      const params = { ...base };
      if (countrycode) params.countrycode = countrycode;
      if (tag) { params.tag = tag; params.tagExact = 'true'; }
      requests.push({ params, limit, paginate: !top100 });
    }
  }
  return requests;
}
