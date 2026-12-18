(() => {
  const P = {
    logo: '<path d="M4 4H20V8H8V10H20V20H4V16H16V14H4Z" fill="currentColor" stroke="none"/>',
    lock: '<rect x="5.5" y="10.5" width="13" height="9.5"/><path d="M8.5 10.5V7.5A3.5 3.5 0 0 1 15.5 7.5V10.5"/><circle cx="12" cy="15.2" r="1.4" fill="var(--red)" stroke="none"/>',
    gyro: '<rect x="8.4" y="4" width="7.2" height="16" transform="rotate(12 12 12)"/><path d="M4 8C3 10 3 14 4 16M20 8C21 10 21 14 20 16" stroke="var(--red)"/>',
    edit: '<path d="M5 19L5.7 15.9L15.9 5.7L18.3 8.1L8.1 18.3Z"/><path d="M14.3 7.3L16.7 9.7"/>',
    grip: '<circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none"/>',
    notes: '<rect x="5" y="4" width="14" height="16"/><path d="M8.5 9H15.5M8.5 12.5H15.5M8.5 16H12.5"/><rect x="14" y="14.6" width="3" height="3" fill="var(--red)" stroke="none"/>',
    clock: '<circle cx="12" cy="12" r="8.2"/><path d="M12 12V7.6M12 12H15.2"/><path d="M12 12L9.4 14.8" stroke="var(--red)"/><circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none"/>',
    settings: '<path d="M4 7H20M4 12H20M4 17H20"/><rect x="6.6" y="5.4" width="3.2" height="3.2" fill="var(--card)"/><rect x="14.2" y="10.4" width="3.2" height="3.2" fill="var(--red)" stroke="var(--red)"/><rect x="9.4" y="15.4" width="3.2" height="3.2" fill="var(--card)"/>',
    files: '<path d="M4 6H10L12 8H20V19H4Z"/><path d="M4 6H10L12 8H4Z" fill="var(--red)" stroke="none"/>',
    folder: '<path d="M4 6H10L12 8H20V19H4Z"/>',
    file: '<path d="M7 3.5H14L18 7.5V20.5H7Z"/><path d="M14 3.5V7.5H18"/>',
    gallery: '<rect x="4" y="5" width="16" height="14"/><path d="M4 16.5L9 11.5L13 15.5L16 12.5L20 16.5"/><circle cx="15.8" cy="9" r="1.7" fill="var(--red)" stroke="none"/>',
    camera: '<path d="M9 7L10.4 4.8H13.6L15 7"/><rect x="4" y="7" width="16" height="12"/><circle cx="12" cy="13" r="3.6"/><circle cx="12" cy="13" r="1.3" fill="var(--red)" stroke="none"/><path d="M17 9.6H18.4"/>',
    world: '<circle cx="12" cy="12" r="8.2"/><path d="M12 3.8C8.6 7.4 8.6 16.6 12 20.2C15.4 16.6 15.4 7.4 12 3.8Z"/><path d="M3.8 12H20.2"/><circle cx="18.6" cy="5.4" r="1.8" fill="var(--red)" stroke="none"/>',
    globe: '<circle cx="12" cy="12" r="8.2"/><path d="M12 3.8C8.6 7.4 8.6 16.6 12 20.2C15.4 16.6 15.4 7.4 12 3.8Z"/><path d="M3.8 12H20.2"/>',
    code: '<path d="M8.5 8L5 12L8.5 16M15.5 8L19 12L15.5 16"/>',
    ai: '<path d="M12 3.4L14.2 9.8L20.6 12L14.2 14.2L12 20.6L9.8 14.2L3.4 12L9.8 9.8Z"/><circle cx="18.4" cy="5.6" r="1.6" fill="var(--red)" stroke="none"/>',
    game: '<rect x="3" y="8" width="18" height="8.6"/><path d="M7 10.6V14M5.3 12.3H8.7"/><circle cx="15.6" cy="11" r="1.25" fill="var(--red)" stroke="none"/><circle cx="18" cy="13.6" r="1.25" fill="currentColor" stroke="none"/>',
    gamecenter: '<rect x="3" y="8" width="18" height="8.6"/><path d="M7 10.6V14M5.3 12.3H8.7"/><circle cx="15.6" cy="11" r="1.25" fill="var(--red)" stroke="none"/><circle cx="18" cy="13.6" r="1.25" fill="currentColor" stroke="none"/>',
    grid: '<rect x="4.5" y="4.5" width="6" height="6"/><rect x="13.5" y="4.5" width="6" height="6"/><rect x="4.5" y="13.5" width="6" height="6"/><rect x="13.5" y="13.5" width="6" height="6" fill="currentColor" stroke="none"/>',
    search: '<circle cx="11" cy="11" r="6.2"/><path d="M15.6 15.6L20 20"/>',
    close: '<path d="M6 6L18 18M18 6L6 18"/>',
    plus: '<path d="M12 5V19M5 12H19"/>',
    minus: '<path d="M5 12H19"/>',
    check: '<path d="M5 12.5L10 17.5L19 7"/>',
    back: '<path d="M14.5 5.5L8 12L14.5 18.5"/>',
    chevR: '<path d="M9.5 5.5L16 12L9.5 18.5"/>',
    chevD: '<path d="M5.5 9.5L12 16L18.5 9.5"/>',
    trash: '<path d="M5 7H19M9.5 7V4.8H14.5V7M7 7L8 20H16L17 7M10.4 10.5V16.5M13.6 10.5V16.5"/>',
    pin: '<path d="M9 4H15L14.2 9.5L17 12.5H7L9.8 9.5Z"/><path d="M12 12.5V20"/>',
    flag: '<path d="M6 20V4"/><path d="M6 5H16.5L14 8L16.5 11H6"/>',
    speaker: '<path d="M4 10H7.6L12.4 5.6V18.4L7.6 14H4Z"/><path d="M15.4 9.2C16.9 10.7 16.9 13.3 15.4 14.8M17.8 7C20.4 9.6 20.4 14.4 17.8 17"/>',
    speakerOff: '<path d="M4 10H7.6L12.4 5.6V18.4L7.6 14H4Z"/><path d="M15.5 9.5L20.5 14.5M20.5 9.5L15.5 14.5" stroke="var(--red)"/>',
    moon: '<path d="M19.2 14.2A8.2 8.2 0 1 1 9.8 4.8A6.6 6.6 0 0 0 19.2 14.2Z"/>',
    sun: '<circle cx="12" cy="12" r="3.8"/><path d="M12 3.5V6M12 18V20.5M3.5 12H6M18 12H20.5M6 6L7.8 7.8M16.2 16.2L18 18M18 6L16.2 7.8M7.8 16.2L6 18"/>',
    bell: '<path d="M6.4 16V11A5.6 5.6 0 0 1 17.6 11V16L19.6 18H4.4Z"/><path d="M10.4 20.4H13.6" stroke="var(--red)"/>',
    stopwatch: '<circle cx="12" cy="13.4" r="7.2"/><path d="M12 13.4V9.6" stroke="var(--red)"/><path d="M10 3.4H14M12 3.4V6.2M18.4 6.4L19.8 7.8"/>',
    timer: '<circle cx="12" cy="13" r="7.6"/><path d="M12 13V5.4A7.6 7.6 0 0 1 18.6 9.2Z" fill="var(--red)" stroke="none"/><path d="M10 2.6H14"/>',
    play: '<path d="M8 5.2L19 12L8 18.8Z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.8" y="5.2" width="3.6" height="13.6" fill="currentColor" stroke="none"/><rect x="13.6" y="5.2" width="3.6" height="13.6" fill="currentColor" stroke="none"/>',
    reset: '<path d="M4.6 10A8 8 0 0 1 18.2 6.8M19.4 14A8 8 0 0 1 5.8 17.2"/><path d="M18.2 2.8V6.8H14.2M5.8 21.2V17.2H9.8"/>',
    undo: '<path d="M8 5L4 9L8 13"/><path d="M4 9H14.6A5 5 0 0 1 14.6 19H9"/>',
    info: '<circle cx="12" cy="12" r="8.4"/><path d="M12 11V16.6"/><circle cx="12" cy="7.8" r="1.2" fill="currentColor" stroke="none"/>',
    storage: '<rect x="4" y="4.6" width="16" height="5.6"/><rect x="4" y="13.8" width="16" height="5.6"/><circle cx="7.2" cy="7.4" r="1.1" fill="var(--red)" stroke="none"/><circle cx="7.2" cy="16.6" r="1.1" fill="currentColor" stroke="none"/>',
    download: '<path d="M12 4V14.6M7.4 10.4L12 15L16.6 10.4"/><path d="M5 15.6V19H19V15.6"/>',
    upload: '<path d="M12 15V4.4M7.4 9L12 4.4L16.6 9"/><path d="M5 15.6V19H19V15.6"/>',
    install: '<path d="M12 3.6V13M8 9.4L12 13.4L16 9.4"/><rect x="4.4" y="15.4" width="15.2" height="5"/>',
    archive: '<rect x="3.6" y="4.4" width="16.8" height="4.2"/><path d="M5 8.6V19.6H19V8.6"/><path d="M10.4 12.4H13.6" stroke="var(--red)"/>',
    clipboard: '<rect x="5.5" y="5" width="13" height="15"/><rect x="9" y="2.6" width="6" height="4" fill="currentColor" stroke="none"/><path d="M9 11H15M9 14.5H15M9 18H12"/>',
    sort: '<path d="M5 7H19M5 12H14M5 17H9"/>',
    user: '<circle cx="12" cy="8.4" r="3.6"/><path d="M5 20C5 16 8.6 14.2 12 14.2C15.4 14.2 19 16 19 20"/>',
    image: '<rect x="4" y="4" width="16" height="16"/><circle cx="9.4" cy="9.4" r="1.9" fill="var(--red)" stroke="none"/><path d="M4 16.8L9.6 11.8L13.4 15.4L16.2 12.8L20 16.4"/>',
    motion: '<path d="M4 8H13M4 12H18M4 16H10M15.5 9.5L18 12L15.5 14.5"/>',
    blur: '<circle cx="12" cy="12" r="7.6" stroke-dasharray="2.4 3"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>',
    vibrate: '<rect x="8.2" y="4" width="7.6" height="16"/><path d="M4.6 9V15M19.4 9V15"/>',
    home: '<path d="M5 11L12 4.4L19 11V20H5Z"/><path d="M10 20V14.6H14V20"/>',
    keyboard: '<rect x="3" y="6" width="18" height="12"/><path d="M6 10H7M9 10H10M12 10H13M15 10H16M6 14H18"/>',
    words: '<path d="M4 18L8.4 6L12.8 18M5.6 14H11.2"/><path d="M15 18V9.6M15 12.4C15.8 10.6 19.4 10.2 19.4 13.4V18" stroke="var(--red)"/>',
    palette: '<path d="M12 3.6C7 3.6 3.6 7.2 3.6 12C3.6 16.8 7 20.4 12 20.4C13.6 20.4 14.4 19.4 14.4 18.2C14.4 16.6 13.2 16.2 13.2 15C13.2 13.9 14.1 13.2 15.4 13.2H17C19 13.2 20.4 11.6 20.4 9.4C20.4 6 16.8 3.6 12 3.6Z"/><circle cx="8.4" cy="9.6" r="1.2" fill="var(--red)" stroke="none"/><circle cx="12" cy="7.6" r="1.2" fill="currentColor" stroke="none"/>',
    layers: '<path d="M12 3.6L20.4 8L12 12.4L3.6 8Z"/><path d="M3.6 12.6L12 17L20.4 12.6"/>',
    eye: '<path d="M2.6 12C5 7.6 8.4 5.6 12 5.6C15.6 5.6 19 7.6 21.4 12C19 16.4 15.6 18.4 12 18.4C8.4 18.4 5 16.4 2.6 12Z"/><circle cx="12" cy="12" r="3"/>',
    save: '<path d="M4.4 4.4H16L19.6 8V19.6H4.4Z"/><rect x="8" y="4.4" width="8" height="5"/><rect x="8" y="13" width="8" height="6.6"/>',
    arrowUp: '<path d="M12 19V5M6.4 10.6L12 5L17.6 10.6"/>',
    cpu: '<rect x="6.4" y="6.4" width="11.2" height="11.2"/><rect x="9.6" y="9.6" width="4.8" height="4.8" fill="var(--red)" stroke="none"/><path d="M9.6 3.4V6.4M14.4 3.4V6.4M9.6 17.6V20.6M14.4 17.6V20.6M3.4 9.6H6.4M3.4 14.4H6.4M17.6 9.6H20.6M17.6 14.4H20.6"/>'
  };

  const icon = (name, cls = '') =>
    `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="square" stroke-linejoin="miter" aria-hidden="true">${P[name] || P.info}</svg>`;

  const isDark = () => document.documentElement.dataset.theme === 'dark';

  const appIcon = (name, dataUrl) => {
    if (dataUrl) return `<img class="app-ic" src="${dataUrl}" alt="" draggable="false">`;
    const key = name || 'info';
    const src = isDark() ? key + '-dark.png' : key + '.png';
    const fb = isDark() ? key + '.png' : '';
    return `<img class="app-ic" src="${src}" alt="" draggable="false" data-icon="${key}" data-fb="${fb}">`;
  };

  document.addEventListener('error', e => {
    const t = e.target;
    if (!t || t.tagName !== 'IMG') return;
    if (t.classList.contains('app-ic')) {
      const list = String(t.dataset.fb || '').split('|').filter(Boolean);
      const next = list.shift();
      if (next) { t.dataset.fb = list.join('|'); t.src = next; return; }
      const name = t.dataset.icon || 'info';
      const wrap = document.createElement('span');
      wrap.className = 'app-ic app-ic-fallback';
      wrap.innerHTML = icon(P[name] ? name : 'info');
      t.replaceWith(wrap);
      return;
    }
    if (t.dataset.fallback === 'logo') {
      const wrap = document.createElement('span');
      wrap.className = t.className + ' logo-fallback';
      wrap.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4H20V8H8V10H20V20H4V16H16V14H4Z" fill="#e10600"/></svg>';
      t.replaceWith(wrap);
    }
  }, true);

  const battery = (level, charging) => {
    const w = Math.max(0.6, 13 * level);
    const col = (level <= 0.2 && !charging) ? 'var(--red)' : 'currentColor';
    return `<svg class="ic ic-bat" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3" y="8" width="17" height="8"/><rect x="21" y="10.5" width="1.8" height="3" fill="currentColor" stroke="none"/><rect x="5" y="10" width="${w.toFixed(1)}" height="4" fill="${col}" stroke="none"/>${charging ? '<path d="M12.2 8.6L9.6 12.4H11.8L10.8 15.4L14 11.4H11.8Z" fill="var(--card)" stroke="none"/>' : ''}</svg>`;
  };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now() + '-' + Math.random().toString(36).slice(2, 9));
  const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
  const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];

  const fmtTime = (d, opts = {}) => {
    const f24 = opts.format24 ?? Shnuk.sys?.settings?.format24 ?? true;
    let h = d.getHours(); const m = pad(d.getMinutes());
    if (!f24) { const suf = h < 12 ? ' дп' : ' пп'; h = h % 12 || 12; return `${h}:${m}${suf}`; }
    return `${pad(h)}:${m}`;
  };
  const dateLong = d => cap(d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }));
  const dateShort = ts => { const d = new Date(ts); return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const timeAgo = ts => {
    const s = Math.max(0, (Date.now() - ts) / 1000);
    if (s < 60) return 'только что';
    if (s < 3600) return `${Math.floor(s / 60)} мин назад`;
    if (s < 86400) return `${Math.floor(s / 3600)} ч назад`;
    return dateShort(ts);
  };
  const plural = (n, f) => { const a = Math.abs(n) % 100, b = a % 10; if (a > 10 && a < 20) return f[2]; if (b > 1 && b < 5) return f[1]; if (b === 1) return f[0]; return f[2]; };
  const bytes = n => { if (!n && n !== 0) return '—'; const u = ['Б', 'КБ', 'МБ', 'ГБ', 'ТБ']; let i = 0; while (n >= 1024 && i < u.length - 1) { n /= 1024; i++; } return `${n >= 10 || i === 0 ? Math.round(n) : n.toFixed(1)} ${u[i]}`; };
  const digits = str => `<span class="digits">${[...str].map(ch => `<span class="dg${ch === ':' || ch === '.' ? ' dg-n' : ''}">${ch}</span>`).join('')}</span>`;

  const sound = (() => {
    const MIRROR = 'shnuk-sound';
    const FILES = { home: 'homescreen.mp3', swipe: 'swipe.mp3', tap: 'tap.mp3', window: 'window.mp3' };
    const ALIAS = { tick: 'tap', toggle: 'tap', open: 'window', close: 'window', notify: 'window', error: 'tap', alarm: 'window' };
    const pool = {};
    const broken = new Set();
    let ctx = null, master = null, unlocked = false;

    function volFor(app) {
      const st = Shnuk.sys?.settings;
      const base = Math.max(0, Math.min(1, st?.volume ?? 0.7));
      if (!app || app === 'system') return base;
      const map = st?.appVolumes || {};
      const k = typeof map[app] === 'number' ? map[app] : 1;
      return Math.max(0, Math.min(1, base * k));
    }
    function sync() {
      const st = Shnuk.sys?.settings;
      if (!st) return;
      try { localStorage.setItem(MIRROR, JSON.stringify({ on: st.sound !== false, vol: Math.max(0, Math.min(1, st.volume ?? 0.7)) })); } catch (e) {}
    }
    function ensure() {
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) { ctx = new AC(); master = ctx.createGain(); master.connect(ctx.destination); }
        }
        if (ctx && ctx.state === 'suspended') ctx.resume();
        unlocked = true;
        return true;
      } catch (e) { return false; }
    }
    function tone(f0, f1, dur, type, g, when = 0) {
      if (!ctx) return;
      const t = ctx.currentTime + when;
      const o = ctx.createOscillator(), gn = ctx.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t);
      o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
      gn.gain.setValueAtTime(0.0001, t);
      gn.gain.exponentialRampToValueAtTime(Math.max(0.0002, g), t + 0.012);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn); gn.connect(master);
      o.start(t); o.stop(t + dur + 0.03);
    }
    function synth(name, vol) {
      if (vol <= 0 || !ensure() || !ctx) return;
      master.gain.value = vol * 0.9;
      if (name === 'tap') tone(1500, 1100, 0.045, 'sine', 0.05);
      else if (name === 'window') tone(340, 560, 0.14, 'triangle', 0.09);
      else if (name === 'swipe') tone(520, 300, 0.13, 'triangle', 0.07);
      else if (name === 'home') { tone(880, 880, 0.09, 'sine', 0.12); tone(1318, 1318, 0.12, 'sine', 0.1, 0.1); }
    }
    function play(name, app) {
      const st = Shnuk.sys?.settings;
      if (st && st.sound === false) return;
      const key = ALIAS[name] || name;
      if (key === 'start') return;
      const vol = volFor(app || Shnuk.sys?.active || 'system');
      if (vol <= 0) return;
      sync();
      const file = FILES[key];
      if (!file || broken.has(key)) { synth(key, vol); return; }
      try {
        let base = pool[key];
        if (!base) {
          base = new Audio(file);
          base.preload = 'auto';
          base.addEventListener('error', () => broken.add(key));
          pool[key] = base;
        }
        const node = key === 'home' ? base : base.cloneNode();
        node.volume = vol;
        const p = node.play();
        if (p && p.catch) p.catch(() => { if (unlocked) broken.add(key); });
      } catch (e) { synth(key, vol); }
    }
    function preload() {
      Object.entries(FILES).forEach(([k, f]) => {
        if (pool[k]) return;
        const a = new Audio(f);
        a.preload = 'auto';
        a.addEventListener('error', () => broken.add(k));
        pool[k] = a;
        try { a.load(); } catch (e) {}
      });
    }
    return { ensure, play, preload, sync };
  })();

  const haptic = (p = 8) => { try { if (Shnuk.sys?.settings?.haptics) navigator.vibrate?.(p); } catch (e) {} };

  function toast() { return { close() {} }; }

  let activeSheet = null;
  function sheet({ title, body, actions = [], onClose }) {
    activeSheet?.close(true);
    const host = document.getElementById('sheets');
    const wrap = document.createElement('div');
    wrap.className = 'sheet-wrap';
    wrap.setAttribute('role', 'dialog'); wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML = `<div class="sheet-scrim"></div>
      <div class="sheet">
        <div class="sheet-head"><div class="sheet-title">${esc(title)}</div></div>
        <div class="sheet-body scroll"></div>
        ${actions.length ? '<div class="sheet-actions"></div>' : ''}
      </div>`;
    const bodyEl = wrap.querySelector('.sheet-body');
    if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.appendChild(body);
    const panel = wrap.querySelector('.sheet');
    let closed = false;
    const close = instant => {
      if (closed) return; closed = true; activeSheet = null;
      if (instant) wrap.remove();
      else { wrap.classList.add('out'); setTimeout(() => wrap.remove(), 340); }
      onClose?.();
    };
    actions.forEach(a => {
      const b = document.createElement('button');
      b.className = 'btn' + (a.kind === 'ghost' ? ' ghost' : '') + (a.kind === 'dark' ? ' dark' : '');
      b.textContent = a.label;
      b.addEventListener('click', () => a.onClick ? a.onClick(close) : close());
      wrap.querySelector('.sheet-actions').appendChild(b);
    });
    wrap.querySelector('.sheet-scrim').addEventListener('click', () => close());

    let sy = null, sx = 0, dragging = false, pid = null;
    const scrollable = () => bodyEl.scrollHeight > bodyEl.clientHeight + 2;
    panel.addEventListener('pointerdown', e => {
      if (e.target.closest('input,textarea,select,.slider,button')) return;
      sy = e.clientY; sx = e.clientX; dragging = false; pid = e.pointerId;
    });
    panel.addEventListener('pointermove', e => {
      if (sy === null || e.pointerId !== pid) return;
      const dy = e.clientY - sy, dx = e.clientX - sx;
      if (!dragging) {
        if (dy < 10 || Math.abs(dx) > Math.abs(dy)) return;
        if (e.target.closest('.sheet-body') && scrollable() && bodyEl.scrollTop > 0) { sy = null; return; }
        dragging = true;
        panel.style.transition = 'none';
        try { panel.setPointerCapture(pid); } catch (err) {}
      }
      panel.style.transform = `translateY(${Math.max(0, dy)}px)`;
      wrap.querySelector('.sheet-scrim').style.opacity = String(Math.max(0, 1 - Math.max(0, dy) / 320));
    });
    const end = e => {
      if (sy === null) return;
      const dy = e.clientY - sy;
      sy = null;
      panel.style.transition = '';
      panel.style.transform = '';
      wrap.querySelector('.sheet-scrim').style.opacity = '';
      if (dragging && dy > 80) close();
      dragging = false;
    };
    panel.addEventListener('pointerup', end);
    panel.addEventListener('pointercancel', end);

    host.appendChild(wrap);
    requestAnimationFrame(() => requestAnimationFrame(() => wrap.classList.add('on')));
    sound.play('window');
    setTimeout(() => wrap.querySelector('.sheet-body input, .sheet-actions .btn, .sheet-body button')?.focus({ preventScroll: true }), 350);
    activeSheet = { close };
    return { close, panel, body: bodyEl };
  }
  const confirm = (title, text, confirmLabel, onConfirm) =>
    sheet({ title, body: `<p class="sheet-text">${esc(text)}</p>`, actions: [
      { label: 'отмена', kind: 'ghost' },
      { label: confirmLabel, onClick: close => { close(); onConfirm(); } }
    ]});

  const sliderHTML = (key, min, max, step, val) =>
    `<div class="slider" data-slider="${key}"><div class="sl-track"></div><div class="sl-fill"></div><div class="sl-knob"></div><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" aria-label="${esc(key)}"></div>`;
  function bindSlider(el, onInput, onChange) {
    if (!el) return;
    const input = el.querySelector('input'), fill = el.querySelector('.sl-fill'), knob = el.querySelector('.sl-knob');
    const paint = v => {
      const p = (v - +input.min) / (+input.max - +input.min) * 100;
      fill.style.width = p + '%'; knob.style.left = p + '%';
    };
    paint(+input.value);
    input.addEventListener('input', () => { paint(+input.value); onInput?.(+input.value); });
    input.addEventListener('change', () => onChange?.(+input.value));
    el._sync = v => { if (document.activeElement !== input) { input.value = v; paint(v); } };
  }

  function hold(btn, fn) {
    let t = 0, iv = 0;
    const stop = () => { clearTimeout(t); clearInterval(iv); t = iv = 0; };
    btn.addEventListener('pointerdown', e => {
      e.preventDefault(); fn();
      t = setTimeout(() => { iv = setInterval(fn, 110); }, 420);
      const up = () => { stop(); document.removeEventListener('pointerup', up); };
      document.addEventListener('pointerup', up);
    });
    btn.addEventListener('pointerleave', stop);
    btn.addEventListener('pointercancel', stop);
  }

  function download(name, blobOrText, type) {
    const blob = blobOrText instanceof Blob ? blobOrText : new Blob([blobOrText], { type: type || 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 6000);
  }

  function pickFiles({ accept = '', multiple = false } = {}) {
    return new Promise(res => {
      const inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = accept;
      inp.multiple = multiple;
      inp.style.cssText = 'position:fixed;left:-9999px;top:-9999px';
      document.body.appendChild(inp);
      let done = false;
      const finish = list => { if (done) return; done = true; inp.remove(); res(list); };
      inp.addEventListener('change', () => finish([...(inp.files || [])]));
      window.addEventListener('focus', () => setTimeout(() => { if (!done && !inp.files?.length) finish([]); }, 700), { once: true });
      inp.click();
    });
  }

  const crcTable = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
      t[i] = c >>> 0;
    }
    return t;
  })();
  function crc32(buf) {
    let c = 0xFFFFFFFF;
    for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xFF] ^ (c >>> 8);
    return (c ^ 0xFFFFFFFF) >>> 0;
  }
  function zipStore(entries) {
    const enc = new TextEncoder();
    const chunks = [], central = [];
    let offset = 0;
    const now = new Date();
    const dosTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() / 2)) & 0xFFFF;
    const dosDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
    entries.forEach(e => {
      const name = enc.encode(e.name);
      const data = e.data;
      const crc = crc32(data);
      const head = new DataView(new ArrayBuffer(30));
      head.setUint32(0, 0x04034b50, true);
      head.setUint16(4, 20, true);
      head.setUint16(6, 0x0800, true);
      head.setUint16(8, 0, true);
      head.setUint16(10, dosTime, true);
      head.setUint16(12, dosDate, true);
      head.setUint32(14, crc, true);
      head.setUint32(18, data.length, true);
      head.setUint32(22, data.length, true);
      head.setUint16(26, name.length, true);
      head.setUint16(28, 0, true);
      chunks.push(new Uint8Array(head.buffer), name, data);
      const cen = new DataView(new ArrayBuffer(46));
      cen.setUint32(0, 0x02014b50, true);
      cen.setUint16(4, 20, true);
      cen.setUint16(6, 20, true);
      cen.setUint16(8, 0x0800, true);
      cen.setUint16(10, 0, true);
      cen.setUint16(12, dosTime, true);
      cen.setUint16(14, dosDate, true);
      cen.setUint32(16, crc, true);
      cen.setUint32(20, data.length, true);
      cen.setUint32(24, data.length, true);
      cen.setUint16(28, name.length, true);
      cen.setUint32(42, offset, true);
      central.push(new Uint8Array(cen.buffer), name);
      offset += 30 + name.length + data.length;
    });
    let cenSize = 0;
    central.forEach(c => cenSize += c.length);
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, entries.length, true);
    end.setUint16(10, entries.length, true);
    end.setUint32(12, cenSize, true);
    end.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, new Uint8Array(end.buffer)], { type: 'application/zip' });
  }
  async function zipRead(blob) {
    const buf = new Uint8Array(await blob.arrayBuffer());
    const dv = new DataView(buf.buffer);
    let eocd = -1;
    for (let i = buf.length - 22; i >= Math.max(0, buf.length - 66000); i--) {
      if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('это не zip-архив');
    const count = dv.getUint16(eocd + 10, true);
    let p = dv.getUint32(eocd + 16, true);
    const dec = new TextDecoder();
    const out = [];
    for (let i = 0; i < count; i++) {
      if (dv.getUint32(p, true) !== 0x02014b50) break;
      const method = dv.getUint16(p + 10, true);
      const csize = dv.getUint32(p + 20, true);
      const usize = dv.getUint32(p + 24, true);
      const nlen = dv.getUint16(p + 28, true);
      const elen = dv.getUint16(p + 30, true);
      const clen = dv.getUint16(p + 32, true);
      const lho = dv.getUint32(p + 42, true);
      const name = dec.decode(buf.subarray(p + 46, p + 46 + nlen));
      const lnlen = dv.getUint16(lho + 26, true);
      const lelen = dv.getUint16(lho + 28, true);
      const start = lho + 30 + lnlen + lelen;
      const raw = buf.subarray(start, start + csize);
      let data;
      if (method === 0) data = raw.slice();
      else if (method === 8 && typeof DecompressionStream !== 'undefined') {
        const ds = new DecompressionStream('deflate-raw');
        const stream = new Blob([raw]).stream().pipeThrough(ds);
        data = new Uint8Array(await new Response(stream).arrayBuffer());
      } else throw new Error('сжатие ' + method + ' не поддерживается браузером');
      if (!name.endsWith('/')) out.push({ name, data, size: usize });
      p += 46 + nlen + elen + clen;
    }
    return out;
  }

  Shnuk.ui = {
    icon, appIcon, isDark, battery, esc, pad, uid, cap, fmtTime, dateLong, dateShort, timeAgo, plural, bytes, digits,
    sound, haptic, toast, sheet, confirm, sliderHTML, bindSlider, hold, download, pickFiles, crc32, zipStore, zipRead,
    get _sheet() { return activeSheet; }
  };
})();