Shnuk.registerApp({
  id: 'clock', available: true,
  mount(root, ctx) {
    const { ui, db, sys, bus } = ctx;
    const esc = ui.esc;
    const ZONES = [
      ['Москва', 'Europe/Moscow'],
      ['Лондон', 'Europe/London'],
      ['Берлин', 'Europe/Berlin'],
      ['Дубай', 'Asia/Dubai'],
      ['Нью-Йорк', 'America/New_York'],
      ['Токио', 'Asia/Tokyo']
    ];
    const DAYS = [['вс', 0], ['пн', 1], ['вт', 2], ['ср', 3], ['чт', 4], ['пт', 5], ['сб', 6]];
    const PRESETS = [[60, '1 мин'], [180, '3 мин'], [300, '5 мин'], [600, '10 мин'], [900, '15 мин'], [1500, '25 мин']];

    const S = {
      tab: 'clock', alarms: [],
      sw: { running: false, t0: 0, acc: 0, laps: [] },
      edit: null
    };
    let raf = 0, alive = true;

    const two = n => String(n).padStart(2, '0');
    const swMs = () => S.sw.acc + (S.sw.running ? Date.now() - S.sw.t0 : 0);
    const fmtSw = ms => {
      const t = Math.max(0, ms), m = Math.floor(t / 60000), s = Math.floor(t / 1000) % 60, c = Math.floor(t / 10) % 100;
      return `${two(m)}:${two(s)}.${two(c)}`;
    };
    const zoneTime = tz => {
      try { return new Intl.DateTimeFormat('ru-RU', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()); }
      catch (e) { return '—'; }
    };
    const zoneDiff = tz => {
      try {
        const now = new Date();
        const a = new Date(now.toLocaleString('en-US', { timeZone: tz }));
        const b = new Date(now.toLocaleString('en-US'));
        const d = Math.round((a - b) / 60000 / 30) * 30;
        if (!d) return 'то же время';
        const sign = d > 0 ? '+' : '−';
        const h = Math.floor(Math.abs(d) / 60), m = Math.abs(d) % 60;
        return `${sign}${h}${m ? ':' + two(m) : ''} ч`;
      } catch (e) { return ''; }
    };
    const nextFire = a => {
      if (!a.enabled) return 'выключен';
      const now = new Date();
      for (let i = 0; i < 8; i++) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, a.h, a.m, 0, 0);
        if (d <= now) continue;
        if (a.days.length && !a.days.includes(d.getDay())) continue;
        const mins = Math.round((d - now) / 60000);
        if (mins < 60) return `через ${mins} мин`;
        if (mins < 1440) return `через ${Math.floor(mins / 60)} ч ${mins % 60} мин`;
        return `${d.getDate()}.${two(d.getMonth() + 1)} в ${two(a.h)}:${two(a.m)}`;
      }
      return 'не запланирован';
    };

    function shell() {
      root.innerHTML = `
        <div class="app-head"><span class="app-title">Часы</span></div>
        <div class="clock-tabs seg">
          ${[['clock', 'часы'], ['alarm', 'будильник'], ['sw', 'секундомер'], ['timer', 'таймер']].map(([k, n]) =>
            `<button class="tab ${S.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}
        </div>
        <div class="app-body scroll" data-body></div>`;
      root.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
        S.tab = b.dataset.tab;
        root.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x.dataset.tab === S.tab));
        paint(); ui.sound.play('tap');
      }));
      paint();
    }

    function paint() {
      const body = root.querySelector('[data-body]');
      if (!body) return;
      if (S.tab === 'clock') paintClock(body);
      else if (S.tab === 'alarm') paintAlarms(body);
      else if (S.tab === 'sw') paintSw(body);
      else paintTimer(body);
      loop();
    }

    function paintClock(body) {
      const ticks = Array.from({ length: 60 }, (_, i) => {
        const big = i % 5 === 0;
        const a = (i * 6 - 90) * Math.PI / 180;
        const r1 = big ? 92 : 98, r2 = 104;
        return `<line x1="${(116 + Math.cos(a) * r1).toFixed(1)}" y1="${(116 + Math.sin(a) * r1).toFixed(1)}" x2="${(116 + Math.cos(a) * r2).toFixed(1)}" y2="${(116 + Math.sin(a) * r2).toFixed(1)}" stroke="${big ? 'var(--ink)' : 'var(--ink3)'}" stroke-width="${big ? 2.4 : 1}"/>`;
      }).join('');
      body.innerHTML = `
        <div class="face-wrap">
          <svg class="face" viewBox="0 0 232 232" aria-hidden="true">
            <circle cx="116" cy="116" r="112" fill="var(--card)"/>
            ${ticks}
            <line data-h x1="116" y1="116" x2="116" y2="56" stroke="var(--ink)" stroke-width="6" stroke-linecap="square"/>
            <line data-m x1="116" y1="116" x2="116" y2="34" stroke="var(--ink)" stroke-width="4" stroke-linecap="square"/>
            <line data-s x1="116" y1="128" x2="116" y2="26" stroke="var(--red)" stroke-width="2" stroke-linecap="square"/>
            <circle cx="116" cy="116" r="6" fill="var(--red)"/>
          </svg>
          <div class="clock-digital digits" data-dig></div>
          <div class="clock-date" data-date></div>
        </div>
        <div class="sec">мировое время</div>
        <div class="group" data-world></div>`;
      paintWorld();
      tickFace();
    }
    function paintWorld() {
      const box = root.querySelector('[data-world]');
      if (!box) return;
      box.innerHTML = ZONES.map(([n, tz]) => `
        <div class="row"><div class="row-main"><div class="row-label">${esc(n)}</div><div class="world-diff">${esc(zoneDiff(tz))}</div></div>
          <span class="world-time digits">${esc(zoneTime(tz))}</span></div>`).join('');
    }
    function tickFace() {
      const d = new Date();
      const dig = root.querySelector('[data-dig]');
      if (dig) dig.innerHTML = ui.digits(ui.fmtTime(d)) + `<span class="w-sec">${two(d.getSeconds())}</span>`;
      const dt = root.querySelector('[data-date]');
      if (dt) dt.textContent = ui.dateLong(d);
      const ms = d.getMilliseconds() / 1000;
      const sec = d.getSeconds() + ms;
      const min = d.getMinutes() + sec / 60;
      const hr = (d.getHours() % 12) + min / 60;
      const set = (sel, deg) => { const el = root.querySelector(sel); if (el) el.setAttribute('transform', `rotate(${deg.toFixed(2)} 116 116)`); };
      set('[data-h]', hr * 30);
      set('[data-m]', min * 6);
      set('[data-s]', sec * 6);
    }

    async function loadAlarms() { S.alarms = (await db.getAll('alarms')).sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m)); }
    function paintAlarms(body) {
      body.innerHTML = `
        <div class="fl-tools" style="margin-top:4px">
          <button class="btn small" data-add>${ui.icon('plus')}новый будильник</button>
          ${S.alarms.length ? `<button class="btn small ghost" data-off>выключить все</button>` : ''}
        </div>
        <div class="group" style="margin-top:12px" data-list></div>
        <p class="hint">Будильник звонит, пока вкладка открыта. Система покажет полноэкранную плашку и отправит уведомление на устройство.</p>`;
      const list = body.querySelector('[data-list]');
      if (!S.alarms.length) {
        list.innerHTML = `<div class="empty">${ui.icon('bell')}<div class="empty-t">будильников нет</div>
          <div class="empty-s">Создайте первый — он появится здесь и в системном сервисе.</div></div>`;
      } else {
        list.innerHTML = S.alarms.map(a => `
          <div class="alarm-row">
            <button class="alarm-main" data-edit="${a.id}">
              <span class="alarm-time digits ${a.enabled ? '' : 'off'}">${ui.digits(two(a.h) + ':' + two(a.m))}</span>
              <span class="alarm-sub">${esc(a.label || 'будильник')}${a.days.length ? ' · ' + a.days.map(d => DAYS.find(x => x[1] === d)[0]).join(', ') : ' · один раз'}</span>
              <span class="alarm-next">${esc(nextFire(a))}</span>
            </button>
            <button class="switch" role="switch" aria-checked="${a.enabled}" data-toggle="${a.id}" aria-label="включить"><span class="knob"></span></button>
            <button class="hact danger" data-del="${a.id}" aria-label="удалить">${ui.icon('trash')}</button>
          </div>`).join('');
      }
      body.querySelector('[data-add]').addEventListener('click', () => editAlarm(null));
      body.querySelector('[data-off]')?.addEventListener('click', async () => {
        for (const a of S.alarms) if (a.enabled) { a.enabled = false; await db.put('alarms', a); }
        await sys.refreshAlarms(); await loadAlarms(); paint();
        ui.sound.play('tap');
      });
      list.querySelectorAll('[data-edit]').forEach(b => b.addEventListener('click', () => editAlarm(S.alarms.find(a => a.id === b.dataset.edit))));
      list.querySelectorAll('[data-toggle]').forEach(b => b.addEventListener('click', async () => {
        const a = S.alarms.find(x => x.id === b.dataset.toggle);
        a.enabled = !a.enabled; a.snoozeUntil = 0;
        await db.put('alarms', a); await sys.refreshAlarms(); await loadAlarms(); paint();
        ui.sound.play('tap'); ui.haptic(6);
      }));
      list.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
        const a = S.alarms.find(x => x.id === b.dataset.del);
        ui.confirm('удалить будильник', `«${a.label || two(a.h) + ':' + two(a.m)}» будет удалён.`, 'удалить', async () => {
          await db.del('alarms', a.id);
          await sys.refreshAlarms(); await loadAlarms(); paint();
          ui.sound.play('swipe');
        });
      }));
    }
    function editAlarm(a) {
      const draft = a ? { ...a, days: [...a.days] } : { id: ui.uid(), h: 7, m: 30, days: [1, 2, 3, 4, 5], label: '', enabled: true, snoozeUntil: 0 };
      const el = document.createElement('div');
      el.innerHTML = `
        <div class="sheet-steppers">
          <div class="st"><div class="st-ctrl">
            <button class="st-btn" data-h="-1">${ui.icon('minus')}</button>
            <span class="st-val digits" data-hv>${two(draft.h)}</span>
            <button class="st-btn" data-h="1">${ui.icon('plus')}</button>
          </div><span class="st-label">часы</span></div>
          <div class="st"><div class="st-ctrl">
            <button class="st-btn" data-m="-1">${ui.icon('minus')}</button>
            <span class="st-val digits" data-mv>${two(draft.m)}</span>
            <button class="st-btn" data-m="1">${ui.icon('plus')}</button>
          </div><span class="st-label">минуты</span></div>
        </div>
        <div class="day-row">${DAYS.map(([n, i]) => `<button class="chip ${draft.days.includes(i) ? 'on' : ''}" data-day="${i}">${n}</button>`).join('')}</div>
        <input class="input" data-label maxlength="30" value="${esc(draft.label)}" placeholder="название, например «подъём»">
        <p class="hint">Если не выбрать дни, будильник сработает один раз и выключится.</p>`;
      const hv = el.querySelector('[data-hv]'), mv = el.querySelector('[data-mv]');
      el.querySelectorAll('[data-h]').forEach(b => ui.hold(b, () => {
        draft.h = (draft.h + (+b.dataset.h) + 24) % 24; hv.textContent = two(draft.h); ui.haptic(3);
      }));
      el.querySelectorAll('[data-m]').forEach(b => ui.hold(b, () => {
        draft.m = (draft.m + (+b.dataset.m) + 60) % 60; mv.textContent = two(draft.m); ui.haptic(3);
      }));
      el.querySelectorAll('[data-day]').forEach(b => b.addEventListener('click', () => {
        const i = +b.dataset.day;
        draft.days = draft.days.includes(i) ? draft.days.filter(x => x !== i) : [...draft.days, i].sort();
        b.classList.toggle('on', draft.days.includes(i));
        ui.sound.play('tap');
      }));
      ui.sheet({
        title: a ? 'будильник' : 'новый будильник',
        body: el,
        actions: [{ label: 'отмена', kind: 'ghost' }, {
          label: 'сохранить', onClick: async close => {
            draft.label = el.querySelector('[data-label]').value.trim();
            draft.enabled = true; draft.snoozeUntil = 0;
            await db.put('alarms', draft);
            await sys.refreshAlarms(); await loadAlarms();
            close(); paint(); ui.sound.play('window');
          }
        }]
      });
    }

    function paintSw(body) {
      body.innerHTML = `
        <div class="sw-display digits" data-sw>${ui.digits(fmtSw(swMs()))}</div>
        <div class="sw-btns">
          <button class="btn ghost" data-lap ${S.sw.running ? '' : 'disabled'}>круг</button>
          <button class="btn" data-go>${S.sw.running ? 'пауза' : 'старт'}</button>
          <button class="btn ghost" data-reset ${swMs() ? '' : 'disabled'}>сброс</button>
        </div>
        <div class="group" style="margin-top:16px" data-laps></div>`;
      const laps = body.querySelector('[data-laps]');
      if (!S.sw.laps.length) {
        laps.innerHTML = `<div class="empty">${ui.icon('stopwatch')}<div class="empty-t">кругов пока нет</div>
          <div class="empty-s">Запустите секундомер и нажмите «круг», чтобы засечь отсечку.</div></div>`;
      } else {
        const ds = S.sw.laps.map(l => l.d);
        const best = Math.min(...ds), worst = Math.max(...ds);
        laps.innerHTML = S.sw.laps.map(l => `
          <div class="row lap-row ${ds.length > 1 && l.d === best ? 'best' : ''}">
            <span class="lap-n">круг ${l.n}</span>
            <span class="lap-d digits">${fmtSw(l.d)}</span>
            <span class="lap-t digits">${fmtSw(l.t)}</span>
            ${ds.length > 1 && l.d === best ? '<span class="lap-tag">лучший</span>' : ds.length > 1 && l.d === worst ? '<span class="lap-tag" style="background:var(--ink3)">долгий</span>' : ''}
          </div>`).join('');
      }
      body.querySelector('[data-go]').addEventListener('click', () => {
        if (S.sw.running) { S.sw.acc = swMs(); S.sw.running = false; }
        else { S.sw.t0 = Date.now(); S.sw.running = true; }
        paint(); ui.sound.play('tap'); ui.haptic(8);
      });
      body.querySelector('[data-lap]').addEventListener('click', () => {
        const t = swMs();
        const prev = S.sw.laps.length ? S.sw.laps[0].t : 0;
        S.sw.laps.unshift({ n: S.sw.laps.length + 1, t, d: t - prev });
        paint(); ui.sound.play('tap'); ui.haptic(6);
      });
      body.querySelector('[data-reset]').addEventListener('click', () => {
        S.sw = { running: false, t0: 0, acc: 0, laps: [] };
        paint(); ui.sound.play('swipe');
      });
    }
    function tickSw() {
      const el = root.querySelector('[data-sw]');
      if (el) el.innerHTML = ui.digits(fmtSw(swMs()));
    }

    const C = 2 * Math.PI * 104;
    function paintTimer(body) {
      const T = sys.timer;
      const total = T.total || 0;
      const remain = T.running ? Math.max(0, T.endAt - Date.now()) : T.remain;
      const p = total ? Math.max(0, Math.min(1, remain / (total * 1000))) : 0;
      body.innerHTML = `
        <div class="tm-wrap">
          <svg viewBox="0 0 232 232" aria-hidden="true">
            <circle cx="116" cy="116" r="104" fill="none" stroke="var(--sunk)" stroke-width="10"/>
            <circle class="tm-progress" cx="116" cy="116" r="104" fill="none" stroke="var(--red)" stroke-width="10"
              stroke-dasharray="${C.toFixed(2)}" stroke-dashoffset="${(C * (1 - p)).toFixed(2)}" transform="rotate(-90 116 116)"/>
          </svg>
          <div class="tm-center">
            <span class="tm-time digits" data-tm>${ui.digits(sys.fmtTimer(remain))}</span>
            <span class="tm-state">${T.running ? 'идёт отсчёт' : remain ? 'на паузе' : 'выберите время'}</span>
          </div>
        </div>
        <div class="st-row ${T.running ? 'disabled' : ''}">
          ${[['h', 3600, 'часы', Math.floor(total / 3600)], ['m', 60, 'минуты', Math.floor(total / 60) % 60], ['s', 1, 'секунды', total % 60]].map(([k, mul, label, v]) => `
            <div class="st"><div class="st-ctrl">
              <button class="st-btn" data-step="${mul}" data-dir="-1">${ui.icon('minus')}</button>
              <span class="st-val digits">${two(v)}</span>
              <button class="st-btn" data-step="${mul}" data-dir="1">${ui.icon('plus')}</button>
            </div><span class="st-label">${label}</span></div>`).join('')}
        </div>
        <div class="chip-row tm-presets">${PRESETS.map(([s, n]) => `<button class="chip ${total === s ? 'on' : ''}" data-preset="${s}">${n}</button>`).join('')}</div>
        <div class="tm-btns">
          <button class="btn" data-go ${total || remain ? '' : 'disabled'}>${T.running ? 'пауза' : 'старт'}</button>
          <button class="btn ghost" data-reset ${total ? '' : 'disabled'}>сброс</button>
        </div>`;
      body.querySelectorAll('[data-step]').forEach(b => ui.hold(b, () => {
        if (sys.timer.running) return;
        const next = Math.max(0, Math.min(359999, sys.timer.total + (+b.dataset.step) * (+b.dataset.dir)));
        sys.timer.set(next); paint(); ui.haptic(3);
      }));
      body.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => {
        sys.timer.set(+b.dataset.preset); paint(); ui.sound.play('tap');
      }));
      body.querySelector('[data-go]').addEventListener('click', () => {
        const T2 = sys.timer;
        if (T2.running) T2.pause();
        else { if (!T2.remain && T2.total) T2.reset(); T2.start(); }
        paint(); ui.sound.play('tap'); ui.haptic(8);
      });
      body.querySelector('[data-reset]').addEventListener('click', () => { sys.timer.reset(); paint(); ui.sound.play('swipe'); });
    }
    function tickTimer() {
      const T = sys.timer;
      const el = root.querySelector('[data-tm]');
      if (!el) return;
      const remain = T.running ? Math.max(0, T.endAt - Date.now()) : T.remain;
      el.innerHTML = ui.digits(sys.fmtTimer(remain));
      const ring = root.querySelector('.tm-progress');
      if (ring && T.total) ring.setAttribute('stroke-dashoffset', (C * (1 - Math.max(0, Math.min(1, remain / (T.total * 1000))))).toFixed(2));
    }

    function loop() {
      if (raf) cancelAnimationFrame(raf);
      const step = () => {
        if (!alive) return;
        if (!document.hidden) {
          if (S.tab === 'clock') tickFace();
          else if (S.tab === 'sw' && S.sw.running) tickSw();
          else if (S.tab === 'timer') tickTimer();
        }
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }

    const iv = ctx.setInterval(() => {
      if (S.tab === 'clock') paintWorld();
      if (S.tab === 'alarm') {
        const box = root.querySelector('[data-list]');
        if (box) S.alarms.forEach(a => {
          const row = box.querySelector(`[data-edit="${a.id}"]`)?.querySelector('.alarm-next');
          if (row) row.textContent = nextFire(a);
        });
      }
    }, 15000);

    const offTimer = bus.on('timer', () => { if (S.tab === 'timer' && !sys.timer.running) paint(); });
    const offAlarms = bus.on('alarms', async () => { await loadAlarms(); if (S.tab === 'alarm') paint(); });

    ctx.cleanup(() => {
      alive = false;
      if (raf) cancelAnimationFrame(raf);
      clearInterval(iv);
      offTimer(); offAlarms();
    });

    (async () => { await loadAlarms(); shell(); })();

    return {
      back() {
        if (S.tab !== 'clock') { S.tab = 'clock'; shell(); return true; }
        return false;
      },
      onParams(p) { if (p?.tab) { S.tab = p.tab; shell(); } }
    };
  },
  onBack(i) { return i.back(); },
  onParams(i, p) { i.onParams?.(p); }
});