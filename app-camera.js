Shnuk.registerApp({
  id: 'camera', available: true,
  mount(root, ctx) {
    const { ui, db, sys } = ctx;
    const esc = ui.esc;
    const RATIOS = [['3:4', 3 / 4], ['1:1', 1], ['4:3', 4 / 3], ['16:9', 16 / 9], ['full', 0]];
    const FILTERS = [
      ['none', 'обычный', 'none'],
      ['mono', 'ч/б', 'grayscale(1) contrast(1.06)'],
      ['warm', 'тёплый', 'sepia(.34) saturate(1.25) contrast(1.03)'],
      ['cold', 'холодный', 'saturate(.85) hue-rotate(-14deg) brightness(1.04)'],
      ['red', 'красный', 'grayscale(1) sepia(1) saturate(6) hue-rotate(-24deg)'],
      ['soft', 'мягкий', 'contrast(.92) brightness(1.08) saturate(1.1) blur(.4px)']
    ];
    const S = {
      stream: null, facing: 'user', ratio: '3:4', grid: false, timer: 0,
      filter: 'none', mirror: true, busy: false, menu: false,
      fallback: false, reason: '', ask: true, last: null, raf: 0, ro: null, tick: 0
    };

    root.innerHTML = `
      <div class="app-head">
        <button class="hact" data-home aria-label="домой">${ui.icon('home')}</button>
        <span class="app-title">Камера</span>
        <button class="hact" data-grid aria-label="сетка">${ui.icon('grid')}</button>
        <button class="hact cam-flip" data-flip aria-label="сменить камеру">${ui.icon('reset')}</button>
      </div>
      <div class="cam-body">
        <div class="cam-view" data-view>
          <video class="cam-video" data-video autoplay muted playsinline></video>
          <canvas class="cam-fallback" data-fb></canvas>
          <div class="cam-tone" data-tone></div>
          <div class="cam-frame" data-frame></div>
          <div class="cam-grid" data-gridlay><i></i><i></i><i></i><i></i></div>
          <div class="cam-flash" data-flash></div>
          <div class="cam-count" data-count></div>
          <div class="cam-note hidden" data-note>${ui.icon('info')}<span data-notetext></span></div>
          <div class="cam-ratio-tag" data-tag>3:4</div>
          <div class="cam-ask" data-ask>
            ${ui.icon('camera')}
            <div class="cam-ask-t" data-askt>Камера недоступна</div>
            <p data-asks></p>
            <div class="cam-ask-row">
              <button class="btn" data-retry>разрешить камеру</button>
              <button class="btn ghost" data-nocam>снимать без камеры</button>
            </div>
          </div>
        </div>
        <div class="cam-bar">
          <button class="cam-side" data-gallery aria-label="галерея">${ui.icon('gallery')}</button>
          <button class="cam-shutter" data-shot aria-label="снять кадр"></button>
          <button class="cam-side" data-menu aria-label="настройки">${ui.icon('settings')}</button>
        </div>
        <div class="cam-menu" data-panel>
          <div class="cam-menu-head">
            <span class="cam-menu-title">настройки съёмки</span>
            <button class="hact" data-close aria-label="закрыть">${ui.icon('chevD')}</button>
          </div>
          <div class="cam-menu-body" data-pbody></div>
        </div>
      </div>`;

    const view = root.querySelector('[data-view]');
    const video = root.querySelector('[data-video]');
    const fb = root.querySelector('[data-fb]');
    const tone = root.querySelector('[data-tone]');
    const frame = root.querySelector('[data-frame]');
    const gridlay = root.querySelector('[data-gridlay]');
    const flash = root.querySelector('[data-flash]');
    const count = root.querySelector('[data-count]');
    const note = root.querySelector('[data-note]');
    const notetext = root.querySelector('[data-notetext]');
    const tag = root.querySelector('[data-tag]');
    const ask = root.querySelector('[data-ask]');
    const panel = root.querySelector('[data-panel]');
    const pbody = root.querySelector('[data-pbody]');
    const shot = root.querySelector('[data-shot]');
    const gal = root.querySelector('[data-gallery]');

    const filterCss = () => (FILTERS.find(f => f[0] === S.filter) || FILTERS[0])[2];
    const ratioVal = () => (RATIOS.find(r => r[0] === S.ratio) || RATIOS[0])[1];

    function layout() {
      const w = view.clientWidth, h = view.clientHeight;
      if (!w || !h) return;
      const r = ratioVal();
      let fw = w, fh = h;
      if (r > 0) {
        if (w / h > r) { fh = h; fw = Math.round(h * r); }
        else { fw = w; fh = Math.round(w / r); }
      }
      frame.style.width = fw + 'px';
      frame.style.height = fh + 'px';
      tag.textContent = S.ratio === 'full' ? 'весь кадр' : S.ratio;
      if (fb.width !== w || fb.height !== h) { fb.width = w; fb.height = h; }
    }

    function paintView() {
      const css = filterCss();
      const mir = S.mirror && S.facing === 'user' ? ' scaleX(-1)' : '';
      video.style.filter = css;
      video.style.transform = mir.trim() || 'none';
      fb.style.filter = css;
      view.classList.toggle('fallback', S.fallback);
      gridlay.classList.toggle('on', S.grid);
      tone.classList.toggle('on', S.filter === 'red');
      root.querySelector('[data-grid]').classList.toggle('on', S.grid);
      note.classList.toggle('hidden', !S.fallback || S.ask);
      notetext.textContent = S.fallback ? 'тестовый кадр · камера не используется' : '';
      ask.classList.toggle('on', S.fallback && S.ask);
      layout();
    }

    function drawFallback(t) {
      const x = fb.getContext('2d');
      const w = fb.width, h = fb.height;
      if (!w || !h) return;
      const g = x.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, '#0b0f16');
      g.addColorStop(.5, '#151b26');
      g.addColorStop(1, '#080b11');
      x.fillStyle = g; x.fillRect(0, 0, w, h);
      const p = (t || 0) / 1000;
      x.save();
      x.globalAlpha = .5;
      for (let i = 0; i < 7; i++) {
        const y = ((p * 26 + i * h / 7) % (h + 120)) - 60;
        x.fillStyle = i % 3 === 0 ? 'rgba(225,6,0,.22)' : 'rgba(91,140,255,.13)';
        x.fillRect(0, y, w, 26);
      }
      x.restore();
      x.save();
      x.globalAlpha = .16;
      for (let i = 0; i < 220; i++) {
        x.fillStyle = Math.random() > .5 ? '#fff' : '#7d8ba3';
        x.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      x.restore();
      x.strokeStyle = 'rgba(255,255,255,.14)';
      x.lineWidth = 1;
      x.strokeRect(w * .12, h * .12, w * .76, h * .76);
      x.fillStyle = 'rgba(255,255,255,.72)';
      x.font = '600 15px Tektur, system-ui, sans-serif';
      x.textAlign = 'center';
      x.fillText('НЕТ СИГНАЛА', w / 2, h / 2 - 6);
      x.fillStyle = 'rgba(255,255,255,.4)';
      x.font = '500 12px Tektur, system-ui, sans-serif';
      x.fillText('кадр будет сгенерирован', w / 2, h / 2 + 16);
    }

    function loop(t) {
      if (S.fallback) drawFallback(t);
      S.raf = requestAnimationFrame(loop);
    }

    function stopStream() {
      if (S.stream) {
        try { S.stream.getTracks().forEach(tr => tr.stop()); } catch (e) {}
        S.stream = null;
      }
      try { video.srcObject = null; } catch (e) {}
    }

    function fail(reason, text) {
      S.fallback = true; S.reason = reason; S.ask = true;
      stopStream();
      root.querySelector('[data-askt]').textContent = reason === 'denied' ? 'Доступ к камере закрыт' : reason === 'none' ? 'Камера не найдена' : 'Камера недоступна';
      root.querySelector('[data-asks]').textContent = text;
      paintView();
    }

    async function start() {
      stopStream();
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        fail('unsupported', location.protocol === 'file:'
          ? 'Страница открыта как файл — браузер не даёт доступ к камере. Откройте систему через localhost или по https. Снимать тестовые кадры можно и сейчас.'
          : 'Браузер не поддерживает доступ к камере. Можно снимать тестовые кадры.');
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: S.facing, width: { ideal: 1440 }, height: { ideal: 1080 } },
          audio: false
        });
        S.stream = stream; S.fallback = false; S.ask = false; S.reason = '';
        video.srcObject = stream;
        try { await video.play(); } catch (e) {}
        paintView();
      } catch (e) {
        const n = String(e && e.name || '');
        if (n === 'NotAllowedError' || n === 'SecurityError') fail('denied', 'Браузер заблокировал камеру для этой страницы. Разрешите доступ в настройках сайта и нажмите «разрешить камеру».');
        else if (n === 'NotFoundError' || n === 'OverconstrainedError') fail('none', 'Подходящая камера не найдена. Попробуйте другую сторону или снимайте тестовые кадры.');
        else fail('error', String(e && e.message || e).slice(0, 160));
      }
    }

    async function refreshThumb() {
      const files = (await db.getAll('files')).filter(f => f.kind === 'image' && f.blob).sort((a, b) => b.createdAt - a.createdAt);
      const last = files[0];
      if (S.last && S.last.url) URL.revokeObjectURL(S.last.url);
      S.last = last ? { id: last.id, url: URL.createObjectURL(last.blob) } : null;
      gal.innerHTML = S.last ? `<img src="${S.last.url}" alt="">` : ui.icon('gallery');
    }

    function paintPanel() {
      pbody.innerHTML = `
        <div class="cam-sec">кадр</div>
        <div class="cam-chips">${RATIOS.map(([k]) => `<button class="chip ${S.ratio === k ? 'on' : ''}" data-ratio="${k}">${k === 'full' ? 'весь' : k}</button>`).join('')}</div>
        <div class="cam-sec">фильтр</div>
        <div class="cam-chips">${FILTERS.map(([k, n]) => `<button class="chip ${S.filter === k ? 'on' : ''}" data-filter="${k}">${n}</button>`).join('')}</div>
        <div class="cam-sec">таймер</div>
        <div class="cam-chips">${[0, 3, 10].map(v => `<button class="chip ${S.timer === v ? 'on' : ''}" data-timer="${v}">${v ? v + ' с' : 'выкл'}</button>`).join('')}</div>
        <div class="cam-sec">видоискатель</div>
        <div class="cam-row"><div class="row-main"><div class="row-label">сетка thirds</div><div class="row-sub">четыре направляющие линии</div></div>
          <button class="switch" role="switch" aria-checked="${S.grid}" data-sw="grid"><span class="knob"></span></button></div>
        <div class="cam-row"><div class="row-main"><div class="row-label">зеркало</div><div class="row-sub">отражать фронтальную камеру</div></div>
          <button class="switch" role="switch" aria-checked="${S.mirror}" data-sw="mirror"><span class="knob"></span></button></div>
        <div class="cam-row"><div class="row-main"><div class="row-label">сторона</div><div class="row-sub">${S.facing === 'user' ? 'фронтальная' : 'основная'}</div></div>
          <button class="btn small ghost" data-swap>сменить</button></div>
        <div class="cam-sec">состояние</div>
        <div class="ac-note">${S.fallback ? 'Камера не используется: кадры генерируются. ' + esc(S.reason === 'denied' ? 'доступ запрещён' : S.reason === 'none' ? 'устройство не найдено' : 'нет поддержки') : 'Камера работает: ' + esc(video.videoWidth + '×' + video.videoHeight)}</div>
        <div class="fl-acts" style="margin-top:10px">
          <button class="btn small ghost" data-retry2>${ui.icon('reset')}переподключить</button>
          <button class="btn small ghost" data-gal2>${ui.icon('gallery')}открыть галерею</button>
        </div>`;
      pbody.querySelectorAll('[data-ratio]').forEach(b => b.addEventListener('click', () => { S.ratio = b.dataset.ratio; paintView(); paintPanel(); ui.sound.play('tap'); }));
      pbody.querySelectorAll('[data-filter]').forEach(b => b.addEventListener('click', () => { S.filter = b.dataset.filter; paintView(); paintPanel(); ui.sound.play('tap'); }));
      pbody.querySelectorAll('[data-timer]').forEach(b => b.addEventListener('click', () => { S.timer = +b.dataset.timer; paintPanel(); ui.sound.play('tap'); }));
      pbody.querySelectorAll('[data-sw]').forEach(b => b.addEventListener('click', () => {
        const k = b.dataset.sw; S[k] = !S[k];
        b.setAttribute('aria-checked', String(S[k])); paintView(); ui.sound.play('tap');
      }));
      pbody.querySelector('[data-swap]').addEventListener('click', flip);
      pbody.querySelector('[data-retry2]').addEventListener('click', () => start());
      pbody.querySelector('[data-gal2]').addEventListener('click', () => sys.openApp('gallery'));
    }

    function openMenu() { S.menu = true; paintPanel(); panel.classList.add('open'); ui.sound.play('window'); }
    function closeMenu() { if (!S.menu) return; S.menu = false; panel.classList.remove('open'); ui.sound.play('swipe'); }

    function flip() {
      S.facing = S.facing === 'user' ? 'environment' : 'user';
      const b = root.querySelector('[data-flip]');
      b.classList.add('spin');
      setTimeout(() => b.classList.remove('spin'), 460);
      ui.sound.play('tap');
      start();
      if (S.menu) paintPanel();
    }

    function cropRect(sw, sh) {
      const r = ratioVal();
      if (!r || !sw || !sh) return { x: 0, y: 0, w: sw, h: sh };
      let w = sw, h = sh;
      if (sw / sh > r) { h = sh; w = Math.round(sh * r); }
      else { w = sw; h = Math.round(sw / r); }
      return { x: Math.round((sw - w) / 2), y: Math.round((sh - h) / 2), w, h };
    }

    async function capture() {
      if (S.busy) return;
      S.busy = true; shot.disabled = true;
      try {
        const useVideo = !S.fallback && video.videoWidth > 0;
        const sw = useVideo ? video.videoWidth : fb.width;
        const sh = useVideo ? video.videoHeight : fb.height;
        if (!sw || !sh) throw new Error('нет изображения');
        const c = cropRect(sw, sh);
        const scale = Math.min(1, 1600 / Math.max(c.w, c.h));
        const out = document.createElement('canvas');
        out.width = Math.max(1, Math.round(c.w * scale));
        out.height = Math.max(1, Math.round(c.h * scale));
        const x = out.getContext('2d');
        x.filter = filterCss();
        if (!useVideo) {
          x.drawImage(fb, c.x, c.y, c.w, c.h, 0, 0, out.width, out.height);
        } else if (S.mirror && S.facing === 'user') {
          x.translate(out.width, 0); x.scale(-1, 1);
          x.drawImage(video, c.x, c.y, c.w, c.h, 0, 0, out.width, out.height);
        } else {
          x.drawImage(video, c.x, c.y, c.w, c.h, 0, 0, out.width, out.height);
        }
        const blob = await new Promise(res => out.toBlob(res, 'image/jpeg', .92));
        if (!blob) throw new Error('кадр не создан');
        const now = Date.now();
        const d = new Date();
        const name = `снимок ${d.getFullYear()}-${ui.pad(d.getMonth() + 1)}-${ui.pad(d.getDate())} ${ui.pad(d.getHours())}-${ui.pad(d.getMinutes())}-${ui.pad(d.getSeconds())}.jpg`;
        await db.put('files', { id: ui.uid(), kind: 'image', name, mime: 'image/jpeg', blob, w: out.width, h: out.height, size: blob.size, createdAt: now, source: 'camera' });
        flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on');
        ui.sound.play('tap', 'camera'); ui.haptic(14);
        await refreshThumb();
        await sys.notify({ app: 'camera', title: 'Кадр сохранён', body: name + ' · ' + ui.bytes(blob.size), silent: true });
      } catch (e) {
        ui.sheet({ title: 'кадр не снят', body: `<p class="sheet-text">${esc(String(e.message || e))}</p>`, actions: [{ label: 'понятно' }] });
      } finally {
        S.busy = false; shot.disabled = false;
      }
    }

    function shoot() {
      if (S.busy) return;
      if (!S.timer) { capture(); return; }
      let n = S.timer;
      count.classList.add('on');
      count.textContent = String(n);
      ui.sound.play('tap', 'camera');
      clearInterval(S.tick);
      S.tick = setInterval(() => {
        n--;
        if (n <= 0) {
          clearInterval(S.tick); S.tick = 0;
          count.classList.remove('on');
          capture();
          return;
        }
        count.textContent = String(n);
        ui.sound.play('tap', 'camera');
      }, 1000);
    }

    root.querySelector('[data-home]').addEventListener('click', () => sys.goHome());
    root.querySelector('[data-grid]').addEventListener('click', () => { S.grid = !S.grid; paintView(); ui.sound.play('tap'); if (S.menu) paintPanel(); });
    root.querySelector('[data-flip]').addEventListener('click', flip);
    root.querySelector('[data-menu]').addEventListener('click', () => S.menu ? closeMenu() : openMenu());
    root.querySelector('[data-close]').addEventListener('click', closeMenu);
    root.querySelector('[data-shot]').addEventListener('click', shoot);
    root.querySelector('[data-gallery]').addEventListener('click', () => sys.openApp('gallery'));
    root.querySelector('[data-retry]').addEventListener('click', () => start());
    root.querySelector('[data-nocam]').addEventListener('click', () => { S.ask = false; paintView(); ui.sound.play('tap'); });

    let vs = null;
    view.addEventListener('pointerdown', e => {
      if (e.target.closest('.cam-ask')) return;
      vs = { y: e.clientY, x: e.clientX, pid: e.pointerId };
    });
    const vMove = e => {
      if (!vs || e.pointerId !== vs.pid) return;
      const dy = e.clientY - vs.y, dx = e.clientX - vs.x;
      if (S.menu && dy < -40 && Math.abs(dy) > Math.abs(dx)) { vs = null; closeMenu(); }
      else if (!S.menu && dy > 46 && Math.abs(dy) > Math.abs(dx)) { vs = null; openMenu(); }
    };
    const vUp = () => { vs = null; };
    window.addEventListener('pointermove', vMove, { passive: true });
    window.addEventListener('pointerup', vUp);
    window.addEventListener('pointercancel', vUp);

    if (window.ResizeObserver) { S.ro = new ResizeObserver(layout); S.ro.observe(view); }
    else window.addEventListener('resize', layout);

    ctx.cleanup(() => {
      stopStream();
      cancelAnimationFrame(S.raf);
      clearInterval(S.tick);
      S.ro?.disconnect();
      window.removeEventListener('pointermove', vMove);
      window.removeEventListener('pointerup', vUp);
      window.removeEventListener('pointercancel', vUp);
      if (S.last?.url) URL.revokeObjectURL(S.last.url);
    });

    paintView();
    layout();
    S.raf = requestAnimationFrame(loop);
    refreshThumb();
    start();

    return {
      back() { if (S.menu) { closeMenu(); return true; } sys.goHome(); return true; },
      stop() { stopStream(); },
      resume() { start(); }
    };
  },
  onBack(i) { return i.back(); },
  onPause(i) { i.stop?.(); },
  onResume(i) { i.resume?.(); }
});