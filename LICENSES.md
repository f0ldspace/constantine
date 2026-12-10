# Translation notices

The translation files bundled by [bible-rs](https://github.com/michaelshimeles/bible-rs). Text is converted from that project's `.bbl` files; nothing here is copied from a copyrighted translation.

## American Standard Version (ASV)

- License: Public Domain
- Source: bible-rs `data/translations/asv.bbl`

American Standard Version (1901). Public domain.

## Berean Standard Bible (BSB)

- License: Public Domain (dedicated April 30, 2023)
- Source: bible-rs `data/translations/bsb.bbl`

The Holy Bible, Berean Standard Bible, BSB is produced in cooperation with Bible Hub, Discovery Bible, OpenBible.com, and the Berean Bible Translation Committee. This text of God's Word has been dedicated to the public domain.

## Darby Translation (DBY)

- License: Public Domain
- Source: bible-rs `data/translations/dby.bbl`

The Holy Scriptures, a New Translation from the Original Languages by J. N. Darby (1890). Public domain.

## King James Version (KJV)

- License: Public Domain (outside the United Kingdom)
- Source: bible-rs `data/translations/kjv.bbl`

King James Version (1769 standardized text). Public domain outside the United Kingdom, where the Crown's letters patent apply.

## Webster Bible (WBS)

- License: Public Domain
- Source: bible-rs `data/translations/wbs.bbl`

The Holy Bible, Containing the Old and New Testaments, in the Common Version, with Amendments of the Language by Noah Webster, LL.D. (1833). Public domain.

## World English Bible (WEB)

- License: Public Domain
- Source: bible-rs `data/translations/web.bbl`

The World English Bible is in the public domain. “World English Bible” is a trademark of eBible.org.

## Young's Literal Translation (YLT)

- License: Public Domain
- Source: bible-rs `data/translations/ylt.bbl`

Young's Literal Translation (Robert Young, 1898). Public domain.

## Other languages (`data/cuvs.json` … `data/ubg.json`)

From the USFM editions at eBible.org, built by `tools/fetch_world.sh`. Footnotes and cross references are dropped; the words of the text are not changed.

| Language | Translation | eBible id | Licence |
| --- | --- | --- | --- |
| Chinese | Chinese Union Version, simplified (和合本, 1919) | `cmn-cu89s` | Public domain |
| Hindi | Indian Revised Version © 2017–2019 Bridge Connectivity Solutions | `hin2017` | CC BY-SA 4.0 |
| Spanish | Reina-Valera 1909 | `spaRV1909` | Public domain |
| Arabic | Smith & Van Dyck (1865) | `arb-vd` | Public domain |
| French | Louis Segond 1910 | `fraLSG` | Public domain |
| Bengali | Indian Revised Version © 2018–2019 Bridge Connectivity Solutions | `benirv` | CC BY-SA 4.0 |
| Portuguese | Bíblia Livre © 2018 Diego Santos, Mario Sérgio e Marco Teles | `porbr2018` | CC BY 3.0 Brasil |
| Russian | Synodal Translation (1876) | `russyn` | Public domain |
| Indonesian | Alkitab Yang Terbuka © 2011–2024 YLSA-AYT | `indayt` | CC BY-NC-SA (non-commercial) |
| Urdu | Urdu Geo Version © 2019 | `urdgvu` | CC BY-NC-ND 4.0 (unaltered, not for sale) |
| German | Lutherbibel 1912 | `deu1912` | Public domain |
| Polish | Uwspółcześniona Biblia Gdańska © 2018 Fundacja Wrota Nadziei | `polubg` | CC BY-ND 4.0 (unaltered) |

The Indonesian and Urdu editions may not be sold; the Urdu one may not be altered. This reader is free and prints their words as published, which those licences allow. Check them before any commercial use.

## Literata

Copyright 2022 The Literata Project Authors (https://github.com/googlefonts/literata).
Licensed under the SIL Open Font License, Version 1.1. See `fonts/OFL-Literata.txt`; the whole faces the slices are cut from are under `font-sources/OFL.txt`.

## Cormorant Garamond

Copyright 2015 the Cormorant Project Authors (github.com/CatharsisFonts/Cormorant).
Licensed under the SIL Open Font License, Version 1.1. See `fonts/OFL-CormorantGaramond.txt`.

`fonts/cormorant-*.woff2` set the verse on an artwork share card: slices of the two variable fonts (Latin, Latin Extended and Cyrillic), made by `tools/subset_fonts.py cormorant`.

## Newsreader

Copyright 2020 The Newsreader Project Authors (github.com/productiontype/Newsreader).
Licensed under the SIL Open Font License, Version 1.1. See `fonts/OFL-Newsreader.txt`.

`fonts/newsreader-*.woff2` set the verse on an artwork share card: slices of the variable font (Latin and Latin Extended), served with the card editor.

## Inter

Copyright 2020 The Inter Project Authors (github.com/rsms/inter).
Licensed under the SIL Open Font License, Version 1.1. See `fonts/OFL-Inter.txt`.

`fonts/inter-*.woff2` set the reader's own text: slices of the variable font (Latin and Latin Extended).

## Pinyon Script

Copyright 2024 The Pinyon Project Authors (github.com/SorkinType/Pinyon). Licensed under the SIL Open Font License, Version 1.1. See `fonts/OFL-PinyonScript.txt`.

`fonts/pinyon-*.woff2` are slices of the font (Latin, Latin Extended, and a two-letter sample for the typeface picker), made by `tools/subset_fonts.py pinyon`. The reader loads them only when the face is chosen for an artwork card.

Every font above is taken from one fixed commit of github.com/google/fonts, and `tools/subset_fonts.py` refuses a source file whose SHA-256 is not the one it records.
