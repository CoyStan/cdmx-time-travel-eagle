#!/bin/sh
# One CPU-only command line tool built against the owner's local library.
# Never start Blender or any graphics window. No download or installation.
set -eu
case "$1" in rays|citylight|compass|reduce) ;; *) exit 2;; esac
lib=${LIGHTING_LIB:-/Applications/Blender.app/Contents/Resources/lib}
if [ -d /Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk ]; then export SDKROOT=/Applications/Xcode.app/Contents/Developer/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk; fi
target=output/focus/run/transport
mkdir -p "$target"
"${CXX:-clang++}" -std=c++20 -O3 -ffp-contract=fast -Wall -Wextra -pthread -L"$lib" -Wl,-rpath,"$lib" scripts/lights/"$1".cpp -lembree4 -o "$target"/"$1"
