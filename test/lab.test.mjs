// Fables Lab on the site: builds the site with Jekyll twice, as it is and with sample Lab,
// set-aside and promoted entries added to _data/games.yml, and checks what each page shows.
//   bundle install && npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, appendFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP = new Set(['_site', '.git', '.jekyll-cache', 'node_modules', 'vendor', '.bundle']);

const SAMPLE = `
- names: [StepFables, BalanceKids, UndoFables]
  name: SampleLabGame
  id: lab-sample
  url: /SampleLabGame/
  idea: "Solve an equation one balanced move at a time."
  learn: "Does solving one move at a time help students who get lost in the middle?"
  audience: "Kids about 8 to 12"
  entered: 2026-12-11
  stars: true
  status: lab

- names: [OldIdea, AsideKids, ShelvedFables]
  name: AsideGame
  id: lab-aside
  url: /AsideGame/
  idea: "An idea we tried."
  learn: "Whether it worked."
  audience: "Anyone"
  entered: 2026-11-01
  learned: "Players wanted more than one move per puzzle."
  status: set-aside

- name: PromotedFables
  url: /PromotedFables/
  icon: codefables.svg
  alt: "PromotedFables icon"
  summary: "A game that started in the Lab."
  category: computing
  subjects: [code]
  audience: "Anyone"
  status: live
  launched: 2026-12-01
  from_lab: 2026-11-15
`;

function build(withSample) {
  const src = mkdtempSync(join(tmpdir(), 'site-src-'));
  cpSync(ROOT, src, { recursive: true, filter: (p) => !SKIP.has(p.slice(ROOT.length + 1).split('/')[0]) });
  if (withSample) appendFileSync(join(src, '_data', 'games.yml'), SAMPLE);
  const dest = join(src, '_site');
  execFileSync('bundle', ['exec', 'jekyll', 'build', '--quiet', '-s', src, '-d', dest], { cwd: ROOT, stdio: 'pipe', env: { ...process.env, JEKYLL_ENV: 'production' } });
  return (path) => readFileSync(join(dest, path), 'utf8');
}

const real = build(false);
const sample = build(true);

test('the Games page invites people into the Lab, with no Lab games on the shelves', () => {
  for (const read of [real, sample]) {
    const html = read('games/index.html');
    assert.match(html, /Enter Fables Lab\./);
    assert.match(html, /New game ideas we're trying out\. Rough edges included\./);
    assert.match(html, /href="\/lab\/"/);
    assert.doesNotMatch(html, /StepFables|BalanceKids|SampleLabGame|AsideGame|lab-sample/);
    assert.doesNotMatch(html, /name="robots"/, 'the Games page stays indexed');
  }
});

test('/lab/ lists Lab experiments with all three name ideas, and set-aside and promoted ones', () => {
  const html = sample('lab/index.html');
  assert.match(html, /Name ideas:<\/span> StepFables · BalanceKids · UndoFables/);
  assert.match(html, /What we're trying to learn:<\/b> Does solving one move/);
  assert.match(html, /For Kids about 8 to 12 · In the Lab since December 11, 2026/);
  assert.match(html, /href="\/SampleLabGame\/">Try it</);
  assert.match(html, /Tried and set aside[\s\S]*OldIdea · AsideKids · ShelvedFables[\s\S]*Players wanted more than one move/);
  assert.match(html, /Moved to the shelves[\s\S]*href="\/PromotedFables\/">PromotedFables</);
  assert.match(html, /Invited to try these out\? Send Mike your thoughts\./);
  const games = JSON.parse(/<script type="application\/json" id="lab-games">(.*?)<\/script>/.exec(html)[1]);
  assert.deepEqual(games.find((g) => g.id === 'lab-sample'), { id: 'lab-sample', names: ['StepFables', 'BalanceKids', 'UndoFables'], stars: true });
  assert.ok(!games.some((g) => g.id === 'lab-aside'), 'a set-aside game gets no feedback entry');
});

test('/lab/ lists StepFables, the Lab’s first experiment', () => {
  const html = real('lab/index.html');
  assert.match(html, /Name ideas:<\/span> StepFables · BalanceKids · UndoFables/);
  assert.match(html, /href="\/StepFables\/">Try it</);
  assert.match(html, /src="\/assets\/games\/stepfables\.svg"/);
  const games = JSON.parse(/<script type="application\/json" id="lab-games">(.*?)<\/script>/.exec(html)[1]);
  assert.deepEqual(games.find((g) => g.id === 'lab-steps'), { id: 'lab-steps', names: ['StepFables', 'BalanceKids', 'UndoFables'], stars: true });
});

test('/lab/ lists HandoffFables, with its three name ideas and its stable id', () => {
  const html = real('lab/index.html');
  assert.match(html, /Name ideas:<\/span> HandoffFables · DelegateFables · BriefFables/);
  assert.match(html, /href="\/HandoffFables\/">Try it</);
  assert.match(html, /src="\/assets\/games\/handofffables\.svg"/);
  const games = JSON.parse(/<script type="application\/json" id="lab-games">(.*?)<\/script>/.exec(html)[1]);
  assert.deepEqual(games.find((g) => g.id === 'lab-handoff'), { id: 'lab-handoff', names: ['HandoffFables', 'DelegateFables', 'BriefFables'], stars: false });
});

test('/lab/ leaves out empty sections, and says so when there are no experiments', () => {
  const html = real('lab/index.html');
  assert.doesNotMatch(html, /Tried and set aside|Moved to the shelves/);
  if (!/class="tile tile--game tile--lab"/.test(html)) {
    assert.match(html, /No experiments right now\./);
    assert.doesNotMatch(html, /data-lab-feedback|id="lab-games"/);
  }
});

test('Lab entries never reach the feed, the new-game alert, Today, daily lists or My Fables', () => {
  for (const path of ['games/feed.xml', 'games/catalog.json', 'games/index.html', 'games/today/index.html', 'games/me/index.html']) {
    const text = sample(path);
    assert.doesNotMatch(text, /SampleLabGame|lab-sample|StepFables|AsideGame|lab-aside/, path);
  }
  const catalog = JSON.parse(sample('games/catalog.json'));
  assert.ok(catalog.games.some((g) => g.name === 'PromotedFables'), 'a promoted game is a normal live game');
});

test('the org profile check only asks for live and in-progress games', () => {
  // The same rule as Collegeville/.github scripts/check-profile.js: Lab and set-aside entries
  // have statuses it never requires.
  const yml = readFileSync(join(ROOT, '_data', 'games.yml'), 'utf8') + SAMPLE;
  const statuses = [...yml.matchAll(/^\s+status:\s*(\S+)/gm)].map((m) => m[1]);
  for (const s of statuses) assert.ok(['live', 'in-progress', 'planned', 'lab', 'set-aside'].includes(s), s);
});

test('the Lab page is kept off search engines and loads nothing from other sites', () => {
  const html = sample('lab/index.html');
  assert.match(html, /<meta name="robots" content="noindex">/);
  assert.doesNotMatch(html, /goatcounter|gc\.zgo\.at|fonts\.googleapis|fonts\.gstatic/);
  const external = [...html.matchAll(/<(?:script|link|img)\b[^>]*(?:src|href)="(https?:)?\/\/[^"]+"/g)].map((m) => m[0]);
  assert.deepEqual(external.filter((t) => !/rel="(canonical|alternate)"/.test(t) && !/property=/.test(t)), []);
  assert.doesNotMatch(sample('sitemap.xml'), /\/lab\//);
});

test('no email address or phone number on the Lab page', () => {
  const html = sample('lab/index.html').replace(/<script[^>]*application\/ld\+json[^>]*>[\s\S]*?<\/script>/g, '');
  assert.doesNotMatch(html, /[\w.+-]+@[\w-]+\.[\w.]+/);
  assert.doesNotMatch(html, /mailto:|tel:/);
  assert.doesNotMatch(html.replace(/<[^>]+>/g, ' '), /\(?\b\d{3}\)?[ .-]\d{3}[ .-]\d{4}\b/);
});
