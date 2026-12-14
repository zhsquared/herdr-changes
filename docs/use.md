# Use

The Changes panel shows the repository of the terminal you're in, or of the space's folder.

## The groups

- **Staged Changes:** what the next commit takes. **−** on a row unstages it; **−** on the title unstages everything.
- **Changes:** the rest. **+** stages a row and **↶** discards its changes; **+** on the title stages everything.
- A file staged in part shows in both groups. A click on a row shows that group's diff: staged against the last commit, unstaged against the staged version.
- The letters are VS Code's: **U** untracked, **A** added, **M** modified, **D** deleted, **!** a merge conflict, which has only **+**: stage it once it's resolved.

Discarding asks first: **↶** turns into **Discard?** for three seconds, and a second click discards. Discarding an untracked file deletes it.

## Commit

Type a message and press Enter, or click **Commit**. It commits the staged files, or everything when nothing is staged.

## Sync

Beside the branch's name:

- **↓2 ↑1** counts the commits to pull and to push, as of the last fetch. A click pulls, then pushes. With no `pull.rebase` setting the pull merges diverged work; with one, git follows it.
- **Publish** means the branch has no upstream yet. A click pushes it to `origin`, or the only remote, and sets the upstream.

A failure shows git's own message under the list.

## The same from a terminal

| Click | Command |
|---|---|
| **+** | `git add -- <file>` |
| **+** on the title | `git add -A` |
| **−** | `git restore --staged -- <file>` |
| **−** on the title | `git restore --staged -- .` |
| **↶**, twice | `git restore -- <file>`; for an untracked file, `git clean -f -- <file>` |
| **Commit** | `git commit -m "<message>"`; with nothing staged, `git add -A` first |
| **↓ ↑** | `git pull --no-edit --no-rebase`, then `git push` |
| **Publish** | `git push -u origin HEAD` |
