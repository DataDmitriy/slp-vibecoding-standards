# Security Basics

12 things you must do. No excuses.

---

## 1. Never Commit Secrets

```gitignore
# .gitignore — always include these
.env
.env.*
!.env.example
*.pem
*.key
```

Create `.env.example` with placeholder values. Real secrets go in `.env` (never committed).

## 2. Validate All Input

Never trust user input — validate on the server:

```typescript
import { z } from 'zod';

const CreateUserSchema = z.object({
  name: z.string().min(1).max(100),
  email: z.string().email(),
  age: z.number().int().min(13).max(150),
});

// In your API handler
const parsed = CreateUserSchema.safeParse(req.body);
if (!parsed.success) {
  return res.status(400).json({ errors: parsed.error.issues });
}
```

## 3. Use Environment Variables

```typescript
import { z } from 'zod';

const EnvSchema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(32),
  PORT: z.coerce.number().default(3000),
});

export const env = EnvSchema.parse(process.env);
```

Crash at startup if env vars are wrong — don't discover it at 3am.

## 4. Keep Dependencies Updated

```bash
# Check for known vulnerabilities
pnpm audit

# Update dependencies
pnpm update --interactive --latest
```

Run `pnpm audit` in CI — block merges on critical vulnerabilities:

```yaml
# .github/workflows/ci.yml (snippet)
- name: Security audit
  run: pnpm audit --audit-level=critical
```

## 5. Use HTTPS Everywhere

- Local dev: `http://localhost` is fine
- Staging/Production: HTTPS only, no exceptions
- API calls: reject `http://` URLs

## 6. Hash Passwords Properly

```typescript
import bcrypt from 'bcrypt';

// Hash
const hash = await bcrypt.hash(password, 12); // 12 rounds

// Verify
const isValid = await bcrypt.compare(password, hash);
```

Never store plaintext passwords. Never use MD5 or SHA for passwords.

## 7. Set Security Headers

```typescript
import helmet from 'helmet';
app.use(helmet()); // Adds HSTS, X-Frame-Options, CSP, etc.
```

## 8. Rate Limit Your APIs

```typescript
import rateLimit from 'express-rate-limit';

app.use('/api/', rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit per IP
}));
```

## 9. Use Parameterized Queries

```typescript
// ✅ Safe — parameterized
const user = await db.query('SELECT * FROM users WHERE id = $1', [userId]);

// ❌ SQL injection — never do this
const user = await db.query(`SELECT * FROM users WHERE id = '${userId}'`);
```

If using an ORM (Prisma, Drizzle), you're safe by default. If writing raw SQL, always parameterize.

## 10. Lock Your Dependencies

```bash
# Always commit your lockfile
git add pnpm-lock.yaml
```

Pin versions via lockfile. Run `pnpm install --frozen-lockfile` in CI to catch drift.

---

## 11. Configure CORS

Don't use `cors({ origin: '*' })` in production — whitelist your domains:

```typescript
import cors from 'cors';

app.use(cors({
  origin: env.ALLOWED_ORIGINS.split(','), // e.g. "https://myapp.com,https://admin.myapp.com"
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  credentials: true, // if using cookies/sessions
}));
```

**Rules:**
- Dev: `http://localhost:*` is fine
- Prod: explicit whitelist, never wildcard
- If you use `credentials: true`, you **cannot** use `origin: '*'` — browsers reject it

## 12. Authentication Basics

Use **JWT** for stateless APIs, **sessions** for server-rendered apps.

### JWT Checklist

```typescript
import jwt from 'jsonwebtoken';

// Sign — short-lived access tokens
const accessToken = jwt.sign(
  { sub: user.id, role: user.role },
  env.JWT_SECRET,
  { expiresIn: '15m' },
);

// Verify
const payload = jwt.verify(token, env.JWT_SECRET);
```

**Rules:**
- Access tokens: **15 minutes** max, stored in memory (not localStorage)
- Refresh tokens: **7 days**, stored in httpOnly cookie, rotate on use
- Always validate `exp`, `iss`, and `aud` claims
- Never put sensitive data in the JWT payload — it's base64, not encrypted
