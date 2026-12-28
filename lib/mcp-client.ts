import dns from 'node:dns/promises';
import net from 'node:net';
import type {
  ExternalMcpServerConfig,
  McpToolDefinition,
} from './ai-copilot-types';

const MCP_REQUEST_TIMEOUT_MS = 12_000;
const MAX_MCP_RESPONSE_BYTES = 1_500_000;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  return false;
}

function isPrivateIp(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized.startsWith('::ffff:')) {
    return isPrivateIpv4(normalized.slice(7));
  }
  const ipVersion = net.isIP(normalized);
  if (ipVersion === 4) {
    return isPrivateIpv4(normalized);
  }
  if (ipVersion === 6) {
    if (
      normalized === '::1' ||
      normalized === '::' ||
      normalized.startsWith('fe80:') ||
      normalized.startsWith('fc') ||
      normalized.startsWith('fd')
    ) {
      return true;
    }
    return false;
  }
  return true;
}

export async function validateExternalMcpUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Некорректный формат URL внешнего MCP-сервера.');
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Разрешены только протоколы http:// и https:// для внешних MCP-серверов.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('Учётные данные в URL запрещены; используйте заголовок авторизации.');
  }

  const host = parsed.hostname.toLowerCase();
  if (
    !host ||
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    throw new Error('Локальные и внутренние адреса недоступны из серверного MCP-шлюза.');
  }

  if (net.isIP(host)) {
    if (isPrivateIp(host)) {
      throw new Error('Приватные и служебные IP-адреса заблокированы.');
    }
    return parsed;
  }

  try {
    const resolved = await dns.lookup(host, { all: true });
    if (!resolved.length) {
      throw new Error('Не удалось разрешить доменное имя MCP-сервера.');
    }
    for (const entry of resolved) {
      if (isPrivateIp(entry.address)) {
        throw new Error('Домен MCP-сервера указывает на внутренний или служебный IP.');
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes('MCP')) {
      throw err;
    }
    throw new Error('Ошибка DNS при проверке адреса внешнего MCP-сервера.');
  }

  return parsed;
}

function buildAuthHeaders(server: ExternalMcpServerConfig): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };

  const token = server.authToken?.trim();
  const headerName = (server.authHeaderName || 'Authorization').trim();
  if (token && headerName && /^[a-zA-Z0-9-]+$/.test(headerName)) {
    if (
      headerName.toLowerCase() === 'authorization' &&
      !/^(bearer|basic|token)\s+/i.test(token)
    ) {
      headers[headerName] = `Bearer ${token}`;
    } else {
      headers[headerName] = token;
    }
  }
  return headers;
}

interface JsonRpcResponseEnvelope {
  jsonrpc?: string;
  id?: string | number | null;
  result?: Record<string, unknown>;
  error?: { code?: number; message?: string; data?: unknown };
}

function parseSseOrJsonPayload(rawText: string, requestId: string | number): JsonRpcResponseEnvelope {
  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error('Внешний MCP-сервер вернул пустой ответ.');
  }

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const parsed = JSON.parse(trimmed);
    if (Array.isArray(parsed)) {
      const match =
        parsed.find((item) => item && typeof item === 'object' && item.id === requestId) ??
        parsed[0];
      return (match ?? {}) as JsonRpcResponseEnvelope;
    }
    return parsed as JsonRpcResponseEnvelope;
  }

  // Streamable HTTP / SSE payload parsing (data: {...})
  const lines = trimmed.split(/\r?\n/);
  const envelopes: JsonRpcResponseEnvelope[] = [];
  let buffer = '';
  for (const line of lines) {
    if (line.startsWith('data:')) {
      const chunk = line.slice(5).trim();
      if (chunk === '[DONE]') continue;
      buffer += (buffer ? '\n' : '') + chunk;
    } else if (!line.trim() && buffer) {
      try {
        envelopes.push(JSON.parse(buffer) as JsonRpcResponseEnvelope);
      } catch {
        // ignore non-JSON SSE comments/events
      }
      buffer = '';
    }
  }
  if (buffer) {
    try {
      envelopes.push(JSON.parse(buffer) as JsonRpcResponseEnvelope);
    } catch {
      // ignore trailing fragment
    }
  }

  if (envelopes.length > 0) {
    const exact = envelopes.find((env) => env.id === requestId);
    return exact ?? envelopes[envelopes.length - 1];
  }

  throw new Error('Не удалось разобрать JSON-RPC или SSE ответ от MCP-сервера.');
}

async function readBoundedResponseText(res: Response): Promise<string> {
  const reader = res.body?.getReader();
  if (!reader) return await res.text();
  const chunks: Uint8Array[] = [];
  let total = 0;
  const decoder = new TextDecoder();

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      total += value.byteLength;
      if (total > MAX_MCP_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error('Ответ внешнего MCP-сервера превысил лимит 1.5 МБ.');
      }
      chunks.push(value);
    }
  }

  return chunks.map((chunk) => decoder.decode(chunk, { stream: true })).join('') + decoder.decode();
}

async function sendMcpJsonRpc(
  targetUrl: URL,
  headers: Record<string, string>,
  method: string,
  params?: Record<string, unknown>,
  sessionId?: string | null,
  expectResponse = true
): Promise<{ envelope: JsonRpcResponseEnvelope | null; sessionId: string | null }> {
  const reqId = `rubim_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const reqHeaders = { ...headers };
  if (sessionId) {
    reqHeaders['Mcp-Session-Id'] = sessionId;
  }

  const body = expectResponse
    ? JSON.stringify({ jsonrpc: '2.0', id: reqId, method, params: params ?? {} })
    : JSON.stringify({ jsonrpc: '2.0', method, params: params ?? {} });

  const res = await fetch(targetUrl.toString(), {
    method: 'POST',
    headers: reqHeaders,
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(MCP_REQUEST_TIMEOUT_MS),
  });

  const nextSessionId = res.headers.get('mcp-session-id') ?? sessionId ?? null;

  if (!expectResponse) {
    return { envelope: null, sessionId: nextSessionId };
  }

  if (!res.ok) {
    const errSnippet = (await readBoundedResponseText(res).catch(() => '')).slice(0, 240);
    throw new Error(
      `HTTP ${res.status} от MCP-сервера${errSnippet ? `: ${errSnippet}` : ''}`
    );
  }

  const rawText = await readBoundedResponseText(res);
  const envelope = parseSseOrJsonPayload(rawText, reqId);
  if (envelope.error) {
    throw new Error(
      envelope.error.message || `MCP JSON-RPC ошибка ${envelope.error.code ?? ''}`.trim()
    );
  }
  return { envelope, sessionId: nextSessionId };
}

export async function discoverExternalMcpServer(server: ExternalMcpServerConfig): Promise<{
  serverTitle: string;
  protocolVersion: string;
  tools: McpToolDefinition[];
}> {
  const validatedUrl = await validateExternalMcpUrl(server.url);
  const headers = buildAuthHeaders(server);

  const initRes = await sendMcpJsonRpc(validatedUrl, headers, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: {
      name: 'rubim-component-viewer',
      version: '1.0.0',
    },
  });

  const initResult = initRes.envelope?.result ?? {};
  const serverInfo = (initResult.serverInfo ?? {}) as { name?: string; title?: string };
  const serverTitle = serverInfo.title || serverInfo.name || server.name;
  const protocolVersion = String(initResult.protocolVersion || '2025-03-26');

  // Best-effort notifications/initialized
  await sendMcpJsonRpc(
    validatedUrl,
    headers,
    'notifications/initialized',
    {},
    initRes.sessionId,
    false
  ).catch(() => undefined);

  const toolsRes = await sendMcpJsonRpc(
    validatedUrl,
    headers,
    'tools/list',
    {},
    initRes.sessionId,
    true
  );

  const rawTools = Array.isArray(toolsRes.envelope?.result?.tools)
    ? (toolsRes.envelope?.result?.tools as Array<Record<string, unknown>>)
    : [];

  const tools: McpToolDefinition[] = rawTools
    .filter((t) => typeof t.name === 'string' && t.name.trim().length > 0)
    .map((t) => ({
      name: String(t.name),
      description: typeof t.description === 'string' ? t.description : undefined,
      inputSchema:
        t.inputSchema && typeof t.inputSchema === 'object'
          ? (t.inputSchema as Record<string, unknown>)
          : undefined,
    }));

  return {
    serverTitle,
    protocolVersion,
    tools,
  };
}

export async function callExternalMcpTool(
  server: ExternalMcpServerConfig,
  toolName: string,
  args: Record<string, unknown>
): Promise<{ text: string; rawResult: unknown }> {
  const validatedUrl = await validateExternalMcpUrl(server.url);
  const headers = buildAuthHeaders(server);

  const initRes = await sendMcpJsonRpc(validatedUrl, headers, 'initialize', {
    protocolVersion: '2025-03-26',
    capabilities: {},
    clientInfo: {
      name: 'rubim-component-viewer',
      version: '1.0.0',
    },
  });

  await sendMcpJsonRpc(
    validatedUrl,
    headers,
    'notifications/initialized',
    {},
    initRes.sessionId,
    false
  ).catch(() => undefined);

  const callRes = await sendMcpJsonRpc(
    validatedUrl,
    headers,
    'tools/call',
    {
      name: toolName,
      arguments: args ?? {},
    },
    initRes.sessionId,
    true
  );

  const result = callRes.envelope?.result ?? {};
  const contentList = Array.isArray(result.content)
    ? (result.content as Array<{ type?: string; text?: string }>)
    : [];
  const textParts = contentList
    .filter((item) => item && typeof item.text === 'string')
    .map((item) => item.text as string);

  const combinedText =
    textParts.length > 0 ? textParts.join('\n') : JSON.stringify(result, null, 2);

  if (result.isError === true) {
    throw new Error(combinedText || `Инструмент ${toolName} завершился ошибкой.`);
  }

  return {
    text: combinedText,
    rawResult: result,
  };
}
