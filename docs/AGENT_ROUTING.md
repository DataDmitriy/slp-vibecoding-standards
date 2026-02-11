# Agent Routing & Consensus

How to route user requests to the right AI agent when you have multiple agents with overlapping capabilities.

---

## The Problem

As your AI system grows, you'll have multiple agents:
- **TaskAgent** handles task management
- **EmailAgent** handles email drafting
- **CodeAgent** handles code generation

When a user says "create a task to fix the email template bug" — who handles it?
TaskAgent (it's about tasks) or CodeAgent (it's about code) or EmailAgent (it's about email)?

---

## Weight-Based Routing

Each agent declares how relevant it is for each query type:

```typescript
// Weight maps — each agent rates itself per query type
// Higher weight = more relevant for that type

const AGENT_WEIGHTS: Record<string, Record<string, number>> = {
  'task-agent': {
    task_management: 3.0,
    project_status: 2.0,
    code: 0.5,
    email: 0.5,
    general: 1.0,
  },
  'email-agent': {
    email: 3.0,
    client_communication: 2.5,
    task_management: 0.5,
    general: 0.8,
  },
  'code-agent': {
    code: 3.0,
    code_review: 2.5,
    task_management: 0.5,
    general: 0.8,
  },
};
```

---

## Classifier + Scoring

First, classify the query. Then, score each agent:

```typescript
import { z } from 'zod';

const QueryType = z.enum([
  'task_management',
  'email',
  'code',
  'code_review',
  'client_communication',
  'project_status',
  'general',
]);

interface AgentScore {
  agent: string;
  weight: number;
  confidence: number;
  score: number;  // weight × confidence
}

/**
 * Classify a query and score all available agents.
 * Returns agents sorted by score (highest first).
 */
async function routeQuery(
  query: string,
  agents: string[],
): Promise<AgentScore[]> {
  // Step 1: Classify the query type
  const classification = await classifyQuery(query);

  // Step 2: Score each agent
  const scores: AgentScore[] = agents.map((agent) => {
    const weights = AGENT_WEIGHTS[agent] ?? {};
    const weight = weights[classification.type] ?? 1.0;

    return {
      agent,
      weight,
      confidence: classification.confidence,
      score: weight * classification.confidence,
    };
  });

  // Step 3: Sort by score (highest first)
  return scores.sort((a, b) => b.score - a.score);
}
```

---

## Consensus: When Agents Disagree

If the top two agents have similar scores, don't guess — **escalate**:

```typescript
interface RoutingResult {
  winner: string | null;
  scores: AgentScore[];
  escalated: boolean;
  reason: string;
}

function resolveRouting(scores: AgentScore[]): RoutingResult {
  if (scores.length === 0) {
    return { winner: null, scores, escalated: true, reason: 'No agents available' };
  }

  const [first, second] = scores;

  // Clear winner
  if (!second || first!.score - second.score >= 0.1) {
    return {
      winner: first!.agent,
      scores,
      escalated: false,
      reason: `${first!.agent} wins with score ${first!.score.toFixed(2)}`,
    };
  }

  // Too close — escalate to human
  return {
    winner: null,
    scores,
    escalated: true,
    reason: `${first!.agent} (${first!.score.toFixed(2)}) vs ${second.agent} (${second.score.toFixed(2)}) — too close, needs human decision`,
  };
}
```

---

## Multi-Agent Pipeline

Sometimes a request needs **multiple agents in sequence**:

```
"Create a task to fix the login bug and email the client about the timeline"

Step 1: CodeAgent → analyzes the bug, estimates fix time
Step 2: TaskAgent → creates the task with estimate
Step 3: EmailAgent → drafts the client email with timeline
```

```typescript
interface PipelineStep {
  agent: string;
  action: string;
  dependsOn?: string;  // ID of step that must complete first
}

const pipeline: PipelineStep[] = [
  { agent: 'code-agent', action: 'analyze_bug' },
  { agent: 'task-agent', action: 'create_task', dependsOn: 'analyze_bug' },
  { agent: 'email-agent', action: 'draft_email', dependsOn: 'create_task' },
];
```

---

## Agent Registry

Keep a catalog of all agents with their status and metrics:

```typescript
const AgentRegistryEntry = z.object({
  name: z.string(),
  description: z.string(),
  status: z.enum(['active', 'testing', 'inactive', 'deprecated']),
  version: z.string(),
  capabilities: z.array(z.string()),
  weightMap: z.record(z.number()),
  metrics: z.object({
    successRate: z.number().min(0).max(1),
    avgResponseMs: z.number(),
    avgCostUsd: z.number(),
    totalRequests: z.number(),
  }),
});

// Example registry
const AGENT_REGISTRY = [
  {
    name: 'task-agent',
    description: 'Manages tasks, projects, and time tracking',
    status: 'active' as const,
    version: '1.2.0',
    capabilities: ['task.create', 'task.update', 'task.list', 'time.track'],
    weightMap: AGENT_WEIGHTS['task-agent']!,
    metrics: {
      successRate: 0.96,
      avgResponseMs: 2100,
      avgCostUsd: 0.003,
      totalRequests: 1247,
    },
  },
  // ... more agents
];
```

---

## Agent Lifecycle

```
INACTIVE → TESTING → ACTIVE → DEPRECATED
              ↑                    │
              └────────────────────┘
                  (roll back)
```

| State | Description | Receives Traffic? |
|-------|------------|-------------------|
| `inactive` | Registered but not deployed | No |
| `testing` | Running with shadow traffic (no real actions) | Shadow only |
| `active` | Fully operational | Yes |
| `deprecated` | Being phased out, fallback only | Only as fallback |

---

## Metrics to Track

| Metric | Target | Alert Threshold |
|--------|--------|-----------------|
| Success rate | > 95% | < 90% |
| Avg response time | < 3s | > 10s |
| User approval rate | > 80% | < 70% |
| Cost per request | < $0.05 | > $0.10 |
| Escalation rate | < 10% | > 25% |

```typescript
// Check agent health
function isAgentHealthy(metrics: AgentRegistryEntry['metrics']): boolean {
  return (
    metrics.successRate >= 0.90 &&
    metrics.avgResponseMs <= 10_000 &&
    metrics.avgCostUsd <= 0.10
  );
}
```

---

## Quick Start

1. **Start with one agent** — don't over-engineer. One general-purpose agent is fine.
2. **Split when queries diverge** — when you notice the agent struggling with two types of tasks, split it.
3. **Add routing when you have 3+ agents** — the weight-based system shines at scale.
4. **Monitor metrics** — track success rate and cost before and after splitting.

---

## Related

- [AI_AGENTS.md](./AI_AGENTS.md) — how to build individual agents
- [AI_CONSTITUTION.md](./AI_CONSTITUTION.md) — escalation triggers
- [WORKFLOW_GUIDE.md](./WORKFLOW_GUIDE.md) — multi-step workflows
