# Rules: VMware Cloud Director Server

> **Read this before using any VCD tools.** These rules help AI assistants work safely with cloud infrastructure.

---

## Available Tools

### Read-only (safe)

| Tool | Description |
|------|-------------|
| `test_connection` | Test VCD connection and return session info |
| `get_org` | Get organization details (vDCs, catalogs, networks) |
| `list_vdcs` | List virtual data centers |
| `list_vms` | List all VMs (with optional name filter) |
| `get_vm` | Get detailed info about a specific VM |
| `list_vapps` | List vApps (VM groups) |
| `list_networks` | List organization networks |
| `list_edge_gateways` | List edge gateways (routers, firewall, NAT) |
| `get_firewall_rules` | Get firewall rules for a gateway |
| `get_nat_rules` | Get NAT rules for a gateway |
| `list_catalogs` | List catalogs (templates, ISOs) |
| `list_templates` | List available VM templates |
| `list_tasks` | Get recent operations/tasks |
| `list_events` | Get audit events log |
| `list_disks` | List independent/named disks |
| `get_vdc_resources` | Get vDC resource allocation (CPU, RAM, Storage) |
| `vm_console_url` | Get console access URL |
| `query` | Execute VCD Query API request |

### State-changing (⚠️ use with caution)

| Tool | Description | Requires Confirmation |
|------|-------------|-----------------------|
| `vm_power` | Power on/off/shutdown/reboot/reset/suspend a VM | Yes (for powerOff, reset) |
| `vapp_power` | Power on/off an entire vApp | Yes (for powerOff) |
| `create_snapshot` | Create a VM snapshot | No |
| `restore_snapshot` | ⚠️ Restore VM from snapshot (rollback) | Yes |
| `delete_snapshots` | ⚠️ Delete all VM snapshots | Yes |

---

## Constraints

### ALWAYS

- **ALWAYS** use `list_vms` or `list_vapps` first to verify the target before power operations
- **ALWAYS** prefer `shutdown` over `powerOff` — shutdown is graceful (guest OS), powerOff is hard
- **ALWAYS** create a snapshot before making changes to a VM (deployments, updates)
- **ALWAYS** confirm destructive actions by setting `confirm=true`
- **ALWAYS** check `list_tasks` after async operations to verify completion
- **ALWAYS** verify VM status before power operations (don't power on an already running VM)

### NEVER

- **NEVER** use `powerOff` or `reset` without explicit user confirmation
- **NEVER** delete snapshots without asking the user first
- **NEVER** assume VM IDs — always look them up with `list_vms` first
- **NEVER** perform power operations on production VMs without user confirmation
- **NEVER** restore snapshots without warning about data loss since the snapshot was taken

---

## Recommended Workflows

### Explore infrastructure

```
test_connection → list_vdcs → list_vms → get_vm
```

### Before deployment

```
list_vms → create_snapshot → [deploy] → list_tasks
```

### Rollback after failed deployment

```
list_tasks (verify failure) → restore_snapshot(confirm=true) → list_tasks
```

### Check networking

```
list_networks → list_edge_gateways → get_firewall_rules / get_nat_rules
```

### Graceful VM restart

```
get_vm (check status) → vm_power(action="shutdown") → list_tasks → vm_power(action="powerOn")
```

---

## VCD Query API

The `query` tool supports these query types:

| Type | Description |
|------|-------------|
| `vm` | Virtual machines |
| `vApp` | vApps (VM groups) |
| `orgVdc` | Virtual data centers |
| `orgVdcNetwork` | Organization networks |
| `edgeGateway` | Edge gateways |
| `catalog` | Catalogs |
| `vAppTemplate` | VM templates |
| `task` | Operations/tasks |
| `event` | Audit events |
| `disk` | Independent disks |
| `media` | ISO images and media files |

### FIQL Filter Syntax

Filters use FIQL (Feed Item Query Language):

```
name==my-vm                        # exact match
name==*prod*                       # wildcard
status==4                          # powered on (status code)
name==*web*;status==4              # AND conditions
creationDate=gt=2024-01-01T00:00   # greater than date
```

### VM Status Codes

| Code | Status |
|------|--------|
| -1 | FAILED_CREATION |
| 0 | UNRESOLVED |
| 1 | RESOLVED |
| 3 | SUSPENDED |
| 4 | POWERED_ON |
| 8 | POWERED_OFF |
| 10 | INCONSISTENT_STATE |

---

## Error Handling

| Error | Cause | Fix |
|-------|-------|-----|
| "VCD authentication failed" | Wrong credentials or expired session | Check VCD_URL, VCD_ORG, VCD_USERNAME, VCD_PASSWORD |
| "403 Forbidden" | Insufficient permissions | Contact VCD admin for access |
| "404 Not Found" | Wrong VM/vApp ID | Verify with `list_vms` or `list_vapps` |
| "Operation started" (202) | Async operation | Check progress with `list_tasks` |
| "Invalid power state" | VM already in target state | Check current status with `get_vm` first |

---

## Safety Guidelines for AI Assistants

1. **Infrastructure is critical** — mistakes affect running services and users
2. **Always confirm** — before any state-changing operation, describe what will happen
3. **Snapshot first** — before deployments or updates, create a snapshot
4. **Graceful over hard** — prefer `shutdown` over `powerOff`, `reboot` over `reset`
5. **Verify success** — after operations, check `list_tasks` for completion
6. **Report clearly** — show VM names and statuses, not just raw IDs
7. **Warn about production** — if a VM name suggests production, add extra warnings
