// Farbschema, Größe, Farben und Seitenleiste vor dem ersten Zeichnen setzen (Standard: dunkel), damit nichts aufblitzt.
// Im Browser läuft die Funktion sofort; in Node (Tests) wird sie exportiert und mit einem Fenster aufgerufen.
/* node:coverage disable */
(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory;
  else factory(window); // nur im Browser
})(
  /* node:coverage enable */
  function boot(win) {
  'use strict';
  let theme = 'dark', size = 'normal', cb = '0', sidebar = 'on';
  try {
    const ls = win.localStorage;
    theme = ls.getItem('mbk.theme') === 'light' ? 'light' : 'dark';
    size = ls.getItem('mbk.size') === 'large' ? 'large' : 'normal';
    cb = ls.getItem('mbk.cb');
    cb = cb === '1' || cb === '2' ? cb : '0';
    sidebar = ls.getItem('mbk.sidebar') === 'off' ? 'off' : 'on';
  } catch {
    // Speicher nicht verfügbar (z. B. privater Modus): Standardwerte bleiben
  }
  const root = win.document.documentElement;
  root.setAttribute('data-mbk-theme', theme);
  root.setAttribute('data-mbk-size', size);
  root.setAttribute('data-mbk-cb', cb);
  root.setAttribute('data-mbk-sidebar', sidebar);
});
