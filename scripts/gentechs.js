// Erzeugt data/techs.page.json: Tech-Namen und Spieltexte in allen Sprachen aus data/gametexts.json,
// dazu die Regeln aus data/techs.config.js. Prüft außerdem, welche Konter jede Tech ändert.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');

// Seitendaten aus Konfiguration und Spieltexten; wirft bei unbekannten Techs, Einheiten oder Paaren
function techPage(cfg, game, units) {
  const byId = Object.fromEntries(units.map(u => [u.id, u]));
  return cfg.map(c => {
    const names = game[`${c.table}/name_${c.num}`];
    const descs = game[`${c.table}/description_${c.num}`];
    if (!names || !descs) throw new Error('Tech nicht in den Spieltexten: ' + c.key);
    if (!byId[c.unit]) throw new Error('Einheit unbekannt: ' + c.unit);
    [...(c.add || []), ...(c.weaken || [])].forEach(r => { if (!byId[r.a] || !byId[r.b]) throw new Error('Paar unbekannt: ' + c.key); });
    const o = { key: c.key, unit: c.unit, names, descs, level: c.level, gameId: c.num };
    if (c.set) o.set = c.set;
    if (c.add) o.add = c.add;
    if (c.weaken) o.weaken = c.weaken;
    return o;
  });
}

// gleiche Regeln wie auf der Seite
function targetsOf(u) {
  if (/both/.test(u.targets)) return 'both';
  return /air/.test(u.targets) ? 'air' : 'ground';
}
const fliesOf = u => u.class === 'air' || (u.tags || []).includes('flying');
function flags(techs, u, act) {
  const tg = targetsOf(u);
  const f = { hitsAir: tg !== 'ground', hitsGround: tg !== 'air', flies: fliesOf(u), src: {} };
  techs.filter(t => t.unit === u.id && act.has(t.key) && t.set).forEach(t => Object.entries(t.set).forEach(([k, v]) => { f[k] = v; f.src[k] = t; }));
  return f;
}
function breaker(techs, a, b, noAir, act) {
  const fa = flags(techs, a, act), fb = flags(techs, b, act);
  if (fb.flies && !fa.hitsAir) return fa.src.hitsAir || fb.src.flies || 'base';
  if (!fb.flies && !fa.hitsGround) return fa.src.hitsGround || fb.src.flies || 'base';
  if (noAir) {
    if (!fa.flies) return fa.src.flies || 'base';
    if (fb.hitsAir) return fb.src.hitsAir || 'base';
  }
  return null;
}

// Bericht: unstimmige Grund-Konter und je Tech die entfallenden, neuen und geschwächten Konter
function report(techs, units) {
  const byId = Object.fromEntries(units.map(u => [u.id, u]));
  const pairs = [];
  units.forEach(u => {
    u.strong.forEach(r => pairs.push([u, byId[r.id], r.noAir]));
    u.weak.forEach(r => pairs.push([byId[r.id], u, r.noAir]));
  });
  const bad = pairs.filter(([a, b, n]) => breaker(techs, a, b, n, new Set()));
  const lines = ['Unstimmige Grund-Konter (ohne Tech): ' + (bad.length ? bad.map(([a, b]) => `${a.id} > ${b.id}`).join(', ') : 'keine')];
  techs.forEach(t => {
    const act = new Set([t.key]);
    const gone = [...new Set(pairs.filter(([a, b, n]) => breaker(techs, a, b, n, act) === t).map(([a, b]) => `${a.id}>${b.id}`))];
    const added = t.add ? ' | neu: ' + t.add.map(r => r.a + '>' + r.b).join(', ') : '';
    const weakened = t.weaken ? ' | geschwächt: ' + t.weaken.map(r => r.a + '>' + r.b).join(', ') : '';
    lines.push(`${t.key.padEnd(16)} ${t.level.padEnd(8)} entfällt: ${gone.join(', ') || '-'}${added}${weakened}`);
  });
  return lines;
}

function main({ root = ROOT, log = console.log } = {}) {
  const D = f => path.join(root, 'data', f);
  const units = JSON.parse(fs.readFileSync(D('units.json'), 'utf8')).units;
  const game = JSON.parse(fs.readFileSync(D('gametexts.json'), 'utf8')).texts;
  const techs = techPage(require(D('techs.config.js')), game, units);
  fs.writeFileSync(D('techs.page.json'), JSON.stringify(techs, null, 1));
  report(techs, units).forEach(l => log(l));
}

/* node:coverage ignore next */
if (require.main === module) main();
module.exports = { techPage, targetsOf, breaker, report, main };
