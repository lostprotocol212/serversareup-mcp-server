# AGENTS.md — serversareup-mcp-server

- Keep handlers wired through `ok(...)` so `_format: "toon"` & `SAU_MCP_FORMAT=toon` work universally.
- All `exec_instance` payloads pass `evaluateCommandGuardrail` and `redactSecretsInPayload`.
