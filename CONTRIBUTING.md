# How we work on this

1. Install GitHub Desktop and clone this repo
2. Press **Pull** before you start so you have the newest code
3. Make a **branch** for your feature
4. Change stuff and then press **Commit** and **Push**
5. Open a **Pull Request**. GitHub runs all tests on it
6. Green means you can press **Merge**. A few minutes later the app finds the new build

What you write in the merge message is what everyone sees under the update.

Never put `apk/key.jks` or a GitHub key in here. The signing key is a secret of this repo called `LIBPASTE_KEY`.

## On your own PC

You need Node 22. `npm install` and `npm run build` make the menu in `dist` and `npm test` tests it.
The code of the menu is in `src` and every button is in `src/mods.ts`. The app is in `apk`.

No cheats. Things that give an advantage only work in private rooms.
