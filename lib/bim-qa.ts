import type {
  ComponentConnector,
  DimensionsMm,
  LibraryComponent,
} from './library-types';
import { resolveComponentCapabilities } from './category-profiles';
import {
  REVIT_MIN_CURVE_MM,
  sanitizeGeometry3DForRevit,
  type RevitSanitizationReport,
} from './revit-geometry-sanitizer';

export type BimQaSeverity = 'pass' | 'warn' | 'fail';

export interface BimQaCheck {
  id: string;
  category: 'revit' | 'geometry' | 'connectors' | 'views' | 'metadata';
  title: string;
  severity: BimQaSeverity;
  summary: string;
  details?: string[];
  actionTarget?: 'connectors' | 'params' | 'passport' | 'studio';
  actionLabel?: string;
}

export interface ConnectorDriftItem {
  connectorId: string;
  label: string;
  dxMm: number;
  dzMm: number;
  sideMismatch: boolean;
}

export interface BimQaReport {
  status: BimQaSeverity;
  passCount: number;
  warnCount: number;
  failCount: number;
  checks: BimQaCheck[];
  sanitizationReport: RevitSanitizationReport | null;
  connectorDrifts: ConnectorDriftItem[];
  missingInwardIds: string[];
}

export function evaluateComponentBimQa(
  component: LibraryComponent,
  options?: {
    connectors?: ComponentConnector[];
    dimensionsMm?: DimensionsMm;
  }
): BimQaReport {
  const caps = resolveComponentCapabilities(component);
  const connectors = options?.connectors ?? component.connectors ?? [];
  const dims = options?.dimensionsMm ??
    component.meta.dimensionsMm ?? { width: 36, height: 85, depth: 67.5 };

  const checks: BimQaCheck[] = [];
  let sanitizationReport: RevitSanitizationReport | null = null;
  const connectorDrifts: ConnectorDriftItem[] = [];
  const missingInwardIds: string[] = [];

  // 1. Габариты и единая система координат
  const hasValidDims =
    Boolean(component.meta.dimensionsMm) &&
    dims.width > 0 &&
    dims.height > 0 &&
    dims.depth > 0;

  if (!hasValidDims) {
    checks.push({
      id: 'dims-valid',
      category: 'geometry',
      title: 'Габариты (din_center_x_back_y_center_z)',
      severity: 'fail',
      summary: 'Не заданы корректные размеры width / height / depth в meta.json',
      actionTarget: 'studio',
      actionLabel: 'Задать в Студии',
    });
  } else if (
    component.geometry3dJson?.dimensionsMm &&
    (Math.abs(component.geometry3dJson.dimensionsMm.width - dims.width) > 0.5 ||
      Math.abs(component.geometry3dJson.dimensionsMm.height - dims.height) > 0.5 ||
      Math.abs(component.geometry3dJson.dimensionsMm.depth - dims.depth) > 0.5)
  ) {
    const gDims = component.geometry3dJson.dimensionsMm;
    checks.push({
      id: 'dims-sync',
      category: 'geometry',
      title: 'Согласованность meta.json и 3d.json',
      severity: 'warn',
      summary: `Расхождение габаритов: meta (${dims.width}×${dims.height}×${dims.depth}) vs 3d (${gDims.width}×${gDims.height}×${gDims.depth} мм)`,
      actionTarget: 'studio',
      actionLabel: 'Открыть в Студии',
    });
  } else {
    checks.push({
      id: 'dims-valid',
      category: 'geometry',
      title: 'Габариты и система координат',
      severity: 'pass',
      summary: `${dims.width} × ${dims.height} × ${dims.depth} мм (Y=0 спинка, Z=верх/низ)`,
    });
  }

  // 2. Revit ShortCurveTolerance (>= 0.85 мм)
  if (component.geometry3dJson) {
    const { report } = sanitizeGeometry3DForRevit(component.geometry3dJson, REVIT_MIN_CURVE_MM);
    sanitizationReport = report;

    const adjustments =
      report.mergedShortVerticesCount +
      report.droppedMicroHolesCount +
      report.clampedDimensionsCount +
      report.droppedMicroNodesCount;

    if (report.revitNodesCount === 0) {
      checks.push({
        id: 'revit-short-curve',
        category: 'revit',
        title: `Порог Revit ShortCurve (>= ${REVIT_MIN_CURVE_MM} мм)`,
        severity: 'fail',
        summary: 'После санитайзинга не осталось валидных 3D-примитивов для Revit',
        details: report.notes,
        actionTarget: 'studio',
        actionLabel: 'Проверить в Студии',
      });
    } else if (adjustments > 0) {
      checks.push({
        id: 'revit-short-curve',
        category: 'revit',
        title: `Санитайзинг Revit (>= ${REVIT_MIN_CURVE_MM} мм)`,
        severity: 'warn',
        summary: `Упрощено при экспорте: вершин ${report.mergedShortVerticesCount}, размеров ${report.clampedDimensionsCount}, микро-узлов ${report.droppedMicroNodesCount}`,
        details: report.notes,
        actionTarget: 'params',
        actionLabel: 'Предпросмотр санитайзинга',
      });
    } else {
      checks.push({
        id: 'revit-short-curve',
        category: 'revit',
        title: `Порог Revit ShortCurve (>= ${REVIT_MIN_CURVE_MM} мм)`,
        severity: 'pass',
        summary: `Все ${report.originalNodesCount} узл. проходят без упрощения`,
      });
    }
  } else if (component.has3d) {
    checks.push({
      id: 'revit-short-curve',
      category: 'revit',
      title: 'Декларативная геометрия 3d.json',
      severity: 'warn',
      summary: 'Используется процедурный 3d.js; для прямого FamilyBuilder желателен 3d.json',
      actionTarget: 'studio',
      actionLabel: 'Конвертировать в Студии',
    });
  } else {
    checks.push({
      id: 'revit-short-curve',
      category: 'revit',
      title: '3D-геометрия',
      severity: 'fail',
      summary: 'Отсутствует 3D-представление (3d.json или 3d.js)',
      actionTarget: 'studio',
      actionLabel: 'Создать в Студии',
    });
  }

  // 3. Коннекторы: наличие, синхронность 2D ↔ 3D и inwardOffsetMm
  if (caps.supportsConnectors) {
    if (connectors.length === 0) {
      checks.push({
        id: 'connectors-presence',
        category: 'connectors',
        title: 'Точки подключения (MEP Connectors)',
        severity: 'warn',
        summary: 'Коннекторы не размечены — в Revit/Archicad объект будет без портов',
        actionTarget: 'connectors',
        actionLabel: 'Разметить порты',
      });
    } else {
      for (const conn of connectors) {
        const expected3dX = conn.pos2d.x - dims.width / 2;
        const expected3dZ = conn.pos2d.y - dims.height / 2;
        const dxMm = +Math.abs(conn.pos3d.x - expected3dX).toFixed(2);
        const dzMm = +Math.abs(conn.pos3d.z - expected3dZ).toFixed(2);
        const sideMismatch =
          (conn.pos3d.side === 'top' ||
            conn.pos3d.side === 'bottom' ||
            conn.pos3d.side === 'left' ||
            conn.pos3d.side === 'right') &&
          conn.pos3d.side !== conn.pos2d.side;

        if (dxMm > 0.5 || dzMm > 0.5 || sideMismatch) {
          connectorDrifts.push({
            connectorId: conn.id,
            label: conn.label || conn.id,
            dxMm,
            dzMm,
            sideMismatch,
          });
        }

        if (conn.inwardOffsetMm === undefined || conn.inwardOffsetMm === null) {
          missingInwardIds.push(conn.id);
        }
      }

      if (connectorDrifts.length > 0) {
        checks.push({
          id: 'connectors-sync',
          category: 'connectors',
          title: 'Синхронность коннекторов 2D ↔ 3D',
          severity: 'warn',
          summary: `Рассинхрон у ${connectorDrifts.length} из ${connectors.length} порт(ов) (> 0.5 мм)`,
          details: connectorDrifts
            .slice(0, 5)
            .map(
              (d) =>
                `${d.label}: ΔX=${d.dxMm} мм, ΔZ=${d.dzMm} мм${d.sideMismatch ? ' (разные грани)' : ''}`
            ),
          actionTarget: 'connectors',
          actionLabel: 'Синхронизировать',
        });
      } else {
        checks.push({
          id: 'connectors-sync',
          category: 'connectors',
          title: 'Синхронность коннекторов 2D ↔ 3D',
          severity: 'pass',
          summary: `Все ${connectors.length} порт(ов) согласованы (Δ ≤ 0.5 мм)`,
        });
      }

      if (missingInwardIds.length > 0) {
        checks.push({
          id: 'connectors-inward',
          category: 'connectors',
          title: 'Глубина захода inwardOffsetMm',
          severity: 'warn',
          summary: `Не задан заход внутрь у ${missingInwardIds.length} коннект. (L_cut будет без припуска)`,
          details: [
            `Порты: ${missingInwardIds.slice(0, 6).join(', ')}${missingInwardIds.length > 6 ? '…' : ''}`,
          ],
          actionTarget: 'connectors',
          actionLabel: 'Задать inwardOffsetMm',
        });
      } else {
        const avgInward = +(
          connectors.reduce((s, c) => s + (c.inwardOffsetMm ?? 0), 0) / connectors.length
        ).toFixed(1);
        checks.push({
          id: 'connectors-inward',
          category: 'connectors',
          title: 'Глубина захода inwardOffsetMm',
          severity: 'pass',
          summary: `Задано для всех портов (среднее ${avgInward} мм для расчёта L_cut)`,
        });
      }
    }
  }

  // 4. Комплектность представлений (2D / 3D / УГО)
  const missingViews: string[] = [];
  if (!component.has2d) missingViews.push('2D SVG');
  if (!component.has3d) missingViews.push('3D');
  if (caps.supportsUgo && !component.hasUgo) missingViews.push('УГО ГОСТ');

  if (missingViews.length > 0) {
    checks.push({
      id: 'views-completeness',
      category: 'views',
      title: 'Комплектность видов (2D / 3D / УГО)',
      severity: 'warn',
      summary: `Отсутствуют: ${missingViews.join(', ')}`,
      actionTarget: 'studio',
      actionLabel: 'Дополнить в Студии',
    });
  } else {
    checks.push({
      id: 'views-completeness',
      category: 'views',
      title: 'Комплектность видов (2D / 3D / УГО)',
      severity: 'pass',
      summary: caps.supportsUgo
        ? '2D чертёж, 3D-модель и УГО ГОСТ в наличии'
        : '2D чертёж и 3D-модель в наличии',
    });
  }

  // 5. Паспорт и классификация BIM
  const missingMeta: string[] = [];
  if (!component.meta.title?.trim()) missingMeta.push('title');
  if (!component.meta.manufacturer?.trim()) missingMeta.push('manufacturer');
  if (missingMeta.length > 0) {
    checks.push({
      id: 'meta-passport',
      category: 'metadata',
      title: 'Паспорт BIM (meta.json)',
      severity: 'warn',
      summary: `Не заполнены поля: ${missingMeta.join(', ')}`,
      actionTarget: 'passport',
      actionLabel: 'Открыть паспорт',
    });
  } else {
    checks.push({
      id: 'meta-passport',
      category: 'metadata',
      title: 'Паспорт BIM (meta.json)',
      severity: 'pass',
      summary: `${component.meta.manufacturer} · ${caps.profile.revitCategoryHint}`,
    });
  }

  const passCount = checks.filter((c) => c.severity === 'pass').length;
  const warnCount = checks.filter((c) => c.severity === 'warn').length;
  const failCount = checks.filter((c) => c.severity === 'fail').length;
  const status: BimQaSeverity =
    failCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'pass';

  return {
    status,
    passCount,
    warnCount,
    failCount,
    checks,
    sanitizationReport,
    connectorDrifts,
    missingInwardIds,
  };
}
