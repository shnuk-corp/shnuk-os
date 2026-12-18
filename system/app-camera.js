/* Shnuk OS · камера: соотношение сторон, меню настроек, переключение камер */
Shnuk.registerApp({
  id: 'camera', available: true,
  mount(root, ctx) {
    const { ui, db, sys } = ctx;
    const svg = (p, w = 19) => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square" stroke-linejoin="miter" style="width:${w}px;height:${w}px" aria-hidden="true">${p}</svg>`;
    const IC = {
      flip: svg('<rect x="3" y="6" width="18" height="12"/><path d="M8 12H16M13.5 9.5L16 12L13.5 14.5"/><circle cx="12" cy="12" r="0"/>', 21),
      grid: svg('<rect x="4" y="4" width="16" height="16"/><path d="M9.3 4V20M14.7 4V20M4 9.3H20M4 14.7H20"/>'),
      mirror: svg('<path d="M12 3V21"/><path d="M9 7L4 12L9 17Z"/><path d="M15 7L20 12L15 17Z"/>'),
      ratio: svg('<rect x="3" y="6" width="18" height="12"/><path d="M7 10V14M17 10V14"/>')
    };
    const RATIOS = [
      { id: '4:3', v: 4 / 3 }, { id: '1:1', v: 1 }, { id: '16:9', v: 16 / 9 },
      { id: '3:4', v: 3 / 4 }, { id: '9:16', v: 9 / 16 }
    ];
    const FILTERS = [
      { id: 'none', name: 'обычный', css: '' },
      { id: 'mono', name: 'чб', css: 'grayscale(1) contrast(1.06)' },
      { id: 'hard', name: 'контраст', css: 'contrast(1.4)' },
      { id: 'red', name: 'красный', css: 'grayscale(1)' }
    ];
    const DEF = { ratio: '4:3', filter: 'none', zoom: 1, timer: 0, quality: 0.86, grid: false, mirror: false };
    const saved = sys.settings.cameraPrefs || {};
    const st = {
      ...DEF, ...saved,
      stream: null, status: 'idle', facing: 'environment', paused: false,
      counting: 0, countIv: 0, lastId: null, lastURL: null, devices: 1,
      fallback: false, seed: Math.random() * 1000, menu: false
    };
    if (!RATIOS.some(r => r.id === st.ratio)) st.ratio = DEF.ratio;
    const canvasFilter = 'filter' in CanvasRenderingContext2D.prototype;
    const save = () => sys.set('cameraPrefs', {
      ratio: st.ratio, filter: st.filter, zoom: st.zoom, timer: st.timer,
      quality: st.quality, grid: st.grid, mirror: st.mirror
    });

    root.innerHTML = `
      <div class="app-head">
        <span class="app-title">Камера</span>
        <button class="hact" data-act="gallery" aria-label="галерея">${ui.icon('gallery')}</button>
        <button class="hact" data-act="menu" aria-label="настройки камеры" aria-pressed="false">${ui.icon('settings')}</button>
      </div>
      <div class="cam-body">
        <div class="cam-view">
          <video class="cam-video" playsinline autoplay muted></video>
          <canvas class="cam-fallback" width="1200" height="900"></canvas>
          <div class="cam-tone"></div>
          <div class="cam-frame"></div>
          <div class="cam-grid"><i></i><i></i><i></i><i></i></div>
          <div class="cam-flash"></div>
          <div class="cam-count"></div>
          <div class="cam-note hidden"></div>
          <div class="cam-ratio-tag"></div>
          <div class="cam-ask">
            ${ui.icon('camera')}
            <div class="cam-ask-t"></div>
            <p></p>
            <div class="cam-ask-row">
              <button class="btn" data-act="retry">разрешить камеру</button>
              <button class="btn ghost" data-act="use-fallback">тестовый кадр</button>
            </div>
          </div>
        </div>
        <div class="cam-bar">
          <button class="cam-side" data-act="last" aria-label="последний снимок">${ui.icon('image')}</button>
          <button class="cam-shutter" data-act="shoot" aria-label="снять"></button>
          <button class="cam-side cam-flip" data-act="flip" aria-label="сменить камеру">${IC.flip}</button>
        </div>
        <div class="cam-menu">
          <div class="cam-menu-head">
            <div style="flex:none;width:24px"></div>
            <span class="cam-menu-title">настройки камеры</span>
            <button class="hact" data-act="menu-close" aria-label="закрыть настройки">${ui.icon('close')}</button>
          </div>
          <div class="cam-menu-body scroll">
            <div class="cam-sec">соотношение сторон</div>
            <div class="cam-chips" data-ratios>${RATIOS.map(r => `<button class="chip" data-ratio="${r.id}">${r.id}</button>`).join('')}</div>
            <div class="cam-sec">фильтр</div>
            <div class="cam-chips" data-filters>${FILTERS.map(f => `<button class="chip" data-filter="${f.id}">${f.name}</button>`).join('')}</div>
            <div class="cam-sec">приближение</div>
            <div class="cam-zoom">${ui.icon('search')}${ui.sliderHTML('camZoom', 10, 30, 1, 10)}<span class="sl-val" data-zoomval>1.0×</span></div>
            <div class="cam-sec">таймер</div>
            <div class="cam-chips" data-timers>${[0, 3, 10].map(t => `<button class="chip" data-timer="${t}">${t ? t + ' с' : 'без таймера'}</button>`).join('')}</div>
            <div class="cam-sec">качество снимка</div>
            <div class="cam-chips" data-quality>
              <button class="chip" data-q="0.86">обычное</button>
              <button class="chip" data-q="0.96">высокое</button>
            </div>
            <div class="cam-sec">кадр</div>
            <div class="cam-row">
              <span class="row-ic">${IC.grid}</span>
              <span class="row-label">сетка третей</span>
              <button class="switch" role="switch" data-cam="grid" aria-label="сетка"><span class="knob"></span></button>
            </div>
            <div class="cam-row">
              <span class="row-ic">${IC.mirror}</span>
              <span class="row-label">отзеркалить</span>
              <button class="switch" role="switch" data-cam="mirror" aria-label="отзеркалить"><span class="knob"></span></button>
            </div>
            <div class="cam-row">
              <span class="row-ic">${IC.flip}</span>
              <div class="row-main"><div class="row-label" data-facing>основная камера</div><div class="row-sub">переключение между основной и фронтальной</div></div>
              <button class="btn small ghost" data-act="flip">сменить</button>
            </div>
            <div style="margin-top:14px"><button class="btn ghost block" data-act="reset-cam">${ui.icon('reset')}сбросить настройки</button></div>
          </div>
        </div>
      </div>`;

    const view = root.querySelector('.cam-view');
    const video = root.querySelector('.cam-video');
    const fb = root.querySelector('.cam-fallback');
    const tone = root.querySelector('.cam-tone');
    const frame = root.querySelector('.cam-frame');
    const gridEl = root.querySelector('.cam-grid');
    const flash = root.querySelector('.cam-flash');
    const countEl = root.querySelector('.cam-count');
    const note = root.querySelector('.cam-note');
    const ratioTag = root.querySelector('.cam-ratio-tag');
    const ask = root.querySelector('.cam-ask');
    const shutter = root.querySelector('[data-act="shoot"]');
    const lastBtn = root.querySelector('[data-act="last"]');
    const menu = root.querySelector('.cam-menu');
    const menuBtn = root.querySelector('[data-act="menu"]');
    const fbx = fb.getContext('2d');

    const ratioValue = () => RATIOS.find(r => r.id === st.ratio).v;

    function paintFrame() {
      const w = view.clientWidth, h = view.clientHeight;
      if (!w || !h) return;
      const rv = ratioValue();
      let fw = w, fh = w / rv;
      if (fh > h) { fh = h; fw = h * rv; }
      frame.style.width = Math.round(fw) + 'px';
      frame.style.height = Math.round(fh) + 'px';
      ratioTag.textContent = `${st.ratio} · ${st.zoom.toFixed(1)}×`;
    }
    function paintPreview() {
      const f = FILTERS.find(x => x.id === st.filter);
      const t = `scale(${st.zoom})${st.mirror ? ' scaleX(-1)' : ''}`;
      video.style.filter = f.css; video.style.transform = t;
      fb.style.filter = f.css; fb.style.transform = t;
      tone.classList.toggle('on', st.filter === 'red');
      gridEl.classList.toggle('on', st.grid);
      shutter.disabled = st.counting > 0 || (st.status !== 'live' && st.status !== 'fallback');
      paintFrame();
    }
    function syncMenu() {
      root.querySelectorAll('[data-ratio]').forEach(b => b.classList.toggle('on', b.dataset.ratio === st.ratio));
      root.querySelectorAll('[data-filter]').forEach(b => b.classList.toggle('on', b.dataset.filter === st.filter));
      root.querySelectorAll('[data-timer]').forEach(b => b.classList.toggle('on', +b.dataset.timer === st.timer));
      root.querySelectorAll('[data-q]').forEach(b => b.classList.toggle('on', Math.abs(+b.dataset.q - st.quality) < 0.01));
      root.querySelectorAll('[data-cam]').forEach(b => b.setAttribute('aria-checked', !!st[b.dataset.cam]));
      root.querySelector('[data-zoomval]').textContent = st.zoom.toFixed(1) + '×';
      root.querySelector('[data-facing]').textContent = st.fallback ? 'тестовый кадр' : (st.facing === 'user' ? 'фронтальная камера' : 'основная камера');
      const zs = root.querySelector('[data-slider="camZoom"]');
      zs._sync?.(Math.round(st.zoom * 10));
    }
    function setNote(text) {
      note.classList.toggle('hidden', !text);
      if (text) note.innerHTML = ui.icon('info') + `<span>${ui.esc(text)}</span>`;
    }
    function showAsk(title, text, retry) {
      ask.classList.add('on');
      ask.querySelector('.cam-ask-t').textContent = title;
      ask.querySelector('p').textContent = text;
      ask.querySelector('[data-act="retry"]').classList.toggle('hidden', !retry);
    }
    const hideAsk = () => ask.classList.remove('on');
    function openMenu(v) {
      st.menu = v;
      menu.classList.toggle('open', v);
      menuBtn.classList.toggle('on', v);
      menuBtn.setAttribute('aria-pressed', v);
      if (v) syncMenu();
      ui.sound.play(v ? 'open' : 'close');
    }

    function stop() {
      if (st.stream) { st.stream.getTracks().forEach(t => { try { t.stop(); } catch (e) {} }); st.stream = null; }
      video.srcObject = null;
    }
    function useFallback(msg) {
      stop();
      st.fallback = true; st.status = 'fallback';
      view.classList.add('fallback');
      hideAsk();
      setNote(msg || 'тестовый кадр · камера недоступна');
      paintPreview(); syncMenu();
    }
    async function start(keepFacing = true) {
      stop();
      st.fallback = false;
      view.classList.remove('fallback');
      if (!navigator.mediaDevices?.getUserMedia) { useFallback('тестовый кадр · браузер без доступа к камере'); return false; }
      st.status = 'requesting'; paintPreview();
      showAsk('запрашиваем камеру', 'Разрешите доступ во всплывающем окне браузера. Снимки сохраняются только в память устройства.', false);
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: st.facing }, width: { ideal: 1920 }, height: { ideal: 1080 } },
          audio: false
        });
        if (st.paused || sys.locked) { stream.getTracks().forEach(t => t.stop()); return false; }
        st.stream = stream;
        video.srcObject = stream;
        try { await video.play(); } catch (e) {}
        st.status = 'live';
        hideAsk(); setNote('');
        try {
          const list = await navigator.mediaDevices.enumerateDevices();
          st.devices = list.filter(d => d.kind === 'videoinput').length || 1;
        } catch (e) { st.devices = 1; }
        if (!keepFacing) st.mirror = st.facing === 'user';
        paintPreview(); syncMenu();
        return true;
      } catch (err) {
        const name = err?.name || '';
        if (name === 'NotAllowedError' || name === 'SecurityError') {
          st.status = 'denied'; paintPreview();
          showAsk('доступ к камере закрыт', 'Разрешение не выдано. Можно повторить запрос или снимать тестовый кадр — он тоже сохраняется в галерею.', true);
          return false;
        }
        useFallback(name === 'NotFoundError' ? 'тестовый кадр · камера не найдена' : 'тестовый кадр · камера занята');
        return false;
      }
    }
    async function flip() {
      const btn = root.querySelector('.cam-flip');
      btn.classList.toggle('spin');
      ui.haptic(8);
      if (st.fallback) { st.seed = Math.random() * 1000; ui.toast('тестовый кадр обновлён'); return; }
      const prev = st.facing;
      st.facing = prev === 'environment' ? 'user' : 'environment';
      const ok = await start(false);
      if (!ok && st.status !== 'fallback') {
        st.facing = prev;
        await start(true);
        ui.toast('вторая камера недоступна', { sub: 'остались на прежней' });
        return;
      }
      if (st.status === 'live') ui.toast(st.facing === 'user' ? 'фронтальная камера' : 'основная камера');
      syncMenu();
    }

    ctx.raf(t => {
      if (!st.fallback || st.paused) return;
      const w = fb.width, h = fb.height, k = (t + st.seed) / 1000;
      fbx.fillStyle = '#f1f1f1'; fbx.fillRect(0, 0, w, h);
      fbx.strokeStyle = 'rgba(0,0,0,.08)'; fbx.lineWidth = 2;
      for (let g = 0; g <= w; g += 60) { fbx.beginPath(); fbx.moveTo(g, 0); fbx.lineTo(g, h); fbx.stroke(); }
      for (let g = 0; g <= h; g += 60) { fbx.beginPath(); fbx.moveTo(0, g); fbx.lineTo(w, g); fbx.stroke(); }
      fbx.fillStyle = '#e10600';
      fbx.beginPath(); fbx.arc(w * .62 + Math.sin(k * .6) * 90, h * .34 + Math.cos(k * .45) * 60, h * .24, 0, Math.PI * 2); fbx.fill();
      fbx.strokeStyle = '#000'; fbx.lineWidth = 7;
      fbx.beginPath(); fbx.arc(w * .26, h * .74, h * .18 + Math.sin(k) * 10, 0, Math.PI * 2); fbx.stroke();
      fbx.fillStyle = '#000'; fbx.fillRect(70, 100, 26, 26);
      fbx.fillStyle = 'rgba(0,0,0,.55)'; fbx.font = '28px sans-serif';
      fbx.fillText('shnuk os · тестовый кадр', 70, h - 70);
      fbx.fillText(new Date().toLocaleTimeString('ru-RU'), 70, h - 32);
    });

    function pixels(x, w, h, mode) {
      const d = x.getImageData(0, 0, w, h), a = d.data;
      for (let i = 0; i < a.length; i += 4) {
        let g = (a[i] * .299 + a[i + 1] * .587 + a[i + 2] * .114);
        if (mode === 'hard') g = Math.max(0, Math.min(255, (g - 128) * 1.4 + 128));
        a[i] = a[i + 1] = a[i + 2] = g;
      }
      x.putImageData(d, 0, 0);
    }

    async function capture() {
      const src = st.fallback ? fb : video;
      const sw = st.fallback ? fb.width : (video.videoWidth || 1280);
      const sh = st.fallback ? fb.height : (video.videoHeight || 720);
      let cw = sw / st.zoom, ch = sh / st.zoom;
      const rv = ratioValue();
      if (cw / ch > rv) cw = ch * rv; else ch = cw / rv;
      cw = Math.max(2, Math.round(cw)); ch = Math.max(2, Math.round(ch));
      const sx = (sw - cw) / 2, sy = (sh - ch) / 2;
      const c = document.createElement('canvas');
      c.width = cw; c.height = ch;
      const x = c.getContext('2d');
      const f = FILTERS.find(v => v.id === st.filter);
      if (st.mirror) { x.translate(cw, 0); x.scale(-1, 1); }
      if (canvasFilter && f.css) x.filter = f.css;
      try { x.drawImage(src, sx, sy, cw, ch, 0, 0, cw, ch); }
      catch (e) { ui.toast('кадр ещё не готов', { sub: 'подождите секунду и снимите снова' }); return; }
      x.filter = 'none';
      x.setTransform(1, 0, 0, 1, 0, 0);
      if (!canvasFilter && st.filter !== 'none') pixels(x, cw, ch, st.filter);
      if (st.filter === 'red') {
        x.globalCompositeOperation = 'multiply';
        x.fillStyle = '#e10600'; x.fillRect(0, 0, cw, ch);
        x.globalCompositeOperation = 'source-over';
      }
      const blob = await new Promise(res => c.toBlob(res, 'image/jpeg', st.quality));
      if (!blob) { ui.toast('не удалось сохранить снимок'); return; }
      const d = new Date();
      const rec = {
        id: ui.uid(), kind: 'image',
        name: `снимок ${ui.pad(d.getDate())}.${ui.pad(d.getMonth() + 1)} ${ui.pad(d.getHours())}-${ui.pad(d.getMinutes())}-${ui.pad(d.getSeconds())}`,
        mime: 'image/jpeg', blob, w: cw, h: ch, size: blob.size, createdAt: Date.now(), source: 'camera', ratio: st.ratio
      };
      await db.put('files', rec);
      st.lastId = rec.id;
      setLast(rec);
      flash.classList.remove('on'); void flash.offsetWidth; flash.classList.add('on');
      ui.sound.play('toggle'); ui.haptic([6, 30, 10]);
      ui.toast('снимок сохранён в галерею', { sub: `${st.ratio} · ${cw}×${ch} · ${ui.bytes(blob.size)}`, duration: 4200, action: { label: 'открыть', fn: () => sys.openApp('gallery', { id: rec.id }) } });
      ctx.bus.emit('photos');
    }
    function setLast(rec) {
      if (st.lastURL) URL.revokeObjectURL(st.lastURL);
      if (!rec) { lastBtn.innerHTML = ui.icon('image'); st.lastURL = null; return; }
      st.lastURL = URL.createObjectURL(rec.blob);
      lastBtn.innerHTML = `<img src="${st.lastURL}" alt="">`;
    }
    async function loadLast() {
      const all = (await db.getAll('files')).filter(f => f.kind === 'image').sort((a, b) => b.createdAt - a.createdAt);
      if (all[0]) { st.lastId = all[0].id; setLast(all[0]); }
    }
    function shoot() {
      if (st.counting) return;
      if (st.status !== 'live' && st.status !== 'fallback') return;
      if (!st.timer) { capture(); return; }
      st.counting = st.timer;
      countEl.classList.add('on');
      countEl.innerHTML = ui.digits(String(st.counting));
      paintPreview(); ui.sound.play('tick');
      clearInterval(st.countIv);
      st.countIv = setInterval(() => {
        st.counting--;
        if (st.counting <= 0) {
          clearInterval(st.countIv); st.countIv = 0;
          countEl.classList.remove('on'); paintPreview(); capture();
        } else {
          countEl.innerHTML = ui.digits(String(st.counting));
          ui.sound.play('tick'); ui.haptic(5);
        }
      }, 1000);
    }
    function cancelCount() {
      if (!st.counting) return false;
      clearInterval(st.countIv); st.countIv = 0; st.counting = 0;
      countEl.classList.remove('on'); paintPreview();
      ui.toast('съёмка отменена');
      return true;
    }

    ui.bindSlider(root.querySelector('[data-slider="camZoom"]'),
      v => { st.zoom = v / 10; paintPreview(); root.querySelector('[data-zoomval]').textContent = st.zoom.toFixed(1) + '×'; },
      () => save());

    root.addEventListener('click', async e => {
      const r = e.target.closest('[data-ratio]');
      if (r) { st.ratio = r.dataset.ratio; paintPreview(); syncMenu(); save(); ui.haptic(5); return; }
      const f = e.target.closest('[data-filter]');
      if (f) { st.filter = f.dataset.filter; paintPreview(); syncMenu(); save(); return; }
      const t = e.target.closest('[data-timer]');
      if (t) { st.timer = +t.dataset.timer; syncMenu(); save(); return; }
      const q = e.target.closest('[data-q]');
      if (q) { st.quality = +q.dataset.q; syncMenu(); save(); return; }
      const sw = e.target.closest('[data-cam]');
      if (sw) {
        const k = sw.dataset.cam;
        st[k] = !st[k];
        sw.setAttribute('aria-checked', st[k]);
        paintPreview(); save(); ui.sound.play('toggle');
        return;
      }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      if (act === 'shoot') return shoot();
      if (act === 'menu') return openMenu(!st.menu);
      if (act === 'menu-close') return openMenu(false);
      if (act === 'flip') return flip();
      if (act === 'retry') { hideAsk(); await start(true); return; }
      if (act === 'use-fallback') { useFallback(); return; }
      if (act === 'gallery') return sys.openApp('gallery', st.lastId ? { id: st.lastId } : undefined);
      if (act === 'last') return sys.openApp('gallery', st.lastId ? { id: st.lastId } : undefined);
      if (act === 'reset-cam') {
        Object.assign(st, DEF);
        paintPreview(); syncMenu(); save();
        ui.toast('настройки камеры сброшены');
        return;
      }
    });

    view.addEventListener('click', e => {
      if (e.target.closest('button')) return;
      if (st.menu) openMenu(false);
    });

    const head = root.querySelector('.cam-menu-head');
    let msy = null;
    head.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      msy = e.clientY;
      try { head.setPointerCapture(e.pointerId); } catch (err) {}
      menu.style.transition = 'none';
    });
    head.addEventListener('pointermove', e => {
      if (msy === null) return;
      const dy = Math.max(0, e.clientY - msy);
      menu.style.transform = `translateY(${dy}px)`;
    });
    const mend = e => {
      if (msy === null) return;
      const dy = e.clientY - msy; msy = null;
      menu.style.transition = ''; menu.style.transform = '';
      if (dy > 70) openMenu(false);
    };
    head.addEventListener('pointerup', mend);
    head.addEventListener('pointercancel', mend);

    const ro = new ResizeObserver(() => paintFrame());
    ro.observe(view);
    ctx.cleanup(() => ro.disconnect());
    ctx.on('resize', paintFrame);
    ctx.on('lock', () => { st.paused = true; stop(); });
    ctx.on('unlock', () => { st.paused = false; if (sys.active === 'camera' && st.status !== 'denied') start(true); });
    ctx.cleanup(() => { stop(); clearInterval(st.countIv); if (st.lastURL) URL.revokeObjectURL(st.lastURL); });

    paintPreview(); syncMenu(); loadLast(); start(true);
    requestAnimationFrame(paintFrame);

    return {
      pause() { st.paused = true; stop(); },
      resume() { st.paused = false; paintFrame(); if (!sys.locked && st.status !== 'denied') start(true); },
      back() {
        if (cancelCount()) return true;
        if (st.menu) { openMenu(false); return true; }
        return false;
      },
      dispose() { stop(); }
    };
  },
  onBack(inst) { return inst.back(); },
  onPause(inst) { inst.pause(); },
  onResume(inst) { inst.resume(); },
  onUnmount(inst) { inst.dispose(); }
});