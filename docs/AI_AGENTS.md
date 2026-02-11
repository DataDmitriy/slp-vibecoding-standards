# AI Agent Development

Patterns for building AI agents that use MCP tools, respect boundaries, and work reliably.

> Agents are AI modules that **act** — they read data, make decisions, and execute actions through MCP tools. This guide covers how to build them safely.

---

## Agent Architecture

```
User Request
     │
     ▼
┌─────────────┐
│  Classifier  │ ← Decides which agent handles the request
└──────┬──────┘
       │
       ▼
┌─────────────┐     ┌──────────────┐
│    Agent     │────▶│  MCP Tools   │ ← Database, Email, Tasks, etc.
│  (process)   │     └──────────────┘
└──────┬──────┘
       │
       ▼
┌─────────────┐
│  Guardrails  │ ← Validates output before returning
└──────┬──────┘
       │
       ▼
    Response
```

---

## Base Agent Pattern

All agents share the same interface:

```typescript
import { z } from 'zod';

// Response schema — every agent returns the same shape
const AgentResponseSchema = z.object({
  content: z.string(),
  confidence: z.number().min(0).max(1),
  toolsUsed: z.array(z.string()),
  tokensUsed: z.number(),
  requiresApproval: z.boolean(),
});

type AgentResponse = z.infer<typeof AgentResponseSchema>;

// Base interface — every agent implements this
interface BaseAgent {
  /** Unique agent identifier */
  readonly name: string;

  /** Process a user query and return a response */
  process(query: string, context: AgentContext): Promise<AgentResponse>;

  /** Return this agent's relevance weight for a given query type */
  getWeight(queryType: string): number;
}

// Context passed to every agent
interface AgentContext {
  userId: string;
  contextId: string;        // tenant/context isolation
  conversationHistory: Message[];
  availableTools: string[];  // MCP tools this agent can use
}
```

---

## Example: Task Agent

An agent that manages tasks through MCP tools:

```typescript
const WEIGHT_MAP: Record<string, number> = {
  task_management: 2.0,
  project_status: 1.5,
  general: 0.5,
};

const taskAgent: BaseAgent = {
  name: 'task-agent',

  async process(query: string, context: AgentContext): Promise<AgentResponse> {
    // 1. Verify context access
    if (!context.contextId) {
      throw new AppError('Context ID is required', 400, 'MISSING_CONTEXT');
    }

    // 2. Select appropriate model
    const model = selectModel({
      taskType: 'task_management',
      isConfidential: false,
    });

    // 3. Call MCP tools to get data
    const tasks = await mcpCall('tasks', 'list_tasks', {
      context_id: context.contextId,
      assignee: context.userId,
      status: 'open',
    });

    // 4. Generate response with context
    const response = await model.generate({
      system: 'You are a task management assistant. Be concise.',
      messages: [
        { role: 'user', content: query },
        { role: 'system', content: `Current tasks: ${JSON.stringify(tasks)}` },
      ],
    });

    // 5. Check guardrails
    const guardrailResult = await checkGuardrails(response.content, context);
    if (guardrailResult.blocked) {
      return {
        content: 'I cannot process this request due to policy restrictions.',
        confidence: 0,
        toolsUsed: ['tasks.list_tasks'],
        tokensUsed: response.tokensUsed,
        requiresApproval: false,
      };
    }

    // 6. Log the action
    await logAction({
      agent: 'task-agent',
      contextId: context.contextId,
      model: model.name,
      tokensUsed: response.tokensUsed,
      status: 'success',
    });

    return {
      content: response.content,
      confidence: response.confidence,
      toolsUsed: ['tasks.list_tasks'],
      tokensUsed: response.tokensUsed,
      requiresApproval: guardrailResult.requiresApproval,
    };
  },

  getWeight(queryType: string): number {
    return WEIGHT_MAP[queryType] ?? 1.0;
  },
};
```

---

## Model Selection

Don't hardcode model names — use a router:

```typescript
interface ModelConfig {
  name: string;
  provider: 'openai' | 'anthropic' | 'local';
  costPer1kTokens: number;
}

const MODEL_RULES: Record<string, ModelConfig> = {
  simple: {
    name: 'gpt-4o-mini',
    provider: 'openai',
    costPer1kTokens: 0.00015,
  },
  complex: {
    name: 'claude-sonnet-4-20250514',
    provider: 'anthropic',
    costPer1kTokens: 0.003,
  },
  confidential: {
    name: 'local-llama',
    provider: 'local',
    costPer1kTokens: 0,
  },
};

function selectModel(opts: {
  taskType: string;
  isConfidential: boolean;
}): ModelConfig {
  if (opts.isConfidential) return MODEL_RULES.confidential;
  if (['code_review', 'architecture', 'client_communication'].includes(opts.taskType)) {
    return MODEL_RULES.complex;
  }
  return MODEL_RULES.simple;
}
```

**Rules:**
- Confidential data → local model only (never sent to cloud)
- Client communications → best available model
- Simple lookups → cheapest model
- Always track cost per request

---

## Guardrails

Validate every AI output before it reaches the user:

```typescript
const BLOCKED_PATTERNS = [
  /\b\d{3}-\d{2}-\d{4}\b/,            // SSN
  /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/, // Credit card
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i,  // Email (when in sensitive context)
];

const SENSITIVE_TOPICS = [
  'contract', 'legal', 'salary', 'firing', 'medical',
  'investment', 'nda', 'lawsuit', 'password', 'secret',
];

interface GuardrailResult {
  blocked: boolean;
  requiresApproval: boolean;
  reason: string;
}

function checkGuardrails(content: string, context: AgentContext): GuardrailResult {
  // Check for PII leaks
  for (const pattern of BLOCKED_PATTERNS) {
    if (pattern.test(content)) {
      return { blocked: true, requiresApproval: false, reason: 'PII detected in output' };
    }
  }

  // Check for sensitive topics
  const lowerContent = content.toLowerCase();
  for (const topic of SENSITIVE_TOPICS) {
    if (lowerContent.includes(topic)) {
      return {
        blocked: false,
        requiresApproval: true,
        reason: `Sensitive topic: ${topic}`,
      };
    }
  }

  return { blocked: false, requiresApproval: false, reason: '' };
}
```

---

## Action Logging

Every agent action should be logged for auditing and cost tracking:

```typescript
import { z } from 'zod';

const ActionLogSchema = z.object({
  timestamp: z.date(),
  agent: z.string(),
  contextId: z.string(),
  model: z.string(),
  tokensUsed: z.number(),
  costUsd: z.number(),
  status: z.enum(['success', 'error', 'escalated']),
  toolsCalled: z.array(z.string()).optional(),
  errorMessage: z.string().optional(),
});

async function logAction(entry: z.infer<typeof ActionLogSchema>): Promise<void> {
  // Store in database for auditing
  await db.query(
    `INSERT INTO ai_action_log (timestamp, agent, context_id, model, tokens_used, cost_usd, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [entry.timestamp, entry.agent, entry.contextId, entry.model,
     entry.tokensUsed, entry.costUsd, entry.status],
  );
}
```

---

## Error Handling

Agents should fail gracefully with fallback:

```typescript
async function safeProcess(
  agent: BaseAgent,
  query: string,
  context: AgentContext,
): Promise<AgentResponse> {
  try {
    return await agent.process(query, context);
  } catch (error) {
    // Log the error
    await logAction({
      timestamp: new Date(),
      agent: agent.name,
      contextId: context.contextId,
      model: 'none',
      tokensUsed: 0,
      costUsd: 0,
      status: 'error',
      errorMessage: error instanceof Error ? error.message : 'Unknown error',
    });

    // Return safe fallback
    return {
      content: 'I encountered an error processing your request. Please try again.',
      confidence: 0,
      toolsUsed: [],
      tokensUsed: 0,
      requiresApproval: false,
    };
  }
}
```

---

## Agent Development Checklist

Before deploying an agent:

- [ ] Implements `BaseAgent` interface (`process` + `getWeight`)
- [ ] Context ID validated in every data access
- [ ] Uses model router (no hardcoded model names)
- [ ] All actions logged with cost tracking
- [ ] Guardrails check output before returning
- [ ] Error handling with graceful fallback
- [ ] Rate limits respected for all MCP tool calls
- [ ] Tests written (unit + integration)
- [ ] Registered in agent catalog
- [ ] Documented in `AGENTS.md`

---

## Related

- [AI_CONSTITUTION.md](./AI_CONSTITUTION.md) — principles and boundaries
- [MCP_GUIDE.md](./MCP_GUIDE.md) — setting up MCP servers
- [SECURITY_ADVANCED.md](./SECURITY_ADVANCED.md) — data classification, PII, incident response
