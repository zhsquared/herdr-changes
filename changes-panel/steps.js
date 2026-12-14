// The git side of Source Control in Herdr's Changes panel. It imports nothing from Herdr, so Node tests it.

// VS Code's letters for git's status codes; a type change reads as modified.
const letter = (code) => (code === "A" ? "A" : code === "D" ? "D" : "M");

// `git status --porcelain=v1` entries ("XY path") as VS Code's two groups. X is the index's status and
// Y the worktree's, so a file staged in part has both and shows in both groups. `path` is the row's id,
// which the panel selects by; `file` is the file's path.
export function entries(shown) {
  const staged = [], changes = [];
  for (const entry of shown) {
    const x = entry[0], y = entry[1], file = entry.slice(3);
    if (x === "?" && y === "?") changes.push({ file, status: "U", fresh: true });
    else if (x === "U" || y === "U" || (x === y && (x === "A" || x === "D"))) changes.push({ file, status: "!" });
    else {
      if (x !== " ") staged.push({ file, status: letter(x) });
      if (y !== " ") changes.push({ file, status: letter(y) });
    }
  }
  const tag = (group) => (row) => ({ fresh: false, add: 0, del: 0, ...row, group, path: `${group}:${row.file}` });
  return [...staged.map(tag("staged")), ...changes.map(tag("changes"))];
}

// `git diff --numstat -z --no-renames` output, by file.
export function numstat(text) {
  const stats = {};
  for (const entry of text.split("\0")) {
    const [add, del, ...parts] = entry.split("\t");
    if (parts.length) stats[parts.join("\t")] = { add: Number(add) || 0, del: Number(del) || 0, binary: add === "-" };
  }
  return stats;
}

// A row's diff: staged against the last commit, unstaged against the staged version.
export const diffArgs = (row) =>
  ["diff", ...(row.group === "staged" ? ["--cached"] : []), "--no-ext-diff", "--no-textconv", "--no-color", "--", row.file];

// The git commands behind the buttons. Before the first commit there is no HEAD for restore to take
// the staged version from, so unstaging removes the file from the index instead.
export const stageSteps = (row) => [["add", "--", row.file]];
export const stageAllSteps = () => [["add", "-A"]];
export const unstageSteps = (row, hasHead) =>
  [hasHead ? ["restore", "--staged", "--", row.file] : ["rm", "-q", "--cached", "--", row.file]];
export const unstageAllSteps = (hasHead) =>
  [hasHead ? ["restore", "--staged", "--", "."] : ["rm", "-r", "-q", "--cached", "--", "."]];
// An untracked file has no other version, so discarding deletes it, as VS Code does after its warning.
export const discardSteps = (row) => [row.fresh ? ["clean", "-f", "-q", "--", row.file] : ["restore", "--", row.file]];

// VS Code commits the staged files; with nothing staged, it stages everything first.
export const commitSteps = (rows, message) =>
  rows.some((r) => r.group === "staged") ? [["commit", "-m", message]] : [["add", "-A"], ["commit", "-m", message]];

// The branch from `git branch --show-current` (empty when detached), its upstream, `git rev-list
// --left-right --count HEAD...@{u}` (ahead, then behind), `git remote`, and `git config pull.rebase`.
export function branchInfo({ name = "", upstream = "", counts = "", remotes = "", rebase = "" }) {
  const [ahead = 0, behind = 0] = counts.trim().split(/\s+/).map((n) => Number(n) || 0);
  const list = remotes.split("\n").map((s) => s.trim()).filter(Boolean);
  return {
    name: name.trim() || null, upstream: upstream.trim() || null, ahead, behind,
    remote: list.includes("origin") ? "origin" : list[0] ?? null, rebase: rebase.trim() || null,
  };
}

// Sync pulls, then pushes; a branch with no upstream is published to its remote instead. Git refuses to
// pull diverged branches without a pull.rebase setting, so with none set the pull merges, as `git pull`
// once did; --no-edit keeps the merge from waiting on an editor the panel can't show.
export function syncSteps(branch) {
  if (!branch?.name) return [];
  if (branch.upstream) return [["pull", "--no-edit", ...(branch.rebase ? [] : ["--no-rebase"])], ["push"]];
  return branch.remote ? [["push", "-u", branch.remote, "HEAD"]] : [];
}
