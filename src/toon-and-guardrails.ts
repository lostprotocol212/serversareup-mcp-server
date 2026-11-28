/**
 * Standalone TOON & Ops-Cage Guardrails for @serversareup/mcp-server (stdio/npm distribution).
 */

export type McpFormat = 'json' | 'toon';

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === 'object' && !Array.isArray(v));
}

function isScalar(v: unknown): v is string | number | boolean | null | undefined {
  return v === null || v === undefined || typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean';
}

function fmtScalar(v: string | number | boolean | null | undefined): string {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'boolean' || typeof v === 'number') return String(v);
  const s = String(v);
  if (!s.length || /[\r\n,"]|^\s|\s$/.test(s) || /^(?:true|false|null|-?\d+(?:\.\d+)?)$/.test(s) || !/^[A-Za-z0-9_./:-][A-Za-z0-9_ ./:-]{0,160}$/.test(s)) {
    return JSON.stringify(s);
  }
  return s;
}

export function encodeToon(value: unknown, indent = 0, keyName?: string): string {
  const pad = '  '.repeat(indent);
  if (isScalar(value)) {
    return keyName !== undefined ? `${pad}${keyName}: ${fmtScalar(value)}` : `${pad}${fmtScalar(value)}`;
  }
  if (Array.isArray(value)) {
    if (value.length >= 2 && value.every((r) => isRecord(r))) {
      const cols = Object.keys(value[0] as Record<string, unknown>);
      if (cols.length > 0 && value.every((r) => {
        const k = Object.keys(r as Record<string, unknown>);
        return k.length === cols.length && cols.every((c, idx) => k[idx] === c && isScalar((r as Record<string, unknown>)[c]));
      })) {
        const header = `${pad}${keyName ?? 'items'}[${value.length}]{${cols.join(',')}}:`;
        const rowPad = '  '.repeat(indent + 1);
        const rows = value.map((r) => `${rowPad}${cols.map((c) => fmtScalar((r as Record<string, unknown>)[c] as string | number | boolean | null)).join(',')}`);
        return [header, ...rows].join('\n');
      }
    }
    const header = `${pad}${keyName !== undefined ? `${keyName}[${value.length}]:` : `[${value.length}]:`}`;
    if (!value.length) return `${header} []`;
    return [header, ...value.map((item) => {
      const sub = encodeToon(item, indent + 1).split('\n');
      sub[0] = `${'  '.repeat(indent + 1)}- ${sub[0].trimStart()}`;
      return sub.join('\n');
    })].join('\n');
  }
  if (isRecord(value)) {
    const entries = Object.entries(value).filter(([, v]) => v !== undefined);
    if (!entries.length) return keyName !== undefined ? `${pad}${keyName}: {}` : `${pad}{}`;
    const lines = keyName !== undefined ? [`${pad}${keyName}:`] : [];
    const childIndent = keyName !== undefined ? indent + 1 : indent;
    for (const [k, v] of entries) lines.push(encodeToon(v, childIndent, k));
    return lines.join('\n');
  }
  return keyName !== undefined ? `${pad}${keyName}: ${JSON.stringify(value)}` : `${pad}${JSON.stringify(value)}`;
}

export function evaluateCommandGuardrail(command: string | readonly string[]): string | null {
  const raw = Array.isArray(command) ? command.join(' ') : String(command ?? '');
  const cmd = raw.slice(0, 16384);
  const compact = cmd.slice(0, 4096).replace(/\s+/g, '');
  if (
    compact.includes(':(){:|:&};:') ||
    compact.includes(':(){:|:&};') ||
    compact.includes('.(){.|.&};.') ||
    /function\s+[a-z0-9_]+\s*\(\)\s*\{\s*[a-z0-9_]+\s*\|\s*[a-z0-9_]+\s*&\s*\}/i.test(compact)
  ) {
    return 'Fork-bomb construct is blocked.';
  }
  if (
    (cmd.includes('--no-preserve-root') && /\brm\b/.test(cmd)) ||
    /(?:^|[;&|(\s])(?:sudo[ \t]+)?(?:\/(?:usr\/)?bin\/)?rm[ \t]+(?:-[a-zA-Z]*[rR][a-zA-Z]*f[a-zA-Z]*|-[a-zA-Z]*f[a-zA-Z]*[rR][a-zA-Z]*|--recursive[ \t]+--force|--force[ \t]+--recursive)[ \t]+(?:-[^\s]{1,32}[ \t]+)*\/(?:\*|[ \t;|&)]|$)/.test(cmd)
  ) {
    return 'Destructive recursive root filesystem removal (`rm -rf /`) is blocked.';
  }
  if (/(?:^|[;&|(\s])(?:sudo[ \t]+)?find[ \t]+\/(?:\*|[ \t])[ \t]*(?:-[^\r\n;]{0,160}[ \t])?(?:-delete|-exec(?:dir)?[ \t]+(?:\/bin\/)?rm\b)/.test(cmd)) {
    return 'Recursive root `find / -delete` deletion is blocked.';
  }
  if (
    /(?:^|[;&|(\s])(?:sudo[ \t]+)?(?:mkfs(?:\.[a-z0-9]+)?|wipefs|blkdiscard|shred)\b[^\r\n;]{0,160}\/dev\/(?:[sv]d[a-z]\d*|xvd[a-z]\d*|nvme\d+n\d+(?:p\d+)?|mmcblk\d+(?:p\d+)?|loop\d+)/.test(cmd) ||
    /(?:^|[;&|(\s])(?:sudo[ \t]+)?dd\b[^\r\n;]{0,160}\bof=\/dev\/(?:[sv]d[a-z]\d*|xvd[a-z]\d*|nvme\d+n\d+(?:p\d+)?|mmcblk\d+(?:p\d+)?)/.test(cmd)
  ) {
    return 'Raw block device formatting/overwrite is blocked.';
  }
  if (/(?:^|[;&|(\s])(?:sudo[ \t]+)?(?:chmod|chown)[ \t]+[^\r\n;]{0,64}-[a-zA-Z]*R[a-zA-Z]*[ \t]+[^\r\n;]{1,64}[ \t]+\/(?:[ \t;|&;]|$)/.test(cmd)) {
    return 'Recursive permission/ownership change on `/` is blocked.';
  }
  if (/\b(?:curl|wget)\b[^\r\n|;]{1,256}\|\s*(?:sudo\s+)?(?:\/(?:usr\/)?bin\/)?(?:ba|da|z|k)?sh\b/.test(cmd)) {
    return 'Unverified remote pipe-to-shell (`curl|sh` / `wget|bash`) is blocked.';
  }
  return null;
}

export function redactSecretsInPayload(payload: unknown): unknown {
  if (typeof payload === 'string') {
    return payload
      .replace(/-----BEGIN [A-Z0-9 ]{1,48}PRIVATE KEY-----[\s\S]{1,16384}?-----END [A-Z0-9 ]{1,48}PRIVATE KEY-----/g, '[REDACTED_PRIVATE_KEY]')
      .replace(/(\bAuthorization[ \t]*:[ \t]*Bearer[ \t]+)[A-Za-z0-9._~+/=-]{12,512}/gi, '$1[REDACTED_BEARER_TOKEN]')
      .replace(/\beyJ[A-Za-z0-9_-]{8,256}\.eyJ[A-Za-z0-9_-]{8,512}\.[A-Za-z0-9_-]{8,512}\b/g, '[REDACTED_JWT]')
      .replace(/\bsau_(?:live_|test_|snt_)?[A-Za-z0-9_-]{18,128}\b/g, '[REDACTED_SAU_TOKEN]')
      .replace(/\b(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,128}\b/g, '[REDACTED_STRIPE_KEY]')
      .replace(/\bsk-(?:ant-|proj-|svcacct-)[A-Za-z0-9_-]{20,256}\b/g, '[REDACTED_API_KEY]')
      .replace(/\b(?:gh[pousr]_[A-Za-z0-9_]{20,128}|github_pat_[A-Za-z0-9_]{22,256})\b/g, '[REDACTED_GITHUB_TOKEN]')
      .replace(/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/g, '[REDACTED_AWS_KEY]')
      .replace(/\bAIza[0-9A-Za-z_-]{32,48}\b/g, '[REDACTED_GCP_KEY]')
      .replace(/^([ \t]*(?:export[ \t]+)?[A-Z0-9_]{1,64}(?:SECRET|PASSWORD|PASSWD|TOKEN|API_KEY|PRIVATE_KEY|ACCESS_KEY|KEY)[A-Z0-9_]{0,32}[ \t]*=[ \t]*)(['"]?)([^\r\n'"]{1,512})\2/gm, '$1$2[REDACTED]$2');
  }
  if (Array.isArray(payload)) return payload.map(redactSecretsInPayload);
  if (isRecord(payload)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(payload)) out[k] = redactSecretsInPayload(v);
    return out;
  }
  return payload;
}
