export type SchemeKind = 'single_line_power' | 'weak_current_structural';

export type SchemeNodeSymbolKind =
  | 'input_source'
  | 'breaker_3p'
  | 'breaker_1p'
  | 'rcd'
  | 'relay_voltage'
  | 'avr_controller'
  | 'contactor'
  | 'busbar_block'
  | 'neutral_bus'
  | 'meter'
  | 'load_power'
  | 'load_light'
  | 'rack_cabinet'
  | 'switch_poe'
  | 'nvr_server'
  | 'access_controller'
  | 'fire_panel'
  | 'ip_camera'
  | 'wifi_ap'
  | 'card_reader'
  | 'fire_sensor'
  | 'workstation';

export type SchemeLineKind =
  | 'power_3p'
  | 'power_1p'
  | 'neutral_n'
  | 'pe_earth'
  | 'control_ac'
  | 'utp_poe'
  | 'fiber_optic'
  | 'rs485'
  | 'fire_frls'
  | 'dc_power';

export interface SchemeNode {
  id: string;
  symbol: SchemeNodeSymbolKind;
  /** Код привязанного компонента из library.db (если есть) */
  componentCode?: string;
  /** Позиционное обозначение по ГОСТ (QF1, KM1, KV1, XT1, SW1...) */
  designation: string;
  /** Наименование / назначение */
  title: string;
  /** Номинал / параметры (напр. C25 4,5кА или 24p PoE+) */
  rating?: string;
  /** Координата X на чертеже (в мм / единицах viewBox) */
  x: number;
  /** Координата Y на чертеже */
  y: number;
  /** Ширина элемента на схеме (для шин и стоек) */
  width?: number;
  /** Индивидуальный цветовой акцент (опционально) */
  accentColor?: string;
}

export interface SchemeEdge {
  id: string;
  fromNodeId: string;
  toNodeId: string;
  lineKind: SchemeLineKind;
  /** Марка кабеля и сечение / среда (ВВГнг(А)-LS 3×2,5, UTP Cat.6...) */
  label?: string;
  /** Нагрузка (кВт) */
  loadKw?: string;
  /** Расчетный ток (А) */
  currentA?: string;
}

export interface SchemeRecord {
  id: string;
  code: string;
  title: string;
  schemeType: SchemeKind;
  standard: string;
  voltageSystem: string;
  sheetNumber: string;
  designer: string;
  description?: string;
  nodes: SchemeNode[];
  edges: SchemeEdge[];
  updatedAt: string;
}
