import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyRadioSelection, normalizeRadioSelection, toggleRadioSelection, radioBrowserRequests, radioSelectionKey } from '../../src/services/onlineRadio.js';

test('Conjunto completo es exclusivo y el resto admite multiselección', () => {
  let selection = emptyRadioSelection();
  selection = toggleRadioSelection(selection, 'countries', 'ES', true);
  selection = toggleRadioSelection(selection, 'countries', 'FR', true);
  selection = toggleRadioSelection(selection, 'filters', '247', true);
  assert.deepEqual(selection.countries, ['ES', 'FR']);
  assert.deepEqual(selection.filters, ['247']);

  selection = toggleRadioSelection(selection, 'all', '', true);
  assert.deepEqual(selection, { all: true, countries: [], filters: [] });
  assert.deepEqual(toggleRadioSelection(selection, 'countries', 'DE', true), selection);
  assert.deepEqual(toggleRadioSelection(selection, 'all', '', false), emptyRadioSelection());
});

test('Radio Browser consulta solo los países y etiquetas elegidos', () => {
  const requests = radioBrowserRequests({ countries: ['ES', 'FR'], filters: ['rock', '247'] });
  assert.equal(requests.length, 4);
  assert.deepEqual(requests.map(request => [request.params.countrycode, request.params.tag]), [
    ['ES', '24/7'], ['ES', 'rock'], ['FR', '24/7'], ['FR', 'rock'],
  ]);
  assert.ok(requests.every(request => request.params.hidebroken === 'true' && request.paginate));
});

test('Top 100 limita las consultas y no pagina el catálogo completo', () => {
  const requests = radioBrowserRequests({ filters: ['top100'] });
  assert.equal(requests.length, 1);
  assert.equal(requests[0].limit, 100);
  assert.equal(requests[0].paginate, false);
  assert.equal(requests[0].params.countrycode, undefined);

  const complete = radioBrowserRequests({ all: true });
  assert.equal(complete[0].paginate, true);
  assert.equal(complete[0].limit, 10000);
});

test('La selección se normaliza y genera claves de caché estables', () => {
  const a = normalizeRadioSelection({ countries: ['FR', 'ES', 'FR'], filters: ['rock', 'inventado', 'rock'] });
  const b = normalizeRadioSelection({ countries: ['ES', 'FR'], filters: ['rock'] });
  assert.deepEqual(a, { all: false, countries: ['ES', 'FR'], filters: ['rock'] });
  assert.equal(radioSelectionKey(a), radioSelectionKey(b));
  assert.deepEqual(radioBrowserRequests(emptyRadioSelection()), []);
});
