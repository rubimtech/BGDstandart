import { NextRequest, NextResponse } from 'next/server';
import { scanComponentLibrary } from '@/lib/library-scanner';
import {
  getDb,
  persistComponentToDiskFolder,
  readLibraryFromDb,
  updateConnectorsInDbAndDisk,
  upsertComponentRow,
} from '@/lib/library-db';
import {
  REVIT_MIN_CURVE_MM,
  sanitizeGeometry3DForRevit,
} from '@/lib/rubim-package';
import { createDefault3DJsonFromDimensions } from '@/lib/geometry3d-builder';
import { flexConnectorsForDimensions, flexGeometry3DSpec } from '@/lib/parametric-flex';
import {
  buildRevitSharedParametersTxt,
  deterministicGuidForParam,
} from '@/lib/revit-shared-params';
import {
  convertCadBufferToRuBim,
  type CadAxisPreset,
  type CadInputFormat,
} from '@/lib/cad-converter';
import {
  syncRevitItemsToLibrary,
  type RevitReverseSyncItem,
} from '@/lib/revit-reverse-sync';
import { inferComponentDomain } from '@/lib/connectors-utils';
import { normalizeComponentDomain } from '@/lib/category-profiles';
import type {
  ComponentConnector,
  ComponentDomain,
  LibraryComponent,
} from '@/lib/library-types';

export const dynamic = 'force-dynamic';
export const revalidate = 0;
export const maxDuration = 60;

const MCP_PROTOCOL_VERSION = '2025-03-26';

const MCP_SERVER_INFO = {
  name: 'rubim-component-viewer-mcp',
  title: 'RuBIM Component Viewer & Revit Bridge MCP',
  version: '1.0.0',
};

const MCP_TOOLS = [
  {
    name: 'list_components',
    description:
      'Список компонентов библиотеки RuBIM (/library + SQLite library.db) с габаритами, доменом (electrical/hydraulic), коннекторами и параметрикой.',
    inputSchema: {
      type: 'object',
      properties: {
        domain: {
          type: 'string',
          enum: ['electrical', 'hydraulic'],
          description: 'Фильтр по домену: electrical или hydraulic',
        },
        search: {
          type: 'string',
          description: 'Фильтр по коду, наименованию или категории',
        },
        limit: {
          type: 'number',
          description: 'Максимальное количество записей (по умолчанию 50)',
        },
      },
    },
  },
  {
    name: 'get_component',
    description:
      'Получить полные инженерные данные компонента: meta.json, коннекторы (включая inwardOffsetMm), parametricSchema и при необходимости 3d.json / 2d.svg.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: {
          type: 'string',
          description: 'ID компонента (например, "Реле контроля и защиты/EKF_MRVA_63A") или CODE ("EKF_MRVA_63A")',
        },
        include3dJson: {
          type: 'boolean',
          description: 'Включить декларативную 3D-геометрию 3d.json',
        },
        includeSvg: {
          type: 'boolean',
          description: 'Включить 2d.svg и ugo.svg',
        },
      },
    },
  },
  {
    name: 'inspect_revit_sanitization',
    description:
      'Проверить и упростить 3D-геометрию компонента под порог Revit ShortCurveTolerance (по умолчанию >= 0.85 мм) с подробным отчётом.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: {
          type: 'string',
          description: 'ID или CODE компонента',
        },
        minCurveMm: {
          type: 'number',
          description: 'Порог минимального ребра/толщины в мм (по умолчанию 0.85)',
        },
        includeSanitizedSpec: {
          type: 'boolean',
          description: 'Вернуть также очищенный Geometry3DSpec для Revit',
        },
      },
    },
  },
  {
    name: 'flex_component_preview',
    description:
      'Тест параметрики (Flex Test): пересчитывает 3D-примитивы 3d.json (с учётом paramBinding.lockedPlanes) и 3D-коннекторы под заданные габариты мм без изменения БД.',
    inputSchema: {
      type: 'object',
      required: ['id'],
      properties: {
        id: { type: 'string', description: 'ID или CODE компонента' },
        widthMm: { type: 'number', description: 'Новая ширина по X (мм)' },
        heightMm: { type: 'number', description: 'Новая высота (мм)' },
        depthMm: { type: 'number', description: 'Новая глубина (мм)' },
        sanitizeForRevit: {
          type: 'boolean',
          description: 'Дополнительно прогнать санитайзер Revit >= 0.85 мм',
        },
      },
    },
  },
  {
    name: 'upsert_connectors',
    description:
      'Сохранить обновлённый массив коннекторов компонента в SQLite library.db, connectors.json и слой <g id="layer_connectors"> в 2d.svg.',
    inputSchema: {
      type: 'object',
      required: ['componentId', 'connectors'],
      properties: {
        componentId: {
          type: 'string',
          description: 'ID или CODE компонента в library.db',
        },
        connectors: {
          type: 'array',
          description: 'Массив ComponentConnector в миллиметрах (c pos2d, pos3d и inwardOffsetMm)',
          items: { type: 'object' },
        },
      },
    },
  },
  {
    name: 'convert_cad_to_rubim',
    description:
      'Сконвертировать CAD/3D/2D файл (STEP, IGES, BREP, DXF, SVG, OBJ, STL, GLB, glTF) в канонический формат RuBIM с диагностикой и автоизвлечением параметрики.',
    inputSchema: {
      type: 'object',
      properties: {
        filename: { type: 'string', description: 'Имя файла с расширением (напр. valve.step)' },
        format: {
          type: 'string',
          enum: ['auto', 'dxf', 'svg', 'step', 'iges', 'brep', 'obj', 'stl', 'glb', 'gltf'],
        },
        contentText: { type: 'string', description: 'Текстовое содержимое STEP/DXF/SVG/OBJ/glTF' },
        contentBase64: { type: 'string', description: 'Base64 содержимое бинарных GLB/STL/STEP' },
        code: { type: 'string' },
        title: { type: 'string' },
        manufacturer: { type: 'string' },
        category: { type: 'string' },
        domain: { type: 'string', enum: ['electrical', 'hydraulic'] },
        axisPreset: {
          type: 'string',
          enum: [
            'auto',
            'cad_z_up_to_rubim_vertical',
            'cad_z_up_front_plus_y',
            'cad_y_up_to_rubim_vertical',
            'cad_z_up_to_rubim_pipe_plan',
            'identity',
          ],
        },
        unitScale: { type: 'number' },
        defaultDepthMm: { type: 'number' },
        defaultInwardOffsetMm: { type: 'number' },
        applyAnchorConnectors: { type: 'boolean' },
        saveToLibrary: { type: 'boolean' },
      },
    },
  },
  {
    name: 'get_revit_shared_parameters',
    description:
      'Сформировать ФОП (Shared Parameters TXT) для Autodesk Revit с детерминированными UUIDv5 GUID для базовых параметров RuBIM и параметров CAD-компонентов.',
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description: 'Необязательный ID/CODE одного компонента; если не указан — для всей библиотеки',
        },
      },
    },
  },
  {
    name: 'sync_from_revit',
    description:
      'Обратная синхронизация семейства или набора семейств из Autodesk Revit в библиотеку RuBIM (обновляет/создаёт 3d.json, 2d.svg, meta.json, коннекторы и inwardOffsetMm).',
    inputSchema: {
      type: 'object',
      properties: {
        items: {
          type: 'array',
          description: 'Массив описаний семейств Revit (code, dimensionsMm, connectors, extrusions, meshes, parameters, geometryPolicy)',
          items: { type: 'object' },
        },
        code: { type: 'string', description: 'Код одного компонента, если передаётся одиночный объект' },
        geometryPolicy: {
          type: 'string',
          enum: ['auto', 'flex_dimensions', 'replace_geometry'],
        },
      },
    },
  },
];

function findComponent(
  components: LibraryComponent[],
  idOrCode: string
): LibraryComponent | undefined {
  const q = idOrCode.trim();
  if (!q) return undefined;
  return (
    components.find((c) => c.id === q) ??
    components.find((c) => c.code.toLowerCase() === q.toLowerCase()) ??
    components.find((c) => c.id.toLowerCase().endsWith(`/${q.toLowerCase()}`))
  );
}

function jsonRpcResult(id: string | number | null, result: unknown) {
  return NextResponse.json({
    jsonrpc: '2.0',
    id,
    result,
  });
}

function jsonRpcError(
  id: string | number | null,
  code: number,
  message: string,
  status = 200
) {
  return NextResponse.json(
    {
      jsonrpc: '2.0',
      id,
      error: { code, message },
    },
    { status }
  );
}

export async function GET() {
  const lib = await scanComponentLibrary();
  return NextResponse.json({
    protocol: 'MCP',
    transport: 'streamable-http-jsonrpc',
    protocolVersion: MCP_PROTOCOL_VERSION,
    serverInfo: MCP_SERVER_INFO,
    endpoint: '/api/mcp',
    capabilities: {
      tools: MCP_TOOLS.map((t) => ({ name: t.name, description: t.description })),
      resources: [
        'rubim://library/summary',
        'rubim://revit/shared-parameters.txt',
        'rubim://components/{id}',
      ],
    },
    stats: {
      totalComponents: lib.totalComponents,
      totalConnectors: lib.storageInfo?.totalConnectors ?? 0,
    },
  });
}

export async function POST(req: NextRequest) {
  let rpcId: string | number | null = null;

  try {
    const body = (await req.json()) as {
      jsonrpc?: string;
      id?: string | number | null;
      method?: string;
      params?: Record<string, unknown>;
    };

    rpcId = body.id ?? null;
    const method = typeof body.method === 'string' ? body.method : '';
    const params = (body.params && typeof body.params === 'object' ? body.params : {}) as Record<
      string,
      unknown
    >;

    if (!method) {
      return jsonRpcError(rpcId, -32600, 'Invalid JSON-RPC request: method is required', 400);
    }

    if (method === 'initialize') {
      return jsonRpcResult(rpcId, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
          resources: { subscribe: false, listChanged: false },
        },
        serverInfo: MCP_SERVER_INFO,
      });
    }

    if (method === 'notifications/initialized' || method === 'ping') {
      return jsonRpcResult(rpcId, {});
    }

    if (method === 'tools/list') {
      return jsonRpcResult(rpcId, { tools: MCP_TOOLS });
    }

    if (method === 'resources/list') {
      const lib = await scanComponentLibrary();
      return jsonRpcResult(rpcId, {
        resources: [
          {
            uri: 'rubim://library/summary',
            name: 'Сводка библиотеки RuBIM',
            mimeType: 'application/json',
          },
          {
            uri: 'rubim://revit/shared-parameters.txt',
            name: 'Файл общих параметров Revit (ФОП)',
            mimeType: 'text/plain',
          },
          ...lib.components.map((c) => ({
            uri: `rubim://components/${c.id}`,
            name: `${c.code} — ${c.meta.title || c.code}`,
            mimeType: 'application/json',
          })),
        ],
      });
    }

    if (method === 'resources/read') {
      const uri = String(params.uri || '');
      const lib = await scanComponentLibrary();

      if (uri === 'rubim://library/summary') {
        return jsonRpcResult(rpcId, {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(
                {
                  totalComponents: lib.totalComponents,
                  storageInfo: lib.storageInfo,
                  components: lib.components.map((c) => ({
                    id: c.id,
                    code: c.code,
                    domain: inferComponentDomain(c),
                    dimensionsMm: c.meta.dimensionsMm,
                    connectorsCount: c.connectors.length,
                  })),
                },
                null,
                2
              ),
            },
          ],
        });
      }

      if (uri === 'rubim://revit/shared-parameters.txt') {
        return jsonRpcResult(rpcId, {
          contents: [
            {
              uri,
              mimeType: 'text/plain; charset=utf-8',
              text: buildRevitSharedParametersTxt(lib.components),
            },
          ],
        });
      }

      if (uri.startsWith('rubim://components/')) {
        const compId = uri.slice('rubim://components/'.length);
        const comp = findComponent(lib.components, compId);
        if (!comp) {
          return jsonRpcError(rpcId, -32602, `Resource not found: ${uri}`);
        }
        return jsonRpcResult(rpcId, {
          contents: [
            {
              uri,
              mimeType: 'application/json',
              text: JSON.stringify(
                {
                  id: comp.id,
                  code: comp.code,
                  categoryPath: comp.categoryPath,
                  meta: comp.meta,
                  connectors: comp.connectors,
                  geometry3dJson: comp.geometry3dJson,
                },
                null,
                2
              ),
            },
          ],
        });
      }

      return jsonRpcError(rpcId, -32602, `Unknown resource URI: ${uri}`);
    }

    if (method === 'tools/call') {
      const toolName = String(params.name || '');
      const args = (
        params.arguments && typeof params.arguments === 'object' ? params.arguments : {}
      ) as Record<string, unknown>;

      const wrapToolOk = (payload: unknown) =>
        jsonRpcResult(rpcId, {
          content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
          structuredContent: payload,
        });

      const wrapToolErr = (msg: string) =>
        jsonRpcResult(rpcId, {
          isError: true,
          content: [{ type: 'text', text: msg }],
        });

      if (toolName === 'list_components') {
        const lib = await scanComponentLibrary();
        const domainFilter =
          args.domain === 'electrical' || args.domain === 'hydraulic' ? args.domain : null;
        const search = typeof args.search === 'string' ? args.search.trim().toLowerCase() : '';
        const limit =
          typeof args.limit === 'number' && Number.isFinite(args.limit) && args.limit > 0
            ? Math.min(200, Math.floor(args.limit))
            : 50;

        let items = lib.components.map((c) => ({
          id: c.id,
          code: c.code,
          categoryPath: c.categoryPath,
          domain: inferComponentDomain(c),
          title: c.meta.title ?? c.code,
          manufacturer: c.meta.manufacturer,
          dimensionsMm: c.meta.dimensionsMm,
          connectorsCount: c.connectors.length,
          has3dJson: c.has3dJson,
          parametricParametersCount: c.geometry3dJson?.parametricSchema?.parameters.length ?? 0,
          exportRubimUrl: `/api/library/export?format=rubim&id=${encodeURIComponent(c.id)}`,
        }));

        if (domainFilter) {
          items = items.filter((item) => item.domain === domainFilter);
        }
        if (search) {
          items = items.filter(
            (item) =>
              item.code.toLowerCase().includes(search) ||
              item.title.toLowerCase().includes(search) ||
              item.categoryPath.join('/').toLowerCase().includes(search)
          );
        }

        return wrapToolOk({
          totalMatched: items.length,
          components: items.slice(0, limit),
        });
      }

      if (toolName === 'get_component') {
        const id = String(args.id || '');
        const lib = await scanComponentLibrary();
        const comp = findComponent(lib.components, id);
        if (!comp) return wrapToolErr(`Компонент "${id}" не найден в библиотеке.`);

        return wrapToolOk({
          id: comp.id,
          code: comp.code,
          categoryPath: comp.categoryPath,
          domain: inferComponentDomain(comp),
          meta: comp.meta,
          connectors: comp.connectors,
          parametricSchema: comp.geometry3dJson?.parametricSchema ?? null,
          geometry3dNodesCount: comp.geometry3dJson?.nodes.length ?? 0,
          ...(args.include3dJson ? { geometry3dJson: comp.geometry3dJson } : {}),
          ...(args.includeSvg ? { svg2d: comp.svgContent, svgUgo: comp.ugoSvgContent } : {}),
        });
      }

      if (toolName === 'inspect_revit_sanitization') {
        const id = String(args.id || '');
        const lib = await scanComponentLibrary();
        const comp = findComponent(lib.components, id);
        if (!comp) return wrapToolErr(`Компонент "${id}" не найден.`);

        const minCurveMm =
          typeof args.minCurveMm === 'number' && Number.isFinite(args.minCurveMm) && args.minCurveMm > 0
            ? args.minCurveMm
            : REVIT_MIN_CURVE_MM;
        const dims = comp.meta.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 };
        const baseSpec =
          comp.geometry3dJson ??
          createDefault3DJsonFromDimensions(comp.code, dims, comp.meta.title, comp.meta.manufacturer);

        const sanitized = sanitizeGeometry3DForRevit(baseSpec, minCurveMm);
        return wrapToolOk({
          id: comp.id,
          code: comp.code,
          report: sanitized.report,
          revitReady: sanitized.spec.nodes.length > 0,
          ...(args.includeSanitizedSpec ? { sanitizedSpec: sanitized.spec } : {}),
        });
      }

      if (toolName === 'flex_component_preview') {
        const id = String(args.id || '');
        const lib = await scanComponentLibrary();
        const comp = findComponent(lib.components, id);
        if (!comp) return wrapToolErr(`Компонент "${id}" не найден.`);

        const baseDims = comp.meta.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 };
        const baseSpec =
          comp.geometry3dJson ??
          createDefault3DJsonFromDimensions(
            comp.code,
            baseDims,
            comp.meta.title,
            comp.meta.manufacturer
          );

        const overrides = {
          widthMm: typeof args.widthMm === 'number' ? args.widthMm : baseDims.width,
          heightMm: typeof args.heightMm === 'number' ? args.heightMm : baseDims.height,
          depthMm: typeof args.depthMm === 'number' ? args.depthMm : baseDims.depth,
        };

        const flexedSpec = flexGeometry3DSpec(baseSpec, overrides);
        const flexedConnectors = flexConnectorsForDimensions(
          comp.connectors,
          baseSpec.dimensionsMm ?? baseDims,
          overrides
        );
        const sanitizedReport =
          args.sanitizeForRevit !== false
            ? sanitizeGeometry3DForRevit(flexedSpec).report
            : undefined;

        return wrapToolOk({
          id: comp.id,
          code: comp.code,
          baseDimensionsMm: baseSpec.dimensionsMm ?? baseDims,
          flexedDimensionsMm: flexedSpec.dimensionsMm,
          nodesCount: flexedSpec.nodes.length,
          connectors: flexedConnectors.map((c) => ({
            id: c.id,
            label: c.label,
            pos3d: c.pos3d,
            inwardOffsetMm: c.inwardOffsetMm ?? 0,
          })),
          sanitizationReport: sanitizedReport,
        });
      }

      if (toolName === 'upsert_connectors') {
        const componentIdInput = String(args.componentId || '').trim();
        const connectors = Array.isArray(args.connectors)
          ? (args.connectors as ComponentConnector[])
          : null;
        if (!componentIdInput || !connectors) {
          return wrapToolErr('Передайте componentId и массив connectors.');
        }

        const lib = await scanComponentLibrary();
        const comp = findComponent(lib.components, componentIdInput);
        if (!comp) return wrapToolErr(`Компонент "${componentIdInput}" не найден.`);

        const updatedLibrary = await updateConnectorsInDbAndDisk(comp.id, connectors);
        const updatedComp = updatedLibrary?.components.find((c) => c.id === comp.id);
        return wrapToolOk({
          ok: true,
          id: comp.id,
          connectorsCount: updatedComp?.connectors.length ?? connectors.length,
          connectors: updatedComp?.connectors ?? connectors,
        });
      }

      if (toolName === 'convert_cad_to_rubim') {
        let buffer: Buffer | undefined;
        let contentText: string | undefined;
        if (typeof args.contentBase64 === 'string' && args.contentBase64.trim()) {
          const cleaned = args.contentBase64.replace(/^data:[^;]+;base64,/, '');
          buffer = Buffer.from(cleaned, 'base64');
        } else if (typeof args.contentText === 'string') {
          contentText = args.contentText;
        } else {
          return wrapToolErr('Передайте contentText или contentBase64 для конвертации CAD.');
        }

        const domain: ComponentDomain =
          normalizeComponentDomain(args.domain) ?? 'electrical';
        const result = await convertCadBufferToRuBim({
          buffer,
          contentText,
          options: {
            filename: typeof args.filename === 'string' ? args.filename : undefined,
            format: (typeof args.format === 'string' ? args.format : 'auto') as CadInputFormat,
            code: typeof args.code === 'string' ? args.code : undefined,
            title: typeof args.title === 'string' ? args.title : undefined,
            manufacturer: typeof args.manufacturer === 'string' ? args.manufacturer : undefined,
            category: typeof args.category === 'string' ? args.category : undefined,
            domain,
            axisPreset: (typeof args.axisPreset === 'string'
              ? args.axisPreset
              : 'auto') as CadAxisPreset,
            unitScale: typeof args.unitScale === 'number' ? args.unitScale : undefined,
            defaultDepthMm:
              typeof args.defaultDepthMm === 'number' ? args.defaultDepthMm : undefined,
            defaultInwardOffsetMm:
              typeof args.defaultInwardOffsetMm === 'number'
                ? args.defaultInwardOffsetMm
                : undefined,
          },
        });

        if (
          args.applyAnchorConnectors &&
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
              medium: isHyd
                ? idx === 0
                  ? 'mixed_water'
                  : idx === 1
                  ? 'hot_water'
                  : 'cold_water'
                : undefined,
              inwardOffsetMm: a.inwardOffsetMm,
              defaultWireColor: isHyd
                ? idx === 1
                  ? '#ef4444'
                  : idx === 2
                  ? '#0284c7'
                  : '#f97316'
                : '#2563eb',
              pos2d: a.pos2d,
              pos3d: a.pos3d,
            })
          );
        }

        if (args.saveToLibrary) {
          await scanComponentLibrary();
          const rc = result.rubimComponent;
          const comp: LibraryComponent = {
            id: rc.id,
            code: rc.code,
            categoryPath: rc.categoryPath,
            relativePath: `library/${rc.categoryPath.join('/')}/${rc.code}`,
            files: [],
            has2d: Boolean(rc.svg2d),
            hasUgo: Boolean(rc.svgUgo),
            has3d: Boolean(rc.code3dJs || rc.geometry3dJson),
            has3dJson: Boolean(rc.geometry3dJson),
            hasConnectors: rc.connectors.length > 0,
            svgContent: rc.svg2d,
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
          readLibraryFromDb();
        }

        return wrapToolOk({
          ...result,
          savedToLibrary: Boolean(args.saveToLibrary),
        });
      }

      if (toolName === 'get_revit_shared_parameters') {
        const lib = await scanComponentLibrary();
        const id = typeof args.id === 'string' ? args.id.trim() : '';
        const target = id
          ? (() => {
              const found = findComponent(lib.components, id);
              return found ? [found] : null;
            })()
          : lib.components;

        if (!target) {
          return wrapToolErr(`Компонент "${id}" не найден.`);
        }

        const txt = buildRevitSharedParametersTxt(target);
        const sampleGuids = {
          RuBIM_Code: deterministicGuidForParam('RuBIM_Code'),
          RuBIM_Width: deterministicGuidForParam('RuBIM_Width'),
          RuBIM_Height: deterministicGuidForParam('RuBIM_Height'),
          RuBIM_Depth: deterministicGuidForParam('RuBIM_Depth'),
          RuBIM_InwardOffset_mm: deterministicGuidForParam('RuBIM_InwardOffset_mm'),
          RuBIM_CutLength_mm: deterministicGuidForParam('RuBIM_CutLength_mm'),
        };

        return wrapToolOk({
          filename: 'RuBIM_SharedParameters.txt',
          componentsCovered: target.length,
          sampleDeterministicGuids: sampleGuids,
          downloadUrl: id
            ? `/api/library/export?format=shared-params&id=${encodeURIComponent(target[0].id)}`
            : '/api/library/export?format=shared-params',
          contentTxt: txt,
        });
      }

      if (toolName === 'sync_from_revit') {
        await scanComponentLibrary();
        const items = Array.isArray(args.items)
          ? (args.items as RevitReverseSyncItem[])
          : typeof args.code === 'string'
          ? [args as unknown as RevitReverseSyncItem]
          : null;

        if (!items || items.length === 0) {
          return wrapToolErr('Передайте массив items или объект с полем code для синхронизации из Revit.');
        }

        const res = await syncRevitItemsToLibrary(items);
        return wrapToolOk({
          ok: res.ok,
          syncedCount: res.syncedCount,
          createdCount: res.createdCount,
          updatedCount: res.updatedCount,
          results: res.results,
        });
      }

      return jsonRpcError(rpcId, -32601, `Unknown MCP tool: ${toolName}`);
    }

    return jsonRpcError(rpcId, -32601, `Method not found: ${method}`);
  } catch (err) {
    console.error('Ошибка MCP API:', err);
    return jsonRpcError(
      rpcId,
      -32603,
      err instanceof Error ? err.message : 'Internal MCP error',
      500
    );
  }
}
