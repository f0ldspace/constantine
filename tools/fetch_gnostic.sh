#!/usr/bin/env bash
# Fetch the sources of the Gnostic Gospels and turn them into data/gnostic.json.
# The generated JSON is committed, so this is only needed when refreshing the
# text. Every source is a public-domain translation; LICENSES.md quotes each
# dedication and gives its URL.
#
#   - Mary and Judas (Mark M. Mattison) come from the Gnostic Gospels reading
#     edition's wiki: its two Markdown pages as of wiki commit
#     935375dbac9e43fff129a2a58da8fae06a2a4be6.
#   - The other nine come from the translators' own pages.
# Every file is downloaded over HTTPS and checked against the SHA-256 recorded
# below, so a rebuild reads exactly the text that was reviewed. Nothing
# fetched is executed, and no git is involved.
#
# To take newer text, look at the change and update its digest.
set -euo pipefail

WIKI_RAW=https://raw.githubusercontent.com/wiki/sybil-solutions/gnostic-gospels

# file  sha256  url (into .sources/gnostic-wiki)
WIKI=(
  "Gospel%20of%20Mary.md 8b53efe998cf14902628950acd573c39cd3ade13a0f3dedf79e003cb083e13ba $WIKI_RAW/Gospel%20of%20Mary.md"
  "Gospel%20of%20Judas.md 8a248013beae8e5567a9e6c78831a52dace500daf71dc29bf709797b04d1426f $WIKI_RAW/Gospel%20of%20Judas.md"
)

# file  sha256  url (into .sources/gnostic-pd)
PAGES=(
  "thomas.html dc57c9c8026bebc9229f211d94fc6a19a12ec9de5523db405d8008ff2e234e73 https://www.luminescence-llc.net/gospels/thomas"
  "truth.html 89055e8ae7c91c0fab586da09ad5a9fe435c42f4d23b89335163009835a1d56b https://www.luminescence-llc.net/gospels/truth"
  "philip.html 406d23c366b691ad416819199a735ded48a0baf6f40b5ca5a073b600c551495a https://www.luminescence-llc.net/gospels/philip"
  "john.json 792cedacf98abff3a3c5c07a895554766139111aca8447db6fc3ae22b800bed0 https://othergospels.com/john/zinner.json"
  "archons.html c48b12d80bba2c0c344fda71f20e3826a6b23dfcee876ee60ed33eccb1bcc6f4 https://www.luminescence-llc.net/the-substance-of-the-archons"
  "origin.html 7669e41884fcb25492aff8fc468a776e9d84c3849d82f76b0692ba9c167b8729 https://www.luminescence-llc.net/on-the-origin-of-the-world"
  "thunder.html f664533a4776a0fea4c9ba2064286128b066b18a72d6e69c139b5a8e3a45530d https://www.luminescence-llc.net/thunder-perfect-mind"
  "dialogue.html 854416d63897bac41980a38d32c295c3aa58cd82426f91893e9e1e4b4f2717d1 https://www.luminescence-llc.net/dialogue-of-the-savior"
  "sacred-book.html 19b38f68a79fb3ae451c33ed88b5d0671e097ee07700192efe6cdfe9bc5898c1 https://www.luminescence-llc.net/the-sacred-book-of-the-great-unseen-spirit"
)

cd "$(dirname "$0")/.."
mkdir -p .sources
wiki=.sources/gnostic-wiki
pages=.sources/gnostic-pd

# fetch DIR ROW: download one file into DIR and check its digest.
fetch() {
  local dir=$1 file digest url actual
  read -r file digest url <<<"$2"
  file=${file//%20/ }
  curl -fsSL --proto '=https' --retry 2 -o "$dir/$file" "$url"
  actual=$(sha256sum "$dir/$file" | cut -d' ' -f1)
  if [[ $actual != "$digest" ]]; then
    echo "fetch_gnostic: $url changed (sha256 $actual, expected $digest)." >&2
    echo "Review the new text in $dir/$file, then update its digest here." >&2
    exit 1
  fi
}

rm -rf "$wiki"
mkdir -p "$wiki" "$pages"
for row in "${WIKI[@]}"; do fetch "$wiki" "$row"; done
for row in "${PAGES[@]}"; do fetch "$pages" "$row"; done

bun tools/build_gnostic.ts "$wiki" "$pages" data
