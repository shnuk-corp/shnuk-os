Shnuk.registerApp({
  id: 'notes', available: true,
  mount(root, ctx) {
    const { ui, db, sys, bus } = ctx;
    const esc = ui.esc;
    const S = { notes: [], q: '', sort: sys.settings.notesSort || 'updated', editing: null, saveT: 0, undo: null, view: 'list' };
    let ready = null;

    const sortNotes = arr => [...arr].sort((x, y) => {
      if (!!x.quick !== !!y.quick) return x.quick ? -1 : 1;
      if (!!x.pinned !== !!y.pinned) return (y.pinned ? 1 : 0) - (x.pinned ? 1 : 0);
      if (S.sort === 'created') return y.createdAt - x.createdAt;
      if (S.sort === 'title') return (x.title || '').localeCompare(y.title || '', 'ru');
      return y.updatedAt - x.updatedAt;
    });
    const filtered = () => {
      const q = S.q.trim().toLowerCase();
      const l = q ? S.notes.filter(n => (n.title || '').toLowerCase().includes(q) || (n.body || '').toLowerCase().includes(q)) : S.notes;
      return sortNotes(l);
    };
    const touch = () => bus.emit('notes');

    async function load() { S.notes = sortNotes(await db.getAll('notes')); }

    function shell() {
      S.view = 'list'; S.editing = null;
      root.innerHTML = `
        <div class="app-head">
          <span class="app-title">Заметки</span>
          ${S.notes.length ? `<button class="hact danger" data-clear aria-label="очистить все">${ui.icon('trash')}</button>` : ''}
          <button class="hact" data-new aria-label="новая заметка">${ui.icon('plus')}</button>
        </div>
        <div class="app-body scroll" data-body></div>`;
      root.querySelector('[data-new]').addEventListener('click', () => createNote(false));
      root.querySelector('[data-clear]')?.addEventListener('click', clearAll);
      paintList();
    }

    async function clearAll() {
      if (!S.notes.length) return;
      const backup = S.notes.slice();
      ui.confirm('очистить заметки', `Будет удалено ${backup.length} ${ui.plural(backup.length, ['заметка','заметки','заметок'])}, включая быструю. Сразу после удаления их можно вернуть.`, 'очистить', async () => {
        await db.clear('notes');
        S.notes = []; S.undo = backup;
        touch(); shell();
      });
    }

    function paintList() {
      const body = root.querySelector('[data-body]');
      if (!body) return;
      body.innerHTML = `
        <div class="search-box">${ui.icon('search')}<input type="text" data-q placeholder="поиск по заметкам" value="${esc(S.q)}" aria-label="поиск"></div>
        <div class="chip-row">
          <button class="chip ${S.sort === 'updated' ? 'on' : ''}" data-sort="updated">по изменению</button>
          <button class="chip ${S.sort === 'created' ? 'on' : ''}" data-sort="created">по созданию</button>
          <button class="chip ${S.sort === 'title' ? 'on' : ''}" data-sort="title">по названию</button>
        </div>
        <div data-undo></div>
        <div data-list></div>
        <div class="notes-count" data-count></div>`;
      const q = body.querySelector('[data-q]');
      q.addEventListener('input', () => { S.q = q.value; paintRows(); });
      body.querySelectorAll('[data-sort]').forEach(b => b.addEventListener('click', () => {
        S.sort = b.dataset.sort;
        sys.set('notesSort', S.sort);
        body.querySelectorAll('[data-sort]').forEach(x => x.classList.toggle('on', x.dataset.sort === S.sort));
        paintRows(); ui.sound.play('tap');
      }));
      paintRows();
      paintUndo();
    }

    function paintUndo() {
      const box = root.querySelector('[data-undo]');
      if (!box) return;
      if (!S.undo || !S.undo.length) { box.innerHTML = ''; return; }
      box.innerHTML = `<div class="undo-bar"><span>Удалено ${S.undo.length} ${ui.plural(S.undo.length, ['заметка','заметки','заметок'])}</span><button data-undo-back>вернуть</button></div>`;
      box.querySelector('[data-undo-back]').addEventListener('click', async () => {
        for (const n of S.undo) await db.put('notes', n);
        S.undo = null;
        await load(); touch(); shell();
      });
    }

    function paintRows() {
      const body = root.querySelector('[data-body]');
      if (!body) return;
      const list = body.querySelector('[data-list]');
      const items = filtered();
      body.querySelector('[data-count]').textContent = S.notes.length
        ? `${items.length} из ${S.notes.length} ${ui.plural(S.notes.length, ['заметки','заметок','заметок'])}`
        : '';
      if (!items.length) {
        list.innerHTML = `<div class="empty">${ui.icon('notes')}
          <div class="empty-t">${S.q ? 'ничего не найдено' : 'заметок нет'}</div>
          <div class="empty-s">${S.q ? 'Попробуйте другой запрос.' : 'Напишите что-нибудь в виджете на рабочем столе или создайте заметку кнопкой +.'}</div>
          ${S.q ? '' : '<button class="btn" data-create>создать заметку</button>'}</div>`;
        list.querySelector('[data-create]')?.addEventListener('click', () => createNote(false));
        return;
      }
      list.innerHTML = `<div class="note-list">${items.map((n, i) => `
        <button class="note-card ${n.imp ? 'imp' : ''}" style="--i:${i}" data-id="${n.id}">
          <div class="nc-top">
            <span class="nc-title">${esc(n.title || 'без названия')}</span>
            ${n.quick ? '<span class="nc-flag">быстрая</span>' : ''}
            ${n.pinned && !n.quick ? `<span class="nc-pin">${ui.icon('pin')}</span>` : ''}
          </div>
          ${n.body ? `<div class="nc-snip">${esc(n.body.slice(0, 160))}</div>` : '<div class="nc-snip">пусто</div>'}
          <div class="nc-meta"><span>${ui.timeAgo(n.updatedAt)}</span>${n.imp ? '<span class="nc-flag">важное</span>' : ''}</div>
        </button>`).join('')}</div>`;
      list.querySelectorAll('.note-card').forEach(c => c.addEventListener('click', () => openEditor(c.dataset.id)));
    }

    async function createNote(quick) {
      const now = Date.now();
      const n = { id: ui.uid(), title: quick ? 'Быстрая заметка' : '', body: '', pinned: !!quick, imp: false, quick: !!quick, createdAt: now, updatedAt: now };
      await db.put('notes', n);
      S.notes = sortNotes([...S.notes.filter(x => !(quick && x.quick && x.id !== n.id)), n]);
      touch();
      ui.sound.play('window'); ui.haptic(8);
      openEditor(n.id, true);
      return n;
    }

    function openEditor(id, isNew = false) {
      const n = S.notes.find(x => x.id === id);
      if (!n) return false;
      S.editing = n; S.view = 'edit';
      root.innerHTML = `
        <div class="app-head">
          <button class="hact" data-back aria-label="назад">${ui.icon('back')}</button>
          <span class="app-title">${n.quick ? 'быстрая заметка' : 'заметка'}</span>
          <button class="hact ${n.pinned ? 'on' : ''}" data-pin aria-label="закрепить">${ui.icon('pin')}</button>
          <button class="hact ${n.imp ? 'on' : ''}" data-imp aria-label="важное">${ui.icon('flag')}</button>
          <button class="hact danger" data-del aria-label="удалить">${ui.icon('trash')}</button>
        </div>
        <div class="app-body editor">
          <input class="ne-title" data-title placeholder="название" value="${esc(n.title)}" maxlength="120">
          <div class="ne-meta" data-meta>создано ${ui.dateShort(n.createdAt)} · изменено ${ui.timeAgo(n.updatedAt)}</div>
          <textarea class="ne-body" data-text placeholder="текст заметки…">${esc(n.body)}</textarea>
        </div>
        <div class="app-foot">
          <span class="save-state" data-save>${ui.icon('check')}сохранено</span>
          <span data-chars>${(n.body || '').length} симв.</span>
        </div>`;
      const title = root.querySelector('[data-title]');
      const text = root.querySelector('[data-text]');
      const saveEl = root.querySelector('[data-save]');
      const chars = root.querySelector('[data-chars]');
      const meta = root.querySelector('[data-meta]');

      const flush = async () => {
        if (S.editing !== n) return;
        n.title = title.value;
        n.body = text.value;
        n.updatedAt = Date.now();
        await db.put('notes', n);
        saveEl.innerHTML = `${ui.icon('check')}сохранено`;
        meta.textContent = `создано ${ui.dateShort(n.createdAt)} · изменено ${ui.timeAgo(n.updatedAt)}`;
        S.notes = sortNotes(S.notes.map(x => x.id === n.id ? n : x));
        touch();
      };
      const dirty = () => {
        saveEl.innerHTML = `${ui.icon('reset')}сохраняем…`;
        clearTimeout(S.saveT);
        S.saveT = setTimeout(flush, 450);
      };
      title.addEventListener('input', dirty);
      text.addEventListener('input', () => { chars.textContent = text.value.length + ' симв.'; dirty(); });

      root.querySelector('[data-back]').addEventListener('click', async () => { clearTimeout(S.saveT); await flush(); shell(); ui.sound.play('swipe'); });
      root.querySelector('[data-pin]').addEventListener('click', async e => {
        n.pinned = !n.pinned;
        e.currentTarget.classList.toggle('on', n.pinned);
        await db.put('notes', n);
        S.notes = sortNotes(S.notes.map(x => x.id === n.id ? n : x));
        touch(); ui.sound.play('tap'); ui.haptic(6);
      });
      root.querySelector('[data-imp]').addEventListener('click', async e => {
        n.imp = !n.imp;
        e.currentTarget.classList.toggle('on', n.imp);
        await db.put('notes', n);
        S.notes = S.notes.map(x => x.id === n.id ? n : x);
        touch(); ui.sound.play('tap'); ui.haptic(6);
      });
      root.querySelector('[data-del]').addEventListener('click', () => {
        ui.confirm('удалить заметку', `«${n.title || 'без названия'}» будет удалена. Сразу после удаления её можно вернуть.`, 'удалить', async () => {
          clearTimeout(S.saveT);
          const backup = { ...n };
          await db.del('notes', n.id);
          S.notes = S.notes.filter(x => x.id !== n.id);
          S.editing = null; S.undo = [backup];
          touch(); shell();
        });
      });
      setTimeout(() => { if (S.editing === n) (isNew ? title : text).focus(); }, 240);
      return true;
    }

    async function openTarget(id, quick) {
      if (ready) { try { await ready; } catch (e) {} }
      let n = null;
      if (id) n = S.notes.find(x => x.id === id);
      if (!n && id) {
        const rec = await db.get('notes', id);
        if (rec) { S.notes = sortNotes([...S.notes.filter(x => x.id !== rec.id), rec]); n = rec; }
      }
      if (!n && quick) n = S.notes.find(x => x.quick);
      if (!n && quick) { await createNote(true); return; }
      if (n) { openEditor(n.id); return; }
      await createNote(false);
    }

    ctx.on('quicknote', async () => {
      if (S.editing) return;
      await load();
      if (S.view === 'list') paintRows();
    });
    ctx.cleanup(() => clearTimeout(S.saveT));

    ready = load().then(() => { if (!S.editing) shell(); });

    return {
      open(id, quick) { return openTarget(id, quick); },
      back() {
        if (S.editing) {
          clearTimeout(S.saveT);
          const n = S.editing;
          const t = root.querySelector('[data-title]'), b = root.querySelector('[data-text]');
          if (t && b) {
            n.title = t.value; n.body = b.value; n.updatedAt = Date.now();
            db.put('notes', n).then(() => { S.notes = sortNotes(S.notes.map(x => x.id === n.id ? n : x)); touch(); });
          }
          shell(); ui.sound.play('swipe');
          return true;
        }
        if (S.q) { S.q = ''; paintList(); return true; }
        return false;
      },
      async refresh() {
        await load();
        if (S.view === 'list' && !S.editing) paintRows();
      }
    };
  },
  onBack(i) { return i.back(); },
  onParams(i, p) { if (p && (p.id || p.quick)) i.open(p.id || null, !!p.quick); },
  onResume(i) { i.refresh?.(); }
});