/**
 * VMware Cloud Director MCP Server
 *
 * Gives AI assistants access to VMware Cloud Director (VCD) infrastructure.
 * Provides tools for managing VMs, vApps, networks, snapshots, and more.
 *
 * Configuration via environment variables:
 *   VCD_URL         — VCD API base URL (e.g., https://vcd.example.com)
 *   VCD_ORG         — Organization name
 *   VCD_USERNAME    — Username for authentication
 *   VCD_PASSWORD    — Password (or use VCD_PASSWORD_FILE)
 *   VCD_API_VERSION — API version (default: 38.1)
 *
 * Usage:
 *   npx tsx mcp/vcloud-server.ts
 *
 * In mcp.json:
 *   { "command": "npx", "args": ["tsx", "./mcp/vcloud-server.ts"],
 *     "env": { "VCD_URL": "https://vcd.example.com", "VCD_ORG": "my-org", ... } }
 */

import { readFileSync } from 'node:fs';
import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio.js';
import * as z from 'zod/v4';

// ---------------------------------------------------------------------------
// Configuration
// ---------------------------------------------------------------------------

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

const VCD_URL = process.env['VCD_URL'] ?? '';
const VCD_ORG = process.env['VCD_ORG'] ?? '';
const VCD_USERNAME = process.env['VCD_USERNAME'] ?? '';
const VCD_PASSWORD = getSecret('VCD_PASSWORD') ?? '';
const VCD_API_VERSION = process.env['VCD_API_VERSION'] ?? '38.1';

// ---------------------------------------------------------------------------
// VCD API Client
// ---------------------------------------------------------------------------

let sessionToken: string | null = null;
let tokenExpiresAt = 0;

/**
 * Authenticate with VCD and obtain a session token (JWT).
 * Uses Basic auth with org@user credentials.
 */
async function authenticate(): Promise<string> {
  // Reuse token if still valid (with 60s buffer)
  if (sessionToken && Date.now() < tokenExpiresAt - 60_000) {
    return sessionToken;
  }

  const credentials = `${VCD_USERNAME}@${VCD_ORG}:${VCD_PASSWORD}`;
  const encoded = Buffer.from(credentials).toString('base64');

  const response = await fetch(`${VCD_URL}/api/sessions`, {
    method: 'POST',
    headers: {
      Accept: `application/*+json;version=${VCD_API_VERSION}`,
      Authorization: `Basic ${encoded}`,
    },
  });

  if (!response.ok) {
    throw new Error(`VCD authentication failed: ${response.status} ${response.statusText}`);
  }

  // Extract token — VCD returns JWT in x-vmware-vcloud-access-token header
  const jwt = response.headers.get('x-vmware-vcloud-access-token');
  const legacyToken = response.headers.get('x-vcloud-authorization');
  sessionToken = jwt ?? legacyToken;

  if (!sessionToken) {
    throw new Error('VCD authentication succeeded but no token was returned');
  }

  // Default session lifetime: 30 minutes
  tokenExpiresAt = Date.now() + 30 * 60 * 1000;
  return sessionToken;
}

/**
 * Make an authenticated request to the VCD API.
 */
async function vcdRequest(
  path: string,
  options: { method?: string; body?: unknown; accept?: string } = {},
): Promise<unknown> {
  const token = await authenticate();
  const { method = 'GET', body, accept } = options;

  const headers: Record<string, string> = {
    Accept: accept ?? `application/*+json;version=${VCD_API_VERSION}`,
    Authorization: `Bearer ${token}`,
  };

  if (body) {
    headers['Content-Type'] = 'application/*+json';
  }

  const response = await fetch(`${VCD_URL}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`VCD API error ${response.status}: ${response.statusText}\n${text}`);
  }

  // Some operations return 202 (async task)
  if (response.status === 202) {
    const taskUrl = response.headers.get('location');
    return { status: 'accepted', taskUrl, message: 'Operation started. Track via task URL.' };
  }

  // Some operations return 204 (no content)
  if (response.status === 204) {
    return { status: 'success', message: 'Operation completed.' };
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (contentType.includes('json')) {
    return response.json();
  }

  return { status: 'success', body: await response.text() };
}

/**
 * Execute a VCD Query API request.
 */
async function vcdQuery(
  queryType: string,
  options: { filter?: string; pageSize?: number; sortDesc?: string } = {},
): Promise<unknown> {
  const params = new URLSearchParams({
    type: queryType,
    format: 'records',
    pageSize: String(options.pageSize ?? 25),
  });

  if (options.filter) params.set('filter', options.filter);
  if (options.sortDesc) params.set('sortDesc', options.sortDesc);

  return vcdRequest(`/api/query?${params.toString()}`);
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function extractId(href: string): string {
  // VCD URIs look like: urn:vcloud:vm:abc123 or https://.../api/vApp/vm-abc123
  const urnMatch = href.match(/urn:vcloud:\w+:([a-f0-9-]+)/);
  if (urnMatch) return urnMatch[0]!;

  const pathMatch = href.match(/\/(vm-[a-f0-9-]+|vapp-[a-f0-9-]+|[a-f0-9-]{36})/);
  return pathMatch ? pathMatch[1]! : href;
}

interface VcdRecord {
  name?: string;
  status?: string | number;
  [key: string]: unknown;
}

function formatRecords(records: VcdRecord[], fields: string[]): string {
  if (!records || records.length === 0) return 'No records found.';

  const header = fields.join(' | ');
  const separator = fields.map((f) => '-'.repeat(f.length)).join('-+-');
  const rows = records.map((r) =>
    fields.map((f) => String(r[f] ?? '—')).join(' | '),
  );

  return [header, separator, ...rows].join('\n');
}

// VM status codes → human-readable names
const VM_STATUS: Record<number, string> = {
  [-1]: 'FAILED_CREATION',
  0: 'UNRESOLVED',
  1: 'RESOLVED',
  3: 'SUSPENDED',
  4: 'POWERED_ON',
  8: 'POWERED_OFF',
  10: 'INCONSISTENT_STATE',
};

function resolveVmStatus(code: number | string): string {
  const num = typeof code === 'string' ? parseInt(code, 10) : code;
  return VM_STATUS[num] ?? `UNKNOWN(${code})`;
}

// ---------------------------------------------------------------------------
// MCP Server
// ---------------------------------------------------------------------------

const server = new McpServer(
  { name: 'vcloud', version: '1.0.0' },
  { capabilities: { tools: {}, logging: {} } },
);

// --- Tool: test_connection ---------------------------------------------------

server.tool(
  'test_connection',
  'Test the connection to VMware Cloud Director and return session info',
  {},
  async () => {
    try {
      await authenticate();
      const org = await vcdRequest(`/api/org`);
      return {
        content: [
          {
            type: 'text',
            text: `Connected to VCD: ${VCD_URL}\nOrganization: ${VCD_ORG}\n\n${JSON.stringify(org, null, 2)}`,
          },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return {
        content: [{ type: 'text', text: `Connection failed: ${message}` }],
        isError: true,
      };
    }
  },
);

// --- Tool: get_org -----------------------------------------------------------

server.tool(
  'get_org',
  'Get organization details including vDCs, catalogs, and networks',
  {},
  async () => {
    try {
      const org = await vcdRequest(`/api/org`);
      return {
        content: [{ type: 'text', text: JSON.stringify(org, null, 2) }],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return {
        content: [{ type: 'text', text: `Error: ${message}` }],
        isError: true,
      };
    }
  },
);

// --- Tool: list_vdcs ---------------------------------------------------------

server.tool(
  'list_vdcs',
  'List all virtual data centers (vDC) in the organization',
  {},
  async () => {
    try {
      const result = (await vcdQuery('orgVdc')) as { record?: VcdRecord[] };
      const records = result.record ?? [];
      const text = formatRecords(records, [
        'name',
        'status',
        'numberOfVApps',
        'numberOfVMs',
        'cpuAllocationMhz',
        'memoryAllocationMB',
      ]);
      return { content: [{ type: 'text', text }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: list_vms ----------------------------------------------------------

server.tool(
  'list_vms',
  'List all virtual machines in the organization',
  {
    filter_name: z
      .string()
      .default('')
      .describe('Optional: filter VMs by name (substring match)'),
    page_size: z
      .number()
      .min(1)
      .max(100)
      .default(50)
      .describe('Number of results (max 100)'),
  },
  async ({ filter_name, page_size }) => {
    try {
      const filter = filter_name ? `name==*${filter_name}*` : undefined;
      const result = (await vcdQuery('vm', { filter, pageSize: page_size })) as {
        record?: VcdRecord[];
      };
      const records = (result.record ?? []).map((r) => ({
        ...r,
        status: resolveVmStatus(r.status as number),
      }));

      const text = formatRecords(records, [
        'name',
        'status',
        'numberOfCpus',
        'memoryMB',
        'containerName',
        'vdc',
      ]);
      return { content: [{ type: 'text', text: `${records.length} VMs found.\n\n${text}` }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: get_vm ------------------------------------------------------------

server.tool(
  'get_vm',
  'Get detailed information about a specific VM by ID',
  {
    vm_id: z.string().describe('VM ID (e.g., urn:vcloud:vm:xxx or vm-xxx)'),
  },
  async ({ vm_id }) => {
    try {
      const path = vm_id.startsWith('urn:') ? `/api/vApp/${vm_id}` : `/api/vApp/vm-${vm_id}`;
      const vm = await vcdRequest(path);
      return { content: [{ type: 'text', text: JSON.stringify(vm, null, 2) }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: vm_power ----------------------------------------------------------

server.tool(
  'vm_power',
  'Perform a power operation on a VM (powerOn, powerOff, shutdown, reboot, reset, suspend)',
  {
    vm_id: z.string().describe('VM ID (e.g., urn:vcloud:vm:xxx or vm-xxx)'),
    action: z
      .enum(['powerOn', 'powerOff', 'shutdown', 'reboot', 'reset', 'suspend'])
      .describe('Power action to perform'),
    confirm: z
      .boolean()
      .default(false)
      .describe('Required confirmation for destructive actions (powerOff, reset)'),
  },
  async ({ vm_id, action, confirm }) => {
    // Require confirmation for destructive actions
    const destructive = ['powerOff', 'reset'];
    if (destructive.includes(action) && !confirm) {
      return {
        content: [
          {
            type: 'text',
            text: `⚠️ "${action}" is a destructive action. Set confirm=true to proceed.\n` +
              `Use "shutdown" for graceful OS shutdown instead of "powerOff".`,
          },
        ],
      };
    }

    try {
      // Map action names to VCD API action paths
      const actionMap: Record<string, string> = {
        powerOn: 'power/action/powerOn',
        powerOff: 'power/action/powerOff',
        shutdown: 'power/action/shutdown',
        reboot: 'power/action/reboot',
        reset: 'power/action/reset',
        suspend: 'power/action/suspend',
      };

      const basePath = vm_id.startsWith('urn:')
        ? `/api/vApp/${vm_id}`
        : `/api/vApp/vm-${vm_id}`;

      const result = await vcdRequest(`${basePath}/${actionMap[action]}`, { method: 'POST' });
      return {
        content: [
          { type: 'text', text: `✅ "${action}" executed on VM ${vm_id}.\n\n${JSON.stringify(result, null, 2)}` },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: list_vapps --------------------------------------------------------

server.tool(
  'list_vapps',
  'List all vApps (groups of VMs) in the organization',
  {
    page_size: z
      .number()
      .min(1)
      .max(100)
      .default(50)
      .describe('Number of results (max 100)'),
  },
  async ({ page_size }) => {
    try {
      const result = (await vcdQuery('vApp', { pageSize: page_size })) as {
        record?: VcdRecord[];
      };
      const records = (result.record ?? []).map((r) => ({
        ...r,
        status: resolveVmStatus(r.status as number),
      }));
      const text = formatRecords(records, [
        'name',
        'status',
        'numberOfVMs',
        'vdc',
        'creationDate',
      ]);
      return { content: [{ type: 'text', text: `${records.length} vApps found.\n\n${text}` }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: vapp_power --------------------------------------------------------

server.tool(
  'vapp_power',
  'Perform a power operation on an entire vApp (all VMs in the group)',
  {
    vapp_id: z.string().describe('vApp ID (e.g., urn:vcloud:vapp:xxx or vapp-xxx)'),
    action: z.enum(['powerOn', 'powerOff']).describe('Power action'),
    confirm: z
      .boolean()
      .default(false)
      .describe('Required confirmation for powerOff'),
  },
  async ({ vapp_id, action, confirm }) => {
    if (action === 'powerOff' && !confirm) {
      return {
        content: [
          {
            type: 'text',
            text: '⚠️ Powering off an entire vApp will stop ALL VMs. Set confirm=true to proceed.',
          },
        ],
      };
    }

    try {
      const basePath = vapp_id.startsWith('urn:')
        ? `/api/vApp/${vapp_id}`
        : `/api/vApp/vapp-${vapp_id}`;

      const actionPath = action === 'powerOn' ? 'power/action/powerOn' : 'power/action/powerOff';
      const result = await vcdRequest(`${basePath}/${actionPath}`, { method: 'POST' });
      return {
        content: [
          { type: 'text', text: `✅ "${action}" executed on vApp ${vapp_id}.\n\n${JSON.stringify(result, null, 2)}` },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: list_networks -----------------------------------------------------

server.tool(
  'list_networks',
  'List all organization networks (Org VDC Networks)',
  {
    page_size: z
      .number()
      .min(1)
      .max(100)
      .default(50)
      .describe('Number of results (max 100)'),
  },
  async ({ page_size }) => {
    try {
      const result = (await vcdQuery('orgVdcNetwork', { pageSize: page_size })) as {
        record?: VcdRecord[];
      };
      const records = result.record ?? [];
      const text = formatRecords(records, [
        'name',
        'networkType',
        'gateway',
        'netmask',
        'dns1',
        'isShared',
      ]);
      return { content: [{ type: 'text', text: `${records.length} networks found.\n\n${text}` }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: list_edge_gateways ------------------------------------------------

server.tool(
  'list_edge_gateways',
  'List Edge Gateways (routers, firewall, NAT) in the organization',
  {},
  async () => {
    try {
      const result = (await vcdQuery('edgeGateway')) as { record?: VcdRecord[] };
      const records = result.record ?? [];
      const text = formatRecords(records, [
        'name',
        'vdc',
        'numberOfExtNetworks',
        'numberOfOrgNetworks',
        'gatewayStatus',
        'haStatus',
      ]);
      return { content: [{ type: 'text', text }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: get_firewall_rules ------------------------------------------------

server.tool(
  'get_firewall_rules',
  'Get firewall rules for an Edge Gateway',
  {
    gateway_id: z.string().describe('Edge Gateway ID'),
  },
  async ({ gateway_id }) => {
    try {
      const path = gateway_id.startsWith('urn:')
        ? `/cloudapi/1.0.0/edgeGateways/${gateway_id}/firewall/rules`
        : `/cloudapi/1.0.0/edgeGateways/urn:vcloud:gateway:${gateway_id}/firewall/rules`;

      const result = await vcdRequest(path);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: get_nat_rules -----------------------------------------------------

server.tool(
  'get_nat_rules',
  'Get NAT rules for an Edge Gateway',
  {
    gateway_id: z.string().describe('Edge Gateway ID'),
  },
  async ({ gateway_id }) => {
    try {
      const path = gateway_id.startsWith('urn:')
        ? `/cloudapi/1.0.0/edgeGateways/${gateway_id}/nat/rules`
        : `/cloudapi/1.0.0/edgeGateways/urn:vcloud:gateway:${gateway_id}/nat/rules`;

      const result = await vcdRequest(path);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: create_snapshot ---------------------------------------------------

server.tool(
  'create_snapshot',
  'Create a snapshot of a VM (useful before deployments or updates)',
  {
    vm_id: z.string().describe('VM ID'),
    name: z.string().default('snapshot').describe('Snapshot name'),
    description: z.string().default('Created via MCP').describe('Snapshot description'),
    include_memory: z.boolean().default(false).describe('Include memory state'),
  },
  async ({ vm_id, name, description, include_memory }) => {
    try {
      const basePath = vm_id.startsWith('urn:')
        ? `/api/vApp/${vm_id}`
        : `/api/vApp/vm-${vm_id}`;

      const result = await vcdRequest(`${basePath}/action/createSnapshot`, {
        method: 'POST',
        body: {
          CreateSnapshotParams: {
            name,
            description,
            memory: include_memory,
            quiesce: true,
          },
        },
      });

      return {
        content: [
          { type: 'text', text: `✅ Snapshot "${name}" created for VM ${vm_id}.\n\n${JSON.stringify(result, null, 2)}` },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: restore_snapshot --------------------------------------------------

server.tool(
  'restore_snapshot',
  '⚠️ Restore a VM from its snapshot (rollback to previous state)',
  {
    vm_id: z.string().describe('VM ID'),
    confirm: z.boolean().default(false).describe('Confirm this destructive action'),
  },
  async ({ vm_id, confirm }) => {
    if (!confirm) {
      return {
        content: [
          {
            type: 'text',
            text: '⚠️ Restoring a snapshot will revert the VM to a previous state. ' +
              'Any changes since the snapshot will be LOST. Set confirm=true to proceed.',
          },
        ],
      };
    }

    try {
      const basePath = vm_id.startsWith('urn:')
        ? `/api/vApp/${vm_id}`
        : `/api/vApp/vm-${vm_id}`;

      const result = await vcdRequest(`${basePath}/action/revertToCurrentSnapshot`, {
        method: 'POST',
      });

      return {
        content: [
          { type: 'text', text: `✅ VM ${vm_id} restored from snapshot.\n\n${JSON.stringify(result, null, 2)}` },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: delete_snapshots --------------------------------------------------

server.tool(
  'delete_snapshots',
  'Delete all snapshots of a VM',
  {
    vm_id: z.string().describe('VM ID'),
    confirm: z.boolean().default(false).describe('Confirm deletion'),
  },
  async ({ vm_id, confirm }) => {
    if (!confirm) {
      return {
        content: [
          {
            type: 'text',
            text: '⚠️ This will delete ALL snapshots for the VM. Set confirm=true to proceed.',
          },
        ],
      };
    }

    try {
      const basePath = vm_id.startsWith('urn:')
        ? `/api/vApp/${vm_id}`
        : `/api/vApp/vm-${vm_id}`;

      const result = await vcdRequest(`${basePath}/action/removeAllSnapshots`, {
        method: 'POST',
      });

      return {
        content: [
          { type: 'text', text: `✅ All snapshots deleted for VM ${vm_id}.\n\n${JSON.stringify(result, null, 2)}` },
        ],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: list_catalogs -----------------------------------------------------

server.tool(
  'list_catalogs',
  'List catalogs (VM template and ISO storage)',
  {},
  async () => {
    try {
      const result = (await vcdQuery('catalog')) as { record?: VcdRecord[] };
      const records = result.record ?? [];
      const text = formatRecords(records, [
        'name',
        'isPublished',
        'isShared',
        'numberOfVAppTemplates',
        'numberOfMedia',
        'ownerName',
      ]);
      return { content: [{ type: 'text', text }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: list_templates ----------------------------------------------------

server.tool(
  'list_templates',
  'List VM templates (vApp Templates) available in catalogs',
  {
    page_size: z
      .number()
      .min(1)
      .max(100)
      .default(50)
      .describe('Number of results (max 100)'),
  },
  async ({ page_size }) => {
    try {
      const result = (await vcdQuery('vAppTemplate', { pageSize: page_size })) as {
        record?: VcdRecord[];
      };
      const records = result.record ?? [];
      const text = formatRecords(records, [
        'name',
        'status',
        'catalogName',
        'storageProfileName',
        'ownerName',
        'creationDate',
      ]);
      return { content: [{ type: 'text', text: `${records.length} templates found.\n\n${text}` }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: list_tasks --------------------------------------------------------

server.tool(
  'list_tasks',
  'Get recent operations/tasks in the organization',
  {
    page_size: z
      .number()
      .min(1)
      .max(50)
      .default(25)
      .describe('Number of results (max 50)'),
  },
  async ({ page_size }) => {
    try {
      const result = (await vcdQuery('task', {
        pageSize: page_size,
        sortDesc: 'startDate',
      })) as { record?: VcdRecord[] };
      const records = result.record ?? [];
      const text = formatRecords(records, [
        'name',
        'status',
        'objectName',
        'objectType',
        'startDate',
        'endDate',
        'ownerName',
      ]);
      return { content: [{ type: 'text', text }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: list_events -------------------------------------------------------

server.tool(
  'list_events',
  'Get recent audit events from the organization',
  {
    page_size: z
      .number()
      .min(1)
      .max(50)
      .default(25)
      .describe('Number of results (max 50)'),
  },
  async ({ page_size }) => {
    try {
      const result = (await vcdQuery('event', {
        pageSize: page_size,
        sortDesc: 'timeStamp',
      })) as { record?: VcdRecord[] };
      const records = result.record ?? [];
      const text = formatRecords(records, [
        'eventType',
        'entityName',
        'entityType',
        'userName',
        'timeStamp',
        'eventStatus',
      ]);
      return { content: [{ type: 'text', text }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: vm_console_url ----------------------------------------------------

server.tool(
  'vm_console_url',
  'Get a console access URL for a VM (VMRC/WebMKS)',
  {
    vm_id: z.string().describe('VM ID'),
  },
  async ({ vm_id }) => {
    try {
      const basePath = vm_id.startsWith('urn:')
        ? `/api/vApp/${vm_id}`
        : `/api/vApp/vm-${vm_id}`;

      const result = await vcdRequest(`${basePath}/screen/action/acquireTicket`, {
        method: 'POST',
      });

      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: get_vdc_resources -------------------------------------------------

server.tool(
  'get_vdc_resources',
  'Get resource allocation details for a vDC (CPU, RAM, Storage)',
  {
    vdc_id: z.string().describe('vDC ID'),
  },
  async ({ vdc_id }) => {
    try {
      const path = vdc_id.startsWith('urn:')
        ? `/api/vdc/${vdc_id}`
        : `/api/vdc/${vdc_id}`;

      const result = await vcdRequest(path);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: list_disks --------------------------------------------------------

server.tool(
  'list_disks',
  'List independent/named disks in the organization',
  {
    page_size: z
      .number()
      .min(1)
      .max(100)
      .default(50)
      .describe('Number of results (max 100)'),
  },
  async ({ page_size }) => {
    try {
      const result = (await vcdQuery('disk', { pageSize: page_size })) as {
        record?: VcdRecord[];
      };
      const records = result.record ?? [];
      const text = formatRecords(records, [
        'name',
        'sizeB',
        'status',
        'storageProfileName',
        'vdc',
        'isAttached',
      ]);
      return { content: [{ type: 'text', text: `${records.length} disks found.\n\n${text}` }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Error: ${message}` }], isError: true };
    }
  },
);

// --- Tool: query -------------------------------------------------------------

server.tool(
  'query',
  'Execute a VCD Query API request for advanced filtering',
  {
    query_type: z
      .string()
      .describe('Query type (e.g., vm, vApp, orgVdc, orgVdcNetwork, catalog, task, event, disk)'),
    filter: z
      .string()
      .default('')
      .describe('Optional FIQL filter expression (e.g., "name==my-vm;status==4")'),
    page_size: z
      .number()
      .min(1)
      .max(100)
      .default(25)
      .describe('Number of results (max 100)'),
    sort_desc: z
      .string()
      .default('')
      .describe('Optional field to sort by descending (e.g., "startDate")'),
  },
  async ({ query_type, filter, page_size, sort_desc }) => {
    try {
      const result = await vcdQuery(query_type, {
        filter: filter || undefined,
        pageSize: page_size,
        sortDesc: sort_desc || undefined,
      });

      return {
        content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return { content: [{ type: 'text', text: `Query error: ${message}` }], isError: true };
    }
  },
);

// ---------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------

async function main(): Promise<void> {
  // Validate required configuration
  if (!VCD_URL) {
    console.error('Error: VCD_URL environment variable is required');
    process.exit(1);
  }
  if (!VCD_ORG) {
    console.error('Error: VCD_ORG environment variable is required');
    process.exit(1);
  }
  if (!VCD_USERNAME) {
    console.error('Error: VCD_USERNAME environment variable is required');
    process.exit(1);
  }
  if (!VCD_PASSWORD) {
    console.error('Error: VCD_PASSWORD (or VCD_PASSWORD_FILE) is required');
    process.exit(1);
  }

  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error(`VMware Cloud Director MCP server started (stdio) → ${VCD_URL}`);
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
