(function (root) {
  'use strict';

  // Use only fields already selected for the attached page. Mail clients can
  // discard CSS, so retain the reading order, numbers and domains as text.
  const limit = 3;
  const colibri = {paper:'#f1faf7', ink:'#003b3d', body:'#264f50', muted:'#416663', link:'#006765', rule:'#c9e2dc', accent:'#ff781e'};
  const amate = {paper:'#fcf6e9', ink:'#263d29', body:'#455a4b', muted:'#58674f', link:'#93482c', rule:'#e0dac8', accent:'#c95a30'};
  const serif = 'font-family:Georgia,Times New Roman,serif';
  const sans = 'font-family:Arial,Helvetica,sans-serif';
  const table = 'role="presentation" width="100%" border="0" cellspacing="0" cellpadding="0"';
  const escape = value => value.replace(/[&<>"']/g, char =>
    ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'})[char]);

  function clean(value, max, multiline = false) {
    if (typeof value !== 'string') return '';
    const text = value.slice(0, max + 1).replace(/[\ud800-\udfff]/gu, '').replace(/\r\n?/g, '\n')
      .replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g, '').trim();
    const clipped = text && value.length > max ? text.slice(0, max - 1).replace(/[\ud800-\udbff]$/, '').trimEnd() + '…' : text;
    return multiline ? clipped : clipped.replace(/\s+/g, ' ');
  }

  function card(item, index) {
    const raw = item?.url;
    if (typeof raw !== 'string' || raw.length > 16000 || !/^https?:\/\//i.test(raw) ||
        /[\s\\\x00-\x1f\x7f]/.test(raw)) throw Error('Check the selected web links.');
    const url = root.CurioModel.safeUrl(raw);
    if (!url || url.length > 16000) throw Error('Check the selected web links.');
    const domain = root.CurioModel.domain(url);
    const tags = Array.isArray(item.tags) ? item.tags.slice(0, 3).map(tag => clean(tag, 50)).filter(Boolean) : [];
    return {
      number:String(index + 1).padStart(2, '0'), url, domain,
      title:clean(item.title, 120) || domain, note:clean(item.notes, 160), tags:tags.join(' · ')
    };
  }

  function preview(data) {
    const items = data?.items;
    const total = data?.total ?? items?.length;
    if (!Array.isArray(items) || !Number.isInteger(total) || !total || total < items.length ||
        total > 20000 || items.length < Math.min(total, limit)) throw Error('Check the selected cards.');
    const cards = Array.from(items.slice(0, limit), card);
    const title = clean(data.title, 80) || 'Shared collection';
    const author = clean(data.author, 80);
    const message = clean(data.message, 280, true);
    const count = total + (total === 1 ? ' find' : ' finds');
    const more = total - cards.length;
    const remaining = more ? `Plus ${more} more in the attached collection.` : '';
    const invitation = 'Open the attached HTML file in a browser or drag it into Mimati to keep the collection.';
    const project = root.CurioModel.PROJECT_URL;
    const color = data.theme === 'amate' ? amate : colibri;
    const rowStyle = `border-bottom:1px solid ${color.rule};padding:15px 0`;
    const rows = cards.map(c => `
      <tr>
        <td width="38" valign="top" style="${rowStyle};width:38px;${serif};font-size:18px;line-height:26px;color:${color.link}"><em>${c.number}</em></td>
        <td valign="top" style="${rowStyle};${sans};font-size:14px;line-height:21px;color:${color.body}">
          <a href="${escape(c.url)}" target="_blank" rel="noopener noreferrer" style="${serif};font-size:21px;line-height:26px;color:${color.link};text-decoration:underline">${escape(c.title)}</a><br>
          <span style="color:${color.muted};font-size:13px">${escape(c.domain)}</span>
          ${c.note ? `<div style="padding-top:6px" dir="auto">${escape(c.note)}</div>` : ''}
          ${c.tags ? `<div style="padding-top:6px;font-size:13px;color:${color.link}">${escape(c.tags)}</div>` : ''}
        </td>
      </tr>`).join('');
    const html = `<table ${table} align="center" style="max-width:600px;table-layout:fixed;border-collapse:collapse;word-wrap:break-word;overflow-wrap:anywhere">
      <tr><td bgcolor="${color.paper}" style="background-color:${color.paper};padding:18px 22px 22px;${sans};color:${color.ink}">
        <table ${table} style="border-collapse:collapse">
          <tr>
            <td style="${serif};color:${color.ink};font-weight:bold;letter-spacing:-1px;font-size:27px">mimati</td>
            <td align="right" style="${sans};color:${color.muted};font-size:11px;letter-spacing:1.5px;text-transform:uppercase">${count}</td>
          </tr>
        </table>
        <div style="padding-top:20px;${serif};font-size:32px;line-height:37px;letter-spacing:-0.5px" dir="auto">${escape(title)}</div>
        ${author ? `<div style="padding-top:8px;${sans};color:${color.muted};font-size:14px;line-height:20px">Curated by <strong>${escape(author)}</strong></div>` : ''}
        ${message ? `<div dir="auto" style="margin-top:12px;border-left:3px solid ${color.accent};padding-left:12px;${serif};font-size:19px;font-style:italic;line-height:26px;color:${color.link}">${escape(message).replace(/\n/g, '<br>')}</div>` : ''}
      </td></tr>
      <tr><td bgcolor="#ffffff" style="background-color:#ffffff;padding:0 22px">
        <table ${table} style="table-layout:fixed;border-collapse:collapse">${rows}</table>
        ${remaining ? `<div style="padding:12px 0;${sans};font-size:14px;color:${color.muted}">${remaining}</div>` : ''}
      </td></tr>
      <tr><td bgcolor="${color.paper}" style="background-color:${color.paper};padding:16px 22px;${sans};font-size:14px;line-height:21px;color:${color.body}">
        ${invitation}<br>
        <a href="${project}" target="_blank" rel="noopener noreferrer" style="color:${color.link};font-weight:bold;text-decoration:underline">Get Mimati</a>
      </td></tr>
    </table>`;
    const text = [
      [title, author && 'Curated by ' + author, count].filter(Boolean).join('\n'),
      message,
      ...cards.map(c => [c.number + '  ' + c.title, c.url, c.note, c.tags].filter(Boolean).join('\n')),
      remaining, invitation, 'Get Mimati  ' + project
    ].filter(Boolean).join('\n\n');
    return {html, text};
  }

  root.MimatiMail = Object.freeze({preview});
})(globalThis);
