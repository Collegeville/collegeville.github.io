// The daily list's one-line status on My Fables and on the Games page (assets/js/fables-list.js),
// before, during and after the day's games. Runs the script on a small stand-in for the page whose
// append and replaceChildren turn anything that is not an element into text, as browsers do.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const SCRIPT = readFileSync(new URL('../assets/js/fables-list.js', import.meta.url), 'utf8');
const GAMES = ['One', 'Two'].map((n) => ({ id: n.toLowerCase(), name: `${n}Fables`, url: `/${n}Fables/`, category: 'computing' }));

class Element {
  constructor(tag = 'div', text = '') { this.tag = tag; this.children = text ? [text] : []; this.attrs = {}; this.found = {}; this.dataset = {}; }
  append(...nodes) { this.children.push(...nodes.map((n) => (n instanceof Element ? n : String(n)))); }
  replaceChildren(...nodes) { this.children = []; this.append(...nodes); }
  setAttribute(k, v) { this.attrs[k] = v; }
  addEventListener() {}
  querySelector(selector) { return (this.found[selector] ??= new Element()); }
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  get links() { return this.children.flatMap((c) => (typeof c === 'string' ? [] : [...(c.tag === 'a' ? [c.attrs.href] : []), ...c.links])); }
  toString() { return this.attrs.href ?? '[object HTMLElement]'; }
}

// The status line with the first `done` games finished today.
function statusLine(page, done) {
  const now = new Date();
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  const store = new Map([['fables:list', JSON.stringify({ v: 1, games: GAMES, offered: GAMES.map((g) => g.id) })]]);
  for (const g of GAMES.slice(0, done)) store.set(`fables:${g.id}:records`, JSON.stringify({ a: { track: 'daily', date } }));
  const localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const root = new Element();
  const line = new Element();
  const ids = {
    'fables-catalog': new Element('script', JSON.stringify(GAMES)),
    'fables-shelves': new Element('script', JSON.stringify([{ key: 'computing', title: 'Computing' }])),
    ...(page === 'me' && { 'my-list': root }),
  };
  const document = {
    getElementById: (id) => ids[id] ?? null,
    querySelector: (s) => (page === 'games' && s === '[data-list-line]' ? line : null),
    querySelectorAll: () => [],
    createElement: (tag) => new Element(tag),
    addEventListener() {},
  };
  const window = { localStorage, addEventListener() {} };
  vm.runInNewContext(SCRIPT, { window, document, location: { pathname: `/games/${page === 'me' ? 'me/' : ''}`, hash: '' } });
  return page === 'me' ? root.querySelector('[data-list-status]') : line;
}

test('My Fables: the status says what is done and what is next, and nothing else', () => {
  assert.equal(statusLine('me', 0).textContent, '0 of 2 done today. Start my list');
  assert.equal(statusLine('me', 1).textContent, '1 of 2 done today. Continue: TwoFables');
  assert.equal(statusLine('me', 2).textContent, 'All 2 done for today.');
  assert.deepEqual(statusLine('me', 1).links, ['/games/today/']);
  assert.deepEqual(statusLine('me', 2).links, []);
});

test('Games page: the one-line list links to the next game until all are done', () => {
  assert.equal(statusLine('games', 0).textContent, 'My daily list: 2 games · Start · Edit');
  assert.equal(statusLine('games', 1).textContent, 'My daily list: 2 games · Continue: TwoFables · Edit');
  assert.equal(statusLine('games', 2).textContent, 'My daily list: 2 games · all done today · Edit');
  assert.deepEqual(statusLine('games', 1).links, ['/games/today/', '/games/me/#my-list']);
});
