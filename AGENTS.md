## Repo hygiene

Keep skill scratch output (`.superpowers/`, `pr-body*.md`, review diffs, and puppet helper scripts like `tests/tdd-proof-runner.ps1`) out of commits.

## Testing

When you rewrite a test to satisfy `testing-library/no-node-access` or a similar lint rule, keep every original assertion. Scope queries with `within(parent)` instead of switching to a global `screen` query or dropping a parent, class, or attachment check.

## React hooks

When `react-hooks/exhaustive-deps` asks for an object, depend on the fields the hook reads, not the object: destructure them (`const { top, height } = layout`) and list those fields. Only list the whole object when it is memoized or the hook really reads all of it.

## Merging

Before merging a PR, make sure its branch contains the latest `dev`: merge `origin/dev` into the branch (never rebase or force push), rerun local CI and wait for remote CI on that head, then merge. If your PR changes the signature of a shared function, list the open PRs that call it in the PR body so they update their calls after you merge.