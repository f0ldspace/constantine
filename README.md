# Bible

A quiet, installable Bible reader for the browser: a typeset reader that turns pages instead of scrolling, twenty-two public-domain translations in thirteen languages, the wider canon and a Gnostic reading edition — 97 books in all, from the Protestant canon through the deuterocanon and pseudepigrapha to the Gnostic Gospels at the end — a library, a verse of the day, live search, highlights, notes and bookmarks, and the verse you are on turned into a shareable card. Phone first, and at home on a desk-sized screen, where a chapter is set as a two-page spread.

No network, no account. Everything you read, mark or write stays on the device.

## On the web

It installs as an app: Settings offers "Install app" in Chrome, Edge and on Android, "Add to Home Screen" on an iPhone or iPad, and File → Add to Dock from Safari on a Mac. Installed, it opens on its own, keeps every chapter you have read for offline use, and says when a new version is ready. Nothing you read, mark or write leaves the device; anonymous, cookieless visit counts are kept with Cloudflare Web Analytics.

## What it does

- **Pages** — on a desk-sized screen a chapter is set as pages, not a scroll (app/pages.js). Each verse starts on its own row with its number hung in the margin, a little air between verses, section headings, poetry indents with turnover lines, the KJV's translator italics, and the words of Christ in red. Scripture is set a step dimmer than the titles, numbers and controls around it. A page never breaks inside a verse, the folio under the text says where you are, and the last page turn carries on into the next chapter. On a phone the chapter is one column to scroll.
- **Text size** — from 14 to 30 px, a pixel a step: `+` and `-`, `Ctrl` with the wheel, a pinch, or the **Aa** in the header. The page is set again at the new size and stays on the verse it was on.
- **Colours** — warm paper and ink with a red accent, light and dark, following the device unless you say otherwise. The quiet inks are held to a contrast floor.
- **Library** — every book of the wider canon under Old Testament, Deuterocanon, New Testament, Pseudepigrapha and Gnostic Gospels, with a chapter grid beside it and a *Continue reading* list of the places you were last on. Type to filter (`tob`, `1 cor`), or type a reference (`jn 3:16`) and press Enter. A book the open translation does not print says which one does, and opens in it.
- **Translations** — KJV, WEB, BSB, ASV, YLT, DBY and WBS, all public domain. KJVA carries the KJV with the 1611 Apocrypha; APOC adds 3 and 4 Maccabees, the Letter of Jeremiah, Psalm 151, 1 Enoch and Jubilees; GNOS adds the eleven Gnostic Gospels at the end of the library. Switching keeps the book, chapter and verse.
- **Languages** — twelve more, one translation each: Chinese (和合本), Hindi, Spanish (Reina-Valera 1909), Arabic (Van Dyck), French (Louis Segond), Bengali, Portuguese (Bíblia Livre), Russian (Synodal), Indonesian, Urdu, German (Luther 1912) and Polish (Uwspółcześniona Biblia Gdańska). Each script is set in a serif of its own (Noto Serif CJK, Devanagari and Bengali, Noto Naskh Arabic, Noto Nastaliq Urdu, when installed) with the leading it needs, and Arabic and Urdu read right to left: numbers hang on the right and a spread opens from the right-hand page.
- **Verse of the day** — the first time you open the reader on a new local date it opens on a splash: the verse set large with its reference, the translation and the date, and a slow simulation (fireflies, a flock, or motes of dust) in the reader's colours behind. It never moves your place, and the same day always gives the same verse.
- **Search** — searches the whole translation as you type, or only the open book (Tab). Every word must appear; `"exact phrase"` and `-excluded` work. Results show a snippet and jump to the verse.
- **Jump** — accepts references with fuzzy book names: `jn 3:16`, `Rom 8`, `1co13`, even `revalation 21`.
- **Study** — six highlight colours, bookmarks, and a note per verse. Copy puts the verse and reference on the clipboard.
- **Activity** — a twenty-week reading grid with chapters, active days, streak and this week. Private: dates, chapter references and counts stay in the browser.
- **Share** — the passage typeset on a 1080×1440 card with its reference and translation, or over a picture of your own, drawn entirely in the browser and kept in IndexedDB on the device. The card editor changes everything about it: the shape, the typeface, the size and width of the lines, where the words sit, their colour, the shadow and what lies behind them, and the picture itself — crop, tone, filters, blur.

The keys the reader answers to are listed in the app, under Settings → Keys.

## Build

```bash
python3 tools/build_web.py
```

writes the whole deployable site to `dist/`: the translation files split per book (`dist/data/`), the app, and a service worker stamped with the list of shell files. `--app-only` skips the data, for quick rebuilds while working on the app. The site is served from the root of its own domain (the source of that domain's deploy is `dist/`).

Two more tools draw what is committed and are run again only when their sources change:

- `tools/subset_fonts.py` — Literata, Cormorant Garamond and Pinyon Script cut into unicode-range slices (`fonts/`; needs `fonttools` and `brotli`, and fetches the variable fonts of Cormorant and Pinyon from google/fonts into `.sources/fonts/`, git-ignored).
- `tools/build_pwa_assets.py` — icons, shortcut icons and iOS startup images (`icons/`, `splash/`; needs `rsvg-convert`).

## Data

`data/<id>.json` holds one translation: a `books` list (`[id, name, abbr, chapters, firstChapter, source]`) and a flat `chapters` array in that book order. The original seven 66-book translations come from bible-rs's pinned `.bbl` files via `tools/build_data.py`, which keeps the paragraph, poetry and character-span marks and rewrites byte offsets to JavaScript string indices. The three extended translations come from `tools/build_extras.py` (KJVA and APOC) and `tools/build_gnostic.py` (GNOS):

- **KJVA** — the eBible.org King James Version + Apocrypha USFM, with the bundled KJV text for the 66 shared books.
- **APOC** — 3 and 4 Maccabees, the Letter of Jeremiah and Psalm 151 from Brenton's Septuagint, plus 1 Enoch and Jubilees in R. H. Charles's 1913 translation. `tools/usfm.py` converts the USFM.
- **GNOS** — the eleven Gnostic Gospels in public-domain translations by Mark M. Mattison and Samuel Zinner: Mary and Judas from the [gnostic-gospels reading edition](https://github.com/sybil-solutions/gnostic-gospels) wiki, the rest from Mattison's pages at luminescence-llc.net and from Other Gospels. `tools/build_gnostic.py` converts them; every translation and its public-domain dedication is listed in [LICENSES.md](LICENSES.md).

To refresh everything:

```bash
tools/fetch_sources.sh   # the seven bible-rs translations
tools/fetch_extras.sh    # KJVA, Brenton and Charles
tools/fetch_gnostic.sh   # the Gnostic Gospels
```

The generated files are committed, so building the site needs no Python, Rust or network. See [LICENSES.md](LICENSES.md) for every translation notice and the OFL of Literata, Cormorant Garamond, Newsreader, Inter, JetBrains Mono and Pinyon Script.

## Canon

The reader knows 97 books. A translation carries only the books it actually prints, so the library is per-translation: 66 in the seven classic translations, 80 in KJVA, 6 in APOC, and 11 in GNOS. Book ids are stable across translations (`tob`, `sir`, `1en`), which is what highlights, notes, bookmarks and reading history are keyed on, so switching translations keeps your place and your marks. Books a translation does not carry stay visible in the library with the translation that can open them.

## Gnostic Gospels

The eleven texts sit in their own group at the end of the library, after the pseudepigrapha: Thomas, Mary, Truth, the Apocryphon of John, Philip, Judas, the Hypostasis of the Archons, On the Origin of the World, the Thunder Perfect Mind, the Dialogue of the Savior and the Gospel of the Egyptians. Each is one chapter. Thomas keeps its numbered sayings and the Apocryphon its numbered sections; Mary and Judas keep their manuscript page numbers as headings; the other texts read a paragraph (in Thunder, a stanza) to a verse under the translators' section titles.

All eleven translations are in the public domain: Mark M. Mattison's Thomas, Mary, Truth, Philip and Judas, and Samuel Zinner's translations, edited by Mattison, of the rest. [LICENSES.md](LICENSES.md) quotes each dedication and gives its source.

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
  sheets.js           the sheets: library, search, settings, licences, keys
  share.js            the share card, dark or over a picture
  editor.js           the card editor's controls
  art.js              your own pictures for artwork cards, in IndexedDB
  pwa.js              install, updates, offline
Model.js              canon, reference parser, chapter flow and pagination, library rows, search
Emergence.js          the simulations: fireflies, flocking, motes
fonts/                the site's faces, cut into unicode-range slices (all OFL)
font-sources/         the whole Literata faces the slices are cut from
icons/, splash/       drawn by tools/build_pwa_assets.py
screens/              install-sheet screenshots, taken from the running site
data/*.json           twenty-two translations, all public domain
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
