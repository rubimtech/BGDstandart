import type {
  ComponentConnector,
  ConnectorRole,
  ConnectorSide2D,
  DimensionsMm,
  FrameAccessoryCode,
  FrameColorId,
  FrameInstallationType,
  FrameOrientation,
  FramePostModuleType,
  Geometry3DSpec,
  LibraryComponent,
  ParametricFrameSpec,
  Primitive3DNode,
} from './library-types';
import { buildSvgConnectorsLayer, directionFor2DSide, directionFor3DSide } from './connectors-utils';
import {
  type DeviceAvailability,
  FRAME_ACCESSORY_CATALOG,
  FRAME_SERIES_CATALOG,
  type FrameSeriesInfo,
  getCompatibleInstallationTypes,
  getFrameSeriesInfo,
  getSeriesPostOptions,
  resolveDeviceInSeries,
  resolveFrameArticleInSeries,
  STANDALONE_ELECTRICAL_CATALOG,
} from './frame-catalog';

export interface FrameParametricState {
  seriesId: string;
  postsCount: number;
  orientation: FrameOrientation;
  installationType: FrameInstallationType;
  alwaysDeepForSwitches: boolean;
  baseBackboxDepthMm: 45 | 60;
  color: FrameColorId;
  modules: FramePostModuleType[];
  inwardOffsetMm?: number;
}

export type FrameModuleGroupId =
  | 'sockets'
  | 'switches'
  | 'buttons'
  | 'controls'
  | 'multimedia'
  | 'combo'
  | 'special';

export const FRAME_MODULE_GROUPS: Array<{ id: FrameModuleGroupId; label: string }> = [
  { id: 'sockets', label: '2.1 Силовые розетки (1 пост) и USB' },
  { id: 'switches', label: '2.2 Выключатели, проходные, сенсорика' },
  { id: 'buttons', label: '2.2 Кнопки возвратные, звонки, карты' },
  { id: 'controls', label: '2.2/2.4 Диммеры, жалюзи, климат, датчики' },
  { id: 'multimedia', label: '2.3 Данные, мультимедиа, слаботочка' },
  { id: 'combo', label: '2.5 Комбинированные вставки (1 пост)' },
  { id: 'special', label: '2.4 Спец. вставки и заглушки' },
];

export interface FrameModuleOption {
  id: FramePostModuleType;
  catalogCode: string;
  group: FrameModuleGroupId;
  label: string;
  shortLabel: string;
  ugoCode: string;
  isSwitch: boolean;
  ratedSummary: string;
  contactsOrScheme: string;
  ipRating: string;
  hasSprite: boolean;
  hasUgo: boolean;
  accentHex: string;
}

export const FRAME_MODULE_OPTIONS: FrameModuleOption[] = [
  // ================= 2.1 Силовые розетки (строго 1 пост рамки) и USB =================
  {
    id: 'socket_1',
    catalogCode: 'socket_1',
    group: 'sockets',
    label: 'Розетка 1-местная без PE (2P, 16 А)',
    shortLabel: 'Розетка 2P',
    ugoCode: 'XS0',
    isSwitch: false,
    ratedSummary: '16 А / IP20',
    contactsOrScheme: '2P',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#2563eb',
  },
  {
    id: 'socket_2p_pe',
    catalogCode: 'socket_pe',
    group: 'sockets',
    label: 'Розетка с заземлением (2P+PE, 16 А)',
    shortLabel: 'Розетка PE',
    ugoCode: 'XS',
    isSwitch: false,
    ratedSummary: '16 А / IP20',
    contactsOrScheme: '2P+E',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#2563eb',
  },
  {
    id: 'socket_ip44',
    catalogCode: 'socket_ip44',
    group: 'sockets',
    label: 'Розетка влагозащищённая с крышкой (IP44)',
    shortLabel: 'Розетка IP44',
    ugoCode: 'XSW',
    isSwitch: false,
    ratedSummary: '16 А / IP44',
    contactsOrScheme: '2P+E, крышка',
    ipRating: 'IP44',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0284c7',
  },
  {
    id: 'socket_shutter',
    catalogCode: 'socket_shutter',
    group: 'sockets',
    label: 'Розетка с защитными шторками (2P+E, 16 А)',
    shortLabel: 'Розетка штор.',
    ugoCode: 'XSS',
    isSwitch: false,
    ratedSummary: '16 А / IP20',
    contactsOrScheme: '2P+E',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0369a1',
  },
  {
    id: 'socket_rcd',
    catalogCode: 'socket_rcd',
    group: 'sockets',
    label: 'Розетка с защитой от перенапряжения (УЗИП)',
    shortLabel: 'Розетка УЗИП',
    ugoCode: 'XSR',
    isSwitch: false,
    ratedSummary: '16 А / УЗИП',
    contactsOrScheme: '2P+E, УЗИП',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0f766e',
  },
  {
    id: 'socket_usb',
    catalogCode: 'socket_usb',
    group: 'sockets',
    label: 'Розетка с USB-зарядкой (2P+E + USB-A/C)',
    shortLabel: 'Розетка+USB',
    ugoCode: 'XSU',
    isSwitch: false,
    ratedSummary: '16 А + USB',
    contactsOrScheme: '2P+E + USB-A/C',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0891b2',
  },
  {
    id: 'socket_cover',
    catalogCode: 'socket_cover',
    group: 'sockets',
    label: 'Розетка с откидной крышкой (IP20)',
    shortLabel: 'С крышкой IP20',
    ugoCode: 'XSC',
    isSwitch: false,
    ratedSummary: '16 А / IP20',
    contactsOrScheme: '2P+E, крышка',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0284c7',
  },
  {
    id: 'socket_eject',
    catalogCode: 'socket_eject',
    group: 'sockets',
    label: 'Розетка с выталкивателем (push-out)',
    shortLabel: 'Выталкиватель',
    ugoCode: 'XSE',
    isSwitch: false,
    ratedSummary: '16 А / push-out',
    contactsOrScheme: '2P+E, push-out',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#2563eb',
  },
  {
    id: 'socket_timer',
    catalogCode: 'socket_timer',
    group: 'sockets',
    label: 'Розетка с электронным таймером',
    shortLabel: 'Роз.+таймер',
    ugoCode: 'XST',
    isSwitch: false,
    ratedSummary: '16 А / таймер',
    contactsOrScheme: '2P+E + таймер',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#7c3aed',
  },
  {
    id: 'socket_wifi',
    catalogCode: 'socket_wifi',
    group: 'sockets',
    label: 'Розетка с Wi-Fi (умная)',
    shortLabel: 'Роз. Wi-Fi',
    ugoCode: 'XSWF',
    isSwitch: false,
    ratedSummary: '16 А / Wi-Fi',
    contactsOrScheme: '2P+E + Wi-Fi',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0ea5e9',
  },
  {
    id: 'socket_radio',
    catalogCode: 'socket_radio',
    group: 'sockets',
    label: 'Розетка радио (FM/DAB)',
    shortLabel: 'Роз. радио',
    ugoCode: 'XSRD',
    isSwitch: false,
    ratedSummary: '16 А / FM',
    contactsOrScheme: '2P+E + антенна',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0d9488',
  },
  {
    id: 'usb_c',
    catalogCode: 'usb_c',
    group: 'sockets',
    label: 'USB-розетка тип-C (PD/QC, 65 Вт)',
    shortLabel: 'USB-C 65W',
    ugoCode: 'USBC',
    isSwitch: false,
    ratedSummary: '65 Вт PD',
    contactsOrScheme: 'USB-C, 65 Вт',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0ea5e9',
  },
  {
    id: 'usb_charger',
    catalogCode: 'usb_a_c',
    group: 'sockets',
    label: 'USB-розетка A+C (PD/QC)',
    shortLabel: 'USB A+C',
    ugoCode: 'USB',
    isSwitch: false,
    ratedSummary: '45 Вт A+C',
    contactsOrScheme: 'USB-A + USB-C',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0ea5e9',
  },
  {
    id: 'usb_a_a',
    catalogCode: 'usb_a_a',
    group: 'sockets',
    label: 'USB-розетка A+A (2×USB-A)',
    shortLabel: 'USB A+A',
    ugoCode: 'USB2A',
    isSwitch: false,
    ratedSummary: '5 В / 2×A',
    contactsOrScheme: '2×USB-A',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0284c7',
  },
  {
    id: 'socket_glow',
    catalogCode: 'socket_glow',
    group: 'sockets',
    label: 'Розетка с подсветкой (Voltum/Werkel)',
    shortLabel: 'Роз. подсв.',
    ugoCode: 'XSL',
    isSwitch: false,
    ratedSummary: '16 А / LED',
    contactsOrScheme: '2P+E + LED',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#f59e0b',
  },
  {
    id: 'socket_smart',
    catalogCode: 'socket_smart',
    group: 'sockets',
    label: 'Умная встраиваемая розетка (Zigbee/Wi-Fi)',
    shortLabel: 'Умная роз.',
    ugoCode: 'XSSW',
    isSwitch: false,
    ratedSummary: '16 А / Smart',
    contactsOrScheme: '2P+E + Smart',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#6366f1',
  },
  {
    id: 'module_slot',
    catalogCode: 'module_slot',
    group: 'sockets',
    label: 'Модульная розетка Slot (45-модуль в пост)',
    shortLabel: 'Slot 45M',
    ugoCode: 'M45',
    isSwitch: false,
    ratedSummary: '45×45 в пост',
    contactsOrScheme: '45-модуль',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0891b2',
  },

  // ================= 2.2 Выключатели и переключатели =================
  {
    id: 'switch_1g',
    catalogCode: 'switch_1',
    group: 'switches',
    label: 'Выключатель 1-клавишный (сх.1, 10 А)',
    shortLabel: 'Выкл. 1-кл',
    ugoCode: 'SA1',
    isSwitch: true,
    ratedSummary: '10 А / сх.1',
    contactsOrScheme: 'сх.1',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#ea580c',
  },
  {
    id: 'switch_2g',
    catalogCode: 'switch_2',
    group: 'switches',
    label: 'Выключатель 2-клавишный (1+1, 10 А)',
    shortLabel: 'Выкл. 2-кл',
    ugoCode: 'SA2',
    isSwitch: true,
    ratedSummary: '10 А / 1+1',
    contactsOrScheme: '1+1',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#ea580c',
  },
  {
    id: 'switch_3g',
    catalogCode: 'switch_3',
    group: 'switches',
    label: 'Выключатель 3-клавишный (1+1+1, 10 А)',
    shortLabel: 'Выкл. 3-кл',
    ugoCode: 'SA3',
    isSwitch: true,
    ratedSummary: '10 А / 1+1+1',
    contactsOrScheme: '1+1+1',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#ea580c',
  },
  {
    id: 'switch_4',
    catalogCode: 'switch_4',
    group: 'switches',
    label: 'Выключатель 4-клавишный (1+1+1+1, 10 А)',
    shortLabel: 'Выкл. 4-кл',
    ugoCode: 'SA4',
    isSwitch: true,
    ratedSummary: '10 А / 4 кл.',
    contactsOrScheme: '1+1+1+1',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#c2410c',
  },
  {
    id: 'switch_ip44',
    catalogCode: 'switch_ip44',
    group: 'switches',
    label: 'Выключатель влагозащищённый (сх.1, IP44)',
    shortLabel: 'Выкл. IP44',
    ugoCode: 'SA1W',
    isSwitch: true,
    ratedSummary: '10 А / IP44',
    contactsOrScheme: 'сх.1, крышка',
    ipRating: 'IP44',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0284c7',
  },
  {
    id: 'switch_glow',
    catalogCode: 'switch_glow',
    group: 'switches',
    label: 'Выключатель с подсветкой (сх.1а, 10 А)',
    shortLabel: 'Выкл. подсв.',
    ugoCode: 'SA1a',
    isSwitch: true,
    ratedSummary: '10 А / сх.1а',
    contactsOrScheme: 'сх.1а',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#f59e0b',
  },
  {
    id: 'switch_load_ind',
    catalogCode: 'switch_load_ind',
    group: 'switches',
    label: 'Выключатель с индикацией нагрузки (сх.1 + LED)',
    shortLabel: 'Выкл. инд.',
    ugoCode: 'SA1L',
    isSwitch: true,
    ratedSummary: '10 А / LED',
    contactsOrScheme: 'сх.1 + LED',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#ef4444',
  },
  {
    id: 'switch_pass',
    catalogCode: 'switch_pass_1',
    group: 'switches',
    label: 'Проходной 1-клавишный (сх.6, 10 А)',
    shortLabel: 'Проходн. 1-кл',
    ugoCode: 'SA6',
    isSwitch: true,
    ratedSummary: '10 А / сх.6',
    contactsOrScheme: 'сх.6',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#d97706',
  },
  {
    id: 'switch_pass_2g',
    catalogCode: 'switch_pass_2',
    group: 'switches',
    label: 'Проходной 2-клавишный (6+6, 10 А)',
    shortLabel: 'Проходн. 2-кл',
    ugoCode: 'SA6.2',
    isSwitch: true,
    ratedSummary: '10 А / 6+6',
    contactsOrScheme: '6+6',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#d97706',
  },
  {
    id: 'switch_pass_glow',
    catalogCode: 'switch_pass_glow',
    group: 'switches',
    label: 'Проходной выключатель с подсветкой',
    shortLabel: 'Прох.+подсв.',
    ugoCode: 'SA6a',
    isSwitch: true,
    ratedSummary: '10 А / сх.6а',
    contactsOrScheme: 'сх.6 + LED',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#f59e0b',
  },
  {
    id: 'switch_cross',
    catalogCode: 'switch_cross_1',
    group: 'switches',
    label: 'Перекрёстный 1-клавишный (сх.7, 10 А)',
    shortLabel: 'Перекрёст. 1-кл',
    ugoCode: 'SA7',
    isSwitch: true,
    ratedSummary: '10 А / сх.7',
    contactsOrScheme: 'сх.7',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#b45309',
  },
  {
    id: 'switch_cross_2g',
    catalogCode: 'switch_cross_2',
    group: 'switches',
    label: 'Перекрёстный 2-клавишный (7+7, 10 А)',
    shortLabel: 'Перекрёст. 2-кл',
    ugoCode: 'SA7.2',
    isSwitch: true,
    ratedSummary: '10 А / 7+7',
    contactsOrScheme: '7+7',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#b45309',
  },
  {
    id: 'switch_2pole',
    catalogCode: 'switch_2pole',
    group: 'switches',
    label: 'Выключатель 2-полюсный 1-клавишный (2P, сх.1)',
    shortLabel: 'Выкл. 2P',
    ugoCode: 'SA2P',
    isSwitch: true,
    ratedSummary: '10 А / 2P',
    contactsOrScheme: '2P, сх.1',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#dc2626',
  },
  {
    id: 'switch_3pole',
    catalogCode: 'switch_3pole',
    group: 'switches',
    label: 'Выключатель 3-полюсный (3P, 10 А)',
    shortLabel: 'Выкл. 3P',
    ugoCode: 'SA3P',
    isSwitch: true,
    ratedSummary: '10 А / 3P',
    contactsOrScheme: '3P',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#b91c1c',
  },
  {
    id: 'switch_contactless',
    catalogCode: 'switch_contactless',
    group: 'switches',
    label: 'Выключатель бесконтактный (сенсор, 10 А)',
    shortLabel: 'Бесконтакт.',
    ugoCode: 'SAS',
    isSwitch: true,
    ratedSummary: '10 А / сенсор',
    contactsOrScheme: 'сенсор',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#8b5cf6',
  },
  {
    id: 'switch_bus',
    catalogCode: 'switch_bus',
    group: 'switches',
    label: 'Адресный выключатель шины (KNX/шина)',
    shortLabel: 'Шинный KNX',
    ugoCode: 'SAB',
    isSwitch: true,
    ratedSummary: 'Шина + кнопка',
    contactsOrScheme: 'кнопка + шина',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#16a34a',
  },
  {
    id: 'panel_scene',
    catalogCode: 'panel_scene',
    group: 'switches',
    label: 'Сценарная панель (2–4 зоны, 10 А)',
    shortLabel: 'Сценарная',
    ugoCode: 'SCP',
    isSwitch: true,
    ratedSummary: '2–4 зоны',
    contactsOrScheme: '2–4 зоны',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#6366f1',
  },
  {
    id: 'switch_touch',
    catalogCode: 'switch_touch',
    group: 'switches',
    label: 'Сенсорный выключатель (стекло, Voltum/Werkel)',
    shortLabel: 'Сенсорный',
    ugoCode: 'SAT',
    isSwitch: true,
    ratedSummary: '10 А / Touch',
    contactsOrScheme: 'сенсор',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#6366f1',
  },
  {
    id: 'switch_smart',
    catalogCode: 'switch_smart',
    group: 'switches',
    label: 'Умный сенсорный выключатель (Wi-Fi/Zigbee)',
    shortLabel: 'Умный сенс.',
    ugoCode: 'SASW',
    isSwitch: true,
    ratedSummary: 'Wi-Fi/Zigbee',
    contactsOrScheme: 'Wi-Fi / Zigbee',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#4f46e5',
  },

  // ================= 2.2 Кнопки, звонки, карточные =================
  {
    id: 'push_1g',
    catalogCode: 'switch_push',
    group: 'buttons',
    label: 'Кнопочный выключатель 1-кл с самовозвратом (NO)',
    shortLabel: 'Кнопка 1-кл',
    ugoCode: 'SB1',
    isSwitch: true,
    ratedSummary: '10 А / сх.1 NO',
    contactsOrScheme: 'сх.1, NO',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#f59e0b',
  },
  {
    id: 'push_2g',
    catalogCode: 'switch_push_2',
    group: 'buttons',
    label: 'Кнопочный 2-кл с самовозвратом (сх.5)',
    shortLabel: 'Кнопка 2-кл',
    ugoCode: 'SB2',
    isSwitch: true,
    ratedSummary: '10 А / сх.5',
    contactsOrScheme: 'сх.5',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#f59e0b',
  },
  {
    id: 'button_bell',
    catalogCode: 'button_bell',
    group: 'buttons',
    label: 'Кнопка звонковая / импульсная (без фиксации)',
    shortLabel: 'Звонковая',
    ugoCode: 'SBB',
    isSwitch: true,
    ratedSummary: '10 А / имп.',
    contactsOrScheme: 'без фиксации',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#eab308',
  },
  {
    id: 'button_cord',
    catalogCode: 'button_cord',
    group: 'buttons',
    label: 'Кнопка звонковая со шнурком (10 А)',
    shortLabel: 'Со шнурком',
    ugoCode: 'SBC',
    isSwitch: true,
    ratedSummary: '10 А / шнурок',
    contactsOrScheme: 'шнурок',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#ca8a04',
  },
  {
    id: 'button_bell_glow',
    catalogCode: 'button_bell_glow',
    group: 'buttons',
    label: 'Кнопка звонка с подсветкой и символом',
    shortLabel: 'Звонок+LED',
    ugoCode: 'SBBL',
    isSwitch: true,
    ratedSummary: '10 А / символ',
    contactsOrScheme: 'символ звонка',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#f59e0b',
  },
  {
    id: 'card_switch',
    catalogCode: 'switch_card',
    group: 'buttons',
    label: 'Выключатель карточный (гостиница, карта + LED)',
    shortLabel: 'Карточный',
    ugoCode: 'SC',
    isSwitch: true,
    ratedSummary: '10 А / RFID',
    contactsOrScheme: 'карта + LED',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#d97706',
  },
  {
    id: 'switch_keycard_delay',
    catalogCode: 'switch_keycard_delay',
    group: 'buttons',
    label: 'Карточный с задержкой отключения (таймер)',
    shortLabel: 'Карта+тайм.',
    ugoCode: 'SCD',
    isSwitch: true,
    ratedSummary: '10 А / задержка',
    contactsOrScheme: 'карта + таймер',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#b45309',
  },

  // ================= 2.2 / 2.4 Диммеры, жалюзи, климат, датчики =================
  {
    id: 'dimmer',
    catalogCode: 'dimmer',
    group: 'controls',
    label: 'Светорегулятор поворотный (ручка, 10 А)',
    shortLabel: 'Диммер повор.',
    ugoCode: 'VD',
    isSwitch: true,
    ratedSummary: '10 А / ручка',
    contactsOrScheme: 'ручка',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#7c3aed',
  },
  {
    id: 'dimmer_push',
    catalogCode: 'dimmer_push',
    group: 'controls',
    label: 'Диммер нажимной (кнопочный, 400 Вт)',
    shortLabel: 'Диммер нажим.',
    ugoCode: 'VDP',
    isSwitch: true,
    ratedSummary: '400 Вт / кнопка',
    contactsOrScheme: 'кнопка, 400 Вт',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#6d28d9',
  },
  {
    id: 'dimmer_1_10v',
    catalogCode: 'dimmer_1_10v',
    group: 'controls',
    label: 'Диммер 1–10 В (потенциометр)',
    shortLabel: 'Диммер 1-10В',
    ugoCode: 'VD10',
    isSwitch: true,
    ratedSummary: '1–10 В',
    contactsOrScheme: '1–10 В',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#5b21b6',
  },
  {
    id: 'dimmer_smart',
    catalogCode: 'dimmer_smart',
    group: 'controls',
    label: 'Умный сенсорный диммер (Voltum/Werkel)',
    shortLabel: 'Умн. диммер',
    ugoCode: 'VDS',
    isSwitch: true,
    ratedSummary: 'Smart / Touch',
    contactsOrScheme: 'сенсор + Smart',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#7c3aed',
  },
  {
    id: 'blinds_switch',
    catalogCode: 'switch_blind',
    group: 'controls',
    label: 'Управление жалюзи (2 клавиши, стрелки ▲/▼)',
    shortLabel: 'Жалюзи ▲/▼',
    ugoCode: 'SBL',
    isSwitch: true,
    ratedSummary: '10 А / стрелки',
    contactsOrScheme: '2 клавиши, стрелки',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#4f46e5',
  },
  {
    id: 'timer',
    catalogCode: 'timer',
    group: 'controls',
    label: 'Электронный таймер (дисплей, реле, 16 А)',
    shortLabel: 'Таймер 16А',
    ugoCode: 'KT',
    isSwitch: true,
    ratedSummary: '16 А / реле',
    contactsOrScheme: 'дисплей, реле',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0284c7',
  },
  {
    id: 'thermostat',
    catalogCode: 'thermostat',
    group: 'controls',
    label: 'Терморегулятор (в т.ч. тёплый пол)',
    shortLabel: 'Термостат',
    ugoCode: 'TH',
    isSwitch: true,
    ratedSummary: '16 А / NTC',
    contactsOrScheme: 'тёплый пол',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0284c7',
  },
  {
    id: 'thermostat_smart',
    catalogCode: 'thermostat_smart',
    group: 'controls',
    label: 'Умный терморегулятор (LCD, Wi-Fi)',
    shortLabel: 'Умн. терм.',
    ugoCode: 'THS',
    isSwitch: true,
    ratedSummary: '16 А / LCD Wi-Fi',
    contactsOrScheme: 'LCD + Wi-Fi',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0369a1',
  },
  {
    id: 'motion_sensor',
    catalogCode: 'motion_sensor',
    group: 'controls',
    label: 'Датчик движения / присутствия (ИК)',
    shortLabel: 'Датчик движ.',
    ugoCode: 'PIR',
    isSwitch: true,
    ratedSummary: 'ИК 160°',
    contactsOrScheme: 'ИК датчик',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#16a34a',
  },
  {
    id: 'fan_ctrl',
    catalogCode: 'fan_ctrl',
    group: 'controls',
    label: 'Управление вентиляцией (регулятор скорости)',
    shortLabel: 'Вентиляция',
    ugoCode: 'FAN',
    isSwitch: true,
    ratedSummary: 'Регул. вент.',
    contactsOrScheme: 'вент.',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0d9488',
  },

  // ================= 2.3 Данные, мультимедиа, слаботочка =================
  {
    id: 'rj45',
    catalogCode: 'rj45',
    group: 'multimedia',
    label: 'Розетка компьютерная RJ-45 cat.5e/6',
    shortLabel: 'RJ-45 1×',
    ugoCode: 'LAN1',
    isSwitch: false,
    ratedSummary: 'Cat.5e/6',
    contactsOrScheme: 'RJ-45 cat.5e/6',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#059669',
  },
  {
    id: 'rj45_2',
    catalogCode: 'rj45_2',
    group: 'multimedia',
    label: 'Розетка 2×RJ-45 (двойная компьютерная)',
    shortLabel: 'RJ-45 2×',
    ugoCode: 'LAN2',
    isSwitch: false,
    ratedSummary: '2×RJ-45',
    contactsOrScheme: '2×RJ-45',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#059669',
  },
  {
    id: 'rj45_cat6a',
    catalogCode: 'rj45_cat6a',
    group: 'multimedia',
    label: 'Розетка RJ-45 cat.6a (экранированная)',
    shortLabel: 'RJ-45 6A',
    ugoCode: 'LAN6A',
    isSwitch: false,
    ratedSummary: 'Cat.6A STP',
    contactsOrScheme: 'RJ-45 cat.6a',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#047857',
  },
  {
    id: 'rj45_keystone',
    catalogCode: 'rj45_keystone',
    group: 'multimedia',
    label: 'Адаптер / накладка Keystone',
    shortLabel: 'Keystone',
    ugoCode: 'KEY',
    isSwitch: false,
    ratedSummary: 'Keystone',
    contactsOrScheme: 'Keystone',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#10b981',
  },
  {
    id: 'rj11',
    catalogCode: 'rj11',
    group: 'multimedia',
    label: 'Розетка телефонная (RJ-11)',
    shortLabel: 'RJ-11',
    ugoCode: 'TEL',
    isSwitch: false,
    ratedSummary: 'RJ-11',
    contactsOrScheme: 'RJ-11',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0f766e',
  },
  {
    id: 'rj11_rj45',
    catalogCode: 'rj11_rj45',
    group: 'multimedia',
    label: 'Телефонная + компьютерная (RJ-11 + RJ-45)',
    shortLabel: 'RJ11+RJ45',
    ugoCode: 'T+L',
    isSwitch: false,
    ratedSummary: 'RJ-11+RJ-45',
    contactsOrScheme: 'RJ-11 + RJ-45',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#059669',
  },
  {
    id: 'tv',
    catalogCode: 'tv',
    group: 'multimedia',
    label: 'Розетка телевизионная TV (F)',
    shortLabel: 'TV (F)',
    ugoCode: 'TV',
    isSwitch: false,
    ratedSummary: 'TV (F)',
    contactsOrScheme: 'TV (F)',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0d9488',
  },
  {
    id: 'tv_fm',
    catalogCode: 'tv_fm',
    group: 'multimedia',
    label: 'Розетка ТВ + FM (TV + FM)',
    shortLabel: 'TV+FM',
    ugoCode: 'TVFM',
    isSwitch: false,
    ratedSummary: 'TV + FM',
    contactsOrScheme: 'TV + FM',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0d9488',
  },
  {
    id: 'tv_sat',
    catalogCode: 'tv_sat',
    group: 'multimedia',
    label: 'Розетка ТВ + SAT (спутниковая)',
    shortLabel: 'TV+SAT',
    ugoCode: 'TVSAT',
    isSwitch: false,
    ratedSummary: 'TV + SAT',
    contactsOrScheme: 'TV + SAT',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0f766e',
  },
  {
    id: 'tv_fm_sat',
    catalogCode: 'tv_fm_sat',
    group: 'multimedia',
    label: 'Розетка ТВ + FM + SAT (оконечная)',
    shortLabel: 'TV+FM+SAT',
    ugoCode: 'TV3',
    isSwitch: false,
    ratedSummary: 'TV+FM+SAT',
    contactsOrScheme: 'TV + FM + SAT',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#115e59',
  },
  {
    id: 'hdmi',
    catalogCode: 'hdmi',
    group: 'multimedia',
    label: 'Розетка HDMI',
    shortLabel: 'HDMI',
    ugoCode: 'HDMI',
    isSwitch: false,
    ratedSummary: 'HDMI 2.1',
    contactsOrScheme: 'HDMI',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#475569',
  },
  {
    id: 'audio_speaker',
    catalogCode: 'audio',
    group: 'multimedia',
    label: 'Розетка акустическая (2×клемма / jack)',
    shortLabel: 'Audio +/-',
    ugoCode: 'AUD',
    isSwitch: false,
    ratedSummary: '2×клем./jack',
    contactsOrScheme: '2×клемма / jack',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#dc2626',
  },
  {
    id: 'mic',
    catalogCode: 'mic',
    group: 'multimedia',
    label: 'Розетка микрофонная (XLR / jack)',
    shortLabel: 'Микрофон',
    ugoCode: 'MIC',
    isSwitch: false,
    ratedSummary: 'XLR / jack',
    contactsOrScheme: 'XLR / jack',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#334155',
  },
  {
    id: 'socket_fo',
    catalogCode: 'socket_fo',
    group: 'multimedia',
    label: 'Розетка оптическая (SC/LC)',
    shortLabel: 'Оптика FO',
    ugoCode: 'FO',
    isSwitch: false,
    ratedSummary: 'SC / LC',
    contactsOrScheme: 'SC/LC',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#06b6d4',
  },
  {
    id: 'wifi_ap',
    catalogCode: 'wifi_ap',
    group: 'multimedia',
    label: 'Точка доступа Wi-Fi встраиваемая',
    shortLabel: 'Wi-Fi AP',
    ugoCode: 'WAP',
    isSwitch: false,
    ratedSummary: 'Wi-Fi / PoE',
    contactsOrScheme: 'Wi-Fi',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#2563eb',
  },
  {
    id: 'radio_fm',
    catalogCode: 'radio_fm',
    group: 'multimedia',
    label: 'Радио FM-тюнер встраиваемый',
    shortLabel: 'FM-тюнер',
    ugoCode: 'FM',
    isSwitch: false,
    ratedSummary: 'FM-тюнер',
    contactsOrScheme: 'FM-тюнер',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0ea5e9',
  },

  // ================= 2.5 Комбинированные вставки (один пост) =================
  {
    id: 'combo_tv_lan',
    catalogCode: 'combo_tv_lan',
    group: 'combo',
    label: 'Комбо-вставка 1П: ТВ + RJ-45',
    shortLabel: 'TV+RJ45',
    ugoCode: 'CTL',
    isSwitch: false,
    ratedSummary: 'TV + Cat.6',
    contactsOrScheme: 'TV + RJ-45',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0d9488',
  },
  {
    id: 'combo_usb_lan',
    catalogCode: 'combo_usb_lan',
    group: 'combo',
    label: 'Комбо-вставка 1П: USB + RJ-45',
    shortLabel: 'USB+RJ45',
    ugoCode: 'CUL',
    isSwitch: false,
    ratedSummary: 'USB + Cat.6',
    contactsOrScheme: 'USB + RJ-45',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#0ea5e9',
  },
  {
    id: 'combo_hdmi_usb',
    catalogCode: 'combo_hdmi_usb',
    group: 'combo',
    label: 'Комбо-вставка 1П: HDMI + USB',
    shortLabel: 'HDMI+USB',
    ugoCode: 'CHU',
    isSwitch: false,
    ratedSummary: 'HDMI + USB',
    contactsOrScheme: 'HDMI + USB',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#475569',
  },

  // ================= 2.4 Специальные вставки (один пост) =================
  {
    id: 'buzzer',
    catalogCode: 'buzzer',
    group: 'special',
    label: 'Звонок / зуммер встраиваемый',
    shortLabel: 'Зуммер',
    ugoCode: 'HA',
    isSwitch: false,
    ratedSummary: '230 В / звук',
    contactsOrScheme: 'звуковой оповещ.',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#eab308',
  },
  {
    id: 'night_light',
    catalogCode: 'night_light',
    group: 'special',
    label: 'Ночник встраиваемый (LED)',
    shortLabel: 'Ночник',
    ugoCode: 'NL',
    isSwitch: false,
    ratedSummary: 'LED 1 Вт',
    contactsOrScheme: 'LED подсветка',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#f59e0b',
  },
  {
    id: 'cable_outlet',
    catalogCode: 'cable_out',
    group: 'special',
    label: 'Вывод кабеля (с фиксатором жилы)',
    shortLabel: 'Вывод каб.',
    ugoCode: 'OUT',
    isSwitch: false,
    ratedSummary: 'До 3×4 мм²',
    contactsOrScheme: 'вывод кабеля',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#64748b',
  },
  {
    id: 'special',
    catalogCode: 'special',
    group: 'special',
    label: 'Спец. вставка (по выноске)',
    shortLabel: 'Спец. вст.',
    ugoCode: 'SP',
    isSwitch: false,
    ratedSummary: 'По проекту',
    contactsOrScheme: 'по выноске',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#475569',
  },
  {
    id: 'blank',
    catalogCode: 'blank',
    group: 'special',
    label: 'Заглушка (резервный пост)',
    shortLabel: 'Заглушка',
    ugoCode: 'BL',
    isSwitch: false,
    ratedSummary: 'Резерв',
    contactsOrScheme: 'заглушка',
    ipRating: 'IP20',
    hasSprite: true,
    hasUgo: true,
    accentHex: '#64748b',
  },
];

export const FRAME_INSTALLATION_OPTIONS: Array<{
  id: FrameInstallationType;
  label: string;
  shortLabel: string;
  boxFamily: string;
  mountingText: string;
}> = [
  {
    id: 'solid_wall',
    label: 'Бетон / кирпич (сплошная стена)',
    shortLabel: 'Бетон / кирпич',
    boxFamily: 'Подрозетник сплошные стены Ø68',
    mountingText: 'Скрытый монтаж в сплошную стену (подрозетники Ø68 мм на раствор/алебастр)',
  },
  {
    id: 'hollow_wall',
    label: 'Гипсокартон / ГКЛ (полая стена)',
    shortLabel: 'Гипсокартон (ГКЛ)',
    boxFamily: 'Подрозетник ГКЛ Ø68 с лапками',
    mountingText: 'Скрытый монтаж в полые стены ГКЛ/ГВЛ (подрозетники Ø68 мм с прижимными лапками)',
  },
  {
    id: 'surface',
    label: 'Накладной монтаж (открытая проводка)',
    shortLabel: 'Накладной монтаж',
    boxFamily: 'Накладная монтажная коробка',
    mountingText: 'Открытый (накладной) монтаж на поверхность стены в монтажной коробке',
  },
];

export const FRAME_COLOR_OPTIONS: Array<{
  id: FrameColorId;
  label: string;
  faceHex: string;
  bevelHex: string;
  insertHex: string;
  strokeHex: string;
}> = [
  {
    id: 'white',
    label: 'Белый глянец',
    faceHex: '#f8fafc',
    bevelHex: '#e2e8f0',
    insertHex: '#ffffff',
    strokeHex: '#94a3b8',
  },
  {
    id: 'ivory',
    label: 'Слоновая кость',
    faceHex: '#faf5e8',
    bevelHex: '#e6dcc5',
    insertHex: '#fefcf6',
    strokeHex: '#a89f8d',
  },
  {
    id: 'silver',
    label: 'Алюминий / металл',
    faceHex: '#cbd5e1',
    bevelHex: '#94a3b8',
    insertHex: '#e2e8f0',
    strokeHex: '#64748b',
  },
  {
    id: 'anthracite',
    label: 'Антрацит',
    faceHex: '#334155',
    bevelHex: '#1e293b',
    insertHex: '#475569',
    strokeHex: '#0f172a',
  },
];

export const FRAME_PITCH_MM = 71;
export const FRAME_SINGLE_SPAN_MM = 82;
export const FRAME_WINDOW_MM = 55;
export const FRAME_PLATE_THICKNESS_MM = 12;

export function getFrameModuleMeta(id: FramePostModuleType): FrameModuleOption {
  return FRAME_MODULE_OPTIONS.find((m) => m.id === id) ?? FRAME_MODULE_OPTIONS[0];
}

export function getFrameColorMeta(id: FrameColorId) {
  return FRAME_COLOR_OPTIONS.find((c) => c.id === id) ?? FRAME_COLOR_OPTIONS[0];
}

export function getFrameInstallationMeta(id: FrameInstallationType) {
  return FRAME_INSTALLATION_OPTIONS.find((o) => o.id === id) ?? FRAME_INSTALLATION_OPTIONS[0];
}

export function getSeriesGeometryMetrics(seriesId?: string) {
  const series = getFrameSeriesInfo(seriesId);
  if (series.systemKind === '45x45') {
    return {
      pitchMm: 47,
      singleSpanMm: 64,
      windowMm: 45,
      boxDiameterMm: 60,
    };
  }
  if (series.systemKind === '73_8x73_8') {
    return {
      pitchMm: 74,
      singleSpanMm: 86,
      windowMm: 73.8,
      boxDiameterMm: 68,
    };
  }
  if (series.isRoundRetro) {
    return {
      pitchMm: 71,
      singleSpanMm: 84,
      windowMm: 55,
      boxDiameterMm: 68,
    };
  }
  return {
    pitchMm: FRAME_PITCH_MM,
    singleSpanMm: FRAME_SINGLE_SPAN_MM,
    windowMm: FRAME_WINDOW_MM,
    boxDiameterMm: 68,
  };
}

export function normalizeFrameStateForSeries(state: FrameParametricState): FrameParametricState {
  const series = getFrameSeriesInfo(state.seriesId);
  const allowedPosts = getSeriesPostOptions(series);
  const postsCount = allowedPosts.includes(state.postsCount)
    ? state.postsCount
    : allowedPosts.reduce((best, cur) =>
        Math.abs(cur - state.postsCount) < Math.abs(best - state.postsCount) ? cur : best
      );

  const compatInst = getCompatibleInstallationTypes(series);
  const installationType = compatInst.includes(state.installationType)
    ? state.installationType
    : compatInst[0];

  const modules = [...state.modules];
  while (modules.length < Math.max(5, postsCount)) {
    modules.push('socket_2p_pe');
  }

  // Для Voltum S70 в примечании указан короб 45 мм
  const baseBackboxDepthMm: 45 | 60 =
    series.id === 'vol_s70' || series.id === 'vol_s70_metal'
      ? 45
      : state.baseBackboxDepthMm;

  return {
    ...state,
    seriesId: series.id,
    postsCount,
    installationType,
    baseBackboxDepthMm,
    modules: modules.slice(0, 8),
  };
}

export function getDefaultFrameState(spec?: ParametricFrameSpec): FrameParametricState {
  const defaultMods: FramePostModuleType[] = spec?.defaultModules?.length
    ? [...spec.defaultModules]
    : ['switch_1g', 'switch_2g', 'socket_2p_pe', 'socket_2p_pe', 'rj45'];
  while (defaultMods.length < 8) {
    defaultMods.push('socket_2p_pe');
  }
  return normalizeFrameStateForSeries({
    seriesId: spec?.defaultSeriesId ?? 'rubim_universal',
    postsCount: Math.max(1, Math.min(8, spec?.defaultPostsCount ?? 3)),
    orientation: spec?.defaultOrientation ?? 'horizontal',
    installationType: spec?.defaultInstallationType ?? 'hollow_wall',
    alwaysDeepForSwitches: spec?.defaultAlwaysDeepForSwitches ?? true,
    baseBackboxDepthMm: spec?.defaultBaseBackboxDepthMm ?? 45,
    color: spec?.defaultColor ?? 'white',
    modules: defaultMods.slice(0, 8),
    inwardOffsetMm: spec?.defaultInwardOffsetMm ?? 10,
  });
}

export interface ResolvedPostBackbox {
  postIndex: number;
  moduleType: FramePostModuleType;
  moduleMeta: FrameModuleOption;
  isSwitch: boolean;
  isDeep: boolean;
  depthMm: number;
  diameterMm: number;
  code: string;
  shortLabel: string;
  fullLabel: string;
  colorHex: string;
  hasClampEars: boolean;
  isSurfaceBox: boolean;
  reason: string;
  availability: DeviceAvailability;
  article: string | null;
  articleDisplay: string;
  needsAdapter45: boolean;
}

export function resolvePostBackboxSpec(
  moduleType: FramePostModuleType,
  state: Pick<
    FrameParametricState,
    'seriesId' | 'installationType' | 'alwaysDeepForSwitches' | 'baseBackboxDepthMm' | 'color'
  >,
  postIndex = 0
): ResolvedPostBackbox {
  const series = getFrameSeriesInfo(state.seriesId);
  const moduleMeta = getFrameModuleMeta(moduleType);
  const devRes = resolveDeviceInSeries(series.id, moduleType, state.color);
  const isSwitch = moduleMeta.isSwitch;
  const isDeep =
    (isSwitch && state.alwaysDeepForSwitches) || state.baseBackboxDepthMm === 60;

  const reason =
    isSwitch && state.alwaysDeepForSwitches
      ? 'Выключатель / кнопка / диммер / датчик — принудительно глубокий подрозетник'
      : isDeep
      ? 'Выбраны глубокие подрозетники для всех постов'
      : series.id === 'vol_s70' || series.id === 'vol_s70_metal'
      ? 'Voltum S70: стандартный короб 45 мм'
      : 'Стандартная глубина подрозетника';

  if (state.installationType === 'surface') {
    const depthMm = isDeep ? 48 : 38;
    const isM25 = series.id === 'vol_m25';
    return {
      postIndex,
      moduleType,
      moduleMeta,
      isSwitch,
      isDeep,
      depthMm,
      diameterMm: 74,
      code: isM25 ? 'M25-НАКЛ' : isDeep ? 'НК-48' : 'НК-38',
      shortLabel: isM25
        ? `M25 накл. ${depthMm} мм`
        : isDeep
        ? `Накл. глуб. ${depthMm} мм`
        : `Накл. ${depthMm} мм`,
      fullLabel: isM25
        ? `Корпус Voltum M25 накладной (без подрозетника, ${depthMm} мм)`
        : isDeep
        ? `Накладная коробка углублённая (${depthMm} мм)`
        : `Накладная коробка стандартная (${depthMm} мм)`,
      colorHex: '#64748b',
      hasClampEars: false,
      isSurfaceBox: true,
      reason,
      availability: devRes.availability,
      article: devRes.article,
      articleDisplay: devRes.articleDisplay,
      needsAdapter45: devRes.needsAdapter45,
    };
  }

  const depthMm = isDeep ? 60 : 45;

  if (state.installationType === 'solid_wall') {
    return {
      postIndex,
      moduleType,
      moduleMeta,
      isSwitch,
      isDeep,
      depthMm,
      diameterMm: 68,
      code: isDeep ? 'КУ-68/60' : 'КУ-68/45',
      shortLabel: isDeep ? 'Бетон · 60 мм (глуб.)' : 'Бетон · 45 мм',
      fullLabel: isDeep
        ? 'Подрозетник для сплошных стен углублённый Ø68×60 мм'
        : 'Подрозетник для сплошных стен стандартный Ø68×45 мм',
      colorHex: isDeep ? '#1d4ed8' : '#3b82f6',
      hasClampEars: false,
      isSurfaceBox: false,
      reason,
      availability: devRes.availability,
      article: devRes.article,
      articleDisplay: devRes.articleDisplay,
      needsAdapter45: devRes.needsAdapter45,
    };
  }

  return {
    postIndex,
    moduleType,
    moduleMeta,
    isSwitch,
    isDeep,
    depthMm,
    diameterMm: 68,
    code: isDeep ? 'КП-68/60 ГКЛ' : 'КП-68/45 ГКЛ',
    shortLabel: isDeep ? 'ГКЛ · 60 мм (глуб.)' : 'ГКЛ · 45 мм',
    fullLabel: isDeep
      ? 'Подрозетник для ГКЛ с лапками углублённый Ø68×60 мм'
      : 'Подрозетник для ГКЛ с лапками стандартный Ø68×45 мм',
    colorHex: isDeep ? '#c2410c' : '#f97316',
    hasClampEars: true,
    isSurfaceBox: false,
    reason,
    availability: devRes.availability,
    article: devRes.article,
    articleDisplay: devRes.articleDisplay,
    needsAdapter45: devRes.needsAdapter45,
  };
}

export interface FrameBackboxBomItem {
  code: string;
  label: string;
  depthMm: number;
  isDeep: boolean;
  count: number;
  colorHex: string;
}

export interface FrameBomLine {
  kind: 'frame' | 'mechanism' | 'accessory' | 'backbox';
  code: string;
  label: string;
  article: string | null;
  articleDisplay: string;
  qty: number;
  availability?: DeviceAvailability;
}

export function resolveFramePosts(state: FrameParametricState): ResolvedPostBackbox[] {
  const series = getFrameSeriesInfo(state.seriesId);
  const count = Math.max(series.minPosts, Math.min(series.maxPosts, state.postsCount));
  const out: ResolvedPostBackbox[] = [];
  for (let i = 0; i < count; i++) {
    const mod = state.modules[i] ?? 'socket_2p_pe';
    out.push(resolvePostBackboxSpec(mod, state, i));
  }
  return out;
}

export function buildFrameBackboxBom(state: FrameParametricState): FrameBackboxBomItem[] {
  const posts = resolveFramePosts(state);
  const map = new Map<string, FrameBackboxBomItem>();
  for (const p of posts) {
    const existing = map.get(p.code);
    if (existing) {
      existing.count += 1;
    } else {
      map.set(p.code, {
        code: p.code,
        label: p.fullLabel,
        depthMm: p.depthMm,
        isDeep: p.isDeep,
        count: 1,
        colorHex: p.colorHex,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.depthMm - a.depthMm);
}

/**
 * Полная спецификация сборки: рамка + механизмы (с артикулами / "уточнить") + принадлежности §2.6 + подрозетники
 */
export function buildFrameSpecificationBom(state: FrameParametricState): {
  series: FrameSeriesInfo;
  lines: FrameBomLine[];
} {
  const series = getFrameSeriesInfo(state.seriesId);
  const posts = resolveFramePosts(state);
  const lines: FrameBomLine[] = [];

  // 1. Декоративная рамка (§2.6)
  const frameItem = resolveFrameArticleInSeries(series.id, posts.length, state.installationType);
  lines.push({
    kind: 'frame',
    code: frameItem.code,
    label: frameItem.label,
    article: frameItem.article,
    articleDisplay: frameItem.articleDisplay,
    qty: 1,
  });

  // 2. Механизмы по постам (агрегация одинаковых)
  const mechMap = new Map<string, FrameBomLine>();
  for (const p of posts) {
    const key = `${p.moduleType}:${p.articleDisplay}`;
    const existing = mechMap.get(key);
    if (existing) {
      existing.qty += 1;
    } else {
      mechMap.set(key, {
        kind: 'mechanism',
        code: p.moduleMeta.catalogCode,
        label: p.moduleMeta.label,
        article: p.article,
        articleDisplay: p.articleDisplay,
        qty: 1,
        availability: p.availability,
      });
    }
  }
  lines.push(...mechMap.values());

  // 3. Обязательные принадлежности §2.6 (суппорты 2/4/6/8, адаптер 45, накладная коробка, кожух IP)
  if (series.systemKind === '45x45') {
    if (series.id === 'leg_mosaic') {
      const supCode = (`support_${posts.length <= 2 ? 2 : posts.length <= 4 ? 4 : posts.length <= 6 ? 6 : 8}` as FrameAccessoryCode);
      const supInfo = FRAME_ACCESSORY_CATALOG.find((a) => a.code === supCode);
      lines.push({
        kind: 'accessory',
        code: supCode,
        label: supInfo?.name ?? `Суппорт ${posts.length}M (45×45)`,
        article: null,
        articleDisplay: 'уточнить',
        qty: 1,
      });
    } else if (series.id === 'se_multidesk_w45') {
      const adp = resolveDeviceInSeries('se_atlas_design', 'blank', state.color);
      lines.push({
        kind: 'accessory',
        code: 'adapter_45',
        label: 'Адаптер 45 мм в пост 55 (или лючок)',
        article: 'ATN000108',
        articleDisplay: adp ? 'ATN000108' : 'уточнить',
        qty: posts.length,
      });
    }
  }

  if (posts.some((p) => p.moduleType === 'module_slot')) {
    lines.push({
      kind: 'accessory',
      code: 'adapter_45',
      label: 'Адаптер 45 мм в пост 55',
      article: null,
      articleDisplay: 'уточнить',
      qty: posts.filter((p) => p.moduleType === 'module_slot').length,
    });
  }

  if (state.installationType === 'surface' && series.id !== 'vol_m25') {
    const boxArt = series.id === 'se_atlas_design' ? 'ATN000100' : null;
    lines.push({
      kind: 'accessory',
      code: 'box_surface',
      label: 'Коробка накладного монтажа',
      article: boxArt,
      articleDisplay: boxArt ?? 'уточнить',
      qty: posts.length,
    });
  }

  if (series.ipRating && (series.ipRating.includes('44') || series.ipRating.includes('54'))) {
    lines.push({
      kind: 'accessory',
      code: 'housing_ip',
      label: `Кожух / уплотнитель ${series.ipRating}`,
      article: null,
      articleDisplay: 'уточнить',
      qty: 1,
    });
  }

  // 4. Подрозетники
  if (state.installationType !== 'surface') {
    for (const bb of buildFrameBackboxBom(state)) {
      lines.push({
        kind: 'backbox',
        code: bb.code,
        label: bb.label,
        article: null,
        articleDisplay: bb.code,
        qty: bb.count,
      });
    }
  }

  return { series, lines };
}

export function getFrameDimensionsMm(state: FrameParametricState): DimensionsMm {
  const series = getFrameSeriesInfo(state.seriesId);
  const metrics = getSeriesGeometryMetrics(series.id);
  const count = Math.max(series.minPosts, Math.min(series.maxPosts, state.postsCount));
  const longSide = +(metrics.singleSpanMm + (count - 1) * metrics.pitchMm).toFixed(1);
  const posts = resolveFramePosts(state);
  const maxBoxDepth = posts.reduce((m, p) => Math.max(m, p.depthMm), 45);
  return {
    width: state.orientation === 'horizontal' ? longSide : metrics.singleSpanMm,
    height: state.orientation === 'horizontal' ? metrics.singleSpanMm : longSide,
    depth: maxBoxDepth + FRAME_PLATE_THICKNESS_MM,
  };
}

export function getPostCenter2D(
  postIndex: number,
  state: Pick<FrameParametricState, 'orientation' | 'seriesId'>
): { cx: number; cy: number } {
  const metrics = getSeriesGeometryMetrics(state.seriesId);
  const halfSpan = metrics.singleSpanMm / 2;
  const offset = +(halfSpan + postIndex * metrics.pitchMm).toFixed(2);
  return state.orientation === 'horizontal'
    ? { cx: offset, cy: halfSpan }
    : { cx: halfSpan, cy: offset };
}

function makeConnector(params: {
  id: string;
  label: string;
  terminalGroup: string;
  role: ConnectorRole;
  colorHex: string;
  x2d: number;
  y2d: number;
  side: ConnectorSide2D;
  y3d: number;
  frameW: number;
  frameH: number;
  inwardOffsetMm: number;
  wireMaxMm2?: number;
}): ComponentConnector {
  const x3d = +(params.x2d - params.frameW / 2).toFixed(2);
  const z3d = +(params.y2d - params.frameH / 2).toFixed(2);
  return {
    id: params.id,
    connectorKind: 'electrical',
    label: params.label,
    terminalGroup: params.terminalGroup,
    role: params.role,
    clampType: 'spring',
    wireSectionMinMm2: params.wireMaxMm2 === 0.75 ? 0.25 : 1.5,
    wireSectionMaxMm2: params.wireMaxMm2 ?? 2.5,
    torqueNm: 0.8,
    inwardOffsetMm: params.inwardOffsetMm,
    defaultWireColor: params.colorHex,
    pos2d: {
      x: +params.x2d.toFixed(2),
      y: +params.y2d.toFixed(2),
      side: params.side,
      direction: directionFor2DSide(params.side),
    },
    pos3d: {
      x: x3d,
      y: +params.y3d.toFixed(2),
      z: z3d,
      side: params.side,
      direction: directionFor3DSide(params.side),
    },
  };
}

export function generateFrameConnectors(state: FrameParametricState): ComponentConnector[] {
  const dims = getFrameDimensionsMm(state);
  const posts = resolveFramePosts(state);
  const maxBoxDepth = posts.reduce((m, p) => Math.max(m, p.depthMm), 45);
  const inward = Math.max(0, +(state.inwardOffsetMm ?? 10).toFixed(1));
  const out: ComponentConnector[] = [];

  for (const post of posts) {
    const pNum = post.postIndex + 1;
    const { cx, cy } = getPostCenter2D(post.postIndex, state);
    const terminalY3d = Math.max(6, maxBoxDepth - post.depthMm * 0.42);
    const grp = `Пост ${pNum} (${post.moduleMeta.shortLabel})`;

    const addPin = (
      suffix: string,
      label: string,
      role: ConnectorRole,
      colorHex: string,
      isTopOrLeft: boolean,
      spreadMm: number,
      wireMaxMm2 = 2.5
    ) => {
      if (state.orientation === 'horizontal') {
        const side: ConnectorSide2D = isTopOrLeft ? 'top' : 'bottom';
        out.push(
          makeConnector({
            id: `P${pNum}_${suffix}`,
            label: `P${pNum}:${label}`,
            terminalGroup: grp,
            role,
            colorHex,
            x2d: cx + spreadMm,
            y2d: isTopOrLeft ? 0 : dims.height,
            side,
            y3d: terminalY3d,
            frameW: dims.width,
            frameH: dims.height,
            inwardOffsetMm: inward,
            wireMaxMm2,
          })
        );
      } else {
        const side: ConnectorSide2D = isTopOrLeft ? 'left' : 'right';
        out.push(
          makeConnector({
            id: `P${pNum}_${suffix}`,
            label: `P${pNum}:${label}`,
            terminalGroup: grp,
            role,
            colorHex,
            x2d: isTopOrLeft ? 0 : dims.width,
            y2d: cy + spreadMm,
            side,
            y3d: terminalY3d,
            frameW: dims.width,
            frameH: dims.height,
            inwardOffsetMm: inward,
            wireMaxMm2,
          })
        );
      }
    };

    switch (post.moduleType) {
      case 'socket_1':
        addPin('L', 'L', 'power_in', '#854d0e', true, -7);
        addPin('N', 'N', 'neutral', '#2563eb', true, 7);
        break;
      case 'socket_2p_pe':
      case 'socket_ip44':
      case 'socket_shutter':
      case 'socket_rcd':
      case 'socket_cover':
      case 'socket_eject':
      case 'socket_timer':
      case 'socket_wifi':
      case 'socket_radio':
      case 'socket_usb':
      case 'socket_glow':
      case 'socket_smart':
      case 'module_slot':
      case 'cable_outlet':
        addPin('L', 'L', 'power_in', '#854d0e', true, -9);
        addPin('PE', 'PE', 'pe', '#84cc16', true, 0);
        addPin('N', 'N', 'neutral', '#2563eb', true, 9);
        break;
      case 'usb_charger':
      case 'usb_c':
      case 'usb_a_a':
      case 'buzzer':
      case 'night_light':
      case 'radio_fm':
        addPin('L', 'L', 'power_in', '#854d0e', true, -6, 1.5);
        addPin('N', 'N', 'neutral', '#2563eb', true, 6, 1.5);
        break;
      case 'switch_1g':
      case 'switch_ip44':
      case 'switch_glow':
      case 'push_1g':
      case 'button_bell':
      case 'button_cord':
      case 'button_bell_glow':
        addPin('L', 'L', 'power_in', '#854d0e', true, 0, 1.5);
        addPin('L1', 'L1', 'power_out', '#dc2626', false, 0, 1.5);
        break;
      case 'switch_load_ind':
      case 'switch_contactless':
      case 'switch_touch':
      case 'switch_smart':
      case 'dimmer_smart':
      case 'card_switch':
      case 'switch_keycard_delay':
      case 'dimmer_push':
      case 'motion_sensor':
      case 'fan_ctrl':
      case 'timer':
        addPin('L', 'L', 'power_in', '#854d0e', true, -7, 1.5);
        addPin('N', 'N', 'neutral', '#2563eb', true, 7, 1.5);
        addPin('OUT', 'OUT', 'power_out', '#dc2626', false, 0, 1.5);
        break;
      case 'switch_2g':
      case 'push_2g':
        addPin('L', 'L', 'power_in', '#854d0e', true, 0, 1.5);
        addPin('L1', 'L1', 'power_out', '#dc2626', false, -8, 1.5);
        addPin('L2', 'L2', 'power_out', '#ea580c', false, 8, 1.5);
        break;
      case 'switch_3g':
        addPin('L', 'L', 'power_in', '#854d0e', true, 0, 1.5);
        addPin('L1', 'L1', 'power_out', '#dc2626', false, -12, 1.5);
        addPin('L2', 'L2', 'power_out', '#ea580c', false, 0, 1.5);
        addPin('L3', 'L3', 'power_out', '#f59e0b', false, 12, 1.5);
        break;
      case 'switch_4':
        addPin('L', 'L', 'power_in', '#854d0e', true, 0, 1.5);
        addPin('L1', 'L1', 'power_out', '#dc2626', false, -13.5, 1.5);
        addPin('L2', 'L2', 'power_out', '#ea580c', false, -4.5, 1.5);
        addPin('L3', 'L3', 'power_out', '#f59e0b', false, 4.5, 1.5);
        addPin('L4', 'L4', 'power_out', '#d97706', false, 13.5, 1.5);
        break;
      case 'switch_2pole':
        addPin('L', 'L', 'power_in', '#854d0e', true, -7, 1.5);
        addPin('N', 'N', 'neutral', '#2563eb', true, 7, 1.5);
        addPin('L1', 'L1', 'power_out', '#dc2626', false, -7, 1.5);
        addPin('N1', 'N1', 'neutral', '#2563eb', false, 7, 1.5);
        break;
      case 'switch_3pole':
        addPin('L1', 'L1', 'power_in', '#854d0e', true, -10, 1.5);
        addPin('L2', 'L2', 'power_in', '#1e293b', true, 0, 1.5);
        addPin('L3', 'L3', 'power_in', '#64748b', true, 10, 1.5);
        addPin('T1', 'T1', 'power_out', '#dc2626', false, -10, 1.5);
        addPin('T2', 'T2', 'power_out', '#ea580c', false, 0, 1.5);
        addPin('T3', 'T3', 'power_out', '#f59e0b', false, 10, 1.5);
        break;
      case 'switch_pass':
      case 'switch_pass_glow':
        addPin('COM', 'COM', 'power_in', '#854d0e', true, 0, 1.5);
        addPin('L1', 'L1', 'control', '#dc2626', false, -8, 1.5);
        addPin('L2', 'L2', 'control', '#ea580c', false, 8, 1.5);
        break;
      case 'switch_pass_2g':
        addPin('COM1', 'C1', 'power_in', '#854d0e', true, -8, 1.5);
        addPin('COM2', 'C2', 'power_in', '#1e293b', true, 8, 1.5);
        addPin('L1A', '1A', 'control', '#dc2626', false, -14, 1.5);
        addPin('L1B', '1B', 'control', '#ea580c', false, -5, 1.5);
        addPin('L2A', '2A', 'control', '#dc2626', false, 5, 1.5);
        addPin('L2B', '2B', 'control', '#ea580c', false, 14, 1.5);
        break;
      case 'switch_cross':
        addPin('IN1', 'L1', 'power_in', '#854d0e', true, -8, 1.5);
        addPin('IN2', 'L2', 'power_in', '#1e293b', true, 8, 1.5);
        addPin('OUT1', 'L3', 'control', '#dc2626', false, -8, 1.5);
        addPin('OUT2', 'L4', 'control', '#ea580c', false, 8, 1.5);
        break;
      case 'switch_cross_2g':
        addPin('1IN1', '1A', 'power_in', '#854d0e', true, -14, 1.5);
        addPin('1IN2', '1B', 'power_in', '#1e293b', true, -5, 1.5);
        addPin('2IN1', '2A', 'power_in', '#854d0e', true, 5, 1.5);
        addPin('2IN2', '2B', 'power_in', '#1e293b', true, 14, 1.5);
        addPin('1OUT1', '3A', 'control', '#dc2626', false, -14, 1.5);
        addPin('1OUT2', '3B', 'control', '#ea580c', false, -5, 1.5);
        addPin('2OUT1', '4A', 'control', '#dc2626', false, 5, 1.5);
        addPin('2OUT2', '4B', 'control', '#ea580c', false, 14, 1.5);
        break;
      case 'switch_bus':
      case 'panel_scene':
        addPin('BUS_P', 'BUS+', 'control', '#16a34a', true, -6, 0.75);
        addPin('BUS_N', 'BUS−', 'control', '#1e293b', true, 6, 0.75);
        break;
      case 'dimmer':
        addPin('L', 'L', 'power_in', '#854d0e', true, 0, 1.5);
        addPin('LOAD', 'OUT', 'power_out', '#7c3aed', false, 0, 1.5);
        break;
      case 'dimmer_1_10v':
        addPin('L', 'L', 'power_in', '#854d0e', true, -7, 1.5);
        addPin('N', 'N', 'neutral', '#2563eb', true, 7, 1.5);
        addPin('D_P', '1-10+', 'control', '#7c3aed', false, -7, 0.75);
        addPin('D_N', '1-10−', 'control', '#475569', false, 7, 0.75);
        break;
      case 'blinds_switch':
        addPin('L', 'L', 'power_in', '#854d0e', true, 0, 1.5);
        addPin('UP', '▲', 'control', '#4f46e5', false, -8, 1.5);
        addPin('DN', '▼', 'control', '#0284c7', false, 8, 1.5);
        break;
      case 'thermostat':
      case 'thermostat_smart':
        addPin('L', 'L', 'power_in', '#854d0e', true, -8, 2.5);
        addPin('N', 'N', 'neutral', '#2563eb', true, 8, 2.5);
        addPin('LOAD', 'ТЭН', 'power_out', '#dc2626', false, -8, 2.5);
        addPin('NTC', 'NTC', 'control', '#0d9488', false, 8, 0.75);
        break;
      case 'rj45':
      case 'rj45_cat6a':
      case 'rj45_keystone':
      case 'wifi_ap':
        addPin('UTP', 'RJ45', 'control', '#059669', true, 0, 0.75);
        break;
      case 'rj45_2':
        addPin('UTP1', 'LAN1', 'control', '#059669', true, -9, 0.75);
        addPin('UTP2', 'LAN2', 'control', '#059669', true, 9, 0.75);
        break;
      case 'rj11':
        addPin('TEL', 'RJ11', 'control', '#0f766e', true, 0, 0.75);
        break;
      case 'rj11_rj45':
        addPin('TEL', 'RJ11', 'control', '#0f766e', true, -9, 0.75);
        addPin('UTP', 'RJ45', 'control', '#059669', true, 9, 0.75);
        break;
      case 'hdmi':
        addPin('HDMI', 'HDMI', 'control', '#475569', true, 0, 0.75);
        break;
      case 'audio_speaker':
        addPin('SPK_P', '+', 'control', '#dc2626', true, -8, 2.5);
        addPin('SPK_N', '−', 'control', '#1e293b', true, 8, 2.5);
        break;
      case 'mic':
        addPin('XLR', 'XLR', 'control', '#334155', true, 0, 0.75);
        break;
      case 'socket_fo':
        addPin('FO', 'SC/LC', 'control', '#06b6d4', true, 0, 0.75);
        break;
      case 'tv':
      case 'tv_fm':
      case 'tv_sat':
      case 'tv_fm_sat':
        addPin('COAX', 'COAX', 'control', '#0d9488', true, 0, 0.75);
        break;
      case 'combo_tv_lan':
        addPin('COAX', 'TV', 'control', '#0d9488', true, -8, 0.75);
        addPin('UTP', 'RJ45', 'control', '#059669', true, 8, 0.75);
        break;
      case 'combo_usb_lan':
        addPin('L', 'L', 'power_in', '#854d0e', true, -9, 1.5);
        addPin('N', 'N', 'neutral', '#2563eb', true, 0, 1.5);
        addPin('UTP', 'RJ45', 'control', '#059669', true, 9, 0.75);
        break;
      case 'combo_hdmi_usb':
        addPin('HDMI', 'HDMI', 'control', '#475569', true, -8, 0.75);
        addPin('USB', 'USB', 'power_in', '#0ea5e9', true, 8, 1.5);
        break;
      case 'special':
        addPin('SP1', '1', 'universal', '#475569', true, 0, 1.5);
        break;
      case 'blank':
        break;
    }
  }

  return out;
}

function render2DMechanism(
  mod: FramePostModuleType,
  cx: number,
  cy: number,
  winMm: number,
  insertHex: string,
  strokeHex: string,
  isDarkFrame: boolean
): string {
  const half = winMm / 2;
  const scale = winMm / 55;
  const x0 = +(cx - half).toFixed(2);
  const y0 = +(cy - half).toFixed(2);
  const lineCol = isDarkFrame ? '#cbd5e1' : '#475569';
  const dimCol = isDarkFrame ? '#94a3b8' : '#64748b';
  const recessFill = isDarkFrame ? '#1e293b' : '#e2e8f0';
  const meta = getFrameModuleMeta(mod);

  const frameBox = `<rect x="${x0}" y="${y0}" width="${winMm}" height="${winMm}" rx="3.2" fill="${insertHex}" stroke="${strokeHex}" stroke-width="0.45" />`;

  // Для модулей 45×45 рисуем внутреннюю рамку адаптера при необходимости
  const wrapScale = (inner: string) =>
    Math.abs(scale - 1) < 0.02
      ? inner
      : `<g transform="translate(${cx}, ${cy}) scale(${scale.toFixed(3)}) translate(${-cx}, ${-cy})">${inner}</g>`;

  switch (mod) {
    case 'socket_1':
      return `${frameBox}${wrapScale(`
        <circle cx="${cx}" cy="${cy}" r="20.5" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.4" />
        <circle cx="${cx}" cy="${cy}" r="17.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.3" opacity="0.65" />
        <circle cx="${cx - 9.5}" cy="${cy}" r="2.6" fill="#0f172a" />
        <circle cx="${cx + 9.5}" cy="${cy}" r="2.6" fill="#0f172a" />`)}`;

    case 'socket_2p_pe':
    case 'socket_shutter':
    case 'socket_eject':
    case 'socket_glow':
    case 'socket_smart':
      return `${frameBox}${wrapScale(`
        <circle cx="${cx}" cy="${cy}" r="21.5" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.4" />
        <circle cx="${cx}" cy="${cy}" r="18.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.3" opacity="0.65" />
        <rect x="${cx - 1.5}" y="${cy - 21.3}" width="3" height="4.2" rx="0.5" fill="#d97706" />
        <rect x="${cx - 1.5}" y="${cy + 17.1}" width="3" height="4.2" rx="0.5" fill="#d97706" />
        <circle cx="${cx - 9.5}" cy="${cy}" r="2.6" fill="#0f172a" />
        <circle cx="${cx + 9.5}" cy="${cy}" r="2.6" fill="#0f172a" />
        <circle cx="${cx}" cy="${cy}" r="1.4" fill="${
          mod === 'socket_smart' ? '#6366f1' : mod === 'socket_glow' ? '#f59e0b' : '#94a3b8'
        }" />
        ${
          mod === 'socket_shutter'
            ? `<rect x="${cx - 11.5}" y="${cy - 2.2}" width="4" height="4.4" rx="0.6" fill="#94a3b8" opacity="0.7" />
               <rect x="${cx + 7.5}" y="${cy - 2.2}" width="4" height="4.4" rx="0.6" fill="#94a3b8" opacity="0.7" />`
            : mod === 'socket_eject'
            ? `<text x="${cx}" y="${cy + 13}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="${dimCol}" text-anchor="middle">PUSH</text>`
            : mod === 'socket_smart'
            ? `<text x="${cx}" y="${cy + 13}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="#6366f1" text-anchor="middle">SMART</text>`
            : ''
        }`)}`;

    case 'socket_ip44':
    case 'socket_cover':
      return `${frameBox}${wrapScale(`
        <circle cx="${cx}" cy="${cy}" r="21.5" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.4" stroke-dasharray="2 1" />
        <rect x="${cx - 24}" y="${cy - 24}" width="48" height="48" rx="3" fill="${insertHex}" stroke="${
          mod === 'socket_ip44' ? '#0284c7' : strokeHex
        }" stroke-width="0.55" opacity="0.94" />
        <rect x="${cx - 12}" y="${cy - 24}" width="24" height="3.2" rx="1" fill="#94a3b8" />
        ${
          mod === 'socket_ip44'
            ? `<path d="M ${cx} ${cy - 6} C ${cx - 4.5} ${cy - 0.5} ${cx - 4.5} ${cy + 5} ${cx} ${cy + 5} C ${cx + 4.5} ${cy + 5} ${cx + 4.5} ${cy - 0.5} ${cx} ${cy - 6} Z" fill="#0284c7" opacity="0.82" />
               <text x="${cx}" y="${cy + 15}" font-family="Arial, sans-serif" font-size="3.8" font-weight="700" fill="#0284c7" text-anchor="middle">IP44</text>`
            : `<text x="${cx}" y="${cy + 2}" font-family="Arial, sans-serif" font-size="3.6" font-weight="700" fill="${dimCol}" text-anchor="middle">КРЫШКА</text>`
        }`)}`;

    case 'socket_rcd':
      return `${frameBox}${wrapScale(`
        <circle cx="${cx}" cy="${cy - 3}" r="18" fill="${recessFill}" stroke="#0f766e" stroke-width="0.45" />
        <circle cx="${cx - 8}" cy="${cy - 3}" r="2.2" fill="#0f172a" />
        <circle cx="${cx + 8}" cy="${cy - 3}" r="2.2" fill="#0f172a" />
        <rect x="${cx - 12}" y="${cy + 16}" width="10" height="5" rx="1" fill="#0f766e" />
        <text x="${cx + 5}" y="${cy + 20}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#0f766e" text-anchor="middle">УЗИП</text>`)}`;

    case 'socket_usb':
      return `${frameBox}${wrapScale(`
        <circle cx="${cx}" cy="${cy - 4}" r="18.5" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.4" />
        <rect x="${cx - 1.3}" y="${cy - 22.3}" width="2.6" height="3.5" rx="0.4" fill="#d97706" />
        <rect x="${cx - 1.3}" y="${cy + 10.8}" width="2.6" height="3.5" rx="0.4" fill="#d97706" />
        <circle cx="${cx - 9.5}" cy="${cy - 4}" r="2.4" fill="#0f172a" />
        <circle cx="${cx + 9.5}" cy="${cy - 4}" r="2.4" fill="#0f172a" />
        <rect x="${cx - 13}" y="${cy + 16.5}" width="11" height="4.4" rx="0.8" fill="#0f172a" stroke="${dimCol}" stroke-width="0.25" />
        <rect x="${cx + 3}" y="${cy + 17}" width="8.5" height="3.4" rx="1.6" fill="#0f172a" stroke="${dimCol}" stroke-width="0.25" />
        <text x="${cx}" y="${cy + 24.8}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="${dimCol}" text-anchor="middle">USB A+C</text>`)}`;

    case 'usb_charger':
    case 'usb_c':
    case 'usb_a_a':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 16}" y="${cy - 16}" width="32" height="32" rx="3" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        ${
          mod === 'usb_c'
            ? `<rect x="${cx - 7}" y="${cy - 2.5}" width="14" height="5" rx="2.4" fill="#0f172a" />`
            : mod === 'usb_a_a'
            ? `<rect x="${cx - 8}" y="${cy - 8}" width="16" height="5" rx="1" fill="#0f172a" />
               <rect x="${cx - 8}" y="${cy + 2}" width="16" height="5" rx="1" fill="#0f172a" />`
            : `<rect x="${cx - 8}" y="${cy - 9}" width="16" height="5.5" rx="1" fill="#0f172a" />
               <rect x="${cx - 5.5}" y="${cy - 7.5}" width="11" height="2" fill="#0ea5e9" />
               <rect x="${cx - 6}" y="${cy + 3.5}" width="12" height="4.4" rx="2.1" fill="#0f172a" />`
        }
        <text x="${cx}" y="${cy + 13.5}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="${dimCol}" text-anchor="middle">${meta.shortLabel}</text>`)}`;

    case 'socket_timer':
    case 'socket_wifi':
    case 'socket_radio':
      return `${frameBox}${wrapScale(`
        <circle cx="${cx}" cy="${cy - 4}" r="17" fill="${recessFill}" stroke="${strokeHex}" stroke-width="0.4" />
        <circle cx="${cx - 8}" cy="${cy - 4}" r="2.2" fill="#0f172a" />
        <circle cx="${cx + 8}" cy="${cy - 4}" r="2.2" fill="#0f172a" />
        <rect x="${cx - 14}" y="${cy + 15}" width="28" height="7" rx="1.4" fill="#0f172a" />
        <text x="${cx}" y="${cy + 20}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#38bdf8" text-anchor="middle">${meta.shortLabel}</text>`)}`;

    case 'module_slot':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 22.5}" y="${cy - 22.5}" width="45" height="45" rx="2.2" fill="${recessFill}" stroke="#0891b2" stroke-width="0.5" stroke-dasharray="2 1" />
        <circle cx="${cx}" cy="${cy}" r="16" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.35" />
        <circle cx="${cx - 7}" cy="${cy}" r="2.1" fill="#0f172a" />
        <circle cx="${cx + 7}" cy="${cy}" r="2.1" fill="#0f172a" />
        <text x="${cx}" y="${cy + 20.5}" font-family="Arial, sans-serif" font-size="2.9" font-weight="700" fill="#0891b2" text-anchor="middle">45×45 SLOT</text>`)}`;

    case 'switch_1g':
    case 'switch_ip44':
    case 'switch_glow':
    case 'switch_load_ind':
    case 'switch_2pole':
    case 'switch_3pole':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="48.6" height="48.6" rx="2.4" fill="${insertHex}" stroke="${
          mod === 'switch_ip44' ? '#0284c7' : lineCol
        }" stroke-width="0.4" />
        <line x1="${cx - 23.5}" y1="${cy + 16}" x2="${cx + 23.5}" y2="${cy + 16}" stroke="${dimCol}" stroke-width="0.28" opacity="0.55" />
        <circle cx="${cx}" cy="${cy - 14}" r="1.6" fill="${
          mod === 'switch_load_ind' ? '#ef4444' : mod === 'switch_ip44' ? '#0284c7' : '#f59e0b'
        }" />
        ${
          mod === 'switch_2pole' || mod === 'switch_3pole' || mod === 'switch_ip44'
            ? `<text x="${cx}" y="${cy + 2}" font-family="Arial, sans-serif" font-size="4.2" font-weight="700" fill="${dimCol}" text-anchor="middle">${
                mod === 'switch_2pole' ? '2P' : mod === 'switch_3pole' ? '3P' : 'IP44'
              }</text>`
            : ''
        }`)}`;

    case 'switch_2g':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="23.2" height="48.6" rx="2.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <rect x="${cx + 1.1}" y="${cy - 24.3}" width="23.2" height="48.6" rx="2.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <line x1="${cx}" y1="${cy - 24.5}" x2="${cx}" y2="${cy + 24.5}" stroke="${strokeHex}" stroke-width="0.5" />
        <circle cx="${cx - 12.7}" cy="${cy - 14}" r="1.2" fill="#f59e0b" />
        <circle cx="${cx + 12.7}" cy="${cy - 14}" r="1.2" fill="#f59e0b" />`)}`;

    case 'switch_3g':
    case 'switch_4': {
      const cnt = mod === 'switch_4' ? 4 : 3;
      const wKey = cnt === 4 ? 10.8 : 15;
      const gap = cnt === 4 ? 1.5 : 2;
      const startX = cx - (cnt * wKey + (cnt - 1) * gap) / 2;
      return `${frameBox}${wrapScale(
        Array.from({ length: cnt }, (_, idx) => {
          const kx = +(startX + idx * (wKey + gap)).toFixed(2);
          return `<rect x="${kx}" y="${cy - 24.3}" width="${wKey}" height="48.6" rx="1.6" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.34" />
                  <circle cx="${+(kx + wKey / 2).toFixed(2)}" cy="${cy - 14}" r="0.9" fill="#f59e0b" />`;
        }).join('')
      )}`;
    }

    case 'switch_pass':
    case 'switch_pass_glow':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="48.6" height="48.6" rx="2.4" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <path d="M ${cx - 5} ${cy - 3} L ${cx} ${cy - 8} L ${cx + 5} ${cy - 3} M ${cx - 5} ${cy + 3} L ${cx} ${cy + 8} L ${cx + 5} ${cy + 3}" fill="none" stroke="${dimCol}" stroke-width="0.55" stroke-linecap="round" stroke-linejoin="round" />
        ${mod === 'switch_pass_glow' ? `<circle cx="${cx}" cy="${cy - 15}" r="1.6" fill="#f59e0b" />` : ''}`)}`;

    case 'switch_pass_2g':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="23.2" height="48.6" rx="2.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <rect x="${cx + 1.1}" y="${cy - 24.3}" width="23.2" height="48.6" rx="2.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <path d="M ${cx - 16} ${cy - 2} L ${cx - 12.7} ${cy - 6} L ${cx - 9.4} ${cy - 2} M ${cx - 16} ${cy + 2} L ${cx - 12.7} ${cy + 6} L ${cx - 9.4} ${cy + 2}" fill="none" stroke="${dimCol}" stroke-width="0.45" />
        <path d="M ${cx + 9.4} ${cy - 2} L ${cx + 12.7} ${cy - 6} L ${cx + 16} ${cy - 2} M ${cx + 9.4} ${cy + 2} L ${cx + 12.7} ${cy + 6} L ${cx + 16} ${cy + 2}" fill="none" stroke="${dimCol}" stroke-width="0.45" />`)}`;

    case 'switch_cross':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="48.6" height="48.6" rx="2.4" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <line x1="${cx - 6}" y1="${cy - 6}" x2="${cx + 6}" y2="${cy + 6}" stroke="#b45309" stroke-width="0.7" />
        <line x1="${cx - 6}" y1="${cy + 6}" x2="${cx + 6}" y2="${cy - 6}" stroke="#b45309" stroke-width="0.7" />
        <circle cx="${cx}" cy="${cy}" r="1.4" fill="#b45309" />`)}`;

    case 'switch_cross_2g':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="23.2" height="48.6" rx="2.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <rect x="${cx + 1.1}" y="${cy - 24.3}" width="23.2" height="48.6" rx="2.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <line x1="${cx - 16.5}" y1="${cy - 4}" x2="${cx - 8.9}" y2="${cy + 4}" stroke="#b45309" stroke-width="0.6" />
        <line x1="${cx - 16.5}" y1="${cy + 4}" x2="${cx - 8.9}" y2="${cy - 4}" stroke="#b45309" stroke-width="0.6" />
        <line x1="${cx + 8.9}" y1="${cy - 4}" x2="${cx + 16.5}" y2="${cy + 4}" stroke="#b45309" stroke-width="0.6" />
        <line x1="${cx + 8.9}" y1="${cy + 4}" x2="${cx + 16.5}" y2="${cy - 4}" stroke="#b45309" stroke-width="0.6" />`)}`;

    case 'switch_touch':
    case 'switch_smart':
    case 'switch_contactless':
    case 'dimmer_smart':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="48.6" height="48.6" rx="3" fill="${
          isDarkFrame ? '#0f172a' : '#f1f5f9'
        }" stroke="#6366f1" stroke-width="0.45" />
        <circle cx="${cx}" cy="${cy}" r="9" fill="none" stroke="#6366f1" stroke-width="0.8" />
        <circle cx="${cx}" cy="${cy}" r="2.2" fill="#6366f1" />
        <text x="${cx}" y="${cy + 18}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#6366f1" text-anchor="middle">${meta.shortLabel}</text>`)}`;

    case 'switch_bus':
    case 'panel_scene':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24}" y="${cy - 24}" width="48" height="22" rx="2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.35" />
        <rect x="${cx - 24}" y="${cy + 2}" width="48" height="22" rx="2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.35" />
        <line x1="${cx}" y1="${cy - 24}" x2="${cx}" y2="${cy + 24}" stroke="${strokeHex}" stroke-width="0.4" />
        <circle cx="${cx - 12}" cy="${cy - 13}" r="1.4" fill="#6366f1" />
        <circle cx="${cx + 12}" cy="${cy - 13}" r="1.4" fill="#6366f1" />
        <circle cx="${cx - 12}" cy="${cy + 13}" r="1.4" fill="#6366f1" />
        <circle cx="${cx + 12}" cy="${cy + 13}" r="1.4" fill="#6366f1" />`)}`;

    case 'push_1g':
    case 'button_bell':
    case 'button_bell_glow':
    case 'button_cord':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="48.6" height="48.6" rx="2.4" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <circle cx="${cx}" cy="${cy}" r="5.5" fill="none" stroke="${dimCol}" stroke-width="0.55" />
        <circle cx="${cx}" cy="${cy}" r="1.6" fill="#f59e0b" />
        ${
          mod === 'button_cord'
            ? `<line x1="${cx}" y1="${cy + 16}" x2="${cx}" y2="${cy + 26}" stroke="#d97706" stroke-width="1" stroke-dasharray="1.5 1" />`
            : `<text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="${dimCol}" text-anchor="middle">${meta.shortLabel}</text>`
        }`)}`;

    case 'push_2g':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="23.2" height="48.6" rx="2.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <rect x="${cx + 1.1}" y="${cy - 24.3}" width="23.2" height="48.6" rx="2.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <circle cx="${cx - 12.7}" cy="${cy}" r="4.2" fill="none" stroke="${dimCol}" stroke-width="0.45" />
        <circle cx="${cx - 12.7}" cy="${cy}" r="1.3" fill="#f59e0b" />
        <circle cx="${cx + 12.7}" cy="${cy}" r="4.2" fill="none" stroke="${dimCol}" stroke-width="0.45" />
        <circle cx="${cx + 12.7}" cy="${cy}" r="1.3" fill="#f59e0b" />`)}`;

    case 'card_switch':
    case 'switch_keycard_delay':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 19}" y="${cy - 18}" width="38" height="36" rx="2.4" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <rect x="${cx - 15}" y="${cy - 6}" width="30" height="3.2" rx="1" fill="#0f172a" />
        <rect x="${cx - 12}" y="${cy - 20}" width="24" height="15" rx="1.2" fill="${insertHex}" stroke="#d97706" stroke-width="0.4" />
        <circle cx="${cx}" cy="${cy + 8}" r="1.6" fill="#f59e0b" />
        <text x="${cx}" y="${cy + 15.5}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="${dimCol}" text-anchor="middle">${mod === 'switch_keycard_delay' ? 'CARD+T' : 'KEYCARD'}</text>`)}`;

    case 'dimmer':
    case 'dimmer_1_10v':
    case 'fan_ctrl':
      return `${frameBox}${wrapScale(`
        <circle cx="${cx}" cy="${cy}" r="19" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.4" />
        <circle cx="${cx}" cy="${cy}" r="15.5" fill="${insertHex}" stroke="${strokeHex}" stroke-width="0.55" />
        <line x1="${cx}" y1="${cy}" x2="${cx + 9.5}" y2="${cy - 9.5}" stroke="${
          mod === 'fan_ctrl' ? '#0d9488' : '#7c3aed'
        }" stroke-width="1.3" stroke-linecap="round" />
        ${
          mod === 'dimmer_1_10v' || mod === 'fan_ctrl'
            ? `<text x="${cx}" y="${cy + 22.5}" font-family="Arial, sans-serif" font-size="3.0" font-weight="700" fill="${dimCol}" text-anchor="middle">${meta.shortLabel}</text>`
            : ''
        }`)}`;

    case 'dimmer_push':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="48.6" height="48.6" rx="2.4" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <rect x="${cx - 2}" y="${cy - 13}" width="4" height="26" rx="1.5" fill="#e2e8f0" stroke="#7c3aed" stroke-width="0.35" />
        <rect x="${cx - 1.4}" y="${cy - 2}" width="2.8" height="14" rx="1" fill="#7c3aed" />
        <text x="${cx - 9}" y="${cy + 1.5}" font-family="Arial, sans-serif" font-size="5" font-weight="700" fill="${dimCol}" text-anchor="middle">−</text>
        <text x="${cx + 9}" y="${cy + 1.5}" font-family="Arial, sans-serif" font-size="5" font-weight="700" fill="${dimCol}" text-anchor="middle">+</text>`)}`;

    case 'blinds_switch':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.3}" y="${cy - 24.3}" width="23.2" height="48.6" rx="2.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <rect x="${cx + 1.1}" y="${cy - 24.3}" width="23.2" height="48.6" rx="2.2" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.38" />
        <polygon points="${cx - 12.7},${cy - 6} ${cx - 17.5},${cy + 4} ${cx - 7.9},${cy + 4}" fill="#4f46e5" />
        <polygon points="${cx + 12.7},${cy + 6} ${cx + 7.9},${cy - 4} ${cx + 17.5},${cy - 4}" fill="#0284c7" />`)}`;

    case 'thermostat':
    case 'thermostat_smart':
    case 'timer':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 17}" y="${cy - 17}" width="34" height="21" rx="2" fill="#0f172a" stroke="${lineCol}" stroke-width="0.4" />
        <text x="${cx}" y="${cy - 4.5}" font-family="monospace" font-size="7.2" font-weight="700" fill="#38bdf8" text-anchor="middle">${mod === 'timer' ? '12:30' : '24.5°'}</text>
        <rect x="${cx - 16}" y="${cy + 8}" width="9" height="8" rx="1.4" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.3" />
        <rect x="${cx - 4.5}" y="${cy + 8}" width="9" height="8" rx="1.4" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.3" />
        <rect x="${cx + 7}" y="${cy + 8}" width="9" height="8" rx="1.4" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.3" />
        <text x="${cx - 11.5}" y="${cy + 13.6}" font-family="Arial, sans-serif" font-size="4.8" font-weight="700" fill="${lineCol}" text-anchor="middle">−</text>
        <text x="${cx}" y="${cy + 13.4}" font-family="Arial, sans-serif" font-size="3.4" font-weight="700" fill="#16a34a" text-anchor="middle">OK</text>
        <text x="${cx + 11.5}" y="${cy + 13.6}" font-family="Arial, sans-serif" font-size="4.8" font-weight="700" fill="${lineCol}" text-anchor="middle">+</text>`)}`;

    case 'motion_sensor':
      return `${frameBox}${wrapScale(`
        <circle cx="${cx}" cy="${cy}" r="18" fill="${recessFill}" stroke="#16a34a" stroke-width="0.45" />
        <circle cx="${cx}" cy="${cy}" r="13.5" fill="#ffffff" stroke="${lineCol}" stroke-width="0.35" stroke-dasharray="1.5 1.2" />
        <circle cx="${cx}" cy="${cy}" r="8" fill="#dcfce7" stroke="#16a34a" stroke-width="0.35" />
        <circle cx="${cx}" cy="${cy}" r="2.2" fill="#16a34a" />
        <text x="${cx}" y="${cy + 22.5}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#15803d" text-anchor="middle">PIR 160°</text>`)}`;

    case 'rj45':
    case 'rj45_cat6a':
    case 'rj45_keystone':
    case 'rj11':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 16}" y="${cy - 16}" width="32" height="32" rx="2" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <rect x="${cx - 8.5}" y="${cy - 7}" width="17" height="14" rx="1.2" fill="#0f172a" />
        <rect x="${cx - 4}" y="${cy - 10}" width="8" height="3.2" fill="#0f172a" />
        <text x="${cx}" y="${cy + 14.2}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="${dimCol}" text-anchor="middle">${meta.shortLabel}</text>`)}`;

    case 'rj45_2':
    case 'rj11_rj45':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 21}" y="${cy - 15}" width="42" height="30" rx="2" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <rect x="${cx - 16.5}" y="${cy - 6.5}" width="13.5" height="12" rx="1" fill="#0f172a" />
        <rect x="${cx - 13}" y="${cy - 9}" width="6.5" height="2.6" fill="#0f172a" />
        <rect x="${cx + 3}" y="${cy - 6.5}" width="13.5" height="12" rx="1" fill="#0f172a" />
        <rect x="${cx + 6.5}" y="${cy - 9}" width="6.5" height="2.6" fill="#0f172a" />
        <text x="${cx}" y="${cy + 13}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="${dimCol}" text-anchor="middle">${meta.shortLabel}</text>`)}`;

    case 'hdmi':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 18}" y="${cy - 14}" width="36" height="28" rx="2" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <polygon points="${cx - 11},${cy - 4.5} ${cx + 11},${cy - 4.5} ${cx + 11},${cy + 1} ${cx + 8},${cy + 4.5} ${cx - 8},${cy + 4.5} ${cx - 11},${cy + 1}" fill="#0f172a" stroke="#94a3b8" stroke-width="0.45" />
        <rect x="${cx - 7.5}" y="${cy - 1.2}" width="15" height="1.8" fill="#d97706" />
        <text x="${cx}" y="${cy + 12}" font-family="Arial, sans-serif" font-size="3.4" font-weight="700" fill="${dimCol}" text-anchor="middle">HDMI</text>`)}`;

    case 'audio_speaker':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 19}" y="${cy - 15}" width="38" height="30" rx="2" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <circle cx="${cx - 8.5}" cy="${cy - 1}" r="6.2" fill="#dc2626" stroke="#7f1d1d" stroke-width="0.5" />
        <circle cx="${cx - 8.5}" cy="${cy - 1}" r="2.6" fill="#f59e0b" />
        <circle cx="${cx + 8.5}" cy="${cy - 1}" r="6.2" fill="#1e293b" stroke="#0f172a" stroke-width="0.5" />
        <circle cx="${cx + 8.5}" cy="${cy - 1}" r="2.6" fill="#f59e0b" />
        <text x="${cx - 8.5}" y="${cy + 11}" font-family="Arial, sans-serif" font-size="4" font-weight="700" fill="#dc2626" text-anchor="middle">+</text>
        <text x="${cx + 8.5}" y="${cy + 11}" font-family="Arial, sans-serif" font-size="4" font-weight="700" fill="#0f172a" text-anchor="middle">−</text>`)}`;

    case 'mic':
      return `${frameBox}${wrapScale(`
        <circle cx="${cx}" cy="${cy}" r="14" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.4" />
        <circle cx="${cx}" cy="${cy}" r="8.5" fill="#0f172a" />
        <circle cx="${cx - 3}" cy="${cy - 1}" r="1.2" fill="#e2e8f0" />
        <circle cx="${cx + 3}" cy="${cy - 1}" r="1.2" fill="#e2e8f0" />
        <circle cx="${cx}" cy="${cy + 3}" r="1.2" fill="#e2e8f0" />
        <text x="${cx}" y="${cy + 19}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="${dimCol}" text-anchor="middle">XLR / MIC</text>`)}`;

    case 'socket_fo':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 16}" y="${cy - 14}" width="32" height="28" rx="2" fill="${recessFill}" stroke="#06b6d4" stroke-width="0.45" />
        <rect x="${cx - 8}" y="${cy - 5}" width="7" height="10" rx="1" fill="#06b6d4" />
        <rect x="${cx + 1}" y="${cy - 5}" width="7" height="10" rx="1" fill="#06b6d4" />
        <text x="${cx}" y="${cy + 11.5}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#0e7490" text-anchor="middle">SC/LC FO</text>`)}`;

    case 'wifi_ap':
    case 'radio_fm':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 21}" y="${cy - 21}" width="42" height="42" rx="3" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <path d="M ${cx - 10} ${cy - 2} A 13 13 0 0 1 ${cx + 10} ${cy - 2}" fill="none" stroke="#2563eb" stroke-width="1.1" />
        <path d="M ${cx - 6} ${cy + 2} A 8 8 0 0 1 ${cx + 6} ${cy + 2}" fill="none" stroke="#2563eb" stroke-width="1.1" />
        <circle cx="${cx}" cy="${cy + 6}" r="1.8" fill="#2563eb" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="${dimCol}" text-anchor="middle">${meta.shortLabel}</text>`)}`;

    case 'tv':
      return `${frameBox}${wrapScale(`
        <circle cx="${cx}" cy="${cy - 2}" r="14" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <circle cx="${cx}" cy="${cy - 2}" r="6.5" fill="#cbd5e1" stroke="#475569" stroke-width="0.45" />
        <circle cx="${cx}" cy="${cy - 2}" r="3.4" fill="#0f172a" />
        <circle cx="${cx}" cy="${cy - 2}" r="1.1" fill="#eab308" />
        <text x="${cx}" y="${cy + 17}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="${dimCol}" text-anchor="middle">TV (F)</text>`)}`;

    case 'tv_fm':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 21}" y="${cy - 14}" width="42" height="28" rx="2.5" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <circle cx="${cx - 10}" cy="${cy - 2}" r="6" fill="#cbd5e1" stroke="#475569" stroke-width="0.45" />
        <circle cx="${cx - 10}" cy="${cy - 2}" r="2.8" fill="#0f172a" />
        <circle cx="${cx + 10}" cy="${cy - 2}" r="6" fill="#cbd5e1" stroke="#475569" stroke-width="0.45" />
        <circle cx="${cx + 10}" cy="${cy - 2}" r="2.8" fill="#0f172a" />
        <text x="${cx - 10}" y="${cy + 10.5}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="${dimCol}" text-anchor="middle">TV</text>
        <text x="${cx + 10}" y="${cy + 10.5}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="${dimCol}" text-anchor="middle">FM</text>`)}`;

    case 'tv_sat':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 21}" y="${cy - 14}" width="42" height="28" rx="2.5" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <circle cx="${cx - 10}" cy="${cy - 2}" r="6" fill="#cbd5e1" stroke="#475569" stroke-width="0.45" />
        <circle cx="${cx - 10}" cy="${cy - 2}" r="2.8" fill="#0f172a" />
        <polygon points="${cx + 10},${cy - 8.5} ${cx + 15.5},${cy - 5} ${cx + 15.5},${cy + 1} ${cx + 10},${cy + 4.5} ${cx + 4.5},${cy + 1} ${cx + 4.5},${cy - 5}" fill="#eab308" stroke="#78350f" stroke-width="0.4" />
        <circle cx="${cx + 10}" cy="${cy - 2}" r="2.2" fill="#0f172a" />
        <text x="${cx - 10}" y="${cy + 10.5}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="${dimCol}" text-anchor="middle">TV</text>
        <text x="${cx + 10}" y="${cy + 10.5}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="${dimCol}" text-anchor="middle">SAT</text>`)}`;

    case 'tv_fm_sat':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 21}" y="${cy - 19}" width="42" height="38" rx="2.5" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <circle cx="${cx - 10}" cy="${cy - 8}" r="5.5" fill="#cbd5e1" stroke="#475569" stroke-width="0.4" />
        <circle cx="${cx - 10}" cy="${cy - 8}" r="2.4" fill="#0f172a" />
        <circle cx="${cx + 10}" cy="${cy - 8}" r="5.5" fill="#cbd5e1" stroke="#475569" stroke-width="0.4" />
        <circle cx="${cx + 10}" cy="${cy - 8}" r="2.4" fill="#0f172a" />
        <polygon points="${cx},${cy + 1} ${cx + 5.2},${cy + 4} ${cx + 5.2},${cy + 10} ${cx},${cy + 13} ${cx - 5.2},${cy + 10} ${cx - 5.2},${cy + 4}" fill="#eab308" stroke="#78350f" stroke-width="0.4" />
        <circle cx="${cx}" cy="${cy + 7}" r="2" fill="#0f172a" />
        <text x="${cx}" y="${cy + 17.5}" font-family="Arial, sans-serif" font-size="2.8" font-weight="700" fill="${dimCol}" text-anchor="middle">TV · FM · SAT</text>`)}`;

    case 'combo_tv_lan':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 22}" y="${cy - 16}" width="44" height="32" rx="2.2" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <circle cx="${cx - 10.5}" cy="${cy - 2}" r="6.2" fill="#cbd5e1" stroke="#475569" stroke-width="0.45" />
        <circle cx="${cx - 10.5}" cy="${cy - 2}" r="2.6" fill="#0f172a" />
        <rect x="${cx + 3}" y="${cy - 8}" width="13.5" height="12" rx="1" fill="#0f172a" />
        <rect x="${cx + 6.5}" y="${cy - 10.5}" width="6.5" height="2.6" fill="#0f172a" />
        <text x="${cx - 10.5}" y="${cy + 12}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="#0d9488" text-anchor="middle">TV</text>
        <text x="${cx + 9.8}" y="${cy + 12}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="#059669" text-anchor="middle">LAN</text>`)}`;

    case 'combo_usb_lan':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 22}" y="${cy - 16}" width="44" height="32" rx="2.2" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <rect x="${cx - 16.5}" y="${cy - 9}" width="12" height="4.5" rx="0.8" fill="#0f172a" />
        <rect x="${cx - 14.5}" y="${cy - 7.8}" width="8" height="1.8" fill="#0ea5e9" />
        <rect x="${cx - 15}" y="${cy - 1}" width="9" height="3.6" rx="1.6" fill="#0f172a" />
        <rect x="${cx + 3}" y="${cy - 8}" width="13.5" height="12" rx="1" fill="#0f172a" />
        <rect x="${cx + 6.5}" y="${cy - 10.5}" width="6.5" height="2.6" fill="#0f172a" />
        <text x="${cx - 10.5}" y="${cy + 12}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="#0ea5e9" text-anchor="middle">USB</text>
        <text x="${cx + 9.8}" y="${cy + 12}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="#059669" text-anchor="middle">LAN</text>`)}`;

    case 'combo_hdmi_usb':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 22}" y="${cy - 16}" width="44" height="32" rx="2.2" fill="${recessFill}" stroke="${lineCol}" stroke-width="0.35" />
        <polygon points="${cx - 18},${cy - 5} ${cx - 2},${cy - 5} ${cx - 2},${cy} ${cx - 4.5},${cy + 3.5} ${cx - 15.5},${cy + 3.5} ${cx - 18},${cy}" fill="#0f172a" stroke="#94a3b8" stroke-width="0.4" />
        <rect x="${cx - 15}" y="${cy - 2}" width="10" height="1.5" fill="#d97706" />
        <rect x="${cx + 4}" y="${cy - 7}" width="13" height="5" rx="1" fill="#0f172a" />
        <rect x="${cx + 6.5}" y="${cy - 5.5}" width="8" height="2" fill="#0ea5e9" />
        <rect x="${cx + 5.5}" y="${cy + 0.5}" width="10" height="3.6" rx="1.7" fill="#0f172a" />
        <text x="${cx - 10}" y="${cy + 12}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="${dimCol}" text-anchor="middle">HDMI</text>
        <text x="${cx + 10.5}" y="${cy + 12}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="#0ea5e9" text-anchor="middle">USB</text>`)}`;

    case 'buzzer':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 21}" y="${cy - 21}" width="42" height="42" rx="2.5" fill="${recessFill}" stroke="#eab308" stroke-width="0.45" />
        <circle cx="${cx}" cy="${cy - 2}" r="12" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.4" />
        <circle cx="${cx}" cy="${cy - 2}" r="8" fill="none" stroke="${dimCol}" stroke-width="0.5" stroke-dasharray="2 1.2" />
        <circle cx="${cx}" cy="${cy - 2}" r="4" fill="none" stroke="#eab308" stroke-width="0.6" />
        <circle cx="${cx}" cy="${cy - 2}" r="1.5" fill="#eab308" />
        <text x="${cx}" y="${cy + 16}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#b45309" text-anchor="middle">ЗУММЕР</text>`)}`;

    case 'night_light':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 21}" y="${cy - 21}" width="42" height="42" rx="2.5" fill="${recessFill}" stroke="#f59e0b" stroke-width="0.45" />
        <rect x="${cx - 16}" y="${cy - 8}" width="32" height="12" rx="2" fill="#fef3c7" stroke="#f59e0b" stroke-width="0.5" />
        <circle cx="${cx}" cy="${cy - 15}" r="1.6" fill="#334155" />
        <text x="${cx}" y="${cy + 14}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#d97706" text-anchor="middle">НОЧНИК LED</text>`)}`;

    case 'special':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 21}" y="${cy - 21}" width="42" height="42" rx="2.5" fill="${recessFill}" stroke="${meta.accentHex}" stroke-width="0.45" />
        <circle cx="${cx}" cy="${cy - 3}" r="8" fill="${insertHex}" stroke="${meta.accentHex}" stroke-width="0.5" />
        <line x1="${cx - 4}" y1="${cy - 3}" x2="${cx + 4}" y2="${cy - 3}" stroke="${meta.accentHex}" stroke-width="0.6" />
        <line x1="${cx}" y1="${cy - 7}" x2="${cx}" y2="${cy + 1}" stroke="${meta.accentHex}" stroke-width="0.6" />
        <text x="${cx}" y="${cy + 14}" font-family="Arial, sans-serif" font-size="3.3" font-weight="700" fill="${meta.accentHex}" text-anchor="middle">${meta.shortLabel}</text>`)}`;

    case 'cable_outlet':
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24}" y="${cy - 24}" width="48" height="48" rx="2.4" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.35" />
        <path d="M ${cx - 10} ${cy + 16} A 10 8 0 0 1 ${cx + 10} ${cy + 16} Z" fill="#1e293b" stroke="${lineCol}" stroke-width="0.4" />
        <text x="${cx}" y="${cy - 2}" font-family="Arial, sans-serif" font-size="3.5" font-weight="700" fill="${dimCol}" text-anchor="middle">ВЫВОД</text>
        <text x="${cx}" y="${cy + 3}" font-family="Arial, sans-serif" font-size="3.5" font-weight="700" fill="${dimCol}" text-anchor="middle">КАБЕЛЯ</text>`)}`;

    case 'blank':
    default:
      return `${frameBox}${wrapScale(`
        <rect x="${cx - 24.5}" y="${cy - 24.5}" width="49" height="49" rx="2.4" fill="${insertHex}" stroke="${lineCol}" stroke-width="0.3" />`)}`;
  }
}

export function generateFrame2DSvg(state: FrameParametricState): string {
  const series = getFrameSeriesInfo(state.seriesId);
  const metrics = getSeriesGeometryMetrics(series.id);
  const dims = getFrameDimensionsMm(state);
  const W = dims.width;
  const H = dims.height;
  const colorMeta = getFrameColorMeta(state.color);
  const isDark = state.color === 'anthracite';
  const posts = resolveFramePosts(state);
  const connectors = generateFrameConnectors(state);
  const connectorsLayer = buildSvgConnectorsLayer(connectors);

  const backboxesMarkup = posts
    .map((p) => {
      const { cx, cy } = getPostCenter2D(p.postIndex, state);
      const r = +(p.diameterMm / 2).toFixed(2);
      const badgeColor = p.isDeep ? '#c2410c' : '#2563eb';
      return `<g id="backbox_post_${p.postIndex + 1}">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${p.colorHex}" stroke-width="0.45" stroke-dasharray="2.4 1.6" opacity="0.65" />
        ${
          p.hasClampEars
            ? `<circle cx="${cx - r + 1.5}" cy="${cy}" r="1.4" fill="${p.colorHex}" opacity="0.65" />
               <circle cx="${cx + r - 1.5}" cy="${cy}" r="1.4" fill="${p.colorHex}" opacity="0.65" />`
            : ''
        }
        <text x="${cx}" y="${H - 3.6}" font-family="monospace" font-size="3.4" font-weight="700" fill="${badgeColor}" text-anchor="middle">${p.depthMm}мм</text>
      </g>`;
    })
    .join('\n  ');

  const mechanismsMarkup = posts
    .map((p) => {
      const { cx, cy } = getPostCenter2D(p.postIndex, state);
      return `<g id="post_${p.postIndex + 1}_${p.moduleType}">
        ${render2DMechanism(
          p.moduleType,
          cx,
          cy,
          metrics.windowMm,
          colorMeta.insertHex,
          colorMeta.strokeHex,
          isDark
        )}
      </g>`;
    })
    .join('\n  ');

  const topTitleY = 5.4;
  const instMeta = getFrameInstallationMeta(state.installationType);
  const unitSuffix = series.isModularUnits ? 'M' : 'П';
  const plateRx = series.isRoundRetro ? Math.min(W, H) / 2 : series.isFramelessGlass ? 1.5 : 5.5;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" id="RUBIM_EUI_FRAME_1_5P">
  <defs>
    <linearGradient id="RUBIM_EUI_FRAME_1_5P_plate" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${colorMeta.faceHex}" />
      <stop offset="100%" stop-color="${colorMeta.bevelHex}" />
    </linearGradient>
  </defs>
  <g id="layer_backboxes">
    ${backboxesMarkup}
  </g>
  <g id="layer_frame_plate">
    <rect x="0.3" y="0.3" width="${+(W - 0.6).toFixed(2)}" height="${+(H - 0.6).toFixed(2)}" rx="${plateRx}" fill="url(#RUBIM_EUI_FRAME_1_5P_plate)" stroke="${colorMeta.strokeHex}" stroke-width="0.6" />
    <rect x="3.2" y="3.2" width="${+(W - 6.4).toFixed(2)}" height="${+(H - 6.4).toFixed(2)}" rx="${Math.max(1, plateRx - 1.7)}" fill="none" stroke="${colorMeta.strokeHex}" stroke-width="0.28" opacity="0.45" />
    <text x="6" y="${topTitleY}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="${
      isDark ? '#cbd5e1' : '#475569'
    }">${posts.length}${unitSuffix} · ${series.manufacturerName} ${series.name} (${series.systemLabel}) · ${instMeta.shortLabel}</text>
  </g>
  <g id="layer_mechanisms">
    ${mechanismsMarkup}
  </g>
  ${connectorsLayer}
</svg>`;
}

function renderUgoSymbolForPost(mod: FramePostModuleType, cx: number, cy: number): string {
  switch (mod) {
    case 'socket_1':
      return `
        <path d="M ${cx - 6.5} ${cy + 2} A 6.5 6.5 0 0 1 ${cx + 6.5} ${cy + 2}" fill="none" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx - 8}" y1="${cy + 2}" x2="${cx + 8}" y2="${cy + 2}" stroke="#0f172a" stroke-width="0.5" />
        <line x1="${cx - 3}" y1="${cy + 2}" x2="${cx - 3}" y2="${cy + 6}" stroke="#0f172a" stroke-width="0.5" />
        <line x1="${cx + 3}" y1="${cy + 2}" x2="${cx + 3}" y2="${cy + 6}" stroke="#0f172a" stroke-width="0.5" />`;

    case 'socket_2p_pe':
    case 'socket_ip44':
    case 'socket_shutter':
    case 'socket_rcd':
    case 'socket_cover':
    case 'socket_eject':
    case 'socket_timer':
    case 'socket_wifi':
    case 'socket_radio':
    case 'socket_glow':
    case 'socket_smart':
    case 'module_slot':
      return `
        <path d="M ${cx - 6.5} ${cy + 2} A 6.5 6.5 0 0 1 ${cx + 6.5} ${cy + 2}" fill="none" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx - 8}" y1="${cy + 2}" x2="${cx + 8}" y2="${cy + 2}" stroke="#0f172a" stroke-width="0.5" />
        <line x1="${cx}" y1="${cy - 4.5}" x2="${cx}" y2="${cy - 9.5}" stroke="#0f172a" stroke-width="0.55" />
        <line x1="${cx - 2.6}" y1="${cy - 9.5}" x2="${cx + 2.6}" y2="${cy - 9.5}" stroke="#0f172a" stroke-width="0.55" />
        <line x1="${cx - 3}" y1="${cy + 2}" x2="${cx - 3}" y2="${cy + 6}" stroke="#0f172a" stroke-width="0.5" />
        <line x1="${cx + 3}" y1="${cy + 2}" x2="${cx + 3}" y2="${cy + 6}" stroke="#0f172a" stroke-width="0.5" />
        <text x="${cx}" y="${cy + 10.5}" font-family="Arial, sans-serif" font-size="2.8" font-weight="700" fill="#0f172a" text-anchor="middle">${getFrameModuleMeta(mod).ugoCode}</text>`;

    case 'socket_usb':
      return `
        <path d="M ${cx - 6.5} ${cy + 2} A 6.5 6.5 0 0 1 ${cx + 6.5} ${cy + 2}" fill="none" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx - 8}" y1="${cy + 2}" x2="${cx + 8}" y2="${cy + 2}" stroke="#0f172a" stroke-width="0.5" />
        <line x1="${cx}" y1="${cy - 4.5}" x2="${cx}" y2="${cy - 9.5}" stroke="#0f172a" stroke-width="0.55" />
        <text x="${cx}" y="${cy + 7.5}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#0f172a" text-anchor="middle">USB</text>`;

    case 'usb_charger':
    case 'usb_c':
    case 'usb_a_a':
      return `
        <rect x="${cx - 6}" y="${cy - 4}" width="12" height="8" fill="none" stroke="#0f172a" stroke-width="0.55" />
        <text x="${cx}" y="${cy + 1.2}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#0f172a" text-anchor="middle">${getFrameModuleMeta(mod).ugoCode}</text>`;

    case 'switch_1g':
    case 'switch_ip44':
    case 'switch_glow':
    case 'switch_load_ind':
    case 'switch_2pole':
    case 'switch_3pole':
    case 'switch_contactless':
    case 'switch_touch':
    case 'switch_smart':
    case 'switch_bus':
    case 'panel_scene':
      return `
        <circle cx="${cx}" cy="${cy + 2}" r="3.4" fill="none" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx + 2.4}" y1="${cy - 0.4}" x2="${cx + 8}" y2="${cy - 7.5}" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx + 8}" y1="${cy - 7.5}" x2="${cx + 5.5}" y2="${cy - 9.5}" stroke="#0f172a" stroke-width="0.55" />
        ${mod !== 'switch_1g' ? `<text x="${cx}" y="${cy + 10.5}" font-family="Arial, sans-serif" font-size="2.7" font-weight="700" fill="#0f172a" text-anchor="middle">${getFrameModuleMeta(mod).ugoCode}</text>` : ''}`;

    case 'switch_2g':
      return `
        <circle cx="${cx}" cy="${cy + 2}" r="3.4" fill="none" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx + 2.4}" y1="${cy - 0.4}" x2="${cx + 8}" y2="${cy - 7.5}" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx + 8}" y1="${cy - 7.5}" x2="${cx + 5.5}" y2="${cy - 9.5}" stroke="#0f172a" stroke-width="0.55" />
        <line x1="${cx + 6.3}" y1="${cy - 5.4}" x2="${cx + 3.8}" y2="${cy - 7.4}" stroke="#0f172a" stroke-width="0.55" />`;

    case 'switch_3g':
    case 'switch_4':
      return `
        <circle cx="${cx}" cy="${cy + 2}" r="3.4" fill="none" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx + 2.4}" y1="${cy - 0.4}" x2="${cx + 8.5}" y2="${cy - 8}" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx + 8.5}" y1="${cy - 8}" x2="${cx + 6}" y2="${cy - 9.8}" stroke="#0f172a" stroke-width="0.5" />
        <line x1="${cx + 6.8}" y1="${cy - 6}" x2="${cx + 4.3}" y2="${cy - 7.8}" stroke="#0f172a" stroke-width="0.5" />
        <line x1="${cx + 5.1}" y1="${cy - 4}" x2="${cx + 2.6}" y2="${cy - 5.8}" stroke="#0f172a" stroke-width="0.5" />
        ${mod === 'switch_4' ? `<text x="${cx + 7.5}" y="${cy + 6}" font-family="Arial, sans-serif" font-size="3" font-weight="700" fill="#0f172a">×4</text>` : ''}`;

    case 'switch_pass':
    case 'switch_pass_glow':
    case 'switch_pass_2g':
      return `
        <circle cx="${cx}" cy="${cy + 2}" r="3.4" fill="none" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx + 2.4}" y1="${cy - 0.4}" x2="${cx + 7.8}" y2="${cy - 7.2}" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx - 2.4}" y1="${cy + 4.4}" x2="${cx - 7.8}" y2="${cy + 9.2}" stroke="#0f172a" stroke-width="0.6" />
        ${mod === 'switch_pass_2g' ? `<text x="${cx + 6.5}" y="${cy + 6}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#0f172a">×2</text>` : ''}`;

    case 'switch_cross':
    case 'switch_cross_2g':
      return `
        <circle cx="${cx}" cy="${cy + 1}" r="3.4" fill="none" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx - 7}" y1="${cy - 6}" x2="${cx + 7}" y2="${cy + 8}" stroke="#0f172a" stroke-width="0.55" />
        <line x1="${cx - 7}" y1="${cy + 8}" x2="${cx + 7}" y2="${cy - 6}" stroke="#0f172a" stroke-width="0.55" />
        ${mod === 'switch_cross_2g' ? `<text x="${cx + 7.5}" y="${cy + 6}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#0f172a">×2</text>` : ''}`;

    case 'push_1g':
    case 'push_2g':
    case 'button_bell':
    case 'button_cord':
    case 'button_bell_glow':
      return `
        <circle cx="${cx}" cy="${cy + 1}" r="3.6" fill="none" stroke="#0f172a" stroke-width="0.6" />
        <circle cx="${cx}" cy="${cy + 1}" r="1.4" fill="#0f172a" />
        <polygon points="${cx + 3},${cy - 2} ${cx + 7},${cy - 6} ${cx + 8.5},${cy - 4}" fill="none" stroke="#0f172a" stroke-width="0.45" />
        ${mod === 'push_2g' ? `<text x="${cx + 7}" y="${cy + 6}" font-family="Arial, sans-serif" font-size="3.2" font-weight="700" fill="#0f172a">×2</text>` : ''}`;

    case 'card_switch':
    case 'switch_keycard_delay':
      return `
        <rect x="${cx - 5.5}" y="${cy - 4}" width="11" height="8" fill="none" stroke="#0f172a" stroke-width="0.55" />
        <line x1="${cx - 5.5}" y1="${cy}" x2="${cx + 5.5}" y2="${cy}" stroke="#0f172a" stroke-width="0.5" />`;

    case 'dimmer':
    case 'dimmer_push':
    case 'dimmer_1_10v':
    case 'dimmer_smart':
      return `
        <circle cx="${cx}" cy="${cy}" r="5.2" fill="none" stroke="#0f172a" stroke-width="0.6" />
        <line x1="${cx - 6}" y1="${cy + 6}" x2="${cx + 6}" y2="${cy - 6}" stroke="#0f172a" stroke-width="0.55" />
        <polygon points="${cx + 6},${cy - 6} ${cx + 3.2},${cy - 5.4} ${cx + 5.4},${cy - 3.2}" fill="#0f172a" />`;

    case 'blinds_switch':
      return `
        <rect x="${cx - 6}" y="${cy - 5}" width="12" height="10" fill="none" stroke="#0f172a" stroke-width="0.5" />
        <polygon points="${cx - 2.5},${cy - 3} ${cx - 4.5},${cy + 2} ${cx - 0.5},${cy + 2}" fill="#0f172a" />
        <polygon points="${cx + 2.5},${cy + 3} ${cx + 0.5},${cy - 2} ${cx + 4.5},${cy - 2}" fill="#0f172a" />`;

    case 'thermostat':
    case 'thermostat_smart':
      return `
        <rect x="${cx - 6}" y="${cy - 5}" width="12" height="10" fill="none" stroke="#0f172a" stroke-width="0.55" />
        <text x="${cx}" y="${cy + 1.5}" font-family="Arial, sans-serif" font-size="4.2" font-weight="700" fill="#0f172a" text-anchor="middle">t°</text>`;

    case 'motion_sensor':
      return `
        <circle cx="${cx}" cy="${cy}" r="5.2" fill="none" stroke="#0f172a" stroke-width="0.55" />
        <path d="M ${cx - 3} ${cy - 3} A 4.2 4.2 0 0 1 ${cx + 3} ${cy - 3}" fill="none" stroke="#0f172a" stroke-width="0.5" />
        <text x="${cx}" y="${cy + 2.5}" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#0f172a" text-anchor="middle">ИК</text>`;

    case 'rj45':
    case 'rj45_2':
    case 'rj45_cat6a':
    case 'rj45_keystone':
    case 'rj11':
    case 'rj11_rj45':
      return `
        <polygon points="${cx - 6},${cy + 4} ${cx + 6},${cy + 4} ${cx},${cy - 6}" fill="none" stroke="#0f172a" stroke-width="0.55" />
        <text x="${cx}" y="${cy + 8.5}" font-family="Arial, sans-serif" font-size="3.0" font-weight="700" fill="#0f172a" text-anchor="middle">${getFrameModuleMeta(mod).ugoCode}</text>`;

    case 'tv':
    case 'tv_fm':
    case 'tv_sat':
    case 'tv_fm_sat':
      return `
        <polygon points="${cx - 6},${cy + 4} ${cx + 6},${cy + 4} ${cx},${cy - 6}" fill="#0f172a" />
        <text x="${cx}" y="${cy + 8.5}" font-family="Arial, sans-serif" font-size="3.0" font-weight="700" fill="#0f172a" text-anchor="middle">${getFrameModuleMeta(mod).ugoCode}</text>`;

    case 'hdmi':
    case 'socket_fo':
    case 'wifi_ap':
    case 'radio_fm':
    case 'fan_ctrl':
    case 'timer':
    case 'buzzer':
    case 'night_light':
    case 'special':
      return `
        <rect x="${cx - 6.5}" y="${cy - 4}" width="13" height="8" fill="none" stroke="#0f172a" stroke-width="0.55" />
        <text x="${cx}" y="${cy + 1.2}" font-family="Arial, sans-serif" font-size="3.0" font-weight="700" fill="#0f172a" text-anchor="middle">${getFrameModuleMeta(mod).ugoCode}</text>`;

    case 'audio_speaker':
    case 'mic':
      return `
        <circle cx="${cx - 3}" cy="${cy}" r="2.2" fill="none" stroke="#0f172a" stroke-width="0.5" />
        <circle cx="${cx + 3}" cy="${cy}" r="2.2" fill="#0f172a" />
        <text x="${cx}" y="${cy + 7.5}" font-family="Arial, sans-serif" font-size="3.0" font-weight="700" fill="#0f172a" text-anchor="middle">${getFrameModuleMeta(mod).ugoCode}</text>`;

    case 'combo_tv_lan':
    case 'combo_usb_lan':
    case 'combo_hdmi_usb':
      return `
        <rect x="${cx - 7.5}" y="${cy - 5.5}" width="15" height="11" fill="none" stroke="#0f172a" stroke-width="0.55" />
        <line x1="${cx - 7.5}" y1="${cy}" x2="${cx + 7.5}" y2="${cy}" stroke="#0f172a" stroke-width="0.4" />
        <text x="${cx}" y="${cy - 1.5}" font-family="Arial, sans-serif" font-size="2.7" font-weight="700" fill="#0f172a" text-anchor="middle">1П</text>
        <text x="${cx}" y="${cy + 4.2}" font-family="Arial, sans-serif" font-size="2.8" font-weight="700" fill="#0f172a" text-anchor="middle">${getFrameModuleMeta(mod).ugoCode}</text>`;

    case 'cable_outlet':
      return `
        <circle cx="${cx}" cy="${cy}" r="3.5" fill="none" stroke="#0f172a" stroke-width="0.55" />
        <line x1="${cx}" y1="${cy + 3.5}" x2="${cx}" y2="${cy + 8.5}" stroke="#0f172a" stroke-width="0.6" />`;

    case 'blank':
    default:
      return `
        <rect x="${cx - 5.5}" y="${cy - 5.5}" width="11" height="11" fill="none" stroke="#0f172a" stroke-width="0.45" stroke-dasharray="1.8 1.2" />
        <line x1="${cx - 4}" y1="${cy - 4}" x2="${cx + 4}" y2="${cy + 4}" stroke="#0f172a" stroke-width="0.4" />`;
  }
}

export function generateFrameUgoSvg(state: FrameParametricState): string {
  const series = getFrameSeriesInfo(state.seriesId);
  const posts = resolveFramePosts(state);
  const cellW = 28;
  const padX = 8;
  const W = padX * 2 + posts.length * cellW;
  const H = 50;
  const cy = 22;

  const cells = posts
    .map((p, idx) => {
      const cx = padX + idx * cellW + cellW / 2;
      return `
  <g id="ugo_post_${idx + 1}">
    <rect x="${cx - cellW / 2}" y="6" width="${cellW}" height="32" fill="none" stroke="#0f172a" stroke-width="0.35" stroke-dasharray="2 1.2" />
    ${renderUgoSymbolForPost(p.moduleType, cx, cy)}
    <text x="${cx}" y="11" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#0f172a" text-anchor="middle">${p.moduleMeta.ugoCode}.${idx + 1}</text>
    <text x="${cx}" y="36" font-family="monospace" font-size="3.0" fill="#0f172a" text-anchor="middle">h${p.depthMm}</text>
  </g>`;
    })
    .join('\n');

  const instShort =
    state.installationType === 'solid_wall'
      ? 'БЕТ'
      : state.installationType === 'hollow_wall'
      ? 'ГКЛ'
      : 'НАКЛ';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}" id="RUBIM_EUI_FRAME_UGO">
  <rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" fill="none" stroke="#0f172a" stroke-width="0.4" />
  ${cells}
  <text x="${W / 2}" y="45.5" font-family="Arial, sans-serif" font-size="3.1" font-weight="700" fill="#0f172a" text-anchor="middle">${series.manufacturerName} ${series.name} · ${posts.length}${series.isModularUnits ? 'M' : 'П'} (${instShort}) · ГОСТ 21.614</text>
</svg>`;
}

export function generateFrame3DJson(state: FrameParametricState): Geometry3DSpec {
  const series = getFrameSeriesInfo(state.seriesId);
  const metrics = getSeriesGeometryMetrics(series.id);
  const dims = getFrameDimensionsMm(state);
  const posts = resolveFramePosts(state);
  const connectors = generateFrameConnectors(state);
  const colorMeta = getFrameColorMeta(state.color);
  const maxBoxDepth = posts.reduce((m, p) => Math.max(m, p.depthMm), 45);
  const wallY = maxBoxDepth;

  const nodes: Primitive3DNode[] = [];

  nodes.push({
    type: 'box',
    name: 'Outer_Frame_Plate',
    material: 'frame_face',
    sizeMm: [dims.width, 8.5, dims.height],
    positionMm: [0, wallY + 4.25, 0],
    castShadow: true,
    receiveShadow: true,
  });

  for (const post of posts) {
    const { cx, cy } = getPostCenter2D(post.postIndex, state);
    const x3d = +(cx - dims.width / 2).toFixed(2);
    const z3d = +(cy - dims.height / 2).toFixed(2);
    const boxD = post.depthMm;
    const boxCenterY = +(wallY - boxD / 2).toFixed(2);
    const boxMat =
      state.installationType === 'surface'
        ? 'backbox_surface'
        : state.installationType === 'solid_wall'
        ? post.isDeep
          ? 'backbox_solid_deep'
          : 'backbox_solid_std'
        : post.isDeep
        ? 'backbox_hollow_deep'
        : 'backbox_hollow_std';

    if (post.isSurfaceBox) {
      nodes.push({
        type: 'box',
        name: `Surface_Box_P${post.postIndex + 1}`,
        material: boxMat,
        sizeMm: [76, boxD, 76],
        positionMm: [x3d, boxCenterY, z3d],
        castShadow: true,
        receiveShadow: true,
      });
    } else {
      nodes.push({
        type: 'cylinder',
        name: `Backbox_P${post.postIndex + 1}_${boxD}mm`,
        material: boxMat,
        radiusTopMm: metrics.boxDiameterMm / 2 - 0.5,
        radiusBottomMm: metrics.boxDiameterMm / 2 - 1,
        heightMm: boxD,
        radialSegments: 28,
        positionMm: [x3d, boxCenterY, z3d],
        castShadow: true,
        receiveShadow: true,
      });
      nodes.push({
        type: 'cylinder',
        name: `Backbox_Flange_P${post.postIndex + 1}`,
        material: boxMat,
        radiusTopMm: metrics.boxDiameterMm / 2 + 1.5,
        radiusBottomMm: metrics.boxDiameterMm / 2 + 1.5,
        heightMm: 2.2,
        radialSegments: 28,
        positionMm: [x3d, wallY - 1.1, z3d],
      });
      if (post.hasClampEars) {
        nodes.push({
          type: 'box',
          name: `Clamp_Ear_L_P${post.postIndex + 1}`,
          material: 'dark_metal',
          sizeMm: [5, 8, 12],
          positionMm: [x3d - 34.5, wallY - 14, z3d],
        });
        nodes.push({
          type: 'box',
          name: `Clamp_Ear_R_P${post.postIndex + 1}`,
          material: 'dark_metal',
          sizeMm: [5, 8, 12],
          positionMm: [x3d + 34.5, wallY - 14, z3d],
        });
      }
    }

    const win = metrics.windowMm;
    nodes.push({
      type: 'box',
      name: `Mechanism_Insert_P${post.postIndex + 1}`,
      material: 'mechanism_face',
      sizeMm: [win, 3.2, win],
      positionMm: [x3d, wallY + 9.2, z3d],
      castShadow: true,
      receiveShadow: true,
    });

    const m = post.moduleType;
    const pn = post.postIndex + 1;
    if (m.startsWith('socket_') && m !== 'socket_fo') {
      const zOff = m === 'socket_usb' || m === 'socket_timer' || m === 'socket_wifi' || m === 'socket_radio' || m === 'socket_rcd' ? -3.5 : 0;
      const rWell = m === 'socket_usb' || m === 'socket_rcd' ? Math.min(18.5, win * 0.34) : Math.min(21, win * 0.38);

      if (m === 'module_slot') {
        nodes.push({
          type: 'box',
          name: `Adapter45_Bezel_P${pn}`,
          material: 'accent_teal',
          sizeMm: [win * 0.9, 2.2, win * 0.9],
          positionMm: [x3d, wallY + 10.6, z3d],
        });
      }

      nodes.push({
        type: 'cylinder',
        name: `Socket_Cup_P${pn}`,
        material: 'bevel',
        radiusTopMm: rWell,
        radiusBottomMm: rWell,
        heightMm: 2.6,
        radialSegments: 28,
        positionMm: [x3d, wallY + 10.6, z3d + zOff],
      });
      nodes.push({
        type: 'cylinder',
        name: `Socket_Inner_P${pn}`,
        material: 'mechanism_face',
        radiusTopMm: rWell - 2.4,
        radiusBottomMm: rWell - 2.4,
        heightMm: 0.9,
        radialSegments: 24,
        positionMm: [x3d, wallY + 11.7, z3d + zOff],
      });
      for (const pinSide of [-1, 1]) {
        nodes.push({
          type: 'cylinder',
          name: `Socket_PinHole_${pinSide < 0 ? 'L' : 'R'}_P${pn}`,
          material: m === 'socket_shutter' ? 'dark_metal' : 'lcd_dark',
          radiusTopMm: 2.3,
          radiusBottomMm: 2.3,
          heightMm: 1.4,
          radialSegments: 14,
          positionMm: [x3d + pinSide * 9.5, wallY + 11.9, z3d + zOff],
        });
      }

      if (m !== 'socket_1') {
        for (const gz of [-1, 1]) {
          nodes.push({
            type: 'box',
            name: `Ground_Clip_${gz < 0 ? 'Top' : 'Bot'}_P${pn}`,
            material: 'brass',
            sizeMm: [3, 2.6, 4.2],
            positionMm: [x3d, wallY + 11.9, z3d + zOff + gz * (rWell - 1.8)],
          });
        }
      }

      if (m === 'socket_usb') {
        nodes.push({
          type: 'box',
          name: `Socket_USB_A_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [11, 1.8, 4.4],
          positionMm: [x3d - 8, wallY + 10.9, z3d + 18.5],
        });
        nodes.push({
          type: 'box',
          name: `Socket_USB_C_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [8.5, 1.8, 3.4],
          positionMm: [x3d + 8, wallY + 10.9, z3d + 18.5],
        });
      } else if (m === 'socket_ip44' || m === 'socket_cover') {
        nodes.push({
          type: 'cylinder',
          name: `Lid_Hinge_P${pn}`,
          material: m === 'socket_ip44' ? 'accent_blue' : 'steel',
          radiusTopMm: 2.2,
          radiusBottomMm: 2.2,
          heightMm: 28,
          radialSegments: 12,
          rotationDeg: [0, 0, 90],
          positionMm: [x3d, wallY + 12.6, z3d - 23.5],
        });
        nodes.push({
          type: 'box',
          name: `Socket_Lid_P${pn}`,
          material: 'mechanism_face',
          sizeMm: [49.5, 2.4, 49.5],
          positionMm: [x3d, wallY + 14.8, z3d + 0.5],
          rotationDeg: [-10, 0, 0],
        });
      } else if (m === 'socket_rcd') {
        nodes.push({
          type: 'box',
          name: `SPD_Test_Btn_P${pn}`,
          material: 'accent_teal',
          sizeMm: [10, 2.6, 5],
          positionMm: [x3d - 6, wallY + 11.4, z3d + 18.5],
        });
        nodes.push({
          type: 'box',
          name: `SPD_Status_Led_P${pn}`,
          material: 'accent_green',
          sizeMm: [5, 2.2, 3],
          positionMm: [x3d + 9, wallY + 11.3, z3d + 18.5],
        });
      } else if (m === 'socket_eject') {
        nodes.push({
          type: 'cylinder',
          name: `Eject_Collar_P${pn}`,
          material: 'accent_blue',
          radiusTopMm: rWell + 1.5,
          radiusBottomMm: rWell + 1.5,
          heightMm: 1.4,
          radialSegments: 28,
          positionMm: [x3d, wallY + 11.5, z3d],
        });
      } else if (m === 'socket_timer' || m === 'socket_wifi' || m === 'socket_radio') {
        nodes.push({
          type: 'box',
          name: `Socket_Module_Screen_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [28, 2.2, 7.5],
          positionMm: [x3d, wallY + 11.3, z3d + 18],
        });
        nodes.push({
          type: 'box',
          name: `Socket_Module_Led_P${pn}`,
          material: m === 'socket_wifi' ? 'accent_blue' : m === 'socket_radio' ? 'accent_amber' : 'accent_green',
          sizeMm: [5, 2.4, 2.5],
          positionMm: [x3d + 10, wallY + 11.6, z3d + 18],
        });
      } else if (m === 'socket_glow') {
        nodes.push({
          type: 'cylinder',
          name: `Socket_Glow_Ring_P${pn}`,
          material: 'accent_amber',
          radiusTopMm: rWell + 1.2,
          radiusBottomMm: rWell + 1.2,
          heightMm: 1.2,
          radialSegments: 28,
          positionMm: [x3d, wallY + 11.2, z3d],
        });
      } else if (m === 'socket_smart') {
        nodes.push({
          type: 'cylinder',
          name: `Socket_Smart_Ring_P${pn}`,
          material: 'accent_violet',
          radiusTopMm: rWell + 1.2,
          radiusBottomMm: rWell + 1.2,
          heightMm: 1.2,
          radialSegments: 28,
          positionMm: [x3d, wallY + 11.2, z3d],
        });
      }
    } else if (m === 'usb_c' || m === 'usb_charger' || m === 'usb_a_a') {
      nodes.push({
        type: 'box',
        name: `USB_Bezel_P${pn}`,
        material: 'bevel',
        sizeMm: [34, 2.4, 32],
        positionMm: [x3d, wallY + 10.6, z3d],
      });
      if (m === 'usb_c') {
        nodes.push({
          type: 'box',
          name: `USB_C_Slot_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [14, 2.2, 4.8],
          positionMm: [x3d, wallY + 11.4, z3d],
        });
      } else if (m === 'usb_a_a') {
        nodes.push({
          type: 'box',
          name: `USB_A1_Slot_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [16, 2.2, 5.2],
          positionMm: [x3d, wallY + 11.4, z3d - 5.5],
        });
        nodes.push({
          type: 'box',
          name: `USB_A2_Slot_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [16, 2.2, 5.2],
          positionMm: [x3d, wallY + 11.4, z3d + 5.5],
        });
      } else {
        nodes.push({
          type: 'box',
          name: `USB_A_Slot_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [16, 2.2, 5.5],
          positionMm: [x3d, wallY + 11.4, z3d - 5.5],
        });
        nodes.push({
          type: 'box',
          name: `USB_A_Tongue_P${pn}`,
          material: 'accent_blue',
          sizeMm: [11, 2.3, 2],
          positionMm: [x3d, wallY + 11.5, z3d - 5.5],
        });
        nodes.push({
          type: 'box',
          name: `USB_C_Slot_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [12, 2.2, 4.2],
          positionMm: [x3d, wallY + 11.4, z3d + 6],
        });
      }
      nodes.push({
        type: 'box',
        name: `USB_PD_Led_P${pn}`,
        material: 'accent_green',
        sizeMm: [3, 2.2, 3],
        positionMm: [x3d, wallY + 11.5, z3d - 12],
      });
    } else if (m === 'dimmer' || m === 'dimmer_1_10v' || m === 'fan_ctrl') {
      nodes.push({
        type: 'cylinder',
        name: `Dimmer_Ring_P${pn}`,
        material: 'bevel',
        radiusTopMm: 19.5,
        radiusBottomMm: 19.5,
        heightMm: 2.6,
        radialSegments: 28,
        positionMm: [x3d, wallY + 10.6, z3d],
      });
      nodes.push({
        type: 'cylinder',
        name: `Dimmer_Knob_P${pn}`,
        material: 'mechanism_face',
        radiusTopMm: 14.5,
        radiusBottomMm: 16,
        heightMm: 9,
        radialSegments: 28,
        positionMm: [x3d, wallY + 14.2, z3d],
      });
      nodes.push({
        type: 'box',
        name: `Dimmer_Pointer_P${pn}`,
        material: m === 'fan_ctrl' ? 'accent_teal' : 'accent_violet',
        sizeMm: [2, 1.4, 9],
        positionMm: [x3d + 4.5, wallY + 18.8, z3d - 4.5],
        rotationDeg: [0, -45, 0],
      });
    } else if (m === 'thermostat' || m === 'thermostat_smart' || m === 'timer') {
      nodes.push({
        type: 'box',
        name: `Control_Body_P${pn}`,
        material: 'mechanism_face',
        sizeMm: [win * 0.9, 5.2, win * 0.9],
        positionMm: [x3d, wallY + 11.4, z3d],
      });
      nodes.push({
        type: 'box',
        name: `Control_LCD_P${pn}`,
        material: 'lcd_dark',
        sizeMm: [36, 1.8, 22],
        positionMm: [x3d, wallY + 14.2, z3d - 6.5],
      });
      for (const bx of [-11.5, 0, 11.5]) {
        nodes.push({
          type: 'box',
          name: `Control_Btn_${bx}_P${pn}`,
          material: bx === 0 ? 'accent_green' : 'bevel',
          sizeMm: [9, 1.8, 7.5],
          positionMm: [x3d + bx, wallY + 14.1, z3d + 12],
        });
      }
    } else if (m === 'motion_sensor') {
      nodes.push({
        type: 'cylinder',
        name: `Sensor_Collar_P${pn}`,
        material: 'bevel',
        radiusTopMm: 19.5,
        radiusBottomMm: 21,
        heightMm: 3.4,
        radialSegments: 24,
        positionMm: [x3d, wallY + 11.0, z3d],
      });
      nodes.push({
        type: 'cylinder',
        name: `Sensor_Lens_P${pn}`,
        material: 'mechanism_face',
        radiusTopMm: 11.5,
        radiusBottomMm: 16,
        heightMm: 7.5,
        radialSegments: 24,
        positionMm: [x3d, wallY + 14.5, z3d],
      });
      nodes.push({
        type: 'cylinder',
        name: `Sensor_PIR_LED_P${pn}`,
        material: 'accent_green',
        radiusTopMm: 2.2,
        radiusBottomMm: 2.2,
        heightMm: 1.4,
        radialSegments: 12,
        positionMm: [x3d, wallY + 18.2, z3d],
      });
    } else if (m === 'audio_speaker' || m === 'mic') {
      if (m === 'mic') {
        nodes.push({
          type: 'cylinder',
          name: `XLR_Collar_P${pn}`,
          material: 'bevel',
          radiusTopMm: 14,
          radiusBottomMm: 14,
          heightMm: 3.2,
          radialSegments: 24,
          positionMm: [x3d, wallY + 11.2, z3d],
        });
        nodes.push({
          type: 'cylinder',
          name: `XLR_Core_P${pn}`,
          material: 'lcd_dark',
          radiusTopMm: 9,
          radiusBottomMm: 9,
          heightMm: 2.2,
          radialSegments: 20,
          positionMm: [x3d, wallY + 12.2, z3d],
        });
      } else {
        nodes.push({
          type: 'cylinder',
          name: `Audio_Pos_P${pn}`,
          material: 'accent_red',
          radiusTopMm: 5.5,
          radiusBottomMm: 6.2,
          heightMm: 8.5,
          radialSegments: 16,
          positionMm: [x3d - 8.5, wallY + 13.5, z3d],
        });
        nodes.push({
          type: 'cylinder',
          name: `Audio_Neg_P${pn}`,
          material: 'dark_metal',
          radiusTopMm: 5.5,
          radiusBottomMm: 6.2,
          heightMm: 8.5,
          radialSegments: 16,
          positionMm: [x3d + 8.5, wallY + 13.5, z3d],
        });
      }
    } else if (m === 'card_switch' || m === 'switch_keycard_delay') {
      nodes.push({
        type: 'box',
        name: `Card_Pocket_P${pn}`,
        material: 'bevel',
        sizeMm: [42, 4.2, 38],
        positionMm: [x3d, wallY + 10.6, z3d + 3],
      });
      nodes.push({
        type: 'box',
        name: `Keycard_P${pn}`,
        material: 'card_ivory',
        sizeMm: [32, 1.4, 40],
        positionMm: [x3d, wallY + 13.4, z3d - 3.5],
        rotationDeg: [-8, 0, 0],
      });
      nodes.push({
        type: 'box',
        name: `Card_Led_P${pn}`,
        material: m === 'switch_keycard_delay' ? 'accent_red' : 'accent_amber',
        sizeMm: [6, 1.6, 2],
        positionMm: [x3d, wallY + 12.8, z3d + 16],
      });
    } else if (
      m === 'switch_touch' ||
      m === 'switch_smart' ||
      m === 'switch_contactless' ||
      m === 'dimmer_smart'
    ) {
      nodes.push({
        type: 'box',
        name: `Glass_Touch_Plate_P${pn}`,
        material: 'mechanism_face',
        sizeMm: [win * 0.92, 3.6, win * 0.92],
        positionMm: [x3d, wallY + 11.2, z3d],
      });
      nodes.push({
        type: 'cylinder',
        name: `Touch_Glow_Ring_P${pn}`,
        material: 'accent_violet',
        radiusTopMm: 8.5,
        radiusBottomMm: 8.5,
        heightMm: 1.2,
        radialSegments: 24,
        positionMm: [x3d, wallY + 12.9, z3d],
      });
    } else if (m === 'switch_bus' || m === 'panel_scene') {
      for (const rz of [-12.5, 12.5]) {
        for (const rx of [-12.5, 12.5]) {
          nodes.push({
            type: 'box',
            name: `Scene_Key_${rx}_${rz}_P${pn}`,
            material: 'mechanism_face',
            sizeMm: [22, 4.2, 22],
            positionMm: [x3d + rx, wallY + 11.5, z3d + rz],
          });
        }
      }
      nodes.push({
        type: 'box',
        name: `Scene_Bus_Led_P${pn}`,
        material: 'accent_green',
        sizeMm: [4, 1.6, 4],
        positionMm: [x3d, wallY + 13.4, z3d],
      });
    } else if (m === 'switch_3g' || m === 'switch_4') {
      const xs = m === 'switch_4' ? [-18, -6, 6, 18] : [-16.2, 0, 16.2];
      const wKey = m === 'switch_4' ? 10.5 : 15;
      xs.forEach((dx, idx) => {
        nodes.push({
          type: 'box',
          name: `Rocker_Multi_${idx + 1}_P${pn}`,
          material: 'mechanism_face',
          sizeMm: [wKey, 4.5, win * 0.85],
          positionMm: [x3d + dx, wallY + 11.5, z3d],
          rotationDeg: [idx % 2 === 1 ? -5 : 5, 0, 0],
        });
      });
    } else if (
      m === 'switch_2g' ||
      m === 'switch_pass_2g' ||
      m === 'switch_cross_2g' ||
      m === 'push_2g' ||
      m === 'blinds_switch'
    ) {
      nodes.push({
        type: 'box',
        name: `Rocker_Left_P${pn}`,
        material: 'mechanism_face',
        sizeMm: [win * 0.43, 4.5, win * 0.86],
        positionMm: [x3d - win * 0.23, wallY + 11.5, z3d],
        rotationDeg: [5, 0, 0],
      });
      nodes.push({
        type: 'box',
        name: `Rocker_Right_P${pn}`,
        material: 'mechanism_face',
        sizeMm: [win * 0.43, 4.5, win * 0.86],
        positionMm: [x3d + win * 0.23, wallY + 11.5, z3d],
        rotationDeg: [-5, 0, 0],
      });
      if (m === 'blinds_switch') {
        nodes.push({
          type: 'box',
          name: `Blinds_Mark_L_P${pn}`,
          material: 'accent_violet',
          sizeMm: [5, 1.2, 4],
          positionMm: [x3d - win * 0.23, wallY + 13.8, z3d],
        });
        nodes.push({
          type: 'box',
          name: `Blinds_Mark_R_P${pn}`,
          material: 'accent_blue',
          sizeMm: [5, 1.2, 4],
          positionMm: [x3d + win * 0.23, wallY + 13.8, z3d],
        });
      }
    } else if (post.isSwitch) {
      nodes.push({
        type: 'box',
        name: `Rocker_P${pn}`,
        material: 'mechanism_face',
        sizeMm: [win * 0.86, 4.5, win * 0.86],
        positionMm: [x3d, wallY + 11.5, z3d],
        rotationDeg: [m.startsWith('push') || m === 'dimmer_push' ? 1 : 6, 0, 0],
      });
      if (m === 'switch_ip44') {
        nodes.push({
          type: 'cylinder',
          name: `Switch_IP44_Hinge_P${pn}`,
          material: 'accent_blue',
          radiusTopMm: 2,
          radiusBottomMm: 2,
          heightMm: 26,
          radialSegments: 12,
          rotationDeg: [0, 0, 90],
          positionMm: [x3d, wallY + 13.5, z3d - 22],
        });
      }
      if (
        m === 'switch_glow' ||
        m === 'switch_load_ind' ||
        m === 'switch_pass_glow' ||
        m === 'button_bell_glow' ||
        m === 'switch_2pole' ||
        m === 'switch_3pole' ||
        m === 'dimmer_push'
      ) {
        nodes.push({
          type: 'box',
          name: `Switch_Indicator_P${pn}`,
          material:
            m === 'switch_load_ind' || m === 'switch_2pole' || m === 'switch_3pole'
              ? 'accent_red'
              : m === 'dimmer_push'
              ? 'accent_violet'
              : 'accent_amber',
          sizeMm: [8, 1.4, 2.5],
          positionMm: [x3d, wallY + 13.7, z3d - 14],
        });
      }
      if (m === 'button_cord') {
        nodes.push({
          type: 'cylinder',
          name: `Cord_Pull_Line_P${pn}`,
          material: 'accent_amber',
          radiusTopMm: 1.1,
          radiusBottomMm: 1.1,
          heightMm: 28,
          radialSegments: 10,
          rotationDeg: [90, 0, 0],
          positionMm: [x3d, wallY + 11.5, z3d + 30],
        });
        nodes.push({
          type: 'cylinder',
          name: `Cord_Weight_P${pn}`,
          material: 'mechanism_face',
          radiusTopMm: 3.2,
          radiusBottomMm: 4.2,
          heightMm: 8,
          radialSegments: 14,
          rotationDeg: [90, 0, 0],
          positionMm: [x3d, wallY + 11.5, z3d + 44],
        });
      }
    } else if (m === 'tv' || m === 'tv_fm' || m === 'tv_sat' || m === 'tv_fm_sat') {
      nodes.push({
        type: 'box',
        name: `TV_Bezel_P${pn}`,
        material: 'bevel',
        sizeMm: [40, 2.4, 34],
        positionMm: [x3d, wallY + 10.6, z3d],
      });
      if (m === 'tv') {
        nodes.push({
          type: 'cylinder',
          name: `TV_Coax_P${pn}`,
          material: 'steel',
          radiusTopMm: 5.5,
          radiusBottomMm: 5.5,
          heightMm: 8,
          radialSegments: 20,
          positionMm: [x3d, wallY + 13.8, z3d],
        });
      } else if (m === 'tv_fm' || m === 'tv_sat') {
        nodes.push({
          type: 'cylinder',
          name: `TV_Coax_Left_P${pn}`,
          material: 'steel',
          radiusTopMm: 5.2,
          radiusBottomMm: 5.2,
          heightMm: 8,
          radialSegments: 20,
          positionMm: [x3d - 10, wallY + 13.8, z3d],
        });
        nodes.push({
          type: 'cylinder',
          name: m === 'tv_sat' ? `SAT_F_Collar_P${pn}` : `FM_Coax_Right_P${pn}`,
          material: m === 'tv_sat' ? 'brass' : 'steel',
          radiusTopMm: 5.2,
          radiusBottomMm: 5.2,
          heightMm: 8.5,
          radialSegments: m === 'tv_sat' ? 6 : 20,
          positionMm: [x3d + 10, wallY + 13.8, z3d],
        });
      } else {
        nodes.push({
          type: 'cylinder',
          name: `TV3_TV_P${pn}`,
          material: 'steel',
          radiusTopMm: 4.8,
          radiusBottomMm: 4.8,
          heightMm: 7.5,
          radialSegments: 18,
          positionMm: [x3d - 10, wallY + 13.6, z3d - 7],
        });
        nodes.push({
          type: 'cylinder',
          name: `TV3_FM_P${pn}`,
          material: 'steel',
          radiusTopMm: 4.8,
          radiusBottomMm: 4.8,
          heightMm: 7.5,
          radialSegments: 18,
          positionMm: [x3d + 10, wallY + 13.6, z3d - 7],
        });
        nodes.push({
          type: 'cylinder',
          name: `TV3_SAT_P${pn}`,
          material: 'brass',
          radiusTopMm: 4.8,
          radiusBottomMm: 4.8,
          heightMm: 8.5,
          radialSegments: 6,
          positionMm: [x3d, wallY + 13.8, z3d + 8],
        });
      }
    } else if (m === 'rj45' || m === 'rj45_cat6a' || m === 'rj45_keystone' || m === 'rj11') {
      nodes.push({
        type: 'box',
        name: `RJ_Bezel_P${pn}`,
        material: 'bevel',
        sizeMm: [34, 2.4, 32],
        positionMm: [x3d, wallY + 10.6, z3d],
      });
      nodes.push({
        type: 'box',
        name: `RJ_Jack_P${pn}`,
        material: m === 'rj45_cat6a' ? 'steel' : 'lcd_dark',
        sizeMm: [m === 'rj11' ? 12 : 16, 2.2, 13],
        positionMm: [x3d, wallY + 11.4, z3d],
      });
      if (m === 'rj45_cat6a') {
        nodes.push({
          type: 'box',
          name: `RJ_STP_Core_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [13, 2.4, 10],
          positionMm: [x3d, wallY + 11.6, z3d],
        });
      }
    } else if (m === 'rj45_2' || m === 'rj11_rj45') {
      nodes.push({
        type: 'box',
        name: `RJ2_Bezel_P${pn}`,
        material: 'bevel',
        sizeMm: [42, 2.4, 32],
        positionMm: [x3d, wallY + 10.6, z3d],
      });
      nodes.push({
        type: 'box',
        name: `RJ2_Left_P${pn}`,
        material: 'lcd_dark',
        sizeMm: [m === 'rj11_rj45' ? 11 : 13.5, 2.2, 12],
        positionMm: [x3d - 10, wallY + 11.4, z3d],
      });
      nodes.push({
        type: 'box',
        name: `RJ2_Right_P${pn}`,
        material: 'lcd_dark',
        sizeMm: [13.5, 2.2, 12],
        positionMm: [x3d + 10, wallY + 11.4, z3d],
      });
    } else if (m === 'hdmi') {
      nodes.push({
        type: 'box',
        name: `HDMI_Bezel_P${pn}`,
        material: 'bevel',
        sizeMm: [36, 2.4, 28],
        positionMm: [x3d, wallY + 10.6, z3d],
      });
      nodes.push({
        type: 'box',
        name: `HDMI_Port_P${pn}`,
        material: 'lcd_dark',
        sizeMm: [21, 2.2, 8.5],
        positionMm: [x3d, wallY + 11.4, z3d],
      });
      nodes.push({
        type: 'box',
        name: `HDMI_Tongue_P${pn}`,
        material: 'brass',
        sizeMm: [15, 2.4, 2],
        positionMm: [x3d, wallY + 11.5, z3d],
      });
    } else if (m === 'socket_fo') {
      nodes.push({
        type: 'box',
        name: `FO_Bezel_P${pn}`,
        material: 'bevel',
        sizeMm: [34, 2.4, 28],
        positionMm: [x3d, wallY + 10.6, z3d],
      });
      nodes.push({
        type: 'box',
        name: `FO_Port_L_P${pn}`,
        material: 'accent_teal',
        sizeMm: [7.5, 2.8, 10],
        positionMm: [x3d - 5, wallY + 11.6, z3d],
      });
      nodes.push({
        type: 'box',
        name: `FO_Port_R_P${pn}`,
        material: 'accent_teal',
        sizeMm: [7.5, 2.8, 10],
        positionMm: [x3d + 5, wallY + 11.6, z3d],
      });
    } else if (m === 'wifi_ap' || m === 'radio_fm') {
      nodes.push({
        type: 'box',
        name: `${m === 'wifi_ap' ? 'WiFi_AP' : 'Radio_FM'}_Body_P${pn}`,
        material: 'mechanism_face',
        sizeMm: [win * 0.9, 4.4, win * 0.9],
        positionMm: [x3d, wallY + 11.2, z3d],
      });
      nodes.push({
        type: 'box',
        name: `${m === 'wifi_ap' ? 'WiFi_Status' : 'FM_Screen'}_P${pn}`,
        material: m === 'wifi_ap' ? 'accent_blue' : 'lcd_dark',
        sizeMm: [m === 'wifi_ap' ? 16 : 32, 1.8, m === 'wifi_ap' ? 3 : 16],
        positionMm: [x3d, wallY + 13.2, z3d - 8],
      });
      nodes.push({
        type: 'box',
        name: `${m === 'wifi_ap' ? 'WiFi_PoE_Port' : 'FM_Grille'}_P${pn}`,
        material: 'lcd_dark',
        sizeMm: [m === 'wifi_ap' ? 14 : 30, 1.8, m === 'wifi_ap' ? 9 : 10],
        positionMm: [x3d, wallY + 13.0, z3d + 11],
      });
    } else if (m === 'combo_tv_lan' || m === 'combo_usb_lan' || m === 'combo_hdmi_usb') {
      nodes.push({
        type: 'box',
        name: `Combo_Bezel_P${pn}`,
        material: 'bevel',
        sizeMm: [44, 2.4, 32],
        positionMm: [x3d, wallY + 10.6, z3d],
      });
      if (m === 'combo_tv_lan') {
        nodes.push({
          type: 'cylinder',
          name: `Combo_TV_Sleeve_P${pn}`,
          material: 'steel',
          radiusTopMm: 5.5,
          radiusBottomMm: 5.5,
          heightMm: 7.5,
          radialSegments: 18,
          positionMm: [x3d - 10.5, wallY + 13.6, z3d],
        });
        nodes.push({
          type: 'box',
          name: `Combo_LAN_Jack_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [13.5, 2.2, 12],
          positionMm: [x3d + 10, wallY + 11.4, z3d],
        });
      } else if (m === 'combo_usb_lan') {
        nodes.push({
          type: 'box',
          name: `Combo_USB_Port_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [12, 2.2, 5],
          positionMm: [x3d - 10.5, wallY + 11.4, z3d - 4],
        });
        nodes.push({
          type: 'box',
          name: `Combo_USB_C_P${pn}`,
          material: 'accent_blue',
          sizeMm: [9, 2.2, 3.4],
          positionMm: [x3d - 10.5, wallY + 11.4, z3d + 5],
        });
        nodes.push({
          type: 'box',
          name: `Combo_LAN_Jack_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [13.5, 2.2, 12],
          positionMm: [x3d + 10, wallY + 11.4, z3d],
        });
      } else {
        nodes.push({
          type: 'box',
          name: `Combo_HDMI_Port_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [16, 2.2, 7.5],
          positionMm: [x3d - 10, wallY + 11.4, z3d],
        });
        nodes.push({
          type: 'box',
          name: `Combo_HDMI_Tongue_P${pn}`,
          material: 'brass',
          sizeMm: [11, 2.4, 2],
          positionMm: [x3d - 10, wallY + 11.5, z3d],
        });
        nodes.push({
          type: 'box',
          name: `Combo_USB_Port_P${pn}`,
          material: 'lcd_dark',
          sizeMm: [12, 2.2, 5],
          positionMm: [x3d + 10.5, wallY + 11.4, z3d],
        });
      }
    } else if (m === 'buzzer') {
      nodes.push({
        type: 'cylinder',
        name: `Buzzer_Dome_P${pn}`,
        material: 'bevel',
        radiusTopMm: 14,
        radiusBottomMm: 16,
        heightMm: 4,
        radialSegments: 24,
        positionMm: [x3d, wallY + 11.6, z3d],
      });
      nodes.push({
        type: 'cylinder',
        name: `Buzzer_SoundRing_P${pn}`,
        material: 'accent_amber',
        radiusTopMm: 6,
        radiusBottomMm: 6,
        heightMm: 1.5,
        radialSegments: 16,
        positionMm: [x3d, wallY + 13.4, z3d],
      });
    } else if (m === 'night_light') {
      nodes.push({
        type: 'box',
        name: `NightLight_Bezel_P${pn}`,
        material: 'bevel',
        sizeMm: [42, 2.4, 42],
        positionMm: [x3d, wallY + 10.6, z3d],
      });
      nodes.push({
        type: 'box',
        name: `NightLight_Diffuser_P${pn}`,
        material: 'accent_amber',
        sizeMm: [32, 2.2, 12],
        positionMm: [x3d, wallY + 11.6, z3d - 2],
      });
    } else if (m === 'cable_outlet') {
      nodes.push({
        type: 'box',
        name: `Cable_Hood_P${pn}`,
        material: 'bevel',
        sizeMm: [24, 5.5, 18],
        positionMm: [x3d, wallY + 12.2, z3d + 6],
      });
      nodes.push({
        type: 'cylinder',
        name: `Cable_Stub_P${pn}`,
        material: 'dark_metal',
        radiusTopMm: 4.5,
        radiusBottomMm: 4.5,
        heightMm: 16,
        radialSegments: 14,
        rotationDeg: [90, 0, 0],
        positionMm: [x3d, wallY + 11.6, z3d + 16],
      });
    } else if (m === 'special') {
      nodes.push({
        type: 'box',
        name: `Special_Bezel_P${pn}`,
        material: 'bevel',
        sizeMm: [42, 2.4, 42],
        positionMm: [x3d, wallY + 10.6, z3d],
      });
      nodes.push({
        type: 'box',
        name: `Special_Badge_P${pn}`,
        material: 'accent_blue',
        sizeMm: [14, 2.4, 14],
        positionMm: [x3d, wallY + 11.5, z3d],
      });
    }
  }

  for (const c of connectors) {
    nodes.push({
      type: 'cylinder',
      name: `Terminal_Screw_${c.id}`,
      material: 'steel',
      radiusTopMm: 1.8,
      radiusBottomMm: 1.8,
      heightMm: 3,
      radialSegments: 12,
      positionMm: [c.pos3d.x, c.pos3d.y, c.pos3d.z],
    });
  }

  return {
    version: 1,
    units: 'mm',
    coordinateSystem: 'din_center_x_back_y_center_z',
    componentCode: 'RUBIM_EUI_FRAME_1_5P',
    dimensionsMm: dims,
    materials: {
      frame_face: {
        color: colorMeta.faceHex,
        roughness: series.isMetal ? 0.22 : 0.25,
        metalness: series.isMetal ? 0.72 : 0.04,
      },
      bevel: { color: colorMeta.bevelHex, roughness: 0.38, metalness: 0.05 },
      mechanism_face: { color: colorMeta.insertHex, roughness: 0.22, metalness: 0.03 },
      steel: { color: '#94a3b8', roughness: 0.28, metalness: 0.8 },
      dark_metal: { color: '#475569', roughness: 0.4, metalness: 0.65 },
      brass: { color: '#d97706', roughness: 0.3, metalness: 0.85 },
      lcd_dark: { color: '#0f172a', roughness: 0.22, metalness: 0.15 },
      accent_blue: { color: '#0284c7', roughness: 0.3, metalness: 0.1 },
      accent_red: { color: '#dc2626', roughness: 0.32, metalness: 0.1 },
      accent_violet: { color: '#6366f1', roughness: 0.28, metalness: 0.1, emissive: '#6366f1', emissiveIntensity: 0.35 },
      accent_teal: { color: '#0891b2', roughness: 0.3, metalness: 0.1 },
      accent_amber: { color: '#f59e0b', roughness: 0.25, metalness: 0.1, emissive: '#f59e0b', emissiveIntensity: 0.4 },
      accent_green: { color: '#16a34a', roughness: 0.28, metalness: 0.1, emissive: '#22c55e', emissiveIntensity: 0.35 },
      card_ivory: { color: '#fef3c7', roughness: 0.3, metalness: 0.05 },
      backbox_solid_std: { color: '#3b82f6', roughness: 0.48, metalness: 0.05 },
      backbox_solid_deep: { color: '#1d4ed8', roughness: 0.48, metalness: 0.05 },
      backbox_hollow_std: { color: '#f97316', roughness: 0.46, metalness: 0.05 },
      backbox_hollow_deep: { color: '#c2410c', roughness: 0.46, metalness: 0.05 },
      backbox_surface: { color: '#e2e8f0', roughness: 0.35, metalness: 0.04 },
    },
    nodes,
  };
}

const VALID_MODULE_IDS = new Set<FramePostModuleType>(FRAME_MODULE_OPTIONS.map((m) => m.id));

export function serializeFrameStateQuery(state: FrameParametricState): string {
  const params = new URLSearchParams();
  params.set('frameSeries', state.seriesId || 'rubim_universal');
  params.set('framePosts', String(Math.max(1, Math.min(8, state.postsCount))));
  params.set('frameOrient', state.orientation);
  params.set('frameInst', state.installationType);
  params.set('frameDeepSw', state.alwaysDeepForSwitches ? '1' : '0');
  params.set('frameBase', String(state.baseBackboxDepthMm));
  params.set('frameColor', state.color);
  params.set('frameMods', state.modules.slice(0, 8).join(','));
  if (typeof state.inwardOffsetMm === 'number' && Number.isFinite(state.inwardOffsetMm)) {
    params.set('frameInward', String(state.inwardOffsetMm));
  }
  return params.toString();
}

export function parseFrameStateFromSearchParams(
  params: URLSearchParams,
  spec?: ParametricFrameSpec
): FrameParametricState | null {
  const hasAny =
    params.has('frameSeries') ||
    params.has('framePosts') ||
    params.has('frameOrient') ||
    params.has('frameInst') ||
    params.has('frameDeepSw') ||
    params.has('frameBase') ||
    params.has('frameColor') ||
    params.has('frameMods') ||
    params.has('frameInward');
  if (!hasAny) return null;

  const base = getDefaultFrameState(spec);
  const seriesId = params.get('frameSeries') || base.seriesId;

  const postsRaw = Number(params.get('framePosts'));
  const postsCount =
    Number.isFinite(postsRaw) && postsRaw >= 1 && postsRaw <= 8
      ? Math.round(postsRaw)
      : base.postsCount;

  const orientRaw = params.get('frameOrient');
  const orientation: FrameOrientation =
    orientRaw === 'vertical' || orientRaw === 'horizontal' ? orientRaw : base.orientation;

  const instRaw = params.get('frameInst');
  const installationType: FrameInstallationType =
    instRaw === 'solid_wall' || instRaw === 'hollow_wall' || instRaw === 'surface'
      ? instRaw
      : base.installationType;

  const deepRaw = params.get('frameDeepSw');
  const alwaysDeepForSwitches =
    deepRaw === '1' || deepRaw === 'true'
      ? true
      : deepRaw === '0' || deepRaw === 'false'
      ? false
      : base.alwaysDeepForSwitches;

  const baseDepthRaw = Number(params.get('frameBase'));
  const baseBackboxDepthMm: 45 | 60 =
    baseDepthRaw === 60 ? 60 : baseDepthRaw === 45 ? 45 : base.baseBackboxDepthMm;

  const colorRaw = params.get('frameColor');
  const color: FrameColorId =
    colorRaw === 'white' || colorRaw === 'ivory' || colorRaw === 'silver' || colorRaw === 'anthracite'
      ? colorRaw
      : base.color;

  const LEGACY_MODULE_FALLBACK: Record<string, FramePostModuleType> = {
    combo_socket_usb: 'socket_usb',
    socket_2pe: 'socket_2p_pe',
    socket_3pe: 'socket_2p_pe',
    socket_block: 'socket_usb',
    socket_32a: 'socket_2p_pe',
    socket_32a_kit: 'socket_2p_pe',
    socket_3phase: 'socket_2p_pe',
    combo_socket_switch1: 'switch_1g',
    combo_socket_switch2: 'switch_2g',
    combo_socket_switch3: 'switch_3g',
    combo_socket_switch_ip44: 'switch_ip44',
    combo_socket_lan: 'combo_usb_lan',
    combo_socket_tv: 'combo_tv_lan',
    thermostat_sensor: 'thermostat',
    led_backlight: 'night_light',
    cover_overlay: 'blank',
    cord_set: 'cable_outlet',
  };

  const modsRaw = params.get('frameMods');
  const modules = [...base.modules];
  if (modsRaw) {
    const parsed = modsRaw
      .split(',')
      .map((s) => {
        const trimmed = s.trim();
        return (LEGACY_MODULE_FALLBACK[trimmed] ?? trimmed) as FramePostModuleType;
      })
      .filter((m) => VALID_MODULE_IDS.has(m));
    for (let i = 0; i < Math.min(8, parsed.length); i++) {
      modules[i] = parsed[i];
    }
  }

  const inwardRaw = Number(params.get('frameInward'));
  const inwardOffsetMm =
    params.has('frameInward') && Number.isFinite(inwardRaw) && inwardRaw >= 0
      ? inwardRaw
      : base.inwardOffsetMm;

  return normalizeFrameStateForSeries({
    seriesId,
    postsCount,
    orientation,
    installationType,
    alwaysDeepForSwitches,
    baseBackboxDepthMm,
    color,
    modules,
    inwardOffsetMm,
  });
}

export function applyFrameConfigToComponent(
  comp: LibraryComponent,
  state: FrameParametricState
): LibraryComponent {
  const series = getFrameSeriesInfo(state.seriesId);
  const nextDims = getFrameDimensionsMm(state);
  const nextConns = generateFrameConnectors(state);
  const next3dJson = generateFrame3DJson(state);
  const instMeta = getFrameInstallationMeta(state.installationType);
  const colorMeta = getFrameColorMeta(state.color);
  const frameArt = resolveFrameArticleInSeries(series.id, state.postsCount, state.installationType);

  return {
    ...comp,
    svgContent: generateFrame2DSvg(state),
    ugoSvgContent: generateFrameUgoSvg(state),
    geometry3dJson: next3dJson,
    geometry3dContent: JSON.stringify(next3dJson, null, 2),
    connectors: nextConns,
    meta: {
      ...comp.meta,
      manufacturer: `${series.manufacturerName} · ${series.name} (${series.systemLabel})`,
      article: frameArt.article ?? frameArt.articleDisplay,
      dimensionsMm: nextDims,
      poles: `${state.postsCount} ${series.isModularUnits ? 'модуль(ей)' : 'пост(ов)'} · ${series.systemLabel}`,
      finish: colorMeta.label,
      ipRating: series.ipRating ?? comp.meta.ipRating ?? 'IP20',
      mounting: instMeta.mountingText,
      parametricFrameSpec: comp.meta.parametricFrameSpec
        ? {
            ...comp.meta.parametricFrameSpec,
            defaultSeriesId: series.id,
            defaultPostsCount: state.postsCount,
            defaultOrientation: state.orientation,
            defaultInstallationType: state.installationType,
            defaultAlwaysDeepForSwitches: state.alwaysDeepForSwitches,
            defaultBaseBackboxDepthMm: state.baseBackboxDepthMm,
            defaultColor: state.color,
            defaultModules: state.modules.slice(0, 8),
            defaultInwardOffsetMm: state.inwardOffsetMm ?? 10,
          }
        : undefined,
    },
  };
}

export interface SeriesDeviceMatrixRow {
  seriesId: string;
  manufacturerId: string;
  manufacturerName: string;
  seriesName: string;
  systemLabel: string;
  mountingLabel: string;
  deviceCode: string;
  deviceName: string;
  deviceGroup: string;
  availability: DeviceAvailability;
  article: string | null;
  hasSprite: boolean;
  hasUgo: boolean;
}

/**
 * Генерирует полную матрицу «производитель × серия × тип» для таблицы SQLite series_device_types
 */
export function generateSeriesDeviceMatrixRows(): SeriesDeviceMatrixRow[] {
  const rows: SeriesDeviceMatrixRow[] = [];
  for (const series of FRAME_SERIES_CATALOG) {
    for (const mod of FRAME_MODULE_OPTIONS) {
      const res = resolveDeviceInSeries(series.id, mod.id, 'white');
      rows.push({
        seriesId: series.id,
        manufacturerId: series.manufacturerId,
        manufacturerName: series.manufacturerName,
        seriesName: series.name,
        systemLabel: series.systemLabel,
        mountingLabel: series.mountingLabel,
        deviceCode: mod.catalogCode,
        deviceName: mod.label,
        deviceGroup: mod.group,
        availability: res.availability,
        article: res.article,
        hasSprite: mod.hasSprite,
        hasUgo: mod.hasUgo,
      });
    }
    // Плюс позиции рамок и принадлежностей §2.6
    for (const acc of FRAME_ACCESSORY_CATALOG) {
      let article: string | null = null;
      if (acc.code === 'frame_retro') {
        if (series.isRoundRetro) {
          article = resolveFrameArticleInSeries(series.id, 1, 'solid_wall').article;
        }
      } else if (acc.code.startsWith('frame_') && acc.code !== 'frame_1_ip44' && acc.code !== 'frame_special') {
        const pCount = Number(acc.code.replace('frame_', '')) || 1;
        article = resolveFrameArticleInSeries(series.id, pCount, 'solid_wall').article;
      } else if (series.id === 'se_atlas_design') {
        if (acc.code === 'adapter_45') article = 'ATN000108';
        if (acc.code === 'box_surface') article = 'ATN000100';
      }
      rows.push({
        seriesId: series.id,
        manufacturerId: series.manufacturerId,
        manufacturerName: series.manufacturerName,
        seriesName: series.name,
        systemLabel: series.systemLabel,
        mountingLabel: series.mountingLabel,
        deviceCode: acc.code,
        deviceName: acc.name,
        deviceGroup: 'frame',
        availability: 'supported',
        article,
        hasSprite: acc.hasSprite,
        hasUgo: acc.hasUgo,
      });
    }
    // Плюс отдельная номенклатура: многопостовые блоки, силовые 32 А и выносные изделия (не в 1 пост)
    for (const st of STANDALONE_ELECTRICAL_CATALOG) {
      const res = resolveDeviceInSeries(series.id, st.code, 'white');
      rows.push({
        seriesId: series.id,
        manufacturerId: series.manufacturerId,
        manufacturerName: series.manufacturerName,
        seriesName: series.name,
        systemLabel: series.systemLabel,
        mountingLabel: series.mountingLabel,
        deviceCode: st.code,
        deviceName: st.name,
        deviceGroup: 'standalone',
        availability: res.availability,
        article: res.article,
        hasSprite: st.hasSprite,
        hasUgo: st.hasUgo,
      });
    }
  }
  return rows;
}
