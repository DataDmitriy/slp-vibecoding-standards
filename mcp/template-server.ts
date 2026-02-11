/**
 * MCP Server Template
 *
 * Minimal starting point for building your own MCP server.
 * Copy this file, rename it, add your tools.
 *
 * This template includes:
 *   - Server initialization with stdio transport
 *   - A sample "hello" tool with Zod validation
 *   - Secret reading helper (env var or file)
 *   - Error handling pattern
 *
 * Usage:
 *   npx tsx mcp/template-server.ts
 *
 * In mcp.json:
 *   { "command": "npx", "args": ["tsx", "./mcp/template-server.ts"] }
 */

import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio.js';
import * as z from 'zod/v4';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/**
 * Read a secret from an environment variable, or from a file pointed to by
 * `${envVar}_FILE`. This pattern lets you store secrets outside the repo.
 *
 * Examples:
 *   MY_API_KEY=abc123                → returns "abc123"
 *   MY_API_KEY_FILE=/secrets/key.txt → reads file, returns trimmed content
 */
function getSecret(envVar: string): string | undefined {
  const direct = process.env[envVar];
  if (direct) return direct;

  const filePath = process.env[`${envVar}_FILE`];
  if (filePath) {
    try {
      return readFileSync(filePath, 'utf-8').trim();
    } catch {
      return undefined;
    }
  }

  return undefined;
}

// ---------------------------------------------------------------------------
// MCP Server
// ---------------------------------------------------------------------------

const server = new McpServer(
  {
    name: 'my-server',          // ← change this
    version: '1.0.0',
  },
  {
    capabilities: { tools: {} },
  },
);

// ---------------------------------------------------------------------------
// Tools — add your tools here
// ---------------------------------------------------------------------------

// Example: a simple greeting tool
server.tool(
  'hello',
  'Say hello to someone',
  {
    name: z.string().min(1).describe('Name of the person to greet'),
  },
  async ({ name }) => {
    return {
      content: [{ type: 'text', text: `Hello, ${name}! 👋` }],
    };
  },
);

// Example: a tool that uses an external API key
server.tool(
  'search',
  'Search for something using an external API',
  {
    query: z.string().min(1).describe('Search query'),
    limit: z.number().min(1).max(50).default(10).describe('Max results'),
  },
  async ({ query, limit }) => {
    const apiKey = getSecret('SEARCH_API_KEY');
    if (!apiKey) {
      return {
        content: [{ type: 'text', text: 'Error: SEARCH_API_KEY is not configured.' }],
        isError: true,
      };
    }

    try {
      // Replace with your actual API call
      const response = await fetch(`https://api.example.com/search?q=${encodeURIComponent(query)}&limit=${limit}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });

      if (!response.ok) {
        throw new Error(`API returned ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      return {
        content: [{ type: 'text', text: JSON.stringify(data, null, 2) }],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return {
        content: [{ type: 'text', text: `Search failed: ${message}` }],
        isError: true,
      };
    }
  },
);

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('MCP server started (stdio)');
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
