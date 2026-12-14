# Silly Relay for Android

The Android app bundles the same game as the web version and uses the phone’s WebView. It starts directly in the game and requires no network permission. Favorites stay in the app’s local storage.

Build with JDK 17, the Android SDK Platform 35, Android Build Tools 35.0.0, OpenSSL, and `zip`.

```sh
ANDROID_SDK_ROOT=/path/to/android/sdk ./android/build-apk.sh
```

The signed APK is written to `android/Silly-Relay.apk` by default. Pass an output path after the script name to choose another destination. The minimum version is Android 8.0 (API 26).

On the first build, the script creates a project signing key and a random password in a private sibling directory outside the repository. Keep both files for APK updates. Point `SILLY_RELAY_SIGNING_DIR` to a dedicated directory, or set `SILLY_RELAY_KEYSTORE`, `SILLY_RELAY_PASSWORD_FILE`, and `SILLY_RELAY_KEY_ALIAS` to sign with an existing key. Keep private signing files out of Git.
