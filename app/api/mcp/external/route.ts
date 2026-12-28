import { NextRequest, NextResponse } from 'next/server';
import {
  callExternalMcpTool,
  discoverExternalMcpServer,
} from '@/lib/mcp-client';
import type { ExternalMcpServerConfig } from '@/lib/ai-copilot-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      action?: 'discover' | 'call';
      server?: ExternalMcpServerConfig;
      toolName?: string;
      arguments?: Record<string, unknown>;
    };

    if (!body?.server || typeof body.server.url !== 'string' || !body.server.url.trim()) {
      return NextResponse.json(
        { error: 'Укажите URL внешнего MCP-сервера.' },
        { status: 400 }
      );
    }

    if (body.action === 'call') {
      if (!body.toolName || typeof body.toolName !== 'string') {
        return NextResponse.json(
          { error: 'Укажите имя инструмента MCP (toolName).' },
          { status: 400 }
        );
      }

      const result = await callExternalMcpTool(
        body.server,
        body.toolName,
        body.arguments && typeof body.arguments === 'object' ? body.arguments : {}
      );

      return NextResponse.json({
        ok: true,
        ...result,
      });
    }

    const discovery = await discoverExternalMcpServer(body.server);
    return NextResponse.json({
      ok: true,
      ...discovery,
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : 'Не удалось подключиться к внешнему MCP-серверу.';
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
