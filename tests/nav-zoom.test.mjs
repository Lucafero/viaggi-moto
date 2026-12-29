import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('la barra inferiore compensa lo zoom visuale', () => {
  assert.match(html, /window\.visualViewport/);
  assert.match(html, /--nav-x/);
  assert.match(html, /--nav-y/);
  assert.match(html, /--nav-scale/);
  assert.match(html, /transform-origin:bottom left/);
  assert.match(html, /vv\.addEventListener\('resize'/);
  assert.match(html, /vv\.addEventListener\('scroll'/);
  assert.match(html, /grid-template-columns:repeat\(5,minmax\(0,1fr\)\)/);
  assert.match(html, /--nav-width/);
  assert.match(html, /overflow-x:clip/);
});
