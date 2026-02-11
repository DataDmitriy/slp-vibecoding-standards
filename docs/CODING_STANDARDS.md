# Coding Standards

## TypeScript

### Non-Negotiable Rules
- `strict: true` in every `tsconfig.json`
- **Never use `any`** — use `unknown` with type guards instead
- Prefer `const` over `let`; never use `var`
- Use `async/await` — no raw `.then()` chains

### Naming Conventions

| Thing | Convention | Example |
|-------|-----------|---------|
| Variables, functions | `camelCase` | `userId`, `getUserById()` |
| Components, classes, types | `PascalCase` | `UserCard`, `ApiResponse` |
| Constants | `SCREAMING_SNAKE` | `MAX_RETRIES`, `API_URL` |
| Files | `kebab-case` | `user-card.tsx`, `api-client.ts` |
| Environment vars | `SCREAMING_SNAKE` | `DATABASE_URL` |

### Code Style

```typescript
// ✅ Guard clause — handle edge cases first, then main logic
function getUser(id: string | null): User {
  if (!id) {
    throw new Error("User ID is required");
  }
  return db.users.findUnique({ where: { id } });
}

// ❌ Avoid nesting
function getUser(id: string | null): User {
  if (id) {
    return db.users.findUnique({ where: { id } });
  } else {
    throw new Error("User ID is required");
  }
}
```

---

## Import Ordering

Keep imports organized — it makes files scannable at a glance:

```typescript
// 1. Node built-ins
import { readFile } from 'node:fs/promises';

// 2. External packages
import { z } from 'zod';
import express from 'express';

// 3. Project packages (mono-repo)
import { UserSchema } from '@my-project/shared';

// 4. Relative imports
import { db } from './database';
import { logger } from '../utils/logger';
```

ESLint can enforce this automatically (see ESLint section below).

---

## Error Handling

Define custom error classes so your error handler knows what to do:

```typescript
// errors.ts
export class AppError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number = 500,
    public readonly code: string = 'INTERNAL_ERROR',
  ) {
    super(message);
    this.name = 'AppError';
  }
}

// Usage
throw new AppError('User not found', 404, 'USER_NOT_FOUND');
throw new AppError('Email already taken', 409, 'DUPLICATE_EMAIL');
```

Centralized error handler (Express example):

```typescript
// error-handler.ts
app.use((err: Error, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      error: { code: err.code, message: err.message },
    });
  }

  // Unknown errors — log and return generic 500
  console.error('Unhandled error:', err);
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' } });
});
```

**Rules:**
- Never swallow errors silently (`catch {}` is a code smell)
- Use `AppError` for expected failures, let unexpected ones crash loudly
- Log unexpected errors with full stack traces

---

## Runtime Validation with Zod

Don't trust TypeScript types at runtime — validate external data:

```typescript
import { z } from "zod";

// Define the schema
const UserSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  age: z.number().int().positive().optional(),
});

// Infer the type from the schema (single source of truth)
type User = z.infer<typeof UserSchema>;

// Validate API responses, form data, env vars — anything external
const user = UserSchema.parse(apiResponse); // throws if invalid
```

---

## ESLint + Prettier

**Install (ESLint 9+ flat config):**
```bash
pnpm add -D -w eslint prettier eslint-config-prettier typescript-eslint
```

> **Note:** The `typescript-eslint` package replaces the older `@typescript-eslint/eslint-plugin` + `@typescript-eslint/parser` combo. It provides a single unified config for ESLint 9's flat config format.

**`eslint.config.js`:**
```javascript
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

export default tseslint.config(
  eslint.configs.recommended,
  ...tseslint.configs.strict,
  prettierConfig,
);
```

**`.prettierrc`:**
```json
{
  "semi": true,
  "singleQuote": true,
  "trailingComma": "all",
  "printWidth": 100,
  "tabWidth": 2
}
```

**Rule of thumb:** Prettier handles formatting. ESLint handles logic bugs. Don't fight between them — use `eslint-config-prettier` to disable formatting rules in ESLint.

---

## Comments

- Code should be **self-documenting** — good names > good comments
- Comment the **why**, not the **what**
- Use JSDoc for public APIs only

```typescript
// ❌ Bad: obvious
// Increment counter by 1
counter += 1;

// ✅ Good: explains business logic
// Billing cycle resets on the 1st, so prorate remaining days
const dailyRate = monthlyPrice / daysInMonth;
```
