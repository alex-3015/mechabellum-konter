// Konter-Paare und Konter-Liste, gemeinsam für den Build (vorgerenderte Liste für Suchmaschinen und KI)
// und die Seite (dieselbe Liste in der gewählten Sprache). Im Browser als window.MBK_LIST verfügbar.
/* node:coverage disable */
(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else window.MBK_LIST = factory(); // nur im Browser
})(
  /* node:coverage enable */
  function list() {
    'use strict';

    // Alle Konter-Paare einer Einheit aus beiden Richtungen: 'good' = kontert x, 'bad' = wird von x gekontert.
    // Jede andere Einheit erscheint höchstens einmal; unbekannte IDs werden übergangen.
    function pairsOf(units, x) {
      const ids = new Set(units.map(u => u.id));
      const out = [], seen = new Set();
      const push = (dir, id, whyKey, noAir) => {
        if (seen.has(id) || !ids.has(id)) return;
        seen.add(id);
        out.push({ dir, id, whyKey, noAir: !!noAir });
      };
      (x.weak || []).forEach(r => push('good', r.id, `why.w.${x.id}.${r.id}`, r.noAir));
      (x.strong || []).forEach(r => push('bad', r.id, `why.s.${x.id}.${r.id}`, r.noAir));
      units.forEach(u => {
        if (u.id === x.id) return;
        (u.strong || []).forEach(r => { if (r.id === x.id) push('good', u.id, `why.s.${u.id}.${x.id}`, r.noAir); });
        (u.weak || []).forEach(r => { if (r.id === x.id) push('bad', u.id, `why.w.${u.id}.${x.id}`, r.noAir); });
      });
      return out;
    }

    // Alle Einheiten alphabetisch mit ihren Kontern und Begründungen als HTML
    function counterList(units, { lang, t, nm, has, esc }) {
      const byId = Object.fromEntries(units.map(u => [u.id, u]));
      const item = p => '<li><b>' + esc(nm(byId[p.id])) + '</b>' + (has(p.whyKey) ? ': ' + esc(t(p.whyKey)) : '') + '</li>';
      const block = (title, ps) => (ps.length ? '<p>' + esc(title) + '</p><ul>' + ps.map(item).join('') + '</ul>' : '');
      return units.slice().sort((a, b) => nm(a).localeCompare(nm(b), lang)).map(x => {
        const ps = pairsOf(units, x);
        return '<section class="cl-unit" id="counter-' + esc(x.id) + '"><h3>' + esc(nm(x)) + '</h3>'
          + block(t('ui.sec.good', { name: nm(x) }), ps.filter(p => p.dir === 'good'))
          + block(t('ui.sec.bad', { name: nm(x) }), ps.filter(p => p.dir === 'bad'))
          + '</section>';
      }).join('');
    }

    return { pairsOf, counterList };
  }
);
