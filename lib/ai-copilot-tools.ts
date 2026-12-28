import { Type, type FunctionDeclaration, type Schema } from '@google/genai';
import { scanComponentLibrary } from './library-scanner';
import { readLibraryFromDb, safeParseGeometry3D } from './library-db';
import { convertCadBufferToRuBim, type CadAxisPreset, type CadInputFormat } from './cad-converter';
import {
  REVIT_MIN_CURVE_MM,
  sanitizeGeometry3DForRevit,
} from './revit-geometry-sanitizer';
import { evaluateComponentBimQa } from './bim-qa';
import {
  directionFor2DSide,
  directionFor3DSide,
  syncConnectorsLayerInSvg,
} from './connectors-utils';
import { createDefault3DJsonFromDimensions } from './geometry3d-builder';
import {
  buildReferencePlanesFromDims,
  generateDeclarative2DSvg,
  generateDeclarativeUgoSvg,
} from './studio-templates';
import { parseCategoryPath } from './category-profiles';
import type {
  ComponentConnector,
  ComponentDomain,
  ComponentMeta,
  ConnectorRole,
  ConnectorSide,
  ConnectorSide2D,
  DimensionsMm,
  Geometry3DSpec,
  LibraryComponent,
  Primitive3DNode,
} from './library-types';
import type {
  AiComponentDraft,
  ChatFileAttachment,
} from './ai-copilot-types';

export function convertJsonSchemaToGeminiSchema(
  raw: unknown,
  depth = 0
): Schema | undefined {
  if (!raw || typeof raw !== 'object' || depth > 5) return undefined;
  const obj = raw as Record<string, unknown>;
  const rawType = typeof obj.type === 'string' ? obj.type.toLowerCase() : undefined;
  const desc = typeof obj.description === 'string' ? obj.description : undefined;

  if (rawType === 'string') {
    const schema: Schema = { type: Type.STRING, ...(desc ? { description: desc } : {}) };
    if (Array.isArray(obj.enum)) {
      schema.enum = obj.enum.filter((v): v is string => typeof v === 'string');
    }
    return schema;
  }
  if (rawType === 'number') {
    return { type: Type.NUMBER, ...(desc ? { description: desc } : {}) };
  }
  if (rawType === 'integer') {
    return { type: Type.INTEGER, ...(desc ? { description: desc } : {}) };
  }
  if (rawType === 'boolean') {
    return { type: Type.BOOLEAN, ...(desc ? { description: desc } : {}) };
  }
  if (rawType === 'array') {
    const itemSchema =
      convertJsonSchemaToGeminiSchema(obj.items, depth + 1) ?? { type: Type.STRING };
    return {
      type: Type.ARRAY,
      items: itemSchema,
      ...(desc ? { description: desc } : {}),
    };
  }
  if (rawType === 'object' || obj.properties) {
    const rawProps =
      obj.properties && typeof obj.properties === 'object'
        ? (obj.properties as Record<string, unknown>)
        : {};
    const properties: Record<string, Schema> = {};
    for (const [k, v] of Object.entries(rawProps)) {
      const converted = convertJsonSchemaToGeminiSchema(v, depth + 1);
      if (converted) properties[k] = converted;
    }
    if (Object.keys(properties).length === 0) {
      return {
        type: Type.OBJECT,
        properties: {
          inputJson: {
            type: Type.STRING,
            description: 'Опциональные параметры вызова в виде JSON-строки',
          },
        },
        ...(desc ? { description: desc } : {}),
      };
    }
    const required = Array.isArray(obj.required)
      ? obj.required.filter((r): r is string => typeof r === 'string' && r in properties)
      : undefined;
    return {
      type: Type.OBJECT,
      properties,
      ...(required && required.length > 0 ? { required } : {}),
      ...(desc ? { description: desc } : {}),
    };
  }

  return desc ? { type: Type.STRING, description: desc } : undefined;
}

export const RUBIM_AI_FUNCTION_DECLARATIONS: FunctionDeclaration[] = [
  {
    name: 'rubim_list_components',
    description:
      'Получить список компонентов библиотеки RuBIM с кодами, категориями, доменами и габаритами для поиска аналогов или шаблонов.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        search: {
          type: Type.STRING,
          description: 'Фильтр по коду, названию или категории',
        },
        domain: {
          type: Type.STRING,
          enum: ['electrical', 'hydraulic', 'furniture', 'architecture', 'generic'],
          description: 'Фильтр по инженерному домену',
        },
        limit: {
          type: Type.INTEGER,
          description: 'Максимум записей (по умолчанию 25)',
        },
      },
    },
  },
  {
    name: 'rubim_get_component',
    description:
      'Прочитать детальную инженерную структуру компонента из библиотеки (meta.json, узлы 3d.json, коннекторы с inwardOffsetMm, 2d.svg и ugo.svg).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        idOrCode: {
          type: Type.STRING,
          description: 'Код (например EKF_MRVA_63A, STOUT_SVM_0003) или полный ID компонента',
        },
        includeSvg: {
          type: Type.BOOLEAN,
          description: 'Включить тексты 2d.svg и ugo.svg',
        },
      },
      required: ['idOrCode'],
    },
  },
  {
    name: 'rubim_inspect_revit_sanitization',
    description:
      'Проверить 3D-геометрию компонента или JSON-строку 3d.json на порог Revit ShortCurveTolerance (>= 0.85 мм).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        idOrCode: {
          type: Type.STRING,
          description: 'Код/ID существующего компонента (если geometry3dJsonText не передан)',
        },
        geometry3dJsonText: {
          type: Type.STRING,
          description: 'Опциональный JSON текста 3d.json для проверки перед предпросмотром',
        },
      },
    },
  },
  {
    name: 'rubim_convert_attached_cad',
    description:
      'Запустить CAD-конвертер RuBIM (STEP, IGES, BREP, DXF, SVG, OBJ, STL, GLB, glTF) для прикреплённого к чату файла, чтобы извлечь габариты, узлы 3d.json, 2d.svg и точки подключения.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        attachmentId: {
          type: Type.STRING,
          description: 'ID или имя файла из списка вложений текущего сообщения',
        },
        code: {
          type: Type.STRING,
          description: 'Код нового компонента (латиница, цифры, _)',
        },
        domain: {
          type: Type.STRING,
          enum: ['electrical', 'hydraulic', 'furniture', 'architecture', 'generic'],
        },
        axisPreset: {
          type: Type.STRING,
          enum: [
            'auto',
            'cad_z_up_to_rubim_vertical',
            'cad_z_up_front_plus_y',
            'cad_y_up_to_rubim_vertical',
            'cad_z_up_to_rubim_pipe_plan',
            'identity',
          ],
        },
        unitScale: {
          type: Type.NUMBER,
          description: 'Коэффициент перевода в мм (1000 если исходник в метрах)',
        },
        defaultDepthMm: {
          type: Type.NUMBER,
          description: 'Глубина по умолчанию в мм для чисто плоских 2D DXF/SVG чертежей',
        },
      },
      required: ['attachmentId'],
    },
  },
  {
    name: 'rubim_propose_new_component',
    description:
      'Сформировать полный черновик НОВОГО BIM-компонента RuBIM (3d.json, 2d.svg, ugo.svg, connectors, meta) для предпросмотра во вьюпорте с подтверждением пользователя.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        code: {
          type: Type.STRING,
          description: 'Уникальный код папки (только A-Z, 0-9, _), напр. SCHNEIDER_IC60N_2P',
        },
        category: {
          type: Type.STRING,
          description: 'Категория через "/" (напр. "Автоматические выключатели" или "Трубопроводная арматура")',
        },
        title: {
          type: Type.STRING,
          description: 'Полное наименование компонента на русском',
        },
        domain: {
          type: Type.STRING,
          enum: ['electrical', 'hydraulic', 'furniture', 'architecture', 'generic'],
        },
        manufacturer: { type: Type.STRING },
        article: { type: Type.STRING },
        widthMm: { type: Type.NUMBER },
        heightMm: { type: Type.NUMBER },
        depthMm: { type: Type.NUMBER },
        dinRail: { type: Type.BOOLEAN },
        modules: { type: Type.NUMBER },
        description: { type: Type.STRING },
        geometry3dJsonText: {
          type: Type.STRING,
          description:
            'JSON-строка Geometry3DSpec (units:"mm", coordinateSystem:"din_center_x_back_y_center_z", materials:{...}, nodes:[box|cylinder|extrudeProfile|faceLabel]).',
        },
        connectorsJsonText: {
          type: Type.STRING,
          description:
            'JSON-массив ComponentConnector[] в миллиметрах (id, label, role, connectorKind, inwardOffsetMm, pos2d, pos3d).',
        },
        svgContent: {
          type: Type.STRING,
          description: 'Опциональный исходный текст 2d.svg в мм (если не передан, сгенерируется автоматически по 3D и габаритам).',
        },
        ugoSvgContent: {
          type: Type.STRING,
          description: 'Опциональный текст ugo.svg (ГОСТ 2.755/2.721); если не передан, сгенерируется базовый символ.',
        },
        changeSummary: {
          type: Type.STRING,
          description: 'Краткое резюме созданного компонента на русском',
        },
      },
      required: ['code', 'category', 'title', 'domain', 'widthMm', 'heightMm', 'depthMm', 'changeSummary'],
    },
  },
  {
    name: 'rubim_propose_component_patch',
    description:
      'Предложить точечную правку текущего открытого компонента (изменить конкретные 3D-узлы по nodeIndex, материалы, габариты, 2d.svg, ugo.svg, коннекторы или meta) как черновик для предпросмотра.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        targetIdOrCode: {
          type: Type.STRING,
          description: 'ID или код редактируемого компонента',
        },
        metaPatchJsonText: {
          type: Type.STRING,
          description: 'JSON-объект обновляемых полей ComponentMeta (title, dimensionsMm, manufacturer, article, modules, description, etc.)',
        },
        patchNodesJsonText: {
          type: Type.STRING,
          description:
            'JSON-массив операций над nodes[] в 3d.json: [{"action":"replace"|"add"|"remove","nodeIndex":0,"node":{...}}]. Предпочтительно для точечной правки выбранной детали!',
        },
        patchMaterialsJsonText: {
          type: Type.STRING,
          description: 'JSON-объект добавляемых или обновляемых материалов materials в 3d.json',
        },
        geometry3dJsonText: {
          type: Type.STRING,
          description: 'Опционально: полная обновлённая JSON-строка Geometry3DSpec (если перестраивается вся модель)',
        },
        connectorsJsonText: {
          type: Type.STRING,
          description: 'Опционально: полный обновлённый JSON-массив ComponentConnector[]',
        },
        patchConnectorsJsonText: {
          type: Type.STRING,
          description:
            'Опционально: массив точечных обновлений коннекторов по id: [{"id":"conn_1","inwardOffsetMm":14,"pos3d":{...},"pos2d":{...}}]',
        },
        svgContent: {
          type: Type.STRING,
          description: 'Опционально: обновлённый текст 2d.svg',
        },
        ugoSvgContent: {
          type: Type.STRING,
          description: 'Опционально: обновлённый текст ugo.svg',
        },
        changeSummary: {
          type: Type.STRING,
          description: 'Понятное описание внесённых изменений на русском',
        },
      },
      required: ['changeSummary'],
    },
  },
];

function sanitizeCode(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\s+/g, '_')
    .replace(/[^A-Za-z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || `RUBIM_AI_${Date.now().toString().slice(-5)}`;
}

function inferSide2DFromPoint(x: number, y: number, dims: DimensionsMm): ConnectorSide2D {
  const dists: Array<{ s: ConnectorSide2D; d: number }> = [
    { s: 'top', d: Math.abs(y) },
    { s: 'bottom', d: Math.abs(dims.height - y) },
    { s: 'left', d: Math.abs(x) },
    { s: 'right', d: Math.abs(dims.width - x) },
  ];
  dists.sort((a, b) => a.d - b.d);
  return dists[0].s;
}

function normalizeConnectors(
  rawList: unknown,
  dims: DimensionsMm,
  domain: ComponentDomain
): ComponentConnector[] {
  if (!Array.isArray(rawList)) return [];
  const defaultKind = domain === 'hydraulic' ? 'pipe' : 'electrical';
  const defaultRole: ConnectorRole = domain === 'hydraulic' ? 'pipe_supply' : 'universal';

  return rawList
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => {
      const id = String(item.id || `conn_${idx + 1}`).trim();
      const label = String(item.label || item.id || `P${idx + 1}`).trim();
      const role = (typeof item.role === 'string' ? item.role : defaultRole) as ConnectorRole;
      const connectorKind =
        item.connectorKind === 'pipe' || item.connectorKind === 'electrical'
          ? item.connectorKind
          : role.startsWith('pipe_')
          ? 'pipe'
          : defaultKind;

      const rawPos2d =
        item.pos2d && typeof item.pos2d === 'object'
          ? (item.pos2d as Record<string, unknown>)
          : null;
      const rawPos3d =
        item.pos3d && typeof item.pos3d === 'object'
          ? (item.pos3d as Record<string, unknown>)
          : null;

      let x2d = rawPos2d && typeof rawPos2d.x === 'number' ? rawPos2d.x : undefined;
      let y2d = rawPos2d && typeof rawPos2d.y === 'number' ? rawPos2d.y : undefined;
      let x3d = rawPos3d && typeof rawPos3d.x === 'number' ? rawPos3d.x : undefined;
      let y3d = rawPos3d && typeof rawPos3d.y === 'number' ? rawPos3d.y : undefined;
      let z3d = rawPos3d && typeof rawPos3d.z === 'number' ? rawPos3d.z : undefined;

      if (x2d === undefined && x3d !== undefined) x2d = +(x3d + dims.width / 2).toFixed(2);
      if (y2d === undefined && z3d !== undefined) y2d = +(z3d + dims.height / 2).toFixed(2);
      if (x2d === undefined) x2d = +(dims.width / 2).toFixed(2);
      if (y2d === undefined) y2d = 0;

      if (x3d === undefined) x3d = +(x2d - dims.width / 2).toFixed(2);
      if (z3d === undefined) z3d = +(y2d - dims.height / 2).toFixed(2);
      if (y3d === undefined) y3d = +(dims.depth * 0.5).toFixed(2);

      const side2d: ConnectorSide2D =
        rawPos2d?.side === 'top' ||
        rawPos2d?.side === 'bottom' ||
        rawPos2d?.side === 'left' ||
        rawPos2d?.side === 'right'
          ? rawPos2d.side
          : inferSide2DFromPoint(x2d, y2d, dims);

      const side3d: ConnectorSide =
        rawPos3d?.side === 'top' ||
        rawPos3d?.side === 'bottom' ||
        rawPos3d?.side === 'left' ||
        rawPos3d?.side === 'right' ||
        rawPos3d?.side === 'front' ||
        rawPos3d?.side === 'back'
          ? rawPos3d.side
          : side2d;

      const dir2d =
        rawPos2d?.direction &&
        typeof (rawPos2d.direction as Record<string, unknown>).dx === 'number' &&
        typeof (rawPos2d.direction as Record<string, unknown>).dy === 'number'
          ? (rawPos2d.direction as { dx: number; dy: number })
          : directionFor2DSide(side2d);

      const dir3d =
        rawPos3d?.direction &&
        typeof (rawPos3d.direction as Record<string, unknown>).dx === 'number' &&
        typeof (rawPos3d.direction as Record<string, unknown>).dy === 'number' &&
        typeof (rawPos3d.direction as Record<string, unknown>).dz === 'number'
          ? (rawPos3d.direction as { dx: number; dy: number; dz: number })
          : directionFor3DSide(side3d);

      const inwardOffsetMm =
        typeof item.inwardOffsetMm === 'number' && Number.isFinite(item.inwardOffsetMm)
          ? Math.max(0, +item.inwardOffsetMm.toFixed(2))
          : connectorKind === 'pipe'
          ? 14
          : 12;

      return {
        ...(item as unknown as ComponentConnector),
        id,
        label,
        role,
        connectorKind,
        inwardOffsetMm,
        pos2d: {
          x: +x2d.toFixed(2),
          y: +y2d.toFixed(2),
          side: side2d,
          direction: dir2d,
        },
        pos3d: {
          x: +x3d.toFixed(2),
          y: +y3d.toFixed(2),
          z: +z3d.toFixed(2),
          side: side3d,
          direction: dir3d,
        },
      };
    });
}

function buildQaSummaryForDraft(
  code: string,
  categoryPath: string[],
  meta: ComponentMeta,
  spec: Geometry3DSpec | null | undefined,
  svgContent: string | null | undefined,
  ugoSvgContent: string | null | undefined,
  connectors: ComponentConnector[]
): AiComponentDraft['qaSummary'] {
  const pseudoComp: LibraryComponent = {
    id: `${categoryPath.join('/')}/${code}`,
    code,
    categoryPath,
    relativePath: `library/${categoryPath.join('/')}/${code}`,
    files: [],
    has2d: Boolean(svgContent?.trim()),
    hasUgo: Boolean(ugoSvgContent?.trim()),
    has3d: Boolean(spec),
    has3dJson: Boolean(spec),
    hasConnectors: connectors.length > 0,
    svgContent: svgContent ?? null,
    ugoSvgContent: ugoSvgContent ?? null,
    code3dContent: null,
    geometry3dContent: spec ? JSON.stringify(spec) : null,
    geometry3dJson: spec ?? null,
    connectors,
    meta,
  };
  const qa = evaluateComponentBimQa(pseudoComp, {
    connectors,
    dimensionsMm: meta.dimensionsMm,
  });
  const revitIssues = qa.sanitizationReport
    ? qa.sanitizationReport.mergedShortVerticesCount +
      qa.sanitizationReport.droppedMicroHolesCount +
      qa.sanitizationReport.clampedDimensionsCount +
      qa.sanitizationReport.droppedMicroNodesCount
    : 0;
  const notes = qa.checks
    .filter((c) => c.severity !== 'pass')
    .map((c) => `${c.title}: ${c.summary}`);

  return {
    status: qa.status,
    passCount: qa.passCount,
    totalChecks: qa.checks.length,
    revitIssues,
    notes,
  };
}

function normalizeGeometrySpec(
  rawSpec: Geometry3DSpec,
  code: string,
  dims: DimensionsMm
): Geometry3DSpec {
  const safeDims: DimensionsMm = {
    width: rawSpec.dimensionsMm?.width > 0 ? rawSpec.dimensionsMm.width : dims.width,
    height: rawSpec.dimensionsMm?.height > 0 ? rawSpec.dimensionsMm.height : dims.height,
    depth: rawSpec.dimensionsMm?.depth > 0 ? rawSpec.dimensionsMm.depth : dims.depth,
  };
  return {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode: rawSpec.componentCode || code,
    dimensionsMm: safeDims,
    materials:
      rawSpec.materials && Object.keys(rawSpec.materials).length > 0
        ? rawSpec.materials
        : {
            body: { color: '#f1f5f9', roughness: 0.38, metalness: 0.05 },
            dark: { color: '#1e293b', roughness: 0.45, metalness: 0.08 },
            metal: { color: '#cbd5e1', roughness: 0.25, metalness: 0.85 },
          },
    nodes: Array.isArray(rawSpec.nodes) ? rawSpec.nodes : [],
    parametricSchema: rawSpec.parametricSchema ?? {
      version: 1,
      referencePlanes: buildReferencePlanesFromDims(safeDims),
      parameters: [
        {
          name: 'RuBIM_Width',
          label: 'Ширина (X)',
          valueType: 'length_mm',
          defaultValue: safeDims.width,
          role: 'overall_dimension',
        },
        {
          name: 'RuBIM_Height',
          label: 'Высота (Z)',
          valueType: 'length_mm',
          defaultValue: safeDims.height,
          role: 'overall_dimension',
        },
        {
          name: 'RuBIM_Depth',
          label: 'Глубина (Y)',
          valueType: 'length_mm',
          defaultValue: safeDims.depth,
          role: 'overall_dimension',
        },
      ],
    },
  };
}

export interface RubimToolContext {
  currentComponent?: LibraryComponent | null;
  attachments: ChatFileAttachment[];
  onDraftProduced: (draft: AiComponentDraft) => void;
}

export async function executeRubimTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: RubimToolContext
): Promise<{ ok: boolean; result: unknown; traceSummary: string }> {
  await scanComponentLibrary();
  const lib = readLibraryFromDb();

  if (toolName === 'rubim_list_components') {
    const search = typeof args.search === 'string' ? args.search.trim().toLowerCase() : '';
    const domain = typeof args.domain === 'string' ? args.domain : '';
    const limit =
      typeof args.limit === 'number' && args.limit > 0 ? Math.min(80, args.limit) : 25;

    const filtered = lib.components
      .filter((c) => {
        if (domain && (c.meta.domain ?? 'electrical') !== domain) return false;
        if (!search) return true;
        return (
          c.code.toLowerCase().includes(search) ||
          (c.meta.title ?? '').toLowerCase().includes(search) ||
          c.categoryPath.join(' / ').toLowerCase().includes(search)
        );
      })
      .slice(0, limit)
      .map((c) => ({
        id: c.id,
        code: c.code,
        category: c.categoryPath.join(' / '),
        title: c.meta.title,
        domain: c.meta.domain ?? 'electrical',
        dimensionsMm: c.meta.dimensionsMm,
        connectorsCount: c.connectors.length,
        has3dJson: c.has3dJson,
      }));

    return {
      ok: true,
      result: { totalFound: filtered.length, components: filtered },
      traceSummary: `Найдено ${filtered.length} компонент(ов)`,
    };
  }

  if (toolName === 'rubim_get_component') {
    const q = String(args.idOrCode || '').trim();
    const found =
      (ctx.currentComponent &&
      (ctx.currentComponent.id === q ||
        ctx.currentComponent.code.toLowerCase() === q.toLowerCase())
        ? ctx.currentComponent
        : undefined) ??
      lib.components.find((c) => c.id === q) ??
      lib.components.find((c) => c.code.toLowerCase() === q.toLowerCase()) ??
      lib.components.find((c) => c.id.toLowerCase().endsWith(`/${q.toLowerCase()}`));

    if (!found) {
      return {
        ok: false,
        result: { error: `Компонент "${q}" не найден в библиотеке.` },
        traceSummary: `Компонент ${q} не найден`,
      };
    }

    return {
      ok: true,
      result: {
        id: found.id,
        code: found.code,
        category: found.categoryPath.join(' / '),
        meta: found.meta,
        connectors: found.connectors,
        geometry3dJson: found.geometry3dJson,
        ...(args.includeSvg
          ? {
              svgContent: found.svgContent,
              ugoSvgContent: found.ugoSvgContent,
            }
          : {}),
      },
      traceSummary: `Загружен паспорт ${found.code}`,
    };
  }

  if (toolName === 'rubim_inspect_revit_sanitization') {
    let spec: Geometry3DSpec | null = null;
    if (typeof args.geometry3dJsonText === 'string' && args.geometry3dJsonText.trim()) {
      spec = safeParseGeometry3D(args.geometry3dJsonText);
      if (!spec) {
        return {
          ok: false,
          result: { error: 'Некорректный JSON в geometry3dJsonText.' },
          traceSummary: 'Ошибка разбора 3d.json',
        };
      }
    } else if (typeof args.idOrCode === 'string' && args.idOrCode.trim()) {
      const q = args.idOrCode.trim();
      const found =
        lib.components.find((c) => c.id === q) ??
        lib.components.find((c) => c.code.toLowerCase() === q.toLowerCase());
      spec = found?.geometry3dJson ?? null;
    } else {
      spec = ctx.currentComponent?.geometry3dJson ?? null;
    }

    if (!spec) {
      return {
        ok: false,
        result: { error: '3D-геометрия 3d.json не найдена для проверки.' },
        traceSummary: 'Нет 3d.json для проверки',
      };
    }

    const sanitized = sanitizeGeometry3DForRevit(spec, REVIT_MIN_CURVE_MM);
    return {
      ok: true,
      result: { report: sanitized.report },
      traceSummary: `ShortCurve: ${sanitized.report.originalNodesCount} -> ${sanitized.report.revitNodesCount} узл.`,
    };
  }

  if (toolName === 'rubim_convert_attached_cad') {
    const query = String(args.attachmentId || '').trim();
    const att =
      ctx.attachments.find((a) => a.id === query) ??
      ctx.attachments.find((a) => a.name.toLowerCase() === query.toLowerCase());
    if (!att) {
      return {
        ok: false,
        result: { error: `Вложение "${query}" не найдено среди прикреплённых файлов.` },
        traceSummary: `Файл ${query} не найден`,
      };
    }

    const buffer = att.base64
      ? Buffer.from(att.base64, 'base64')
      : Buffer.from(att.textContent ?? '', 'utf8');

    const converted = await convertCadBufferToRuBim({
      buffer,
      options: {
        filename: att.name,
        format: 'auto' as CadInputFormat,
        code: typeof args.code === 'string' ? sanitizeCode(args.code) : undefined,
        domain: (typeof args.domain === 'string' ? args.domain : undefined) as
          | ComponentDomain
          | undefined,
        axisPreset: (typeof args.axisPreset === 'string' ? args.axisPreset : 'auto') as CadAxisPreset,
        unitScale: typeof args.unitScale === 'number' ? args.unitScale : undefined,
        defaultDepthMm: typeof args.defaultDepthMm === 'number' ? args.defaultDepthMm : undefined,
      },
    });

    return {
      ok: true,
      result: {
        diagnostics: converted.diagnostics,
        meta: converted.rubimComponent.meta,
        connectors: converted.rubimComponent.connectors,
        geometry3dJson: converted.rubimComponent.geometry3dJson,
        svgContent: converted.rubimComponent.svg2d,
        ugoSvgContent: converted.rubimComponent.svgUgo,
      },
      traceSummary: `CAD ${att.name}: ${converted.diagnostics.partsCount} дет., ${converted.diagnostics.normalizedDimensionsMm.width}×${converted.diagnostics.normalizedDimensionsMm.height}×${converted.diagnostics.normalizedDimensionsMm.depth} мм`,
    };
  }

  if (toolName === 'rubim_propose_new_component') {
    const code = sanitizeCode(String(args.code || 'RUBIM_NEW_COMPONENT'));
    const categoryStr = String(args.category || 'Пользовательские компоненты').trim();
    const categoryPath = parseCategoryPath(categoryStr, 'Пользовательские компоненты').filter(Boolean);
    const domain = (
      typeof args.domain === 'string' ? args.domain : 'electrical'
    ) as ComponentDomain;
    const dims: DimensionsMm = {
      width: Math.max(2, Number(args.widthMm) || 36),
      height: Math.max(2, Number(args.heightMm) || 85),
      depth: Math.max(2, Number(args.depthMm) || 67.5),
    };
    const title = String(args.title || code).trim();
    const manufacturer =
      typeof args.manufacturer === 'string' && args.manufacturer.trim()
        ? args.manufacturer.trim()
        : undefined;

    let parsedSpec: Geometry3DSpec | null = null;
    if (typeof args.geometry3dJsonText === 'string' && args.geometry3dJsonText.trim()) {
      const parsed = safeParseGeometry3D(args.geometry3dJsonText);
      if (!parsed) {
        return {
          ok: false,
          result: {
            error:
              'geometry3dJsonText не является корректным Geometry3DSpec (нужен JSON с массивом nodes[]). Исправьте JSON и вызовите инструмент снова.',
          },
          traceSummary: 'Ошибка схемы 3d.json — повтор',
        };
      }
      parsedSpec = normalizeGeometrySpec(parsed, code, dims);
    } else {
      parsedSpec = createDefault3DJsonFromDimensions(code, dims, title, manufacturer);
    }

    const finalDims = parsedSpec.dimensionsMm;

    let connectors: ComponentConnector[] = [];
    if (typeof args.connectorsJsonText === 'string' && args.connectorsJsonText.trim()) {
      try {
        const parsedConns = JSON.parse(args.connectorsJsonText);
        connectors = normalizeConnectors(parsedConns, finalDims, domain);
      } catch {
        return {
          ok: false,
          result: { error: 'connectorsJsonText не является валидным JSON-массивом.' },
          traceSummary: 'Ошибка JSON коннекторов',
        };
      }
    }

    const meta: ComponentMeta = {
      title,
      domain,
      manufacturer,
      article: typeof args.article === 'string' ? args.article : undefined,
      dinRail:
        typeof args.dinRail === 'boolean' ? args.dinRail : domain === 'electrical',
      modules: typeof args.modules === 'number' ? args.modules : undefined,
      description: typeof args.description === 'string' ? args.description : undefined,
      dimensionsMm: finalDims,
    };

    const rawSvg =
      typeof args.svgContent === 'string' && args.svgContent.trim()
        ? args.svgContent.trim()
        : generateDeclarative2DSvg(code, meta, parsedSpec, connectors);
    const svgContent =
      connectors.length > 0 ? syncConnectorsLayerInSvg(rawSvg, connectors) : rawSvg;

    const ugoSvgContent =
      typeof args.ugoSvgContent === 'string' && args.ugoSvgContent.trim()
        ? args.ugoSvgContent.trim()
        : generateDeclarativeUgoSvg(code, domain);

    const qaSummary = buildQaSummaryForDraft(
      code,
      categoryPath,
      meta,
      parsedSpec,
      svgContent,
      ugoSvgContent,
      connectors
    );

    const draft: AiComponentDraft = {
      draftId: `draft_${Date.now()}`,
      action: 'create_new',
      code,
      category: categoryPath.join(' / '),
      meta,
      geometry3dJson: parsedSpec,
      svgContent,
      ugoSvgContent,
      connectors,
      changeSummary: String(args.changeSummary || `Создан черновик ${code}`),
      qaSummary,
    };

    ctx.onDraftProduced(draft);

    return {
      ok: true,
      result: {
        draftCreated: true,
        code: draft.code,
        category: draft.category,
        dimensionsMm: finalDims,
        nodesCount: parsedSpec.nodes.length,
        connectorsCount: connectors.length,
        qaSummary,
      },
      traceSummary: `Черновик ${draft.code} (${parsedSpec.nodes.length} узл., ${connectors.length} порт.)`,
    };
  }

  if (toolName === 'rubim_propose_component_patch') {
    const q = typeof args.targetIdOrCode === 'string' ? args.targetIdOrCode.trim() : '';
    const base =
      (q
        ? lib.components.find((c) => c.id === q) ??
          lib.components.find((c) => c.code.toLowerCase() === q.toLowerCase())
        : undefined) ?? ctx.currentComponent;

    if (!base) {
      return {
        ok: false,
        result: { error: 'Нет активного компонента для правки. Используйте rubim_propose_new_component.' },
        traceSummary: 'Не выбран компонент для правки',
      };
    }

    let nextMeta: ComponentMeta = JSON.parse(JSON.stringify(base.meta ?? {}));
    if (typeof args.metaPatchJsonText === 'string' && args.metaPatchJsonText.trim()) {
      try {
        const metaPatch = JSON.parse(args.metaPatchJsonText) as Record<string, unknown>;
        nextMeta = {
          ...nextMeta,
          ...(metaPatch as ComponentMeta),
        };
      } catch {
        return {
          ok: false,
          result: { error: 'metaPatchJsonText содержит некорректный JSON.' },
          traceSummary: 'Ошибка metaPatch JSON',
        };
      }
    }

    const baseDims: DimensionsMm = nextMeta.dimensionsMm ??
      base.meta.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 };

    let nextSpec: Geometry3DSpec | null = base.geometry3dJson
      ? (JSON.parse(JSON.stringify(base.geometry3dJson)) as Geometry3DSpec)
      : null;

    if (typeof args.geometry3dJsonText === 'string' && args.geometry3dJsonText.trim()) {
      const parsed = safeParseGeometry3D(args.geometry3dJsonText);
      if (!parsed) {
        return {
          ok: false,
          result: { error: 'geometry3dJsonText не прошёл валидацию Geometry3DSpec.' },
          traceSummary: 'Ошибка 3d.json в правке',
        };
      }
      nextSpec = normalizeGeometrySpec(parsed, base.code, baseDims);
    } else if (
      (typeof args.patchNodesJsonText === 'string' && args.patchNodesJsonText.trim()) ||
      (typeof args.patchMaterialsJsonText === 'string' && args.patchMaterialsJsonText.trim())
    ) {
      if (!nextSpec) {
        nextSpec = createDefault3DJsonFromDimensions(
          base.code,
          baseDims,
          nextMeta.title,
          nextMeta.manufacturer
        );
      }

      if (typeof args.patchMaterialsJsonText === 'string' && args.patchMaterialsJsonText.trim()) {
        try {
          const matPatch = JSON.parse(args.patchMaterialsJsonText) as Geometry3DSpec['materials'];
          nextSpec.materials = { ...nextSpec.materials, ...matPatch };
        } catch {
          return {
            ok: false,
            result: { error: 'patchMaterialsJsonText содержит некорректный JSON.' },
            traceSummary: 'Ошибка материалов JSON',
          };
        }
      }

      if (typeof args.patchNodesJsonText === 'string' && args.patchNodesJsonText.trim()) {
        try {
          const ops = JSON.parse(args.patchNodesJsonText) as Array<{
            action?: 'replace' | 'add' | 'remove';
            nodeIndex?: number;
            node?: Primitive3DNode;
          }>;
          if (!Array.isArray(ops)) throw new Error('Expected array');
          const nodes = [...nextSpec.nodes];
          // Apply removes from highest index downward if mixed, or process explicitly
          const sortedOps = [...ops].sort((a, b) => {
            if (a.action === 'remove' && b.action === 'remove') {
              return (b.nodeIndex ?? -1) - (a.nodeIndex ?? -1);
            }
            return 0;
          });
          for (const op of sortedOps) {
            if (op.action === 'replace' && typeof op.nodeIndex === 'number' && op.node) {
              if (op.nodeIndex >= 0 && op.nodeIndex < nodes.length) {
                nodes[op.nodeIndex] = op.node;
              }
            } else if (op.action === 'add' && op.node) {
              nodes.push(op.node);
            } else if (op.action === 'remove' && typeof op.nodeIndex === 'number') {
              if (op.nodeIndex >= 0 && op.nodeIndex < nodes.length) {
                nodes.splice(op.nodeIndex, 1);
              }
            }
          }
          nextSpec.nodes = nodes;
        } catch {
          return {
            ok: false,
            result: { error: 'patchNodesJsonText должен быть корректным JSON-массивом операций.' },
            traceSummary: 'Ошибка операций над узлами',
          };
        }
      }
      nextSpec = normalizeGeometrySpec(nextSpec, base.code, nextMeta.dimensionsMm ?? nextSpec.dimensionsMm);
    }

    if (nextSpec) {
      nextMeta.dimensionsMm = nextSpec.dimensionsMm;
    }

    const finalDims = nextMeta.dimensionsMm ?? baseDims;
    const domain = (nextMeta.domain ?? 'electrical') as ComponentDomain;
    let nextConnectors: ComponentConnector[] = JSON.parse(
      JSON.stringify(base.connectors ?? [])
    );

    if (typeof args.connectorsJsonText === 'string' && args.connectorsJsonText.trim()) {
      try {
        nextConnectors = normalizeConnectors(
          JSON.parse(args.connectorsJsonText),
          finalDims,
          domain
        );
      } catch {
        return {
          ok: false,
          result: { error: 'connectorsJsonText содержит некорректный JSON.' },
          traceSummary: 'Ошибка коннекторов JSON',
        };
      }
    } else if (
      typeof args.patchConnectorsJsonText === 'string' &&
      args.patchConnectorsJsonText.trim()
    ) {
      try {
        const patches = JSON.parse(args.patchConnectorsJsonText) as Array<
          Partial<ComponentConnector> & { id: string }
        >;
        if (!Array.isArray(patches)) throw new Error('Expected array');
        for (const patch of patches) {
          const idx = nextConnectors.findIndex((c) => c.id === patch.id);
          if (idx >= 0) {
            const merged = {
              ...nextConnectors[idx],
              ...patch,
              pos2d: patch.pos2d
                ? { ...nextConnectors[idx].pos2d, ...patch.pos2d }
                : nextConnectors[idx].pos2d,
              pos3d: patch.pos3d
                ? { ...nextConnectors[idx].pos3d, ...patch.pos3d }
                : nextConnectors[idx].pos3d,
            };
            nextConnectors[idx] = normalizeConnectors([merged], finalDims, domain)[0];
          } else {
            nextConnectors.push(normalizeConnectors([patch], finalDims, domain)[0]);
          }
        }
      } catch {
        return {
          ok: false,
          result: { error: 'patchConnectorsJsonText содержит некорректный JSON.' },
          traceSummary: 'Ошибка правки коннекторов',
        };
      }
    }

    const rawSvg =
      typeof args.svgContent === 'string' && args.svgContent.trim()
        ? args.svgContent.trim()
        : base.svgContent ?? null;
    const nextSvg =
      rawSvg && nextConnectors.length > 0
        ? syncConnectorsLayerInSvg(rawSvg, nextConnectors)
        : rawSvg;
    const nextUgo =
      typeof args.ugoSvgContent === 'string' && args.ugoSvgContent.trim()
        ? args.ugoSvgContent.trim()
        : base.ugoSvgContent ?? null;

    const qaSummary = buildQaSummaryForDraft(
      base.code,
      base.categoryPath,
      nextMeta,
      nextSpec,
      nextSvg,
      nextUgo,
      nextConnectors
    );

    const draft: AiComponentDraft = {
      draftId: `draft_${Date.now()}`,
      action: 'patch_current',
      targetComponentId: base.id,
      code: base.code,
      category: base.categoryPath.join(' / '),
      meta: nextMeta,
      geometry3dJson: nextSpec,
      svgContent: nextSvg,
      ugoSvgContent: nextUgo,
      connectors: nextConnectors,
      changeSummary: String(args.changeSummary || `Обновлён компонент ${base.code}`),
      qaSummary,
    };

    ctx.onDraftProduced(draft);

    return {
      ok: true,
      result: {
        patched: true,
        targetId: base.id,
        dimensionsMm: finalDims,
        nodesCount: nextSpec?.nodes.length ?? 0,
        connectorsCount: nextConnectors.length,
        qaSummary,
      },
      traceSummary: `Правка ${base.code}: ${draft.changeSummary}`,
    };
  }

  return {
    ok: false,
    result: { error: `Неизвестный инструмент RuBIM: ${toolName}` },
    traceSummary: `Неизвестный инструмент ${toolName}`,
  };
}
