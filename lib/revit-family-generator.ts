import type { ComponentConnector, Geometry3DSpec, LibraryComponent } from './library-types';
import { createDefault3DJsonFromDimensions } from './geometry3d-builder';
import { inferComponentDomain } from './connectors-utils';
import { resolveComponentCapabilities } from './category-profiles';
import { sanitizeGeometry3DForRevit } from './revit-geometry-sanitizer';

export interface RevitFamilyBlueprint {
  componentCode: string;
  builtInCategory: string;
  familyTemplateHint: string;
  orientationProfile: 'vertical_din_wall' | 'pipe_plan';
  sanitizedNodesCount: number;
  csharpCode: string;
}

function csStr(s: string | undefined): string {
  return (s || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

export function generateRevitFamilyBlueprint(
  comp: LibraryComponent,
  overrideSpec?: Geometry3DSpec | null,
  overrideConnectors?: ComponentConnector[]
): RevitFamilyBlueprint {
  const domain = inferComponentDomain(comp);
  const caps = resolveComponentCapabilities(comp);
  const isWallVerticalEquipment =
    caps.profile.revitCategoryHint === 'OST_MechanicalEquipment' ||
    Boolean(comp.meta?.mounting && /настенн|wall|вертик/i.test(comp.meta.mounting));
  const isPipePlan = domain === 'hydraulic' && !isWallVerticalEquipment;
  const dims = overrideSpec?.dimensionsMm ?? comp.meta.dimensionsMm ?? {
    width: 36,
    height: 85,
    depth: 67.5,
  };
  const rawSpec =
    overrideSpec ??
    comp.geometry3dJson ??
    createDefault3DJsonFromDimensions(comp.code, dims, comp.meta.title, comp.meta.manufacturer);
  const sanitized = sanitizeGeometry3DForRevit(rawSpec);
  const connectors = overrideConnectors ?? comp.connectors ?? [];

  const builtInCategory =
    caps.profile.revitCategoryHint === 'OST_PipeAccessory' && isWallVerticalEquipment
      ? 'OST_MechanicalEquipment'
      : caps.profile.revitCategoryHint;
  const familyTemplateHint =
    builtInCategory === 'OST_MechanicalEquipment'
      ? 'Metric Mechanical Equipment.rft'
      : isPipePlan
      ? 'Metric Pipe Accessory.rft'
      : domain === 'electrical'
      ? 'Metric Electrical Equipment.rft'
      : 'Metric Generic Model.rft';

  const safeClass = `${comp.code.replace(/[^a-zA-Z0-9_]/g, '_')}_FamilyBuilder`;
  const paramLines = (sanitized.spec.parametricSchema?.parameters ?? []).map((p) => {
    const specType =
      p.valueType === 'integer'
        ? 'SpecTypeId.Int.Integer'
        : p.valueType === 'angle_deg'
        ? 'SpecTypeId.Angle'
        : p.valueType === 'text'
        ? 'SpecTypeId.String.Text'
        : 'SpecTypeId.Length';
    const valExpr =
      p.valueType === 'length_mm'
        ? `${Number(p.defaultValue) || 0} * MM_TO_FT`
        : p.valueType === 'text'
        ? `"${csStr(String(p.defaultValue))}"`
        : `${Number(p.defaultValue) || 0}`;
    return `            EnsureParam(fm, "${csStr(p.name)}", ${specType}, ${p.isInstance ? 'true' : 'false'}, ${valExpr});`;
  });

  const connLines = connectors.map((c) => {
    const kind = c.connectorKind === 'pipe' ? 'Pipe' : 'Electrical';
    const inward = c.inwardOffsetMm ?? 0;
    return `            // Порт ${c.id} (${csStr(c.label)}) | ${kind} | inwardOffsetMm=${inward} мм
            CreateRuBimConnector(familyDoc, "${csStr(c.id)}", "${kind}", new XYZ(${c.pos3d.x} * MM_TO_FT, ${c.pos3d.y} * MM_TO_FT, ${-c.pos3d.z} * MM_TO_FT), new XYZ(${c.pos3d.direction.dx}, ${c.pos3d.direction.dy}, ${-c.pos3d.direction.dz}), ${c.pipeDiameterDn ?? 0}, ${inward});`;
  });

  const nodeComments = sanitized.spec.nodes.slice(0, 12).map((n, i) => {
    const locked =
      'paramBinding' in n && n.paramBinding?.lockedPlanes?.length
        ? `lockedPlanes=[${n.paramBinding.lockedPlanes.join(',')}]`
        : 'static';
    return `            // [${i + 1}] ${n.type} "${csStr(n.name || `node_${i + 1}`)}" (${locked})`;
  });

  const csharpCode = `// Автогенерация RuBIM Studio · Revit C# API (.NET / Nice3point.Revit.Sdk)
// Источник: ${comp.code}.rubim -> revit/3d.revit.json + RuBIM_SharedParameters.txt
using Autodesk.Revit.DB;
using Autodesk.Revit.DB.Electrical;
using Autodesk.Revit.DB.Plumbing;

namespace RuBIM.RevitPlugin.Generated
{
    public static class ${safeClass}
    {
        private const double MM_TO_FT = 1.0 / 304.8;

        public static void BuildFamily(Document familyDoc)
        {
            // Шаблон: ${familyTemplateHint} | Категория: BuiltInCategory.${builtInCategory}
            var fm = familyDoc.FamilyManager;
            EnsureSharedParams(familyDoc, fm);

            // Габаритные и декларативные параметры RuBIM
            EnsureParam(fm, "RuBIM_Code", SpecTypeId.String.Text, false, "${csStr(comp.code)}");
            EnsureParam(fm, "RuBIM_Width", SpecTypeId.Length, false, ${dims.width} * MM_TO_FT);
            EnsureParam(fm, "RuBIM_Height", SpecTypeId.Length, false, ${dims.height} * MM_TO_FT);
            EnsureParam(fm, "RuBIM_Depth", SpecTypeId.Length, false, ${dims.depth} * MM_TO_FT);
${paramLines.length > 0 ? paramLines.join('\n') : '            // Дополнительные параметры из parametricSchema отсутствуют'}

            // Построение очищенных примитивов (>= 0.85 мм): ${sanitized.spec.nodes.length} шт.
${nodeComments.join('\n')}
            BuildSanitizedPrimitivesFromPackage(familyDoc, "revit/3d.revit.json");

            // Создание MEP-коннекторов и перенос inwardOffsetMm (L_cut = L_model + inwardA + inwardB)
${connLines.length > 0 ? connLines.join('\n') : '            // Коннекторы не заданы для данной категории'}
        }
    }
}
`;

  return {
    componentCode: comp.code,
    builtInCategory,
    familyTemplateHint,
    orientationProfile: isPipePlan ? 'pipe_plan' : 'vertical_din_wall',
    sanitizedNodesCount: sanitized.spec.nodes.length,
    csharpCode,
  };
}
