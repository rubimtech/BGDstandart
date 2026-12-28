import { NextRequest, NextResponse } from 'next/server';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs/promises';
import {
  build3dResultFromClientMeshes,
  convertCadBufferWithMeshBundle,
  rebuildCadResultFromMeshBundle,
  type CachedCadMeshBundle,
  type CadAxisPreset,
  type CadConvertOptions,
  type CadInputFormat,
  type CompactClientMeshInput,
} from '@/lib/cad-converter';
import type { CadConversionResult } from '@/lib/cad-converter';
import {
  getDb,
  persistComponentToDiskFolder,
  readLibraryFromDb,
  upsertComponentRow,
} from '@/lib/library-db';
import { scanComponentLibrary } from '@/lib/library-scanner';
import { syncConnectorsLayerInSvg } from '@/lib/connectors-utils';
import {
  CATEGORY_PROFILES,
  isNonDinElectricalSubcategory,
  normalizeComponentDomain,
  parseCategoryPath,
} from '@/lib/category-profiles';
import type { ComponentConnector, LibraryComponent } from '@/lib/library-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

const UPLOAD_TMP_ROOT = path.join(os.tmpdir(), 'rubim-cad-uploads');
const CACHE_TMP_ROOT = path.join(os.tmpdir(), 'rubim-cad-cache');
const MAX_CHUNK_BYTES = 16 * 1024 * 1024;
const MAX_CHUNKS = 512;

export async function GET() {
  return NextResponse.json({
    service: 'RuBIM Component Viewer CAD-to-RuBIM Converter API',
    version: 1,
    mcpReady: true,
    endpoints: {
      describe: 'GET /api/convert',
      convert: 'POST /api/convert',
    },
    supportedInputFormats: ['auto', 'dxf', 'svg', 'step', 'iges', 'brep', 'obj', 'stl', 'glb', 'gltf'],
    axisPresets: [
      { id: 'auto', description: 'Автовыбор по домену и формату' },
      { id: 'cad_z_up_to_rubim_vertical', description: 'Z-up CAD (STEP/Revit/OBJ) -> щитовой DIN-компонент (X, -Y, -Z)' },
      { id: 'cad_z_up_front_plus_y', description: 'Z-up CAD с фасадом к +Y -> щитовой DIN-компонент (X, Y, -Z)' },
      { id: 'cad_y_up_to_rubim_vertical', description: 'Y-up (GLB/Three.js) -> щитовой DIN-компонент (X, Z, -Y)' },
      { id: 'cad_z_up_to_rubim_pipe_plan', description: 'Трубопроводная арматура в плане XY, шток +Z (X, Z, -Y)' },
      { id: 'identity', description: 'Без перестановки осей (уже в координатах RuBIM)' },
    ],
    requestModes: {
      json: {
        contentType: 'application/json',
        fields: {
          filename: 'string (напр. valve.step или breaker.dxf)',
          format: 'auto | dxf | svg | step | iges | brep | obj | stl | glb | gltf',
          contentText: 'string (для текстовых DXF, SVG, STEP, IGES, OBJ, ASCII STL, glTF)',
          contentBase64: 'string (для бинарных GLB, Binary STL, STEP)',
          code: 'string (код компонента в библиотеке)',
          category: 'string (напр. Электрика / Освещение или Мебель)',
          domain: 'electrical | hydraulic | furniture | architecture | generic',
          axisPreset: 'CadAxisPreset',
          unitScale: 'number (напр. 1000 для метров, 25.4 для дюймов)',
          defaultDepthMm: 'number (глубина для чисто 2D DXF/SVG)',
          defaultInwardOffsetMm: 'number (смещение захода внутрь для авто-точек)',
          applyAnchorConnectors: 'boolean (подставить найденные anchorCandidates в connectors)',
          saveToLibrary: 'boolean (если true — сразу сохранить в /library и library.db)',
        },
      },
      multipart: {
        contentType: 'multipart/form-data',
        fields: [
          'file',
          'format',
          'code',
          'title',
          'manufacturer',
          'category',
          'domain',
          'axisPreset',
          'unitScale',
          'defaultDepthMm',
          'defaultInwardOffsetMm',
          'applyAnchorConnectors',
          'saveToLibrary',
        ],
      },
      chunkedUpload: {
        description: 'Для файлов > 4 МБ (обход 32 МБ лимита HTTP-прокси)',
        step1_uploadChunk: {
          method: 'POST /api/convert (multipart/form-data или JSON)',
          fields: ['action="upload-chunk"', 'uploadId', 'chunkIndex (0..N-1)', 'totalChunks', 'chunk (Blob) | chunkBase64'],
        },
        step2_finalize: {
          method: 'POST /api/convert (application/json или multipart/form-data)',
          fields: ['action="finalize-upload"', 'uploadId', 'totalChunks', '...standard conversion options'],
        },
      },
    },
  });
}

function parseBool(v: unknown): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.toLowerCase() === 'true' || v === '1';
  return false;
}

function parseNum(v: unknown): number | undefined {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '') {
    const n = Number(v);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function sanitizeUploadId(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!/^[a-zA-Z0-9_-]{4,64}$/.test(s)) {
    throw new Error('Некорректный идентификатор загрузки uploadId (допустимы a-z, A-Z, 0-9, _, -, длина 4..64).');
  }
  return s;
}

async function cleanupStaleUploads(): Promise<void> {
  try {
    const entries = await fs.readdir(UPLOAD_TMP_ROOT, { withFileTypes: true });
    const cutoff = Date.now() - 30 * 60 * 1000;
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      const fullPath = path.join(UPLOAD_TMP_ROOT, entry.name);
      const st = await fs.stat(fullPath).catch(() => null);
      if (st && st.mtimeMs < cutoff) {
        await fs.rm(fullPath, { recursive: true, force: true }).catch(() => {});
      }
    }
  } catch {
    // Папки ещё может не существовать
  }
}

async function cleanupStaleCaches(): Promise<void> {
  try {
    const entries = await fs.readdir(CACHE_TMP_ROOT, { withFileTypes: true });
    const cutoff = Date.now() - 45 * 60 * 1000;
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const fullPath = path.join(CACHE_TMP_ROOT, entry.name);
      const st = await fs.stat(fullPath).catch(() => null);
      if (st && st.mtimeMs < cutoff) {
        await fs.rm(fullPath, { force: true }).catch(() => {});
      }
    }
  } catch {
    // Папки кэша ещё может не существовать
  }
}

async function saveConvertedResultToCache(
  result: CadConversionResult,
  meshBundle: CachedCadMeshBundle | null
): Promise<string> {
  await cleanupStaleCaches();
  await fs.mkdir(CACHE_TMP_ROOT, { recursive: true });
  const cacheId = `cadcache_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
  await fs.writeFile(path.join(CACHE_TMP_ROOT, `${cacheId}.json`), JSON.stringify(result), 'utf8');
  if (meshBundle) {
    await fs.writeFile(
      path.join(CACHE_TMP_ROOT, `${cacheId}.meshes.json`),
      JSON.stringify(meshBundle),
      'utf8'
    );
  }
  return cacheId;
}

function parseExcludedPartIndices(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return raw
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n >= 0);
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n >= 0);
      }
    } catch {
      return raw
        .split(',')
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n >= 0);
    }
  }
  return [];
}

function shiftConnectorsForRecenter(
  connectors: ComponentConnector[],
  shiftMm: [number, number, number],
  newDims: { width: number; height: number }
): ComponentConnector[] {
  const [sx, sy, sz] = shiftMm;
  if (Math.abs(sx) < 0.01 && Math.abs(sy) < 0.01 && Math.abs(sz) < 0.01) {
    return connectors;
  }
  return connectors.map((c) => {
    const nx = +(c.pos3d.x + sx).toFixed(2);
    const ny = +(Math.max(0, c.pos3d.y + sy)).toFixed(2);
    const nz = +(c.pos3d.z + sz).toFixed(2);
    return {
      ...c,
      pos3d: { ...c.pos3d, x: nx, y: ny, z: nz },
      pos2d: {
        ...c.pos2d,
        x: +(nx + newDims.width / 2).toFixed(2),
        y: +(nz + newDims.height / 2).toFixed(2),
      },
    };
  });
}

function sanitizeComponentCodeSafe(raw: string, fallback: string): string {
  const cleaned = raw
    .replace(/\.[^.]+$/, '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || fallback;
}

async function persistConvertedResult(result: CadConversionResult): Promise<ReturnType<typeof readLibraryFromDb>> {
  await scanComponentLibrary();
  const rc = result.rubimComponent;
  const syncedSvg2d = syncConnectorsLayerInSvg(rc.svg2d, rc.connectors);
  rc.svg2d = syncedSvg2d;

  const comp: LibraryComponent = {
    id: rc.id,
    code: rc.code,
    categoryPath: rc.categoryPath,
    relativePath: `library/${rc.categoryPath.join('/')}/${rc.code}`,
    files: [],
    has2d: Boolean(syncedSvg2d),
    hasUgo: Boolean(rc.svgUgo),
    has3d: Boolean(rc.code3dJs || rc.geometry3dJson),
    has3dJson: Boolean(rc.geometry3dJson),
    hasConnectors: rc.connectors.length > 0,
    svgContent: syncedSvg2d,
    ugoSvgContent: rc.svgUgo,
    code3dContent: rc.code3dJs,
    geometry3dContent: JSON.stringify(rc.geometry3dJson, null, 2),
    geometry3dJson: rc.geometry3dJson,
    connectors: rc.connectors,
    meta: rc.meta,
  };

  const db = getDb();
  upsertComponentRow(db, comp, null);
  await persistComponentToDiskFolder(comp);
  return readLibraryFromDb();
}

export async function POST(req: NextRequest) {
  try {
    const contentType = req.headers.get('content-type') || '';
    let buffer: Buffer | undefined;
    let contentText: string | undefined;
    let options: CadConvertOptions = {};
    let saveToLibrary = false;
    let applyAnchorConnectors = false;
    let excludedPartIndices: number[] = [];
    let recenterOnVisible = true;
    let cleanupUploadDir: string | null = null;

    if (contentType.includes('multipart/form-data')) {
      const formData = await req.formData();
      const action = String(formData.get('action') || '').trim();

      if (action === 'upload-chunk') {
        const uploadId = sanitizeUploadId(formData.get('uploadId'));
        const chunkIndex = parseNum(formData.get('chunkIndex'));
        const totalChunks = parseNum(formData.get('totalChunks'));
        const chunkField = formData.get('chunk') || formData.get('file');

        if (
          chunkIndex === undefined ||
          totalChunks === undefined ||
          !Number.isInteger(chunkIndex) ||
          !Number.isInteger(totalChunks) ||
          totalChunks < 1 ||
          totalChunks > MAX_CHUNKS ||
          chunkIndex < 0 ||
          chunkIndex >= totalChunks
        ) {
          return NextResponse.json({ ok: false, error: 'Некорректные chunkIndex / totalChunks.' }, { status: 400 });
        }
        if (!(chunkField instanceof File)) {
          return NextResponse.json({ ok: false, error: 'Передайте бинарный фрагмент в поле chunk.' }, { status: 400 });
        }
        const chunkBuf = Buffer.from(await chunkField.arrayBuffer());
        if (chunkBuf.length === 0 || chunkBuf.length > MAX_CHUNK_BYTES) {
          return NextResponse.json(
            { ok: false, error: 'Размер одного фрагмента должен быть от 1 байта до 16 МБ.' },
            { status: 400 }
          );
        }

        if (chunkIndex === 0) {
          await cleanupStaleUploads();
        }
        const uploadDir = path.join(UPLOAD_TMP_ROOT, uploadId);
        await fs.mkdir(uploadDir, { recursive: true });
        const partFile = path.join(uploadDir, `${String(chunkIndex).padStart(5, '0')}.part`);
        await fs.writeFile(partFile, chunkBuf);

        return NextResponse.json({
          ok: true,
          action: 'upload-chunk',
          uploadId,
          chunkIndex,
          totalChunks,
          receivedBytes: chunkBuf.length,
        });
      }

      if (action === 'finalize-upload') {
        const uploadId = sanitizeUploadId(formData.get('uploadId'));
        const totalChunks = parseNum(formData.get('totalChunks'));
        if (totalChunks === undefined || !Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > MAX_CHUNKS) {
          return NextResponse.json({ ok: false, error: 'Некорректное значение totalChunks.' }, { status: 400 });
        }

        const uploadDir = path.join(UPLOAD_TMP_ROOT, uploadId);
        cleanupUploadDir = uploadDir;
        const partBuffers: Buffer[] = [];
        for (let i = 0; i < totalChunks; i++) {
          const partPath = path.join(uploadDir, `${String(i).padStart(5, '0')}.part`);
          partBuffers.push(await fs.readFile(partPath));
        }
        buffer = Buffer.concat(partBuffers);
      } else {
        const file = formData.get('file');
        if (!(file instanceof File)) {
          return NextResponse.json({ ok: false, error: 'Передайте файл в поле file' }, { status: 400 });
        }
        buffer = Buffer.from(await file.arrayBuffer());
      }

      const fileField = formData.get('file');
      const fileNameFromField = fileField instanceof File ? fileField.name : '';
      const domainRaw = String(formData.get('domain') || 'electrical');
      options = {
        filename: String(formData.get('filename') || fileNameFromField || ''),
        format: (String(formData.get('format') || 'auto') as CadInputFormat) || 'auto',
        code: String(formData.get('code') || '').trim() || undefined,
        title: String(formData.get('title') || '').trim() || undefined,
        manufacturer: String(formData.get('manufacturer') || '').trim() || undefined,
        category: String(formData.get('category') || '').trim() || undefined,
        domain: normalizeComponentDomain(domainRaw) ?? 'electrical',
        axisPreset: (String(formData.get('axisPreset') || 'auto') as CadAxisPreset) || 'auto',
        unitScale: parseNum(formData.get('unitScale')),
        defaultDepthMm: parseNum(formData.get('defaultDepthMm')),
        defaultInwardOffsetMm: parseNum(formData.get('defaultInwardOffsetMm')),
      };
      saveToLibrary = parseBool(formData.get('saveToLibrary'));
      applyAnchorConnectors = parseBool(formData.get('applyAnchorConnectors'));
      excludedPartIndices = parseExcludedPartIndices(formData.get('excludedPartIndices'));
      const recenterField = formData.get('recenterOnVisible');
      if (recenterField !== null) recenterOnVisible = parseBool(recenterField);
    } else {
      const body = (await req.json()) as Record<string, unknown>;
      const action = typeof body.action === 'string' ? body.action.trim() : '';

      if (action === 'save-client-meshes') {
        const meshesRaw = Array.isArray(body.meshes) ? (body.meshes as CompactClientMeshInput[]) : [];
        if (meshesRaw.length === 0) {
          return NextResponse.json(
            { ok: false, error: 'Не передано ни одной видимой детали для сохранения.' },
            { status: 400 }
          );
        }

        const fmt = (typeof body.fmt === 'string' ? body.fmt : 'step') as Exclude<CadInputFormat, 'auto'>;
        const nextDomain = normalizeComponentDomain(body.domain) ?? 'electrical';
        const nextCode = sanitizeComponentCodeSafe(
          String(body.code || body.filename || 'CAD_MODEL'),
          'CAD_MODEL'
        );
        const nextCategory =
          typeof body.category === 'string' && body.category.trim()
            ? body.category.trim()
            : nextDomain === 'hydraulic'
            ? 'Трубопроводная арматура'
            : nextDomain === 'furniture'
            ? 'Мебель'
            : nextDomain === 'architecture'
            ? 'Архитектура'
            : 'Импортированные из CAD';
        const nextTitle =
          typeof body.title === 'string' && body.title.trim() ? body.title.trim() : nextCode;
        const nextManufacturer =
          typeof body.manufacturer === 'string' && body.manufacturer.trim()
            ? body.manufacturer.trim()
            : `Imported ${fmt.toUpperCase()}`;
        const preset = (
          typeof body.preset === 'string' ? body.preset : 'cad_z_up_to_rubim_vertical'
        ) as Exclude<CadAxisPreset, 'auto'>;
        const unitScale = parseNum(body.unitScale) ?? 1;
        const excludedCount = parseNum(body.excludedCount) ?? 0;
        const recenterShiftMm: [number, number, number] =
          Array.isArray(body.recenterShiftMm) && body.recenterShiftMm.length === 3
            ? [
                Number(body.recenterShiftMm[0]) || 0,
                Number(body.recenterShiftMm[1]) || 0,
                Number(body.recenterShiftMm[2]) || 0,
              ]
            : [0, 0, 0];

        const rawBounds = (body.rawBoundsSourceUnits as {
          min: [number, number, number];
          max: [number, number, number];
          size: [number, number, number];
        }) ?? {
          min: [0, 0, 0],
          max: [10, 10, 10],
          size: [10, 10, 10],
        };

        const built = build3dResultFromClientMeshes({
          meshes: meshesRaw,
          fmt,
          sourceUnitNote:
            typeof body.sourceUnitNote === 'string'
              ? body.sourceUnitNote
              : 'millimeters (OpenCASCADE browser WASM)',
          unitScale,
          preset,
          rawBoundsSourceUnits: rawBounds,
          baseWarnings: Array.isArray(body.baseWarnings)
            ? body.baseWarnings.map((w) => String(w))
            : [],
          options: {
            filename: typeof body.filename === 'string' ? body.filename : undefined,
            format: fmt,
            code: nextCode,
            title: nextTitle,
            manufacturer: nextManufacturer,
            category: nextCategory,
            domain: nextDomain,
            axisPreset: preset,
            unitScale,
            defaultInwardOffsetMm: parseNum(body.defaultInwardOffsetMm),
          },
          excludedCount,
        });

        if (Array.isArray(body.connectors)) {
          built.rubimComponent.connectors = shiftConnectorsForRecenter(
            body.connectors as ComponentConnector[],
            recenterShiftMm,
            built.diagnostics.normalizedDimensionsMm
          );
        }

        const updatedLibrary = await persistConvertedResult(built);
        return NextResponse.json({
          ...built,
          savedToLibrary: true,
          library: updatedLibrary,
        });
      }

      if (action === 'save-cached') {
        const cacheId = sanitizeUploadId(body.cacheId);
        const cachePath = path.join(CACHE_TMP_ROOT, `${cacheId}.json`);
        let cachedRaw: string;
        try {
          cachedRaw = await fs.readFile(cachePath, 'utf8');
        } catch {
          return NextResponse.json(
            {
              ok: false,
              cacheExpired: true,
              error: 'Кэш предпросмотра не найден или истёк. Нажмите «Разобрать и проверить» заново.',
            },
            { status: 410 }
          );
        }

        let cachedResult = JSON.parse(cachedRaw) as CadConversionResult;
        const excludedList = parseExcludedPartIndices(body.excludedPartIndices);
        const shouldRecenter =
          body.recenterOnVisible === undefined ? true : parseBool(body.recenterOnVisible);

        const nextCode =
          typeof body.code === 'string' && body.code.trim()
            ? sanitizeComponentCodeSafe(body.code, cachedResult.rubimComponent.code)
            : cachedResult.rubimComponent.code;
        const nextCategoryStr =
          typeof body.category === 'string' && body.category.trim()
            ? body.category.trim()
            : cachedResult.category;
        const finalCategoryPath = parseCategoryPath(
          nextCategoryStr,
          cachedResult.rubimComponent.categoryPath.join('/') || 'Новые компоненты'
        );
        const nextDomain = normalizeComponentDomain(body.domain) ?? cachedResult.domain;
        const nextTitle =
          typeof body.title === 'string' && body.title.trim()
            ? body.title.trim()
            : cachedResult.rubimComponent.meta.title;
        const nextManufacturer =
          typeof body.manufacturer === 'string' && body.manufacturer.trim()
            ? body.manufacturer.trim()
            : cachedResult.rubimComponent.meta.manufacturer;

        let recenterShiftMm: [number, number, number] = [0, 0, 0];
        if (excludedList.length > 0) {
          const meshPath = path.join(CACHE_TMP_ROOT, `${cacheId}.meshes.json`);
          let meshRaw: string;
          try {
            meshRaw = await fs.readFile(meshPath, 'utf8');
          } catch {
            return NextResponse.json(
              {
                ok: false,
                cacheExpired: true,
                error: 'Кэш деталей сборки истёк. Нажмите «Разобрать и проверить» заново.',
              },
              { status: 410 }
            );
          }
          const meshBundle = JSON.parse(meshRaw) as CachedCadMeshBundle;
          const rebuilt = rebuildCadResultFromMeshBundle(meshBundle, {
            excludedPartIndices: excludedList,
            recenterOnVisible: shouldRecenter,
            optionsOverride: {
              code: nextCode,
              title: nextTitle,
              manufacturer: nextManufacturer,
              category: finalCategoryPath.join('/'),
              domain: nextDomain,
            },
          });
          cachedResult = rebuilt.result;
          recenterShiftMm = rebuilt.recenterShiftMm;
        }

        const nextProfile = CATEGORY_PROFILES[nextDomain] ?? CATEGORY_PROFILES.generic;
        const supportsDin =
          nextDomain === 'electrical' && !isNonDinElectricalSubcategory(finalCategoryPath);
        cachedResult.componentCode = nextCode;
        cachedResult.category = finalCategoryPath.join('/');
        cachedResult.domain = nextDomain;
        cachedResult.rubimComponent.code = nextCode;
        cachedResult.rubimComponent.categoryPath = finalCategoryPath;
        cachedResult.rubimComponent.id = `${finalCategoryPath.join('/')}/${nextCode}`;
        if (!nextProfile.supportsUgo) {
          cachedResult.rubimComponent.svgUgo = null;
          cachedResult.diagnostics.checks.hasUgo = false;
        }
        cachedResult.rubimComponent.meta = {
          ...cachedResult.rubimComponent.meta,
          title: nextTitle,
          manufacturer: nextManufacturer,
          article: nextCode,
          domain: nextDomain,
          dinRail: supportsDin,
          modules: supportsDin ? cachedResult.rubimComponent.meta.modules : undefined,
        };
        if (cachedResult.rubimComponent.geometry3dJson) {
          cachedResult.rubimComponent.geometry3dJson = {
            ...cachedResult.rubimComponent.geometry3dJson,
            componentCode: nextCode,
          };
        }

        if (Array.isArray(body.connectors)) {
          cachedResult.rubimComponent.connectors = shiftConnectorsForRecenter(
            body.connectors as ComponentConnector[],
            recenterShiftMm,
            cachedResult.diagnostics.normalizedDimensionsMm
          );
        }

        const updatedLibrary = await persistConvertedResult(cachedResult);
        return NextResponse.json({
          ...cachedResult,
          cacheId,
          savedToLibrary: true,
          library: updatedLibrary,
        });
      }

      if (action === 'upload-chunk') {
        const uploadId = sanitizeUploadId(body.uploadId);
        const chunkIndex = parseNum(body.chunkIndex);
        const totalChunks = parseNum(body.totalChunks);
        if (
          chunkIndex === undefined ||
          totalChunks === undefined ||
          !Number.isInteger(chunkIndex) ||
          !Number.isInteger(totalChunks) ||
          totalChunks < 1 ||
          totalChunks > MAX_CHUNKS ||
          chunkIndex < 0 ||
          chunkIndex >= totalChunks
        ) {
          return NextResponse.json({ ok: false, error: 'Некорректные chunkIndex / totalChunks.' }, { status: 400 });
        }
        if (typeof body.chunkBase64 !== 'string' || !body.chunkBase64.trim()) {
          return NextResponse.json({ ok: false, error: 'Передайте chunkBase64 для upload-chunk.' }, { status: 400 });
        }
        const cleanedB64 = body.chunkBase64.replace(/^data:[^;]+;base64,/, '');
        const chunkBuf = Buffer.from(cleanedB64, 'base64');
        if (chunkBuf.length === 0 || chunkBuf.length > MAX_CHUNK_BYTES) {
          return NextResponse.json(
            { ok: false, error: 'Размер одного фрагмента должен быть от 1 байта до 16 МБ.' },
            { status: 400 }
          );
        }

        if (chunkIndex === 0) {
          await cleanupStaleUploads();
        }
        const uploadDir = path.join(UPLOAD_TMP_ROOT, uploadId);
        await fs.mkdir(uploadDir, { recursive: true });
        await fs.writeFile(path.join(uploadDir, `${String(chunkIndex).padStart(5, '0')}.part`), chunkBuf);

        return NextResponse.json({
          ok: true,
          action: 'upload-chunk',
          uploadId,
          chunkIndex,
          totalChunks,
          receivedBytes: chunkBuf.length,
        });
      }

      if (action === 'finalize-upload') {
        const uploadId = sanitizeUploadId(body.uploadId);
        const totalChunks = parseNum(body.totalChunks);
        if (totalChunks === undefined || !Number.isInteger(totalChunks) || totalChunks < 1 || totalChunks > MAX_CHUNKS) {
          return NextResponse.json({ ok: false, error: 'Некорректное значение totalChunks.' }, { status: 400 });
        }

        const uploadDir = path.join(UPLOAD_TMP_ROOT, uploadId);
        cleanupUploadDir = uploadDir;
        const partBuffers: Buffer[] = [];
        for (let i = 0; i < totalChunks; i++) {
          const partPath = path.join(uploadDir, `${String(i).padStart(5, '0')}.part`);
          partBuffers.push(await fs.readFile(partPath));
        }
        buffer = Buffer.concat(partBuffers);
      } else if (typeof body.contentBase64 === 'string' && body.contentBase64.trim()) {
        const cleanedB64 = body.contentBase64.replace(/^data:[^;]+;base64,/, '');
        buffer = Buffer.from(cleanedB64, 'base64');
      } else if (typeof body.contentText === 'string') {
        contentText = body.contentText;
      } else {
        return NextResponse.json(
          {
            ok: false,
            error: 'Передайте contentText или contentBase64 в JSON (или загрузите файл через multipart/form-data)',
          },
          { status: 400 }
        );
      }

      const domainRaw = String(body.domain || 'electrical');
      options = {
        filename: typeof body.filename === 'string' ? body.filename : undefined,
        format: (typeof body.format === 'string' ? body.format : 'auto') as CadInputFormat,
        code: typeof body.code === 'string' && body.code.trim() ? body.code.trim() : undefined,
        title: typeof body.title === 'string' && body.title.trim() ? body.title.trim() : undefined,
        manufacturer:
          typeof body.manufacturer === 'string' && body.manufacturer.trim()
            ? body.manufacturer.trim()
            : undefined,
        category:
          typeof body.category === 'string' && body.category.trim() ? body.category.trim() : undefined,
        domain: normalizeComponentDomain(domainRaw) ?? 'electrical',
        axisPreset: (typeof body.axisPreset === 'string' ? body.axisPreset : 'auto') as CadAxisPreset,
        unitScale: parseNum(body.unitScale),
        defaultDepthMm: parseNum(body.defaultDepthMm),
        defaultInwardOffsetMm: parseNum(body.defaultInwardOffsetMm),
      };
      saveToLibrary = parseBool(body.saveToLibrary);
      applyAnchorConnectors = parseBool(body.applyAnchorConnectors);
      excludedPartIndices = parseExcludedPartIndices(body.excludedPartIndices);
      if (body.recenterOnVisible !== undefined) {
        recenterOnVisible = parseBool(body.recenterOnVisible);
      }
    }

    try {
      const parsed = await convertCadBufferWithMeshBundle({ buffer, contentText, options });
      let result = parsed.result;
      const meshBundle = parsed.meshBundle;

      if (saveToLibrary && excludedPartIndices.length > 0 && meshBundle) {
        result = rebuildCadResultFromMeshBundle(meshBundle, {
          excludedPartIndices,
          recenterOnVisible,
        }).result;
      }

      if (
        applyAnchorConnectors &&
        result.rubimComponent.connectors.length === 0 &&
        result.diagnostics.anchorCandidates.length > 0
      ) {
        const isHyd = result.domain === 'hydraulic';
        result.rubimComponent.connectors = result.diagnostics.anchorCandidates.map(
          (a, idx): ComponentConnector => ({
            id: a.id,
            connectorKind: a.suggestedConnectorKind,
            label: a.id,
            role: isHyd
              ? idx === 0
                ? 'pipe_mix_out'
                : idx === 1
                ? 'pipe_hot_in'
                : 'pipe_cold_in'
              : idx % 2 === 0
              ? 'power_in'
              : 'power_out',
            clampType: isHyd ? 'thread_female' : 'screw',
            pipeDiameterDn: isHyd ? 20 : undefined,
            pipeThread: isHyd ? 'G 3/4"' : undefined,
            flowDirection: isHyd ? (idx === 0 ? 'outlet' : 'inlet') : undefined,
            medium: isHyd ? (idx === 0 ? 'mixed_water' : idx === 1 ? 'hot_water' : 'cold_water') : undefined,
            inwardOffsetMm: a.inwardOffsetMm,
            defaultWireColor: isHyd ? (idx === 1 ? '#ef4444' : idx === 2 ? '#0284c7' : '#f97316') : '#2563eb',
            pos2d: a.pos2d,
            pos3d: a.pos3d,
          })
        );
      }

      if (!saveToLibrary) {
        const cacheId = await saveConvertedResultToCache(result, meshBundle);
        return NextResponse.json({
          ...result,
          cacheId,
          savedToLibrary: false,
        });
      }

      const updatedLibrary = await persistConvertedResult(result);

      return NextResponse.json({
        ...result,
        savedToLibrary: true,
        library: updatedLibrary,
      });
    } finally {
      if (cleanupUploadDir) {
        await fs.rm(cleanupUploadDir, { recursive: true, force: true }).catch(() => {});
      }
    }
  } catch (err) {
    console.error('Ошибка CAD-конвертации:', err);
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : 'Не удалось сконвертировать CAD-файл в формат RuBIM',
      },
      { status: 400 }
    );
  }
}
