# The development shell for the build tools and tests.
#
#     nix-shell            # enter; everything below assumes you are inside
#
# The tools are TypeScript run with Bun (`bun tools/<name>.ts`); the unit
# tests are plain Node (`node --test`, or `bun run test`). The Python the
# tools once needed is gone: zstandard became fzstd, fonttools/brotli became
# subset-font (harfbuzz), and rsvg-convert became @resvg/resvg-js — all of
# them npm devDependencies that `bun install` fetches.
#
# python3 is here only for the one-line static server used to smoke-test the
# built site (see below), and curl and unzip for the tools/fetch_*.sh
# scripts, which download the source texts into .sources/.
#
# bun is pinned to 1.4.5, the version bun.lock was written by — the bun in
# this channel is 1.3.13, which rewrites the lockfile in an older format on
# every install. The official binary is what `npm i -g bun` ships, so it runs
# here the same way.
{ pkgs ? import <nixpkgs> {} }:

let
  bun = pkgs.runCommand "bun-1.4.5"
    {
      nativeBuildInputs = [ pkgs.unzip ];
      src = pkgs.fetchurl {
        url = "https://github.com/oven-sh/bun/releases/download/bun-v1.4.5/bun-linux-x64.zip";
        hash = "sha256-lFWbO1KJlaSUUvnyQEzsdPLv19BuCgAKjNIUsCw2Zus=";
      };
    }
    ''
      mkdir -p $out/bin
      unzip -j $src 'bun-linux-x64/bun' -d $out/bin
    '';
in
pkgs.mkShell {
  packages = with pkgs; [
    bun          # runs the build tools: bun tools/build_web.ts …
    nodejs_24    # runs the unit tests: node --test
    curl
    unzip
    git
    python3      # python3 -m http.server -d dist 8080, for a local smoke test
  ];

  shellHook = ''
    echo "constantine: bun $(bun --version), node $(node --version)"
    echo "  bun run build   # build the site to dist/"
    echo "  bun run check   # validate data/*.json"
    echo "  bun run test    # node --test"
  '';
}
