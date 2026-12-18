(() => {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  const safe = (fn, label) => { try { return fn(); } catch (e) { console.warn(label || 'пропущено', e); } };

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

  async function healAndReload() {
    let used = false;
    try { used = sessionStorage.getItem('shnuk-heal') === '1'; } catch (e) {}
    if (used) return false;
    try { sessionStorage.setItem('shnuk-heal', '1'); } catch (e) {}
    try { await window.ShnukBoot?.purge?.(); } catch (e) {}
    location.reload();
    return true;
  }

  function failScreen(err) {
    const b = document.getElementById('boot');
    if (!b) return;
    b.style.background = '#000';
    b.innerHTML = `<div class="boot-err">
      <img src="logo.png" alt="">
      <div class="boot-err-t">не удалось запустить систему</div>
      <p>${Shnuk.ui.esc(err?.message || 'ошибка')}</p>
      <button class="btn" id="boot-retry">перезагрузить</button>
      <button class="btn ghost" id="boot-reset">сбросить сборку</button></div>`;
    document.getElementById('boot-retry').addEventListener('click', () => location.reload());
    document.getElementById('boot-reset').addEventListener('click', async () => {
      try { await window.ShnukBoot?.purge?.(); } catch (e) {}
      try { await Shnuk.db.clearAll(); } catch (e) {}
      location.reload();
    });
  }

  async function boot() {
    const t0 = performance.now();
    try {
      await Shnuk.db.init();
      await Shnuk.db.seed();
      await Shnuk.sys.init();
      Shnuk.ui.sound.sync();
      Shnuk.ui.sound.preload();
      await askNotifications();
      await fullscreenGate();
      await wait(Math.max(0, 1000 - (performance.now() - t0)));
      Shnuk.sys.lock({ silent: true });
      const b = document.getElementById('boot');
      b.classList.add('done');
      setTimeout(() => b.remove(), 520);
      Shnuk.ui.sound.play('home');
      try { sessionStorage.removeItem('shnuk-heal'); } catch (e) {}
      setTimeout(() => safe(() => Shnuk.sys.offerUpdate?.(), 'обновление'), 900);
    } catch (err) {
      console.error(err);
      failScreen(err);
      const msg = String(err?.message || err || '');
      if (/is not a function|is not defined|undefined|Cannot read/i.test(msg)) setTimeout(() => healAndReload(), 900);
    }
  }
  boot();
})();