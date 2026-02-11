# AI Workflow Guide

How to build automated workflows where AI agents react to events, run on schedules, and respond to commands — all through MCP tools.

---

## Workflow Types

| Type | Trigger | Example |
|------|---------|---------|
| **Event-triggered** | Something happens | New email → draft reply |
| **Scheduled** | Cron / timer | Daily 9am → morning digest |
| **Manual** | User command | `/summary` → day recap |

---

## Event-Triggered Workflows

AI reacts when something happens in your connected services:

```yaml
# workflows/vip-email-reply.yaml
workflow:
  name: vip-email-reply
  version: 1.0

triggers:
  - type: email
    condition:
      sender_in_group: "vip"

steps:
  - id: classify
    tool: ai.classify
    input:
      content: ${trigger.email.body}
      categories: [urgent, normal, fyi]

  - id: draft
    tool: ai.generate
    input:
      prompt: "Draft a reply to this email"
      context: ${classify.output}
    condition: ${classify.output.category} != "fyi"

  - id: approve
    type: human_approval
    timeout: 24h
    condition: ${draft.confidence} < 0.9
    on_timeout: auto_send

  - id: send
    tool: email.send
    input:
      to: ${trigger.email.sender}
      body: ${draft.output}

on_error:
  action: notify_owner
  channel: notifications
```

### Common Event Triggers

| Event | Source | Use Case |
|-------|--------|----------|
| New email from VIP | Email MCP | Auto-draft reply |
| Task assigned to me | Task tracker MCP | Estimate + notify |
| Calendar event in 15min | Calendar MCP | Send reminder |
| New support ticket | Webhook | Classify + route |
| Database alert | PostgreSQL MCP | Investigate + notify |

---

## Scheduled Workflows

Run AI tasks on a recurring schedule:

```yaml
# workflows/morning-digest.yaml
workflow:
  name: morning-digest
  schedule: "0 9 * * 1-5"  # Mon-Fri at 9:00

steps:
  - id: gather_tasks
    tool: tasks.list
    input:
      assignee: current_user
      status: open
      due_before: today_end

  - id: gather_calendar
    tool: calendar.list
    input:
      date: today

  - id: gather_emails
    tool: email.list
    input:
      unread: true
      limit: 20

  - id: summarize
    tool: ai.generate
    input:
      prompt: |
        Create a morning briefing:
        - Today's meetings: ${gather_calendar.output}
        - Open tasks due today: ${gather_tasks.output}
        - Unread emails (count and key senders): ${gather_emails.output}
      max_tokens: 500

  - id: deliver
    tool: notifications.send
    input:
      channel: morning-digest
      message: ${summarize.output}
```

### Common Schedules

| Schedule | Workflow | Output |
|----------|----------|--------|
| Daily 09:00 (weekdays) | Morning digest | Task + calendar + email summary |
| Weekly Monday 10:00 | Weekly report | Progress, blockers, metrics |
| Monthly 1st | Monthly review | KPIs, costs, AI usage stats |
| Every 4 hours | Health check | System status, error rates |

---

## Manual Workflows (Commands)

User-triggered workflows via chat commands or IDE shortcuts:

| Command | Action | Output |
|---------|--------|--------|
| `/summary` | Summarize today | Tasks, emails, meetings recap |
| `/draft <contact>` | Generate reply | Based on conversation history |
| `/report <period>` | Generate report | Metrics for the period |
| `/costs` | AI cost report | Token usage, model costs |

```typescript
// Simple command router
async function handleCommand(
  command: string,
  args: string[],
  context: AgentContext,
): Promise<string> {
  switch (command) {
    case '/summary':
      return await generateDailySummary(context);

    case '/draft':
      const [contact] = args;
      if (!contact) return 'Usage: /draft <contact_name>';
      return await generateReplyDraft(contact, context);

    case '/report':
      const [period = 'week'] = args;
      return await generateReport(period, context);

    case '/costs':
      return await getAICostReport(context);

    default:
      return `Unknown command: ${command}`;
  }
}
```

---

## Workflow States

Every workflow instance moves through these states:

```
PENDING → RUNNING → AWAITING_APPROVAL → COMPLETED
                 ↓                     ↓
              FAILED                REJECTED
                 ↓
           RETRYING (max 3)
```

```typescript
import { z } from 'zod';

const WorkflowState = z.enum([
  'pending',
  'running',
  'awaiting_approval',
  'completed',
  'failed',
  'rejected',
  'retrying',
]);

const WorkflowInstance = z.object({
  id: z.string().uuid(),
  workflowName: z.string(),
  state: WorkflowState,
  triggeredBy: z.string(),        // 'event', 'schedule', 'manual'
  contextId: z.string(),
  currentStep: z.string(),
  retryCount: z.number().default(0),
  maxRetries: z.number().default(3),
  startedAt: z.date(),
  completedAt: z.date().optional(),
  error: z.string().optional(),
});
```

---

## Approval Rules

Define when AI can act autonomously vs. when it needs human approval:

| Condition | Timeout | If No Response |
|-----------|---------|----------------|
| High confidence (> 0.9) | 5 min | Auto-execute |
| Normal confidence | 24 hours | Auto-execute |
| Financial operation | No timeout | Reject |
| First contact with person | 24 hours | Skip |
| Sensitive topic | No timeout | Reject |
| Destructive action | No timeout | Reject |

```typescript
interface ApprovalPolicy {
  requiresApproval: boolean;
  timeoutMs: number | null;     // null = no timeout (wait forever)
  onTimeout: 'execute' | 'reject' | 'skip';
}

function getApprovalPolicy(action: WorkflowAction): ApprovalPolicy {
  // Destructive or financial — always require approval, no timeout
  if (action.isDestructive || action.isFinancial) {
    return { requiresApproval: true, timeoutMs: null, onTimeout: 'reject' };
  }

  // High confidence — auto-approve after 5 min
  if (action.confidence > 0.9) {
    return { requiresApproval: true, timeoutMs: 5 * 60_000, onTimeout: 'execute' };
  }

  // Default — wait 24h then auto-execute
  return { requiresApproval: true, timeoutMs: 24 * 60 * 60_000, onTimeout: 'execute' };
}
```

---

## Building Your First Workflow

### Step 1: Identify a repetitive task

> "Every morning I check Slack, read emails, and look at my calendar."

### Step 2: Map it to MCP tools

| Step | MCP Tool | Input |
|------|----------|-------|
| Get today's meetings | `calendar.list` | `{ date: 'today' }` |
| Get unread emails | `email.list` | `{ unread: true }` |
| Get open tasks | `tasks.list` | `{ status: 'open' }` |
| Summarize | `ai.generate` | All of the above |

### Step 3: Define the workflow

Write it in YAML (or code) using the patterns above.

### Step 4: Set approval rules

Decide what needs human confirmation and what can auto-execute.

### Step 5: Test with dry-run

Run the workflow without executing actions — just print what it *would* do.

---

## Tips

- **Start with read-only workflows** — summarize, report, notify. Add write actions later.
- **Always set timeouts** — a stuck workflow should not block your work.
- **Log everything** — you'll want to see what the AI did and what it cost.
- **Keep workflows small** — 3-5 steps max. Chain workflows if you need more.
- **Test approval flows** — make sure the human-in-the-loop actually works before going live.

---

## Related

- [AI_CONSTITUTION.md](./AI_CONSTITUTION.md) — approval principles
- [AI_AGENTS.md](./AI_AGENTS.md) — agents that execute workflow steps
- [MCP_GUIDE.md](./MCP_GUIDE.md) — MCP tools that workflows call
