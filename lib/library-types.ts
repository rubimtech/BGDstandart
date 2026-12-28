export interface DimensionsMm {
  width: number;
  height: number;
  depth: number;
}

export type ComponentDomain =
  | 'electrical'
  | 'hydraulic'
  | 'furniture'
  | 'architecture'
  | 'generic';

export interface ComponentCapabilities {
  supportsUgo?: boolean;
  supportsConnectors?: boolean;
  supportsDinModules?: boolean;
  supportsSchemes?: boolean;
}

export type ConnectorKind = 'electrical' | 'pipe';

export type ConnectorSide = 'top' | 'bottom' | 'left' | 'right' | 'front' | 'back';
export type ConnectorSide2D = 'top' | 'bottom' | 'left' | 'right';

export type ConnectorRole =
  | 'power_in'
  | 'power_out'
  | 'neutral'
  | 'pe'
  | 'control'
  | 'universal'
  | 'pipe_hot_in'
  | 'pipe_cold_in'
  | 'pipe_mix_out'
  | 'pipe_supply'
  | 'pipe_return'
  | 'pipe_drain';

export type ConnectorClampType =
  | 'screw'
  | 'spring'
  | 'busbar'
  | 'lug'
  | 'thread_female'
  | 'thread_male'
  | 'flange'
  | 'press_fit'
  | 'compression';

export type PipeFlowDirection = 'inlet' | 'outlet' | 'bidirectional';
export type PipeMedium = 'hot_water' | 'cold_water' | 'mixed_water' | 'glycol' | 'universal';

export interface Connector2DPoint {
  /** Координата X в системе viewBox файла 2d.svg (мм), на оси подключения */
  x: number;
  /** Координата Y в системе viewBox файла 2d.svg (мм), на грани корпуса */
  y: number;
  /** Сторона/грань подключения на 2D-чертеже */
  side: ConnectorSide2D;
  /** Нормализованный вектор выхода наружу на 2D SVG */
  direction: { dx: number; dy: number };
}

export interface Connector3DPoint {
  /** Координата X в мм относительно центра 3D-модели (в Three.js = x / 10) */
  x: number;
  /** Координата Y в мм от базовой плоскости (в Three.js = y / 10) */
  y: number;
  /** Координата Z в мм относительно центра 3D-модели (верх = -H/2, низ = +H/2; в Three.js = z / 10) */
  z: number;
  /** Сторона/грань подключения в 3D */
  side: ConnectorSide;
  /** Нормализованный вектор выхода из коннектора в 3D */
  direction: { dx: number; dy: number; dz: number };
}

export interface ComponentConnector {
  /** Уникальный идентификатор коннектора внутри компонента */
  id: string;
  /** Тип коннектора: электрический зажим или трубный патрубок */
  connectorKind?: ConnectorKind;
  /** Маркировка клеммы или патрубка (например, "1", "L1 IN", "HOT IN") */
  label: string;
  /** Группа / полюс / контур (например, "L1", "N", "K1", "Котёл") */
  terminalGroup?: string;
  /** Назначение коннектора */
  role: ConnectorRole;
  /** Тип зажима или трубного присоединения */
  clampType?: ConnectorClampType;
  /** Минимальное сечение провода (мм²) — для электрики */
  wireSectionMinMm2?: number;
  /** Максимальное сечение провода (мм²) — для электрики */
  wireSectionMaxMm2?: number;
  /** Номинальный момент затяжки винта, Н·м */
  torqueNm?: number;
  /** Рекомендуемый цвет провода / потока (HEX) */
  defaultWireColor?: string;
  /** Номинальный диаметр трубы DN (15, 20, 25, 32, 40, 50...) — для трубных портов */
  pipeDiameterDn?: number;
  /** Присоединительная резьба или стандарт фланца (например, G 3/4") */
  pipeThread?: string;
  /** Направление потока в трубном порту */
  flowDirection?: PipeFlowDirection;
  /** Тип теплоносителя / среды */
  medium?: PipeMedium;
  /** Параметрическое смещение внутрь корпуса/резьбы (глубина захода трубы или провода, мм) для расчёта длин */
  inwardOffsetMm?: number;
  /** Координаты и направление на 2D-чертеже (SVG) */
  pos2d: Connector2DPoint;
  /** Координаты и направление в 3D-пространстве (мм) */
  pos3d: Connector3DPoint;
}

export interface Material3DDef {
  color: string;
  roughness?: number;
  metalness?: number;
  emissive?: string;
  emissiveIntensity?: number;
}

export interface ParametricParameterDef {
  /** Имя параметра для Revit FamilyManager / Archicad GDL */
  name: string;
  /** Человекочитаемое название */
  label: string;
  /** Тип значения */
  valueType: 'length_mm' | 'angle_deg' | 'integer' | 'text';
  /** Исходное значение */
  defaultValue: number | string;
  /** Параметр экземпляра (true) или типоразмера (false) */
  isInstance?: boolean;
  /** Роль параметра в семействе */
  role: 'overall_dimension' | 'part_dimension' | 'connector_dn' | 'connector_inward' | 'material';
  /** Ссылка на ID коннектора, если параметр управляет портом */
  linkedConnectorId?: string;
}

export interface NodeParamBinding {
  /** Распознанный тип геометрии при извлечении из CAD */
  detectedKind:
    | 'box'
    | 'cylinder'
    | 'cone'
    | 'hex_prism'
    | 'extrusion'
    | 'stepped_extrusion'
    | 'silhouette_extrusion';
  /** Точность/уверенность распознавания (0..1) */
  confidence: number;
  /** Опорные плоскости габарита, к которым примыкает граница узла (для NewAlignment в Revit) */
  lockedPlanes?: Array<'left' | 'right' | 'centerX' | 'back' | 'front' | 'top' | 'bottom' | 'centerZ'>;
  /** Выражение/параметр для ширины или длины по X */
  widthExpr?: string;
  /** Выражение/параметр для высоты по Z */
  heightExpr?: string;
  /** Выражение/параметр для глубины по Y или длины выдавливания */
  depthExpr?: string;
  /** Выражение/параметр для радиуса цилиндра/патрубка */
  radiusExpr?: string;
  /** Нормализованный центр узла в долях габарита (0..1) */
  normalizedCenter?: [number, number, number];
  /** ID коннектора, если узел является патрубком/клеммой на порту */
  linkedConnectorId?: string;
}

export interface ParametricGeometrySchema {
  version: 1;
  /** Координаты основных опорных плоскостей RuBIM (мм) */
  referencePlanes: {
    leftX: number;
    centerX: number;
    rightX: number;
    backY: number;
    frontY: number;
    topZ: number;
    centerZ: number;
    bottomZ: number;
  };
  /** Параметры семейства для автосоздания в Revit / Archicad */
  parameters: ParametricParameterDef[];
}

export type Primitive3DNode =
  | {
      type: 'extrudeProfile';
      name?: string;
      material: string;
      /** Ось выдавливания: 'x' (по умолчанию), 'y' или 'z' */
      extrudeAxis?: 'x' | 'y' | 'z';
      /** Точки внешнего контура в мм: x:[zMm,yMm], y:[xMm,zMm], z:[xMm,yMm] */
      points: [number, number][];
      /** Внутренние вырезы/отверстия в тех же 2D-координатах эскиза */
      holes?: [number, number][][];
      widthMm: number;
      bevelMm?: number;
      positionMm?: [number, number, number];
      castShadow?: boolean;
      receiveShadow?: boolean;
      paramBinding?: NodeParamBinding;
    }
  | {
      type: 'box';
      name?: string;
      material: string;
      sizeMm: [number, number, number];
      positionMm: [number, number, number];
      rotationDeg?: [number, number, number];
      castShadow?: boolean;
      receiveShadow?: boolean;
      paramBinding?: NodeParamBinding;
    }
  | {
      type: 'cylinder';
      name?: string;
      material: string;
      radiusTopMm: number;
      radiusBottomMm: number;
      heightMm: number;
      radialSegments?: number;
      positionMm: [number, number, number];
      rotationDeg?: [number, number, number];
      castShadow?: boolean;
      receiveShadow?: boolean;
      paramBinding?: NodeParamBinding;
    }
  | {
      type: 'faceLabel';
      name?: string;
      sizeMm: [number, number];
      positionMm: [number, number, number];
      bgColor?: string;
      accentColor?: string;
      title: string;
      subtitle?: string;
      badge?: string;
      footerText?: string;
    };

export interface Geometry3DSpec {
  version: 1;
  units: 'mm';
  coordinateSystem: 'din_center_x_back_y_center_z';
  componentCode: string;
  dimensionsMm: DimensionsMm;
  materials: Record<string, Material3DDef>;
  nodes: Primitive3DNode[];
  parametricSchema?: ParametricGeometrySchema;
}

export interface LibraryStorageInfo {
  dbFile: string;
  dbSizeBytes: number;
  totalComponents: number;
  totalConnectors: number;
  totalSchemes?: number;
  with3dJsonCount: number;
  with3dJsCount: number;
  lastSyncedAt: string;
}

export interface ParametricValveSpec {
  kind: 'three_way_mixing_valve' | 'angle_ball_valve_union';
  defaultDn: number;
  defaultMixPosition: number;
  defaultPortMode?: 'L' | 'T';
  defaultHandleAngleDeg?: number;
  defaultInwardOffsetMm?: number;
  dnOptions: number[];
}

export type FrameManufacturerId =
  | 'rubim'
  | 'systeme_electric'
  | 'legrand'
  | 'voltum'
  | 'werkel';

export type FrameSystemKind =
  | '55x55'
  | '45x45'
  | '73_8x73_8'
  | 'proprietary'
  | 'unclaimed'
  | 'monoblock';

export type FrameMountingMode = 'concealed' | 'surface' | 'concealed_and_surface' | 'modular';

export type FrameAccessoryCode =
  | 'frame_1'
  | 'frame_2'
  | 'frame_3'
  | 'frame_4'
  | 'frame_5'
  | 'frame_1_ip44'
  | 'frame_special'
  | 'support_2'
  | 'support_4'
  | 'support_6'
  | 'support_8'
  | 'adapter_45'
  | 'box_surface'
  | 'frame_retro'
  | 'floor_box'
  | 'housing_ip'
  | 'led_backlight'
  | 'cover_overlay';

export type FrameStandaloneDeviceCode =
  | 'socket_2pe'
  | 'socket_3pe'
  | 'socket_block'
  | 'socket_32a'
  | 'socket_32a_kit'
  | 'socket_3phase'
  | 'combo_socket_switch1'
  | 'combo_socket_switch2'
  | 'combo_socket_switch3'
  | 'combo_socket_switch_ip44'
  | 'combo_socket_lan'
  | 'combo_socket_tv'
  | 'thermostat_sensor'
  | 'cord_set';

export type FramePostModuleType =
  // 2.1 Силовые розетки (строго 1 пост рамки) и USB
  | 'socket_1'
  | 'socket_2p_pe'
  | 'socket_ip44'
  | 'socket_shutter'
  | 'socket_rcd'
  | 'socket_usb'
  | 'socket_cover'
  | 'socket_eject'
  | 'socket_timer'
  | 'socket_wifi'
  | 'socket_radio'
  | 'socket_glow'
  | 'socket_smart'
  | 'usb_c'
  | 'usb_charger'
  | 'usb_a_a'
  | 'module_slot'
  // 2.2 Управление и освещение (1 пост)
  | 'switch_1g'
  | 'switch_2g'
  | 'switch_3g'
  | 'switch_4'
  | 'switch_ip44'
  | 'switch_glow'
  | 'switch_load_ind'
  | 'switch_pass'
  | 'switch_pass_2g'
  | 'switch_pass_glow'
  | 'switch_cross'
  | 'switch_cross_2g'
  | 'blinds_switch'
  | 'switch_bus'
  | 'card_switch'
  | 'dimmer'
  | 'button_bell'
  | 'panel_scene'
  | 'switch_2pole'
  | 'switch_3pole'
  | 'switch_contactless'
  | 'switch_touch'
  | 'switch_smart'
  | 'dimmer_smart'
  | 'push_1g'
  | 'push_2g'
  | 'button_cord'
  | 'button_bell_glow'
  | 'switch_keycard_delay'
  | 'dimmer_push'
  | 'dimmer_1_10v'
  | 'timer'
  // 2.3 Данные, мультимедиа, слаботочка (1 пост)
  | 'rj45'
  | 'rj45_2'
  | 'rj11'
  | 'tv'
  | 'tv_fm'
  | 'tv_sat'
  | 'tv_fm_sat'
  | 'hdmi'
  | 'audio_speaker'
  | 'mic'
  | 'socket_fo'
  | 'wifi_ap'
  | 'rj45_cat6a'
  | 'rj45_keystone'
  | 'rj11_rj45'
  | 'radio_fm'
  // 2.4 Специальные и климат (1 пост)
  | 'thermostat'
  | 'thermostat_smart'
  | 'motion_sensor'
  | 'fan_ctrl'
  | 'buzzer'
  | 'night_light'
  | 'cable_outlet'
  | 'special'
  | 'blank'
  // 2.5 Комбинированные вставки в 1 пост
  | 'combo_tv_lan'
  | 'combo_usb_lan'
  | 'combo_hdmi_usb';

export type FrameInstallationType = 'solid_wall' | 'hollow_wall' | 'surface';

export type FrameOrientation = 'horizontal' | 'vertical';

export type FrameColorId = 'white' | 'ivory' | 'silver' | 'anthracite';

export interface ParametricFrameSpec {
  kind: 'electrical_frame_1_5';
  minPosts: number;
  maxPosts: number;
  defaultSeriesId?: string;
  defaultPostsCount: number;
  defaultOrientation: FrameOrientation;
  defaultInstallationType: FrameInstallationType;
  defaultAlwaysDeepForSwitches: boolean;
  defaultBaseBackboxDepthMm: 45 | 60;
  defaultColor: FrameColorId;
  defaultModules: FramePostModuleType[];
  defaultInwardOffsetMm?: number;
  supportedManufacturers?: string[];
  supportedSeriesCount?: number;
  supportedModuleTypesCount?: number;
}

export type FloorBoxSlotModuleType =
  | 'keystone_2x_rj45'
  | 'keystone_1x_rj45'
  | 'keystone_rj45_hdmi'
  | 'keystone_2x_hdmi'
  | 'keystone_usbc_rj45'
  | 'keystone_audio'
  | 'keystone_tv_f'
  | 'keystone_fiber_lc'
  | 'keystone_blank'
  | 'power_schuko'
  | 'power_schuko_ups'
  | 'power_usb_ac';

export type FloorBoxFloorType = 'screed' | 'raised_floor';

export type FloorBoxFinishId = 'brushed_alu' | 'graphite' | 'champagne' | 'matte_black';

export interface ParametricFloorBoxSpec {
  kind: 'floor_popup_box';
  minBays: number;
  maxBays: number;
  defaultBaysCount: number;
  defaultLidOpen: boolean;
  defaultFloorType: FloorBoxFloorType;
  defaultFinish: FloorBoxFinishId;
  defaultSlots: FloorBoxSlotModuleType[];
  defaultInwardOffsetMm?: number;
}

export type LightingTrackKind = 'surface_1p' | 'recessed_1p' | 'magnetic_48v';
export type LightingProfileMountKind = 'recessed' | 'surface' | 'corner_45';
export type LightingFinishId = 'black' | 'white' | 'silver';
export type LightingColorTempId = '3000K' | '4000K' | '6000K';

export interface ParametricLightingSpec {
  kind: 'track_system' | 'led_profile';
  minLengthMm: number;
  maxLengthMm: number;
  defaultLengthMm: number;
  minSpots?: number;
  maxSpots?: number;
  defaultSpotsCount?: number;
  defaultTrackKind?: LightingTrackKind;
  defaultProfileMount?: LightingProfileMountKind;
  defaultWattsPerMeter?: number;
  defaultColorTemp?: LightingColorTempId;
  defaultFinish?: LightingFinishId;
  defaultInwardOffsetMm?: number;
}

export type SlotDiffuserMountKind = 'framed' | 'frameless';
export type SlotDiffuserAirflowMode = 'supply' | 'exhaust';
export type SlotDiffuserSpigotLayout = 'side_top' | 'end_left';
export type SlotDiffuserFinishId = 'white' | 'black' | 'silver';
export type SlotDiffuserSelectionMode = 'auto' | 'manual';
export type SlotDiffuserView3DMode = 'isolated' | 'ceiling' | 'wall';
export type SlotDiffuserJetMode = 'coanda' | 'angled' | 'vertical';

export interface ParametricSlotDiffuserSpec {
  kind: 'linear_slot_diffuser' | 'shadow_slot_diffuser';
  minLengthMm: number;
  maxLengthMm: number;
  defaultLengthMm: number;
  minSlots: number;
  maxSlots: number;
  defaultSlotsCount: number;
  defaultMountKind: SlotDiffuserMountKind;
  defaultAirflowMode: SlotDiffuserAirflowMode;
  defaultSpigotLayout: SlotDiffuserSpigotLayout;
  defaultSpigotDn: 100 | 125 | 160 | 200;
  defaultSpigotCount: 1 | 2 | 3 | 4;
  defaultFinish: SlotDiffuserFinishId;
  defaultHasDamper: boolean;
  defaultInsulatedPlenum: boolean;
  defaultInwardOffsetMm?: number;
  defaultSelectionMode?: SlotDiffuserSelectionMode;
  defaultTargetAirflowM3h?: number;
  defaultMaxSlotVelocityMs?: number;
  defaultMaxDuctVelocityMs?: number;
  defaultViewPlacement3d?: SlotDiffuserView3DMode;
  defaultShowCfdJet?: boolean;
  defaultJetMode?: SlotDiffuserJetMode;
}

export type WaterOutletBracketMode = 'dual' | 'single_washer';
export type WaterOutletPortKind = 'standard' | 'pass_through';
export type WaterOutletPexSize = '16x2.2' | '20x2.8';
export type WaterOutletDrainDn = 32 | 40 | 50;

export interface ParametricWaterOutletSpec {
  kind: 'water_outlet_bracket';
  defaultMode: WaterOutletBracketMode;
  defaultHotOutletKind: WaterOutletPortKind;
  defaultColdOutletKind: WaterOutletPortKind;
  defaultCenterSpacingMm: 100 | 150 | 200;
  defaultDrainEnabled: boolean;
  defaultDrainDn: WaterOutletDrainDn;
  defaultPexSize: WaterOutletPexSize;
  defaultInwardOffsetMm?: number;
}

export type ManifoldHeatingKind = 'underfloor' | 'radiator';
export type ManifoldConnectionSide = 'left' | 'right';
export type ManifoldShutoffValveType = 'straight' | 'angle';

export interface ParametricManifoldSpec {
  kind: 'heating_manifold_2_12';
  minOutlets: number;
  maxOutlets: number;
  defaultOutletsCount: number;
  defaultConnectionSide: ManifoldConnectionSide;
  defaultShutoffValveType: ManifoldShutoffValveType;
  defaultManifoldType: ManifoldHeatingKind;
  defaultHasThermometers?: boolean;
  defaultAxisOffsetMm?: number;
  defaultInwardOffsetMm?: number;
}

export interface ComponentMeta {
  title?: string;
  domain?: ComponentDomain;
  dinRail?: boolean;
  manufacturer?: string;
  article?: string;
  modules?: number;
  poles?: string;
  ratedCurrent?: string;
  voltage?: string;
  breakingCapacity?: string;
  ipRating?: string;
  powerW?: string;
  material?: string;
  finish?: string;
  weightKg?: number;
  dimensionsMm?: DimensionsMm;
  mounting?: string;
  description?: string;
  capabilities?: ComponentCapabilities;
  interactiveFeatures?: string[];
  parametricSpec?: ParametricValveSpec;
  parametricFrameSpec?: ParametricFrameSpec;
  parametricFloorBoxSpec?: ParametricFloorBoxSpec;
  parametricLightingSpec?: ParametricLightingSpec;
  parametricSlotDiffuserSpec?: ParametricSlotDiffuserSpec;
  parametricWaterOutletSpec?: ParametricWaterOutletSpec;
  parametricManifoldSpec?: ParametricManifoldSpec;
  connectors?: ComponentConnector[];
}

export interface LibraryComponent {
  id: string;
  /** Код компонента (имя папки компонента или имя файла без расширения) */
  code: string;
  /** Путь категорий от корня /library */
  categoryPath: string[];
  /** Относительный путь к папке/файлу от корня проекта или library.db */
  relativePath: string;
  /** Список файлов компонента */
  files: string[];
  has2d: boolean;
  hasUgo: boolean;
  has3d: boolean;
  has3dJson: boolean;
  hasConnectors: boolean;
  svgContent: string | null;
  ugoSvgContent: string | null;
  code3dContent: string | null;
  geometry3dContent: string | null;
  geometry3dJson: Geometry3DSpec | null;
  connectors: ComponentConnector[];
  meta: ComponentMeta;
  updatedAt?: string;
}

export interface CategoryNode {
  id: string;
  name: string;
  path: string[];
  children: CategoryNode[];
  components: LibraryComponent[];
  totalCount: number;
}

export interface LibraryScanResult {
  rootName: string;
  fingerprint: string;
  totalComponents: number;
  categories: CategoryNode[];
  components: LibraryComponent[];
  storageInfo?: LibraryStorageInfo;
}
