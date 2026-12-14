import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diffArgs, entries, numstat } from '../changes-panel/steps.js';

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
