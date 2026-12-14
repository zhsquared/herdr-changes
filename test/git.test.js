import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  branchInfo, commitSteps, discardSteps, entries, stageAllSteps, stageSteps, syncSteps, unstageAllSteps, unstageSteps,
} from '../changes-panel/steps.js';

// A repo in a temporary folder, with its own identity so commits don't depend on the machine's.
function repo(t, dir = mkdtempSync(join(tmpdir(), 'herdr-changes-'))) {
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args], { cwd: dir, encoding: 'utf8' });
  if (!existsSync(join(dir, '.git'))) git('init', '-q', '-b', 'main');
  const rows = () => entries(git('status', '--porcelain=v1', '-z', '--no-renames', '--untracked-files=all').split('\0').filter(Boolean));
  return {
    dir, git, rows,
    seen: () => rows().map((r) => `${r.group} ${r.status} ${r.file}`),
    row: (group, file) => rows().find((r) => r.group === group && r.file === file),
    run: (commands) => commands.forEach((args) => git(...args)),
    write: (name, text) => writeFileSync(join(dir, name), text),
    read: (name) => readFileSync(join(dir, name), 'utf8'),
    // What the panel reads for the branch, with a failing command read as empty.
    branch: () => {
      const out = (...args) => { try { return git(...args); } catch { return ''; } };
      return branchInfo({
        name: out('branch', '--show-current'), upstream: out('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}'),
        counts: out('rev-list', '--left-right', '--count', 'HEAD...@{u}'), remotes: out('remote'), rebase: out('config', '--get', 'pull.rebase'),
      });
    },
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

test('commit takes only the staged files when some are staged, else everything', (t) => {
  const r = repo(t);
  r.write('a.txt', 'a\n');
  r.write('b.txt', 'b\n');
  r.run(stageSteps(r.row('changes', 'a.txt')));
  r.run(commitSteps(r.rows(), 'only a'));
  assert.deepEqual(r.seen(), ['changes U b.txt']);
  r.run(commitSteps(r.rows(), 'the rest'));
  assert.deepEqual(r.seen(), []);
  assert.equal(r.git('log', '--format=%s').trim(), 'the rest\nonly a');
});

test('publish sets the upstream; sync merges diverged work and pushes it', (t) => {
  const remote = mkdtempSync(join(tmpdir(), 'herdr-changes-remote-'));
  t.after(() => rmSync(remote, { recursive: true, force: true }));
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  const r = repo(t);
  r.git('remote', 'add', 'origin', remote);
  r.write('a.txt', 'a\n');
  r.run(commitSteps(r.rows(), 'first'));
  assert.equal(r.branch().upstream, null);
  r.run(syncSteps(r.branch()));
  assert.deepEqual([r.branch().upstream, r.branch().ahead, r.branch().behind], ['origin/main', 0, 0]);

  const otherDir = mkdtempSync(join(tmpdir(), 'herdr-changes-other-'));
  execFileSync('git', ['clone', '-q', remote, otherDir]);
  const other = repo(t, otherDir);
  other.write('b.txt', 'b\n');
  other.run(commitSteps(other.rows(), 'from elsewhere'));
  other.git('push', '-q');

  r.write('c.txt', 'c\n');
  r.run(commitSteps(r.rows(), 'local'));
  r.git('fetch', '-q');
  assert.deepEqual([r.branch().ahead, r.branch().behind], [1, 1]);
  r.run(syncSteps(r.branch()));
  r.git('fetch', '-q');
  assert.deepEqual([r.branch().ahead, r.branch().behind], [0, 0]);
  assert.equal(r.read('b.txt'), 'b\n');
  assert.match(execFileSync('git', ['log', '--format=%s', 'main'], { cwd: remote, encoding: 'utf8' }), /local[\s\S]*from elsewhere|from elsewhere[\s\S]*local/);
});
