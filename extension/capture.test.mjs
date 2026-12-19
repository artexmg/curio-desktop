import test from 'node:test';
import assert from 'node:assert/strict';
import { makeCapture, desktopCaptureUrl, webCaptureUrl } from './capture.mjs';
import { parseCapture } from '../desktop/library.cjs';

test('a single note with an appended selection reaches the desktop and web editors intact', () => {
  const values = {url: 'https://example.com/article', title: 'Cámara', notes: 'Film idea\n\nA passage with & and ñ.'};
  const expected = {...values, why: ''};
  assert.deepEqual(parseCapture(desktopCaptureUrl(values)), expected);
  const web = new URL(webCaptureUrl(values, 'https://example.org/'));
  assert.deepEqual(JSON.parse(decodeURIComponent(web.hash.slice('#capture='.length))), expected);
});

test('rejects executable URLs and credential-bearing addresses', () => {
  for (const url of ['javascript:alert(1)', 'file:///etc/passwd', 'data:text/html,x', 'https://user:secret@example.com', 'not a url']) {
    assert.throws(() => makeCapture({ url }));
  }
});

test('desktop preserves URL parameters and Unicode notes as independent fields', () => {
  const capture = { url: 'https://example.com/path?a=1&b=2#part', title: 'Una receta — limón 🍋', why: 'Try & compare', notes: 'A + B = C\n# details' };
  const result = new URL(desktopCaptureUrl(capture));
  assert.equal(result.protocol, 'curio:');
  assert.equal(result.hostname, 'save');
  assert.deepEqual(Object.fromEntries(result.searchParams), capture);
});

test('web fragment safely round-trips symbols and quotes', () => {
  const capture = makeCapture({ url: 'https://youtube.com/watch?v=abc', title: '"An aria"', why: 'Opera / music', notes: '<script>literal note</script> # ?' });
  const result = new URL(webCaptureUrl(capture, 'https://example.org/curio/'));
  assert.equal(result.origin + result.pathname, 'https://example.org/curio/');
  assert.equal(result.search, '');
  assert.deepEqual(JSON.parse(decodeURIComponent(result.hash.slice('#capture='.length))), capture);
});

test('bounds captures and refuses overlong desktop protocol URLs', () => {
  const capture = makeCapture({ url: 'https://example.com', title: 'x'.repeat(400), why: 'w'.repeat(3000), notes: 'n'.repeat(7000) });
  assert.equal(capture.title.length, 300);
  assert.equal(capture.why.length, 2000);
  assert.equal(capture.notes.length, 6000);
  assert.throws(() => desktopCaptureUrl({ ...capture, notes: '🍋'.repeat(3000) }), /too long/);
});

test('web capture has no default host and rejects unsafe destinations', () => {
  const capture = { url: 'https://example.org/' };
  assert.throws(() => webCaptureUrl(capture), /No web destination/);
  for (const destination of ['http://example.org', 'https://user@example.org/', 'https://example.org/#share', 'https://example.org/?a=1', 'javascript:bad()']) {
    assert.throws(() => webCaptureUrl(capture, destination));
  }
});
