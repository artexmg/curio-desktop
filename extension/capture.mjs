// Set only for a trusted, self-hosted Mimati web installation.
export const WEB_APP = '';

export function makeCapture(values) {
  const rawUrl = String(values.url || '').trim();
  if (rawUrl.length > 4096) throw new Error('This page address is too long to clip.');
  let url;
  try { url = new URL(rawUrl); } catch { throw new Error('Enter a valid website address.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) {
    throw new Error('Only public-style http or https page addresses can be clipped.');
  }
  return {
    url: url.href,
    title: String(values.title || '').trim().slice(0, 300) || url.hostname,
    why: String(values.why || '').trim().slice(0, 2000),
    notes: String(values.notes || '').trim().slice(0, 6000)
  };
}

export function desktopCaptureUrl(capture) {
  const result = new URL('curio://save');
  result.search = new URLSearchParams(makeCapture(capture)).toString();
  if (result.href.length > 24000) {
    throw new Error('This clipping is too long for a desktop link. Shorten the notes and try again.');
  }
  return result.href;
}

export function webCaptureUrl(capture, destination = WEB_APP) {
  if (!destination) throw new Error('No web destination configured.');
  const target = new URL(destination);
  if (target.protocol !== 'https:' || target.username || target.password || target.search || target.hash) {
    throw new Error('Configure a trusted HTTPS destination without credentials, query or fragment.');
  }
  target.hash = 'capture=' + encodeURIComponent(JSON.stringify(makeCapture(capture)));
  return target.href;
}
