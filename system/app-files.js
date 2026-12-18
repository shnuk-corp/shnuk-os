Shnuk.registerApp({
  id: 'files', available: true,
  mount(root, ctx) {
    const { ui, db, sys } = ctx;
    const esc = ui.esc;
    const S = { files: [], q: '', sort: 'new', kind: 'all', sel: new Set(), view: 'list', cur: null, undo: null, busy: false };

    const kindOf = (name, mime) => {
      const n = String(name || '').toLowerCase(), m = String(mime || '');
      if (/\.(png|jpe?g|gif|webp|bmp|svg|avif)$/.test(n) || /^image\//.test(m)) return 'image';
      if (/\.(zip|jar)$/.test(n) || /zip/.test(m)) return 'archive';
      if (/\.shnuk$/.test(n)) return 'app';
      if (/\.(txt|md|json|js|jsx|html|css|py|csv|log|xml|yml)$/.test(n) || /^text\//.test(m)) return 'text';
      return 'file';
    };
    const mimeOf = name => {
      const n = String(name || '').toLowerCase();
      if (/\.png$/.test(n)) return 'image/png';
      if (/\.jpe?g$/.test(n)) return 'image/jpeg';
      if (/\.gif$/.test(n)) return 'image/gif';
      if (/\.webp$/.test(n)) return 'image/webp';
      if (/\.svg$/.test(n)) return 'image/svg+xml';
      if (/\.json$/.test(n)) return 'application/json';
      if (/\.html?$/.test(n)) return 'text/html';
      if (/\.css$/.test(n)) return 'text/css';
      if (/\.js$/.test(n)) return 'text/javascript';
      if (/\.zip$/.test(n)) return 'application/zip';
      if (/\.shnuk$/.test(n)) return 'application/x-shnuk-app';
      if (/\.(txt|md|csv|log|py|xml|yml)$/.test(n)) return 'text/plain';
      return 'application/octet-stream';
    };
    const KINDS = [['all', 'все'], ['image', 'картинки'], ['archive', 'архивы'], ['app', 'программы'], ['text', 'текст'], ['file', 'прочее']];
    const ICON = { image: 'image', archive: 'archive', app: 'install', text: 'file', file: 'file' };
    const LABEL = { image: 'картинка', archive: 'архив', app: 'программа', text: 'текст', file: 'файл' };

    const b64 = blob => new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(String(r.result).split(',')[1] || '');
      r.onerror = () => rej(r.error || new Error('не удалось прочитать файл'));
      r.readAsDataURL(blob);
    });
    const unb64 = (s, mime) => {
      const bin = atob(s);
      const a = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
      return new Blob([a], { type: mime || 'application/octet-stream' });
    };
    const stamp = () => { const d = new Date(); return `${d.getFullYear()}-${ui.pad(d.getMonth() + 1)}-${ui.pad(d.getDate())}`; };
    const bodyEl = () => root.querySelector('[data-body]');

    async function load() {
      const all = await db.getAll('files');
      S.files = all.map(f => ({ ...f, kind: f.kind === 'image' ? 'image' : kindOf(f.name, f.mime) }));
      const ids = new Set(S.files.map(f => f.id));
      [...S.sel].forEach(id => { if (!ids.has(id)) S.sel.delete(id); });
    }
    const visible = () => {
      let l = S.files.slice();
      if (S.kind !== 'all') l = l.filter(f => f.kind === S.kind);
      const q = S.q.trim().toLowerCase();
      if (q) l = l.filter(f => String(f.name || '').toLowerCase().includes(q));
      l.sort((a, b) => S.sort === 'new' ? b.createdAt - a.createdAt
        : S.sort === 'old' ? a.createdAt - b.createdAt
        : S.sort === 'name' ? String(a.name).localeCompare(String(b.name), 'ru')
        : (b.size || 0) - (a.size || 0));
      return l;
    };
    function refresh() {
      if (S.view === 'detail' || !bodyEl()) { shell(); return; }
      paintList();
    }

    function shell() {
      S.view = 'list'; S.cur = null;
      root.innerHTML = `
        <div class="app-head">
          <span class="app-title">Файлы</span>
          <button class="hact" data-import aria-label="перенести с устройства">${ui.icon('upload')}</button>
          <button class="hact danger" data-del-top aria-label="удалить выбранные">${ui.icon('trash')}</button>
          <button class="hact" data-more aria-label="ещё">${ui.icon('layers')}</button>
        </div>
        <div class="app-body scroll" data-body></div>`;
      root.querySelector('[data-import]').addEventListener('click', importFiles);
      root.querySelector('[data-del-top]').addEventListener('click', deleteSelected);
      root.querySelector('[data-more]').addEventListener('click', moreSheet);
      paintList();
    }

    function paintList() {
      const body = bodyEl();
      if (!body) return;
      body.innerHTML = `
        <div class="search-box">${ui.icon('search')}<input type="text" data-q placeholder="поиск по файлам" value="${esc(S.q)}" aria-label="поиск"></div>
        <div class="chip-row" data-kinds>${KINDS.map(([k, n]) => `<button class="chip ${S.kind === k ? 'on' : ''}" data-kind="${k}">${n}</button>`).join('')}</div>
        <div class="fl-tools">
          <button class="btn small" data-import>${ui.icon('upload')}с устройства</button>
          <button class="btn small ghost" data-del-sel style="color:var(--red)">${ui.icon('trash')}удалить</button>
          <button class="btn small ghost" data-zip>${ui.icon('archive')}в архив</button>
          <button class="btn small ghost" data-dl>${ui.icon('download')}скачать</button>
          <button class="btn small ghost" data-install>${ui.icon('install')}установить .shnuk</button>
          <button class="btn small" data-backup>${ui.icon('save')}бэкап</button>
        </div>
        <div class="fl-bar">
          <span data-count></span>
          <select class="input" data-sort style="height:32px;width:auto;font-size:12px">
            <option value="new"${S.sort === 'new' ? ' selected' : ''}>новые</option>
            <option value="old"${S.sort === 'old' ? ' selected' : ''}>старые</option>
            <option value="name"${S.sort === 'name' ? ' selected' : ''}>по имени</option>
            <option value="size"${S.sort === 'size' ? ' selected' : ''}>по размеру</option>
          </select>
          <button class="btn small ghost" data-all></button>
        </div>
        <div data-undo></div>
        <div class="fl-list" data-list></div>`;
      const q = body.querySelector('[data-q]');
      q.addEventListener('input', () => { S.q = q.value; paintRows(); });
      body.querySelectorAll('[data-kind]').forEach(b => b.addEventListener('click', () => {
        S.kind = b.dataset.kind;
        body.querySelectorAll('[data-kind]').forEach(x => x.classList.toggle('on', x.dataset.kind === S.kind));
        paintRows(); ui.sound.play('tap');
      }));
      body.querySelector('[data-sort]').addEventListener('change', e => { S.sort = e.target.value; paintRows(); });
      body.querySelector('[data-import]').addEventListener('click', importFiles);
      body.querySelector('[data-del-sel]').addEventListener('click', deleteSelected);
      body.querySelector('[data-zip]').addEventListener('click', makeZip);
      body.querySelector('[data-dl]').addEventListener('click', downloadSel);
      body.querySelector('[data-install]').addEventListener('click', installFromDevice);
      body.querySelector('[data-backup]').addEventListener('click', backupSheet);
      body.querySelector('[data-all]').addEventListener('click', () => {
        const list = visible();
        if (!list.length) return;
        if (S.sel.size === list.length) S.sel.clear();
        else list.forEach(f => S.sel.add(f.id));
        paintRows(); ui.sound.play('tap');
      });
      paintRows();
      paintUndo();
    }

    function paintUndo() {
      const box = root.querySelector('[data-undo]');
      if (!box) return;
      if (!S.undo) { box.innerHTML = ''; return; }
      box.innerHTML = `<div class="undo-bar"><span>Удалено ${S.undo.length} ${ui.plural(S.undo.length, ['файл', 'файла', 'файлов'])}</span><button data-undo-back>вернуть</button></div>`;
      box.querySelector('[data-undo-back]').addEventListener('click', async () => {
        for (const f of S.undo) await db.put('files', f);
        S.undo = null;
        await load(); refresh();
        ui.sound.play('tap');
      });
    }

    function paintRows() {
      const body = bodyEl();
      if (!body) return;
      const list = body.querySelector('[data-list]');
      if (!list) return;
      const items = visible();
      const cnt = body.querySelector('[data-count]');
      if (cnt) cnt.textContent = `${items.length} из ${S.files.length} · ${ui.bytes(items.reduce((s, f) => s + (f.size || 0), 0))}${S.sel.size ? ' · выбрано ' + S.sel.size : ''}`;
      const all = body.querySelector('[data-all]');
      if (all) { all.textContent = S.sel.size && S.sel.size === items.length ? 'снять' : 'выбрать все'; all.disabled = !items.length; }
      const zipBtn = body.querySelector('[data-zip]'), dlBtn = body.querySelector('[data-dl]'), delBtn = body.querySelector('[data-del-sel]');
      if (zipBtn) zipBtn.disabled = !items.length;
      if (dlBtn) dlBtn.disabled = !S.sel.size;
      if (delBtn) {
        delBtn.disabled = !S.sel.size;
        delBtn.innerHTML = ui.icon('trash') + (S.sel.size ? `удалить ${S.sel.size}` : 'удалить');
      }
      const top = root.querySelector('[data-del-top]');
      if (top) top.style.opacity = S.sel.size ? '1' : '.35';
      if (!items.length) {
        list.innerHTML = `<div class="empty">${ui.icon('files')}
          <div class="empty-t">${S.q || S.kind !== 'all' ? 'ничего не найдено' : 'файлов пока нет'}</div>
          <div class="empty-s">${S.q || S.kind !== 'all' ? 'измените запрос или фильтр' : 'перенесите файлы с устройства — картинки появятся и в галерее'}</div>
          <button class="btn" data-import2>${ui.icon('upload')}перенести с устройства</button></div>`;
        list.querySelector('[data-import2]').addEventListener('click', importFiles);
        return;
      }
      list.innerHTML = items.map(f => `
        <div class="fl-row ${S.sel.has(f.id) ? 'sel' : ''}" data-id="${f.id}">
          <button class="fl-check" data-pick="${f.id}" aria-label="выбрать ${esc(f.name)}" aria-pressed="${S.sel.has(f.id)}">${ui.icon('check')}</button>
          <span class="fl-thumb" data-thumb="${f.id}">${ui.icon(ICON[f.kind])}</span>
          <button class="fl-main" data-open="${f.id}">
            <span class="fl-name">${esc(f.name)}</span>
            <span class="fl-meta">${ui.bytes(f.size)} · ${ui.dateShort(f.createdAt)}${f.source === 'device' ? ' · с устройства' : f.source === 'zip' ? ' · из архива' : ''}</span>
          </button>
          <span class="fl-kind">${LABEL[f.kind]}</span>
          <button class="hact danger" data-del="${f.id}" aria-label="удалить ${esc(f.name)}">${ui.icon('trash')}</button>
        </div>`).join('');
      list.querySelectorAll('[data-pick]').forEach(b => b.addEventListener('click', e => {
        e.stopPropagation();
        const id = b.dataset.pick;
        S.sel.has(id) ? S.sel.delete(id) : S.sel.add(id);
        paintRows(); ui.sound.play('tap'); ui.haptic(4);
      }));
      list.querySelectorAll('[data-open]').forEach(b => b.addEventListener('click', () => openFile(b.dataset.open)));
      list.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', e => {
        e.stopPropagation();
        const f = S.files.find(x => x.id === b.dataset.del);
        if (!f) return;
        ui.confirm('удалить файл', `«${f.name}» будет удалён из Shnuk OS. Сразу после удаления его можно вернуть.`, 'удалить', async () => {
          await db.del('files', f.id);
          S.undo = [f]; S.sel.delete(f.id);
          await load(); refresh();
          ui.sound.play('swipe'); ui.haptic(8);
        });
      }));
      list.querySelectorAll('[data-thumb]').forEach(t => {
        const f = S.files.find(x => x.id === t.dataset.thumb);
        if (f && f.kind === 'image' && f.blob) {
          const url = URL.createObjectURL(f.blob);
          t.innerHTML = `<img src="${url}" alt="" loading="lazy">`;
          ctx.cleanup(() => URL.revokeObjectURL(url));
        }
      });
    }

    function deleteSelected() {
      if (!S.sel.size) {
        ui.sheet({ title: 'нечего удалять', body: '<p class="sheet-text">Отметьте файлы галочками слева в списке или нажмите корзину справа у нужного файла.</p>', actions: [{ label: 'понятно' }] });
        return;
      }
      const ids = [...S.sel];
      ui.confirm('удалить файлы', `Будет удалено ${ids.length} ${ui.plural(ids.length, ['файл', 'файла', 'файлов'])}. Сразу после удаления их можно вернуть.`, 'удалить', async () => {
        const back = S.files.filter(f => ids.includes(f.id)).map(f => ({ ...f }));
        for (const id of ids) await db.del('files', id);
        S.sel.clear(); S.undo = back;
        await load(); refresh();
        ui.sound.play('swipe'); ui.haptic(8);
      });
    }

    async function importFiles() {
      if (S.busy) return;
      const picked = await ui.pickFiles({ multiple: true });
      if (!picked.length) return;
      S.busy = true;
      let n = 0;
      try {
        for (const file of picked) {
          const kind = kindOf(file.name, file.type);
          const rec = { id: ui.uid(), kind, name: file.name, mime: file.type || mimeOf(file.name), blob: file, size: file.size, createdAt: Date.now(), source: 'device' };
          if (kind === 'image' && !/svg/.test(file.type)) {
            const dims = await new Promise(res => {
              const u = URL.createObjectURL(file);
              const im = new Image();
              im.onload = () => { res({ w: im.naturalWidth, h: im.naturalHeight }); URL.revokeObjectURL(u); };
              im.onerror = () => { res(null); URL.revokeObjectURL(u); };
              im.src = u;
            }).catch(() => null);
            if (dims) Object.assign(rec, dims);
          }
          await db.put('files', rec); n++;
        }
      } finally { S.busy = false; }
      S.undo = null;
      await load(); refresh();
      ui.sound.play('window');
      await sys.notify({ app: 'files', title: 'Файлы перенесены', body: `${n} ${ui.plural(n, ['файл', 'файла', 'файлов'])} теперь в Shnuk OS`, silent: true });
    }

    async function makeZip() {
      if (S.busy) return;
      const ids = S.sel.size ? [...S.sel] : visible().map(f => f.id);
      if (!ids.length) return;
      S.busy = true;
      try {
        const entries = [];
        for (const id of ids) {
          const f = S.files.find(x => x.id === id);
          if (!f || !f.blob) continue;
          entries.push({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) });
        }
        if (!entries.length) return;
        const blob = ui.zipStore(entries);
        const name = `архив-${stamp()}.zip`;
        await db.put('files', { id: ui.uid(), kind: 'archive', name, mime: 'application/zip', blob, size: blob.size, createdAt: Date.now(), source: 'shnuk' });
        S.sel.clear(); S.undo = null;
        await load(); refresh();
        ui.sound.play('window');
        await sys.notify({ app: 'files', title: 'Архив создан', body: `${name} · ${entries.length} ${ui.plural(entries.length, ['файл', 'файла', 'файлов'])}`, silent: true });
      } catch (err) {
        ui.sheet({ title: 'архив не создан', body: `<p class="sheet-text">${esc(err.message || 'не удалось собрать архив')}</p>`, actions: [{ label: 'понятно' }] });
      } finally { S.busy = false; }
    }

    async function downloadSel() {
      const ids = S.sel.size ? [...S.sel] : (S.cur ? [S.cur] : []);
      if (!ids.length) {
        ui.sheet({ title: 'скачать файлы', body: '<p class="sheet-text">Отметьте файлы галочками слева в списке — затем нажмите «скачать». Несколько файлов уедут одним zip-архивом.</p>', actions: [{ label: 'понятно' }] });
        return;
      }
      if (ids.length === 1) {
        const f = S.files.find(x => x.id === ids[0]);
        if (f?.blob) ui.download(f.name, f.blob);
        ui.sound.play('tap');
        return;
      }
      const entries = [];
      for (const id of ids) {
        const f = S.files.find(x => x.id === id);
        if (f?.blob) entries.push({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) });
      }
      ui.download(`shnuk-файлы-${stamp()}.zip`, ui.zipStore(entries));
      ui.sound.play('tap');
    }

    async function extract(f) {
      if (S.busy) return;
      S.busy = true;
      const wait = ui.sheet({ title: 'распаковка', body: `<p class="sheet-text">Читаю «${esc(f.name)}»…</p>`, actions: [] });
      await new Promise(r => setTimeout(r, 60));
      let entries = [];
      try {
        entries = await ui.zipRead(f.blob);
      } catch (err) {
        S.busy = false;
        wait.close(true);
        ui.sheet({ title: 'не удалось распаковать', body: `<p class="sheet-text">${esc(err.message || 'архив повреждён')}</p>`, actions: [{ label: 'понятно' }] });
        return;
      }
      let n = 0, bytes = 0;
      const names = [];
      try {
        for (const e of entries) {
          const name = e.name.split('/').pop() || 'файл';
          const mime = mimeOf(name);
          const blob = new Blob([e.data], { type: mime });
          const rec = { id: ui.uid(), kind: kindOf(name, mime), name, mime, blob, size: blob.size, createdAt: Date.now(), source: 'zip' };
          if (rec.kind === 'image' && !/svg/.test(mime)) {
            const dims = await new Promise(res => {
              const u = URL.createObjectURL(blob);
              const im = new Image();
              im.onload = () => { res({ w: im.naturalWidth, h: im.naturalHeight }); URL.revokeObjectURL(u); };
              im.onerror = () => { res(null); URL.revokeObjectURL(u); };
              im.src = u;
            }).catch(() => null);
            if (dims) Object.assign(rec, dims);
          }
          await db.put('files', rec);
          names.push(name); bytes += blob.size; n++;
        }
      } catch (err) {
        S.busy = false;
        wait.close(true);
        await load(); refresh();
        ui.sheet({ title: 'распаковка прервана', body: `<p class="sheet-text">Успело распаковаться ${n}. ${esc(err.message || 'ошибка записи')}</p>`, actions: [{ label: 'понятно' }] });
        return;
      }
      S.busy = false;
      S.sel.clear(); S.undo = null;
      await load();
      wait.close(true);
      refresh();
      ui.sound.play('window');
      const el = document.createElement('div');
      el.innerHTML = `<p class="sheet-text">Из «${esc(f.name)}» добавлено ${n} ${ui.plural(n, ['файл', 'файла', 'файлов'])} · ${ui.bytes(bytes)}.</p>
        <div class="fl-list" style="margin-top:12px">${names.slice(0, 8).map(x => `<div class="fl-row"><span class="fl-thumb">${ui.icon(ICON[kindOf(x, '')])}</span><span class="fl-main"><span class="fl-name">${esc(x)}</span></span></div>`).join('')}
        ${names.length > 8 ? `<div class="ac-note" style="padding:6px 2px">и ещё ${names.length - 8}</div>` : ''}</div>`;
      ui.sheet({ title: 'архив распакован', body: el, actions: [{ label: 'готово' }] });
      await sys.notify({ app: 'files', title: 'Архив распакован', body: `${n} ${ui.plural(n, ['файл', 'файла', 'файлов'])} добавлено`, silent: true });
    }

    async function installRecord(f) {
      try {
        const app = await sys.parseShnuk(await f.blob.text());
        const res = await sys.installApp(app);
        await load(); refresh();
        ui.sheet({
          title: res.updated ? 'программа обновлена' : 'программа установлена',
          body: `<p class="sheet-text">«${esc(res.app.name)}» · версия ${res.app.version}${res.sameCode ? ' · код не изменился' : ''}. Значок появился на рабочем столе.</p>`,
          actions: [{ label: 'готово' }, { label: 'открыть', kind: 'ghost', onClick: c => { c(); sys.openApp(res.app.id); } }]
        });
      } catch (err) {
        ui.sheet({ title: 'установка не выполнена', body: `<p class="sheet-text">${esc(err.message || 'пакет повреждён')}</p>`, actions: [{ label: 'понятно' }] });
      }
    }
    async function installFromDevice() {
      const picked = await ui.pickFiles({ accept: '.shnuk,application/json' });
      if (!picked.length) return;
      try {
        const app = await sys.parseShnuk(await picked[0].text());
        const res = await sys.installApp(app);
        await db.put('files', { id: ui.uid(), kind: 'app', name: picked[0].name, mime: 'application/x-shnuk-app', blob: picked[0], size: picked[0].size, createdAt: Date.now(), source: 'device' });
        await load(); refresh();
        ui.sheet({ title: res.updated ? 'обновлено' : 'установлено', body: `<p class="sheet-text">«${esc(res.app.name)}» · версия ${res.app.version}</p>`, actions: [{ label: 'готово' }, { label: 'открыть', kind: 'ghost', onClick: c => { c(); sys.openApp(res.app.id); } }] });
      } catch (err) {
        ui.sheet({ title: 'установка не выполнена', body: `<p class="sheet-text">${esc(err.message || 'это не пакет Shnuk')}</p>`, actions: [{ label: 'понятно' }] });
      }
    }

    async function openFile(id) {
      const f = S.files.find(x => x.id === id);
      if (!f) return;
      S.view = 'detail'; S.cur = id;
      let inner = `<div class="fl-thumb" style="width:100%;height:120px">${ui.icon(ICON[f.kind])}</div>`;
      let url = null;
      if (f.kind === 'image' && f.blob) {
        url = URL.createObjectURL(f.blob);
        inner = `<img src="${url}" alt="${esc(f.name)}">`;
      } else if (f.kind === 'text' || f.kind === 'app') {
        let text = '';
        try { text = await f.blob.text(); } catch (e) { text = ''; }
        inner = `<pre>${esc(text.slice(0, 20000))}${text.length > 20000 ? '\n…' : ''}</pre>`;
      }
      if (S.cur !== id) return;
      root.innerHTML = `
        <div class="app-head">
          <button class="hact" data-back aria-label="назад">${ui.icon('back')}</button>
          <span class="app-title">${esc(f.name)}</span>
          <button class="hact danger" data-del aria-label="удалить">${ui.icon('trash')}</button>
        </div>
        <div class="app-body scroll">
          <div class="fl-preview">${inner}
            <div class="fl-meta">${LABEL[f.kind]} · ${ui.bytes(f.size)} · ${ui.dateShort(f.createdAt)}${f.w ? ` · ${f.w}×${f.h}` : ''}</div>
            <div class="fl-acts">
              <button class="btn small" data-dl>${ui.icon('download')}скачать</button>
              ${f.kind === 'archive' ? `<button class="btn small ghost" data-unzip>${ui.icon('archive')}распаковать</button>` : ''}
              ${f.kind === 'app' ? `<button class="btn small ghost" data-inst>${ui.icon('install')}установить</button>` : ''}
              ${f.kind === 'image' ? `<button class="btn small ghost" data-wall>${ui.icon('image')}на обои</button>` : ''}
              <button class="btn small ghost" data-del2 style="color:var(--red)">${ui.icon('trash')}удалить</button>
            </div>
          </div>
        </div>`;
      if (url) ctx.cleanup(() => URL.revokeObjectURL(url));
      const del = () => ui.confirm('удалить файл', `«${f.name}» будет удалён из Shnuk OS. Сразу после удаления его можно вернуть.`, 'удалить', async () => {
        await db.del('files', f.id);
        S.undo = [f]; S.sel.delete(f.id);
        await load(); shell();
        ui.sound.play('swipe');
      });
      root.querySelector('[data-back]').addEventListener('click', () => { shell(); ui.sound.play('swipe'); });
      root.querySelector('[data-dl]').addEventListener('click', () => { ui.download(f.name, f.blob); ui.sound.play('tap'); });
      root.querySelector('[data-unzip]')?.addEventListener('click', () => extract(f));
      root.querySelector('[data-inst]')?.addEventListener('click', () => installRecord(f));
      root.querySelector('[data-del]').addEventListener('click', del);
      root.querySelector('[data-del2]').addEventListener('click', del);
      root.querySelector('[data-wall]')?.addEventListener('click', async () => {
        await sys.set('wallpaperPhoto', f.id);
        await sys.set('wallpaper', 'photo');
        ui.sound.play('window');
        await sys.notify({ app: 'files', title: 'Обои обновлены', body: f.name, silent: true });
      });
    }

    function moreSheet() {
      const el = document.createElement('div');
      el.innerHTML = `<div class="group">
        <button class="row" data-a="import"><span class="row-ic">${ui.icon('upload')}</span><div class="row-main"><div class="row-label">перенести с устройства</div><div class="row-sub">любые файлы, несколько сразу</div></div><span class="row-val">${ui.icon('chevR')}</span></button>
        <button class="row" data-a="install"><span class="row-ic">${ui.icon('install')}</span><div class="row-main"><div class="row-label">установить .shnuk</div><div class="row-sub">пакет программы с устройства</div></div><span class="row-val">${ui.icon('chevR')}</span></button>
        <button class="row" data-a="backup"><span class="row-ic">${ui.icon('save')}</span><div class="row-main"><div class="row-label">полный бэкап</div><div class="row-sub">все данные системы одним файлом</div></div><span class="row-val">${ui.icon('chevR')}</span></button>
        <button class="row" data-a="restore"><span class="row-ic">${ui.icon('reset')}</span><div class="row-main"><div class="row-label">восстановить бэкап</div><div class="row-sub">заменит текущие данные</div></div><span class="row-val">${ui.icon('chevR')}</span></button>
        <button class="row danger" data-a="clear"><span class="row-ic">${ui.icon('trash')}</span><div class="row-main"><div class="row-label">удалить выбранные</div><div class="row-sub">${S.sel.size ? S.sel.size + ' отмечено' : 'сначала отметьте файлы'}</div></div><span class="row-val">${ui.icon('chevR')}</span></button>
      </div>`;
      const s = ui.sheet({ title: 'действия с файлами', body: el, actions: [{ label: 'закрыть', kind: 'ghost' }] });
      el.querySelector('[data-a="import"]').addEventListener('click', () => { s.close(); importFiles(); });
      el.querySelector('[data-a="install"]').addEventListener('click', () => { s.close(); installFromDevice(); });
      el.querySelector('[data-a="backup"]').addEventListener('click', () => { s.close(); backupSheet(); });
      el.querySelector('[data-a="restore"]').addEventListener('click', () => { s.close(); restoreBackup(); });
      el.querySelector('[data-a="clear"]').addEventListener('click', () => { s.close(); deleteSelected(); });
    }

    function backupSheet() {
      const el = document.createElement('div');
      el.innerHTML = `<p class="sheet-text">Бэкап соберёт заметки, будильники, настройки, установленные программы и все файлы — включая картинки. Файл уедет в память устройства, восстановление вернёт систему в это состояние.</p>
        <div class="group" style="margin-top:12px">
          <button class="row" data-a="make"><span class="row-ic">${ui.icon('download')}</span><div class="row-main"><div class="row-label">скачать бэкап</div><div class="row-sub">один json со всеми данными</div></div><span class="row-val">${ui.icon('chevR')}</span></button>
          <button class="row" data-a="keep"><span class="row-ic">${ui.icon('save')}</span><div class="row-main"><div class="row-label">сохранить в файлы</div><div class="row-sub">останется внутри Shnuk OS</div></div><span class="row-val">${ui.icon('chevR')}</span></button>
          <button class="row" data-a="restore"><span class="row-ic">${ui.icon('reset')}</span><div class="row-main"><div class="row-label">восстановить из файла</div><div class="row-sub">система перезапустится</div></div><span class="row-val">${ui.icon('chevR')}</span></button>
        </div>
        <div class="ac-note" data-note style="margin-top:10px">Готовим данные…</div>`;
      const s = ui.sheet({ title: 'полный бэкап', body: el, actions: [{ label: 'закрыть', kind: 'ghost' }] });
      let pack = null;
      (async () => {
        try {
          const stores = await db.exportAll();
          for (const st of Object.keys(stores)) {
            for (const row of stores[st]) {
              if (row && row.blob instanceof Blob) row.blob = { __blob: await b64(row.blob), mime: row.blob.type };
            }
          }
          pack = { shnuk: 'backup', format: 1, version: Shnuk.version, exportedAt: new Date().toISOString(), stores };
          const size = new Blob([JSON.stringify(pack)]).size;
          const note = el.querySelector('[data-note]');
          if (note) note.textContent = `Готово: ${Object.values(stores).reduce((n, a) => n + a.length, 0)} записей · ${ui.bytes(size)}`;
        } catch (e) {
          const note = el.querySelector('[data-note]');
          if (note) note.textContent = 'Не удалось собрать бэкап: ' + (e.message || e);
        }
      })();
      const need = () => { if (!pack) { ui.sound.play('error'); return null; } return pack; };
      el.querySelector('[data-a="make"]').addEventListener('click', () => {
        const p = need(); if (!p) return;
        ui.download(`shnuk-backup-${stamp()}.json`, JSON.stringify(p), 'application/json');
        ui.sound.play('tap');
      });
      el.querySelector('[data-a="keep"]').addEventListener('click', async () => {
        const p = need(); if (!p) return;
        const blob = new Blob([JSON.stringify(p)], { type: 'application/json' });
        await db.put('files', { id: ui.uid(), kind: 'text', name: `shnuk-backup-${stamp()}.json`, mime: 'application/json', blob, size: blob.size, createdAt: Date.now(), source: 'backup' });
        await load(); refresh(); s.close();
        ui.sound.play('window');
      });
      el.querySelector('[data-a="restore"]').addEventListener('click', () => { s.close(); restoreBackup(); });
    }

    async function restoreBackup() {
      const picked = await ui.pickFiles({ accept: '.json,application/json' });
      if (!picked.length) return;
      let data;
      try { data = JSON.parse(await picked[0].text()); } catch (e) {
        ui.sheet({ title: 'бэкап не прочитан', body: '<p class="sheet-text">Файл повреждён или это не json.</p>', actions: [{ label: 'понятно' }] });
        return;
      }
      if (data?.shnuk !== 'backup' || !data.stores) {
        ui.sheet({ title: 'это не бэкап Shnuk', body: '<p class="sheet-text">Выберите файл, созданный кнопкой «полный бэкап».</p>', actions: [{ label: 'понятно' }] });
        return;
      }
      const total = Object.values(data.stores).reduce((n, a) => n + (Array.isArray(a) ? a.length : 0), 0);
      ui.confirm('восстановить бэкап', `Текущие данные будут заменены содержимым копии от ${new Date(data.exportedAt).toLocaleString('ru-RU')} (${total} записей). Система перезапустится.`, 'восстановить', async () => {
        for (const st of Object.keys(data.stores)) {
          if (!Array.isArray(data.stores[st])) continue;
          for (const row of data.stores[st]) {
            if (row && row.blob && row.blob.__blob) row.blob = unb64(row.blob.__blob, row.blob.mime);
          }
        }
        await db.importAll(data, 'replace');
        location.reload();
      });
    }

    (async () => { await load(); shell(); })();

    return {
      back() {
        if (S.view === 'detail') { shell(); return true; }
        if (S.sel.size) { S.sel.clear(); paintRows(); return true; }
        if (S.q || S.kind !== 'all') { S.q = ''; S.kind = 'all'; paintList(); return true; }
        return false;
      }
    };
  },
  onBack(i) { return i.back(); }
});