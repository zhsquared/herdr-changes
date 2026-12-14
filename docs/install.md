# Install

You need the Herdr app running, Node 18 or newer, and git. In this repo's folder:

```
node scripts/install.mjs
```

(`npm run install-herdr` runs the same.) It:

1. Clones Herdr's Changes panel to `my-changes` (`herdr-app do mod.clone`), unless an up-to-date copy is there.
2. Copies `changes-panel/steps.js` and `changes-panel/source-control.js` into the copy.
3. Edits the copy's `main.js` in ten places, each between markers that must appear exactly once. If Herdr's own panel changed, the install stops and leaves the panel as it was. `herdr-app check` then loads the copy, and a broken copy is removed.
4. Points the Changes panel of the layout on screen at the copy. A shipped layout (`main`, `terminals`, `win98`) is first cloned to `my-<name>`.

Run it again after a Herdr update or a `git pull` here.

## Test

```
npm test
```

Unit tests of the git side, and tests that run each button's git commands in temporary repos, with a publish and a sync through a local remote.

## Remove

Point the layout back at Herdr's panel (here the layout `my-main`), then delete the copy:

```
sed -i 's/"mod": "my-changes"/"mod": "changes"/' ~/.config/herdr-app/layouts/my-main.json
rm -r ~/.config/herdr-app/mods/my-changes
```
