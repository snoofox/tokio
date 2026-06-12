Behavioral guidelines to reduce common LLM coding mistakes. Merge with project-specific instructions as needed.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## Think Before Coding

**Don't assume. Don't hide confusion. Surface tradeoffs.**

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## Simplicity First

**Minimum code that solves the problem. Nothing speculative.**

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## Surgical Changes

**Touch only what you must. Clean up only your own mess.**

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.

## Goal-Driven Execution

**Define success criteria. Loop until verified.**

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan:

```
1. [Step] → verify: [check]
2. [Step] → verify: [check]
3. [Step] → verify: [check]
```

Strong success criteria let you loop independently. Weak criteria ("make it work") require constant clarification.

---

**These guidelines are working if:** fewer unnecessary changes in diffs, fewer rewrites due to overcomplication, and clarifying questions come before implementation rather than after mistakes.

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

### React State & Effects ("You Might Not Need an Effect")

- **Avoid `useEffect` whenever possible.** If you can calculate something during render, calculate it.
- **Event Handlers vs. Effects:** Code that runs because a specific user action occurred (e.g. clicking a button, submitting a form) belongs in an event handler, not an effect.
- **Do not use effects to sync state.** If state B depends on state A, calculate state B directly during render instead of using an effect to update it.
- **Avoid `useEffect` for routing.** Trigger navigation imperatively inside event handlers or declaratively in render components, rather than using effects to watch state changes.
- **Abstract data fetching & side effects.** Use dedicated async data libraries (like React Query or SWR) instead of manually tracking loading/error states in local `useState`. Rely on these libraries for polling, background syncing, and mutation lifecycles rather than writing custom `setInterval` loops in effects.
