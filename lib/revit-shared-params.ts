import crypto from 'node:crypto';
import type { LibraryComponent } from './library-types';

const RUBIM_NAMESPACE_UUID = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

function uuidToBytes(uuid: string): Buffer {
  return Buffer.from(uuid.replace(/-/g, ''), 'hex');
}

function bytesToUuid(buf: Buffer): string {
  const hex = buf.toString('hex');
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20, 32),
  ].join('-');
}

/**
 * Генерирует детерминированный RFC 4122 UUIDv5 на основе имени параметра.
 * Гарантирует одинаковые GUID в ФОП (Shared Parameters) для любых проектов и экспорта.
 */
export function deterministicGuidForParam(paramName: string): string {
  const nsBytes = uuidToBytes(RUBIM_NAMESPACE_UUID);
  const nameBytes = Buffer.from(`RuBIM.${paramName}`, 'utf8');
  const hash = crypto.createHash('sha1').update(nsBytes).update(nameBytes).digest();
  const out = Buffer.from(hash.subarray(0, 16));
  out[6] = (out[6] & 0x0f) | 0x50; // version 5
  out[8] = (out[8] & 0x3f) | 0x80; // variant RFC 4122
  return bytesToUuid(out);
}

export interface SharedParamDef {
  name: string;
  dataType: 'TEXT' | 'LENGTH' | 'INTEGER' | 'YESNO' | 'ANGLE';
  description: string;
  groupId: number;
}

const CORE_SHARED_PARAMS: SharedParamDef[] = [
  // Группа 1: Паспорт и идентификация RuBIM
  { name: 'RuBIM_Code', dataType: 'TEXT', description: 'Код компонента в библиотеке RuBIM', groupId: 1 },
  { name: 'RuBIM_Title', dataType: 'TEXT', description: 'Наименование изделия RuBIM', groupId: 1 },
  { name: 'RuBIM_Manufacturer', dataType: 'TEXT', description: 'Производитель изделия', groupId: 1 },
  { name: 'RuBIM_Article', dataType: 'TEXT', description: 'Артикул производителя', groupId: 1 },
  { name: 'RuBIM_Domain', dataType: 'TEXT', description: 'Домен библиотеки (electrical / hydraulic)', groupId: 1 },

  // Группа 2: Габариты и коннекторы (inwardOffsetMm)
  { name: 'RuBIM_Width', dataType: 'LENGTH', description: 'Ширина компонента по оси X (мм)', groupId: 2 },
  { name: 'RuBIM_Height', dataType: 'LENGTH', description: 'Высота компонента (мм)', groupId: 2 },
  { name: 'RuBIM_Depth', dataType: 'LENGTH', description: 'Глубина компонента (мм)', groupId: 2 },
  { name: 'RuBIM_InwardOffset_mm', dataType: 'LENGTH', description: 'Заход трубы или жилы провода внутрь порта (мм)', groupId: 2 },
  { name: 'RuBIM_CutLength_mm', dataType: 'LENGTH', description: 'Монтажная длина резки трубы/кабеля с учётом inwardOffsetMm', groupId: 2 },

  // Группа 3: Электрика (Щиты / DIN)
  { name: 'RuBIM_Modules', dataType: 'INTEGER', description: 'Количество модулей DIN 18 мм', groupId: 3 },
  { name: 'RuBIM_Poles', dataType: 'TEXT', description: 'Схема полюсов (1P, 2P, 3P, 4P)', groupId: 3 },
  { name: 'RuBIM_RatedCurrent', dataType: 'TEXT', description: 'Номинальный ток', groupId: 3 },
  { name: 'RuBIM_Voltage', dataType: 'TEXT', description: 'Номинальное напряжение', groupId: 3 },
  { name: 'RuBIM_BreakingCapacity', dataType: 'TEXT', description: 'Отключающая способность', groupId: 3 },
  { name: 'RuBIM_DIN_Rail', dataType: 'YESNO', description: 'Установка на DIN-рейку TS35', groupId: 3 },

  // Группа 4: Гидравлика и трубопроводная арматура
  { name: 'RuBIM_DN', dataType: 'INTEGER', description: 'Условный проход DN (мм)', groupId: 4 },
  { name: 'RuBIM_DN_Length', dataType: 'LENGTH', description: 'Диаметр патрубка DN как длина для коннектора', groupId: 4 },
  { name: 'RuBIM_Thread', dataType: 'TEXT', description: 'Присоединительная резьба / стандарт фланца', groupId: 4 },
  { name: 'RuBIM_Kvs', dataType: 'TEXT', description: 'Коэффициент пропускной способности Kvs', groupId: 4 },
  { name: 'RuBIM_PN', dataType: 'TEXT', description: 'Номинальное давление PN', groupId: 4 },
  { name: 'RuBIM_PortMode', dataType: 'TEXT', description: 'Схема порта клапана (L / T)', groupId: 4 },
  { name: 'RuBIM_MixPosition', dataType: 'INTEGER', description: 'Позиция поворотного регулятора (0..10)', groupId: 4 },
  { name: 'RuBIM_HandleAngle_deg', dataType: 'ANGLE', description: 'Угол поворота ручки-бабочки затвора (°)', groupId: 4 },

  // Группа 6: Рамки ЭУИ и подрозетники
  { name: 'RuBIM_Frame_PostsCount', dataType: 'INTEGER', description: 'Количество постов в рамке ЭУИ (1..5)', groupId: 6 },
  { name: 'RuBIM_Frame_Orientation', dataType: 'TEXT', description: 'Ориентация рамки (Горизонтальная / Вертикальная)', groupId: 6 },
  { name: 'RuBIM_Frame_Installation', dataType: 'TEXT', description: 'Тип монтажа / основания стены (бетон, ГКЛ, накладной)', groupId: 6 },
  { name: 'RuBIM_Frame_Color', dataType: 'TEXT', description: 'Цвет / отделка рамки ЭУИ', groupId: 6 },
  { name: 'RuBIM_Frame_AlwaysDeepSwitches', dataType: 'YESNO', description: 'Глубокие подрозетники 60 мм для выключателей и регуляторов', groupId: 6 },
  { name: 'RuBIM_Frame_BaseDepth_mm', dataType: 'LENGTH', description: 'Базовая глубина подрозетника/коробки (мм)', groupId: 6 },
  { name: 'RuBIM_Frame_Post1', dataType: 'TEXT', description: 'Механизм поста 1', groupId: 6 },
  { name: 'RuBIM_Frame_Post2', dataType: 'TEXT', description: 'Механизм поста 2', groupId: 6 },
  { name: 'RuBIM_Frame_Post3', dataType: 'TEXT', description: 'Механизм поста 3', groupId: 6 },
  { name: 'RuBIM_Frame_Post4', dataType: 'TEXT', description: 'Механизм поста 4', groupId: 6 },
  { name: 'RuBIM_Frame_Post5', dataType: 'TEXT', description: 'Механизм поста 5', groupId: 6 },
  { name: 'RuBIM_Frame_Post1_Box', dataType: 'TEXT', description: 'Подрозетник / коробка поста 1', groupId: 6 },
  { name: 'RuBIM_Frame_Post2_Box', dataType: 'TEXT', description: 'Подрозетник / коробка поста 2', groupId: 6 },
  { name: 'RuBIM_Frame_Post3_Box', dataType: 'TEXT', description: 'Подрозетник / коробка поста 3', groupId: 6 },
  { name: 'RuBIM_Frame_Post4_Box', dataType: 'TEXT', description: 'Подрозетник / коробка поста 4', groupId: 6 },
  { name: 'RuBIM_Frame_Post5_Box', dataType: 'TEXT', description: 'Подрозетник / коробка поста 5', groupId: 6 },
  { name: 'RuBIM_Frame_Backbox_BOM', dataType: 'TEXT', description: 'Спецификация подобранных подрозетников/коробок', groupId: 6 },
  { name: 'RuBIM_Frame_DeepBoxesCount', dataType: 'INTEGER', description: 'Количество углублённых подрозетников (60 / 48 мм)', groupId: 6 },
  { name: 'RuBIM_Frame_StdBoxesCount', dataType: 'INTEGER', description: 'Количество стандартных подрозетников (45 / 38 мм)', groupId: 6 },

  // Группа 7: Напольные лючки Keystone
  { name: 'RuBIM_FloorBox_BaysCount', dataType: 'INTEGER', description: 'Количество выдвижных отсеков лючка (1..3)', groupId: 7 },
  { name: 'RuBIM_FloorBox_ModulesTotal', dataType: 'INTEGER', description: 'Суммарная модульность 45×45 мм (4M / 8M / 12M)', groupId: 7 },
  { name: 'RuBIM_FloorBox_FloorType', dataType: 'TEXT', description: 'Тип напольного монтажа (Бетонная стяжка / Фальшпол)', groupId: 7 },
  { name: 'RuBIM_FloorBox_Finish', dataType: 'TEXT', description: 'Отделка декоративной рамки и крышки лючка', groupId: 7 },
  { name: 'RuBIM_FloorBox_LidOpen', dataType: 'YESNO', description: 'Положение откидной крышки (Открыт 45° / Закрыт 0°)', groupId: 7 },
  { name: 'RuBIM_FloorBox_Backbox', dataType: 'TEXT', description: 'Подобранный напольный монтажный короб (КНП / КНФ)', groupId: 7 },
  { name: 'RuBIM_FloorBox_KeystonesCount', dataType: 'INTEGER', description: 'Количество портов Keystone (RJ-45 / HDMI / Optic)', groupId: 7 },
  { name: 'RuBIM_FloorBox_SocketsCount', dataType: 'INTEGER', description: 'Количество силовых модулей 2P+PE / USB PD', groupId: 7 },
  { name: 'RuBIM_FloorBox_Slot1', dataType: 'TEXT', description: 'Модуль 45×45 слот 1.1', groupId: 7 },
  { name: 'RuBIM_FloorBox_Slot2', dataType: 'TEXT', description: 'Модуль 45×45 слот 1.2', groupId: 7 },
  { name: 'RuBIM_FloorBox_Slot3', dataType: 'TEXT', description: 'Модуль 45×45 слот 2.1', groupId: 7 },
  { name: 'RuBIM_FloorBox_Slot4', dataType: 'TEXT', description: 'Модуль 45×45 слот 2.2', groupId: 7 },
  { name: 'RuBIM_FloorBox_Slot5', dataType: 'TEXT', description: 'Модуль 45×45 слот 3.1', groupId: 7 },
  { name: 'RuBIM_FloorBox_Slot6', dataType: 'TEXT', description: 'Модуль 45×45 слот 3.2', groupId: 7 },
];

export function buildRevitSharedParametersTxt(components: LibraryComponent[]): string {
  const byName = new Map<string, SharedParamDef>();
  for (const p of CORE_SHARED_PARAMS) {
    byName.set(p.name, p);
  }

  for (const comp of components) {
    for (const p of comp.geometry3dJson?.parametricSchema?.parameters ?? []) {
      if (!p.name || byName.has(p.name)) continue;
      const dataType: SharedParamDef['dataType'] =
        p.valueType === 'integer'
          ? 'INTEGER'
          : p.valueType === 'text'
          ? 'TEXT'
          : p.valueType === 'angle_deg'
          ? 'ANGLE'
          : 'LENGTH';

      byName.set(p.name, {
        name: p.name,
        dataType,
        description: p.label || `Параметр компонента ${comp.code}`,
        groupId: 5,
      });
    }
  }

  const lines: string[] = [
    '# This is a Revit shared parameter file.',
    '# Generated by RuBIM Component Viewer with deterministic UUIDv5 GUIDs.',
    '*META\tVERSION\tMINVERSION',
    'META\t2\t1',
    '*GROUP\tID\tNAME',
    'GROUP\t1\tRuBIM Паспорт',
    'GROUP\t2\tRuBIM Геометрия и заход (inward)',
    'GROUP\t3\tRuBIM Электрика (DIN)',
    'GROUP\t4\tRuBIM Гидравлика и арматура',
    'GROUP\t5\tRuBIM Параметры деталей CAD',
    'GROUP\t6\tRuBIM Рамки ЭУИ и подрозетники',
    'GROUP\t7\tRuBIM Напольные лючки Keystone',
    '*PARAM\tGUID\tNAME\tDATATYPE\tDATACATEGORY\tGROUP\tVISIBLE\tDESCRIPTION\tUSERMODIFIABLE\tHIDEWHENNOVALUE',
  ];

  for (const p of byName.values()) {
    const guid = deterministicGuidForParam(p.name);
    const desc = p.description.replace(/[\r\n\t]+/g, ' ');
    lines.push(
      `PARAM\t${guid}\t${p.name}\t${p.dataType}\t\t${p.groupId}\t1\t${desc}\t1\t0`
    );
  }

  return lines.join('\r\n') + '\r\n';
}
