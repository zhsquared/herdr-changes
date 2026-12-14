import assert from 'node:assert/strict';
import { test } from 'node:test';
import { branchInfo, commitSteps, diffArgs, entries, numstat, syncSteps } from '../changes-panel/steps.js';

test('a file staged in part shows in both groups, staged first', () => {
  const rows = entries(['MM both.txt', ' M work.txt', 'A  new.txt', '?? loose.txt', 'D  gone.txt', 'UU clash.txt']);
  assert.deepEqual(rows.map((r) => [r.group, r.status, r.file]), [
    ['staged', 'M', 'both.txt'], ['staged', 'A', 'new.txt'], ['staged', 'D', 'gone.txt'],
    ['changes', 'M', 'both.txt'], ['changes', 'M', 'work.txt'], ['changes', 'U', 'loose.txt'], ['changes', '!', 'clash.txt'],
  ]);
  assert.equal(new Set(rows.map((r) => r.path)).size, rows.length);
  assert.equal(rows.find((r) => r.file === 'loose.txt').fresh, true);
});

test('both added or both deleted is a conflict, and a type change reads as modified', () => {
  assert.deepEqual(entries(['AA a', 'DD d', 'T  link']).map((r) => [r.group, r.status]), [['staged', 'M'], ['changes', '!'], ['changes', '!']]);
});

test('numstat counts lines by file and marks binary files', () => {
  assert.deepEqual(numstat('3\t1\ta.txt\0-\t-\timg.png\0'), {
    'a.txt': { add: 3, del: 1, binary: false },
    'img.png': { add: 0, del: 0, binary: true },
  });
});

test('a staged row diffs the index, an unstaged row the worktree', () => {
  assert.deepEqual(diffArgs({ group: 'staged', file: 'a b.txt' }).slice(0, 2), ['diff', '--cached']);
  assert.equal(diffArgs({ group: 'changes', file: 'a.txt' }).includes('--cached'), false);
  assert.equal(diffArgs({ group: 'changes', file: 'a.txt' }).at(-1), 'a.txt');
});

test('commit takes the staged files, or stages everything when nothing is staged', () => {
  assert.deepEqual(commitSteps([{ group: 'staged' }, { group: 'changes' }], 'm'), [['commit', '-m', 'm']]);
  assert.deepEqual(commitSteps([{ group: 'changes' }], 'm'), [['add', '-A'], ['commit', '-m', 'm']]);
});

test('branch info reads ahead and behind, and prefers origin', () => {
  const b = branchInfo({ name: 'main\n', upstream: 'origin/main\n', counts: '2\t3\n', remotes: 'fork\norigin\n' });
  assert.deepEqual(b, { name: 'main', upstream: 'origin/main', ahead: 2, behind: 3, remote: 'origin', rebase: null });
  assert.equal(branchInfo({ name: 'dev', remotes: 'fork\n' }).remote, 'fork');
});

test('sync pulls and pushes, publishes a branch with no upstream, and leaves git a set pull.rebase', () => {
  assert.deepEqual(syncSteps(branchInfo({ name: 'main', upstream: 'origin/main', remotes: 'origin' })),
    [['pull', '--no-edit', '--no-rebase'], ['push']]);
  assert.deepEqual(syncSteps(branchInfo({ name: 'main', upstream: 'origin/main', remotes: 'origin', rebase: 'true' }))[0],
    ['pull', '--no-edit']);
  assert.deepEqual(syncSteps(branchInfo({ name: 'dev', remotes: 'origin' })), [['push', '-u', 'origin', 'HEAD']]);
  assert.deepEqual(syncSteps(branchInfo({ name: 'dev' })), []);
  assert.deepEqual(syncSteps(branchInfo({ name: '', upstream: '', remotes: 'origin' })), []);
});
