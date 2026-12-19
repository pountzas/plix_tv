## Testing

When you rewrite a test to satisfy `testing-library/no-node-access` or a similar lint rule, keep every original assertion. Scope queries with `within(parent)` instead of switching to a global `screen` query or dropping a parent, class, or attachment check.

## React hooks

When `react-hooks/exhaustive-deps` asks for an object, depend on the fields the hook reads, not the object: destructure them (`const { top, height } = layout`) and list those fields. Only list the whole object when it is memoized or the hook really reads all of it.