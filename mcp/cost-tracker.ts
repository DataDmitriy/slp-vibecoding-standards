/**
 * AI Cost Tracker
 *
 * Tracks token usage and costs for all AI model calls.
 * Use this to monitor spending, optimize model selection,
 * and generate usage reports.
 *
 * Usage:
 *   import { CostTracker } from './cost-tracker';
 *   const tracker = new CostTracker();
 *   tracker.record({ model: 'gpt-4o-mini', tokensIn: 500, tokensOut: 200, agent: 'task-agent' });
 *   console.log(tracker.report());
 */

import { z } from 'zod';

// ---------------------------------------------------------------------------
// Model Pricing (per 1K tokens, USD)
// Update these when providers change prices.
// ---------------------------------------------------------------------------

export const MODEL_PRICING: Record<string, { input: number; output: number }> = {
  // OpenAI
  'gpt-4o': { input: 0.0025, output: 0.01 },
  'gpt-4o-mini': { input: 0.00015, output: 0.0006 },
  'gpt-4.1': { input: 0.002, output: 0.008 },
  'gpt-4.1-mini': { input: 0.0004, output: 0.0016 },
  'gpt-4.1-nano': { input: 0.0001, output: 0.0004 },
  'o3-mini': { input: 0.0011, output: 0.0044 },

  // Anthropic
  'claude-sonnet-4': { input: 0.003, output: 0.015 },
  'claude-3.5-sonnet': { input: 0.003, output: 0.015 },
  'claude-3.5-haiku': { input: 0.0008, output: 0.004 },
  'claude-3-opus': { input: 0.015, output: 0.075 },

  // Local / Self-hosted (free)
  'local': { input: 0, output: 0 },
};

// ---------------------------------------------------------------------------
// Schemas
// ---------------------------------------------------------------------------

export const CostEntrySchema = z.object({
  timestamp: z.date(),
  model: z.string(),
  tokensIn: z.number().int().nonneg(),
  tokensOut: z.number().int().nonneg(),
  costUsd: z.number().nonneg(),
  agent: z.string().optional(),
  contextId: z.string().optional(),
  action: z.string().optional(),
  durationMs: z.number().int().nonneg().optional(),
});

export type CostEntry = z.infer<typeof CostEntrySchema>;

export const CostReportSchema = z.object({
  period: z.object({ from: z.date(), to: z.date() }),
  totalCostUsd: z.number(),
  totalTokensIn: z.number(),
  totalTokensOut: z.number(),
  totalRequests: z.number(),
  byModel: z.record(z.object({
    requests: z.number(),
    tokensIn: z.number(),
    tokensOut: z.number(),
    costUsd: z.number(),
  })),
  byAgent: z.record(z.object({
    requests: z.number(),
    costUsd: z.number(),
  })),
});

export type CostReport = z.infer<typeof CostReportSchema>;

// ---------------------------------------------------------------------------
// Cost Tracker
// ---------------------------------------------------------------------------

export class CostTracker {
  private entries: CostEntry[] = [];

  /**
   * Calculate cost for a given model and token counts.
   */
  calculateCost(model: string, tokensIn: number, tokensOut: number): number {
    const pricing = MODEL_PRICING[model];
    if (!pricing) {
      console.warn(`Unknown model "${model}" — cost will be recorded as $0`);
      return 0;
    }
    return (tokensIn / 1000) * pricing.input + (tokensOut / 1000) * pricing.output;
  }

  /**
   * Record an AI action with automatic cost calculation.
   */
  record(params: {
    model: string;
    tokensIn: number;
    tokensOut: number;
    agent?: string;
    contextId?: string;
    action?: string;
    durationMs?: number;
  }): CostEntry {
    const costUsd = this.calculateCost(params.model, params.tokensIn, params.tokensOut);

    const entry: CostEntry = {
      timestamp: new Date(),
      model: params.model,
      tokensIn: params.tokensIn,
      tokensOut: params.tokensOut,
      costUsd,
      agent: params.agent,
      contextId: params.contextId,
      action: params.action,
      durationMs: params.durationMs,
    };

    this.entries.push(entry);
    return entry;
  }

  /**
   * Generate a summary report for a given time period.
   * Defaults to the last 24 hours.
   */
  report(from?: Date, to?: Date): CostReport {
    const now = new Date();
    const periodFrom = from ?? new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const periodTo = to ?? now;

    const filtered = this.entries.filter(
      (e) => e.timestamp >= periodFrom && e.timestamp <= periodTo,
    );

    const byModel: CostReport['byModel'] = {};
    const byAgent: CostReport['byAgent'] = {};

    let totalCostUsd = 0;
    let totalTokensIn = 0;
    let totalTokensOut = 0;

    for (const entry of filtered) {
      totalCostUsd += entry.costUsd;
      totalTokensIn += entry.tokensIn;
      totalTokensOut += entry.tokensOut;

      // By model
      if (!byModel[entry.model]) {
        byModel[entry.model] = { requests: 0, tokensIn: 0, tokensOut: 0, costUsd: 0 };
      }
      byModel[entry.model]!.requests++;
      byModel[entry.model]!.tokensIn += entry.tokensIn;
      byModel[entry.model]!.tokensOut += entry.tokensOut;
      byModel[entry.model]!.costUsd += entry.costUsd;

      // By agent
      const agentKey = entry.agent ?? 'unknown';
      if (!byAgent[agentKey]) {
        byAgent[agentKey] = { requests: 0, costUsd: 0 };
      }
      byAgent[agentKey]!.requests++;
      byAgent[agentKey]!.costUsd += entry.costUsd;
    }

    return {
      period: { from: periodFrom, to: periodTo },
      totalCostUsd: Math.round(totalCostUsd * 10000) / 10000,
      totalTokensIn,
      totalTokensOut,
      totalRequests: filtered.length,
      byModel,
      byAgent,
    };
  }

  /**
   * Format report as a human-readable string.
   */
  formatReport(costReport?: CostReport): string {
    const r = costReport ?? this.report();
    const lines: string[] = [];

    lines.push('=== AI Cost Report ===');
    lines.push(`Period: ${r.period.from.toISOString()} → ${r.period.to.toISOString()}`);
    lines.push(`Total: $${r.totalCostUsd.toFixed(4)} | ${r.totalRequests} requests | ${r.totalTokensIn + r.totalTokensOut} tokens`);
    lines.push('');

    lines.push('By Model:');
    for (const [model, stats] of Object.entries(r.byModel)) {
      lines.push(`  ${model}: $${stats.costUsd.toFixed(4)} (${stats.requests} req, ${stats.tokensIn + stats.tokensOut} tokens)`);
    }
    lines.push('');

    lines.push('By Agent:');
    for (const [agent, stats] of Object.entries(r.byAgent)) {
      lines.push(`  ${agent}: $${stats.costUsd.toFixed(4)} (${stats.requests} req)`);
    }

    return lines.join('\n');
  }

  /**
   * Get all entries (for persistence or export).
   */
  getEntries(): readonly CostEntry[] {
    return this.entries;
  }

  /**
   * Load entries (e.g., from a database or file on startup).
   */
  loadEntries(entries: CostEntry[]): void {
    this.entries.push(...entries);
  }

  /**
   * Clear all entries (e.g., after exporting to database).
   */
  clear(): void {
    this.entries = [];
  }
}
