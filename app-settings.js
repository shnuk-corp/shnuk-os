Shnuk.registerApp({
  id: 'settings', available: true,
  mount(root, ctx) {
    const { ui, db, sys, bus } = ctx;
    const st = () => sys.settings;
    const boot = () => window.ShnukBoot;
    const esc = ui.esc;
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const version = () => window.ShnukUpdate?.version || Shnuk.version || '4.0';

    const SECTIONS = [
      { id: 'screen', name: 'экран', icon: 'sun', sub: 'тема, яркость, анимации', items: [
        { id: 'theme', kind: 'custom', label: 'тема оформления', keys: 'тема тёмная темная светлая dark light иконки' },
        { id: 'brightness', kind: 'slider', label: 'яркость', min: 35, max: 100, fmt: v => v + '%', keys: 'яркость экран светлее темнее' },
        { id: 'motion', kind: 'switch', label: 'анимации', sub: 'переходы, размытие, появление окон', keys: 'анимация движение переходы' },
        { id: 'blur', kind: 'switch', label: 'размытие и прозрачность', sub: 'стеклянные поверхности системы', keys: 'размытие прозрачность стекло blur' },
        { id: 'fs-toggle', kind: 'action', act: 'fs-toggle', label: 'полноэкранный режим', sub: 'войти или выйти из полного экрана', keys: 'полный экран fullscreen развернуть' }
      ] },
      { id: 'home', name: 'рабочий стол', icon: 'grid', sub: 'виджеты и порядок значков', items: [
        { id: 'showWidget', kind: 'switch', label: 'виджет часов', sub: 'время и дата на рабочем столе', keys: 'часы виджет время дата стол' },
        { id: 'showQuick', kind: 'switch', label: 'быстрая заметка', sub: 'Виджет заметки с правкой прямо на экране', keys: 'быстрая заметка виджет стол текст' },
        { id: 'home-reset', kind: 'action', act: 'home-reset', label: 'сбросить рабочий стол', sub: 'стандартный порядок значков и оба виджета', keys: 'сброс стол порядок значки сетка' }
      ] },
      { id: 'wallpaper', name: 'обои', icon: 'image', sub: 'живое видео или свой снимок', items: [
        { id: 'studio', kind: 'action', act: 'studio', label: 'выбор обоев', sub: 'видео wall.mp4 или снимок из файлов', keys: 'обои фон видео wall картинка фото живые' },
        { id: 'wallpaperBlur', kind: 'slider', label: 'размытие обоев', min: 0, max: 24, fmt: v => v + ' px', keys: 'размытие blur обои' },
        { id: 'wallpaperDim', kind: 'slider', label: 'затемнение обоев', min: 0, max: 70, fmt: v => v + '%', keys: 'затемнение темнее обои' },
        { id: 'wp-reset', kind: 'action', act: 'wp-reset', label: 'вернуть живые обои', sub: 'видео, кадр и затемнение по умолчанию', keys: 'сброс обои живые видео стандарт' }
      ] },
      { id: 'sound', name: 'звук', icon: 'speaker', sub: 'громкость системы и приложений', items: [
        { id: 'sound', kind: 'switch', label: 'звук системы', keys: 'звук аудио выключить mute' },
        { id: 'volume', kind: 'slider', label: 'общая громкость', min: 0, max: 100, fmt: v => v + '%', keys: 'громкость звук тише громче' },
        { id: 'haptics', kind: 'switch', label: 'вибрация', keys: 'вибрация отклик haptic' },
        { id: 'appVol', kind: 'custom', label: 'громкость приложений', keys: 'громкость приложений отдельно volume app' },
        { id: 'sounds', kind: 'custom', label: 'звуки системы', keys: 'homescreen swipe tap window звуки mp3' }
      ] },
      { id: 'apps', name: 'приложения', icon: 'grid', sub: 'все установленные программы', items: [
        { id: 'appList', kind: 'custom', label: 'установленные приложения', keys: 'приложения список установленные программы удалить world каталог' }
      ] },
      { id: 'notify', name: 'уведомления', icon: 'bell', sub: 'на устройство и внутри системы', items: [
        { id: 'realNotifications', kind: 'switch', label: 'уведомления на устройство', sub: 'системные уведомления Android, iOS и компьютера', keys: 'уведомления устройство системные push разрешение' },
        { id: 'nt-perm', kind: 'action', act: 'nt-perm', label: 'разрешить уведомления', sub: 'спросить разрешение у браузера ещё раз', keys: 'разрешение уведомления permission' },
        { id: 'nt-clear', kind: 'action', act: 'nt-clear', label: 'очистить уведомления', keys: 'очистить уведомления удалить' }
      ] },
      { id: 'type', name: 'шрифт и отклик', icon: 'edit', sub: 'tektur, толщина, нажатия', items: [
        { id: 'font-demo', kind: 'action', act: 'font-demo', label: 'начертания шрифта', keys: 'шрифт tektur начертания толщина bold' },
        { id: 'fontMorph', kind: 'switch', label: 'живая толщина текста', sub: 'активные элементы доходят до bold', keys: 'толщина шрифт жирный анимация' },
        { id: 'pressRound', kind: 'switch', label: 'закругление при нажатии', keys: 'закругление нажатие кнопки радиус' }
      ] },
      { id: 'time', name: 'время', icon: 'clock', sub: 'формат и секунды', items: [
        { id: 'format24', kind: 'switch', label: '24-часовой формат', keys: 'время формат 24 12' },
        { id: 'showSeconds', kind: 'switch', label: 'секунды на главном экране', keys: 'секунды время виджет' }
      ] },
      { id: 'gestures', name: 'жесты', icon: 'arrowUp', sub: 'наклон, свайпы, возврат', items: [
        { id: 'gyroScroll', kind: 'switch', label: 'прокрутка наклоном', sub: 'наклон вправо — вниз, влево — вверх', keys: 'гироскоп наклон прокрутка gyro' },
        { id: 'gyroSens', kind: 'slider', label: 'чувствительность наклона', min: 1, max: 10, fmt: v => String(v), keys: 'чувствительность наклон гироскоп' },
        { id: 'gestures-info', kind: 'action', act: 'gestures-info', label: 'жесты системы', keys: 'жесты свайп назад домой недавние шторка' }
      ] },
      { id: 'storage', name: 'хранилище', icon: 'storage', sub: 'объём, бэкап, сброс', items: [
        { id: 'usage', kind: 'custom', label: 'занято в памяти', keys: 'память объём занято indexeddb' },
        { id: 'counts', kind: 'custom', label: 'записи по разделам', keys: 'записи количество заметки будильники файлы' },
        { id: 'to-files', kind: 'action', act: 'to-files', label: 'бэкап и восстановление', sub: 'откроет приложение «Файлы»', keys: 'бэкап восстановление backup restore' },
        { id: 'export', kind: 'action', act: 'export', label: 'экспорт данных json', sub: 'без двоичных файлов', keys: 'экспорт данные json' },
        { id: 'reset', kind: 'action', act: 'reset', danger: true, label: 'сброс системы', sub: 'удалит данные и сборку', keys: 'сброс удалить очистить стереть' }
      ] },
      { id: 'about', name: 'о системе', icon: 'info', sub: 'сборка и обновления', items: [
        { id: 'aboutCard', kind: 'custom', label: 'о системе', keys: 'версия система shnuk os' },
        { id: 'buildInfo', kind: 'custom', label: 'сборка', keys: 'сборка веб версия память состояние экран' },
        { id: 'update', kind: 'action', act: 'update', label: 'проверить обновления', keys: 'обновление проверить сборка' }
      ] }
    ];

    const state = { view: 'list', q: '' };
    const findSection = id => SECTIONS.find(s => s.id === id);
    const sliderValue = key => {
      if (key === 'brightness') return Math.round(st().brightness * 100);
      if (key === 'volume') return Math.round(st().volume * 100);
      if (key === 'wallpaperDim') return Math.round(st().wallpaperDim * 100);
      if (key === 'wallpaperBlur') return Math.round(st().wallpaperBlur);
      return st()[key];
    };
    const sliderSet = (key, v) => {
      if (key === 'brightness') return sys.set('brightness', v / 100, true);
      if (key === 'volume') return sys.set('volume', v / 100, true);
      if (key === 'wallpaperDim') return sys.set('wallpaperDim', v / 100, true);
      return sys.set(key, v, true);
    };

    root.innerHTML = `<div class="app-head" data-head></div><div class="app-body scroll" data-body></div>`;
    const head = root.querySelector('[data-head]');
    const body = root.querySelector('[data-body]');

    function paintHead() {
      if (state.view === 'list') head.innerHTML = `<span class="app-title">Настройки</span>`;
      else {
        const s = findSection(state.view);
        head.innerHTML = `<button class="hact" data-back aria-label="назад">${ui.icon('back')}</button>
          <span class="app-title">${esc(s ? s.name : '')}</span>`;
        head.querySelector('[data-back]').addEventListener('click', openList);
      }
    }

    function customHTML(id, tag) {
      if (id === 'theme') {
        const dark = st().theme === 'dark';
        return `<div class="row col" data-item="theme"><div class="row-line"><span class="row-label">тема оформления</span></div>
          <div class="theme-row">
            <button class="btn ${dark ? 'ghost' : ''}" data-theme="light">${ui.icon('sun')}светлая</button>
            <button class="btn ${dark ? '' : 'ghost'}" data-theme="dark">${ui.icon('moon')}тёмная</button>
          </div><div class="row-sub">В тёмной теме система берёт иконки с суффиксом -dark: files-dark.png, world-dark.png и так далее. Если тёмной версии нет, используется обычная.</div>${tag}</div>`;
      }
      if (id === 'appVol') {
        const apps = Object.values(Shnuk.registry).filter(a => a.available);
        const map = st().appVolumes || {};
        return `<div class="row col" data-item="appVol"><div class="row-line"><span class="row-label">громкость приложений</span><span class="sl-val">× общей</span></div>
          ${apps.map(a => {
            const v = Math.round((typeof map[a.id] === 'number' ? map[a.id] : 1) * 100);
            return `<div class="row-line" style="margin-top:6px"><span class="row-label" style="font-size:13px">${esc(a.name)}</span>
              ${ui.sliderHTML('app:' + a.id, 0, 100, 5, v)}<span class="sl-val" data-av="${a.id}">${v}%</span></div>`;
          }).join('')}
          <div class="row-sub">Множитель применяется к общей громкости. Ноль полностью глушит приложение.</div>${tag}</div>`;
      }
      if (id === 'sounds') {
        const list = [['home', 'рабочий стол готов'], ['swipe', 'жест или свайп'], ['tap', 'нажатие кнопки'], ['window', 'всплывающее окно']];
        return `<div class="row col" data-item="sounds"><div class="row-line"><span class="row-label">звуки системы</span></div>
          <div class="chip-row">${list.map(([k, n]) => `<button class="chip" data-snd="${k}">${n}</button>`).join('')}</div>
          <div class="row-sub">Файлы homescreen.mp3, swipe.mp3, tap.mp3 и window.mp3 лежат рядом с index.html.</div>${tag}</div>`;
      }
      if (id === 'appList') {
        const apps = Object.values(Shnuk.registry).sort((a, b) => (a.user ? 1 : 0) - (b.user ? 1 : 0) || a.name.localeCompare(b.name, 'ru'));
        return `<div data-item="appList">
          <div class="ac-list">
            ${apps.map(a => `<div class="ac-row">
              <span class="app-ic">${ui.appIcon(a.icon, a.iconData)}</span>
              <div class="ac-row-main"><div class="ac-row-name">${esc(a.name)}</div>
                <div class="ac-row-sub">${a.user ? 'из каталога · ' + esc(a.kind || 'html') + ' · v' + (a.version || 1) : a.available ? 'системное' : 'в разработке · ' + (a.eta || '4.1')}</div></div>
              ${a.available ? `<button class="hact" data-open="${a.id}" aria-label="открыть">${ui.icon('play')}</button>` : ''}
              ${a.user ? `<button class="hact" data-pack="${a.id}" aria-label="скачать">${ui.icon('download')}</button>
                <button class="hact danger" data-del="${a.id}" aria-label="удалить">${ui.icon('trash')}</button>` : ''}
            </div>`).join('')}
          </div>
          <button class="btn ghost block" data-act="to-world" style="margin-top:10px">${ui.icon('globe')}поставить ещё из Shnuk World</button>
        </div>`;
      }
      if (id === 'usage') {
        return `<div class="usage" data-item="usage"><div class="row-label">занято в памяти</div>
          <div class="usage-bar"><div class="usage-fill"></div></div>
          <div class="usage-txt" data-usage>считаем…</div>${tag}</div>`;
      }
      if (id === 'counts') {
        return `<div class="row" data-item="counts"><span class="row-ic">${ui.icon('storage')}</span>
          <div class="row-main"><div class="row-label">записи по разделам</div><div class="row-sub" data-counts>—</div>${tag}</div></div>`;
      }
      if (id === 'aboutCard') {
        return `<div class="about" data-item="aboutCard"><img class="about-mark" src="logo.png" alt="" data-fallback="logo">
          <div><div class="about-name">Shnuk OS</div><div class="about-ver">версия ${esc(version())} · основа</div>${tag}</div></div>`;
      }
      if (id === 'buildInfo') {
        const b = boot(), i = b?.info;
        const stateTxt = !b ? 'из сети' : i.mode === 'update' ? 'есть обновление' : i.mode === 'network' ? 'без памяти' : i.mode === 'offline' ? 'из памяти' : 'актуальна';
        return `<div data-item="buildInfo">
          <div class="row"><div class="row-main"><div class="row-label">установленная сборка</div><div class="row-sub">${i ? (i.mode === 'update' ? 'веб-версия отличается' : 'сборка в памяти устройства') : 'установщик не запущен'}</div></div><span class="row-val">${b ? b.short(i.installed) : '—'}</span></div>
          <div class="row"><div class="row-main"><div class="row-label">веб-версия</div></div><span class="row-val">${b ? b.short(i.web) : '—'}</span></div>
          <div class="row"><div class="row-main"><div class="row-label">состояние</div></div><span class="row-val">${stateTxt}</span></div>
          <div class="row"><div class="row-main"><div class="row-label">экран</div></div><span class="row-val" data-screen>—</span></div>${tag}</div>`;
      }
      return '';
    }

    function itemHTML(it, sectionName) {
      const tag = sectionName ? `<div class="set-res-sec">${esc(sectionName)}</div>` : '';
      if (it.kind === 'switch') {
        return `<div class="row" data-item="${it.id}"><span class="row-ic">${ui.icon('check')}</span>
          <div class="row-main"><div class="row-label">${esc(it.label)}</div>${it.sub ? `<div class="row-sub">${esc(it.sub)}</div>` : ''}${tag}</div>
          <button class="switch" role="switch" aria-checked="${!!st()[it.id]}" data-key="${it.id}" aria-label="${esc(it.label)}"><span class="knob"></span></button></div>`;
      }
      if (it.kind === 'slider') {
        const v = sliderValue(it.id);
        return `<div class="row col" data-item="${it.id}"><div class="row-line">
          <span class="row-label">${esc(it.label)}</span><span class="sl-val" data-val="${it.id}">${it.fmt(v)}</span></div>
          ${ui.sliderHTML(it.id, it.min, it.max, 1, v)}${tag}</div>`;
      }
      if (it.kind === 'custom') return customHTML(it.id, tag);
      return `<button class="row ${it.danger ? 'danger' : ''}" data-act="${it.act}" data-item="${it.id}">
        <span class="row-ic">${ui.icon(it.danger ? 'trash' : 'chevR')}</span>
        <div class="row-main"><div class="row-label">${esc(it.label)}</div>${it.sub ? `<div class="row-sub">${esc(it.sub)}</div>` : ''}${tag}</div>
        <span class="row-val">${ui.icon('chevR')}</span></button>`;
    }

    function bindItems(scope) {
      scope.querySelectorAll('.switch[data-key]').forEach(b => b.addEventListener('click', async () => {
        const k = b.dataset.key;
        if (k === 'gyroScroll') {
          b.disabled = true;
          const ok = await sys.setGyro(!st()[k]);
          b.disabled = false;
          b.setAttribute('aria-checked', !!st()[k]);
          if (ok) { ui.sound.play('tap'); ui.haptic(6); }
          return;
        }
        const next = !st()[k];
        await sys.set(k, next);
        b.setAttribute('aria-checked', !!next);
        ui.sound.play('tap'); ui.haptic(6);
        if (k === 'realNotifications' && next) ACTIONS['nt-perm']();
        if (k === 'sound' && next) ui.sound.play('tap');
      }));
      scope.querySelectorAll('[data-slider]').forEach(el => {
        const key = el.dataset.slider;
        if (key.startsWith('app:')) {
          const id = key.slice(4);
          ui.bindSlider(el, v => {
            sys.appVolume(id, v / 100);
            const t = scope.querySelector(`[data-av="${id}"]`);
            if (t) t.textContent = v + '%';
          }, () => ui.sound.play('tap', id));
          return;
        }
        const it = SECTIONS.flatMap(s => s.items).find(x => x.id === key && x.kind === 'slider');
        if (!it) return;
        ui.bindSlider(el, v => {
          sliderSet(key, v);
          const t = scope.querySelector(`[data-val="${key}"]`);
          if (t) t.textContent = it.fmt(v);
        }, () => { sys.persist(key); if (key === 'volume') ui.sound.play('tap'); });
      });
      scope.querySelectorAll('[data-theme]').forEach(b => b.addEventListener('click', async () => {
        await sys.set('theme', b.dataset.theme);
        scope.querySelectorAll('[data-theme]').forEach(x => x.classList.toggle('ghost', x.dataset.theme !== b.dataset.theme));
        ui.sound.play('tap');
      }));
      scope.querySelectorAll('[data-snd]').forEach(b => b.addEventListener('click', () => { ui.sound.ensure(); ui.sound.play(b.dataset.snd); ui.haptic(5); }));
      scope.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => sys.openApp(b.dataset.open)));
      scope.querySelectorAll('[data-pack]').forEach(b => b.addEventListener('click', () => sys.exportApp(b.dataset.pack)));
      scope.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => {
        const a = Shnuk.registry[b.dataset.del];
        ui.confirm('удалить программу', `«${a.name}» будет удалена с рабочего стола и из системы.`, 'удалить', async () => {
          await sys.removeApp(a.id);
          if (state.view !== 'list') openSection(state.view);
        });
      }));
    }

    function openList() {
      state.view = 'list';
      paintHead();
      body.innerHTML = `
        <div class="search-box">${ui.icon('search')}<input type="text" data-q placeholder="поиск по настройкам" value="${esc(state.q)}" aria-label="поиск"></div>
        <div data-list></div>
        <p class="set-foot">данные и сборка хранятся на устройстве<br>программы ставятся из Shnuk World и пакетов .shnuk</p>`;
      const input = body.querySelector('[data-q]');
      input.addEventListener('input', () => { state.q = input.value; paintList(); });
      paintList();
      if (state.q) setTimeout(() => input.focus(), 120);
    }
    function paintList() {
      const box = body.querySelector('[data-list]');
      if (!box) return;
      const q = state.q.trim().toLowerCase();
      if (!q) {
        box.innerHTML = `<div class="sec">разделы</div><div class="set-nav">${SECTIONS.map(s => `
          <button class="set-nav-item" data-sec="${s.id}">
            <span class="set-nav-ic">${ui.icon(s.icon)}</span>
            <span class="set-nav-main"><span class="set-nav-name">${esc(s.name)}</span><span class="set-nav-sub">${esc(s.sub)}</span></span>
            ${ui.icon('chevR')}</button>`).join('')}</div>`;
        return;
      }
      const hits = [];
      SECTIONS.forEach(s => {
        if (s.name.toLowerCase().includes(q)) hits.push({ sec: s, item: null });
        s.items.forEach(it => {
          const hay = `${it.label} ${it.sub || ''} ${it.keys || ''} ${s.name}`.toLowerCase();
          if (hay.includes(q)) hits.push({ sec: s, item: it });
        });
      });
      if (!hits.length) {
        box.innerHTML = `<div class="set-empty">по запросу «${esc(state.q)}» ничего не найдено<br>попробуйте: тема, громкость, обои, заметка, бэкап</div>`;
        return;
      }
      box.innerHTML = `<div class="sec">найдено: ${hits.length}</div><div class="group">${hits.map(h => h.item
        ? itemHTML(h.item, h.sec.name)
        : `<button class="row" data-sec="${h.sec.id}"><span class="row-ic">${ui.icon(h.sec.icon)}</span>
            <div class="row-main"><div class="row-label">${esc(h.sec.name)}</div><div class="row-sub">${esc(h.sec.sub)}</div><div class="set-res-sec">раздел</div></div>
            <span class="row-val">${ui.icon('chevR')}</span></button>`).join('')}</div>`;
      bindItems(box); fillDynamic();
    }
    function openSection(id, highlight) {
      const s = findSection(id);
      if (!s) return;
      state.view = id;
      paintHead();
      body.innerHTML = `<div class="group" data-items>${s.items.map(it => itemHTML(it)).join('')}</div>`;
      const scope = body.querySelector('[data-items]');
      bindItems(scope); fillDynamic();
      body.scrollTop = 0;
      if (highlight) {
        const el = scope.querySelector(`[data-item="${highlight}"]`);
        if (el) {
          el.classList.add('set-hit');
          setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
          setTimeout(() => el.classList.remove('set-hit'), 2200);
        }
      }
      ui.sound.play('window');
    }

    async function fillDynamic() {
      const usage = body.querySelector('[data-usage]');
      const counts = body.querySelector('[data-counts]');
      if (counts) {
        const parts = [];
        for (const [store, label] of [['notes','заметки'],['alarms','будильники'],['notifications','уведомления'],['files','файлы'],['apps','программы'],['settings','настройки']])
          parts.push(`${label}: ${await db.count(store)}`);
        counts.textContent = parts.join(' · ');
      }
      if (usage) {
        let u = 0, q = 0;
        try { const e = await navigator.storage?.estimate?.(); if (e) { u = e.usage || 0; q = e.quota || 0; } } catch (e) {}
        usage.textContent = q ? `${ui.bytes(u)} из ${ui.bytes(q)} · ${Math.max(.1, u / q * 100).toFixed(1)}%` : `${ui.bytes(u)} записано`;
        const fill = body.querySelector('.usage-fill');
        if (fill) fill.style.width = q ? Math.max(1.5, u / q * 100) + '%' : '2%';
      }
      const scr = body.querySelector('[data-screen]');
      if (scr) {
        const s = document.getElementById('screen');
        scr.textContent = `${s.clientWidth}×${s.clientHeight} · ${s.dataset.orient === 'landscape' ? 'горизонтально' : 'вертикально'}`;
      }
    }

    ctx.on('setting', ({ key, value }) => {
      const sw = body.querySelector(`.switch[data-key="${key}"]`);
      if (sw) sw.setAttribute('aria-checked', !!value);
    });
    ctx.on('apps', () => { if (state.view === 'apps') openSection('apps'); });
    ctx.on('theme', () => { if (state.view === 'apps') openSection('apps'); });

    async function openStudio() {
      const ph = (await db.getAll('files')).filter(f => f.kind === 'image' && f.blob).sort((a, b) => b.createdAt - a.createdAt);
      const urls = new Map();
      const urlFor = p => { if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.blob)); return urls.get(p.id); };
      let stageURL = null;
      const el = document.createElement('div');
      el.className = 'wp-studio';
      el.innerHTML = `
        <div class="chip-row" style="margin-top:0">
          <button class="chip" data-src-id="livewall">живые обои</button>
          <button class="chip" data-src-id="photo">свой снимок</button>
        </div>
        <div class="wp-stage" data-stage>
          <div class="wp-stage-layer" data-layer></div>
          <div class="wp-stage-shade" data-shade></div>
          <span class="wp-stage-hint" data-hint>тяните, чтобы выбрать кадр</span>
        </div>
        <div class="row col" data-zoomrow><div class="row-line"><span class="row-label">приближение кадра</span><span class="sl-val" data-zoomval>1.0×</span></div>${ui.sliderHTML('wpZoom', 100, 300, 1, 100)}</div>
        <div class="row col"><div class="row-line"><span class="row-label">размытие</span><span class="sl-val" data-blurval>0 px</span></div>${ui.sliderHTML('wpBlur', 0, 24, 1, 0)}</div>
        <div class="row col"><div class="row-line"><span class="row-label">затемнение</span><span class="sl-val" data-dimval>0%</span></div>${ui.sliderHTML('wpDim', 0, 70, 1, 0)}</div>
        <div class="sec">снимки из файлов</div>
        <div class="wp-pick" data-pick></div>
        <div class="fl-acts">
          <button class="btn small ghost" data-resetcrop>${ui.icon('reset')}сбросить кадр</button>
          <button class="btn small ghost" data-tofiles>${ui.icon('upload')}перенести снимки</button>
        </div>`;
      const stage = el.querySelector('[data-stage]'), layer = el.querySelector('[data-layer]'),
        shade = el.querySelector('[data-shade]'), hint = el.querySelector('[data-hint]'),
        pick = el.querySelector('[data-pick]'), zoomRow = el.querySelector('[data-zoomrow]');
      const scr = document.getElementById('screen');
      stage.style.aspectRatio = `${scr.clientWidth} / ${scr.clientHeight}`;

      const paintStage = () => {
        const s = st();
        if (s.wallpaper === 'photo' && s.wallpaperPhoto) {
          const p = ph.find(x => x.id === s.wallpaperPhoto);
          if (p) {
            if (stageURL !== urlFor(p)) { stageURL = urlFor(p); layer.innerHTML = `<img class="wp-stage-img" src="${stageURL}" alt="">`; }
            const img = layer.querySelector('img'), c = s.wallpaperCrop;
            img.style.transition = 'none';
            img.style.transform = `translate(${c.x}%, ${c.y}%) scale(${c.zoom})`;
            hint.classList.remove('hidden');
            zoomRow.classList.remove('hidden');
          } else {
            layer.innerHTML = `<div class="wp-stage-empty">Снимок не найден.<br>Перенесите картинки в «Файлы».</div>`;
            hint.classList.add('hidden'); zoomRow.classList.add('hidden');
          }
        } else {
          if (!layer.querySelector('.wp-video')) {
            const o = scr.dataset.orient === 'landscape' ? 'wall-horizontal.mp4' : 'wall.mp4';
            layer.innerHTML = `<video class="wp-video" autoplay loop muted playsinline preload="auto"><source src="${o}" type="video/mp4"></video><div class="wp-stage-empty hidden" data-vmiss>Файл ${o} не найден рядом с index.html</div>`;
            const v = layer.querySelector('video');
            v.addEventListener('error', () => { v.style.display = 'none'; layer.querySelector('[data-vmiss]').classList.remove('hidden'); });
            try { v.play(); } catch (e) {}
          }
          hint.classList.add('hidden'); zoomRow.classList.add('hidden');
        }
        const blur = +s.wallpaperBlur || 0;
        layer.style.filter = blur ? `blur(${blur}px)` : 'none';
        layer.style.transform = blur ? `scale(${(1 + blur / 45).toFixed(3)})` : 'none';
        shade.style.opacity = +s.wallpaperDim || 0;
      };
      const sync = () => {
        const s = st();
        el.querySelectorAll('[data-src-id]').forEach(b => b.classList.toggle('on', b.dataset.srcId === s.wallpaper));
        el.querySelector('[data-zoomval]').textContent = s.wallpaperCrop.zoom.toFixed(1) + '×';
        el.querySelector('[data-blurval]').textContent = Math.round(s.wallpaperBlur) + ' px';
        el.querySelector('[data-dimval]').textContent = Math.round(s.wallpaperDim * 100) + '%';
        el.querySelector('[data-slider="wpZoom"]')._sync?.(Math.round(s.wallpaperCrop.zoom * 100));
        el.querySelector('[data-slider="wpBlur"]')._sync?.(Math.round(s.wallpaperBlur));
        el.querySelector('[data-slider="wpDim"]')._sync?.(Math.round(s.wallpaperDim * 100));
        el.querySelectorAll('[data-pick-id]').forEach(b => b.classList.toggle('on', b.dataset.pickId === s.wallpaperPhoto && s.wallpaper === 'photo'));
        paintStage();
      };
      pick.innerHTML = ph.length
        ? ph.map(p => `<button class="wp-thumb" data-pick-id="${p.id}" aria-label="${esc(p.name)}"><img src="${urlFor(p)}" alt="" loading="lazy"><span class="wp-check">${ui.icon('check')}</span></button>`).join('')
        : '<div class="ac-note">Картинок пока нет. Перенесите их с устройства в приложении «Файлы» — они появятся здесь и в галерее.</div>';

      ui.bindSlider(el.querySelector('[data-slider="wpZoom"]'), v => {
        const zoom = v / 100, lim = sys.cropLimit(zoom), c = st().wallpaperCrop;
        sys.set('wallpaperCrop', { zoom, x: clamp(c.x, -lim, lim), y: clamp(c.y, -lim, lim) }, true); sync();
      }, () => sys.persist('wallpaperCrop'));
      ui.bindSlider(el.querySelector('[data-slider="wpBlur"]'), v => { sys.set('wallpaperBlur', v, true); sync(); }, () => sys.persist('wallpaperBlur'));
      ui.bindSlider(el.querySelector('[data-slider="wpDim"]'), v => { sys.set('wallpaperDim', v / 100, true); sync(); }, () => sys.persist('wallpaperDim'));

      let sp = null;
      stage.addEventListener('pointerdown', e => {
        if (st().wallpaper !== 'photo') return;
        sp = { x: e.clientX, y: e.clientY, c: { ...st().wallpaperCrop } };
        stage.classList.add('grabbing');
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      });
      stage.addEventListener('pointermove', e => {
        if (!sp) return;
        const r = stage.getBoundingClientRect(), z = sp.c.zoom, lim = sys.cropLimit(z);
        sys.set('wallpaperCrop', {
          zoom: z,
          x: clamp(sp.c.x + (e.clientX - sp.x) / r.width * 100 / z, -lim, lim),
          y: clamp(sp.c.y + (e.clientY - sp.y) / r.height * 100 / z, -lim, lim)
        }, true);
        paintStage();
      });
      const stageEnd = () => { if (!sp) return; sp = null; stage.classList.remove('grabbing'); sys.persist('wallpaperCrop'); sync(); };
      stage.addEventListener('pointerup', stageEnd);
      stage.addEventListener('pointercancel', stageEnd);

      el.addEventListener('click', async e => {
        const src = e.target.closest('[data-src-id]');
        if (src) {
          const k = src.dataset.srcId;
          if (k === 'photo') {
            const target = ph.find(p => p.id === st().wallpaperPhoto) || ph[0];
            if (!target) {
              ui.sheet({ title: 'снимков нет', body: '<p class="sheet-text">Галерея пуста. Перенесите картинки с устройства в приложении «Файлы» или снимите кадр камерой.</p>', actions: [{ label: 'понятно' }, { label: 'открыть файлы', kind: 'ghost', onClick: c => { c(); sys.openApp('files'); } }] });
              return;
            }
            await sys.set('wallpaperPhoto', target.id);
          }
          await sys.set('wallpaper', k);
          sync(); ui.haptic(5); return;
        }
        const p = e.target.closest('[data-pick-id]');
        if (p) {
          await sys.set('wallpaperPhoto', p.dataset.pickId);
          await sys.set('wallpaper', 'photo');
          sync(); ui.haptic(6); return;
        }
        if (e.target.closest('[data-resetcrop]')) { await sys.set('wallpaperCrop', { x: 0, y: 0, zoom: 1 }); sync(); return; }
        if (e.target.closest('[data-tofiles]')) { ui._sheet?.close(); sys.openApp('files'); }
      });

      sync();
      ui.sheet({ title: 'обои', body: el, actions: [{ label: 'готово' }], onClose: () => { urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); } });
    }

    const ACTIONS = {
      studio: openStudio,
      'to-files': () => sys.openApp('files'),
      'to-world': () => sys.openApp('world'),
      'home-reset': () => ui.confirm('сбросить рабочий стол', 'Вернуть стандартный порядок значков, виджет часов и быструю заметку.', 'сбросить', async () => {
        await sys.set('homeLayout', [...Object.keys(Shnuk.registry).filter(id => !Shnuk.registry[id].user && id !== 'gamecenter'), 'gamecenter', ...sys.userApps.map(a => a.id)]);
        await sys.set('showWidget', true);
        await sys.set('showQuick', true);
        if (state.view !== 'list') openSection(state.view);
      }),
      'wp-reset': () => ui.confirm('вернуть живые обои', 'Обои снова станут видео wall.mp4, кадр и размытие обнулятся, затемнение вернётся к 18%.', 'вернуть', async () => {
        await sys.set('wallpaperCrop', { x: 0, y: 0, zoom: 1 });
        await sys.set('wallpaperBlur', 0);
        await sys.set('wallpaperDim', .18);
        await sys.set('wallpaper', 'livewall');
      }),
      'font-demo': () => {
        const el = document.createElement('div');
        el.innerHTML = `<p class="sheet-text">Основной текст набран Tektur Medium, активные элементы доходят до Bold.</p>
          <div class="group" style="margin-top:12px">
            ${[['Tektur',400,'regular'],['Tektur',500,'medium · основной'],['Tektur',600,'semibold'],['Tektur',700,'bold · активный'],['Tektur SemiCondensed',700,'semicondensed bold'],['Tektur Condensed',700,'condensed bold']]
              .map(([f, w, n]) => `<div class="row"><div class="row-main"><div class="row-label" style="font-family:'${f}';font-weight:${w}">Shnuk OS эта крута йо</div></div><span class="row-val">${n}</span></div>`).join('')}
          </div>`;
        ui.sheet({ title: 'шрифт системы', body: el, actions: [{ label: 'понятно' }] });
      },
      'fs-toggle': async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
        } catch (e) {
          ui.sheet({ title: 'режим не изменён', body: '<p class="sheet-text">Браузер не разрешил смену полноэкранного режима.</p>', actions: [{ label: 'понятно' }] });
        }
      },
      'nt-perm': async () => {
        if (!('Notification' in window)) {
          ui.sheet({ title: 'не поддерживается', body: '<p class="sheet-text">Этот браузер не умеет показывать системные уведомления. Внутри Shnuk OS они работают всегда.</p>', actions: [{ label: 'понятно' }] });
          return;
        }
        if (Notification.permission === 'granted') {
          ui.sheet({ title: 'уже разрешено', body: '<p class="sheet-text">Уведомления системы приходят на устройство.</p>', actions: [{ label: 'понятно' }] });
          return;
        }
        const p = await Notification.requestPermission();
        ui.sheet({ title: p === 'granted' ? 'разрешено' : 'не разрешено', body: `<p class="sheet-text">${p === 'granted' ? 'Теперь уведомления Shnuk OS будут приходить и на устройство.' : 'Браузер отклонил запрос. Разрешить уведомления можно в настройках сайта.'}</p>`, actions: [{ label: 'понятно' }] });
      },
      'nt-clear': async () => {
        const all = await db.getAll('notifications');
        if (!all.length) { ui.sheet({ title: 'уведомлений нет', body: '<p class="sheet-text">Здесь пока пусто.</p>', actions: [{ label: 'понятно' }] }); return; }
        ui.confirm('очистить уведомления', `Будет удалено ${all.length} ${ui.plural(all.length, ['запись','записи','записей'])}.`, 'очистить', async () => {
          await db.clear('notifications');
          bus.emit('notifications');
        });
      },
      export: async () => {
        const data = await db.exportAll();
        if (Array.isArray(data.files)) data.files = data.files.map(f => ({ id: f.id, kind: f.kind, name: f.name, mime: f.mime, size: f.size, createdAt: f.createdAt, source: f.source }));
        ui.download('shnuk-data.json', JSON.stringify({ system: 'Shnuk OS', version: version(), exportedAt: new Date().toISOString(), stores: data }, null, 2), 'application/json');
        ui.sound.play('tap');
      },
      reset: () => ui.confirm('сброс системы', 'Заметки, файлы, программы, настройки и установленная сборка будут удалены. Система перезагрузится и установит себя заново.', 'стереть всё', async () => {
        await db.clearAll();
        try { await window.ShnukBoot?.purge?.(); } catch (e) {}
        location.reload();
      }),
      'gestures-info': () => {
        const el = document.createElement('div');
        el.innerHTML = `<div class="group">
          <div class="row"><div class="row-main"><div class="row-label">шторка</div><div class="row-sub">свайп вниз из любого места рабочего стола или по строке состояния</div></div></div>
          <div class="row"><div class="row-main"><div class="row-label">меню приложений</div><div class="row-sub">свайп вверх из любого места стола · свайп вниз закрывает</div></div></div>
          <div class="row"><div class="row-main"><div class="row-label">недавние</div><div class="row-sub">удержание нижней панели или свайп вверх с паузой</div></div></div>
          <div class="row"><div class="row-main"><div class="row-label">домой и назад</div><div class="row-sub">свайп вверх по нижней панели · свайп от края экрана к центру</div></div></div>
          <div class="row"><div class="row-main"><div class="row-label">редактирование стола</div><div class="row-sub">удержание фона · фон размывается, минус на значке убирает приложение</div></div></div>
          <div class="row"><div class="row-main"><div class="row-label">быстрая заметка</div><div class="row-sub">текст правится прямо в виджете, жесты стола над ним не срабатывают</div></div></div>
        </div>`;
        ui.sheet({ title: 'жесты системы', body: el, actions: [{ label: 'понятно' }] });
      },
      update: async () => {
        const b = boot();
        if (!b) return;
        const info = await b.recheck();
        fillDynamic();
        if (info.mode === 'update') { sys._updateShown = false; sys.offerUpdate(); }
        else ui.sheet({ title: info.mode === 'network' ? 'память недоступна' : 'обновлений нет', body: `<p class="sheet-text">${info.mode === 'network' ? 'Сборка не может сохраниться в память устройства.' : 'Установлена последняя версия · сборка ' + b.short(info.installed)}</p>`, actions: [{ label: 'понятно' }] });
      }
    };

    root.addEventListener('click', e => {
      const sec = e.target.closest('[data-sec]');
      if (sec) { openSection(sec.dataset.sec); return; }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (act && ACTIONS[act]) { ACTIONS[act](); return; }
      const hit = e.target.closest('[data-item]');
      if (hit && state.view === 'list' && state.q) {
        const id = hit.dataset.item;
        const owner = SECTIONS.find(s => s.items.some(i => i.id === id));
        if (owner) openSection(owner.id, id);
      }
    });

    openList();

    return {
      back() {
        if (state.view !== 'list') { openList(); return true; }
        if (state.q) { state.q = ''; openList(); return true; }
        return false;
      },
      refresh: fillDynamic
    };
  },
  onBack(i) { return i.back(); },
  onResume(i) { i.refresh?.(); }
});