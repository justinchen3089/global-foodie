// Tiny, safe markdown renderer (headings, lists, tables, quotes, images, links, bold/italic, code).
const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Exfiltration guard: the model's text can be steered by untrusted content (web pages, map data,
// menu photos). An image loads with no click, and a link can carry data in its address, so only
// these well-known hosts become images or clickable links. Anything else is shown as plain text.
const IMAGE_HOSTS = ['upload.wikimedia.org'];
const LINK_HOSTS = ['google.com', 'maps.google.com', 'goo.gl', 'openstreetmap.org', 'wikipedia.org', 'wikimedia.org', 'justinchen3089.github.io'];
const hostOk = (url, hosts) => {
  try { const h = new URL(url.replace(/&amp;/g, '&')).hostname.toLowerCase(); return hosts.some((d) => h === d || h.endsWith('.' + d)); }
  catch { return false; }
};
const hostOf = (url) => { try { return new URL(url.replace(/&amp;/g, '&')).hostname; } catch { return 'link'; } };

function inline(s) {
  return esc(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/!\[([^\]]*)\]\((https:\/\/[^\s)]+)\)/g, (m, alt, url) => (hostOk(url, IMAGE_HOSTS)
      ? `<img src="${url}" alt="${alt}" loading="lazy" referrerpolicy="no-referrer">` : (alt ? `[image: ${alt}]` : '')))
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (m, text, url) => (hostOk(url, LINK_HOSTS)
      ? `<a href="${url}" target="_blank" rel="noopener noreferrer">${text}</a>` : `${text} (${hostOf(url)})`))
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*\w])\*([^*\n]+)\*(?!\w)/g, '$1<em>$2</em>')
    .replace(/(^|[^_\w])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>');
}

export function renderMarkdown(src) {
  const lines = String(src || '').replace(/\r/g, '').split('\n');
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    let m;
    if ((m = line.match(/^(#{1,4})\s+(.*)$/))) { out.push(`<h${Math.min(m[1].length + 1, 4)}>${inline(m[2])}</h${Math.min(m[1].length + 1, 4)}>`); i++; continue; }
    if (/^\s*(-{3,}|\*{3,})\s*$/.test(line)) { out.push('<hr>'); i++; continue; }

    if (/^\s*\|/.test(line)) {
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) rows.push(lines[i++]);
      const cells = (r) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      const body = rows.filter((r) => !/^\s*\|?\s*:?-{2,}/.test(r));
      const [head, ...rest] = body;
      out.push(`<table><thead><tr>${cells(head).map((c) => `<th>${inline(c)}</th>`).join('')}</tr></thead><tbody>${rest.map((r) => `<tr>${cells(r).map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      continue;
    }

    if (/^\s*>/.test(line)) {
      const q = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${renderMarkdown(q.join('\n'))}</blockquote>`);
      continue;
    }

    if (/^\s*([-*•]|\d+[.)])\s+/.test(line)) {
      const ordered = /^\s*\d+[.)]/.test(line);
      const items = [];
      while (i < lines.length && (/^\s*([-*•]|\d+[.)])\s+/.test(lines[i]) || (/^\s{2,}\S/.test(lines[i]) && items.length))) {
        const l = lines[i++];
        if (/^\s*([-*•]|\d+[.)])\s+/.test(l)) items.push(l.replace(/^\s*([-*•]|\d+[.)])\s+/, ''));
        else items[items.length - 1] += '<br>' + l.trim();
      }
      const tag = ordered ? 'ol' : 'ul';
      out.push(`<${tag}>${items.map((it) => `<li>${inline(it).replace(/&lt;br&gt;/g, '<br>')}</li>`).join('')}</${tag}>`);
      continue;
    }

    const para = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,4}\s|\s*\||\s*>|\s*([-*•]|\d+[.)])\s+)/.test(lines[i])) para.push(lines[i++]);
    out.push(`<p>${para.map(inline).join('<br>')}</p>`);
  }
  return out.join('');
}
