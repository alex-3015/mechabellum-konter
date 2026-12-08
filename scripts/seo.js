// Alles für Suchmaschinen, KI-Suchen und Link-Vorschauen: Meta-Tags, Open Graph, strukturierte Daten,
// englisch vorbefülltes HTML, vorgerenderte Konter-Liste, llms.txt und sitemap.xml.
const { pairsOf, counterList } = require('../src/list');

const AUTHOR = { name: 'byAlexity', url: 'https://www.byalexity.com/' };
const STEAM = 'https://store.steampowered.com/app/669330/Mechabellum/';
// Open-Graph-Locales je Sprachcode der Seite
const OG_LOCALE = {
  en: 'en_US', de: 'de_DE', fr: 'fr_FR', es: 'es_ES', 'es-419': 'es_LA', pl: 'pl_PL',
  ru: 'ru_RU', ja: 'ja_JP', ko: 'ko_KR', 'zh-CN': 'zh_CN', 'zh-TW': 'zh_TW'
};

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Übersetzen wie auf der Seite: Text der Sprache, sonst Quellsprache, sonst Schlüssel; Platzhalter auflösen
function translator({ strings, source, lang, data }) {
  const byId = Object.fromEntries(data.units.map(u => [u.id, u]));
  const nm = u => (u.names && (u.names[lang] || u.names.en)) || u.name;
  const techName = ref => {
    const n = (data.techNames || {})[ref];
    return (n && (n[lang] || n.en)) || ref;
  };
  function t(key, vars) {
    let s = (strings[lang] && strings[lang][key]) ?? (strings[source] && strings[source][key]) ?? key;
    s = s.replace(/\{u:([a-z0-9_]+)\}/g, (m, id) => (byId[id] ? nm(byId[id]) : m))
      .replace(/\{t:([a-z0-9_]+)\}/g, (m, ref) => techName(ref));
    if (vars) s = s.replace(/\{([a-zA-Z]+)\}/g, (m, k) => (k in vars ? vars[k] : m));
    return s;
  }
  const has = key => !!(strings[source] && key in strings[source]);
  return { t, nm, has, lang, esc };
}

// Attribut in einem Start-Tag setzen oder ergänzen
function setAttr(tag, name, value) {
  const re = new RegExp('\\s' + name + '="[^"]*"');
  const attr = ' ' + name + '="' + esc(value) + '"';
  return re.test(tag) ? tag.replace(re, attr) : tag.replace(/>$/, attr + '>');
}

// Statische Texte der Vorlage (data-i18n*) in einer Sprache vorbefüllen, damit Suchmaschinen ohne JavaScript sie lesen
function prefill(html, t) {
  return html
    .replace(/<[a-z][^>]*>/gi, tag => {
      let out = tag;
      [['title', 'title'], ['aria', 'aria-label'], ['ph', 'placeholder']].forEach(([data, name]) => {
        const m = out.match(new RegExp('\\sdata-i18n-' + data + '="([^"]+)"'));
        if (m) out = setAttr(out, name, t(m[1]));
      });
      return out;
    })
    .replace(/(<[a-z][^>]*\sdata-i18n="([^"]+)"[^>]*>)[^<]*/gi, (m, tag, key) => tag + esc(t(key)));
}

// Meta-Tags für Suche und Link-Vorschau (Discord, Reddit, Steam, X ...) plus strukturierte Daten
function headTags({ site, data, languages, tr }) {
  const title = tr.t('ui.docTitle');
  const desc = tr.t('ui.metaDescription', { patch: data.patch || '?', count: data.units.length });
  const image = site + 'docs/og-image.png';
  const codes = languages.map(l => l.code);
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: title,
    alternateName: ['Mechabellum Counters', 'Mechabellum Counter Chart', 'Mechabellum Konter'],
    url: site,
    description: desc,
    image,
    applicationCategory: 'GameApplication',
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    inLanguage: codes,
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'EUR' },
    dateModified: data.patchDate,
    about: { '@type': 'VideoGame', name: 'Mechabellum', url: STEAM, gamePlatform: 'PC' },
    author: { '@type': 'Organization', ...AUTHOR },
    publisher: { '@type': 'Organization', ...AUTHOR }
  };
  const meta = (attr, key, content) => `<meta ${attr}="${key}" content="${esc(content)}">`;
  return [
    `<title>${esc(title)}</title>`,
    meta('name', 'description', desc),
    meta('name', 'robots', 'index, follow, max-image-preview:large'),
    meta('name', 'author', AUTHOR.name),
    meta('name', 'theme-color', '#0e1317'),
    '<link rel="icon" type="image/png" sizes="48x48" href="docs/favicon-48.png">',
    '<link rel="apple-touch-icon" href="docs/apple-touch-icon.png">',
    `<link rel="author" href="${AUTHOR.url}">`,
    `<link rel="alternate" hreflang="x-default" href="${esc(site)}">`,
    ...codes.map(c => `<link rel="alternate" hreflang="${c}" href="${esc(site)}?lang=${c}">`),
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', 'Mechabellum ' + tr.t('ui.brand')),
    meta('property', 'og:title', title),
    meta('property', 'og:description', desc),
    meta('property', 'og:url', site),
    meta('property', 'og:image', image),
    meta('property', 'og:image:type', 'image/png'),
    meta('property', 'og:image:width', '1200'),
    meta('property', 'og:image:height', '630'),
    meta('property', 'og:image:alt', title),
    meta('property', 'og:locale', OG_LOCALE[tr.lang]),
    ...codes.filter(c => c !== tr.lang).map(c => meta('property', 'og:locale:alternate', OG_LOCALE[c])),
    meta('name', 'twitter:card', 'summary_large_image'),
    meta('name', 'twitter:title', title),
    meta('name', 'twitter:description', desc),
    meta('name', 'twitter:image', image),
    meta('name', 'twitter:image:alt', title),
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`
  ].join('\n');
}

// Konter-Liste als HTML (gleiche Funktion wie auf der Seite)
const counterListHtml = (data, tr) => counterList(data.units, tr);

// llms.txt: kompakte Fassung der Seite für KI-Suchen und Sprachmodelle
function llmsTxt({ site, data, languages, tr }) {
  const { t, nm, has } = tr;
  const units = data.units.slice().sort((a, b) => nm(a).localeCompare(nm(b), 'en'));
  const byId = Object.fromEntries(units.map(u => [u.id, u]));
  const lines = [
    `# ${t('ui.docTitle')}`,
    '',
    `> ${t('ui.metaDescription', { patch: data.patch || '?', count: units.length })}`,
    '',
    `- Website: ${site}`,
    '- Languages: ' + languages.map(l => `${l.name} (${site}?lang=${l.code})`).join(', '),
    `- Patch: ${data.patch} (${data.patchDate}), ${units.length} units`,
    `- Made by ${AUTHOR.name}: ${AUTHOR.url}`,
    `- ${t('ui.foot.owner')}`,
    '',
    t('ui.foot.ratings'),
    '',
    '## Counters by unit'
  ];
  units.forEach(x => {
    const ps = pairsOf(units, x);
    lines.push('', `### ${nm(x)}`);
    [['good', 'ui.sec.good'], ['bad', 'ui.sec.bad']].forEach(([dir, key]) => {
      const list = ps.filter(p => p.dir === dir);
      if (!list.length) return;
      lines.push('', t(key, { name: nm(x) }) + ':');
      list.forEach(p => lines.push(`- ${nm(byId[p.id])}${has(p.whyKey) ? ': ' + t(p.whyKey) : ''}`));
    });
  });
  return lines.join('\n') + '\n';
}

// sitemap.xml mit allen Sprachfassungen (für die Google Search Console)
function sitemapXml({ site, data, languages }) {
  const alts = [`    <xhtml:link rel="alternate" hreflang="x-default" href="${site}"/>`]
    .concat(languages.map(l => `    <xhtml:link rel="alternate" hreflang="${l.code}" href="${site}?lang=${l.code}"/>`)).join('\n');
  const url = loc => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${data.patchDate}</lastmod>\n${alts}\n  </url>`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    url(site),
    ...languages.map(l => url(`${site}?lang=${l.code}`)),
    '</urlset>',
    ''
  ].join('\n');
}

module.exports = { AUTHOR, OG_LOCALE, esc, translator, setAttr, prefill, headTags, counterListHtml, llmsTxt, sitemapXml };
