import type {
  FrameAccessoryCode,
  FrameColorId,
  FrameInstallationType,
  FrameManufacturerId,
  FrameMountingMode,
  FramePostModuleType,
  FrameStandaloneDeviceCode,
  FrameSystemKind,
} from './library-types';

export type AnyCatalogDeviceCode =
  | FramePostModuleType
  | FrameAccessoryCode
  | FrameStandaloneDeviceCode;

export type MatrixFamilyKey =
  | 'rubim_55'
  | 'systeme_55'
  | 'systeme_w45'
  | 'legrand_55'
  | 'legrand_mosaic_45'
  | 'voltum_m25'
  | 'voltum_s70'
  | 'voltum_s70_metal'
  | 'werkel';

export type DeviceAvailability = 'supported' | 'unavailable' | 'unverified';

export interface FrameManufacturerInfo {
  id: FrameManufacturerId;
  name: string;
  shortName: string;
  compatibilityNote: string;
  colorsCount?: number;
}

export interface FrameSeriesInfo {
  id: string;
  manufacturerId: FrameManufacturerId;
  manufacturerName: string;
  name: string;
  systemKind: FrameSystemKind;
  systemLabel: string;
  mountingMode: FrameMountingMode;
  mountingLabel: string;
  minPosts: number;
  maxPosts: number;
  /** Для модульных серий 45×45 (MultiDesk W45, Mosaic) шаг и счётчик в модулях */
  isModularUnits?: boolean;
  allowedPostOptions?: number[];
  note: string;
  matrixFamily: MatrixFamilyKey;
  ipRating?: string;
  mechanismTypesCount?: number;
  finishesCount?: number;
  /** Для визуального рендера 2D/3D */
  windowMm?: number;
  pitchMm?: number;
  singleSpanMm?: number;
  isRoundRetro?: boolean;
  isFramelessGlass?: boolean;
  isMetal?: boolean;
  isMonoblock?: boolean;
  /** Наследование списка механизмов (например Voltum S70 METAL от S70 без копирования артикулов) */
  inheritsMechanismsFrom?: string;
  doNotCopyArticles?: boolean;
  /** Ссылка на источник артикулов механизмов (например Werkel stark) */
  articlesFrom?: string;
  /** Код рамки 1П для серий Werkel (W001<series><color>) */
  werkelFrame1PArticle?: string;
}

export interface FrameAccessoryInfo {
  code: FrameAccessoryCode;
  name: string;
  hasSprite: boolean;
  hasUgo: boolean;
  note?: string;
}

export const FRAME_MANUFACTURERS: FrameManufacturerInfo[] = [
  {
    id: 'rubim',
    name: 'RuBIM (Универсальная)',
    shortName: 'RuBIM',
    compatibilityNote: 'Базовая параметрическая серия 55×55 для эскизного BIM-проектирования',
  },
  {
    id: 'systeme_electric',
    name: 'Systeme Electric',
    shortName: 'Systeme',
    compatibilityNote:
      'Механизм 55×55 взаимозаменяем между сериями Systeme Electric; рамка и клавиша — от серии. Механизм 45×45 (MultiDesk W45) ставится в пост 55 только через адаптер (adapter_45).',
  },
  {
    id: 'legrand',
    name: 'Legrand',
    shortName: 'Legrand',
    compatibilityNote:
      'Механизм 55×55 взаимозаменяем внутри серий Legrand; рамка и клавиша — от серии. Программная серия Mosaic (45×45) ставится в суппорты 2/4/6/8 или через адаптер adapter_45.',
  },
  {
    id: 'voltum',
    name: 'Voltum',
    shortName: 'Voltum',
    colorsCount: 18,
    compatibilityNote:
      'Voltum в 55×55 не входит: S70/S70 METAL используют собственную систему 73,8×73,8 мм (короб 45 мм, IP30), M25 — накладной монтаж. 18 цветов (код цвета = последние 2 цифры артикула).',
  },
  {
    id: 'werkel',
    name: 'Werkel',
    shortName: 'Werkel',
    colorsCount: 75,
    compatibilityNote:
      'Werkel в 55×55 не входит: стандартный подрозетник без заявленного модуля; один универсальный механизм (артикулы Stark) подходит в любую рамку Werkel (кроме моноблока Gallant). 75 цветов.',
  },
];

export const FRAME_SERIES_CATALOG: FrameSeriesInfo[] = [
  // RuBIM Universal
  {
    id: 'rubim_universal',
    manufacturerId: 'rubim',
    manufacturerName: 'RuBIM',
    name: 'Универсальная серия 55×55',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed_and_surface',
    mountingLabel: 'скрытый / накладной',
    minPosts: 1,
    maxPosts: 5,
    note: 'Универсальная параметрическая серия RuBIM',
    matrixFamily: 'rubim_55',
    windowMm: 55,
    pitchMm: 71,
    singleSpanMm: 82,
  },

  // Systeme Electric (14 серий)
  {
    id: 'se_atlas_design',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'AtlasDesign',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'базовая линейка ATN0001xx',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_art_gallery',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'ArtGalery',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'декоративная, стекло/металл',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_art_gallery_pure',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'ArtGalery Pure',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'монохром',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_infinity',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'Infinity',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'безрамная, стекло',
    matrixFamily: 'systeme_55',
    isFramelessGlass: true,
  },
  {
    id: 'se_multitrack',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'MultiTrack',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'трековая шина',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_atlas_design_nature',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'AtlasDesign Nature',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'текстуры',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_atlas_design_air',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'AtlasDesign Air',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'плоская клавиша',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_atlas_design_antique',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'AtlasDesign Antique',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'бронза/латунь',
    matrixFamily: 'systeme_55',
    isMetal: true,
  },
  {
    id: 'se_atlas_design_aqua',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'AtlasDesign Aqua IP44',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 2,
    note: 'влагозащита',
    ipRating: 'IP44',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_glossa',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'Glossa',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'бюджетная',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_blanca',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'Blanca',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed_and_surface',
    mountingLabel: 'скрытый / накладной',
    minPosts: 1,
    maxPosts: 5,
    note: 'два подраздела монтажа',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_profi54',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'Profi 54',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'IP54, промышленная',
    ipRating: 'IP54',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_multiset',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'MultiSet (каучук)',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'surface',
    mountingLabel: 'накладной',
    minPosts: 1,
    maxPosts: 2,
    note: 'розетки/вилки IP44–IP54',
    ipRating: 'IP44–IP54',
    matrixFamily: 'systeme_55',
  },
  {
    id: 'se_multidesk_w45',
    manufacturerId: 'systeme_electric',
    manufacturerName: 'Systeme Electric',
    name: 'MultiDesk W45',
    systemKind: '45x45',
    systemLabel: '45×45 модуль',
    mountingMode: 'modular',
    mountingLabel: 'модульный',
    minPosts: 1,
    maxPosts: 4,
    isModularUnits: true,
    allowedPostOptions: [1, 2, 3, 4],
    note: 'лючки, адаптер 45 в пост',
    matrixFamily: 'systeme_w45',
    windowMm: 45,
  },

  // Legrand (11 серий)
  {
    id: 'leg_inspiria',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Inspiria',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: '34 типа механизмов',
    mechanismTypesCount: 34,
    matrixFamily: 'legrand_55',
  },
  {
    id: 'leg_etika',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Etika',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: '40 типов',
    mechanismTypesCount: 40,
    matrixFamily: 'legrand_55',
  },
  {
    id: 'leg_valena',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Valena',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: '79 типов',
    mechanismTypesCount: 79,
    matrixFamily: 'legrand_55',
  },
  {
    id: 'leg_valena_life',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Valena Life',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: '50 типов',
    mechanismTypesCount: 50,
    matrixFamily: 'legrand_55',
  },
  {
    id: 'leg_valena_allure',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Valena Allure',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: '50 типов',
    mechanismTypesCount: 50,
    matrixFamily: 'legrand_55',
  },
  {
    id: 'leg_galea_life',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Galea Life',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: '31 тип',
    mechanismTypesCount: 31,
    matrixFamily: 'legrand_55',
  },
  {
    id: 'leg_celiane',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Celiane',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: '44 типа, 41 отделка',
    mechanismTypesCount: 44,
    finishesCount: 41,
    matrixFamily: 'legrand_55',
  },
  {
    id: 'leg_mosaic',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Mosaic',
    systemKind: '45x45',
    systemLabel: '45×45 модуль',
    mountingMode: 'modular',
    mountingLabel: 'модульный',
    minPosts: 1,
    maxPosts: 8,
    isModularUnits: true,
    allowedPostOptions: [2, 4, 6, 8],
    note: 'программная, суппорты 2/4/6/8',
    matrixFamily: 'legrand_mosaic_45',
    windowMm: 45,
  },
  {
    id: 'leg_niloe',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Niloé',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 4,
    note: 'бюджетная',
    matrixFamily: 'legrand_55',
  },
  {
    id: 'leg_valena_classic',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Valena Classic',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 4,
    note: 'снята с части позиций',
    matrixFamily: 'legrand_55',
  },
  {
    id: 'leg_qute_mobile',
    manufacturerId: 'legrand',
    manufacturerName: 'Legrand',
    name: 'Qute mobile',
    systemKind: '55x55',
    systemLabel: '55×55',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 2,
    note: 'мобильная, со шнурком',
    matrixFamily: 'legrand_55',
  },

  // Voltum (3 серии, 18 цветов)
  {
    id: 'vol_m25',
    manufacturerId: 'voltum',
    manufacturerName: 'Voltum',
    name: 'M25',
    systemKind: 'proprietary',
    systemLabel: 'собственная',
    mountingMode: 'surface',
    mountingLabel: 'накладной',
    minPosts: 1,
    maxPosts: 5,
    note: 'пластик, без подрозетника',
    matrixFamily: 'voltum_m25',
  },
  {
    id: 'vol_s70',
    manufacturerId: 'voltum',
    manufacturerName: 'Voltum',
    name: 'S70',
    systemKind: '73_8x73_8',
    systemLabel: '73,8×73,8',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'короб 45 мм, IP30 у механизма',
    ipRating: 'IP30',
    matrixFamily: 'voltum_s70',
    windowMm: 73.8,
  },
  {
    id: 'vol_s70_metal',
    manufacturerId: 'voltum',
    manufacturerName: 'Voltum',
    name: 'S70 METAL',
    systemKind: '73_8x73_8',
    systemLabel: '73,8×73,8',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 5,
    note: 'металл: латунь/платина/никель',
    ipRating: 'IP30',
    matrixFamily: 'voltum_s70_metal',
    windowMm: 73.8,
    isMetal: true,
    inheritsMechanismsFrom: 'vol_s70',
    doNotCopyArticles: true,
  },

  // Werkel (17 основных + ретро Favorit Runda, Legend, Retro/Vintage + Gallant)
  ...[
    { id: 'werkel_stark', name: 'Stark', art: 'W0011801' },
    { id: 'werkel_acrylic', name: 'Acrylic', art: 'W0012701' },
    { id: 'werkel_alumax', name: 'AluMax', art: 'W0013506' },
    { id: 'werkel_aluminium', name: 'Aluminium', art: 'W0011706' },
    { id: 'werkel_baguette', name: 'Baguette', art: 'W0012851' },
    { id: 'werkel_platinum', name: 'Platinum', art: 'W0012606' },
    { id: 'werkel_diamant', name: 'Diamant', art: 'W0011208' },
    { id: 'werkel_elite', name: 'Elite', art: 'W0012417' },
    { id: 'werkel_senso', name: 'Senso', art: 'W0013101' },
    { id: 'werkel_favorit', name: 'Favorit', art: 'W0011101' },
    { id: 'werkel_slab', name: 'Slab', art: 'W0012961' },
    { id: 'werkel_split', name: 'Split', art: 'W0013068' },
    { id: 'werkel_snabb', name: 'Snabb', art: 'W0011901' },
    { id: 'werkel_snabb_basic', name: 'Snabb Basic', art: 'W0012001' },
    { id: 'werkel_stream', name: 'Stream', art: 'W0012104' },
    { id: 'werkel_hammer', name: 'Hammer', art: 'W0012401' },
    { id: 'werkel_fiore', name: 'Fiore', art: 'W0012201' },
  ].map(
    (s): FrameSeriesInfo => ({
      id: s.id,
      manufacturerId: 'werkel',
      manufacturerName: 'Werkel',
      name: s.name,
      systemKind: 'unclaimed',
      systemLabel: 'не заявлена',
      mountingMode: 'concealed',
      mountingLabel: 'скрытый',
      minPosts: 1,
      maxPosts: 5,
      note: `один механизм в любую рамку (рамка ${s.art})`,
      matrixFamily: 'werkel',
      articlesFrom: 'werkel_stark',
      werkelFrame1PArticle: s.art,
      isMetal: ['AluMax', 'Aluminium', 'Platinum', 'Hammer'].includes(s.name),
    })
  ),
  {
    id: 'werkel_retro_vintage',
    manufacturerId: 'werkel',
    manufacturerName: 'Werkel',
    name: 'Retro / Vintage',
    systemKind: 'unclaimed',
    systemLabel: 'не заявлена',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 3,
    note: 'керамика и металл, витой кабель',
    matrixFamily: 'werkel',
    articlesFrom: 'werkel_stark',
    isRoundRetro: true,
  },
  {
    id: 'werkel_favorit_runda',
    manufacturerId: 'werkel',
    manufacturerName: 'Werkel',
    name: 'Favorit Runda (Ретро)',
    systemKind: 'unclaimed',
    systemLabel: 'не заявлена',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 3,
    note: 'круглая ретро-рамка W0015101, витой кабель',
    matrixFamily: 'werkel',
    articlesFrom: 'werkel_stark',
    werkelFrame1PArticle: 'W0015101',
    isRoundRetro: true,
  },
  {
    id: 'werkel_legend',
    manufacturerId: 'werkel',
    manufacturerName: 'Werkel',
    name: 'Legend (Ретро)',
    systemKind: 'unclaimed',
    systemLabel: 'не заявлена',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 3,
    note: 'ретро-рамка W0015224, керамика и металл',
    matrixFamily: 'werkel',
    articlesFrom: 'werkel_stark',
    werkelFrame1PArticle: 'W0015224',
    isRoundRetro: true,
  },
  {
    id: 'werkel_gallant',
    manufacturerId: 'werkel',
    manufacturerName: 'Werkel',
    name: 'Gallant',
    systemKind: 'monoblock',
    systemLabel: 'моноблок',
    mountingMode: 'concealed',
    mountingLabel: 'скрытый',
    minPosts: 1,
    maxPosts: 1,
    note: 'рамка в корпусе механизма',
    matrixFamily: 'werkel',
    articlesFrom: 'werkel_stark',
    isMonoblock: true,
  },
];

export const FRAME_ACCESSORY_CATALOG: FrameAccessoryInfo[] = [
  { code: 'frame_1', name: 'Рамка 1-постовая (гор./верт.)', hasSprite: true, hasUgo: true },
  { code: 'frame_2', name: 'Рамка 2-постовая', hasSprite: true, hasUgo: true },
  { code: 'frame_3', name: 'Рамка 3-постовая', hasSprite: true, hasUgo: true },
  { code: 'frame_4', name: 'Рамка 4-постовая', hasSprite: true, hasUgo: true },
  { code: 'frame_5', name: 'Рамка 5-постовая', hasSprite: true, hasUgo: true },
  { code: 'frame_1_ip44', name: 'Рамка 1-постовая влагозащищённая', hasSprite: true, hasUgo: true },
  {
    code: 'frame_special',
    name: 'Рамка специальная (1 / 2-5 / 4-5 / 6-8 модулей)',
    hasSprite: true,
    hasUgo: true,
  },
  { code: 'support_2', name: 'Суппорт 2 модуля (45×45)', hasSprite: true, hasUgo: true },
  { code: 'support_4', name: 'Суппорт 4 модуля', hasSprite: true, hasUgo: true },
  { code: 'support_6', name: 'Суппорт 6 модулей', hasSprite: true, hasUgo: true },
  { code: 'support_8', name: 'Суппорт 8 модулей', hasSprite: true, hasUgo: true },
  { code: 'adapter_45', name: 'Адаптер 45 мм в пост 55', hasSprite: true, hasUgo: true },
  { code: 'box_surface', name: 'Коробка накладного монтажа', hasSprite: true, hasUgo: true },
  { code: 'frame_retro', name: 'Рамка круглая ретро (Favorit Runda)', hasSprite: true, hasUgo: true },
  { code: 'floor_box', name: 'Напольный лючок / выдвижной блок', hasSprite: true, hasUgo: true },
  { code: 'housing_ip', name: 'Кожух пылевлагозащитный для механизмов', hasSprite: true, hasUgo: true },
  { code: 'led_backlight', name: 'Встраиваемая LED-подсветка поста', hasSprite: true, hasUgo: true },
  { code: 'cover_overlay', name: 'Накладка / клавиша к механизму', hasSprite: true, hasUgo: true },
];

export interface StandaloneElectricalInfo {
  code: FrameStandaloneDeviceCode;
  name: string;
  componentCode: string;
  categoryLabel: string;
  hasSprite: boolean;
  hasUgo: boolean;
}

export const STANDALONE_ELECTRICAL_CATALOG: StandaloneElectricalInfo[] = [
  {
    code: 'socket_2pe',
    name: 'Розетка 2-местная моноблок с PE (2×(2P+E), 16 А)',
    componentCode: 'RUBIM_EUI_SOCKET_2PE',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'socket_3pe',
    name: 'Розетка 3-местная блок с PE (3×(2P+E), 16 А)',
    componentCode: 'RUBIM_EUI_SOCKET_3PE',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'socket_block',
    name: 'Розеточный блок настольный/мебельный (3×PE + 2×USB + Qi)',
    componentCode: 'RUBIM_EUI_SOCKET_BLOCK_QI',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'socket_32a',
    name: 'Розетка силовая 32 А (2P+E, ключ, IP44)',
    componentCode: 'RUBIM_POWER_SOCKET_32A_1P',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'socket_32a_kit',
    name: 'Комплект силовой 32 А: розетка + вилка (2P+E, IP44)',
    componentCode: 'RUBIM_POWER_KIT_32A',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'socket_3phase',
    name: 'Розетка силовая трёхфазная 32 А (3P+N+E, 400 В, IP44)',
    componentCode: 'RUBIM_POWER_SOCKET_32A_3P',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'combo_socket_switch1',
    name: 'Моноблок 2-секционный: розетка PE + выключатель 1-кл.',
    componentCode: 'RUBIM_COMBO_SOCKET_SWITCH_1',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'combo_socket_switch_ip44',
    name: 'Моноблок влагозащищённый IP44: розетка + выключатель 1-кл.',
    componentCode: 'RUBIM_COMBO_SOCKET_SWITCH_1',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'combo_socket_switch2',
    name: 'Моноблок 2-секционный: розетка PE + выключатель 2-кл.',
    componentCode: 'RUBIM_COMBO_SOCKET_SWITCH_2',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'combo_socket_switch3',
    name: 'Моноблок 2-секционный: розетка PE + выключатель 3-кл.',
    componentCode: 'RUBIM_COMBO_SOCKET_SWITCH_2',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'combo_socket_lan',
    name: 'Блок 2-постовой: розетка PE + компьютерная RJ-45',
    componentCode: 'RUBIM_COMBO_SOCKET_LAN_TV',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'combo_socket_tv',
    name: 'Блок 2-постовой: розетка PE + телевизионная TV (F)',
    componentCode: 'RUBIM_COMBO_SOCKET_LAN_TV',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'thermostat_sensor',
    name: 'Выносной датчик температуры пола NTC 10 кОм (зонд + клеммник)',
    componentCode: 'RUBIM_NTC_FLOOR_SENSOR',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
  {
    code: 'cord_set',
    name: 'Ретро-кабель витой на керамических изоляторах (Werkel)',
    componentCode: 'RUBIM_WERKEL_RETRO_CORD_SET',
    categoryLabel: 'Электрика / Силовые разъёмы и блочные ЭУИ',
    hasSprite: true,
    hasUgo: true,
  },
];

export function getFrameSeriesInfo(seriesId?: string | null): FrameSeriesInfo {
  return (
    FRAME_SERIES_CATALOG.find((s) => s.id === seriesId) ?? FRAME_SERIES_CATALOG[0]
  );
}

export function getFrameManufacturerInfo(id: FrameManufacturerId): FrameManufacturerInfo {
  return FRAME_MANUFACTURERS.find((m) => m.id === id) ?? FRAME_MANUFACTURERS[0];
}

export function getCompatibleInstallationTypes(
  series: FrameSeriesInfo
): FrameInstallationType[] {
  if (series.mountingMode === 'surface') return ['surface'];
  if (series.mountingMode === 'concealed' || series.mountingMode === 'modular') {
    return ['solid_wall', 'hollow_wall'];
  }
  return ['solid_wall', 'hollow_wall', 'surface'];
}

export function getSeriesPostOptions(series: FrameSeriesInfo): number[] {
  if (series.allowedPostOptions && series.allowedPostOptions.length > 0) {
    return series.allowedPostOptions;
  }
  const out: number[] = [];
  for (let i = series.minPosts; i <= series.maxPosts; i++) {
    out.push(i);
  }
  return out;
}

/**
 * Подтверждённые артикулы Systeme Electric AtlasDesign (белый, из карточек)
 */
const ATLAS_DESIGN_ARTICLES: Partial<Record<AnyCatalogDeviceCode, string>> = {
  frame_1: 'ATN000101',
  frame_2: 'ATN000102',
  frame_3: 'ATN000103',
  frame_4: 'ATN000104',
  frame_5: 'ATN000105',
  adapter_45: 'ATN000108',
  blank: 'ATN000109',
  box_surface: 'ATN000100',
  switch_1g: 'ATN000111',
  switch_glow: 'ATN000113',
  push_1g: 'ATN000115',
  push_2g: 'ATN000117',
  blinds_switch: 'ATN000119',
  switch_2pole: 'ATN000121',
  switch_3g: 'ATN000131',
  socket_1: 'ATN000141',
  socket_2p_pe: 'ATN000143',
  socket_shutter: 'ATN000145',
  socket_2pe: 'ATN000124',
  socket_ip44: 'ATN000128',
  dimmer: 'ATN000123',
  usb_c: 'ATN000127',
  usb_charger: 'ATN000129',
  usb_a_a: 'ATN000133',
  socket_usb: 'ATN000130',
  thermostat: 'ATN000135',
  motion_sensor: 'ATN000137',
};

const VOLTUM_M25_ARTICLES: Partial<Record<AnyCatalogDeviceCode, string>> = {
  switch_1g: 'VLM010102',
  switch_glow: 'VLM010202',
  switch_pass: 'VLM010302',
  push_1g: 'VLM010602',
  switch_2g: 'VLM020102',
  socket_2p_pe: 'VLM040102',
  socket_shutter: 'VLM040202',
  socket_cover: 'VLM040302',
  rj45: 'VLM060102',
  blank: 'VLM080102',
  frame_1: 'VLM100102',
};

const VOLTUM_S70_ARTICLES: Partial<Record<AnyCatalogDeviceCode, string>> = {
  switch_1g: 'VLS010108',
  switch_pass: 'VLS010302',
  switch_cross: 'VLS010502',
  card_switch: 'VLS010703',
  blinds_switch: 'VLS020703',
  socket_2p_pe: 'VLS040108',
  usb_charger: 'VLS040502',
  thermostat: 'VLS070102',
  dimmer: 'VLS070302',
  motion_sensor: 'VLS070502',
  frame_1: 'VLS100106',
};

const VOLTUM_S70_METAL_ARTICLES: Partial<Record<AnyCatalogDeviceCode, string>> = {
  // Наследует список механизмов S70, но артикулы VLS не копируются; подтверждён только frame_1
  frame_1: 'VLSM120110',
};

const WERKEL_STARK_MECHANISM_ARTICLES: Partial<Record<AnyCatalogDeviceCode, string>> = {
  socket_1: 'WL01-S1-01',
  socket_2p_pe: 'WL01-S2PE-01',
  socket_shutter: 'WL01-SSH-01',
  socket_ip44: 'WL01-SIP44-01',
  socket_usb: 'WL01-SUSB-01',
  socket_glow: 'WL01-SGL-01',
  socket_smart: 'WL01-SSM-01',
  socket_block: 'WL01-SBLK-01',
  usb_charger: 'WL01-USBAC-01',
  usb_c: 'WL01-USBC-01',
  switch_1g: 'WL01-SW1-01',
  switch_2g: 'WL01-SW2-01',
  switch_3g: 'WL01-SW3-01',
  switch_glow: 'WL01-SWG-01',
  switch_pass: 'WL01-SWP1-01',
  switch_pass_2g: 'WL01-SWP2-01',
  switch_pass_glow: 'WL01-SWPG-01',
  switch_cross: 'WL01-SWC1-01',
  switch_cross_2g: 'WL01-SWC2-01',
  switch_touch: 'WL01-SWT-01',
  switch_smart: 'WL01-SWS-01',
  dimmer: 'WL01-DIM-01',
  dimmer_smart: 'WL01-DIMS-01',
  blinds_switch: 'WL01-BLD-01',
  push_1g: 'WL01-PSH1-01',
  card_switch: 'WL01-CRD-01',
  thermostat: 'WL01-TH-01',
  thermostat_smart: 'WL01-THS-01',
  thermostat_sensor: 'WL01-THSEN-01',
  motion_sensor: 'WL01-PIR-01',
  rj45: 'WL01-RJ45-01',
  rj45_cat6a: 'WL01-RJ45A-01',
  rj45_2: 'WL01-RJ45x2-01',
  rj11: 'WL01-RJ11-01',
  rj11_rj45: 'WL01-RJ1145-01',
  tv: 'WL01-TV-01',
  tv_sat: 'WL01-TVSAT-01',
  hdmi: 'WL01-HDMI-01',
  audio_speaker: 'WL01-AUD-01',
  cable_outlet: 'WL01-CBL-01',
  led_backlight: 'WL01-LED-01',
  blank: 'WL01-BL-01',
  cord_set: 'WL01-CORD-01',
};

/**
 * Сводная матрица §3 («производитель × серия × тип»):
 * ● = 'supported', · = 'unavailable', ? = 'unverified'
 */
export function resolveModuleAvailabilityInFamily(
  family: MatrixFamilyKey,
  moduleType: AnyCatalogDeviceCode
): DeviceAvailability {
  if (family === 'rubim_55') return 'supported';

  // Группа силовых 32А / 3 фазы
  if (moduleType === 'socket_32a' || moduleType === 'socket_32a_kit' || moduleType === 'socket_3phase') {
    if (family === 'systeme_w45' || family === 'voltum_m25' || family === 'voltum_s70' || family === 'voltum_s70_metal') {
      return 'unavailable';
    }
    if (family === 'werkel') {
      return moduleType === 'socket_3phase' ? 'unavailable' : 'supported';
    }
    return 'supported';
  }

  // Выключатели 4-кл
  if (moduleType === 'switch_4') {
    if (family === 'systeme_55' || family === 'legrand_55') return 'supported';
    return 'unavailable';
  }

  // Все выключатели, проходные, перекрёстные, кнопки, жалюзи, термостаты, датчики движения
  if (
    moduleType === 'switch_1g' ||
    moduleType === 'switch_2g' ||
    moduleType === 'switch_3g' ||
    moduleType === 'switch_ip44' ||
    moduleType === 'switch_glow' ||
    moduleType === 'switch_load_ind' ||
    moduleType === 'switch_pass' ||
    moduleType === 'switch_pass_2g' ||
    moduleType === 'switch_cross' ||
    moduleType === 'switch_cross_2g' ||
    moduleType === 'push_1g' ||
    moduleType === 'push_2g' ||
    moduleType === 'button_bell' ||
    moduleType === 'button_cord' ||
    moduleType === 'button_bell_glow' ||
    moduleType === 'blinds_switch' ||
    moduleType === 'thermostat' ||
    moduleType === 'motion_sensor'
  ) {
    if (family === 'systeme_w45') return 'unavailable';
    return 'supported';
  }

  // Оптика (FO) и Wi-Fi AP
  if (moduleType === 'socket_fo' || moduleType === 'wifi_ap') {
    if (family === 'systeme_55') return 'unverified';
    if (family === 'legrand_55' || family === 'legrand_mosaic_45') return 'supported';
    return 'unavailable';
  }

  // Карточные (гостиница)
  if (moduleType === 'card_switch' || moduleType === 'switch_keycard_delay') {
    if (family === 'systeme_55') return 'unverified';
    if (family === 'systeme_w45') return 'unavailable';
    return 'supported';
  }

  // Сценарные панели / умный дом / сенсорика
  if (
    moduleType === 'panel_scene' ||
    moduleType === 'switch_bus' ||
    moduleType === 'switch_touch' ||
    moduleType === 'switch_smart' ||
    moduleType === 'dimmer_smart' ||
    moduleType === 'socket_smart' ||
    moduleType === 'socket_wifi'
  ) {
    if (family === 'systeme_w45' || family === 'voltum_m25' || family === 'voltum_s70' || family === 'voltum_s70_metal') {
      return 'unavailable';
    }
    return 'supported';
  }

  // Таймер электронный
  if (moduleType === 'timer' || moduleType === 'socket_timer') {
    if (family === 'legrand_55' || family === 'legrand_mosaic_45') return 'supported';
    return 'unavailable';
  }

  // LED-подсветка встраиваемая
  if (moduleType === 'led_backlight') {
    if (family === 'systeme_55' || family === 'systeme_w45') return 'unavailable';
    return 'supported';
  }

  // ТВ+FM, ТВ+SAT, ТВ+FM+SAT
  if (moduleType === 'tv_fm' || moduleType === 'tv_fm_sat') {
    if (family === 'voltum_m25' || family === 'voltum_s70' || family === 'voltum_s70_metal' || family === 'werkel') {
      return 'unavailable';
    }
    return 'supported';
  }

  // Ретро-кабель и типы Voltum/Werkel
  if (moduleType === 'cord_set') {
    return family === 'werkel' ? 'supported' : 'unavailable';
  }
  if (
    moduleType === 'module_slot' ||
    moduleType === 'socket_block' ||
    moduleType === 'socket_glow' ||
    moduleType === 'switch_pass_glow' ||
    moduleType === 'thermostat_smart' ||
    moduleType === 'thermostat_sensor' ||
    moduleType === 'cover_overlay'
  ) {
    if (family === 'werkel' || family === 'voltum_s70' || family === 'voltum_s70_metal') {
      return 'supported';
    }
    return 'unavailable';
  }

  // Розетки силовые, USB, диммеры, RJ45, RJ11, HDMI, аудио, заглушки, вывод кабеля — доступны во всех семействах
  return 'supported';
}

export interface DeviceSeriesResolution {
  availability: DeviceAvailability;
  article: string | null;
  articleDisplay: string;
  needsAdapter45: boolean;
  note?: string;
}

export function resolveDeviceInSeries(
  seriesId: string,
  moduleType: AnyCatalogDeviceCode,
  colorId: FrameColorId = 'white'
): DeviceSeriesResolution {
  const series = getFrameSeriesInfo(seriesId);
  const availability = resolveModuleAvailabilityInFamily(series.matrixFamily, moduleType);
  const needsAdapter45 = series.systemKind === '45x45';

  if (availability === 'unavailable') {
    return {
      availability,
      article: null,
      articleDisplay: 'нет в серии',
      needsAdapter45,
    };
  }

  if (series.id === 'se_atlas_design') {
    const art = ATLAS_DESIGN_ARTICLES[moduleType] ?? null;
    return {
      availability,
      article: art,
      articleDisplay: art ?? 'уточнить',
      needsAdapter45,
    };
  }

  if (series.id === 'vol_m25') {
    const art = VOLTUM_M25_ARTICLES[moduleType] ?? null;
    return {
      availability,
      article: art,
      articleDisplay: art ?? 'уточнить',
      needsAdapter45,
    };
  }

  if (series.id === 'vol_s70') {
    const art = VOLTUM_S70_ARTICLES[moduleType] ?? null;
    return {
      availability,
      article: art,
      articleDisplay: art ?? 'уточнить',
      needsAdapter45,
    };
  }

  if (series.id === 'vol_s70_metal') {
    // S70 METAL не копирует артикулы VLS — только VLSM... (или "уточнить")
    const art = VOLTUM_S70_METAL_ARTICLES[moduleType] ?? null;
    return {
      availability,
      article: art,
      articleDisplay: art ?? 'уточнить (VLSM)',
      needsAdapter45,
    };
  }

  if (series.manufacturerId === 'legrand') {
    return {
      availability,
      article: null,
      articleDisplay: 'уточнить',
      needsAdapter45,
    };
  }

  if (series.manufacturerId === 'werkel') {
    const art = WERKEL_STARK_MECHANISM_ARTICLES[moduleType] ?? null;
    const colorSuffix = colorId === 'anthracite' ? '06' : colorId === 'silver' ? '05' : colorId === 'ivory' ? '02' : '01';
    const resolved = art ? art.replace(/-01$/, `-${colorSuffix}`) : null;
    return {
      availability,
      article: resolved,
      articleDisplay: resolved ?? 'уточнить (Stark)',
      needsAdapter45: false,
    };
  }

  return {
    availability,
    article: null,
    articleDisplay: series.manufacturerId === 'rubim' ? `RUBIM-${moduleType.toUpperCase()}` : 'уточнить',
    needsAdapter45,
  };
}

export function resolveFrameArticleInSeries(
  seriesId: string,
  postsCount: number,
  installationType: FrameInstallationType
): { code: FrameAccessoryCode; label: string; article: string | null; articleDisplay: string } {
  const series = getFrameSeriesInfo(seriesId);
  const clamped = Math.max(1, Math.min(5, postsCount));

  if (series.isMonoblock) {
    return {
      code: 'frame_1',
      label: `${series.name} (моноблок 1П)`,
      article: null,
      articleDisplay: 'в корпусе механизма',
    };
  }

  if (series.isRoundRetro) {
    let art: string | null = series.werkelFrame1PArticle ?? null;
    if (art && art.startsWith('W001')) {
      art = `W00${clamped}${art.slice(4)}`;
    }
    return {
      code: 'frame_retro',
      label: `Рамка ретро ${clamped}П (${series.name})`,
      article: art,
      articleDisplay: art ?? 'уточнить',
    };
  }

  if (series.systemKind === '45x45') {
    return {
      code: 'frame_special',
      label: `Рамка / суппорт ${postsCount}M (${series.name})`,
      article: null,
      articleDisplay: 'уточнить',
    };
  }

  const frameCode = (`frame_${clamped}` as FrameAccessoryCode);
  if (series.id === 'se_atlas_design') {
    const art = ATLAS_DESIGN_ARTICLES[frameCode] ?? null;
    return {
      code: frameCode,
      label: `Рамка ${clamped}-постовая (${series.name})`,
      article: art,
      articleDisplay: art ?? 'уточнить',
    };
  }

  if (series.id === 'se_atlas_design_aqua' && clamped === 1) {
    return {
      code: 'frame_1_ip44',
      label: `Рамка 1-постовая IP44 (${series.name})`,
      article: null,
      articleDisplay: 'уточнить',
    };
  }

  if (series.id === 'vol_m25') {
    const art = clamped === 1 ? VOLTUM_M25_ARTICLES.frame_1 ?? null : null;
    return {
      code: frameCode,
      label: `Рамка ${clamped}-постовая (${series.name})`,
      article: art,
      articleDisplay: art ?? 'уточнить (VLM)',
    };
  }

  if (series.id === 'vol_s70') {
    const art = clamped === 1 ? VOLTUM_S70_ARTICLES.frame_1 ?? null : null;
    return {
      code: frameCode,
      label: `Рамка ${clamped}-постовая (${series.name})`,
      article: art,
      articleDisplay: art ?? 'уточнить (VLS)',
    };
  }

  if (series.id === 'vol_s70_metal') {
    const art = clamped === 1 ? VOLTUM_S70_METAL_ARTICLES.frame_1 ?? null : null;
    return {
      code: frameCode,
      label: `Рамка ${clamped}-постовая металл (${series.name})`,
      article: art,
      articleDisplay: art ?? 'уточнить (VLSM)',
    };
  }

  if (series.manufacturerId === 'werkel' && series.werkelFrame1PArticle) {
    const art = `W00${clamped}${series.werkelFrame1PArticle.slice(4)}`;
    return {
      code: frameCode,
      label: `Рамка ${clamped}-постовая (${series.name})`,
      article: art,
      articleDisplay: art,
    };
  }

  if (series.manufacturerId === 'rubim') {
    return {
      code: frameCode,
      label: `Рамка ${clamped}-постовая (${installationType === 'surface' ? 'накл.' : 'скрыт.'})`,
      article: `RUBIM-FR-${clamped}P`,
      articleDisplay: `RUBIM-FR-${clamped}P`,
    };
  }

  return {
    code: frameCode,
    label: `Рамка ${clamped}-постовая (${series.name})`,
    article: null,
    articleDisplay: 'уточнить',
  };
}
