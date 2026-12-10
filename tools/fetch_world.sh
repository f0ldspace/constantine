#!/usr/bin/env bash
# Fetch the non-English translations from eBible.org as USFM and build them.
# The generated JSON in data/ is committed, so this is only needed when
# refreshing the text. The eBible ids are listed in tools/build_world.py.
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p .sources/world

ids=$(bun -e 'import { WORLD, FILLS } from "./tools/build_world.ts"; console.log([...WORLD.map((row) => row[1]), ...Object.values(FILLS)].join(" "))')
for id in $ids; do
  echo "fetching $id"
  curl -fsSL -o ".sources/world/$id.zip" "https://ebible.org/Scriptures/${id}_usfm.zip"
  rm -rf ".sources/world/$id"
  unzip -qo ".sources/world/$id.zip" -d ".sources/world/$id"
done

(cd tools && bun build_world.ts ../.sources/world ../data)
