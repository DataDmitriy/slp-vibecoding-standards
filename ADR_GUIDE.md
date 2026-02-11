# Architectural Decision Records (ADRs)

Document the **why** behind significant technical decisions. Not every change needs an ADR — but the ones that matter should be written down before you forget.

---

## When to Write an ADR

Write one when you:

- Choose a new framework, library, or tool
- Change the database schema in a non-trivial way
- Pick one approach over another (and it wasn't obvious)
- Decide to NOT do something (these are the most valuable)
- Change deployment strategy, auth approach, or API design

**Rule of thumb:** if someone might ask "why did you do it this way?" in 6 months — write an ADR.

---

## Where to Put Them

```
docs/adr/
├── 0001-use-pnpm-over-npm.md
├── 0002-choose-postgresql.md
├── 0003-jwt-over-sessions.md
└── ...
```

Number them sequentially. Use `kebab-case` titles. Never delete old ADRs — mark them as `superseded` instead.

---

## Template

Create `docs/adr/NNNN-short-title.md`:

```markdown
# NNNN — [Short Title]

**Date:** YYYY-MM-DD
**Status:** proposed | accepted | deprecated | superseded by [NNNN]

## Context

What is the issue that we're seeing that is motivating this decision or change?

## Decision

What is the change that we're proposing and/or doing?

## Consequences

What becomes easier or harder to do because of this change?

### Positive
- ...

### Negative
- ...
```

Keep it short — one page max. Write it in plain language, not formal prose.

---

## Example

```markdown
# 0001 — Use pnpm Over npm

**Date:** 2026-02-11
**Status:** accepted

## Context

We need a package manager for our TypeScript mono-repo. The main candidates
are npm, Yarn, and pnpm. Our key requirements:
- Workspace support for mono-repo (`apps/` + `packages/`)
- Fast installs in CI
- Disk-efficient local development

## Decision

Use **pnpm** as the project's package manager.

- Native workspace support via `pnpm-workspace.yaml`
- Content-addressable storage saves ~60% disk space vs npm
- `--frozen-lockfile` flag enforces reproducible CI builds
- Strict dependency hoisting prevents phantom dependency bugs

## Consequences

### Positive
- Faster CI installs (~2-3x vs npm)
- Strict node_modules structure catches missing `dependencies` early
- Single lockfile (`pnpm-lock.yaml`) for the entire workspace

### Negative
- Team members need to install pnpm (`corepack enable`)
- Some older tools assume npm or Yarn — may need `pnpm` aliases
- Slightly different CLI flags vs npm (learning curve)
```

---

## Tips

- **Write the ADR before or during the decision** — not weeks later from memory
- **Keep the status updated** — mark as `deprecated` or `superseded` when things change
- **Link ADRs to PRs** — reference them in commit messages or PR descriptions
- **Don't over-formalize** — a short, honest ADR beats a perfectly formatted one nobody writes
