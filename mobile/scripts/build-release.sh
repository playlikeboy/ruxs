#!/usr/bin/env bash
# Builds the signed release APK and/or AAB and copies them to mobile/dist/.
#
#   bash scripts/build-release.sh [apk|aab|all]
#
# Needs: Node 24+, JDK 21, the Android SDK (platform 37, build-tools 37) and the upload
# keystore described in mobile/README.md. Tool locations can be overridden with
# JAVA_HOME, ANDROID_HOME and RUXS_KEYSTORE_PROPERTIES.
set -euo pipefail

what="${1:-all}"
root="$(cd "$(dirname "$0")/.." && pwd)"

if [ -z "${JAVA_HOME:-}" ]; then
  JAVA_HOME="$(ls -d "$HOME"/jdks/jdk-21* 2>/dev/null | sort | tail -1 || true)"
fi
export JAVA_HOME
export ANDROID_HOME="${ANDROID_HOME:-$HOME/android-sdk}"
export RUXS_KEYSTORE_PROPERTIES="${RUXS_KEYSTORE_PROPERTIES:-$HOME/ruxs-android-keys/keystore.properties}"

[ -x "$JAVA_HOME/bin/java" ] || { echo "JDK 21 not found. Set JAVA_HOME." >&2; exit 1; }
[ -d "$ANDROID_HOME/platforms" ] || { echo "Android SDK not found. Set ANDROID_HOME." >&2; exit 1; }
[ -f "$RUXS_KEYSTORE_PROPERTIES" ] || { echo "Signing config not found at $RUXS_KEYSTORE_PROPERTIES (see mobile/README.md)." >&2; exit 1; }

cd "$root"
# Copies www/ and capacitor.config.ts into the Android project.
npx cap sync android

tasks=()
case "$what" in
  apk) tasks=(assembleRelease) ;;
  aab) tasks=(bundleRelease) ;;
  all) tasks=(assembleRelease bundleRelease) ;;
  *) echo "Usage: build-release.sh [apk|aab|all]" >&2; exit 1 ;;
esac

cd "$root/android"
./gradlew --no-daemon "${tasks[@]}"

version="$(sed -n 's/^ *versionName "\(.*\)"/\1/p' app/build.gradle)"
mkdir -p "$root/dist"
out="$root/android/app/build/outputs"
if [ -f "$out/apk/release/app-release.apk" ] && [ "$what" != "aab" ]; then
  cp "$out/apk/release/app-release.apk" "$root/dist/ruxs-$version.apk"
  echo "APK: $root/dist/ruxs-$version.apk"
fi
if [ -f "$out/bundle/release/app-release.aab" ] && [ "$what" != "apk" ]; then
  cp "$out/bundle/release/app-release.aab" "$root/dist/ruxs-$version.aab"
  echo "AAB: $root/dist/ruxs-$version.aab"
fi
