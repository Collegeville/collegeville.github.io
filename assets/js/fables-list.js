// My daily list: a player picks some of the Fables to play each day, in their own order, on the
// Games page (#my-list), then keeps one tab on /games/today/. That page opens the first game on the
// list not yet played today; each game's results offer "Next: <game>" (FablesCore 0.15.0 or later);
// the last game comes back here, which says the list is done and starts again the next day.
//
// Everything is kept in this browser. Every Fables game is served from this site, so the games
// and these pages share one storage: this page writes the list, the games read it.
//
// The format and playedToday below are copies of FablesCore's (fables.js, "my daily list"), which
// test/daily-list.test.js in FablesCore pins. Change both together.
//
//   fables:list = { "v": 1, "games": [{ "id", "name", "url" }, …], "offered": [every id shown so far],
//                   "skipped": { "date": "YYYY-MM-DD", "ids": [games skipped that day] } }
//
// A game skipped today (from the line at the top of its Today screen) counts as done until the
// day changes.
(function () {
  'use strict';
  const LIST_KEY = 'fables:list';

  let storage = null;
  try {
    storage = window.localStorage;
    storage.setItem('fables:probe', '1');
    storage.removeItem('fables:probe');
  } catch {
    storage = null; // storage blocked: the pages say so and the games behave as before
  }

  const catalogEl = document.getElementById('fables-catalog');
  const catalog = catalogEl ? JSON.parse(catalogEl.textContent) : [];
  const byId = new Map(catalog.map((g) => [g.id, g]));

  // The player's own calendar day, as the games count it.
  function today(now = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }

  function readList() {
    try {
      const list = JSON.parse(storage?.getItem(LIST_KEY) ?? 'null');
      if (list?.v !== 1 || !Array.isArray(list.games)) return null;
      const games = list.games.filter((g) => g && typeof g.id === 'string' && typeof g.name === 'string' && typeof g.url === 'string');
      const skipped = typeof list.skipped?.date === 'string' && Array.isArray(list.skipped.ids) ? { date: list.skipped.date, ids: list.skipped.ids } : null;
      return games.length ? { games, offered: Array.isArray(list.offered) ? list.offered : [], skipped } : null;
    } catch {
      return null;
    }
  }

  // Saves the chosen ids in order, with each game's current name and address from the catalog.
  function saveList(ids) {
    if (!storage) return;
    const games = ids.map((id) => byId.get(id)).filter(Boolean).map(({ id, name, url }) => ({ id, name, url }));
    const skipped = readList()?.skipped; // today's skips survive a change to the list
    if (games.length) storage.setItem(LIST_KEY, JSON.stringify({ v: 1, games, offered: catalog.map((g) => g.id), ...(skipped && { skipped }) }));
    else storage.removeItem(LIST_KEY);
  }

  function playedToday(gameId, day) {
    let records;
    try {
      records = Object.values(JSON.parse(storage?.getItem(`fables:${gameId}:records`) ?? '{}') ?? {});
    } catch {
      return false;
    }
    const todays = records.filter((r) => r?.track === 'daily' && r.date === day);
    if (todays.some((r) => !r.set)) return true;
    const parts = new Map();
    for (const r of todays) parts.set(r.set, { need: r.parts, have: new Set([...(parts.get(r.set)?.have ?? []), r.part]) });
    return [...parts.values()].some((s) => s.have.size >= s.need);
  }

  const skippedToday = (list, id, day) => list?.skipped?.date === day && list.skipped.ids.includes(id);
  const doneToday = (list, id, day) => skippedToday(list, id, day) || playedToday(id, day);

  // The list as it stands: games that left the family are dropped, and each game's address and
  // name come from the catalog when it has them.
  function currentList() {
    const list = readList();
    if (!list) return null;
    const games = list.games.filter((g) => !catalog.length || byId.has(g.id)).map((g) => ({ ...g, ...(byId.get(g.id) ?? {}) }));
    return games.length ? { games, offered: list.offered, skipped: list.skipped } : null;
  }

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
      else if (v === true) node.setAttribute(k, '');
      else node.setAttribute(k, v);
    }
    for (const c of children.flat()) if (c != null && c !== false) node.append(c);
    return node;
  }

  // ---------------------------------------------------------------- Games page: choose the list
  function editor(root) {
    const status = root.querySelector('[data-list-status]');
    const games = root.querySelector('[data-list-games]');
    const details = root.querySelector('details');
    root.hidden = false;
    if (!storage) {
      status.replaceChildren('This browser is not saving data for this site (private browsing or blocked storage), so a daily list cannot be kept here.');
      details.hidden = true;
      return;
    }
    if (!readList() || location.hash === '#my-list') details.open = true;

    function draw(focus) {
      const list = currentList();
      const day = today();
      const chosen = list ? list.games.map((g) => g.id) : [];
      const offered = new Set(list ? list.offered : catalog.map((g) => g.id));
      const done = chosen.filter((id) => doneToday(list, id, day)).length;

      if (!chosen.length) {
        status.replaceChildren('No games chosen yet.');
      } else {
        const next = list.games.find((g) => !doneToday(list, g.id, day));
        status.replaceChildren(
          el('span', {}, done === chosen.length ? `All ${chosen.length} done for today.` : `${done} of ${chosen.length} done today. `),
          next && el('a', { class: 'mylist__go', href: '/games/today/' }, done ? `Continue: ${next.name}` : 'Start my list'));
      }

      const order = [...chosen, ...catalog.map((g) => g.id).filter((id) => !chosen.includes(id))];
      games.replaceChildren(...order.map((id) => {
        const g = byId.get(id);
        const k = chosen.indexOf(id);
        const on = k >= 0;
        const move = (to) => {
          const ids = [...chosen];
          ids.splice(k, 1);
          ids.splice(to, 0, id);
          saveList(ids);
          draw(`${id}:${to < k ? 'up' : 'down'}`);
        };
        return el('li', { class: `mylist__game${on ? ' is-on' : ''}` },
          el('label', {},
            el('input', {
              type: 'checkbox', checked: on, 'data-focus': `${id}:check`,
              onchange: () => { saveList(on ? chosen.filter((x) => x !== id) : [...chosen, id]); draw(`${id}:check`); },
            }),
            el('span', { class: 'mylist__name' }, on ? `${k + 1}. ${g.name}` : g.name)),
          list && !offered.has(id) && el('span', { class: 'mylist__new' }, 'New'),
          on && (playedToday(id, day) ? el('span', { class: 'mylist__done' }, '✓ played today') : skippedToday(list, id, day) && el('span', { class: 'mylist__skipped' }, 'skipped today')),
          on && el('span', { class: 'mylist__move' },
            el('button', { type: 'button', 'data-focus': `${id}:up`, 'aria-label': `Move ${g.name} up`, disabled: k === 0, onclick: () => move(k - 1) }, '↑'),
            el('button', { type: 'button', 'data-focus': `${id}:down`, 'aria-label': `Move ${g.name} down`, disabled: k === chosen.length - 1, onclick: () => move(k + 1) }, '↓')));
      }));
      // Keep the keyboard where it was; a move button that is now disabled hands focus to its box.
      if (focus) {
        const target = games.querySelector(`[data-focus="${focus}"]:not(:disabled)`) ?? games.querySelector(`[data-focus="${focus.split(':')[0]}:check"]`);
        target?.focus();
      }
    }
    draw();
    // Coming back from a game in another tab: show what has been played since.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
  }

  // ---------------------------------------------------------------- /games/today/: play the list
  function todayPage(root) {
    const out = root.querySelector('[data-today]');
    let shownDay = null;
    function go() {
      const day = today();
      shownDay = day;
      if (!storage) {
        out.replaceChildren(el('p', {}, 'This browser is not saving data for this site (private browsing or blocked storage), so a daily list cannot be kept here.'));
        return;
      }
      const list = currentList();
      if (!list) {
        out.replaceChildren(
          el('p', {}, 'You have not made a daily list yet.'),
          el('p', {}, el('a', { class: 'mylist__go', href: '/games/#my-list' }, 'Make my daily list')));
        return;
      }
      const next = list.games.find((g) => !doneToday(list, g.id, day));
      const rows = el('ol', { class: 'today__games' }, list.games.map((g) => el('li', {},
        playedToday(g.id, day) ? el('span', { class: 'mylist__done' }, '✓ ') : null, g.name,
        !playedToday(g.id, day) && skippedToday(list, g.id, day) ? el('span', { class: 'mylist__skipped' }, ' (skipped)') : null)));
      if (next) {
        out.replaceChildren(el('p', {}, `Opening ${next.name}…`), rows, el('p', {}, el('a', { href: next.url }, `Go to ${next.name}`)));
        location.replace(next.url); // Back from the game skips this page, so it never bounces
        return;
      }
      out.replaceChildren(
        el('h2', {}, 'All done for today'),
        rows,
        el('p', {}, 'Keep this tab: come back tomorrow and it starts your list again.'),
        el('p', { class: 'today__edit' }, el('a', { href: '/games/#my-list' }, 'Change my list')));
    }
    go();
    // A tab left open overnight starts the next day's list when the player comes back to it.
    const check = () => { if (!document.hidden && today() !== shownDay) go(); };
    document.addEventListener('visibilitychange', check);
    window.addEventListener('pageshow', (e) => { if (e.persisted) go(); });
    setInterval(check, 60 * 1000);
  }

  // ---------------------------------------------------------------- Games page: New tags
  // Games this player has not heard of get a New tag on their card. The first visit to any Fables
  // page makes every game known. FablesCore (fables.js, "new in the Fables family") keeps the same
  // record, fables:family = { "v": 1, "known": [ids] }: a game becomes known once it is played, or
  // once a results screen has announced it.
  function newTags() {
    if (!storage || !catalog.length) return;
    let known = null;
    try {
      const f = JSON.parse(storage.getItem('fables:family') ?? 'null');
      if (f?.v === 1 && Array.isArray(f.known)) known = f.known;
    } catch {
      known = null;
    }
    if (!known) {
      storage.setItem('fables:family', JSON.stringify({ v: 1, known: catalog.map((g) => g.id) }));
      return;
    }
    for (const tile of document.querySelectorAll('[data-game]')) {
      if (known.includes(tile.dataset.game)) continue;
      tile.querySelector('h3')?.append(' ', el('span', { class: 'tile__new' }, 'New'));
    }
  }
  newTags();

  const editorRoot = document.getElementById('my-list');
  if (editorRoot) editor(editorRoot);
  const todayRoot = document.getElementById('my-today');
  if (todayRoot) todayPage(todayRoot);
})();
