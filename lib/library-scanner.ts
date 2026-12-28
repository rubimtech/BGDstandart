import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  ComponentConnector,
  ComponentMeta,
  DimensionsMm,
  LibraryComponent,
  LibraryScanResult,
} from './library-types';
import { extractConnectorsFromSvg } from './connectors-utils';
import { resolveComponentCapabilities } from './category-profiles';
import {
  type DiskComponentRecord,
  readLibraryFromDb,
  safeParseGeometry3D,
  syncDiskComponentsToDb,
} from './library-db';

const LIBRARY_ROOT = path.join(process.cwd(), 'library');

function parseSvgDimensions(svgContent: string): DimensionsMm | undefined {
  const widthMatch = svgContent.match(/\bwidth=["']([\d.]+)\s*(mm)?["']/i);
  const heightMatch = svgContent.match(/\bheight=["']([\d.]+)\s*(mm)?["']/i);
  const viewBoxMatch = svgContent.match(/\bviewBox=["'][\d.\-]+\s+[\d.\-]+\s+([\d.]+)\s+([\d.]+)["']/i);

  let width = widthMatch ? parseFloat(widthMatch[1]) : 0;
  let height = heightMatch ? parseFloat(heightMatch[1]) : 0;

  if ((!width || !height) && viewBoxMatch) {
    width = parseFloat(viewBoxMatch[1]);
    height = parseFloat(viewBoxMatch[2]);
  }

  if (width > 0 && height > 0) {
    return {
      width,
      height,
      depth: 67.5,
    };
  }
  return undefined;
}

async function safeReadText(filePath: string): Promise<string | null> {
  try {
    return await fs.readFile(filePath, 'utf-8');
  } catch {
    return null;
  }
}

function isComponentFolderFiles(fileNames: string[]): boolean {
  return fileNames.some((name) => {
    const lower = name.toLowerCase();
    return (
      lower.endsWith('.svg') ||
      lower === '3d.js' ||
      lower === '3d.json' ||
      lower === 'model.js' ||
      lower === 'meta.json' ||
      lower === 'connectors.json'
    );
  });
}

function parseConnectorsJson(raw: string | null): ComponentConnector[] | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed as ComponentConnector[];
    if (parsed && Array.isArray(parsed.connectors)) return parsed.connectors as ComponentConnector[];
    return null;
  } catch {
    return null;
  }
}

async function readComponentFolder(
  folderPath: string,
  code: string,
  categoryPath: string[],
  fileNames: string[]
): Promise<DiskComponentRecord> {
  const ugoNames = ['ugo.svg', 'scheme.svg', 'gost.svg', '1line.svg'];
  const ugoFile = fileNames.find((f) => ugoNames.includes(f.toLowerCase()));
  const svgFile =
    fileNames.find((f) => f.toLowerCase() === '2d.svg') ||
    fileNames.find((f) => f.toLowerCase().endsWith('.svg') && !ugoNames.includes(f.toLowerCase()));
  const jsFile =
    fileNames.find((f) => f.toLowerCase() === '3d.js') ||
    fileNames.find((f) => f.toLowerCase() === 'model.js') ||
    fileNames.find((f) => f.toLowerCase().endsWith('.js'));
  const geoJsonFile = fileNames.find((f) => f.toLowerCase() === '3d.json');
  const metaFile = fileNames.find((f) => f.toLowerCase() === 'meta.json');
  const connectorsFile = fileNames.find((f) => f.toLowerCase() === 'connectors.json');

  const svgContent = svgFile ? await safeReadText(path.join(folderPath, svgFile)) : null;
  const ugoSvgContent = ugoFile ? await safeReadText(path.join(folderPath, ugoFile)) : null;
  const code3dContent = jsFile ? await safeReadText(path.join(folderPath, jsFile)) : null;
  const geometry3dContent = geoJsonFile ? await safeReadText(path.join(folderPath, geoJsonFile)) : null;
  const metaRaw = metaFile ? await safeReadText(path.join(folderPath, metaFile)) : null;
  const connectorsRaw = connectorsFile
    ? await safeReadText(path.join(folderPath, connectorsFile))
    : null;

  const diskHash = crypto
    .createHash('sha1')
    .update(
      [
        `2d:${svgContent ?? ''}`,
        `ugo:${ugoSvgContent ?? ''}`,
        `3djs:${code3dContent ?? ''}`,
        `3djson:${geometry3dContent ?? ''}`,
        `conn:${connectorsRaw ?? ''}`,
        `meta:${metaRaw ?? ''}`,
      ].join('\n')
    )
    .digest('hex');

  let parsedMeta: ComponentMeta = {};
  if (metaRaw) {
    try {
      parsedMeta = JSON.parse(metaRaw);
    } catch {
      parsedMeta = {};
    }
  }

  if (!parsedMeta.dimensionsMm && svgContent) {
    parsedMeta.dimensionsMm = parseSvgDimensions(svgContent);
  }

  const fromConnectorsFile = parseConnectorsJson(connectorsRaw);
  const fromMeta = Array.isArray(parsedMeta.connectors) ? parsedMeta.connectors : null;
  const fromSvg = svgContent ? extractConnectorsFromSvg(svgContent, parsedMeta.dimensionsMm) : [];
  const connectors: ComponentConnector[] =
    fromConnectorsFile ?? fromMeta ?? (fromSvg.length > 0 ? fromSvg : []);

  const geometry3dJson = safeParseGeometry3D(geometry3dContent);
  const caps = resolveComponentCapabilities({
    categoryPath,
    meta: parsedMeta,
    connectors,
    hasUgo: Boolean(ugoSvgContent),
    has2d: Boolean(svgContent),
    has3d: Boolean(code3dContent || geometry3dJson || svgContent),
  });

  if (
    !parsedMeta.modules &&
    caps.supportsDinModules &&
    parsedMeta.dimensionsMm?.width
  ) {
    parsedMeta.modules = Math.max(1, Math.round(parsedMeta.dimensionsMm.width / 18));
  }

  return {
    diskHash,
    component: {
      id: [...categoryPath, code].join('/'),
      code,
      categoryPath,
      relativePath: path.relative(process.cwd(), folderPath).replace(/\\/g, '/'),
      files: [...fileNames].sort(),
      has2d: Boolean(svgContent),
      hasUgo: Boolean(ugoSvgContent),
      has3d: Boolean(code3dContent || geometry3dJson || svgContent),
      has3dJson: Boolean(geometry3dJson),
      hasConnectors: connectors.length > 0,
      svgContent,
      ugoSvgContent,
      code3dContent,
      geometry3dContent,
      geometry3dJson,
      connectors,
      meta: parsedMeta,
    },
  };
}

async function readSingleSvgComponent(
  filePath: string,
  fileName: string,
  categoryPath: string[]
): Promise<DiskComponentRecord> {
  const code = fileName.replace(/\.svg$/i, '');
  const svgContent = await safeReadText(filePath);
  const dims = svgContent ? parseSvgDimensions(svgContent) : undefined;
  const connectors = svgContent ? extractConnectorsFromSvg(svgContent, dims) : [];
  const diskHash = crypto
    .createHash('sha1')
    .update(`2d:${svgContent ?? ''}`)
    .digest('hex');

  const singleMeta: ComponentMeta = {
    title: code.replace(/_/g, ' '),
    dimensionsMm: dims,
  };
  const singleCaps = resolveComponentCapabilities({
    categoryPath,
    meta: singleMeta,
    connectors,
    hasUgo: false,
    has2d: Boolean(svgContent),
    has3d: Boolean(svgContent),
  });
  if (singleCaps.supportsDinModules && dims?.width) {
    singleMeta.modules = Math.max(1, Math.round(dims.width / 18));
  }

  return {
    diskHash,
    component: {
      id: [...categoryPath, code].join('/'),
      code,
      categoryPath,
      relativePath: path.relative(process.cwd(), filePath).replace(/\\/g, '/'),
      files: [fileName],
      has2d: Boolean(svgContent),
      hasUgo: false,
      has3d: Boolean(svgContent),
      has3dJson: false,
      hasConnectors: connectors.length > 0,
      svgContent,
      ugoSvgContent: null,
      code3dContent: null,
      geometry3dContent: null,
      geometry3dJson: null,
      connectors,
      meta: singleMeta,
    },
  };
}

async function scanCategoryDirDisk(
  dirPath: string,
  categoryPath: string[],
  outRecords: DiskComponentRecord[]
) {
  const entries = (await fs.readdir(dirPath, { withFileTypes: true }))
    .filter((e) => !e.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  const chunks = await Promise.all(
    entries.map(async (entry): Promise<DiskComponentRecord[]> => {
      const fullPath = path.join(dirPath, entry.name);
      if (entry.isDirectory()) {
        const subEntries = (await fs.readdir(fullPath, { withFileTypes: true })).filter(
          (e) => !e.name.startsWith('.')
        );
        const subFiles = subEntries.filter((e) => e.isFile()).map((e) => e.name);
        const subDirs = subEntries.filter((e) => e.isDirectory());

        if (isComponentFolderFiles(subFiles) && subDirs.length === 0) {
          return [await readComponentFolder(fullPath, entry.name, categoryPath, subFiles)];
        }
        const nested: DiskComponentRecord[] = [];
        await scanCategoryDirDisk(fullPath, [...categoryPath, entry.name], nested);
        return nested;
      }
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.svg')) {
        return [await readSingleSvgComponent(fullPath, entry.name, categoryPath)];
      }
      return [];
    })
  );

  for (const chunk of chunks) {
    outRecords.push(...chunk);
  }
}

export async function collectDiskComponentRecords(): Promise<DiskComponentRecord[]> {
  await fs.mkdir(LIBRARY_ROOT, { recursive: true });
  const records: DiskComponentRecord[] = [];

  const rootEntries = (await fs.readdir(LIBRARY_ROOT, { withFileTypes: true }))
    .filter((e) => !e.name.startsWith('.'))
    .sort((a, b) => a.name.localeCompare(b.name, 'ru'));

  const chunks = await Promise.all(
    rootEntries.map(async (entry): Promise<DiskComponentRecord[]> => {
      const fullPath = path.join(LIBRARY_ROOT, entry.name);
      if (entry.isDirectory()) {
        const subEntries = (await fs.readdir(fullPath, { withFileTypes: true })).filter(
          (e) => !e.name.startsWith('.')
        );
        const subFiles = subEntries.filter((e) => e.isFile()).map((e) => e.name);
        const subDirs = subEntries.filter((e) => e.isDirectory());

        if (isComponentFolderFiles(subFiles) && subDirs.length === 0) {
          return [
            await readComponentFolder(fullPath, entry.name, ['Без категории'], subFiles),
          ];
        }
        const nested: DiskComponentRecord[] = [];
        await scanCategoryDirDisk(fullPath, [entry.name], nested);
        return nested;
      }
      if (entry.isFile() && entry.name.toLowerCase().endsWith('.svg')) {
        return [await readSingleSvgComponent(fullPath, entry.name, ['Без категории'])];
      }
      return [];
    })
  );

  for (const chunk of chunks) {
    records.push(...chunk);
  }

  return records;
}

let pendingScan: Promise<LibraryScanResult> | null = null;

export async function scanComponentLibrary(): Promise<LibraryScanResult> {
  if (!pendingScan) {
    pendingScan = (async () => {
      try {
        const diskRecords = await collectDiskComponentRecords();
        syncDiskComponentsToDb(diskRecords);
        return readLibraryFromDb();
      } finally {
        pendingScan = null;
      }
    })();
  }
  return pendingScan;
}
