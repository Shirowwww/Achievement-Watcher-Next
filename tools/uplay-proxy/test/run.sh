#!/usr/bin/env bash
# Runs the harness against the four built proxies: each one is placed under a game loader name in a
# scratch game folder, in front of fake_orig.cpp, with <ini> beside it (default: sample.ini).
# Usage: run.sh <dllDir> <workDir> [ini] [steamAppId]
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
dlls="$(cd "$1" && pwd)"
work="$2"
ini="${3:-$here/sample.ini}"
appid="${4:-4242420}"
MINGW32_BIN="${MINGW32_BIN:-/mingw32/bin}"
MINGW64_BIN="${MINGW64_BIN:-/mingw64/bin}"
rm -rf "$work"
mkdir -p "$work"
work="$(cd "$work" && pwd)"
failed=0

winpath() { if command -v cygpath > /dev/null; then cygpath -w "$1"; else printf '%s' "$1"; fi; }

for bits in 32 64; do
  gpp="$MINGW64_BIN/g++"
  [ "$bits" = 32 ] && gpp="$MINGW32_BIN/g++"
  suffix=""
  [ "$bits" = 64 ] && suffix=64
  for flavour in r1 r2; do
    define=""
    link=""
    [ "$bits" = 32 ] && link="-Wl,-u,___mingw_SEH_error_handler"
    [ "$flavour" = r2 ] && define="-DFAKE_R2 -DHARNESS_R2"
    # A game may import the upc_ spelling; the proxy works under whichever name the game loads.
    loader="uplay_${flavour}_loader${suffix}.dll"
    [ "$flavour" = r2 ] && loader="upc_r2_loader${suffix}.dll"
    game="$work/$flavour-$bits/game"
    mkdir -p "$game" "$work/$flavour-$bits/roaming" "$work/$flavour-$bits/docs"
    (cd "$here" && PATH="$(dirname "$gpp"):$PATH" "$gpp" -O2 -shared -static $define fake_orig.cpp -o "$game/uplay_${flavour}_orig${bits}.dll" $link)
    (cd "$here" && PATH="$(dirname "$gpp"):$PATH" "$gpp" -O2 -std=c++17 -municode -static $define harness.cpp -o "$work/$flavour-$bits/harness.exe" -lshell32 $link)
    cp "$dlls/uplay_${flavour}_proxy${bits}.dll" "$game/$loader"
    cp "$ini" "$game/uplay_ach_map.ini"
    echo "=== $flavour x$bits ($loader) ==="
    if ! "$work/$flavour-$bits/harness.exe" "$(winpath "$game")" "$(winpath "$work/$flavour-$bits/roaming")" "$(winpath "$work/$flavour-$bits/docs")" "$appid" "$loader"; then
      failed=1
    fi
    if [ -f "$game/uplay_ach_debug.log" ]; then
      echo "FAIL debug log written although the ini turns it off"
      failed=1
    fi
  done
done
exit "$failed"
