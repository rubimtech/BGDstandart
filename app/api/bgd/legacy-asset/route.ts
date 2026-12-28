import fs from 'node:fs';
import path from 'node:path';
import { NextRequest, NextResponse } from 'next/server';
import type {
  ComponentConnector,
  ComponentMeta,
  DimensionsMm,
  Geometry3DSpec,
  LibraryComponent,
} from '@/lib/library-types';
import { extractConnectorsFromSvg } from '@/lib/connectors-utils';

export const dynamic = 'force-dynamic';

const SAFE_COMPONENT_CODE = /^[A-Za-z0-9_-]{1,80}$/;
const LIBRARY_ROOT = path.resolve(process.cwd(), 'library');

function parseSvgDimensions(svgContent: string): DimensionsMm | undefined {
  const widthMatch = svgContent.match(/\bwidth=["']([\d.]+)\s*(mm)?["']/i);
  const heightMatch = svgContent.match(/\bheight=["']([\d.]+)\s*(mm)?["']/i);
  const viewBoxMatch = svgContent.match(/\bviewBox=["'][\d.\-]+\s+[\d.\-]+\s+([\d.]+)\s+([\d.]+)["']/i);
  const width = widthMatch ? parseFloat(widthMatch[1]) : (viewBoxMatch ? parseFloat(viewBoxMatch[1]) : 0);
  const height = heightMatch ? parseFloat(heightMatch[1]) : (viewBoxMatch ? parseFloat(viewBoxMatch[2]) : 0);
  return width > 0 && height > 0 ? { width, height, depth: 67.5 } : undefined;
}

function findLegacyFolderByCode(dir: string, code: string): string | null {
  if (!fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = path.join(dir, entry.name);
    if (entry.name === code) return full;
    const nested = findLegacyFolderByCode(full, code);
    if (nested) return nested;
  }
  return null;
}

function readOptionalText(filePath: string): string | null {
  try {
    return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf-8') : null;
  } catch {
    return null;
  }
}

/**
 * Pure read-only filesystem loader for legacy reference assets in library/.
 * Never opens, creates, or writes SQLite library.db.
 */
function readLegacyComponentReadOnly(code: string): LibraryComponent | null {
  const folder = findLegacyFolderByCode(LIBRARY_ROOT, code);
  if (!folder) return null;

  const relParts = path.relative(LIBRARY_ROOT, folder).split(path.sep).filter(Boolean);
  const files = fs.readdirSync(folder).sort();
  const rawMeta = readOptionalText(path.join(folder, 'meta.json'));
  const parsedMeta = rawMeta ? (JSON.parse(rawMeta) as Partial<ComponentMeta>) : {};
  const svgContent = readOptionalText(path.join(folder, '2d.svg'));
  const ugoSvgContent = readOptionalText(path.join(folder, 'ugo.svg'));
  const rawGeo3d = readOptionalText(path.join(folder, '3d.json'));
  const code3dContent = readOptionalText(path.join(folder, '3d.js')) ?? readOptionalText(path.join(folder, 'model.js'));
  const rawConnectors = readOptionalText(path.join(folder, 'connectors.json'));

  let geometry3dJson: Geometry3DSpec | null = null;
  if (rawGeo3d) {
    try {
      geometry3dJson = JSON.parse(rawGeo3d) as Geometry3DSpec;
    } catch {
      geometry3dJson = null;
    }
  }

  let connectors: ComponentConnector[] = [];
  if (rawConnectors) {
    try {
      const parsed = JSON.parse(rawConnectors) as ComponentConnector[] | { connectors?: ComponentConnector[] };
      connectors = Array.isArray(parsed) ? parsed : (parsed.connectors ?? []);
    } catch {
      connectors = [];
    }
  } else if (svgContent) {
    connectors = extractConnectorsFromSvg(svgContent);
  }

  const dimensionsMm = parsedMeta.dimensionsMm ?? (svgContent ? parseSvgDimensions(svgContent) : undefined);
  const meta: ComponentMeta = {
    ...parsedMeta,
    title: parsedMeta.title ?? code,
    dimensionsMm,
  };

  return {
    id: code,
    code,
    categoryPath: relParts.slice(0, -1),
    relativePath: path.relative(process.cwd(), folder).replace(/\\/g, '/'),
    files,
    has2d: Boolean(svgContent),
    hasUgo: Boolean(ugoSvgContent),
    has3d: Boolean(code3dContent),
    has3dJson: Boolean(geometry3dJson),
    hasConnectors: connectors.length > 0,
    svgContent,
    ugoSvgContent,
    code3dContent,
    geometry3dContent: rawGeo3d,
    geometry3dJson,
    connectors,
    meta,
  };
}

export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get('code')?.trim() ?? '';
  if (!code || !SAFE_COMPONENT_CODE.test(code)) {
    return NextResponse.json(
      { code: 'INVALID_COMPONENT_CODE', error: 'Некорректный код компонента.' },
      { status: 400, headers: { 'Cache-Control': 'no-store' } }
    );
  }

  try {
    // 1. Read-only filesystem reference first (zero SQLite dependency)
    let component = readLegacyComponentReadOnly(code);
    let source: 'library-fs-readonly' | 'sqlite-legacy-fallback' = 'library-fs-readonly';

    // 2. Optional safe fallback ONLY when library.db already exists
    if (!component && fs.existsSync(path.resolve(process.cwd(), 'library.db'))) {
      try {
        const { readComponentByCodeFromDb } = await import('@/lib/library-db');
        component = readComponentByCodeFromDb(code);
        source = 'sqlite-legacy-fallback';
      } catch {
        component = null;
      }
    }

    if (!component) {
      return NextResponse.json(
        {
          code: 'LEGACY_REFERENCE_UNAVAILABLE',
          error: `Legacy-референс '${code}' недоступен в текущем окружении (reference-only).`,
        },
        { status: 404, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    return NextResponse.json(
      { component, source },
      { status: 200, headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err) {
    console.error('[api/bgd/legacy-asset] Failed to load component:', err);
    return NextResponse.json(
      { code: 'LEGACY_REFERENCE_ERROR', error: 'Не удалось загрузить ресурсы legacy-референса.' },
      { status: 500, headers: { 'Cache-Control': 'no-store' } }
    );
  }
}
