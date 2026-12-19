// Keep the original curio:// desktop deep-link contract. Only deliberate selection
// captures include page text. No script is injected into the current page.
export function makeDraft(tab, info = {}) {
  const isLink = info.menuItemId === 'link';
  const isQuote = info.menuItemId === 'selection';
  const source = isLink ? info.linkUrl : (info.pageUrl || tab?.url);
  let page;
  try {
    page = new URL(source);
  } catch {
    throw new Error('Open a web page or choose a web link to clip.');
  }
  if (!['http:', 'https:'].includes(page.protocol) || page.username || page.password) {
    throw new Error('Choose an HTTP or HTTPS link without embedded credentials.');
  }
  if (page.href.length > 4096) {
    throw new Error('This address is too long. Try a shorter share link from the website.');
  }

  // A link destination is different from the current tab. Avoid using the
  // article's title as the title of a reference inside it.
  const title = (isLink ? '' : String(tab?.title || '').trim()).slice(0, 500) || page.hostname;
  const notes = isQuote ? String(info.selectionText || '').trim() : '';
  if (isQuote && !notes) throw new Error('Select a passage on the page and try again.');
  const deepLink = new URL('curio://save');
  deepLink.search = new URLSearchParams({ url: page.href, title, notes }).toString();
  if (notes.length > 6000 || deepLink.href.length > 24000) {
    throw new Error('This clipping is too long. Select a shorter passage or paste it into Mimati.');
  }
  return { title, domain: page.hostname, deepLink: deepLink.href };
}
