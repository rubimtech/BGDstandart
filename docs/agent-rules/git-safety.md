# Git Safety and Preservation of User Work

Normative rules for git operations. Universal invariants and links to other rules are in [AGENTS.md](../../AGENTS.md).

Git operations are part of the safety boundary. A clean-looking branch is not permission to discard work.

Before any sync, checkout, rebase, merge, reset, clean, cherry-pick or push:
1. Record `git status --short --branch`, current branch, `HEAD`, upstream and recent log.
2. Inspect staged, unstaged and untracked changes; identify their owner and purpose. Treat unknown changes as user work.
3. Record a recoverable baseline (commit SHA and, when needed, a separate backup branch/worktree or patch outside the working tree) before changing refs.
4. Fetch first; compare local and remote refs and inspect the exact diff. Never use `git pull` as a blind synchronization step.

**Prohibited without explicit owner approval:** `git reset --hard`, `git clean -fd/-fdx`, force push, deleting/recreating a branch, checkout/restore that overwrites local changes, dropping commits, deleting untracked files, or rewriting shared history. Do not stash and later drop a stash unless its contents have been inspected and safely restored. Do not resolve a conflict by choosing one side wholesale without reviewing the affected content.

Preferred workflow: dedicated branch/worktree from a recorded baseline; small commits; explicit diff review; fast-forward or normal merge only after confirming no user changes are lost. If local and remote histories diverge or uncommitted changes exist, stop and ask/prepare a safe integration plan rather than resetting. After sync, verify the expected files and compare the resulting diff with the recorded baseline.

If an operation unexpectedly removes or changes work, stop immediately. Do not run further cleanup/sync. Preserve the current state, inspect reflog/editor backups/patches and report exactly what is recoverable. A reset is never a substitute for understanding the repository state.
