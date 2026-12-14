# Silly Relay

A pass-and-play party game for 3–12 people sharing one device. A writer is drawn separately for **Name**, **Doing**, and **Where**, so the same person can be picked again. Each writer sees just their prompt and their own entry. Everyone sees the sentence at the end.

[Play in your browser](https://mohammedahakimmk-beep.github.io/silly-relay/) · [Download the Android APK](https://github.com/mohammedahakimmk-beep/silly-relay/releases/latest/download/Silly-Relay.apk)

## Play

1. Add the players' names and start a round.
2. Pass the device to whoever is drawn. Each person opens their private card and locks in an answer. **Name** and **Where** take one word each. **Doing** takes a short action or one sentence.
3. Reveal the completed sentence together and save your favorites.

For example, **Timmy**, **pooped**, and **school** become “Timmy pooped at school.”

Favorites stay in local storage on the same browser or in the Android app. Game answers are never sent to a server. The Android game and favorites work offline. When the app is online, it checks GitHub for new versions.

## Develop

- `docs/` is the GitHub Pages site. Serve it locally with `python3 -m http.server 8000 --directory docs`.
- `docs/play/` is the game shared by the browser and Android versions.
- [Android build instructions](android/README.md) explain how to package the shared game.

### Release a new version

Keep the Android manifest version, the version and asset query strings in `docs/play/index.html`, and `docs/play/version.json` in sync. Build with the same Android signing key and publish a stable GitHub release tagged `vMAJOR.MINOR.PATCH` with an asset named `Silly-Relay.apk`. The Android updater reads that release, and the browser checks the version served by GitHub Pages.
