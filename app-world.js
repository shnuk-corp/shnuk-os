Shnuk.registerApp({
  id: 'world', available: true,
  mount(root, ctx) {
    const { ui, db, sys } = ctx;
    const esc = ui.esc;
    const OWNER = 'shnuk-corp', REPO = 'world';
    const API = `https://api.github.com/repos/${OWNER}/${REPO}`;
    const S = { items: [], q: '', tab: 'all', loading: false, error: '', at: 0, branch: '', busyId: '', fromCache: false };

    const IMG = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;
    const NAME_FILE = /^(name|title|app-name|program|имя|название)\.(txt|text|md)$/i;
    const MANIFEST = /^(app|manifest|program|shnuk)\.json$/i;
    const idOf = path => 'w-' + sys.slug(path);

    async function jget(url, ms = 15000) {
      const ac = new AbortController();
      const t = setTimeout(() => { try { ac.abort(); } catch (e) {} }, ms);
      try {
        const res = await fetch(url, { signal: ac.signal, headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
        if (res.status === 403 || res.status === 429) throw new Error('GitHub ограничил число запросов. Каталог обновляется не чаще раза в минуту — попробуйте позже.');
        if (res.status === 404) throw new Error(`Репозиторий ${OWNER}/${REPO} не найден или закрыт.`);
        if (!res.ok) throw new Error('GitHub ответил ' + res.status);
        return await res.json();
      } finally { clearTimeout(t); }
    }
    async function tget(url, ms = 20000) {
      const ac = new AbortController();
      const t = setTimeout(() => { try { ac.abort(); } catch (e) {} }, ms);
      try {
        const res = await fetch(url, { signal: ac.signal, cache: 'no-store' });
        if (!res.ok) throw new Error('файл не скачался (' + res.status + ')');
        return await res.text();
      } finally { clearTimeout(t); }
    }
    async function dataUrl(url, ms = 20000) {
      const ac = new AbortController();
      const t = setTimeout(() => { try { ac.abort(); } catch (e) {} }, ms);
      try {
        const res = await fetch(url, { signal: ac.signal, cache: 'no-store' });
        if (!res.ok) throw new Error('иконка не скачалась');
        const blob = await res.blob();
        if (blob.size > 900000) return null;
        return await new Promise((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve(String(r.result));
          r.onerror = () => reject(r.error || new Error('иконка не прочитана'));
          r.readAsDataURL(blob);
        });
      } finally { clearTimeout(t); }
    }

    function pickFiles(list) {
      const files = list.filter(x => x.type === 'file');
      const manifest = files.find(f => MANIFEST.test(f.name));
      const nameFile = files.find(f => NAME_FILE.test(f.name)) || files.find(f => /^name$/i.test(f.name));
      const icon = files.find(f => /^icon\.(png|jpe?g|webp|svg|gif)$/i.test(f.name)) || files.find(f => IMG.test(f.name));
      const entry = files.find(f => /^index\.html?$/i.test(f.name)) || files.find(f => /\.html?$/i.test(f.name));
      return { manifest, nameFile, icon, entry, files };
    }

    async function readFolder(dir, branch) {
      const list = await jget(`${API}/contents/${encodeURIComponent(dir.path)}?ref=${encodeURIComponent(branch)}`);
      if (!Array.isArray(list)) return null;
      const { manifest, nameFile, icon, entry, files } = pickFiles(list);
      const names = files.map(f => f.name).slice(0, 40);
      if (!entry) return { path: dir.path, name: dir.name, fileNames: names, broken: 'в папке нет html-файла' };
      let meta = {};
      if (manifest) {
        try { meta = JSON.parse(await tget(manifest.download_url)) || {}; } catch (e) { meta = {}; }
      }
      let name = String(meta.name || '').trim();
      let nameFrom = manifest && meta.name ? manifest.name : '';
      if (!name && nameFile) {
        try { name = (await tget(nameFile.download_url)).split('\n')[0].trim(); nameFrom = nameFile.name; } catch (e) {}
      }
      if (!name) { name = dir.name; nameFrom = 'имя папки'; }
      const iconFile = meta.icon ? files.find(f => f.name === meta.icon) : null;
      const useIcon = iconFile || icon;
      let iconData = null;
      if (useIcon && useIcon.download_url) {
        try { iconData = await dataUrl(useIcon.download_url); } catch (e) { iconData = null; }
      }
      const entryName = meta.entry && files.find(f => f.name === meta.entry) ? meta.entry : entry.name;
      const entryFile = files.find(f => f.name === entryName) || entry;
      return {
        path: dir.path,
        name: name.slice(0, 40),
        desc: String(meta.description || meta.desc || '').slice(0, 180),
        version: String(meta.version || '').slice(0, 16),
        iconData,
        iconName: useIcon ? useIcon.name : '',
        nameFrom,
        manifestName: manifest ? manifest.name : '',
        entry: entryFile.name,
        entryUrl: entryFile.download_url,
        size: entryFile.size || 0,
        fileNames: names,
        files: files.length
      };
    }

    async function scan(force) {
      if (S.loading) return;
      const cached = sys.settings.worldCache;
      if (!force && cached && Array.isArray(cached.items) && cached.items.length) {
        S.items = cached.items; S.at = cached.at; S.branch = cached.branch || ''; S.fromCache = true; S.error = '';
        paint();
        return;
      }
      S.loading = true; S.error = ''; S.fromCache = false; paint();
      try {
        const info = await jget(API);
        const branch = info.default_branch || 'main';
        const rootList = await jget(`${API}/contents?ref=${encodeURIComponent(branch)}`);
        if (!Array.isArray(rootList)) throw new Error('репозиторий пуст');
        const dirs = rootList.filter(x => x.type === 'dir' && !/^(\.|node_modules|assets|docs)/i.test(x.name));
        if (!dirs.length) throw new Error('в репозитории нет папок с программами');
        const out = [];
        for (const d of dirs) {
          try {
            const item = await readFolder(d, branch);
            if (item) out.push(item);
          } catch (e) {
            out.push({ path: d.path, name: d.name, broken: String(e.message || e).slice(0, 120) });
          }
          S.items = out.slice(); paint();
        }
        S.items = out; S.at = Date.now(); S.branch = branch;
        await sys.set('worldCache', { at: S.at, branch, items: out });
      } catch (e) {
        S.error = String(e.message || e);
        const c = sys.settings.worldCache;
        if (c && Array.isArray(c.items) && c.items.length) { S.items = c.items; S.at = c.at; S.branch = c.branch || ''; S.fromCache = true; }
      } finally {
        S.loading = false; paint();
      }
    }

    const installedOf = item => item ? sys.userApps.find(a => a.id === idOf(item.path)) : null;
    function visible() {
      let l = S.items.slice();
      if (S.tab === 'ready') l = l.filter(i => !i.broken);
      else if (S.tab === 'installed') l = l.filter(i => installedOf(i));
      else if (S.tab === 'new') l = l.filter(i => !i.broken && !installedOf(i));
      const q = S.q.trim().toLowerCase();
      if (q) l = l.filter(i => (i.name || '').toLowerCase().includes(q) || (i.path || '').toLowerCase().includes(q) || (i.desc || '').toLowerCase().includes(q));
      return l;
    }

    function shell() {
      root.innerHTML = `
        <div class="app-head">
          <span class="app-title">Shnuk World</span>
          <button class="hact" data-refresh aria-label="обновить каталог">${ui.icon('reset')}</button>
          <button class="hact" data-info aria-label="о каталоге">${ui.icon('info')}</button>
        </div>
        <div class="app-body scroll" data-body></div>`;
      root.querySelector('[data-refresh]').addEventListener('click', () => { ui.sound.play('tap'); scan(true); });
      root.querySelector('[data-info]').addEventListener('click', infoSheet);
      paint();
    }

    function paint() {
      const body = root.querySelector('[data-body]');
      if (!body) return;
      const ready = S.items.filter(i => !i.broken).length;
      const inst = S.items.filter(i => installedOf(i)).length;
      body.innerHTML = `
        <div class="wd-hero">
          <div class="wd-hero-t">Каталог программ</div>
          <div class="wd-hero-s">Каждая папка репозитория ${esc(OWNER)}/${esc(REPO)} — отдельная программа: html-файл, иконка и файл с названием.</div>
          <div class="wd-stats">
            <div class="wd-stat"><b>${S.items.length}</b><span>папок</span></div>
            <div class="wd-stat"><b>${ready}</b><span>готовы</span></div>
            <div class="wd-stat"><b>${inst}</b><span>установлено</span></div>
          </div>
          <div class="wd-meta">${S.loading ? 'сканирую репозиторий…' : S.at ? 'обновлено ' + ui.timeAgo(S.at) + (S.branch ? ' · ветка ' + esc(S.branch) : '') + (S.fromCache ? ' · из памяти' : '') : 'каталог ещё не сканировался'}</div>
        </div>
        ${S.error ? `<div class="wd-err">${esc(S.error)}${S.items.length ? ' Показан сохранённый список.' : ''}</div>` : ''}
        <div class="search-box">${ui.icon('search')}<input type="text" data-q placeholder="поиск по каталогу" value="${esc(S.q)}" aria-label="поиск"></div>
        <div class="wd-tabs">
          ${[['all','все'],['new','не установлены'],['installed','установленные'],['ready','готовы']].map(([k, n]) => `<button class="wd-tab ${S.tab === k ? 'on' : ''}" data-tab="${k}">${n}</button>`).join('')}
        </div>
        <div class="wd-list" data-list></div>`;
      const q = body.querySelector('[data-q]');
      q.addEventListener('input', () => { S.q = q.value; paintList(); });
      body.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
        S.tab = b.dataset.tab;
        body.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x.dataset.tab === S.tab));
        paintList(); ui.sound.play('tap');
      }));
      paintList();
    }

    function paintList() {
      const body = root.querySelector('[data-body]');
      if (!body) return;
      const box = body.querySelector('[data-list]');
      const items = visible();
      if (!items.length) {
        box.innerHTML = `<div class="empty">${ui.icon('world')}
          <div class="empty-t">${S.loading ? 'читаю репозиторий' : S.items.length ? 'ничего не найдено' : 'каталог пуст'}</div>
          <div class="empty-s">${S.loading ? 'Папки появятся по мере чтения.' : S.items.length ? 'Измените запрос или фильтр.' : 'Нажмите обновить в заголовке, чтобы просканировать репозиторий.'}</div>
          ${S.loading || S.items.length ? '' : '<button class="btn" data-scan>сканировать</button>'}</div>`;
        box.querySelector('[data-scan]')?.addEventListener('click', () => scan(true));
        return;
      }
      box.innerHTML = items.map(i => {
        const app = installedOf(i);
        const busy = S.busyId === i.path;
        return `<div class="wd-card ${i.broken ? 'broken' : ''}" data-path="${esc(i.path)}">
          <span class="wd-ic">${i.iconData ? `<img src="${i.iconData}" alt="">` : ui.icon('files')}</span>
          <div class="wd-main">
            <div class="wd-name">${esc(i.name)}</div>
            <div class="wd-sub">${esc(i.broken || i.desc || 'Программа для Shnuk OS')}</div>
            <div class="wd-tags">
              <span class="wd-tag">${esc(i.path)}</span>
              ${i.size ? `<span class="wd-tag">${ui.bytes(i.size)}</span>` : ''}
              ${i.version ? `<span class="wd-tag">v${esc(i.version)}</span>` : ''}
              ${app ? `<span class="wd-tag on">установлено v${app.version}</span>` : ''}
            </div>
          </div>
          <div class="wd-acts">
            ${i.broken ? `<button class="btn small ghost" data-files="${esc(i.path)}">состав</button>`
              : busy ? `<button class="btn small ghost" disabled>ставлю…</button>`
              : app ? `<button class="btn small" data-open="${esc(i.path)}">открыть</button>
                       <button class="btn small ghost" data-install="${esc(i.path)}">обновить</button>
                       <button class="btn small ghost" data-files="${esc(i.path)}">состав</button>`
              : `<button class="btn small" data-install="${esc(i.path)}">установить</button>
                 <button class="btn small ghost" data-files="${esc(i.path)}">состав</button>`}
          </div>
        </div>`;
      }).join('');
      box.querySelectorAll('[data-install]').forEach(b => b.addEventListener('click', () => install(b.dataset.install)));
      box.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => {
        const app = installedOf(S.items.find(i => i.path === b.dataset.open));
        if (app) sys.openApp(app.id);
      }));
      box.querySelectorAll('[data-files]').forEach(b => b.addEventListener('click', () => filesSheet(b.dataset.files)));
    }

    async function install(path) {
      const item = S.items.find(i => i.path === path);
      if (!item || item.broken || S.busyId) return;
      S.busyId = path; paintList();
      ui.sound.play('tap');
      try {
        const code = await tget(item.entryUrl, 25000);
        if (!code.trim()) throw new Error('html-файл пуст');
        const res = await sys.installApp({
          id: idOf(item.path), name: item.name, kind: 'html', code,
          iconData: item.iconData, desc: item.desc || `Из каталога ${OWNER}/${REPO} · ${item.path}`,
          source: 'world'
        });
        S.busyId = '';
        paint();
        ui.sound.play('window');
        ui.sheet({
          title: res.updated ? 'программа обновлена' : 'программа установлена',
          body: `<p class="sheet-text">«${esc(res.app.name)}» · версия ${res.app.version}${res.sameCode ? ' · код не изменился' : ''}. Значок уже на рабочем столе, открывается на весь экран.</p>`,
          actions: [{ label: 'готово' }, { label: 'открыть', kind: 'ghost', onClick: c => { c(); sys.openApp(res.app.id); } }]
        });
      } catch (e) {
        S.busyId = '';
        paintList();
        ui.sound.play('error');
        ui.sheet({ title: 'установка не выполнена', body: `<p class="sheet-text">${esc(String(e.message || e))}</p>`, actions: [{ label: 'понятно' }] });
      }
    }

    function filesSheet(path) {
      const i = S.items.find(x => x.path === path);
      if (!i) return;
      const names = i.fileNames || [];
      const has = re => names.some(n => re.test(n));
      const row = (ok, title, sub) => `<div class="ac-row">
        <span class="fl-check" style="background:${ok ? 'var(--green)' : 'var(--sunk)'};color:${ok ? '#fff' : 'var(--ink3)'}">${ui.icon(ok ? 'check' : 'close')}</span>
        <div class="ac-row-main"><div class="ac-row-name">${esc(title)}</div><div class="ac-row-sub">${esc(sub)}</div></div>
      </div>`;
      const el = document.createElement('div');
      el.innerHTML = `
        <p class="sheet-text">Папка <b>${esc(i.path)}</b>${i.broken ? ' · ' + esc(i.broken) : ''}</p>
        <div class="ac-list" style="margin-top:12px">
          ${row(!!i.entry, 'html-файл программы', i.entry ? i.entry + ' · ' + ui.bytes(i.size || 0) : 'нужен index.html или любой .html')}
          ${row(!!i.iconName, 'иконка', i.iconName || 'нужен icon.png или другая картинка')}
          ${row(!!i.nameFrom, 'название программы', i.nameFrom ? i.nameFrom + ' → ' + i.name : 'нужен name.txt с названием в первой строке')}
          ${row(!!i.manifestName, 'app.json', i.manifestName ? i.manifestName + ' · задаёт name, icon, entry, description, version' : 'необязательно')}
        </div>
        <div class="sec">файлы в папке</div>
        ${names.length ? `<div class="wd-tags">${names.map(n => `<span class="wd-tag">${esc(n)}</span>`).join('')}</div>` : '<div class="ac-note">Список файлов появится после сканирования репозитория.</div>'}`;
      ui.sheet({ title: 'состав папки', body: el, actions: [{ label: 'понятно' }] });
    }

    function infoSheet() {
      const el = document.createElement('div');
      el.innerHTML = `<div class="group">
        <div class="row"><div class="row-main"><div class="row-label">Откуда берутся программы</div><div class="row-sub">Shnuk World читает репозиторий github.com/${esc(OWNER)}/${esc(REPO)} через открытый API GitHub и считает каждую папку верхнего уровня отдельной программой.</div></div></div>
        <div class="row"><div class="row-main"><div class="row-label">index.html — обязательно</div><div class="row-sub">Сама программа. Подойдёт любой .html в папке, index.html берётся первым.</div></div></div>
        <div class="row"><div class="row-main"><div class="row-label">icon.png — обязательно</div><div class="row-sub">Иконка на рабочем столе. Подойдёт icon.jpg, icon.webp, icon.svg или любая другая картинка в папке.</div></div></div>
        <div class="row"><div class="row-main"><div class="row-label">name.txt — обязательно</div><div class="row-sub">Название программы в первой строке. Подойдёт также title.txt или app-name.txt.</div></div></div>
        <div class="row"><div class="row-main"><div class="row-label">app.json — необязательно</div><div class="row-sub">Манифест перекрывает остальные файлы: {"name","icon","entry","description","version"}.</div></div></div>
        <div class="row"><div class="row-main"><div class="row-label">Как ставится</div><div class="row-sub">Html и иконка скачиваются в память устройства. Программа открывается на весь экран, без верхней панели. Домой — касание или свайп вверх по нижней панели, назад — свайп от края экрана.</div></div></div>
        <div class="row"><div class="row-main"><div class="row-label">Ограничения GitHub</div><div class="row-sub">Без токена API отдаёт 60 запросов в час на устройство. Список сохраняется в память, поэтому каталог открывается мгновенно и работает офлайн.</div></div></div>
      </div>`;
      ui.sheet({ title: 'о каталоге', body: el, actions: [{ label: 'понятно' }, { label: 'очистить кэш', kind: 'ghost', onClick: async c => { c(); await sys.set('worldCache', null); S.items = []; S.at = 0; paint(); } }] });
    }

    ctx.on('apps', () => { if (S.items.length) paint(); });
    shell();
    scan(false);

    return { back() { if (S.q || S.tab !== 'all') { S.q = ''; S.tab = 'all'; paint(); return true; } return false; } };
  },
  onBack(i) { return i.back(); }
});