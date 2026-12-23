#!/usr/bin/env bash
# Starts a synthetic game (chain.cpp) with the crack's loader alone, then behind each built proxy.
# Usage: chain.sh <dllDir> <workDir>
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
dlls="$(cd "$1" && pwd)"
rm -rf "$2"
mkdir -p "$2"
work="$(cd "$2" && pwd)"
MINGW32_BIN="${MINGW32_BIN:-/mingw32/bin}"
MINGW64_BIN="${MINGW64_BIN:-/mingw64/bin}"
failed=0

# expect <label> <wanted exit code> <game folder>
expect() {
  local code=0
  (cd "$3" && ./game.exe) || code=$?
  if [ "$code" = "$2" ]; then echo "PASS $1"; else echo "FAIL $1 (exit $code, wanted $2)"; failed=1; fi
}

for bits in 32 64; do
  bin="$MINGW64_BIN"; suffix=64; link=""
  [ "$bits" = 32 ] && { bin="$MINGW32_BIN"; suffix=""; link="-Wl,-u,___mingw_SEH_error_handler"; }
  export PATH="$bin:$PATH"
  for flavour in r1 r2; do
    wrapped=UPLAY_Init; forwarded=UPLAY_ACH_GetAchievements; loader="uplay_r1_loader$suffix.dll"
    [ "$flavour" = r2 ] && { wrapped=UPC_Uninit; forwarded=UPC_AchievementListGet; loader="upc_r2_loader$suffix.dll"; }
    original="uplay_${flavour}_orig$bits.dll"
    names="-DWRAPPED_NAME=$wrapped -DFORWARDED_NAME=$forwarded"
    build="g++ -O2 -static $names"
    base="$work/$flavour-$bits"
    mkdir -p "$base/parts/ref"
    cd "$base/parts"
    cp "$here/chain.cpp" .
    printf 'EXPORTS\n%s = fake_core.%s\n%s = fake_core.%s\n' "$wrapped" "$wrapped" "$forwarded" "$forwarded" > shim.def
    $build -shared -DROLE_CORE chain.cpp -o fake_core.dll $link
    $build -shared -DROLE_SHIM chain.cpp shim.def -o shim.dll $link
    $build -shared -DROLE_CORE -DREFUSE_RENAME "-DLOADER_NAME=\"$loader\"" chain.cpp -o strict.dll $link
    # Linked under the loader's name: the engine must import that name, not the core's.
    $build -shared -DROLE_CORE chain.cpp -o "ref/$loader" $link
    $build -shared -DROLE_ENGINE chain.cpp "ref/$loader" -o engine.dll $link
    $build -shared -DROLE_ENGINE -DWRAPPED_ONLY chain.cpp "ref/$loader" -o engine-wrapped.dll $link
    $build chain.cpp -o game.exe $link

    echo "=== chain $flavour x$bits ($loader) ==="
    # stage <engine> <original> <alone|proxy> <wanted exit code> <label>
    stage() {
      local game="$base/$1-$2-$3"
      mkdir -p "$game"
      cp game.exe "$game/"
      cp "$1.dll" "$game/engine.dll"
      [ "$2" = shim ] && cp fake_core.dll "$game/"
      if [ "$3" = proxy ]; then
        cp "$2.dll" "$game/$original"
        cp "$dlls/uplay_${flavour}_proxy$bits.dll" "$game/$loader"
      else
        cp "$2.dll" "$game/$loader"
      fi
      expect "$5" "$4" "$game"
    }
    stage engine shim alone 0 "relay to the crack's module, no proxy"
    stage engine shim proxy 0 "relay behind the proxy: crack ready before the engine"
    stage engine strict alone 0 "original that checks its name, no proxy"
    # Why uplayProxy.js refuses such a loader (LOADER_REFUSES_RENAME).
    stage engine strict proxy 100 "original that checks its name cannot start behind the proxy"
    stage engine-wrapped shim alone 0 "engine importing only wrapped calls, no proxy"
    # Known limit: with no forwarded import, the original loads at the first Uplay call.
    stage engine-wrapped shim proxy 1 "known limit: crack ready too late for that engine"
  done
done
exit "$failed"
