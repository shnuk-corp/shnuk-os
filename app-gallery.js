/* Shnuk OS · галерея: три снимка в ряд, широкий кадр занимает две ячейки */
Shnuk.registerApp({
  id: 'gallery', available: true,
  mount(root, ctx) {
    const { ui, db, sys } = ctx;
    const urls = new Map();
    const urlFor = p => { if (!urls.has(p.id)) urls.set(p.id, URL.createObjectURL(p.blob)); return urls.get(p.id); };
    const state = { photos: [], view: 'grid', cur: null, sort: 'new', q: '', select: false, sel: new Set() };
    const isWide = p => (p.w || 1) > (p.h || 1) * 1.15;

    const dayLabel = ts => {
      const d = new Date(ts), n = new Date();
      const key = x => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
      const y = new Date(n); y.setDate(n.getDate() - 1);
      if (key(d) === key(n)) return 'сегодня';
      if (key(d) === key(y)) return 'вчера';
      return d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: d.getFullYear() !== n.getFullYear() ? 'numeric' : undefined });
    };
    const filtered = () => {
      const q = state.q.trim().toLowerCase();
      return state.photos
        .filter(p => !q || p.name.toLowerCase().includes(q))
        .sort((a, b) => state.sort === 'new' ? b.createdAt - a.createdAt : a.createdAt - b.createdAt);
    };

    async function load() {
      state.photos = (await db.getAll('files')).filter(f => f.kind === 'image' && f.blob);
      render();
    }
    function render() {
      if (state.view === 'viewer' && !state.photos.some(x => x.id === state.cur)) { state.view = 'grid'; state.cur = null; }
      state.view === 'viewer' ? renderViewer() : renderGrid();
    }

    /* ---------- сетка ---------- */
    function cellHTML(p) {
      const wide = isWide(p);
      return `<button class="gal-cell ${wide ? 'wide' : ''} ${state.sel.has(p.id) ? 'sel' : ''}" data-id="${p.id}" aria-label="${ui.esc(p.name)}">
        <img src="${urlFor(p)}" alt="${ui.esc(p.name)}" loading="lazy">
        <span class="gal-mark">${ui.icon('check')}</span>
        ${wide ? `<span class="gal-wide-tag">${p.w}×${p.h}</span>` : ''}
      </button>`;
    }
    function renderGrid() {
      const list = filtered();
      root.innerHTML = `
        <div class="app-head">
          <span class="app-title">Галерея</span>
          <button class="hact ${state.select ? 'on' : ''}" data-act="select" aria-label="выделить" aria-pressed="${state.select}">${ui.icon('check')}</button>
          <button class="hact" data-act="camera" aria-label="открыть камеру">${ui.icon('camera')}</button>
        </div>
        <div class="app-body scroll ${state.select ? 'gal-select' : ''}">
          <div class="search-box">${ui.icon('search')}<input type="text" placeholder="поиск по названию" value="${ui.esc(state.q)}" aria-label="поиск снимков"></div>
          <div class="gal-tools">
            <button class="chip ${state.sort === 'new' ? 'on' : ''}" data-sort="new">${ui.icon('sort')}сначала новые</button>
            <button class="chip ${state.sort === 'old' ? 'on' : ''}" data-sort="old">${ui.icon('sort')}сначала старые</button>
            <span class="row-sub" style="margin-left:auto">${list.length} ${ui.plural(list.length, ['снимок', 'снимка', 'снимков'])}</span>
          </div>
          <div data-list></div>
          ${state.select && state.sel.size ? `
            <div class="gal-bar">
              <span>выбрано ${state.sel.size}</span>
              <button class="btn small ghost" data-act="clear-sel">снять</button>
              <button class="btn small" data-act="del-sel">${ui.icon('trash')}удалить</button>
            </div>` : ''}
        </div>`;
      const box = root.querySelector('[data-list]');
      if (!state.photos.length) {
        box.innerHTML = `<div class="empty">${ui.icon('gallery')}<div class="empty-t">снимков пока нет</div>
          <div class="empty-s">откройте камеру и сделайте первый кадр — он появится здесь</div>
          <button class="btn" data-act="camera">открыть камеру</button></div>`;
      } else if (!list.length) {
        box.innerHTML = `<div class="empty">${ui.icon('search')}<div class="empty-t">ничего не найдено</div>
          <button class="btn ghost" data-act="reset-q">сбросить поиск</button></div>`;
      } else {
        const groups = [];
        list.forEach(p => {
          const label = dayLabel(p.createdAt);
          let g = groups[groups.length - 1];
          if (!g || g.label !== label) { g = { label, items: [] }; groups.push(g); }
          g.items.push(p);
        });
        box.innerHTML = groups.map(g =>
          `<div class="gal-day">${ui.esc(g.label)}</div><div class="gal-grid">${g.items.map(cellHTML).join('')}</div>`
        ).join('');
      }
      const input = root.querySelector('.search-box input');
      input.addEventListener('input', e => {
        state.q = e.target.value;
        const pos = e.target.selectionStart;
        renderGrid();
        const i = root.querySelector('.search-box input');
        i.focus(); i.setSelectionRange(pos, pos);
      });
      bindGridCells();
    }
    function bindGridCells() {
      let lp = 0, fired = false;
      root.querySelectorAll('.gal-cell').forEach(cell => {
        cell.addEventListener('pointerdown', () => {
          fired = false; clearTimeout(lp);
          lp = setTimeout(() => {
            fired = true;
            state.select = true;
            state.sel.add(cell.dataset.id);
            renderGrid(); ui.haptic(12);
          }, 460);
        });
        const cancel = () => clearTimeout(lp);
        cell.addEventListener('pointerup', cancel);
        cell.addEventListener('pointerleave', cancel);
        cell.addEventListener('pointercancel', cancel);
        cell.addEventListener('click', () => {
          if (fired) { fired = false; return; }
          if (state.select) {
            state.sel.has(cell.dataset.id) ? state.sel.delete(cell.dataset.id) : state.sel.add(cell.dataset.id);
            renderGrid();
          } else openViewer(cell.dataset.id);
        });
      });
    }

    /* ---------- просмотр ---------- */
    function openViewer(id) {
      state.cur = id; state.view = 'viewer'; state.select = false; state.sel.clear();
      renderViewer();
    }
    function renderViewer() {
      const list = filtered();
      const idx = Math.max(0, list.findIndex(p => p.id === state.cur));
      const p = list[idx] || state.photos[0];
      if (!p) { state.view = 'grid'; renderGrid(); return; }
      state.cur = p.id;
      root.innerHTML = `
        <div class="app-head">
          <button class="hact" data-act="back" aria-label="назад к сетке">${ui.icon('back')}</button>
          <span class="app-title">${ui.esc(p.name)}</span>
          <button class="hact" data-act="rename" aria-label="переименовать">${ui.icon('edit')}</button>
          <button class="hact" data-act="info" aria-label="сведения">${ui.icon('info')}</button>
          <button class="hact danger" data-act="del" aria-label="удалить">${ui.icon('trash')}</button>
        </div>
        <div class="gal-view">
          <div class="gal-stage">
            <img src="${urlFor(p)}" alt="${ui.esc(p.name)}">
            <span class="gal-count">${idx + 1} из ${list.length}</span>
            <button class="gal-nav prev" data-act="prev" aria-label="предыдущий" ${idx <= 0 ? 'disabled' : ''}>${ui.icon('back')}</button>
            <button class="gal-nav next" data-act="next" aria-label="следующий" ${idx >= list.length - 1 ? 'disabled' : ''}>${ui.icon('chevR')}</button>
          </div>
          <div class="gal-meta">
            <b>${ui.dateShort(p.createdAt)}</b>
            <span>${p.w}×${p.h}</span>
            <span>${ui.bytes(p.size)}</span>
            <span class="sp"></span>
            <button class="btn small ghost" data-act="wall">${ui.icon('image')}обои</button>
            <button class="btn small ghost" data-act="save">${ui.icon('download')}</button>
          </div>
        </div>`;
      const stage = root.querySelector('.gal-stage');
      let sp = null;
      stage.addEventListener('pointerdown', e => {
        if (e.target.closest('button')) return;
        sp = { x: e.clientX, y: e.clientY };
        try { stage.setPointerCapture(e.pointerId); } catch (err) {}
      });
      stage.addEventListener('pointerup', e => {
        if (!sp) return;
        const dx = e.clientX - sp.x, dy = e.clientY - sp.y; sp = null;
        if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) step(dx < 0 ? 1 : -1);
        else if (dy > 90) backToGrid();
      });
      stage.addEventListener('pointercancel', () => { sp = null; });
    }
    function step(d) {
      const list = filtered();
      const i = list.findIndex(p => p.id === state.cur);
      const n = list[i + d];
      if (n) { state.cur = n.id; renderViewer(); ui.haptic(4); }
    }
    function backToGrid() { state.view = 'grid'; state.cur = null; load(); }

    async function remove(ids) {
      const backup = state.photos.filter(p => ids.includes(p.id));
      for (const id of ids) await db.del('files', id);
      if (ids.includes(sys.settings.wallpaperPhoto) && sys.settings.wallpaper === 'photo') await sys.set('wallpaper', 'construct');
      state.sel.clear();
      if (state.cur && ids.includes(state.cur)) { state.cur = null; state.view = 'grid'; }
      await load();
      ctx.bus.emit('photos');
      ui.haptic(8);
      ui.toast(ids.length > 1 ? `удалено ${ids.length} ${ui.plural(ids.length, ['снимок', 'снимка', 'снимков'])}` : 'снимок удалён', {
        duration: 5200,
        action: { label: 'отмена', fn: async () => { for (const p of backup) await db.put('files', p); await load(); ctx.bus.emit('photos'); } }
      });
    }

    root.addEventListener('click', async e => {
      const s = e.target.closest('[data-sort]');
      if (s) { state.sort = s.dataset.sort; renderGrid(); return; }
      const act = e.target.closest('[data-act]')?.dataset.act;
      if (!act) return;
      const p = state.photos.find(x => x.id === state.cur);
      if (act === 'camera') return sys.openApp('camera');
      if (act === 'back') return backToGrid();
      if (act === 'prev') return step(-1);
      if (act === 'next') return step(1);
      if (act === 'reset-q') { state.q = ''; renderGrid(); return; }
      if (act === 'select') { state.select = !state.select; state.sel.clear(); renderGrid(); return; }
      if (act === 'clear-sel') { state.sel.clear(); renderGrid(); return; }
      if (act === 'del-sel') {
        const ids = [...state.sel];
        return ui.confirm('удалить снимки', `${ids.length} ${ui.plural(ids.length, ['снимок будет удалён', 'снимка будут удалены', 'снимков будут удалены'])}. удаление можно отменить в течение пяти секунд.`, 'удалить', () => remove(ids));
      }
      if (!p) return;
      if (act === 'del') return remove([p.id]);
      if (act === 'rename') {
        const el = document.createElement('div');
        el.innerHTML = `<input class="input" maxlength="48" value="${ui.esc(p.name)}" placeholder="название снимка">`;
        return ui.sheet({ title: 'переименовать', body: el, actions: [{ label: 'отмена', kind: 'ghost' },
          { label: 'сохранить', onClick: async close => {
            p.name = el.querySelector('input').value.trim() || p.name;
            await db.put('files', p); close(); render(); ui.toast('название сохранено');
          } }] });
      }
      if (act === 'info') {
        return ui.sheet({
          title: 'о снимке',
          body: `<div class="group">
            <div class="row"><div class="row-main"><div class="row-label">название</div></div><span class="row-val">${ui.esc(p.name)}</span></div>
            <div class="row"><div class="row-main"><div class="row-label">создан</div></div><span class="row-val">${ui.dateShort(p.createdAt)}</span></div>
            <div class="row"><div class="row-main"><div class="row-label">размер</div></div><span class="row-val">${p.w}×${p.h}</span></div>
            <div class="row"><div class="row-main"><div class="row-label">пропорции</div></div><span class="row-val">${isWide(p) ? 'широкий кадр' : 'обычный кадр'}</span></div>
            <div class="row"><div class="row-main"><div class="row-label">вес</div></div><span class="row-val">${ui.bytes(p.size)}</span></div>
            <div class="row"><div class="row-main"><div class="row-label">источник</div></div><span class="row-val">${p.source === 'camera' ? 'камера' : 'система'}</span></div>
          </div>`,
          actions: [{ label: 'закрыть' }]
        });
      }
      if (act === 'save') {
        const a = document.createElement('a');
        a.href = urlFor(p); a.download = `${p.name}.jpg`;
        document.body.appendChild(a); a.click(); a.remove();
        return ui.toast('снимок выгружен', { sub: `${p.name}.jpg` });
      }
      if (act === 'wall') {
        await sys.set('wallpaperPhoto', p.id);
        await sys.set('wallpaper', 'photo');
        ui.haptic(8);
        return ui.toast('обои обновлены', { sub: 'снимок на рабочем столе и экране блокировки' });
      }
    });

    const keys = e => {
      if (state.view !== 'viewer' || sys.active !== 'gallery') return;
      if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
      if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    };
    window.addEventListener('keydown', keys);
    ctx.cleanup(() => { window.removeEventListener('keydown', keys); urls.forEach(u => URL.revokeObjectURL(u)); urls.clear(); });
    ctx.on('photos', () => { if (state.view === 'grid') load(); });

    load();

    return {
      back() {
        if (state.select) { state.select = false; state.sel.clear(); renderGrid(); return true; }
        if (state.view === 'viewer') { backToGrid(); return true; }
        return false;
      },
      resume() { load(); },
      open(id) { if (id) openViewer(id); }
    };
  },
  onBack(inst) { return inst.back(); },
  onResume(inst) { inst.resume(); },
  onParams(inst, p) { if (p?.id) inst.open(p.id); }
});