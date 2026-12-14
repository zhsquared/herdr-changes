import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { discardSteps, entries, stageAllSteps, stageSteps, unstageAllSteps, unstageSteps } from '../changes-panel/steps.js';

// A repo in a temporary folder, with its own identity so commits don't depend on the machine's.
function repo(t) {
  const dir = mkdtempSync(join(tmpdir(), 'herdr-changes-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: dir, encoding: 'utf8' });
  git('init', '-q', '-b', 'main');
  const rows = () => entries(git('status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=all').split('\0').filter(Boolean));
  return {
    dir, git, rows,
    seen: () => rows().map((r) => `${r.group} ${r.status} ${r.file}`),
    row: (group, file) => rows().find((r) => r.group === group && r.file === file),
    run: (commands) => commands.forEach((args) => git(...args)),
    write: (name, text) => writeFileSync(join(dir, name), text),
    read: (name) => readFileSync(join(dir, name), 'utf8'),
  };
}

test('stage, unstage and discard move files between the groups as in VS Code', (t) => {
  const r = repo(t);
  r.write('a.txt', 'one\n');
  r.git('add', '-A');
  r.git('commit', '-q', '-m', 'first');
  r.write('a.txt', 'two\n');
  r.write('new.txt', 'new\n');
  assert.deepEqual(r.seen(), ['changes M a.txt', 'changes U new.txt']);

  r.run(stageSteps(r.row('changes', 'a.txt')));
  r.write('a.txt', 'three\n');
  assert.deepEqual(r.seen(), ['staged M a.txt', 'changes M a.txt', 'changes U new.txt']);

  r.run(unstageSteps(r.row('staged', 'a.txt'), true));
  assert.deepEqual(r.seen(), ['changes M a.txt', 'changes U new.txt']);

  r.run(discardSteps(r.row('changes', 'a.txt')));
  assert.equal(r.read('a.txt'), 'one\n');
  r.run(discardSteps(r.row('changes', 'new.txt')));
  assert.equal(existsSync(join(r.dir, 'new.txt')), false);
  assert.deepEqual(r.seen(), []);

  r.write('b.txt', 'b\n');
  r.run(stageAllSteps());
  assert.deepEqual(r.seen(), ['staged A b.txt']);
  r.run(unstageAllSteps(true));
  assert.deepEqual(r.seen(), ['changes U b.txt']);
});

test('before the first commit, unstaging takes files out of the index', (t) => {
  const r = repo(t);
  r.write('x.txt', 'x\n');
  r.write('y.txt', 'y\n');
  r.run(stageAllSteps());
  assert.deepEqual(r.seen(), ['staged A x.txt', 'staged A y.txt']);
  r.run(unstageSteps(r.row('staged', 'x.txt'), false));
  assert.deepEqual(r.seen(), ['staged A y.txt', 'changes U x.txt']);
  r.run(unstageAllSteps(false));
  assert.deepEqual(r.seen(), ['changes U x.txt', 'changes U y.txt']);
});
