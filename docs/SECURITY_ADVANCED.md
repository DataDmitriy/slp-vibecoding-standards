# Security — Advanced

Beyond the basics. This guide covers data classification, PII protection, guardrails, and incident response for projects that use AI assistants with access to real data.

> Prerequisite: Read [SECURITY_BASICS.md](./SECURITY_BASICS.md) first — this document builds on top of those 12 rules.

---

## Data Classification

Not all data is equal. Classify it, then enforce rules per level:

| Level | Examples | AI Processing | Storage |
|-------|----------|---------------|---------|
| **Public** | Docs, blog posts, open-source | Any cloud model | Any |
| **Internal** | Meeting notes, task descriptions | Cloud models OK | Encrypted at rest |
| **Confidential** | Contracts, financials, salaries | Local models only* | Encrypted, access-logged |
| **Restricted** | Passwords, medical records, PII | Never processed by AI | Local only, encrypted |

*"Local models only" means self-hosted LLMs (e.g., Llama, Mistral) that don't send data to external APIs.

```typescript
import { z } from 'zod';

const DataClassification = z.enum(['public', 'internal', 'confidential', 'restricted']);

function canProcessWithCloudAI(classification: z.infer<typeof DataClassification>): boolean {
  return classification === 'public' || classification === 'internal';
}

// Use before sending any data to an AI model
function validateAIAccess(data: string, classification: string, modelProvider: string): void {
  if (classification === 'restricted') {
    throw new AppError('Restricted data cannot be processed by AI', 403, 'RESTRICTED_DATA');
  }

  if (classification === 'confidential' && modelProvider !== 'local') {
    throw new AppError(
      'Confidential data requires a local model',
      403,
      'CONFIDENTIAL_REQUIRES_LOCAL',
    );
  }
}
```

---

## Context Isolation (Multi-Tenant)

If your app handles multiple contexts (personal/work, or multiple clients), **every query must be scoped**:

```typescript
// ❌ DANGEROUS — returns ALL data
async function getTasks(): Promise<Task[]> {
  return db.query('SELECT * FROM tasks');
}

// ✅ SAFE — scoped to context
async function getTasks(contextId: string): Promise<Task[]> {
  return db.query('SELECT * FROM tasks WHERE context_id = $1', [contextId]);
}

// ✅ SAFER — verify access first, then scope
async function getTasks(userId: string, contextId: string): Promise<Task[]> {
  const hasAccess = await db.query(
    'SELECT 1 FROM context_members WHERE user_id = $1 AND context_id = $2',
    [userId, contextId],
  );

  if (!hasAccess.rows.length) {
    throw new AppError('Access denied', 403, 'CONTEXT_ACCESS_DENIED');
  }

  return db.query('SELECT * FROM tasks WHERE context_id = $1', [contextId]);
}
```

**Rules:**
- Every database table that holds user data **must** have a `context_id` column
- Every query **must** include `WHERE context_id = $1`
- API endpoints **must** validate that the requesting user belongs to the context
- AI agents **must** receive `contextId` and pass it to every tool call

---

## PII Detection

Prevent AI from leaking personally identifiable information:

```typescript
const PII_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: 'SSN', pattern: /\b\d{3}-\d{2}-\d{4}\b/ },
  { name: 'Credit Card', pattern: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/ },
  { name: 'Phone (US)', pattern: /\b\+?1?[-.\s]?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}\b/ },
  { name: 'Passport', pattern: /\b[A-Z]{1,2}\d{6,9}\b/ },
];

interface PIIScanResult {
  hasPII: boolean;
  findings: Array<{ type: string; position: number }>;
}

function scanForPII(text: string): PIIScanResult {
  const findings: PIIScanResult['findings'] = [];

  for (const { name, pattern } of PII_PATTERNS) {
    const match = pattern.exec(text);
    if (match) {
      findings.push({ type: name, position: match.index });
    }
  }

  return { hasPII: findings.length > 0, findings };
}

// Use in AI output pipeline
function sanitizeAIOutput(output: string): string {
  const scan = scanForPII(output);

  if (scan.hasPII) {
    console.warn('PII detected in AI output:', scan.findings.map((f) => f.type));
    // Redact or block — your choice
    return '[Response blocked: contains sensitive information]';
  }

  return output;
}
```

---

## Rate Limiting for AI

AI assistants can burn through API quotas fast. Protect yourself:

```typescript
interface RateLimitConfig {
  maxRequests: number;
  windowMs: number;
}

const AI_RATE_LIMITS: Record<string, RateLimitConfig> = {
  'openai': { maxRequests: 100, windowMs: 60_000 },
  'anthropic': { maxRequests: 50, windowMs: 60_000 },
  'database': { maxRequests: 200, windowMs: 60_000 },
  'email': { maxRequests: 20, windowMs: 60_000 },
};

class RateLimiter {
  private counters = new Map<string, { count: number; resetAt: number }>();

  canProceed(service: string): boolean {
    const config = AI_RATE_LIMITS[service];
    if (!config) return true;

    const now = Date.now();
    const counter = this.counters.get(service);

    if (!counter || now > counter.resetAt) {
      this.counters.set(service, { count: 1, resetAt: now + config.windowMs });
      return true;
    }

    if (counter.count >= config.maxRequests) {
      return false;
    }

    counter.count++;
    return true;
  }

  getWaitTime(service: string): number {
    const counter = this.counters.get(service);
    if (!counter) return 0;
    return Math.max(0, counter.resetAt - Date.now());
  }
}
```

---

## Audit Logging

Track what AI does, what it costs, and who triggered it:

```typescript
const AuditLogSchema = z.object({
  timestamp: z.date(),
  userId: z.string(),
  contextId: z.string(),
  action: z.string(),               // 'query_database', 'send_email', etc.
  agent: z.string().optional(),      // Which AI agent
  model: z.string().optional(),      // Which LLM model
  tokensUsed: z.number().optional(),
  costUsd: z.number().optional(),
  status: z.enum(['success', 'error', 'blocked', 'escalated']),
  metadata: z.record(z.unknown()).optional(),
});

// What we log
const LOGGED_EVENTS = [
  'api_call',        // External API calls
  'ai_generation',   // LLM completions
  'data_access',     // Database reads
  'data_mutation',   // Database writes
  'auth_event',      // Login, logout, failed attempts
  'escalation',      // Human-in-the-loop triggers
];

// What we NEVER log
// - Plaintext passwords
// - Full credit card numbers
// - Medical details
// - Personal message content (only metadata: sender, timestamp, length)
```

---

## Incident Response

When things go wrong with AI systems:

| Severity | Example | Response Time | Action |
|----------|---------|---------------|--------|
| **P1 Critical** | API key exposed in AI output, data breach | 15 min | Disable service, rotate keys, notify |
| **P2 High** | AI sent unauthorized message, PII leaked in logs | 1 hour | Investigate, patch, rotate if needed |
| **P3 Medium** | Rate limit exceeded, model returned errors | 4 hours | Adjust limits, retry logic |
| **P4 Low** | Unexpected AI response, minor config issue | 24 hours | Log, fix in next release |

```typescript
type Severity = 'P1' | 'P2' | 'P3' | 'P4';

async function handleIncident(severity: Severity, description: string): Promise<void> {
  // Always log
  await logIncident({ severity, description, timestamp: new Date() });

  switch (severity) {
    case 'P1':
      await disableAffectedService();
      await rotateCredentials();
      await notifyOwner('critical', description);
      break;
    case 'P2':
      await notifyOwner('high', description);
      await createTaskForInvestigation(description);
      break;
    case 'P3':
    case 'P4':
      await createTaskForInvestigation(description);
      break;
  }
}
```

---

## Security Checklist — AI-Enhanced Projects

In addition to the [SECURITY_BASICS.md](./SECURITY_BASICS.md) checklist:

- [ ] Data classification defined for all data types
- [ ] Context isolation enforced (every query scoped by `context_id`)
- [ ] PII detection active on all AI outputs
- [ ] Rate limits configured for all AI model providers
- [ ] Audit logging captures all AI actions with costs
- [ ] Incident response plan documented
- [ ] Human-in-the-loop triggers defined (see [AI_CONSTITUTION.md](./AI_CONSTITUTION.md))
- [ ] Guardrails block sensitive topics and PII
- [ ] Confidential data never sent to cloud AI models
- [ ] MCP server secrets stored outside the repo

---

## Related

- [SECURITY_BASICS.md](./SECURITY_BASICS.md) — the 12 non-negotiable rules
- [AI_CONSTITUTION.md](./AI_CONSTITUTION.md) — behavioral principles
- [AI_AGENTS.md](./AI_AGENTS.md) — guardrails implementation
- [MCP_GUIDE.md](./MCP_GUIDE.md) — MCP secrets management
