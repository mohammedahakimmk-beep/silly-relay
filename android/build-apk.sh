#!/bin/sh
set -eu

android_dir=$(CDPATH='' cd -- "$(dirname -- "$0")" && pwd)
sdk=${ANDROID_SDK_ROOT:-${ANDROID_HOME:-"$HOME/Library/Android/sdk"}}
platform="$sdk/platforms/android-35/android.jar"
tools="$sdk/build-tools/${SILLY_RELAY_BUILD_TOOLS:-35.0.0}"
bundle=${SILLY_RELAY_WEB_BUNDLE:-"$android_dir/../docs/play"}
output=${1:-"$android_dir/Silly-Relay.apk"}

if [ ! -f "$platform" ] || [ ! -x "$tools/apksigner" ] || [ ! -x "$tools/d8" ]; then
    printf '%s\n' 'Install Android SDK Platform 35 and Build Tools 35.0.0, or set ANDROID_SDK_ROOT.' >&2
    exit 1
fi
for asset in index.html game.css game.js; do
    if [ ! -f "$bundle/$asset" ]; then
        printf 'Missing bundled game file %s/%s\n' "$bundle" "$asset" >&2
        exit 1
    fi
done

signing_dir=${SILLY_RELAY_SIGNING_DIR:-"$android_dir/../../silly-relay-signing"}
keystore=${SILLY_RELAY_KEYSTORE:-"$signing_dir/release.p12"}
password_file=${SILLY_RELAY_PASSWORD_FILE:-"$signing_dir/key-password"}
key_alias=${SILLY_RELAY_KEY_ALIAS:-silly-relay}
umask 077
if [ ! -f "$keystore" ] && [ ! -f "$password_file" ]; then
    if [ -n "${SILLY_RELAY_KEYSTORE:-}" ] || [ -n "${SILLY_RELAY_PASSWORD_FILE:-}" ]; then
        printf '%s\n' 'The supplied keystore and password file must already exist.' >&2
        exit 1
    fi
    mkdir -p "$signing_dir"
    openssl rand -hex 24 > "$password_file"
    keytool -genkeypair -noprompt -storetype PKCS12         -keystore "$keystore" -storepass:file "$password_file"         -alias "$key_alias" -keyalg RSA -keysize 3072 -validity 10000         -dname 'CN=Silly Relay App Signing' > /dev/null
fi
if [ ! -f "$keystore" ] || [ ! -f "$password_file" ]; then
    printf '%s\n' 'The project signing keystore and password file are both required.' >&2
    exit 1
fi

mkdir -p "$android_dir/.build"
build_dir=$(mktemp -d "$android_dir/.build/apk.XXXXXXXX")
trap 'rm -rf -- "$build_dir"' EXIT
mkdir -p "$build_dir/assets/play" "$build_dir/classes" "$build_dir/dex" "$build_dir/generated"
cp -R "$bundle/." "$build_dir/assets/play/"
"$tools/aapt2" compile --dir "$android_dir/res" -o "$build_dir/resources.zip"
"$tools/aapt2" link -I "$platform" --manifest "$android_dir/AndroidManifest.xml"     -A "$build_dir/assets" --java "$build_dir/generated" -o "$build_dir/unsigned.apk"     "$build_dir/resources.zip"
javac --release 8 -encoding UTF-8 -classpath "$platform" -d "$build_dir/classes"     "$android_dir/src/io/github/mohammedahakimmk/sillyrelay/MainActivity.java"     "$build_dir/generated/io/github/mohammedahakimmk/sillyrelay/R.java"
jar cf "$build_dir/classes.jar" -C "$build_dir/classes" .
"$tools/d8" --release --lib "$platform" --min-api 26 --output "$build_dir/dex" "$build_dir/classes.jar"
zip -jq "$build_dir/unsigned.apk" "$build_dir/dex/classes.dex"
"$tools/zipalign" -f 4 "$build_dir/unsigned.apk" "$build_dir/aligned.apk"
"$tools/apksigner" sign --ks "$keystore" --ks-key-alias "$key_alias"     --ks-pass "file:$password_file" --v4-signing-enabled false     --out "$build_dir/Silly-Relay.apk" "$build_dir/aligned.apk"
"$tools/apksigner" verify "$build_dir/Silly-Relay.apk"
mkdir -p "$(dirname -- "$output")"
cp "$build_dir/Silly-Relay.apk" "$output"
chmod 644 "$output"
printf 'Built %s\n' "$output"
