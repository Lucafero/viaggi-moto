import test from 'node:test';
import assert from 'node:assert/strict';
import { extractNoteLinks, noteTextWithoutLinks } from '../src/note-links.js';

test('estrae Park4Night e Google Maps dalle note', () => {
  const links = extractNoteLinks('DORMIRE: Camping Joan. Park4Night: https://park4night.com/es/place/61395 Maps: https://www.google.com/maps/search/?api=1&query=Camping+Joan');
  assert.deepEqual(links, [
    { url: 'https://park4night.com/es/place/61395', label: 'Park4Night' },
    { url: 'https://www.google.com/maps/search/?api=1&query=Camping+Joan', label: 'Google Maps' },
  ]);
});

test('toglie punteggiatura finale e duplicati', () => {
  const links = extractNoteLinks('Vedi (https://ioverlander.com/places/123). Ancora https://ioverlander.com/places/123.');
  assert.deepEqual(links, [{ url: 'https://ioverlander.com/places/123', label: 'iOverlander' }]);
});

test('non trasforma schemi pericolosi in link', () => {
  assert.deepEqual(extractNoteLinks('javascript:alert(1) data:text/html,ciao'), []);
});

test('nasconde gli indirizzi lunghi dal testo mostrato', () => {
  assert.equal(
    noteTextWithoutLinks('DORMIRE: Camping Joan. Park4Night: https://park4night.com/es/place/61395 Alt. La Llosa: https://park4night.com/es/place/17123'),
    'DORMIRE: Camping Joan. Park4Night: Alt. La Llosa:',
  );
});
