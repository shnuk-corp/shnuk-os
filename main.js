(() => {
  'use strict';
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const safe = (fn, label) => { try { return fn(); } catch (e) { console.warn(label || 'пропущено', e); } };
  const fail = (t, d, l) => { try { window.__shnukFail(t, d, l); } catch (e) { console.error(t, d); } };

  async function askNotifications() {
    try {
      if (!('Notification' in window)) return;
      if (Notification.permission === 'default') await Notification.requestPermission();
    } catch (e) {}
  }

  function fullscreenGate() {
    return new Promise(res => {
      if (document.fullscreenElement) return res();
      const g = document.getElementById('fullscreen-gate');
      if (!g) return res();
      g.classList.add('on');
      const done = () => { g.classList.remove('on'); res(); };
      g.querySelector('#fg-enter').addEventListener('click', async () => {
        Shnuk.ui.sound.ensure();
        try { await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) {}
        Shnuk.ui.sound.play('tap');
        done();
      }, { once: true });
      g.querySelector('#fg-skip').addEventListener('click', () => {
        Shnuk.ui.sound.ensure();
        Shnuk.ui.sound.play('tap');
        done();
      }, { once: true });
    });
  }

  async function boot() {
    const t0 = performance.now();
    if (!window.Shnuk || !Shnuk.db || !Shnuk.ui || !Shnuk.sys) {
      const miss = [];
      if (!window.Shnuk || !Shnuk.db) miss.push('db.js');
      if (!window.Shnuk || !Shnuk.ui) miss.push('ui.js');
      if (!window.Shnuk || !Shnuk.sys) miss.push('system.js');
      fail('Система не собралась', 'Не запустились базовые модули оболочки. Проверьте, что эти файлы лежат рядом с index.html и не повреждены.', miss);
      return;
    }
    try {
      await Shnuk.db.init();
      await Shnuk.db.seed();
      await Shnuk.sys.init();
      Shnuk.ui.sound.sync();
      Shnuk.ui.sound.preload();
      await askNotifications();
      await fullscreenGate();
      await wait(Math.max(0, 900 - (performance.now() - t0)));
      Shnuk.sys.lock({ silent: true });
      const b = document.getElementById('boot');
      if (b) { b.classList.add('done'); setTimeout(() => b.remove(), 520); }
      Shnuk.ui.sound.play('home');
      setTimeout(() => safe(() => Shnuk.sys.offerUpdate?.(), 'обновление'), 900);
    } catch (err) {
      console.error(err);
      const msg = String(err && err.message || err || 'неизвестная ошибка');
      const at = String(err && err.stack || '').split('\n').slice(0, 3).join(' ').slice(0, 220);
      fail('Не удалось запустить систему', msg + (at ? ' · ' + at : ''), []);
    }
  }
  boot();
})();