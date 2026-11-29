---
name: serversareup-mcp
description: Operate Servers Are Up Linux/Windows VPS, Docker containers, Virtual Datacenters, Backups, and short-lived Ed25519 SSH leases via MCP.
---

# @serversareup/mcp-server Agent Skill

1. Prefer Hosted Streamable HTTP MCP at `https://serversareup.com/api/mcp/v1` (supports `?format=toon` for 30-50% fewer tokens) or run stdio bridge `npx @serversareup/mcp-server` with `SAU_API_TOKEN`.
2. Pass `_format: "toon"` on read-heavy tool calls (`list_instances`, `get_catalog`, `list_backup_sources`) or set `SAU_MCP_FORMAT=toon`.
3. Every `exec_instance` call passes through `ops-cage` destructive guardrails and response secret redaction automatically.
4. Use `get_instance_access` or short-lived SSH leases rather than storing static root private keys.
