# collegeville.github.io
Collegeville Web Portal

A Jekyll site, deployed by GitHub Pages from `main`. It is paired with [Corpus](https://github.com/Collegeville/Corpus): the two sites share a copper accent, paper background, fonts and pine top bar. Pine is this site's main color and navy is Corpus's.

```bash
bundle install
bundle exec jekyll serve   # http://localhost:4000
```

## Adding a tool

1. Add an entry to `_data/tools.yml` (name, url, icon, summary, and optionally an example link). The Tools page shows one tile per entry, in file order.
2. Save the tool's square icon (SVG or PNG) in `assets/tools/`.

## Adding a game

The Games page is the catalog of the Fables family, built from `_data/games.yml`.

1. Add one entry to `_data/games.yml` with the fields described at the top of that file, including its `category`, placed with the other games in that category. Use `status: planned` until work starts; planned games stay hidden.
2. Copy the game's `icons/icon.svg` from its repo to `assets/games/<name>.svg`, and its `icons/alt.txt` text into `alt`. A game needs an icon before it shows as live.
3. Set `status: in-progress` to show it as coming soon (no link), then `live` once it is published.

Jekyll builds the cards from the file on GitHub, so there is no script to run and the cards can't drift from the list. The page groups the games by their `category`, in the order and with the titles set in `_data/game_categories.yml` (Computing, Data and Research, Math, Music, Young Learners); add a category there before using it. Also add the game to the org profile README in [Collegeville/.github](https://github.com/Collegeville/.github); its weekly check flags any game missing there.

## Fables Lab

`lab.html` (`/lab/`) is Fables Lab, where new game ideas get their first try with a few invited testers. It is linked by one quiet card at the bottom of the Games page ("Enter Fables Lab."). It lists entries in `_data/games.yml` with `status: lab` (three name ideas, the idea, what we're trying to learn, who it's for, the date it entered, and **Try it**), then **Tried and set aside** (`status: set-aside`, with `learned:`) and **Moved to the shelves** (live games with `from_lab:`), each left out while empty. The fields are described at the top of `_data/games.yml`. **Give feedback** opens FablesCore's panel (`assets/fables-core/lab.js`), which writes a message for the tester to send themselves; the site sends nothing.

The Lab page has `noindex`, is left out of the sitemap, and is marked `private: true`, so it loads no web fonts and no analytics: nothing from any other site. Lab and set-aside entries never appear on the Games page, in the feed, the "New in the Fables family" alert, Fables Today, daily lists or the org profile README, which all list only live games. How to start, promote or set aside an experiment is in FablesCore's [docs/LAB.md](https://github.com/Collegeville/FablesCore/blob/main/docs/LAB.md).

**Tests** (`test/`, run on every pull request by the Site tests workflow) build the site with Jekyll, as it is and with sample Lab entries, and check all of the above. To run them on a Mac: `bundle install`, then `npm test`.

## Community pages for the games

- `games/ideas.html` (`/games/ideas/`): "Have an idea for a Fables game?", linked from the Games page. Its two doors open FablesCore's `game-idea` issue form and the build page.
- `games/me.html` (`/games/me/`): "My Fables", the player's own page. **My daily list** (`#my-list`): "My list" holds only the chosen games, in order, to move or remove; "Add games" has one row per Games page shelf, opened to tick games on or off (Add all, Remove all). Then **Your games** (results and streak in each game), **Save my Fables** (a file, a share link, or a QR code), **Bring my Fables here** (a file or a pasted link), **Add to your home screen**, and **My level in each game**. Everything stays in the browser. The page uses `assets/js/fables-list.js` (the list), `assets/js/my-fables.js` (the rest) and FablesCore's `Fables.profile` (`assets/fables-core/`, kept current by the Update FablesCore workflow). Each game's levels and their names, for My level, are in `_data/game_levels.yml`; add a game there when it goes live.
- `games/today.html` (`/games/today/`): "My Fables today", the start page for a player's daily list. It opens the first game on the list not yet played today, and each game's results lead to the next (FablesCore 0.15.0 or later); a game skipped from its Today screen counts as done for that day. A link with `#import=…` (from Save my Fables) shows what it holds and offers to import it before going on. When the day is done, it may show the monthly reminder to save, and (from the third day of play) the note about adding Fables Today to the home screen. The list format is FablesCore's (`fables:list`), pinned by its `test/daily-list.test.js`; change the two together.
- **The Games page** shows the list in one line ("My daily list: 4 games · Continue · Edit"), and each live game's card has an "Add to my list" button. An old link to `/games/#my-list` forwards to My Fables.
- **Fables Today, the home-screen app:** `games/today/manifest.webmanifest`, with its own icon in `assets/today/` (made with FablesCore's `tools/make-icon.js` from each folder's `icon.json`). Today, My Fables and the Games page link it (`app: true` in their front matter).
- `games/catalog.json` and `games/feed.xml`: the live games, newest first by `launched` in `_data/games.yml`. Every Fables game reads `catalog.json` (FablesCore 0.16.0 or later) to tell a player, once, on their next results screen, about a game added since they last looked; the Games page tags its card New. `feed.xml` is an Atom feed (RSS) of new games for feed readers, linked from the Games page and from every page's head. Both update themselves when a game goes live; just set its `launched` date.
- `games/build.html` (`/games/build/`): "Make your own Fables game", a walkthrough of the FablesCore README's "See it working" and "Making a new game" sections, plus joining the collection and the review checklist. When those README sections change, FablesCore opens a reminder issue here to review the page.
- `_includes/fables-standards.html`: the versioned Fables standards, shown on the build page at `#standards`. Its comment explains when to bump the version.

## Adding a tool

1. Add an entry to `_data/tools.yml` (name, url, icon, summary, and optionally an example link). The Tools page shows one tile per entry, in file order.
2. Save the tool's square icon (SVG or PNG) in `assets/tools/`.

## Adding a game

1. Add an entry to `_data/games.yml` (name, url, icon, summary). The Games page shows one tile per entry, in file order.
2. Save the game's square icon (SVG or PNG) in `assets/games/`.
3. Optional: add a tile for it under "What's here now" in `index.html`.

## Credits

- QR codes on My Fables are drawn by [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4, © 2009 Kazuhiko Arase, under the MIT License (`assets/js/vendor/qrcode-generator/LICENSE`). "QR Code" is a registered trademark of DENSO WAVE INCORPORATED.

## License

Code is under the [MIT License](LICENSE). Documents, written content, images, audio, and video are under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/); see [LICENSE-CONTENT](LICENSE-CONTENT). © 2026 Michael A. Heroux.

## Image policy

No photos or likenesses of any real person, living or dead, appear in this repo or on anything built from it. All images are created together with Claude, so Michael A. Heroux owns them and they are licensed CC BY 4.0. The only exception is Michael himself: his standard professional portrait and an occasional informal photo. Any other exception needs Michael's explicit approval for that specific case. Future contributors, including AI coding sessions, must follow this policy.
