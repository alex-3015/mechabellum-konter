// Baut die fertige Seite (index.html) aus Vorlage, Daten, Bildern, Techs und Sprachdateien.
// Bricht ab, wenn die Sprachprüfung fehlschlägt (Regel: alle Texte in allen Sprachen).
// node scripts/build.js            -> streng (für CI und Pull Requests)
// ALLOW_MISSING=1 node scripts/...  -> fehlende Sprachdateien erlaubt (lokaler Zwischenstand)
const fs = require('fs');
const path = require('path');
const { check, unitNamesByEnglish } = require('./check-i18n');
const seo = require('./seo');
const ROOT = path.join(__dirname, '..');

// "<" maskieren, damit kein "</script>" im eingebetteten JSON landet
const safe = s => s.replace(/</g, '\\u003c');

// Setzt Code und Daten in die Vorlage ein (Funktionen als Ersatz, damit "$" im Inhalt nichts auslöst)
function assemble(template, { boot = '', styles = '', list = '', app = '', head = '', counterList = '', wordmark = '', data, icons, techs, i18n }) {
  return template
    .replace('/*__HEAD__*/', () => head)
    .replace('/*__COUNTER_LIST__*/', () => counterList)
    .replace('/*__WORDMARK__*/', () => wordmark)
    .replace('/*__BOOT__*/', () => boot)
    .replace('/*__STYLES__*/', () => styles)
    .replace('/*__LIST__*/', () => list)
    .replace('/*__APP__*/', () => app)
    .replace('/*__UNIT_DATA__*/', () => safe(JSON.stringify(data)))
    .replace('/*__ICON_DATA__*/', () => safe(icons))
    .replace('/*__TECH_DATA__*/', () => safe(techs))
    .replace('/*__I18N_DATA__*/', () => safe(JSON.stringify(i18n)));
}

// Daten prüfen und mit den Namen aller Sprachen aus den Spieltexten anreichern
function enrich(data, game, techrefs) {
  const ids = new Set(data.units.map(u => u.id));
  const en2key = {};
  const byName = unitNamesByEnglish(game);
  Object.entries(game).forEach(([k, v]) => { if (byName[v.en] === v && !en2key[v.en]) en2key[v.en] = k; });
  const problems = [];
  data.units.forEach(u => {
    ['strong', 'weak'].forEach(k => (u[k] || []).forEach(r => {
      if (!ids.has(r.id)) problems.push(`${u.id}.${k} -> ${r.id} (unbekannt)`);
      if (r.id === u.id) problems.push(`${u.id}.${k} -> sich selbst`);
    }));
    const s = new Set((u.strong || []).map(r => r.id));
    (u.weak || []).forEach(r => { if (s.has(r.id)) problems.push(`${u.id}: ${r.id} in strong UND weak`); });
    if (!u.stage) problems.push(`${u.id}: keine Ingame-Stufe (stage)`);
    if (en2key[u.name]) u.names = game[en2key[u.name]];
    else problems.push(`${u.id}: Name "${u.name}" nicht in den Spieltexten`);
  });
  data.techNames = Object.fromEntries(Object.entries(techrefs).map(([ref, key]) => [ref, game[key]]));
  return problems;
}

// Liefert die fertige Seite und alle Befunde, schreibt aber nichts
function build({ root = ROOT, allowMissing = false } = {}) {
  const R = (...p) => path.join(root, ...p);
  const read = (...p) => fs.readFileSync(R(...p), 'utf8');
  const readJson = (...p) => JSON.parse(read(...p));
  const res = check({ allowMissing, root });
  if (res.errors.length) return { ...res, problems: [], html: null };

  const data = readJson('data', 'units.json');
  const problems = enrich(data, readJson('data', 'gametexts.json').texts, readJson('data', 'techrefs.json'));
  if (problems.length) return { ...res, problems, html: null };

  const strings = {};
  res.languages.forEach(({ code }) => { if (fs.existsSync(R('i18n', code + '.json'))) strings[code] = readJson('i18n', code + '.json'); });
  // Adresse der Seite (für Vorschau-Tags, Sprachfassungen und Sitemap)
  const site = readJson('package.json').homepage || '';
  data.site = site;
  // Statische Fassung auf Englisch (für Suchmaschinen, KI-Crawler und Link-Vorschauen); die Seite übersetzt danach
  const tr = seo.translator({ strings, source: res.source, lang: strings.en ? 'en' : res.source, data });
  const ctx = { site, data, languages: res.languages, tr };
  const src = f => read('src', f).replace(/\n$/, '');
  const html = assemble(seo.prefill(read('src', 'template.html'), tr.t), {
    head: seo.headTags(ctx), counterList: seo.counterListHtml(data, tr), wordmark: src('wordmark.svg'),
    boot: src('boot.js'), styles: src('styles.css'), list: src('list.js'), app: src('app.js'),
    data, icons: read('data', 'icons.json'), techs: read('data', 'techs.page.json'),
    i18n: { languages: res.languages, strings }
  });
  return { ...res, problems, html, data, strings, llms: seo.llmsTxt(ctx), sitemap: seo.sitemapXml(ctx) };
}

function main({ env = process.env, root = ROOT, log = console.log, exit = process.exit } = {}) {
  const r = build({ root, allowMissing: !!env.ALLOW_MISSING });
  r.warnings.forEach(w => log('Warnung:', w));
  if (r.errors.length) {
    r.errors.forEach(e => log('FEHLER:', e));
    log(`Build abgebrochen: ${r.errors.length} Fehler in den Sprachdateien.`);
    return exit(1);
  }
  if (r.problems.length) {
    r.problems.forEach(p => log('FEHLER:', p));
    return exit(1);
  }
  fs.writeFileSync(path.join(root, 'index.html'), r.html);
  fs.writeFileSync(path.join(root, 'llms.txt'), r.llms);
  fs.writeFileSync(path.join(root, 'sitemap.xml'), r.sitemap);
  log(`Einheiten: ${r.data.units.length} | Sprachen eingebettet: ${Object.keys(r.strings).join(', ')} | Größe: ${Math.round(r.html.length / 1024)} KB`);
  log('geschrieben: index.html, llms.txt, sitemap.xml');
  return exit(0);
}

/* node:coverage ignore next */
if (require.main === module) main();
module.exports = { assemble, enrich, build, main };
