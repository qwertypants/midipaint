#!/bin/sh
set -eu
cd "$(dirname "$0")/engine"
if [ -z "${BLOOD_WASM_LD:-}" ] && ! command -v wasm-ld >/dev/null && command -v rustc >/dev/null; then
    linker="$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/gcc-ld/wasm-ld"
    if [ -x "$linker" ]; then export BLOOD_WASM_LD="$linker"; fi
fi
blood test
blood check
blood lint
blood build tidal --target wasm32-unknown-unknown --emit cdylib --release -o ../tidal.wasm
chmod 644 ../tidal.wasm
