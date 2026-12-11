// My Fables (/games/me/): the player's own page. Their daily list (assets/js/fables-list.js), their
// progress in each game, saving all of it at once and bringing it to another device, their level
// in each game, and adding Fables Today to the home screen. Also the import preview that Today
// (/games/today/) shows for a link with #import=<packed progress>.
//
// The work is FablesCore's (assets/fables-core/fables.js, Fables.profile): this file draws it.
// Everything stays in this browser: a file, link or code holds only puzzle results and settings,
// and goes only where the player sends it. Nothing is sent anywhere.
(function () {
  'use strict';
  const F = window.Fables;
  const P = F?.profile;
  const SITE = location.origin; // https://collegeville.github.io on the site
  const LINK_LIMIT = 8000; // longer links get cut by some apps: use the file instead

  let storage = null;
  try {
    storage = window.localStorage;
    storage.setItem('fables:probe', '1');
    storage.removeItem('fables:probe');
  } catch {
    storage = null;
  }

  const catalogEl = document.getElementById('fables-catalog');
  const catalog = catalogEl ? JSON.parse(catalogEl.textContent) : [];
  const byId = new Map(catalog.map((g) => [g.id, g]));
  const nameOf = (id) => byId.get(id)?.name ?? id;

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

  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const pad = (n) => String(n).padStart(2, '0');
  const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  // ---------------------------------------------------------------- where the page runs
  const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const standalone = () => !!P?.isStandalone(window);

  // The browser's install offer (Android, and Chrome or Edge on a laptop), kept until asked for.
  let installEvent = null;
  const installListeners = new Set();
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    installEvent = e;
    for (const f of installListeners) f();
  });
  window.addEventListener('appinstalled', () => {
    installEvent = null;
    for (const f of installListeners) f();
  });

  // The iPhone home-screen app keeps its own storage, and a tapped link opens in Safari.
  function appHint() {
    if (standalone()) return el('p', { class: 'me__hint' }, 'Got a link from your other device? Paste it here instead of tapping it.');
    if (isIOS()) return el('p', { class: 'me__hint' }, 'Using Fables Today from your home screen? Paste this link there instead.');
    return null;
  }

  // ---------------------------------------------------------------- import: preview, then import
  // Shows what a profile holds ("CodeFables 41 results, …") and an Import button. `onDone` runs
  // after importing or Cancel. Used by Bring my Fables here, and by Today for a link.
  function preview(out, data, onDone, { cancel = true } = {}) {
    let summary;
    try {
      summary = P.summary(data);
    } catch (err) {
      out.replaceChildren(el('p', { class: 'me__error', role: 'alert' }, err.message));
      return;
    }
    const holds = summary.length
      ? summary.map((s) => `${nameOf(s.id)} ${plural(s.results, 'result')}`).join(', ')
      : 'no results yet';
    const importButton = el('button', {
      type: 'button',
      class: 'me__button',
      onclick: () => {
        let r;
        try {
          r = P.importAll(storage, data);
        } catch (err) {
          out.replaceChildren(el('p', { class: 'me__error', role: 'alert' }, err.message));
          return;
        }
        const lines = Object.entries(r.games).map(([id, c]) => {
          if (c.error) return `${nameOf(id)}: ${c.error}`;
          const parts = [c.added && `${c.added} added`, c.upgraded && `${c.upgraded} solved`, c.inProgress && `${c.inProgress} in progress`].filter(Boolean);
          return `${nameOf(id)}: ${parts.length ? parts.join(', ') : 'nothing new'}.`;
        });
        if (r.list) lines.push('Your daily list came across too.');
        out.replaceChildren(
          el('p', { role: 'status' }, el('strong', {}, 'Imported.')),
          el('ul', { class: 'me__counts' }, lines.map((l) => el('li', {}, l))),
          onDone && el('p', {}, el('button', { type: 'button', class: 'me__button', onclick: onDone }, 'Continue')));
        document.dispatchEvent(new CustomEvent('fables:imported'));
      },
    }, 'Import');
    out.replaceChildren(
      el('p', {}, el('strong', {}, 'This holds: '), holds, '.'),
      el('p', { class: 'me__promise' }, 'Importing adds what’s missing and never removes anything.'),
      el('p', { class: 'me__buttons' }, importButton, cancel && onDone && ' ', cancel && onDone && el('button', { type: 'button', class: 'me__button me__button--quiet', onclick: onDone }, 'Cancel')));
    importButton.focus();
  }

  // Today: the address has #import=<packed>.
  async function importPreview(out, hash, onDone) {
    const box = el('div', { class: 'me__import', 'aria-live': 'polite' });
    out.replaceChildren(...[el('h2', {}, 'Bring your Fables here?'), appHint(), box].filter(Boolean));
    if (!P || !storage) {
      box.replaceChildren(el('p', {}, 'This browser is not saving data for this site, so progress cannot be imported here.'), el('p', {}, el('button', { type: 'button', class: 'me__button', onclick: onDone }, 'Continue')));
      return;
    }
    try {
      preview(box, await P.unpack(hash), onDone);
    } catch (err) {
      box.replaceChildren(el('p', { class: 'me__error', role: 'alert' }, err.message), el('p', {}, el('button', { type: 'button', class: 'me__button', onclick: onDone }, 'Continue')));
    }
  }
  window.FablesMe = { importPreview };

  // ---------------------------------------------------------------- My Fables sections
  const root = document.getElementById('my-fables');
  if (!root) return;
  const section = (id) => root.querySelector(`[data-section="${id}"]`);
  if (!P || !storage) {
    for (const s of root.querySelectorAll('[data-section]')) s.replaceChildren(el('p', {}, 'This browser is not saving data for this site (private browsing or blocked storage), so there is nothing to show or save here.'));
    return;
  }
  const catalogIds = () => catalog.map((g) => g.id);

  // ---- Your games: name, puzzles solved, current streak, read through FablesCore's store.
  function yourGames() {
    const out = section('games');
    const day = localDay();
    const ids = [...new Set([...catalogIds(), ...P.storedGameIds(storage)])].filter((id) => {
      try {
        return Object.keys(JSON.parse(storage.getItem(`fables:${id}:records`) ?? '{}') ?? {}).length > 0;
      } catch {
        return false;
      }
    });
    if (!ids.length) {
      out.replaceChildren(el('p', {}, 'No results on this device yet. Play a game, or bring your Fables here from another device below.'));
      return;
    }
    out.replaceChildren(el('table', { class: 'me__table' },
      el('thead', {}, el('tr', {}, el('th', { scope: 'col' }, 'Game'), el('th', { scope: 'col' }, 'Solved'), el('th', { scope: 'col' }, 'Streak'))),
      el('tbody', {}, ids.map((id) => {
        const records = F.createStore(id, storage).records();
        const solved = records.filter((r) => r.solved).length;
        const streak = F.currentStreak(records, day);
        const g = byId.get(id);
        return el('tr', {},
          el('th', { scope: 'row' }, g ? el('a', { href: g.url }, g.name) : id),
          el('td', {}, String(solved)),
          el('td', {}, streak ? plural(streak, 'day') : '–'));
      }))));
  }

  // ---- Save my Fables: a file, a link, or a code.
  function saveSection() {
    const out = section('save');
    const status = el('p', { class: 'me__status', role: 'status' });
    const qrBox = el('div', { class: 'me__qr' });
    const last = el('p', { class: 'me__last' });
    const showLast = () => {
      const t = P.lastSaved(storage);
      last.textContent = t ? `Last saved ${new Date(t).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' })}.` : 'Not saved yet on this device.';
    };
    const saved = (msg) => {
      P.markSaved(storage);
      status.textContent = msg;
      showLast();
    };
    const profile = () => P.exportAll(storage, catalogIds());
    async function link() {
      const packed = await P.pack(profile());
      if (packed == null) return { error: 'This browser can’t make a link. Use the file instead.' };
      const url = `${SITE}/games/today/#import=${packed}`;
      return url.length > LINK_LIMIT ? { error: 'Your progress is too big for a link: use the file.' } : { url };
    }
    const download = el('button', {
      type: 'button',
      class: 'me__button',
      onclick: () => {
        const blob = new Blob([JSON.stringify(profile(), null, 2)], { type: 'application/json' });
        const a = el('a', { href: URL.createObjectURL(blob), download: `fables-${localDay()}.json` });
        document.body.append(a);
        a.click();
        a.remove();
        saved('Downloaded. Keep the file, or open it on your other device with Bring my Fables here.');
      },
    }, 'Download a file');
    const canShare = typeof navigator.share === 'function';
    const share = el('button', {
      type: 'button',
      class: 'me__button',
      onclick: async () => {
        const r = await link();
        if (r.error) { status.textContent = r.error; return; }
        if (canShare) {
          try {
            await navigator.share({ text: 'My Fables progress. Open this on your other device.', url: r.url });
            saved('Shared.');
          } catch (err) {
            if (err?.name !== 'AbortError') status.textContent = 'Sharing didn’t work here. Try the file instead.';
          }
          return;
        }
        try {
          await navigator.clipboard.writeText(r.url);
          saved('Copied the link. Paste it into a message to yourself, and open it on your other device.');
        } catch {
          status.textContent = 'Copying didn’t work here. Try the file instead.';
        }
      },
    }, canShare ? 'Share a link' : 'Copy a link');
    const qr = el('button', {
      type: 'button',
      class: 'me__button',
      onclick: async () => {
        const r = await link();
        if (r.error) { qrBox.replaceChildren(); status.textContent = r.error; return; }
        try {
          const code = window.qrcode(0, 'L'); // the smallest code that fits, with low error correction
          code.addData(r.url);
          code.make();
          qrBox.innerHTML = code.createSvgTag({ cellSize: 3, margin: 4, scalable: true, alt: 'A QR code holding a link to your Fables progress' });
          qrBox.append(el('p', {}, 'Scan this with your other device’s camera, then open the link it shows.'));
          saved('Here is your code.');
        } catch {
          qrBox.replaceChildren();
          status.textContent = 'Your progress is too big for one code. Use the link or the file instead.';
        }
      },
    }, 'Show a QR code');
    showLast();
    out.replaceChildren(
      el('p', {}, 'Keep a copy, or move your progress to another phone or browser. It’s a one-time move: afterwards the two devices go their own ways.'),
      el('p', { class: 'me__buttons' }, download, ' ', share, ' ', qr),
      status, qrBox, last);
  }

  // ---- Bring my Fables here: a file, or a pasted link.
  function importSection() {
    const out = section('import');
    const result = el('div', { class: 'me__import', 'aria-live': 'polite' });
    const done = () => { yourGames(); levelSection(); };
    document.addEventListener('fables:imported', done);
    const file = el('input', {
      type: 'file', id: 'me-file', accept: 'application/json,.json', class: 'visually-hidden',
      onchange: async (e) => {
        const f = e.target.files?.[0];
        e.target.value = '';
        if (!f) return;
        let data;
        try {
          data = JSON.parse(await f.text());
        } catch {
          result.replaceChildren(el('p', { class: 'me__error', role: 'alert' }, P.NOT_A_PROFILE));
          return;
        }
        preview(result, data, null);
      },
    });
    const pasted = el('textarea', { id: 'me-paste', rows: '3', placeholder: 'https://collegeville.github.io/games/today/#import=…', autocomplete: 'off', spellcheck: 'false' });
    const fromLink = el('button', {
      type: 'button',
      class: 'me__button',
      onclick: async () => {
        try {
          preview(result, await P.unpack(pasted.value), null);
        } catch (err) {
          result.replaceChildren(el('p', { class: 'me__error', role: 'alert' }, err.message));
        }
      },
    }, 'Import');
    out.replaceChildren(...[
      appHint(),
      el('p', { class: 'me__buttons' }, file, el('label', { for: 'me-file', class: 'me__button' }, 'Choose a file')),
      el('p', {}, el('label', { for: 'me-paste' }, 'Or paste a share link:')),
      pasted,
      el('p', { class: 'me__buttons' }, fromLink),
      result,
      el('p', { class: 'me__promise' }, 'Importing adds what’s missing and never removes anything.'),
    ].filter(Boolean));
  }

  // ---- Add to your home screen.
  const shareIcon = () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '20');
    svg.setAttribute('height', '20');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', 'the Share button');
    svg.setAttribute('class', 'me__share-icon');
    svg.innerHTML = '<path d="M12 3v12M7.5 7.5 12 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M8 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>';
    return svg;
  };
  function homeSection() {
    const out = section('home');
    if (standalone()) {
      out.replaceChildren(el('p', {}, 'You’re using Fables Today from your home screen. It opens straight to your list.'));
      return;
    }
    const intro = el('p', {}, 'Put Fables Today on your phone’s home screen or your laptop’s dock, with its own icon. It opens straight to your daily list.');
    if (installEvent) {
      out.replaceChildren(intro, el('p', {}, el('button', {
        type: 'button',
        class: 'me__button',
        onclick: async () => {
          const e = installEvent;
          installEvent = null;
          await e.prompt();
          homeSection();
        },
      }, 'Add Fables Today')));
    } else if (isIOS()) {
      out.replaceChildren(intro, el('ol', { class: 'me__steps' },
        el('li', {}, 'Open ', el('a', { href: '/games/today/' }, 'Fables Today'), ' in Safari.'),
        el('li', {}, 'Tap ', shareIcon(), ' Share.'),
        el('li', {}, 'Choose ', el('strong', {}, 'Add to Home Screen'), '.')));
    } else {
      out.replaceChildren(intro, el('p', {}, 'Your browser’s menu may have ', el('strong', {}, 'Install'), ' or ', el('strong', {}, 'Add to Home Screen'), '. Open ', el('a', { href: '/games/today/' }, 'Fables Today'), ' first, so that is the page it opens.'));
    }
  }
  installListeners.add(homeSection);

  // From the third day of play: a small note at the top, until dismissed.
  function installNote() {
    const out = root.querySelector('[data-install-note]');
    if (!out) return;
    if (!P.shouldOfferInstall(storage, { standalone: standalone() })) { out.hidden = true; return; }
    out.hidden = false;
    out.replaceChildren('Add Fables Today to your home screen. ', el('a', { href: '#home-screen' }, 'How'), ' ',
      el('button', { type: 'button', class: 'link-button', 'aria-label': 'Don’t show the home-screen note again', onclick: () => { P.dismissInstall(storage); out.hidden = true; } }, 'No thanks'));
  }

  // ---- My level in each game: a shortcut to each game's own setting (Help > My level). It is
  // kept in that game's settings, as `myLevel`, so the game and saved progress both see it.
  function levelSection() {
    const out = section('level');
    const games = catalog.filter((g) => (g.levels ?? []).length > 1);
    const settingsOf = (id) => {
      try {
        const s = JSON.parse(storage.getItem(`fables:${id}:settings`) ?? '{}');
        return s && typeof s === 'object' ? s : {};
      } catch {
        return {};
      }
    };
    out.replaceChildren(
      el('p', {}, 'Your level sets where Unlimited starts in each game, and after the daily puzzle you can play one more at your level. In every list, the first level is the easiest and each one after it is harder: Level 1, Monday or Early reader is the easiest. The daily puzzle stays the same for everyone.'),
      el('ul', { class: 'me__levels' }, games.map((g) => {
        const mine = settingsOf(g.id).myLevel;
        const label = (v) => g.labels?.[v] ?? g.labels?.[String(v)] ?? `Level ${v}`;
        const id = `me-level-${g.id}`;
        return el('li', {},
          el('label', { for: id }, g.name),
          el('select', {
            id,
            onchange: (e) => {
              const s = settingsOf(g.id);
              const level = g.levels.find((v) => String(v) === e.target.value);
              if (level == null) delete s.myLevel;
              else s.myLevel = level;
              storage.setItem(`fables:${g.id}:settings`, JSON.stringify(s));
            },
          }, el('option', { value: '' }, 'No preference'), g.levels.map((v) => el('option', { value: String(v), selected: mine === v }, label(v)))));
      })));
  }

  yourGames();
  saveSection();
  importSection();
  homeSection();
  installNote();
  levelSection();
})();
