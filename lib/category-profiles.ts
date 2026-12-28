import type {
  CategoryNode,
  ComponentCapabilities,
  ComponentDomain,
  LibraryComponent,
} from './library-types';
import { isPipeConnector } from './connectors-utils';

export interface CategoryProfile {
  id: ComponentDomain;
  label: string;
  shortLabel: string;
  supportsUgo: boolean;
  supportsConnectors: boolean;
  supportsDinModules: boolean;
  supportsSchemes: boolean;
  view2dLabel: string;
  viewUgoLabel: string;
  view3dLabel: string;
  defaultMounting: string;
  revitCategoryHint: string;
}

export const CATEGORY_PROFILES: Record<ComponentDomain, CategoryProfile> = {
  electrical: {
    id: 'electrical',
    label: 'Электрика',
    shortLabel: 'Электрика',
    supportsUgo: true,
    supportsConnectors: true,
    supportsDinModules: true,
    supportsSchemes: true,
    view2dLabel: '2D Вид (SVG)',
    viewUgoLabel: 'УГО Однолинейная схема (ГОСТ ЕСКД)',
    view3dLabel: '3D Модель',
    defaultMounting: 'DIN-рейка 35 мм / Монтажная коробка',
    revitCategoryHint: 'OST_ElectricalEquipment',
  },
  hydraulic: {
    id: 'hydraulic',
    label: 'Гидравлика / ОВК',
    shortLabel: 'Гидравлика',
    supportsUgo: true,
    supportsConnectors: true,
    supportsDinModules: false,
    supportsSchemes: true,
    view2dLabel: '2D Чертёж (SVG)',
    viewUgoLabel: 'УГО Схемное обозначение (ГОСТ)',
    view3dLabel: '3D Модель',
    defaultMounting: 'Резьбовое / Фланцевое соединение',
    revitCategoryHint: 'OST_PipeAccessory',
  },
  furniture: {
    id: 'furniture',
    label: 'Мебель и интерьер',
    shortLabel: 'Мебель',
    supportsUgo: false,
    supportsConnectors: false,
    supportsDinModules: false,
    supportsSchemes: false,
    view2dLabel: '2D План / Фасад (SVG)',
    viewUgoLabel: 'Схемное обозначение',
    view3dLabel: '3D Модель',
    defaultMounting: 'Напольное / Интерьерное размещение',
    revitCategoryHint: 'OST_Furniture',
  },
  architecture: {
    id: 'architecture',
    label: 'Архитектура / Конструкции',
    shortLabel: 'Архитектура',
    supportsUgo: false,
    supportsConnectors: false,
    supportsDinModules: false,
    supportsSchemes: false,
    view2dLabel: '2D План / Разрез (SVG)',
    viewUgoLabel: 'Схемное обозначение',
    view3dLabel: '3D Модель',
    defaultMounting: 'Проём / Опора / Конструкция',
    revitCategoryHint: 'OST_GenericModel',
  },
  generic: {
    id: 'generic',
    label: 'Универсальный объект',
    shortLabel: 'Универсальный',
    supportsUgo: false,
    supportsConnectors: false,
    supportsDinModules: false,
    supportsSchemes: false,
    view2dLabel: '2D Проекция (SVG)',
    viewUgoLabel: 'Схемное обозначение',
    view3dLabel: '3D Модель',
    defaultMounting: 'Свободное размещение',
    revitCategoryHint: 'OST_GenericModel',
  },
};

export const DOMAIN_OPTIONS: Array<{
  id: ComponentDomain;
  label: string;
  description: string;
}> = [
  {
    id: 'electrical',
    label: 'Электрика (щиты, розетки, выключатели, освещение)',
    description: 'УГО ГОСТ и точки подключения; модули DIN только для щитовых аппаратов',
  },
  {
    id: 'hydraulic',
    label: 'Гидравлика / ОВК (арматура, трубы, клапаны)',
    description: 'УГО и трубные порты с заходом резьбы inwardOffsetMm',
  },
  {
    id: 'furniture',
    label: 'Мебель и интерьер (без УГО и коннекторов)',
    description: 'Только 2D план/фасад и 3D-модель, без схем и клемм',
  },
  {
    id: 'architecture',
    label: 'Архитектура / Конструкции (двери, окна, изделия)',
    description: '2D план/разрез и 3D-модель без инженерных коннекторов',
  },
  {
    id: 'generic',
    label: 'Универсальный BIM-объект',
    description: 'Гибкий профиль без обязательных УГО и коннекторов',
  },
];

export function normalizeComponentDomain(raw: unknown): ComponentDomain | undefined {
  if (typeof raw !== 'string') return undefined;
  const v = raw.trim().toLowerCase();
  if (
    v === 'electrical' ||
    v === 'hydraulic' ||
    v === 'furniture' ||
    v === 'architecture' ||
    v === 'generic'
  ) {
    return v;
  }
  return undefined;
}

/**
 * Разбирает строку вида "Электрика / Электроустановочное оборудование"
 * в безопасный массив сегментов categoryPath.
 */
export function parseCategoryPath(raw: string | undefined | null, fallback = 'Новые компоненты'): string[] {
  const parts = String(raw || '')
    .split('/')
    .map((s) =>
      s
        .trim()
        .replace(/[\\:*?"<>|]+/g, '_')
        .replace(/\.{2,}/g, '_')
    )
    .filter((s) => s.length > 0 && s !== '.');
  return parts.length > 0 ? parts : [fallback];
}

export function inferDomainFromCategoryPath(categoryPath?: string[]): ComponentDomain | undefined {
  const catJoined = (categoryPath || []).join(' ').toLowerCase();
  if (!catJoined) return undefined;

  if (
    /мебел|стол|стул|кресл|шкаф|диван|интерьер|кроват|полк|тумб|гардероб|стеллаж|furniture/.test(
      catJoined
    )
  ) {
    return 'furniture';
  }
  if (
    /электр|щит|автомат|узо|дифавтомат|реле|клемм|шин|коммутац|счётчик|счетчик|источник|блок питан|розет|выключат|освещен|светильн|ламп|люстр|трек|прожектор|датчик|контроллер/.test(
      catJoined
    ) ||
    /(?:^|[^а-яёa-z0-9_])(?:свет|бра)(?=$|[^а-яёa-z0-9_])/.test(catJoined)
  ) {
    return 'electrical';
  }
  if (/архитектур|двер|окн|стен|перегород|лестниц|фасад|конструкц|arch/.test(catJoined)) {
    return 'architecture';
  }
  if (/гидравл|труб|арматур|клапан|овк|отоплен|отопит|кот[её]л|бойлер|сантех|насос|тепло|вентиляц/.test(catJoined)) {
    return 'hydraulic';
  }
  return undefined;
}

/**
 * Определяет не-DIN подкатегории электрики (розетки, выключатели, освещение, светильники).
 * Они относятся к домену 'electrical' (имеют УГО и клеммы), но не являются DIN-модулями.
 */
export function isNonDinElectricalSubcategory(categoryPath?: string[]): boolean {
  const catJoined = (categoryPath || []).join(' ').toLowerCase();
  return (
    /электроустановоч|розет|выключат|освещен|светильн|ламп|люстр|трек|прожектор|датчик|кнопк|силов|блочн|разъ[её]м|эуи|кабел/.test(
      catJoined
    ) || /(?:^|[^а-яёa-z0-9_])(?:свет|бра)(?=$|[^а-яёa-z0-9_])/.test(catJoined)
  );
}

export function resolveComponentDomain(
  comp: Pick<LibraryComponent, 'categoryPath' | 'meta' | 'connectors'> & {
    hasUgo?: boolean;
  }
): ComponentDomain {
  const explicit = normalizeComponentDomain(comp.meta?.domain);
  if (explicit) return explicit;

  if (comp.connectors?.some((c) => isPipeConnector(c))) {
    return 'hydraulic';
  }

  const fromCategory = inferDomainFromCategoryPath(comp.categoryPath);
  if (fromCategory) return fromCategory;

  if (comp.connectors?.length > 0 || comp.hasUgo || comp.meta?.dinRail || comp.meta?.modules) {
    return 'electrical';
  }

  return 'generic';
}

export interface ResolvedComponentCapabilities {
  domain: ComponentDomain;
  profile: CategoryProfile;
  supportsUgo: boolean;
  showUgoInSplit: boolean;
  supportsConnectors: boolean;
  supportsDinModules: boolean;
  supportsSchemes: boolean;
  view2dLabel: string;
  viewUgoLabel: string;
  view3dLabel: string;
}

export function resolveComponentCapabilities(
  comp: Pick<
    LibraryComponent,
    'categoryPath' | 'meta' | 'connectors' | 'hasUgo' | 'has2d' | 'has3d'
  >
): ResolvedComponentCapabilities {
  const domain = resolveComponentDomain(comp);
  const profile = CATEGORY_PROFILES[domain] ?? CATEGORY_PROFILES.generic;
  const overrides: ComponentCapabilities = comp.meta?.capabilities ?? {};

  const supportsUgo =
    overrides.supportsUgo !== undefined
      ? overrides.supportsUgo
      : comp.hasUgo
      ? true
      : profile.supportsUgo;

  const supportsConnectors =
    overrides.supportsConnectors !== undefined
      ? overrides.supportsConnectors
      : comp.connectors.length > 0
      ? true
      : profile.supportsConnectors;

  const isNonDinSubcat =
    domain === 'electrical' && isNonDinElectricalSubcategory(comp.categoryPath);

  const supportsDinModules =
    overrides.supportsDinModules !== undefined
      ? overrides.supportsDinModules
      : domain === 'electrical' && comp.meta?.dinRail !== false && !isNonDinSubcat;

  const supportsSchemes =
    overrides.supportsSchemes !== undefined ? overrides.supportsSchemes : profile.supportsSchemes;

  const catJoined = (comp.categoryPath || []).join(' ').toLowerCase();
  const isLightingSubcat =
    /освещен|светильн|ламп|люстр|трек|прожектор|фасадн/.test(catJoined) ||
    /(?:^|[^а-яёa-z0-9_])(?:свет|бра)(?=$|[^а-яёa-z0-9_])/.test(catJoined);
  const isVentilationSubcat =
    domain === 'hydraulic' &&
    /вентиляц|воздух|реш[её]т|диффуз|ксд|приточ|вытяж/.test(catJoined);
  const isHeatingSubcat =
    domain === 'hydraulic' &&
    /отопит|отоплен|кот[её]л|котельн|бойлер|радиатор|конвектор|теплообмен|нагревател/.test(catJoined);
  const effectiveProfile: CategoryProfile =
    isNonDinSubcat
      ? {
          ...profile,
          shortLabel: isLightingSubcat ? 'Освещение' : 'Электроустановка',
          defaultMounting: isLightingSubcat
            ? 'Потолочный / Встраиваемый / Настенный / Трековый монтаж'
            : 'Подрозетник Ø68 / Накладной монтаж',
          revitCategoryHint: isLightingSubcat ? 'OST_LightingFixtures' : 'OST_ElectricalFixtures',
        }
      : isVentilationSubcat
      ? {
          ...profile,
          label: 'Вентиляция / ОВК',
          shortLabel: 'Вентиляция',
          viewUgoLabel: 'УГО ОВК / Вентиляция (ГОСТ 21.602)',
          defaultMounting: 'Встраиваемый в потолок / стену с КСД (воздуховод Ø100–200)',
          revitCategoryHint: 'OST_DuctTerminal',
        }
      : isHeatingSubcat
      ? {
          ...profile,
          label: 'Отопительное оборудование / ОВК',
          shortLabel: 'Отопление',
          viewUgoLabel: 'УГО ОВК / Теплоснабжение (ГОСТ 21.605)',
          defaultMounting: 'Настенный / напольный монтаж (подача, обратка, ГВС, газ, дымоход)',
          revitCategoryHint: 'OST_MechanicalEquipment',
        }
      : profile;

  return {
    domain,
    profile: effectiveProfile,
    supportsUgo,
    // В комбинированном режиме не показываем пустую заглушку, если файла ugo.svg нет
    showUgoInSplit: supportsUgo && comp.hasUgo,
    supportsConnectors,
    supportsDinModules,
    supportsSchemes,
    view2dLabel: effectiveProfile.view2dLabel,
    viewUgoLabel: effectiveProfile.viewUgoLabel,
    view3dLabel: effectiveProfile.view3dLabel,
  };
}

export interface FlatCategoryOption {
  id: string;
  name: string;
  path: string[];
  pathLabel: string;
  depth: number;
  totalCount: number;
  domain: ComponentDomain;
}

export function inferCategoryNodeDomain(node: CategoryNode): ComponentDomain {
  const fromPath = inferDomainFromCategoryPath(node.path);
  if (fromPath) return fromPath;
  if (node.components.length > 0) {
    return resolveComponentDomain(node.components[0]);
  }
  for (const ch of node.children) {
    const childDomain = inferCategoryNodeDomain(ch);
    if (childDomain !== 'generic') return childDomain;
  }
  return 'generic';
}

export function flattenCategoryTree(
  nodes: CategoryNode[],
  depth = 0
): FlatCategoryOption[] {
  const result: FlatCategoryOption[] = [];
  for (const node of nodes) {
    result.push({
      id: node.id,
      name: node.name,
      path: node.path,
      pathLabel: node.path.join(' / '),
      depth,
      totalCount: node.totalCount,
      domain: inferCategoryNodeDomain(node),
    });
    if (node.children.length > 0) {
      result.push(...flattenCategoryTree(node.children, depth + 1));
    }
  }
  return result;
}

export const RECOMMENDED_CATEGORY_PRESETS: Array<{
  pathLabel: string;
  domain: ComponentDomain;
}> = [
  { pathLabel: 'Электрика / Щитовое оборудование', domain: 'electrical' },
  { pathLabel: 'Электрика / Электроустановочное оборудование', domain: 'electrical' },
  { pathLabel: 'Электрика / Свет', domain: 'electrical' },
  { pathLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ', domain: 'electrical' },
  { pathLabel: 'Отопительное оборудование', domain: 'hydraulic' },
  { pathLabel: 'Вентиляция / Щелевые решётки с КСД', domain: 'hydraulic' },
  { pathLabel: 'Трубопроводная арматура', domain: 'hydraulic' },
  { pathLabel: 'Мебель', domain: 'furniture' },
  { pathLabel: 'Мебель / Столы и рабочие места', domain: 'furniture' },
  { pathLabel: 'Архитектура / Двери и окна', domain: 'architecture' },
];
