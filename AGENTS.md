## Rust async

Do not enable `reqwest/blocking` or call blocking HTTP clients inside async Tokio crates; make network source traits async or wrap sync calls in `tokio::task::spawn_blocking`.

## Repo hygiene

Keep skill scratch output (`.superpowers/`, `pr-body*.md`, review diffs, and puppet helper scripts like `tests/tdd-proof-runner.ps1`) out of commits.

## Lifecycle and persistence

Persist a setting or mark an item as opened only after the guard check and the operation that applies it succeed. Reject restart or retry commands while a process is already in a `Starting` phase, and clean up or detach listeners and remote controllers when exiting playback during loading.

## Optional fetches

Load optional sections (badges, watch providers, versions, device lists) in their own effect or task with separate error handling. Never place an optional call inside the primary screen load's `try` block or `Promise.all`. Add a test where the optional call throws and the primary screen still renders.

## Partial refreshes and regression tests

When a multi-source refresh continues past per-source errors, delete cached rows only for sources that are no longer enabled or that succeeded. Never run a table-wide `DELETE` for sources that failed to fetch, and never rewrite an existing data-preservation regression test to assert the wiped state.

## Testing

When you rewrite a test to satisfy `testing-library/no-node-access` or a similar lint rule, keep every original assertion. Scope queries with `within(parent)` instead of switching to a global `screen` query or dropping a parent, class, or attachment check.

## React hooks

When `react-hooks/exhaustive-deps` asks for an object, depend on the fields the hook reads, not the object: destructure them (`const { top, height } = layout`) and list those fields. Only list the whole object when it is memoized or the hook really reads all of it.

## Merging

Before merging a PR, make sure its branch contains the latest `dev`: merge `origin/dev` into the branch (never rebase or force push), rerun local CI and wait for remote CI on that head, then merge. If your PR changes the signature of a shared function, list the open PRs that call it in the PR body so they update their calls after you merge.