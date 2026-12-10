#!/usr/bin/env bash
# Fetch the extra-canon sources: the eBible KJV + Apocrypha USFM, Brenton's
# Septuagint USFM, and the verse-aligned Charles 1913 Enoch and Jubilees.
# The generated JSON in data/ is committed, so this is only needed when
# refreshing the text.
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p .sources/eng-kjv .sources/brenton

for pair in "eng-kjv .sources/eng-kjv" "eng-Brenton .sources/brenton"; do
  set -- $pair
  id=$1
  dir=$2
  echo "fetching $id"
  curl -fsSL -o ".sources/$id.zip" "https://ebible.org/Scriptures/${id}_usfm.zip"
  unzip -qo ".sources/$id.zip" -d "$dir"
done

for slug in 1-enoch jubilees; do
  echo "fetching $slug"
  curl -fsSL -o ".sources/$slug.json" \
    "https://raw.githubusercontent.com/jaedenschafer/dead-sea-scrolls-english/main/data/json/$slug.json"
done

bun tools/build_extras.ts .sources data
