# AGENTS.md

Guidance for AI coding agents working in this repo.

---

## cocoindex-code MCP

Semantic code search over this repo. Use it to find relevant code instead of grepping blindly or loading whole files.

### `search` tool

```
search(
    query: str,               # natural language or code snippet
    limit: int = 10,          # 1–100
    offset: int = 0,          # pagination
    refresh_index: bool = True  # set False for fast consecutive queries
)
```

Returns: file path, language, code chunk, line range, similarity score.

### When to use it

- Searching for code by meaning or description rather than exact text
- Exploring unfamiliar parts of the codebase
- Looking for implementations without knowing exact names
- Finding similar code patterns or related functionality

---

## Coding Rules

### Naming

- Prefer short, meaningful tokens: `ws`, `db`, `cfg`, `buf`, `ctx`, `err`, `n`, `ok`, `fn`.
- One-letter names are fine for tiny scopes (`i`, `j`, loop vars). Never for globals.
- No camel-creations like `userConnectionManager` — break it up or rename the concept.
- If a name needs a comment to explain it, rename it instead.

### Functions and structure

- A function called exactly once is probably a comment in disguise — inline it and delete it.
- Don't wrap standard-library calls unless they add real clarity or safety.
- Flat code over nested pyramids. The happy path hugs the left margin.
- Keep related lines touching; blank lines separate ideas, not statements.

### Comments

- Say _why_, not _what_. If the what isn't obvious, the rename comes first.
- Delete stale comments. Wrong docs are worse than none.
- A one-line comment is fine for subtle allocation choices (stack vs heap) or non-obvious invariants.

### Errors

- Handle errors right where they occur. Don't bubble just to say you did.
- If something genuinely can't happen, `panic` with a clear message — not a seven-layer wrapper.

### Imports and dependencies

- Import only what you use.
- If you need one method from a package, consider vendoring that slice instead.

### Memory and performance

- Allocate on the stack when you can; note it briefly if the choice is non-obvious.
- Measure before micro-optimizing. But don't pessimize by default — don't pick the obviously slower path.

### Data

- Never create mock or placeholder data in code. Assume real data will be provided.
