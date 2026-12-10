# Bible

A quiet, installable Bible reader for the browser: a typeset reader that turns pages instead of scrolling, nineteen public-domain translations in thirteen languages, the whole Old and New Testament — 66 books in all — a library, a verse of the day, live search, highlights, notes and bookmarks, and the verse you are on turned into a shareable card. Phone first, and at home on a desk-sized screen, where a chapter is set as a two-page spread.

No network, no account. Everything you read, mark or write stays on the device.

## On the web

It installs as an app: Settings offers "Install app" in Chrome, Edge and on Android, "Add to Home Screen" on an iPhone or iPad, and File → Add to Dock from Safari on a Mac. Installed, it opens on its own, keeps every chapter you have read for offline use, and says when a new version is ready. Nothing you read, mark or write leaves the device; anonymous, cookieless visit counts are kept with Cloudflare Web Analytics.

## What it does

- **Pages** — on a desk-sized screen a chapter is set as pages, not a scroll (app/pages.js). Each verse starts on its own row with its number hung in the margin, a little air between verses, section headings, poetry indents with turnover lines, the KJV's translator italics, and the words of Christ in red. Scripture is set a step dimmer than the titles, numbers and controls around it. A page never breaks inside a verse, the folio under the text says where you are, and the last page turn carries on into the next chapter. On a phone the chapter is one column to scroll.
- **Text size** — from 14 to 30 px, a pixel a step: `+` and `-`, `Ctrl` with the wheel, a pinch, or the **Aa** in the header. The page is set again at the new size and stays on the verse it was on.
- **Colours** — warm paper and ink with a red accent, light and dark, following the device unless you say otherwise. The quiet inks are held to a contrast floor.
- **Library** — every book under Old Testament and New Testament, with a chapter grid beside it and a *Continue reading* list of the places you were last on. Type to filter (`psa`, `1 cor`), or type a reference (`jn 3:16`) and press Enter.
- **Translations** — KJV, WEB, BSB, ASV, YLT, DBY and WBS, all public domain. Switching keeps the book, chapter and verse.
- **Languages** — twelve more, one translation each: Chinese (和合本), Hindi, Spanish (Reina-Valera 1909), Arabic (Van Dyck), French (Louis Segond), Bengali, Portuguese (Bíblia Livre), Russian (Synodal), Indonesian, Urdu, German (Luther 1912) and Polish (Uwspółcześniona Biblia Gdańska). Each script is set in a serif of its own (Noto Serif CJK, Devanagari and Bengali, Noto Naskh Arabic, Noto Nastaliq Urdu, when installed) with the leading it needs, and Arabic and Urdu read right to left: numbers hang on the right and a spread opens from the right-hand page.
- **Verse of the day** — the first time you open the reader on a new local date it opens on a splash: the verse set large with its reference, the translation and the date, and a slow simulation (fireflies, a flock, or motes of dust) in the reader's colours behind. It never moves your place, and the same day always gives the same verse.
- **Search** — searches the whole translation as you type, or only the open book (Tab). Every word must appear; `"exact phrase"` and `-excluded` work. Results show a snippet and jump to the verse. In the English translations, search also understands what you meant: a related-words table (built by `tools/build_semantic.ts`) reaches words like fear and worry from "anxiety", and a small embedding model on the device — fetched once, about 35 MB with the verse vectors, then kept offline — matches whole phrases like "fear of failure" against every verse, so verses about a subject turn up even when they share none of its words.
- **Jump** — accepts references with fuzzy book names: `jn 3:16`, `Rom 8`, `1co13`, even `revalation 21`.
- **Study** — six highlight colours, bookmarks, and a note per verse. Copy puts the verse and reference on the clipboard.
- **Activity** — a twenty-week reading grid with chapters, active days, streak and this week. Private: dates, chapter references and counts stay in the browser.
- **Share** — the passage typeset on a 1080×1440 card with its reference and translation, or over a picture of your own, drawn entirely in the browser and kept in IndexedDB on the device. The card editor changes everything about it: the shape, the typeface, the size and width of the lines, where the words sit, their colour, the shadow and what lies behind them, and the picture itself — crop, tone, filters, blur.

The keys the reader answers to are listed in the app, under Settings → Keys.

## Build

```bash
bun tools/build_web.ts
```

writes the whole deployable site to `dist/`: the translation files split per book (`dist/data/`), the app, and a service worker stamped with the list of shell files. `--app-only` skips the data, for quick rebuilds while working on the app. The site is served from the root of its own domain (the source of that domain's deploy is `dist/`).

Two more tools draw what is committed and are run again only when their sources change:

- `tools/subset_fonts.ts` — Literata, Cormorant Garamond and Pinyon Script cut into unicode-range slices (`fonts/`; the subsetter is harfbuzz via the `subset-font` package, and the variable fonts of Cormorant and Pinyon are fetched from google/fonts into `.sources/fonts/`, git-ignored).
- `tools/build_pwa_assets.ts` — icons, shortcut icons and iOS startup images (`icons/`, `splash/`; rendered by `@resvg/resvg-js`).

## Data

`data/<id>.json` holds one translation: a `books` list (`[id, name, abbr, chapters, firstChapter, source]`) and a flat `chapters` array in that book order. The seven 66-book translations come from bible-rs's pinned `.bbl` files via `tools/build_data.ts`, which keeps the paragraph, poetry and character-span marks and rewrites byte offsets to JavaScript string indices. `tools/canon.ts` is the shared 66-book canon table the build tools read.

To refresh everything:

```bash
tools/fetch_sources.sh   # the seven bible-rs translations
```

The generated files are committed, so building the site needs no Python, Rust or network. See [LICENSES.md](LICENSES.md) for every translation notice and the OFL of Literata, Cormorant Garamond, Newsreader, Inter, JetBrains Mono and Pinyon Script.

## Canon

The reader carries the 66 books of the Old and New Testaments, and every bundled translation prints them all. Book ids are stable across translations, which is what highlights, notes, bookmarks and reading history are keyed on, so switching translations keeps your place and your marks.

## Privacy

Everything lives in `localStorage` on the device: highlights, bookmarks and notes are keyed `"<book>:<chapter>:<verse>"`, reading activity is local dates and chapter references only, and the pictures you add to artwork cards in IndexedDB. Nothing is sent anywhere; there is no account and no network request but the site's own files. Turn activity tracking off in the activity view. Anonymous, cookieless visit counts are kept with Cloudflare Web Analytics.

## Layout

```
index.html            the page: one reader, no build step, no framework
style.css             the whole of it: phone first, then html.desk for pages
manifest.webmanifest  the PWA manifest: name, icons, shortcuts, display
sw.js                 the service worker, stamped by the build with its file list
app/
  core.js             what every part shares: Model and Emergence, state, icons
  main.js             routes the hash, boots the reader
  app.js              the reader: header, footer, chapter, selection, keys
  pages.js            a chapter set as pages on a desk-sized screen
  splash.js           the verse of the day, over a simulation on a canvas
  data.js             fetching translations and their pieces
  semantic.js         on-device query embeddings for semantic search
  sheets.js           the sheets: library, search, settings, licences, keys
  share.js            the share card, dark or over a picture
  editor.js           the card editor's controls
  art.js              your own pictures for artwork cards, in IndexedDB
  pwa.js              install, updates, offline
Model.js              canon, reference parser, chapter flow and pagination, library rows, search
Emergence.js          the simulations: fireflies, flocking, motes
fonts/                the site's faces, cut into unicode-range slices (all OFL)
font-sources/         the whole Literata faces the slices are cut from
icons/, splash/       drawn by tools/build_pwa_assets.ts
screens/              install-sheet screenshots, taken from the running site
data/*.json           nineteen translations, all public domain
test/                 node --test test/
tools/                the build, the font subsets, the data converters
```

## Tests

```bash
node --test test/
```

`test/model.test.cjs` runs Model.js under node — the canon table, the reference parser, pagination and search — and `test/emergence.test.cjs` the simulations. `dist/lib/model.js` and `dist/lib/emergence.js` are the same sources wrapped for the page by the build.

## License

MIT for the code. Scripture is public domain as stated in [LICENSES.md](LICENSES.md); Literata, Cormorant Garamond, Newsreader, Inter, JetBrains Mono and Pinyon Script are OFL.
