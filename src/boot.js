  // Farbschema, Größe, Farben und Seitenleiste vor dem ersten Zeichnen setzen (Standard: dunkel), damit nichts aufblitzt
  (function () {
    var t = 'dark', s = 'normal', cb = '0', sb = 'on';
    try {
      t = localStorage.getItem('mbk.theme') === 'light' ? 'light' : 'dark';
      s = localStorage.getItem('mbk.size') === 'large' ? 'large' : 'normal';
      cb = localStorage.getItem('mbk.cb');
      cb = cb === '1' || cb === '2' ? cb : '0';
      sb = localStorage.getItem('mbk.sidebar') === 'off' ? 'off' : 'on';
    } catch (e) {}
    var r = document.documentElement;
    r.setAttribute('data-mbk-theme', t);
    r.setAttribute('data-mbk-size', s);
    r.setAttribute('data-mbk-cb', cb);
    r.setAttribute('data-mbk-sidebar', sb);
  })();
