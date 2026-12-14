# Silly Relay for Android

The Android app bundles the same game as the web version and starts directly in the game. Play, player names, and favorites stay on the device and work offline.

The app checks the latest public Silly Relay release on GitHub when it opens or returns to the foreground. Checks have a cooldown and never interrupt a game. **Check for updates** in the lobby checks on demand. If a newer release includes the official APK, the app offers a download that opens in the browser. Android handles installation when you open the downloaded APK. The app uses the normal internet permission for update checks. It sends no game entries, player names, or favorites.

Build with JDK 17, the Android SDK Platform 35, Android Build Tools 35.0.0, OpenSSL, and `zip`.

```sh
ANDROID_SDK_ROOT=/path/to/android/sdk ./android/build-apk.sh
```

The signed APK is written to `android/Silly-Relay.apk` by default. Pass an output path after the script name to choose another destination. The minimum version is Android 8.0 (API 26).

On the first build, the script creates a project signing key and a random password in a private sibling directory outside the repository. Keep both files for APK updates. Point `SILLY_RELAY_SIGNING_DIR` to a dedicated directory, or set `SILLY_RELAY_KEYSTORE`, `SILLY_RELAY_PASSWORD_FILE`, and `SILLY_RELAY_KEY_ALIAS` to sign with an existing key. Keep private signing files out of Git.
