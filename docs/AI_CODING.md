# AI-Assisted Coding

How to work effectively with AI coding assistants (Claude, Gemini, Copilot, Cursor, etc.).

---

## AGENTS.md — Your Project's AI Context File

Create an `AGENTS.md` at the root of your repo. AI assistants read this to understand your project. Think of it as onboarding docs for your AI pair programmer.

### Template

```markdown
# Project: [Your Project Name]

## Overview
[1-2 sentences about what this project does]

## Tech Stack
- **Frontend**: React 19 + Vite 6 + TypeScript 5.8
- **Backend**: Node.js + [your framework]
- **Database**: PostgreSQL
- **Package Manager**: pnpm
- **Styling**: Tailwind CSS

## Project Structure
[Paste your directory tree here — `tree -L 2 -I node_modules`]

## Key Commands
```bash
pnpm dev          # Start dev server
pnpm build        # Production build  
pnpm test         # Run tests
pnpm lint         # Lint check
```

## Conventions
- TypeScript strict mode, no `any`
- Guard clauses for early returns
- Zod for runtime validation
- Conventional Commits (feat/fix/docs/chore)

## Anti-Patterns (Never Do)
- ❌ Use `any` type
- ❌ Commit .env files
- ❌ Skip input validation
- ❌ Use console.log for production logging
- ❌ Write business logic in React components

## Key Files
- `apps/api/src/main.ts` — API entry point
- `apps/web/src/App.tsx` — Frontend entry point
- `packages/shared/src/types.ts` — Shared types
```

---

## Tips for Better AI Results

### 1. Use Zod as Contracts

Zod schemas serve as "contracts" between you and AI. When the AI sees a schema, it knows exactly what shape the data should be — and it generates code that matches.

```typescript
// This tells the AI everything it needs to know about a User
const UserSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).max(100),
  email: z.string().email(),
  role: z.enum(['admin', 'user', 'guest']),
  createdAt: z.date(),
});
```

### 2. Keep Files Focused

AI works better with small, focused files (< 200 lines). If a file is doing too much, split it:
- `user.service.ts` — business logic
- `user.controller.ts` — HTTP handling
- `user.schema.ts` — Zod schemas
- `user.types.ts` — TypeScript types

### 3. Name Things Clearly

AI reads your code to understand patterns. Clear names = better suggestions:
- `getUserById` > `getUser` > `fetch` > `get`
- `isEmailValid` > `check` > `validate`
- `CreateUserDto` > `UserInput` > `Data`

### 4. Update AGENTS.md When You Add Features

Every time you add a major feature or change architecture, update `AGENTS.md`. Future-you (and future-AI) will thank you.

---

## Recommended IDE Setup

| IDE | Extension |
|-----|-----------|
| VS Code | GitHub Copilot, Cline, Continue |
| Cursor | Built-in AI |
| Windsurf | Built-in AI |
| JetBrains | AI Assistant, Junie |

Whichever you choose — always have `AGENTS.md` at your repo root.

---

## IDE-Specific Config Files

Besides `AGENTS.md`, many AI tools read their own config files. Add the ones you use:

| File / Directory | Tool | Purpose |
|-----------------|------|---------|
| `AGENTS.md` | Universal | Project context for any AI assistant |
| `.cursorrules` | Cursor | Project-specific rules and preferences |
| `.windsurfrules` | Windsurf | Same idea, Windsurf-specific format |
| `.gemini/` | Gemini Code Assist | Settings and style guide |
| `.github/copilot-instructions.md` | GitHub Copilot | Custom instructions for Copilot |
| `.clinerules` | Cline | Project rules for Cline extension |

**Tip:** Keep these files in sync with your `AGENTS.md`. If you update conventions, update all config files.

> **Note:** The `AGENTS.md` template above uses `Tailwind CSS` as a placeholder — swap it for whatever styling approach your project uses.
