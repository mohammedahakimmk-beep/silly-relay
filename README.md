# Silly Relay

A pass-and-play party game for 3–12 people sharing one device. A writer is drawn separately for **Who**, **Doing what**, and **Where**, so the same person can be picked again. Each writer sees just their prompt and their own entry. Everyone sees the sentence at the end.

[Play in your browser](https://mohammedahakimmk-beep.github.io/silly-relay/) · [Download the Android APK](https://github.com/mohammedahakimmk-beep/silly-relay/releases/latest/download/Silly-Relay.apk)

## Play

1. Add the players' names and start a round.
2. Pass the device to whoever is drawn. That person opens the private card, types an answer, and locks it in.
3. Reveal the completed sentence together and save your favorites.

Favorites stay in local storage on the same browser or in the Android app. Game answers are never sent to a server. The Android app bundles the game and can be played offline.

## Develop

- `docs/` is the GitHub Pages site. Serve it locally with `python3 -m http.server 8000 --directory docs`.
- `docs/play/` is the game shared by the browser and Android versions.
- [Android build instructions](android/README.md) explain how to package the shared game.
