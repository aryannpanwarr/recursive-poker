#!/bin/sh
# Builds dist/all-in.apk with the bare SDK tools (no Gradle): copies the web game into
# assets/www, then aapt2 -> javac -> d8 -> zipalign -> apksigner.
# Signing key: ~/.android/allin.keystore, password in ~/.android/allin.keypass (both kept out of the repo).
set -eu
cd "$(dirname "$0")"
SDK="${ANDROID_HOME:-$HOME/Android/Sdk}"
BT="$SDK/build-tools/36.0.0"
JAR="$SDK/platforms/android-36/android.jar"
KEY="${ALLIN_KEYSTORE:-$HOME/.android/allin.keystore}"
PASSFILE="$HOME/.android/allin.keypass"
[ -f "$PASSFILE" ] || { head -c 24 /dev/urandom | base64 | tr -d '/+=' > "$PASSFILE"; chmod 600 "$PASSFILE"; }
export ALLIN_KEY_PASS="${ALLIN_KEY_PASS:-$(cat "$PASSFILE")}"

rm -rf build && mkdir -p build/classes build/dex build/apk/assets/www ../dist
cp -r ../index.html ../css ../js ../fonts ../icon.svg build/apk/assets/www/
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link ${DEBUG:+--debug-mode} -I "$JAR" --manifest AndroidManifest.xml -o build/base.apk --java build/gen build/res.zip
javac -source 17 -target 17 -nowarn -Xlint:none -classpath "$JAR" -d build/classes \
    $(find src build/gen -name '*.java')
java -cp "$BT/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 26 --lib "$JAR" \
    --output build/dex $(find build/classes -name '*.class')
cp build/base.apk build/unsigned.apk
cp build/dex/classes.dex build/apk/
(cd build/apk && zip -q -r ../unsigned.apk .)
"$BT/zipalign" -f -p 4 build/unsigned.apk build/aligned.apk
[ -f "$KEY" ] || keytool -genkeypair -keystore "$KEY" -storepass "$ALLIN_KEY_PASS" -keypass "$ALLIN_KEY_PASS" \
    -alias allin -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=All In Descent" >/dev/null 2>&1
"$BT/apksigner" sign --ks "$KEY" --ks-pass env:ALLIN_KEY_PASS --out ../dist/recursive-poker.apk build/aligned.apk
ls -la ../dist/recursive-poker.apk
