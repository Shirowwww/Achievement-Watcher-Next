#!/usr/bin/env bash
# Builds the four proxy DLLs into <out> (default ./out) and prints their SHA-256. The same commands run
# in .github/workflows/uplay-proxy.yml; MINGW32_BIN and MINGW64_BIN point at MSYS2's mingw32/mingw64 bin.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
out="${1:-$here/out}"
MINGW32_BIN="${MINGW32_BIN:-/mingw32/bin}"
MINGW64_BIN="${MINGW64_BIN:-/mingw64/bin}"
mkdir -p "$out"

# -s, no timestamp and no image base derived from the output path keep the output byte-identical
# between runs of one toolchain version, wherever it is built.
common=(-shared -O2 -s -std=c++17 -Wall -Wextra -static -static-libgcc -static-libstdc++ -Wl,--no-insert-timestamp -Wl,--disable-auto-image-base)
# -u pulls libmingw32's SEH handler in before libmsvcrt asks for it (i686 CRT link order, GCC 16).
x86_link=(-Wl,--enable-stdcall-fixup -Wl,--kill-at -Wl,-u,___mingw_SEH_error_handler)

build() { # <gpp> <flavour> <bits> [extra flags]
  local gpp="$1" flavour="$2" bits="$3"
  shift 3
  (cd "$here/src" && PATH="$(dirname "$gpp"):$PATH" "$gpp" "${common[@]}" "$@" \
    "uplay_${flavour}_proxy.cpp" "uplay_${flavour}_proxy${bits}.def" -o "$out/uplay_${flavour}_proxy${bits}.dll" -lshell32)
}

"$MINGW32_BIN/g++" --version | head -n 1
"$MINGW64_BIN/g++" --version | head -n 1
for flavour in r1 r2; do
  build "$MINGW32_BIN/g++" "$flavour" 32 "${x86_link[@]}"
  build "$MINGW64_BIN/g++" "$flavour" 64
done
(cd "$out" && sha256sum uplay_r1_proxy32.dll uplay_r1_proxy64.dll uplay_r2_proxy32.dll uplay_r2_proxy64.dll | tee SHA256SUMS)
# The release asset: node pack.js "$out" (run separately in the workflow, outside the MSYS2 shell).
