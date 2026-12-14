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
