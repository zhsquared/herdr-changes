// Herdr replaces its own mods and layouts on every start, so the Changes panel gets VS Code's Source
// Control through a copy (my-changes): the shipped mod cloned, two modules beside it, a few edits to its
// main.js, and the layout on screen, or a personal copy of it, pointed at the copy.
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const home = process.env.HERDR_APP_HOME ?? join(homedir(), '.config', 'herdr-app');
const COPY = 'my-changes';
const SHIPPED_LAYOUTS = ['main', 'terminals', 'win98'];
const MODULES = ['steps.js', 'source-control.js'];
// Each edit replaces one exact text (`from`), or the text from `start` up to `end`; each marker must
// appear exactly once, so a Herdr update that moved the code stops the install.
const EDITS = [
  {
    from: 'import { spaces, panes, focused, exec, readTextFile, watchFolder, theme, settings, window, props } from "herdr";',
    to: 'import { spaces, panes, focused, exec, readTextFile, watchFolder, theme, settings, window, props } from "herdr";\n' +
      'import { scm } from "./source-control.js";',
  },
  { start: '        const stats = {};', end: '        if (!this.current(context)) return;\n        this.root = root;',
    to: '        const files = await scm.files(shown, git), branch = await scm.branch(git);\n' },
  { from: 'this.hasHead = hasHead; this.files = files;', to: 'this.hasHead = hasHead; this.files = files; this.branch = branch;' },
  // Staged new files diff with --cached even before the first commit; only untracked ones are read.
  { from: 'if (file.fresh || (!this.hasHead && file.status === "A")) {', to: 'if (file.fresh) {' },
  { from: 'readTextFile(`${root}/${path}`, { on })', to: 'readTextFile(`${root}/${file.file}`, { on })' },
  { from: '"diff", ...(this.hasHead ? ["HEAD"] : []), "--no-ext-diff", "--no-textconv", "--no-color", "--", path]',
    to: '...scm.diffArgs(file)]' },
  { from: '.max_h(this.files.length * 28 + 12)', to: '.max_h(scm.listHeight(this))' },
  { start: '.children(this.files.map((f) => {', end: '.when(!this.files.length,', to: '.children(scm.list(this, t, cx))' },
  { from: 'for (const args of [["add", "-A"], ["commit", "-m", message]]) {', to: 'for (const args of scm.commitSteps(this, message)) {' },
  { from: '.child(div().flex_1()).child(div().text_size(11).text_color(t.ansi2)',
    to: '.child(div().flex_1()).child(scm.header(this, t, cx)).child(div().text_size(11).text_color(t.ansi2)' },
];

const herdr = (...args) => execFileSync('herdr-app', args, { encoding: 'utf8' });

function* nodes(node) {
  if (!node || typeof node !== 'object') return;
  yield node;
  for (const value of Object.values(node)) yield* nodes(value);
}

function apply(code, edit) {
  const once = (text) => code.split(text).length === 2;
  for (const marker of edit.from !== undefined ? [edit.from] : [edit.start, edit.end]) {
    if (!once(marker)) throw new Error(`Herdr's Changes panel changed: its main.js doesn't have exactly one\n  ${marker}`);
  }
  if (edit.from !== undefined) return code.replace(edit.from, () => edit.to);
  const start = code.indexOf(edit.start), end = code.indexOf(edit.end);
  if (end < start) throw new Error(`Herdr's Changes panel changed: ${edit.end} comes before ${edit.start}`);
  return code.slice(0, start) + edit.to + code.slice(end);
}

function installCopy() {
  const copy = join(home, 'mods', COPY), main = join(copy, 'main.js');
  // Edits go into a fresh clone only, so a copy made with other edits is cloned again.
  const stale = existsSync(main) && !EDITS.every(({ to }) => readFileSync(main, 'utf8').includes(to));
  if (stale) rmSync(copy, { recursive: true, force: true });
  const fresh = !existsSync(copy);
  if (fresh) herdr('do', 'mod.clone', JSON.stringify({ name: 'changes', as: COPY }));
  // The modules go in before the edited main.js, which imports them.
  for (const file of MODULES) copyFileSync(join('changes-panel', file), join(copy, file));
  if (fresh) {
    try {
      writeFileSync(main, EDITS.reduce(apply, readFileSync(main, 'utf8')));
      herdr('check', copy);
    } catch (e) {
      // An unedited or broken copy would be kept by every later install, so it goes.
      rmSync(copy, { recursive: true, force: true });
      throw e;
    }
  }
}

function pointLayout() {
  let name = JSON.parse(herdr('status')).layout;
  if (SHIPPED_LAYOUTS.includes(name)) {
    const mine = `my-${name}`;
    // Cloning also switches the window to the copy.
    if (!existsSync(join(home, 'layouts', `${mine}.json`))) herdr('do', 'layout.clone', JSON.stringify({ name, as: mine }));
    name = mine;
  }
  const file = join(home, 'layouts', `${name}.json`);
  const layout = JSON.parse(readFileSync(file, 'utf8'));
  let found = 0;
  for (const node of nodes(layout)) {
    if (node.mod === 'changes' || node.mod === COPY) {
      node.mod = COPY;
      found++;
    }
  }
  if (!found) {
    console.warn(`${file} has no Changes panel to point at ${COPY}.`);
    return;
  }
  writeFileSync(file, `${JSON.stringify(layout, null, 2)}\n`);
  console.log(`The Changes panel in ${file} works like VS Code's Source Control.`);
}

try {
  installCopy();
  pointLayout();
} catch (e) {
  console.error(`The Changes panel was left as it was: ${e.message}`);
  console.error('Start Herdr if it is not running, then run the install again.');
  process.exitCode = 1;
}
