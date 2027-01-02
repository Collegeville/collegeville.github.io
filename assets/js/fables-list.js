// My daily list: a player picks some of the Fables to play each day, in their own order, on
// My Fables (/games/me/#my-list), then keeps one tab on /games/today/. That page opens the first game on the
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
  // Old links (FablesCore, game Help, READMEs, bookmarks) point to the Games page's #my-list.
  const onGamesPage = location.pathname.replace(/\/$/, '') === '/games';
  if (onGamesPage && location.hash === '#my-list') {
    location.replace('/games/me/#my-list');
    return;
  }
  if (onGamesPage) window.addEventListener('hashchange', () => { if (location.hash === '#my-list') location.replace('/games/me/#my-list'); });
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
  const shelvesEl = document.getElementById('fables-shelves');
  const shelves = shelvesEl ? JSON.parse(shelvesEl.textContent) : [];
  const ME = '/games/me/';
  const ME_LIST = '/games/me/#my-list';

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

  // A Young Learners game keeps each child's records apart (fables:<game>@<player>:records), so
  // its records are read for the device's current child (fables:kids:current) as well as the plain
  // ones (FablesCore 0.20.1, CatchFables issue #7).
  function playedToday(gameId, day) {
    let who = null;
    try { who = JSON.parse(storage?.getItem('fables:kids:current') ?? 'null'); } catch { who = null; }
    const keys = [`fables:${gameId}:records`, ...(typeof who === 'string' && who ? [`fables:${gameId}@${who}:records`] : [])];
    const records = [];
    for (const key of keys) {
      try {
        records.push(...Object.values(JSON.parse(storage?.getItem(key) ?? '{}') ?? {}));
      } catch { /* unreadable records count as none */ }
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

  // ---------------------------------------------------------------- My Fables: the list editor
  // Two parts, so it stays short as the family grows: "My list" (only the chosen games, in order,
  // to move or remove) and "Add games" (one row per Games page shelf, opened to tick games on or
  // off). Keyboard focus stays where it was after every change.
  function editor(root) {
    const status = root.querySelector('[data-list-status]');
    const chosenEl = root.querySelector('[data-list-chosen]');
    const shelvesRoot = root.querySelector('[data-list-shelves]');
    root.hidden = false;
    if (!storage) {
      status.replaceChildren('This browser is not saving data for this site (private browsing or blocked storage), so a daily list cannot be kept here.');
      root.querySelector('[data-list-add]').hidden = true;
      return;
    }
    // Which shelves are open, kept across redraws. A shelf opens by itself when the player has no
    // list yet, or when it holds a game that is new to them.
    const open = new Set();
    const firstList = currentList();
    const firstOffered = new Set(firstList ? firstList.offered : catalog.map((g) => g.id));
    const shelfRows = [
      ...shelves.map((s) => ({ key: s.key, title: s.title, games: catalog.filter((g) => g.category === s.key) })),
      { key: '__other', title: 'Other', games: catalog.filter((g) => !shelves.some((s) => s.key === g.category)) },
    ].filter((s) => s.games.length);
    for (const s of shelfRows) if (!firstList || s.games.some((g) => !firstOffered.has(g.id))) open.add(s.key);

    function draw(focus) {
      const list = currentList();
      const day = today();
      const chosen = list ? list.games.map((g) => g.id) : [];
      const offered = new Set(list ? list.offered : catalog.map((g) => g.id));
      const isNew = (id) => !!list && !offered.has(id);
      const done = chosen.filter((id) => doneToday(list, id, day)).length;

      if (!chosen.length) {
        status.replaceChildren('No games chosen yet: add some below.');
      } else {
        const next = list.games.find((g) => !doneToday(list, g.id, day));
        status.replaceChildren(
          el('span', {}, done === chosen.length ? `All ${chosen.length} done for today.` : `${done} of ${chosen.length} done today. `),
          // replaceChildren prints undefined as text, so there must be something here when all are done.
          next ? el('a', { class: 'mylist__go', href: '/games/today/' }, done ? `Continue: ${next.name}` : 'Start my list') : '');
      }

      // My list: only the chosen games, in order.
      chosenEl.replaceChildren(...chosen.map((id, k) => {
        const g = byId.get(id);
        const move = (to) => {
          const ids = [...chosen];
          ids.splice(k, 1);
          ids.splice(to, 0, id);
          saveList(ids);
          draw(`${id}:${to < k ? 'up' : 'down'}`);
        };
        const remove = () => {
          const ids = chosen.filter((x) => x !== id);
          saveList(ids);
          // Focus moves to the Remove button now in this place, or the one before, or the shelves.
          const after = ids[k] ?? ids[k - 1];
          draw(after ? `${after}:remove` : 'add:heading');
        };
        return el('li', { class: 'mylist__game is-on' },
          el('span', { class: 'mylist__name' }, `${k + 1}. ${g.name}`),
          isNew(id) && el('span', { class: 'mylist__new' }, 'New'),
          playedToday(id, day) ? el('span', { class: 'mylist__done' }, '✓ played today') : skippedToday(list, id, day) && el('span', { class: 'mylist__skipped' }, 'skipped today'),
          el('span', { class: 'mylist__move' },
            el('button', { type: 'button', 'data-focus': `${id}:up`, 'aria-label': `Move ${g.name} up`, disabled: k === 0, onclick: () => move(k - 1) }, '↑'),
            el('button', { type: 'button', 'data-focus': `${id}:down`, 'aria-label': `Move ${g.name} down`, disabled: k === chosen.length - 1, onclick: () => move(k + 1) }, '↓'),
            el('button', { type: 'button', class: 'mylist__remove', 'data-focus': `${id}:remove`, 'aria-label': `Remove ${g.name} from my list`, onclick: remove }, 'Remove')));
      }));
      chosenEl.hidden = !chosen.length;

      // Add games: one row per shelf.
      shelvesRoot.replaceChildren(...shelfRows.map((s) => {
        const on = s.games.filter((g) => chosen.includes(g.id)).length;
        const fresh = s.games.some((g) => isNew(g.id));
        const setShelf = (add) => {
          const ids = add ? [...chosen, ...s.games.map((g) => g.id).filter((id) => !chosen.includes(id))] : chosen.filter((id) => !s.games.some((g) => g.id === id));
          saveList(ids);
          draw(`shelf:${s.key}:${add ? 'all' : 'none'}`);
        };
        const details = el('details', { class: 'mylist__shelf', open: open.has(s.key) },
          el('summary', { 'data-focus': `shelf:${s.key}:summary` },
            el('span', { class: 'mylist__shelf-title' }, s.title),
            el('span', { class: 'mylist__count' }, `${on} of ${s.games.length} on your list`),
            fresh && el('span', { class: 'mylist__new' }, 'New')),
          el('p', { class: 'mylist__shelf-buttons' },
            el('button', { type: 'button', 'data-focus': `shelf:${s.key}:all`, disabled: on === s.games.length, onclick: () => setShelf(true) }, 'Add all'),
            el('button', { type: 'button', 'data-focus': `shelf:${s.key}:none`, disabled: on === 0, onclick: () => setShelf(false) }, 'Remove all')),
          el('ul', { class: 'mylist__games', 'aria-label': `${s.title} games` }, s.games.map((g) => {
            const checked = chosen.includes(g.id);
            return el('li', { class: `mylist__game${checked ? ' is-on' : ''}` },
              el('label', {},
                el('input', {
                  type: 'checkbox', checked, 'data-focus': `${g.id}:check`,
                  onchange: () => { saveList(checked ? chosen.filter((x) => x !== g.id) : [...chosen, g.id]); draw(`${g.id}:check`); },
                }),
                el('span', { class: 'mylist__name' }, g.name)),
              isNew(g.id) && el('span', { class: 'mylist__new' }, 'New'),
              g.summary && el('span', { class: 'mylist__summary' }, g.summary));
          })));
        details.addEventListener('toggle', () => { if (details.open) open.add(s.key); else open.delete(s.key); });
        return details;
      }));

      // Keep the keyboard where it was; a button that is now disabled hands focus to a neighbor.
      if (focus) {
        let target = root.querySelector(`[data-focus="${focus}"]:not(:disabled)`);
        if (!target && focus.startsWith('shelf:')) target = root.querySelector(`[data-focus="shelf:${focus.split(':')[1]}:${focus.endsWith(':all') ? 'none' : 'all'}"]:not(:disabled)`) ?? root.querySelector(`[data-focus="shelf:${focus.split(':')[1]}:summary"]`);
        if (!target) target = root.querySelector(`[data-focus="${focus.split(':')[0]}:check"]`) ?? root.querySelector(`[data-focus="${focus.split(':')[0]}:remove"]`);
        if (!target && focus === 'add:heading') target = root.querySelector('[data-list-add] h3');
        target?.focus();
      }
    }
    draw();
    // Coming back from a game in another tab: show what has been played since.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
  }

  // ---------------------------------------------------------------- Games page: the list in one line
  // The list is edited on My Fables; the Games page shows it in one line, and each live game's card
  // has an "Add to my list" button. Old links to /games/#my-list forward to My Fables.
  function gamesPage(line) {
    if (!storage) { line.hidden = true; return; }
    function draw() {
      const list = currentList();
      const day = today();
      if (!list) {
        line.replaceChildren(el('a', { href: ME_LIST }, 'Make your own daily list of Fables'));
      } else {
        const next = list.games.find((g) => !doneToday(list, g.id, day));
        const started = list.games.some((g) => doneToday(list, g.id, day));
        line.replaceChildren(`My daily list: ${list.games.length === 1 ? '1 game' : `${list.games.length} games`}`,
          ...(next ? [' · ', el('a', { class: 'mylist__inline-go', href: '/games/today/' }, started ? `Continue: ${next.name}` : 'Start')] : [' · all done today']),
          ' · ', el('a', { href: ME_LIST }, 'Edit'));
      }
      for (const tile of document.querySelectorAll('[data-game]')) {
        const id = tile.dataset.game;
        if (!byId.has(id)) continue;
        const on = !!list?.games.some((g) => g.id === id);
        let button = tile.querySelector('.tile__add');
        if (!button) {
          button = el('button', { type: 'button', class: 'tile__add tile__extra' });
          button.addEventListener('click', () => {
            const ids = (currentList()?.games ?? []).map((g) => g.id);
            const has = ids.includes(id);
            saveList(has ? ids.filter((x) => x !== id) : [...ids, id]);
            draw();
            button.focus();
          });
          tile.append(button);
        }
        button.textContent = on ? 'On my list ✓' : 'Add to my list';
        button.setAttribute('aria-pressed', String(on));
        button.setAttribute('aria-label', on ? `${byId.get(id).name} is on my daily list; press to remove it` : `Add ${byId.get(id).name} to my daily list`);
      }
    }
    draw();
    document.addEventListener('visibilitychange', () => { if (!document.hidden) draw(); });
  }

  // ---------------------------------------------------------------- /games/today/: play the list
  // A link with #import=<packed progress> (from Save my Fables on another device) shows what it
  // holds and offers to import it, instead of opening the next game. See assets/js/my-fables.js.
  function todayPage(root) {
    const out = root.querySelector('[data-today]');
    let shownDay = null;
    const P = window.Fables?.profile;
    function notes() {
      if (!P || !storage) return [];
      const items = [];
      if (P.shouldRemind(storage)) {
        const p = el('p', { class: 'today__note' }, 'It’s been a while since you saved your Fables. ', el('a', { href: `${ME}#save` }, 'Save them in My Fables'), ' ',
          el('button', { type: 'button', class: 'link-button', 'aria-label': 'Remind me in a month', onclick: () => { P.dismissReminder(storage); p.remove(); } }, 'Not now'));
        items.push(p);
      }
      if (P.shouldOfferInstall(storage, { standalone: P.isStandalone(window) })) {
        const p = el('p', { class: 'today__note' }, 'Add Fables Today to your home screen. ', el('a', { href: `${ME}#home-screen` }, 'How'), ' ',
          el('button', { type: 'button', class: 'link-button', 'aria-label': 'Don’t show the home-screen note again', onclick: () => { P.dismissInstall(storage); p.remove(); } }, 'No thanks'));
        items.push(p);
      }
      return items;
    }
    function go() {
      const day = today();
      shownDay = day;
      if (!storage) {
        out.replaceChildren(el('p', {}, 'This browser is not saving data for this site (private browsing or blocked storage), so a daily list cannot be kept here.'));
        return;
      }
      if (/^#import=/.test(location.hash) && window.FablesMe?.importPreview) {
        window.FablesMe.importPreview(out, location.hash, () => {
          history.replaceState(null, '', location.pathname + location.search); // the link's data leaves the address
          go();
        });
        return;
      }
      const list = currentList();
      if (!list) {
        out.replaceChildren(
          el('p', {}, 'You have not made a daily list yet.'),
          el('p', {}, el('a', { class: 'mylist__go', href: ME_LIST }, 'Make my daily list')));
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
        ...notes(),
        el('p', { class: 'today__edit' }, el('a', { href: ME_LIST }, 'Change my list'), ' · ', el('a', { href: ME }, 'My Fables')));
    }
    go();
    // A tab left open overnight starts the next day's list when the player comes back to it.
    const check = () => { if (!document.hidden && today() !== shownDay && !/^#import=/.test(location.hash)) go(); };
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
  const listLine = document.querySelector('[data-list-line]');
  if (listLine) gamesPage(listLine);
  const todayRoot = document.getElementById('my-today');
  if (todayRoot) todayPage(todayRoot);
})();
