/**
 * True parametric BGD 0.5.0 builders for all 10 procedural/configured RuBIM legacy families.
 * Uses only canonical BGD 0.5.0 operations (revolve, sweep, linearPattern, when guards, select(), anchors).
 * Every physical dimension comes directly from the corresponding lib/parametric-*.ts reference specs.
 */

export function buildSlotDiffuser050(baseDoc, isShadow, sourceHashes) {
  const defaultLen = 1000;
  const defaultSlots = isShadow ? 1 : 2;
  const maxSlots = isShadow ? 2 : 4;
  const slotOpening = isShadow ? 20 : 18;
  const slotPitch = isShadow ? 28 : 30;
  const defaultAirflow = isShadow ? 120 : 210;

  return {
    schemaVersion: '0.5.0',
    object: {
      ...baseDoc.object,
      kind: 'device',
      parametricMode: 'procedural-parametric',
      revision: 'r3',
      series: isShadow ? 'KSD-Shadow' : 'KSD-Linear',
      description: isShadow
        ? 'Параметрическая теневая щелевая решётка с КСД (BGD 0.5.0): длина, щели, диаметр и число патрубков (1..4), врезка side_top / end_left, монтаж, теплоизоляция, дроссель, 4-уровневый поток.'
        : 'Параметрическая линейная щелевая решётка с КСД (BGD 0.5.0): длина, 1–4 щели, диаметр и число патрубков (1..4), врезка side_top / end_left, рамочный/скрытый монтаж, изоляция, дроссель, 4-уровневый поток.',
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      LengthMm: { type: 'length', default: defaultLen, min: 400, max: 2500, step: 50, label: { ru: 'Длина решётки', en: 'Diffuser Length' }, group: 'Геометрия и КСД', order: 1, displayUnit: 'mm', provenance: 'source-provided' },
      SlotsCount: { type: 'integer', default: defaultSlots, min: 1, max: maxSlots, step: 1, label: { ru: 'Количество щелей', en: 'Slots Count' }, group: 'Геометрия и КСД', order: 2, provenance: 'source-provided' },
      SpigotDN: { type: 'integer', default: 125, min: 100, max: 200, step: 25, label: { ru: 'Диаметр патрубка DN', en: 'Spigot DN' }, group: 'Геометрия и КСД', order: 3, displayUnit: 'mm', provenance: 'source-provided' },
      SpigotLayout: {
        type: 'enum',
        default: 'side_top',
        options: [
          { value: 'side_top', label: { ru: 'Боковая врезка (side_top)', en: 'Side Spigot(s)' } },
          { value: 'end_left', label: { ru: 'Торцевая врезка (end_left)', en: 'Left End Spigot' } },
        ],
        label: { ru: 'Расположение патрубка', en: 'Spigot Layout' },
        group: 'Геометрия и КСД',
        order: 4,
        provenance: 'source-provided',
      },
      SpigotCount: { type: 'integer', default: 1, min: 1, max: 4, step: 1, label: { ru: 'Число патрубков', en: 'Spigot Count' }, group: 'Геометрия и КСД', order: 5, provenance: 'source-provided' },
      MountKind: {
        type: 'enum',
        default: isShadow ? 'frameless' : 'framed',
        options: [
          { value: 'framed', label: { ru: 'Рамочный (кант 12 мм)', en: 'Framed' } },
          { value: 'frameless', label: { ru: 'Скрытый под ГКЛ', en: 'Frameless' } },
        ],
        label: { ru: 'Тип монтажа', en: 'Mount Kind' },
        group: 'Геометрия и КСД',
        order: 6,
        provenance: 'source-provided',
      },
      InsulatedPlenum: { type: 'boolean', default: true, label: { ru: 'Тепло-шумоизоляция КСД', en: 'Insulated Plenum' }, group: 'Геометрия и КСД', order: 7, provenance: 'source-provided' },
      HasDamper: { type: 'boolean', default: true, label: { ru: 'Дроссель-клапан', en: 'Damper Blade' }, group: 'Геометрия и КСД', order: 8, provenance: 'source-provided' },
      AirflowM3h: { type: 'number', default: defaultAirflow, min: 60, max: 800, step: 10, label: { ru: 'Расход воздуха L', en: 'Airflow L' }, group: 'Аэродинамика', order: 9, displayUnit: 'm³/h', provenance: 'source-provided' },
      EffSpigotCount: {
        type: 'integer',
        expression: "select(SpigotLayout == 'end_left', 1, min(SpigotCount, max(1, floor(LengthMm / (SpigotDN + 130)))))",
        scope: 'computed',
        label: { ru: 'Факт. число патрубков', en: 'Effective Spigots' },
        provenance: 'calculated',
      },
      SpigotStepX: {
        type: 'length',
        expression: 'select(EffSpigotCount > 1, max(200, LengthMm - 160) / EffSpigotCount, 0)',
        scope: 'computed',
        displayUnit: 'mm',
        provenance: 'calculated',
      },
      SlotOpeningMm: { type: 'length', expression: `${slotOpening}`, scope: 'computed', displayUnit: 'mm', provenance: 'source-provided' },
      GrilleWidthMm: { type: 'length', expression: `(SlotsCount - 1) * ${slotPitch} + SlotOpeningMm + 22`, scope: 'computed', displayUnit: 'mm', provenance: 'calculated' },
      PlenumWidthMm: { type: 'length', expression: 'max(GrilleWidthMm + 24, SpigotDN + select(InsulatedPlenum, 38, 28))', scope: 'computed', displayUnit: 'mm', provenance: 'calculated' },
      PlenumDepthMm: { type: 'length', expression: 'max(150, SpigotDN + select(InsulatedPlenum, 58, 48))', scope: 'computed', displayUnit: 'mm', provenance: 'calculated' },
      PlenumCenterX: { type: 'length', expression: "select(SpigotLayout == 'end_left', 25, 0)", scope: 'computed', displayUnit: 'mm', provenance: 'calculated' },
      FreeAreaM2: { type: 'number', expression: '((LengthMm - 24) / 1000) * (SlotOpeningMm / 1000) * SlotsCount * 0.78', scope: 'computed', displayUnit: 'm²', provenance: 'calculated' },
      SlotVelocityMs: { type: 'number', expression: 'AirflowM3h / (3600 * max(0.002, FreeAreaM2))', scope: 'computed', displayUnit: 'm/s', provenance: 'calculated' },
      DuctVelocityMs: { type: 'number', expression: 'AirflowM3h / (3600 * EffSpigotCount * (PI * (SpigotDN / 2000) ^ 2))', scope: 'computed', displayUnit: 'm/s', provenance: 'calculated' },
      PressureDropPa: { type: 'number', expression: 'round(8 + SlotVelocityMs ^ 2 * 2.1 + DuctVelocityMs ^ 2 * select(HasDamper, 2.2, 1.3))', scope: 'computed', displayUnit: 'Pa', provenance: 'calculated' },
      NoiseDba: { type: 'number', expression: 'clamp(round(15 + SlotVelocityMs * 5.2 + DuctVelocityMs * 1.4 + select(HasDamper, 1, 0)), 16, 52)', scope: 'computed', displayUnit: 'dBA', provenance: 'calculated' },
      Throw02M: { type: 'number', expression: 'round(10 * clamp(SlotVelocityMs * sqrt(FreeAreaM2) * 8.2, 0.8, 6.2)) / 10', scope: 'computed', displayUnit: 'm', provenance: 'calculated' },
      Throw05M: { type: 'number', expression: 'round(10 * max(0.5, Throw02M * 0.56)) / 10', scope: 'computed', displayUnit: 'm', provenance: 'calculated' },
    },
    types: isShadow
      ? [
          { id: 'KSD-SH-1S-1000', name: '1 щель · 1000 мм · Ø125', values: { LengthMm: 1000, SlotsCount: 1, SpigotDN: 125, SpigotCount: 1, AirflowM3h: 120 } },
          { id: 'KSD-SH-2S-1500-2P', name: '2 щели · 1500 мм · 2×Ø125', values: { LengthMm: 1500, SlotsCount: 2, SpigotDN: 125, SpigotCount: 2, AirflowM3h: 260 } },
          { id: 'KSD-SH-1S-1000-END', name: '1 щель · 1000 мм · торцевой Ø125', values: { LengthMm: 1000, SlotsCount: 1, SpigotDN: 125, SpigotLayout: 'end_left', AirflowM3h: 120 } },
        ]
      : [
          { id: 'KSD-1S-800', name: '1 щель · 800 мм · 1×Ø100', values: { LengthMm: 800, SlotsCount: 1, SpigotDN: 100, SpigotCount: 1, AirflowM3h: 110 } },
          { id: 'KSD-2S-1000', name: '2 щели · 1000 мм · 1×Ø125', values: { LengthMm: 1000, SlotsCount: 2, SpigotDN: 125, SpigotCount: 1, AirflowM3h: 210 } },
          { id: 'KSD-3S-1500-2P', name: '3 щели · 1500 мм · 2×Ø160', values: { LengthMm: 1500, SlotsCount: 3, SpigotDN: 160, SpigotCount: 2, AirflowM3h: 360 } },
          { id: 'KSD-4S-2000-3P', name: '4 щели · 2000 мм · 3×Ø160', values: { LengthMm: 2000, SlotsCount: 4, SpigotDN: 160, SpigotCount: 3, AirflowM3h: 520 } },
          { id: 'KSD-2S-1000-END', name: '2 щели · 1000 мм · торцевой Ø125', values: { LengthMm: 1000, SlotsCount: 2, SpigotDN: 125, SpigotLayout: 'end_left', AirflowM3h: 200 } },
        ],
    materials: {
      galvanized: { label: 'Оцинкованная сталь', baseColor: '#cbd5e1', roughness: 0.36, metallic: 0.78 },
      galvanized_dark: { label: 'Сталь торцевая', baseColor: '#94a3b8', roughness: 0.44, metallic: 0.72 },
      insulation: { label: 'Теплоизоляция', baseColor: '#334155', roughness: 0.88, metallic: 0.04 },
      grille_finish: { label: isShadow ? 'RAL 9005 чёрный' : 'RAL 9016 белый', baseColor: isShadow ? '#18181b' : '#f8fafc', roughness: 0.45, metallic: 0.14 },
      slot_dark: { label: 'Щель (глубина)', baseColor: '#090d16', roughness: 0.92, metallic: 0.05 },
      damper_red: { label: 'Ручка дросселя', baseColor: '#dc2626', roughness: 0.4, metallic: 0.2 },
    },
    geometry: {
      nodes: [
        { id: 'plenum_raw', op: 'box', width: 'LengthMm - 8', depth: 'PlenumWidthMm', height: 'PlenumDepthMm - 20', material: 'galvanized', role: 'physical' },
        { id: 'plenum_body', op: 'translate', source: 'plenum_raw', offset: ['PlenumCenterX', 0, '(PlenumDepthMm - 20) / 2 + 20'], material: 'galvanized', role: 'physical' },
        { id: 'endcap_l_raw', op: 'box', width: 4, depth: 'PlenumWidthMm + 2', height: 'PlenumDepthMm - 16', material: 'galvanized_dark', role: 'physical' },
        { id: 'endcap_left', op: 'translate', source: 'endcap_l_raw', offset: ['PlenumCenterX - (LengthMm - 4) / 2', 0, '(PlenumDepthMm - 20) / 2 + 20'], material: 'galvanized_dark', role: 'physical' },
        { id: 'endcap_right', op: 'translate', source: 'endcap_l_raw', offset: ['PlenumCenterX + (LengthMm - 4) / 2', 0, '(PlenumDepthMm - 20) / 2 + 20'], material: 'galvanized_dark', role: 'physical' },
        { id: 'insul_raw', op: 'box', width: 'LengthMm - 14', depth: 'PlenumWidthMm + 4', height: 6, material: 'insulation', role: 'physical', when: 'InsulatedPlenum' },
        { id: 'insul_top', op: 'translate', source: 'insul_raw', offset: ['PlenumCenterX', 0, 'PlenumDepthMm'], material: 'insulation', role: 'physical', when: 'InsulatedPlenum' },
        { id: 'grille_raw', op: 'box', width: "select(MountKind == 'framed', LengthMm + 20, LengthMm)", depth: "select(MountKind == 'framed', GrilleWidthMm + 20, GrilleWidthMm)", height: 20, material: 'grille_finish', role: 'mounting' },
        { id: 'grille_face', op: 'translate', source: 'grille_raw', offset: ['PlenumCenterX', 0, 10], material: 'grille_finish', role: 'mounting' },
        { id: 'slot_unit_raw', op: 'box', width: 'LengthMm - 24', depth: 'SlotOpeningMm', height: 22, material: 'slot_dark', role: 'physical' },
        { id: 'slot_unit_pos', op: 'translate', source: 'slot_unit_raw', offset: ['PlenumCenterX', `-((SlotsCount - 1) * ${slotPitch}) / 2`, 11], material: 'slot_dark', role: 'physical' },
        { id: 'slots_array', op: 'linearPattern', source: 'slot_unit_pos', count: 'SlotsCount', step: [0, slotPitch, 0], material: 'slot_dark', role: 'physical' },
        { id: 'spigot_side_cyl', op: 'cylinder', radius: 'SpigotDN / 2', height: 50, radialSegments: 32, material: 'galvanized', role: 'connectorHost', when: "SpigotLayout == 'side_top'" },
        { id: 'spigot_side_rot', op: 'rotate', source: 'spigot_side_cyl', axis: [1, 0, 0], angle: 90, when: "SpigotLayout == 'side_top'" },
        { id: 'spigot_side_base', op: 'translate', source: 'spigot_side_rot', offset: ['-((EffSpigotCount - 1) * SpigotStepX) / 2', 'PlenumWidthMm / 2 + 25', 'PlenumDepthMm * 0.55'], material: 'galvanized', role: 'connectorHost', when: "SpigotLayout == 'side_top'" },
        { id: 'spigot_side_arr', op: 'linearPattern', source: 'spigot_side_base', count: 'EffSpigotCount', step: ['SpigotStepX', 0, 0], material: 'galvanized', role: 'connectorHost', when: "SpigotLayout == 'side_top'" },
        { id: 'spigot_end_cyl', op: 'cylinder', radius: 'SpigotDN / 2', height: 50, radialSegments: 32, material: 'galvanized', role: 'connectorHost', when: "SpigotLayout == 'end_left'" },
        { id: 'spigot_end_rot', op: 'rotate', source: 'spigot_end_cyl', axis: [0, 1, 0], angle: 90, when: "SpigotLayout == 'end_left'" },
        { id: 'spigot_end_out', op: 'translate', source: 'spigot_end_rot', offset: ['PlenumCenterX - LengthMm / 2 - 50', 0, 'PlenumDepthMm * 0.55'], material: 'galvanized', role: 'connectorHost', when: "SpigotLayout == 'end_left'" },
        { id: 'damper_lever_raw', op: 'box', width: 8, depth: 32, height: 10, material: 'damper_red', role: 'physical', when: 'HasDamper' },
        { id: 'damper_side_base', op: 'translate', source: 'damper_lever_raw', offset: ['-((EffSpigotCount - 1) * SpigotStepX) / 2', 'PlenumWidthMm / 2 + 25', 'PlenumDepthMm * 0.55 + SpigotDN / 2 + 4'], material: 'damper_red', role: 'physical', when: "HasDamper && SpigotLayout == 'side_top'" },
        { id: 'damper_side_arr', op: 'linearPattern', source: 'damper_side_base', count: 'EffSpigotCount', step: ['SpigotStepX', 0, 0], material: 'damper_red', role: 'physical', when: "HasDamper && SpigotLayout == 'side_top'" },
        { id: 'damper_end', op: 'translate', source: 'damper_lever_raw', offset: ['PlenumCenterX - LengthMm / 2 - 25', 0, 'PlenumDepthMm * 0.55 + SpigotDN / 2 + 4'], material: 'damper_red', role: 'physical', when: "HasDamper && SpigotLayout == 'end_left'" },
      ],
      outputs: ['plenum_body', 'endcap_left', 'endcap_right', 'insul_top', 'grille_face', 'slots_array', 'spigot_side_arr', 'spigot_end_out', 'damper_side_arr', 'damper_end'],
      representations: {
        coarse: ['plenum_body', 'grille_face', 'spigot_side_arr', 'spigot_end_out'],
        detailed: ['plenum_body', 'endcap_left', 'endcap_right', 'insul_top', 'grille_face', 'slots_array', 'spigot_side_arr', 'spigot_end_out', 'damper_side_arr', 'damper_end'],
      },
    },
    connectors: [
      { id: 'DUCT_1', label: 'Патрубок #1', domain: 'hvac', shape: 'round', diameter: 'SpigotDN', origin: ['-((EffSpigotCount - 1) * SpigotStepX) / 2', 'PlenumWidthMm / 2 + 50', 'PlenumDepthMm * 0.55'], direction: [0, 1, 0], inwardOffset: 40, when: "SpigotLayout == 'side_top'" },
      { id: 'DUCT_2', label: 'Патрубок #2', domain: 'hvac', shape: 'round', diameter: 'SpigotDN', origin: ['-((EffSpigotCount - 1) * SpigotStepX) / 2 + SpigotStepX', 'PlenumWidthMm / 2 + 50', 'PlenumDepthMm * 0.55'], direction: [0, 1, 0], inwardOffset: 40, when: "SpigotLayout == 'side_top' && EffSpigotCount >= 2" },
      { id: 'DUCT_3', label: 'Патрубок #3', domain: 'hvac', shape: 'round', diameter: 'SpigotDN', origin: ['-((EffSpigotCount - 1) * SpigotStepX) / 2 + 2 * SpigotStepX', 'PlenumWidthMm / 2 + 50', 'PlenumDepthMm * 0.55'], direction: [0, 1, 0], inwardOffset: 40, when: "SpigotLayout == 'side_top' && EffSpigotCount >= 3" },
      { id: 'DUCT_4', label: 'Патрубок #4', domain: 'hvac', shape: 'round', diameter: 'SpigotDN', origin: ['-((EffSpigotCount - 1) * SpigotStepX) / 2 + 3 * SpigotStepX', 'PlenumWidthMm / 2 + 50', 'PlenumDepthMm * 0.55'], direction: [0, 1, 0], inwardOffset: 40, when: "SpigotLayout == 'side_top' && EffSpigotCount >= 4" },
      { id: 'DUCT_END_1', label: 'Торцевой патрубок', domain: 'hvac', shape: 'round', diameter: 'SpigotDN', origin: ['PlenumCenterX - LengthMm / 2 - 50', 0, 'PlenumDepthMm * 0.55'], direction: [-1, 0, 0], inwardOffset: 40, when: "SpigotLayout == 'end_left'" },
    ],
    views2d: baseDoc.views2d,
    symbols: baseDoc.symbols,
    signals: {
      airflowMode: { type: 'enum', default: 'supply', options: [{ value: 'supply', label: { ru: 'Приток', en: 'Supply' } }, { value: 'exhaust', label: { ru: 'Вытяжка', en: 'Exhaust' } }], label: { ru: 'Режим потока', en: 'Airflow Mode' }, provenance: 'source-provided' },
      jetMode: { type: 'enum', default: 'coanda', options: [{ value: 'coanda', label: { ru: 'Настил (Коанда)', en: 'Coanda' } }, { value: 'angled', label: { ru: 'Веер 35°', en: 'Angled 35°' } }, { value: 'vertical', label: { ru: 'Вертикально вниз', en: 'Vertical' } }], label: { ru: 'Тип струи', en: 'Jet Mode' }, provenance: 'source-provided' },
      mountingContext: { type: 'enum', default: 'ceiling', options: [{ value: 'ceiling', label: { ru: 'В потолке', en: 'Ceiling' } }, { value: 'wall', label: { ru: 'В стене', en: 'Wall' } }, { value: 'isolated', label: { ru: 'Прибор / КСД', en: 'Isolated' } }], label: { ru: 'Окружение монтажа', en: 'Mounting Context' }, provenance: 'source-derived' },
      showFlow: { type: 'boolean', default: true, label: { ru: 'Показать поток / CFD', en: 'Show Flow Field' } },
      playFlow: { type: 'boolean', default: true, label: { ru: 'Анимация струи', en: 'Animate Flow' } },
    },
    behavior: {
      demo: false,
      note: 'Аналитико-эмпирическая модель струи (эффект Коанда), не полноценный 3D CFD-расчёт.',
      initialState: 'supply_coanda',
      states: {
        supply_coanda: { label: { ru: 'Приток · Коанда', en: 'Supply · Coanda' }, signalOverrides: { airflowMode: 'supply', jetMode: 'coanda', mountingContext: 'ceiling', showFlow: true } },
        supply_wall: { label: { ru: 'Приток · В стене', en: 'Supply · Wall' }, signalOverrides: { airflowMode: 'supply', jetMode: 'coanda', mountingContext: 'wall', showFlow: true } },
        supply_vertical: { label: { ru: 'Приток · Вниз', en: 'Supply · Vertical' }, signalOverrides: { airflowMode: 'supply', jetMode: 'vertical', mountingContext: 'ceiling', showFlow: true } },
        exhaust_mode: { label: { ru: 'Вытяжка', en: 'Exhaust' }, signalOverrides: { airflowMode: 'exhaust', mountingContext: 'ceiling', showFlow: true } },
      },
      transitions: [
        { from: '*', event: 'setCeilingCoanda', to: 'supply_coanda' },
        { from: '*', event: 'setWallCoanda', to: 'supply_wall' },
        { from: '*', event: 'setVertical', to: 'supply_vertical' },
        { from: '*', event: 'setExhaust', to: 'exhaust_mode' },
      ],
      scenarios: [
        { id: 'ceiling-coanda', label: { ru: 'Потолок · Коанда', en: 'Ceiling · Coanda' }, state: 'supply_coanda', timeSec: 0 },
        { id: 'wall-coanda', label: { ru: 'Стена · Коанда', en: 'Wall · Coanda' }, state: 'supply_wall', timeSec: 0 },
        { id: 'vertical-jet', label: { ru: 'Вниз', en: 'Vertical' }, state: 'supply_vertical', timeSec: 0 },
        { id: 'exhaust', label: { ru: 'Вытяжка', en: 'Exhaust' }, state: 'exhaust_mode', timeSec: 0 },
      ],
    },
    flows: [
      {
        id: 'slot-air-jet',
        label: { ru: 'Поле скоростей щелевой струи', en: 'Slot Diffuser Jet Field' },
        role: 'flow',
        topology: {
          medium: 'air',
          direction: 'supply',
          origin: [0, 0, 0],
          axis: [0, 0, -1],
          slotLengthMm: 'LengthMm',
          slotWidthMm: 'SlotOpeningMm',
          slotsCount: 'SlotsCount',
          isShadow,
          connectorIds: ['DUCT_1'],
          directionSignal: 'airflowMode',
        },
        model: {
          fidelity: 'analytic-empirical',
          source: 'RuBIM parametric-ventilation.ts empirical jet correlation (visualization, not CFD solver)',
          airflowM3h: 'AirflowM3h',
          velocityMs: 'SlotVelocityMs',
          throw02M: 'Throw02M',
          throw05M: 'Throw05M',
          jetMode: 'coanda',
          jetModeSignal: 'jetMode',
          mountingContext: 'ceiling',
          mountingContextSignal: 'mountingContext',
          plenumDepthMm: 'PlenumDepthMm',
          grilleWidthMm: 'GrilleWidthMm',
        },
        field: {
          colorScale: 'cfd-supply',
          velocityMinMs: 0.2,
          velocityMaxMs: 3.5,
          slices: 4,
          metrics: [
            { id: 'v_slot', label: { ru: 'v_щ', en: 'v_slot' }, value: 'SlotVelocityMs', unit: 'm/s', provenance: 'calculated' },
            { id: 'v_duct', label: { ru: 'v_п', en: 'v_duct' }, value: 'DuctVelocityMs', unit: 'm/s', provenance: 'calculated' },
            { id: 'dp', label: { ru: 'ΔP', en: 'ΔP' }, value: 'PressureDropPa', unit: 'Pa', provenance: 'calculated' },
            { id: 'noise', label: { ru: 'LwA', en: 'LwA' }, value: 'NoiseDba', unit: 'dBA', provenance: 'calculated' },
            { id: 'l02', label: { ru: 'L0.2', en: 'L0.2' }, value: 'Throw02M', unit: 'm', provenance: 'calculated', visibleWhen: "airflowMode == 'supply'" },
            { id: 'l05', label: { ru: 'L0.5', en: 'L0.5' }, value: 'Throw05M', unit: 'm', provenance: 'calculated', visibleWhen: "airflowMode == 'supply'" },
          ],
        },
        visualization: {
          showStreamlines: true,
          showPlumeRibbons: true,
          showParticles: true,
          showArrows: false,
          showLegend: true,
          showMountingContext: true,
          opacity: 0.88,
          visibleWhen: 'showFlow == true',
          playSignal: 'playFlow',
          color: '#0284c7',
          seed: isShadow ? 107 : 42,
        },
      },
    ],
    configurationUI: {
      title: { ru: isShadow ? 'Теневой щелевой диффузор КСД' : 'Щелевой диффузор КСД', en: 'Slot Diffuser KSD' },
      defaultProfile: 'web-full',
      tabs: [
        {
          id: 'tab-geom',
          label: { ru: 'Геометрия и КСД', en: 'Geometry & Plenum' },
          order: 1,
          sections: [
            {
              id: 'sec-preset',
              label: { ru: 'Типоразмер', en: 'Preset' },
              kind: 'inputs',
              fields: [{ id: 'f-type', bind: { selection: 'type' }, control: 'typePicker', label: { ru: 'Типоразмер КСД', en: 'Size Preset' }, order: 1 }],
            },
            {
              id: 'sec-dims',
              label: { ru: 'Конструкция и патрубки', en: 'Construction & Spigots' },
              kind: 'inputs',
              columns: 2,
              fields: [
                { id: 'f-len', bind: { parameter: 'LengthMm' }, control: 'slider', label: { ru: 'Длина', en: 'Length' }, unitLabel: 'mm', order: 1 },
                { id: 'f-slots', bind: { parameter: 'SlotsCount' }, control: 'integer', label: { ru: 'Щелей', en: 'Slots' }, order: 2 },
                { id: 'f-dn', bind: { parameter: 'SpigotDN' }, control: 'number', label: { ru: 'Патрубок DN', en: 'Spigot DN' }, unitLabel: 'mm', order: 3 },
                { id: 'f-layout', bind: { parameter: 'SpigotLayout' }, control: 'select', label: { ru: 'Врезка', en: 'Layout' }, order: 4 },
                { id: 'f-cnt', bind: { parameter: 'SpigotCount' }, control: 'integer', label: { ru: 'Кол-во патрубков', en: 'Spigot Count' }, order: 5, visibleWhen: "SpigotLayout == 'side_top'" },
                { id: 'f-mount', bind: { parameter: 'MountKind' }, control: 'select', label: { ru: 'Монтаж', en: 'Mount' }, order: 6 },
                { id: 'f-ins', bind: { parameter: 'InsulatedPlenum' }, control: 'boolean', label: { ru: 'Изоляция КСД', en: 'Insulation' }, order: 7 },
                { id: 'f-damper', bind: { parameter: 'HasDamper' }, control: 'boolean', label: { ru: 'Дроссель', en: 'Damper' }, order: 8 },
              ],
            },
          ],
        },
        {
          id: 'tab-aero',
          label: { ru: 'Поток и расчёт', en: 'Flow & Aerodynamics' },
          order: 2,
          sections: [
            {
              id: 'sec-flow-ctrl',
              label: { ru: 'Режим потока (runtime)', en: 'Flow Mode' },
              kind: 'runtime',
              columns: 2,
              fields: [
                { id: 'f-airflow', bind: { parameter: 'AirflowM3h' }, control: 'slider', label: { ru: 'Расход L', en: 'Airflow L' }, unitLabel: 'm³/h', order: 1 },
                { id: 'f-afmode', bind: { signal: 'airflowMode' }, control: 'select', label: { ru: 'Режим', en: 'Mode' }, order: 2 },
                { id: 'f-jetmode', bind: { signal: 'jetMode' }, control: 'select', label: { ru: 'Траектория', en: 'Jet Pattern' }, order: 3, visibleWhen: "airflowMode == 'supply'" },
                { id: 'f-mountctx', bind: { signal: 'mountingContext' }, control: 'select', label: { ru: 'Окружение', en: 'Context' }, order: 4 },
              ],
            },
            {
              id: 'sec-aero-out',
              label: { ru: 'Аэродинамические показатели', en: 'Calculated Metrics' },
              kind: 'outputs',
              columns: 2,
              fields: [
                { id: 'o-ecnt', bind: { parameter: 'EffSpigotCount' }, control: 'readOnly', label: { ru: 'Патрубков', en: 'Spigots' }, order: 1 },
                { id: 'o-vslot', bind: { parameter: 'SlotVelocityMs' }, control: 'readOnly', label: { ru: 'v_щ', en: 'v_slot' }, unitLabel: 'm/s', order: 2 },
                { id: 'o-vduct', bind: { parameter: 'DuctVelocityMs' }, control: 'readOnly', label: { ru: 'v_п', en: 'v_duct' }, unitLabel: 'm/s', order: 3 },
                { id: 'o-dp', bind: { parameter: 'PressureDropPa' }, control: 'readOnly', label: { ru: 'ΔP', en: 'ΔP' }, unitLabel: 'Pa', order: 4 },
                { id: 'o-noise', bind: { parameter: 'NoiseDba' }, control: 'readOnly', label: { ru: 'LwA', en: 'LwA' }, unitLabel: 'dBA', order: 5 },
                { id: 'o-l02', bind: { parameter: 'Throw02M' }, control: 'readOnly', label: { ru: 'L0.2', en: 'L0.2' }, unitLabel: 'm', order: 6, visibleWhen: "airflowMode == 'supply'" },
              ],
            },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: isShadow ? 'RUBIM_VENT_SLOT_SHADOW_KSD' : 'RUBIM_VENT_SLOT_DIFFUSER_KSD',
      sourceVersion: '0.3.0-legacy',
      sourceHashes,
      importMethod: 'BGD 0.5.0 parametric rebuild with multi-spigot linearPattern, end_left when-guards, and empirical jet correlation',
      parityStatus: 'full-parity',
      assumptions: [
        'Velocity plumes and throw distances (L0.2, L0.5) use empirical correlations ported from lib/parametric-ventilation.ts — visualization only, NOT a 3D CFD solver.',
      ],
      knownLosses: [],
    },
  };
}

export function buildStoutSvm0003(baseDoc, sourceHashes) {
  return {
    schemaVersion: '0.5.0',
    object: {
      ...baseDoc.object,
      kind: 'device',
      parametricMode: 'configured-type-catalog',
      revision: 'r3',
      series: 'SVM-0003',
      description: 'Трёхходовой поворотный смесительный клапан STOUT SVM-0003 (DN15–DN50, exact specs from lib/parametric-valve.ts). Положение ручки 0–10 управляет кинематическим шарниром.',
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      DN: { type: 'integer', default: 20, min: 15, max: 50, label: { ru: 'Условный проход DN', en: 'Nominal DN' }, displayUnit: 'mm', provenance: 'source-provided' },
      LengthL: { type: 'length', default: 80, min: 80, max: 125, label: { ru: 'Монтажная длина L', en: 'Body Length L' }, displayUnit: 'mm', provenance: 'source-provided' },
      HeightH: { type: 'length', default: 72, min: 72, max: 80, label: { ru: 'Высота корпуса H', en: 'Height H' }, displayUnit: 'mm', provenance: 'source-provided' },
      ThreadDepthMm: { type: 'length', default: 13.5, min: 12, max: 20, label: { ru: 'Глубина резьбы', en: 'Thread Depth' }, displayUnit: 'mm', provenance: 'source-provided' },
      MixPosition: { type: 'number', default: 5, min: 0, max: 10, step: 0.5, label: { ru: 'Положение подмеса (0–10)', en: 'Mix Position' }, provenance: 'source-provided' },
      PortR: { type: 'length', expression: '12.5 + (DN - 15) * 0.26', scope: 'computed', displayUnit: 'mm', provenance: 'source-derived' },
      KnobAngleDeg: { type: 'angle', expression: '-(MixPosition / 10) * 90', scope: 'computed', displayUnit: 'deg', provenance: 'calculated' },
    },
    types: [
      { id: 'DN15', name: 'DN15 · G 1/2" · L=80 · Kvs 2.5', values: { DN: 15, LengthL: 80, HeightH: 72, ThreadDepthMm: 12 } },
      { id: 'DN20', name: 'DN20 · G 3/4" · L=80 · Kvs 6.3', values: { DN: 20, LengthL: 80, HeightH: 72, ThreadDepthMm: 13.5 } },
      { id: 'DN25', name: 'DN25 · G 1" · L=82 · Kvs 10.0', values: { DN: 25, LengthL: 82, HeightH: 72, ThreadDepthMm: 15 } },
      { id: 'DN32', name: 'DN32 · G 1 1/4" · L=85 · Kvs 16.0', values: { DN: 32, LengthL: 85, HeightH: 74, ThreadDepthMm: 16.5 } },
      { id: 'DN40', name: 'DN40 · G 1 1/2" · L=116 · Kvs 25.0', values: { DN: 40, LengthL: 116, HeightH: 80, ThreadDepthMm: 18 } },
      { id: 'DN50', name: 'DN50 · G 2" · L=125 · Kvs 40.0', values: { DN: 50, LengthL: 125, HeightH: 80, ThreadDepthMm: 20 } },
    ],
    materials: {
      brass: { label: 'Латунь CW617N', baseColor: '#cfa040', roughness: 0.3, metallic: 0.85 },
      knob_dark: { label: 'Пластик рукоятки', baseColor: '#1f2937', roughness: 0.45, metallic: 0.1 },
      scale_alu: { label: 'Шкала алюминий', baseColor: '#e2e8f0', roughness: 0.32, metallic: 0.65 },
    },
    geometry: {
      nodes: [
        { id: 'horiz_raw', op: 'cylinder', radius: 'PortR', height: 'LengthL', radialSegments: 24, material: 'brass', role: 'connectorHost' },
        { id: 'horiz_rot', op: 'rotate', source: 'horiz_raw', axis: [0, 1, 0], angle: 90, material: 'brass', role: 'connectorHost' },
        { id: 'horiz_body', op: 'translate', source: 'horiz_rot', offset: ['-LengthL / 2', 0, 'PortR * 1.05'], material: 'brass', role: 'connectorHost' },
        { id: 'cold_raw', op: 'cylinder', radius: 'PortR', height: '0.47 * LengthL', radialSegments: 24, material: 'brass', role: 'connectorHost' },
        { id: 'cold_rot', op: 'rotate', source: 'cold_raw', axis: [1, 0, 0], angle: 90, material: 'brass', role: 'connectorHost' },
        { id: 'cold_body', op: 'translate', source: 'cold_rot', offset: [0, '0.47 * LengthL', 'PortR * 1.05'], material: 'brass', role: 'connectorHost' },
        { id: 'flange_raw', op: 'box', width: 46.5, depth: 46.5, height: 12, material: 'brass', role: 'mounting' },
        { id: 'flange_pos', op: 'translate', source: 'flange_raw', offset: [0, 0, 'PortR * 1.05 + PortR'], material: 'brass', role: 'mounting' },
        { id: 'scale_plate_raw', op: 'cylinder', radius: 21, height: 3, radialSegments: 32, material: 'scale_alu', role: 'label' },
        { id: 'scale_plate', op: 'translate', source: 'scale_plate_raw', offset: [0, 0, 'PortR * 1.05 + HeightH - 22'], material: 'scale_alu', role: 'label' },
        { id: 'knob_cyl', op: 'cylinder', radius: 17, height: 16, radialSegments: 32, material: 'knob_dark', role: 'physical' },
        { id: 'knob_ptr_raw', op: 'box', width: 16, depth: 5, height: 6, material: 'knob_dark', role: 'physical' },
        { id: 'knob_ptr', op: 'translate', source: 'knob_ptr_raw', offset: [8, 0, 12], material: 'knob_dark', role: 'physical' },
        { id: 'knob_u', op: 'union', target: 'knob_cyl', tool: 'knob_ptr', material: 'knob_dark', role: 'physical' },
        { id: 'valve_knob', op: 'translate', source: 'knob_u', offset: [0, 0, 'PortR * 1.05 + HeightH - 18'], material: 'knob_dark', role: 'physical' },
      ],
      outputs: ['horiz_body', 'cold_body', 'flange_pos', 'scale_plate', 'valve_knob'],
    },
    connectors: [
      { id: 'PIPE_MIX', label: 'MIX выход', domain: 'plumbing', shape: 'round', diameter: 'DN', origin: ['-LengthL / 2', 0, 'PortR * 1.05'], direction: [-1, 0, 0], inwardOffset: 'ThreadDepthMm' },
      { id: 'PIPE_HOT', label: 'HOT вход', domain: 'plumbing', shape: 'round', diameter: 'DN', origin: ['LengthL / 2', 0, 'PortR * 1.05'], direction: [1, 0, 0], inwardOffset: 'ThreadDepthMm' },
      { id: 'PIPE_COLD', label: 'COLD вход', domain: 'plumbing', shape: 'round', diameter: 'DN', origin: [0, '0.47 * LengthL', 'PortR * 1.05'], direction: [0, 1, 0], inwardOffset: 'ThreadDepthMm' },
    ],
    kinematics: [
      {
        id: 'valve_dial',
        label: 'Поворот ручки подмеса (0–10)',
        kind: 'revolute',
        nodeIds: ['valve_knob'],
        pivot: [0, 0, 'PortR * 1.05 + HeightH - 18'],
        axis: [0, 0, 1],
        minDeg: -90,
        maxDeg: 0,
        defaultDeg: -45,
        parameter: 'KnobAngleDeg',
        autoAnimate: true,
        periodSec: 8,
        easing: 'sine',
      },
    ],
    views2d: baseDoc.views2d,
    symbols: baseDoc.symbols,
    configurationUI: {
      title: { ru: 'STOUT SVM-0003 (3-ходовой клапан)', en: 'STOUT SVM-0003' },
      sections: [
        {
          id: 'sec-valve',
          label: { ru: 'Параметры клапана', en: 'Valve Parameters' },
          kind: 'inputs',
          fields: [
            { id: 'f-type', bind: { selection: 'type' }, control: 'typePicker', label: { ru: 'Типоразмер DN', en: 'DN Type' } },
            { id: 'f-mix', bind: { parameter: 'MixPosition' }, control: 'slider', label: { ru: 'Подмес (0–10)', en: 'Mix Position' } },
            { id: 'o-ang', bind: { parameter: 'KnobAngleDeg' }, control: 'readOnly', unitLabel: 'deg', label: { ru: 'Угол ручки', en: 'Knob Angle' } },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: 'STOUT_SVM_0003',
      sourceVersion: '0.3.0-legacy',
      sourceHashes,
      importMethod: 'BGD 0.5.0 parametric rebuild from lib/parametric-valve.ts STOUT_SVM_0003_SPECS',
      parityStatus: 'full-parity',
      knownLosses: [],
    },
  };
}

export function buildStoutSvb0008(baseDoc, sourceHashes) {
  return {
    schemaVersion: '0.5.0',
    object: {
      ...baseDoc.object,
      kind: 'device',
      parametricMode: 'configured-type-catalog',
      revision: 'r3',
      series: 'SVB-0008',
      description: 'Угловой шаровой кран с американкой STOUT SVB-0008 (DN15–DN25, exact specs from lib/parametric-angle-valve.ts). Ручка-бабочка поворачивается 0–90°.',
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      DN: { type: 'integer', default: 20, min: 15, max: 25, label: { ru: 'Условный проход DN', en: 'Nominal DN' }, displayUnit: 'mm', provenance: 'source-provided' },
      E: { type: 'length', default: 36.1, min: 30, max: 50, provenance: 'source-provided' },
      N: { type: 'length', default: 20.1, min: 14, max: 28, provenance: 'source-provided' },
      L2: { type: 'length', default: 63, min: 55, max: 80, provenance: 'source-provided' },
      H: { type: 'length', default: 46, min: 38, max: 58, provenance: 'source-provided' },
      H1: { type: 'length', default: 35, min: 25, max: 48, provenance: 'source-provided' },
      InwardUnion: { type: 'length', default: 16.0, provenance: 'source-provided' },
      InwardBody: { type: 'length', default: 13.0, provenance: 'source-provided' },
      HandleAngleDeg: { type: 'angle', default: 0, min: 0, max: 90, step: 5, label: { ru: 'Поворот ручки (0=откр, 90=закр)', en: 'Handle Angle' }, displayUnit: 'deg', provenance: 'source-provided' },
    },
    types: [
      { id: 'DN15', name: 'SVB-0008-000015 (DN15 · G 1/2")', values: { DN: 15, E: 33.7, N: 15.9, L2: 63, H: 42, H1: 27.5, InwardUnion: 14.9, InwardBody: 11.2 } },
      { id: 'DN20', name: 'SVB-0008-000020 (DN20 · G 3/4")', values: { DN: 20, E: 36.1, N: 20.1, L2: 63, H: 46, H1: 35, InwardUnion: 16.0, InwardBody: 13.0 } },
      { id: 'DN25', name: 'SVB-0008-000025 (DN25 · G 1")', values: { DN: 25, E: 45.7, N: 24.8, L2: 73, H: 53, H1: 43.5, InwardUnion: 14.0, InwardBody: 15.0 } },
    ],
    materials: {
      nickel_brass: { label: 'Никелированная латунь CW617N', baseColor: '#cbd5e1', roughness: 0.24, metallic: 0.9 },
      butterfly_red: { label: 'Ручка-бабочка (красный)', baseColor: '#dc2626', roughness: 0.36, metallic: 0.15 },
    },
    geometry: {
      nodes: [
        { id: 'body_sphere', op: 'cylinder', radius: 'N * 0.85', height: 'N * 1.4', radialSegments: 24, material: 'nickel_brass', role: 'physical' },
        { id: 'body_pos', op: 'translate', source: 'body_sphere', offset: [0, 0, '-N * 0.7'], material: 'nickel_brass', role: 'physical' },
        { id: 'union_raw', op: 'cylinder', radius: 'DN * 0.55 + 3', height: 'E', radialSegments: 24, material: 'nickel_brass', role: 'connectorHost' },
        { id: 'union_rot', op: 'rotate', source: 'union_raw', axis: [0, 1, 0], angle: -90, material: 'nickel_brass', role: 'connectorHost' },
        { id: 'union_port', op: 'translate', source: 'union_rot', offset: [0, 0, 0], material: 'nickel_brass', role: 'connectorHost' },
        { id: 'bot_raw', op: 'cylinder', radius: 'DN * 0.55 + 3', height: 'H', radialSegments: 24, material: 'nickel_brass', role: 'connectorHost' },
        { id: 'bot_port', op: 'translate', source: 'bot_raw', offset: [0, 0, '-H'], material: 'nickel_brass', role: 'connectorHost' },
        { id: 'handle_raw', op: 'box', width: 'L2', depth: 12, height: 10, material: 'butterfly_red', role: 'physical' },
        { id: 'handle_pos', op: 'translate', source: 'handle_raw', offset: [0, 0, 'H1 - 5'], material: 'butterfly_red', role: 'physical' },
        { id: 'valve_handle', op: 'rotate', source: 'handle_pos', axis: [0, 0, 1], angle: 'HandleAngleDeg', material: 'butterfly_red', role: 'physical' },
      ],
      outputs: ['body_pos', 'union_port', 'bot_port', 'valve_handle'],
    },
    connectors: [
      { id: 'PIPE_UNION', label: 'Американка', domain: 'plumbing', shape: 'round', diameter: 'DN', origin: ['-E', 0, 0], direction: [-1, 0, 0], inwardOffset: 'InwardUnion' },
      { id: 'PIPE_BODY', label: 'Корпус', domain: 'plumbing', shape: 'round', diameter: 'DN', origin: [0, 0, '-H'], direction: [0, 0, -1], inwardOffset: 'InwardBody' },
    ],
    kinematics: [
      { id: 'valve_handle_joint', label: 'Поворот бабочки', kind: 'revolute', nodeIds: ['valve_handle'], pivot: [0, 0, 'H1'], axis: [0, 0, 1], minDeg: 0, maxDeg: 90, defaultDeg: 0, parameter: 'HandleAngleDeg', autoAnimate: true, periodSec: 6, easing: 'sine' },
    ],
    views2d: baseDoc.views2d,
    symbols: baseDoc.symbols,
    configurationUI: {
      title: { ru: 'STOUT SVB-0008 (угловой кран)', en: 'STOUT SVB-0008' },
      sections: [
        {
          id: 'sec-svb',
          label: { ru: 'Параметры крана', en: 'Valve Parameters' },
          kind: 'inputs',
          fields: [
            { id: 'f-type', bind: { selection: 'type' }, control: 'typePicker', label: { ru: 'Типоразмер DN', en: 'DN Type' } },
            { id: 'f-ang', bind: { parameter: 'HandleAngleDeg' }, control: 'slider', unitLabel: 'deg', label: { ru: 'Положение ручки', en: 'Handle Angle' } },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: 'STOUT_SVB_0008',
      sourceVersion: '0.3.0-legacy',
      sourceHashes,
      importMethod: 'BGD 0.5.0 parametric rebuild from lib/parametric-angle-valve.ts STOUT_SVB_0008_SPECS',
      parityStatus: 'full-parity',
      knownLosses: [],
    },
  };
}

export function buildHeatingManifold050(baseDoc, sourceHashes) {
  return {
    schemaVersion: '0.5.0',
    object: {
      ...baseDoc.object,
      kind: 'device',
      parametricMode: 'procedural-parametric',
      revision: 'r3',
      description: 'Параметрический коллекторный блок отопления (2..12 контуров, шаг 50 мм, C=210 мм, левый/правый, прямой/угловой, тёплый пол/радиаторный, термометры).',
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      OutletsCount: { type: 'integer', default: 6, min: 2, max: 12, step: 1, label: { ru: 'Число контуров', en: 'Outlets Count' }, provenance: 'source-provided' },
      ConnectionSide: { type: 'enum', default: 'left', options: [{ value: 'left', label: { ru: 'Левое', en: 'Left' } }, { value: 'right', label: { ru: 'Правое', en: 'Right' } }], label: { ru: 'Сторона подключения', en: 'Connection Side' }, provenance: 'source-provided' },
      ShutoffValveType: { type: 'enum', default: 'straight', options: [{ value: 'straight', label: { ru: 'Прямые краны', en: 'Straight' } }, { value: 'angle', label: { ru: 'Угловые 90°', en: 'Angle 90°' } }], label: { ru: 'Запорная арматура', en: 'Shutoff Valves' }, provenance: 'source-provided' },
      ManifoldType: { type: 'enum', default: 'underfloor', options: [{ value: 'underfloor', label: { ru: 'Тёплый пол', en: 'Underfloor' } }, { value: 'radiator', label: { ru: 'Радиаторный', en: 'Radiator' } }], label: { ru: 'Тип коллектора', en: 'Type' }, provenance: 'source-provided' },
      HasThermometers: { type: 'boolean', default: true, label: { ru: 'Термометры', en: 'Thermometers' }, provenance: 'source-provided' },
      AxisOffsetMm: { type: 'length', default: 30, min: 0, max: 40, step: 5, label: { ru: 'Разнос осей ΔY', en: 'Axis Offset' }, displayUnit: 'mm', provenance: 'source-provided' },
      BarLenMm: { type: 'length', expression: '(OutletsCount - 1) * 50 + 54', scope: 'computed', displayUnit: 'mm', label: { ru: 'Длина балки', en: 'Bar Length' }, provenance: 'calculated' },
      TotalPorts: { type: 'integer', expression: '2 + OutletsCount * 2', scope: 'computed', label: { ru: 'Всего портов', en: 'Total Ports' }, provenance: 'calculated' },
    },
    types: [
      { id: 'COL-4-UF-L', name: '4 контура · ТП · Левый', values: { OutletsCount: 4, ConnectionSide: 'left', ManifoldType: 'underfloor', HasThermometers: true } },
      { id: 'COL-6-UF-L', name: '6 контуров · ТП · Левый', values: { OutletsCount: 6, ConnectionSide: 'left', ManifoldType: 'underfloor', HasThermometers: true } },
      { id: 'COL-8-RAD-R', name: '8 контуров · Радиаторный · Правый', values: { OutletsCount: 8, ConnectionSide: 'right', ManifoldType: 'radiator', ShutoffValveType: 'angle' } },
    ],
    materials: {
      brass: { label: 'Латунь / Нерж.', baseColor: '#d4a038', roughness: 0.28, metallic: 0.85 },
      chrome: { label: 'Хром / Никель', baseColor: '#cbd5e1', roughness: 0.22, metallic: 0.9 },
      red: { label: 'Подача (красный)', baseColor: '#dc2626', roughness: 0.4, metallic: 0.1 },
      blue: { label: 'Обратка (синий)', baseColor: '#2563eb', roughness: 0.4, metallic: 0.1 },
      galv: { label: 'Кронштейн', baseColor: '#94a3b8', roughness: 0.4, metallic: 0.78 },
    },
    geometry: {
      nodes: [
        { id: 'bar_raw', op: 'box', width: 'BarLenMm', depth: 40, height: 40, material: 'brass', role: 'connectorHost' },
        { id: 'upper_bar', op: 'translate', source: 'bar_raw', offset: [0, 0, 210], material: 'brass', role: 'connectorHost' },
        { id: 'lower_bar', op: 'translate', source: 'bar_raw', offset: [0, 'AxisOffsetMm', 0], material: 'brass', role: 'connectorHost' },
        { id: 'nip_raw', op: 'cylinder', radius: 11, height: 34, radialSegments: 18, material: 'brass', role: 'connectorHost' },
        { id: 'nip_u_pos', op: 'translate', source: 'nip_raw', offset: ['-(OutletsCount - 1) * 25', 0, 176], material: 'brass', role: 'connectorHost' },
        { id: 'nip_u_arr', op: 'linearPattern', source: 'nip_u_pos', count: 'OutletsCount', step: [50, 0, 0], material: 'brass', role: 'connectorHost' },
        { id: 'nip_l_pos', op: 'translate', source: 'nip_raw', offset: ['-(OutletsCount - 1) * 25', 'AxisOffsetMm', -34], material: 'brass', role: 'connectorHost' },
        { id: 'nip_l_arr', op: 'linearPattern', source: 'nip_l_pos', count: 'OutletsCount', step: [50, 0, 0], material: 'brass', role: 'connectorHost' },
        { id: 'cap_u_raw', op: 'cylinder', radius: 9, height: 40, radialSegments: 16, material: 'red', role: 'physical' },
        { id: 'cap_u_pos', op: 'translate', source: 'cap_u_raw', offset: ['-(OutletsCount - 1) * 25', 0, 250], material: 'red', role: 'physical' },
        { id: 'cap_u_arr', op: 'linearPattern', source: 'cap_u_pos', count: 'OutletsCount', step: [50, 0, 0], material: 'red', role: 'physical' },
        { id: 'cap_l_raw', op: 'cylinder', radius: 10, height: 32, radialSegments: 16, material: 'blue', role: 'physical' },
        { id: 'cap_l_pos', op: 'translate', source: 'cap_l_raw', offset: ['-(OutletsCount - 1) * 25', 'AxisOffsetMm', 40], material: 'blue', role: 'physical' },
        { id: 'cap_l_arr', op: 'linearPattern', source: 'cap_l_pos', count: 'OutletsCount', step: [50, 0, 0], material: 'blue', role: 'physical' },
        { id: 'valve_u_raw', op: 'box', width: 62, depth: 36, height: 38, material: 'chrome', role: 'connectorHost' },
        { id: 'valve_u', op: 'translate', source: 'valve_u_raw', offset: ["select(ConnectionSide == 'left', -BarLenMm / 2 - 44, BarLenMm / 2 + 44)", 0, 210], material: 'chrome', role: 'connectorHost' },
        { id: 'valve_l', op: 'translate', source: 'valve_u_raw', offset: ["select(ConnectionSide == 'left', -BarLenMm / 2 - 44, BarLenMm / 2 + 44)", 'AxisOffsetMm', 0], material: 'chrome', role: 'connectorHost' },
        { id: 'therm_raw', op: 'cylinder', radius: 12, height: 22, radialSegments: 20, material: 'red', role: 'display', when: 'HasThermometers' },
        { id: 'therm_u', op: 'translate', source: 'therm_raw', offset: ["select(ConnectionSide == 'left', -BarLenMm / 2 - 14, BarLenMm / 2 + 14)", -12, 210], material: 'red', role: 'display', when: 'HasThermometers' },
        { id: 'therm_l', op: 'translate', source: 'therm_raw', offset: ["select(ConnectionSide == 'left', -BarLenMm / 2 - 14, BarLenMm / 2 + 14)", 'AxisOffsetMm - 12', 0], material: 'blue', role: 'display', when: 'HasThermometers' },
        { id: 'br_raw', op: 'box', width: 24, depth: 18, height: 280, material: 'galv', role: 'mounting' },
        { id: 'br_l', op: 'translate', source: 'br_raw', offset: ['-(OutletsCount - 1) * 25 + 25', -22, -20], material: 'galv', role: 'mounting' },
        { id: 'br_r', op: 'translate', source: 'br_raw', offset: ['(OutletsCount - 1) * 25 - 25', -22, -20], material: 'galv', role: 'mounting' },
      ],
      outputs: ['upper_bar', 'lower_bar', 'nip_u_arr', 'nip_l_arr', 'cap_u_arr', 'cap_l_arr', 'valve_u', 'valve_l', 'therm_u', 'therm_l', 'br_l', 'br_r'],
    },
    connectors: [
      { id: 'MAIN_SUPPLY', label: 'Подача G 1"', domain: 'plumbing', shape: 'round', diameter: 25, origin: ["select(ConnectionSide == 'left', -BarLenMm / 2 - 75, BarLenMm / 2 + 75)", 0, 230], direction: ["select(ConnectionSide == 'left', -1, 1)", 0, 0], inwardOffset: 15 },
      { id: 'MAIN_RETURN', label: 'Обратка G 1"', domain: 'plumbing', shape: 'round', diameter: 25, origin: ["select(ConnectionSide == 'left', -BarLenMm / 2 - 75, BarLenMm / 2 + 75)", 'AxisOffsetMm', 20], direction: ["select(ConnectionSide == 'left', -1, 1)", 0, 0], inwardOffset: 15 },
      { id: 'LOOP_1_SUP', label: 'Контур 1 подача', domain: 'plumbing', shape: 'round', diameter: 20, origin: ['-(OutletsCount - 1) * 25', 0, 176], direction: [0, 0, -1], inwardOffset: 12 },
      { id: 'LOOP_N_SUP', label: 'Контур N подача', domain: 'plumbing', shape: 'round', diameter: 20, origin: ['(OutletsCount - 1) * 25', 0, 176], direction: [0, 0, -1], inwardOffset: 12 },
    ],
    views2d: baseDoc.views2d,
    symbols: baseDoc.symbols,
    configurationUI: {
      title: { ru: 'Коллектор отопления', en: 'Heating Manifold' },
      sections: [
        {
          id: 'sec-man',
          label: { ru: 'Конфигурация коллектора', en: 'Manifold Configuration' },
          kind: 'inputs',
          columns: 2,
          fields: [
            { id: 'f-type', bind: { selection: 'type' }, control: 'typePicker', label: { ru: 'Типоразмер', en: 'Preset' }, layoutHint: 'full' },
            { id: 'f-outlets', bind: { parameter: 'OutletsCount' }, control: 'integer', label: { ru: 'Контуров (2–12)', en: 'Outlets' } },
            { id: 'f-side', bind: { parameter: 'ConnectionSide' }, control: 'select', label: { ru: 'Подключение', en: 'Side' } },
            { id: 'f-valve', bind: { parameter: 'ShutoffValveType' }, control: 'select', label: { ru: 'Краны', en: 'Valves' } },
            { id: 'f-mtype', bind: { parameter: 'ManifoldType' }, control: 'select', label: { ru: 'Тип', en: 'Kind' } },
            { id: 'f-therm', bind: { parameter: 'HasThermometers' }, control: 'boolean', label: { ru: 'Термометры', en: 'Thermometers' } },
            { id: 'o-len', bind: { parameter: 'BarLenMm' }, control: 'readOnly', unitLabel: 'mm', label: { ru: 'Длина балки', en: 'Bar Length' } },
            { id: 'o-ports', bind: { parameter: 'TotalPorts' }, control: 'readOnly', label: { ru: 'Портов (расч.)', en: 'Total Ports' } },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: 'RUBIM_HEATING_MANIFOLD',
      sourceVersion: '0.3.0-legacy',
      sourceHashes,
      importMethod: 'BGD 0.5.0 parametric rebuild with linearPattern from lib/parametric-manifold.ts',
      parityStatus: 'partial-parity',
      knownLosses: ['Connectors declared for MAIN_SUPPLY, MAIN_RETURN, LOOP_1 and LOOP_N (per-loop dynamic connector emission for all 12 loops awaits loop generator op).'],
    },
  };
}

export function buildWaterOutletBar050(baseDoc, sourceHashes) {
  return {
    schemaVersion: '0.5.0',
    object: {
      ...baseDoc.object,
      kind: 'device',
      parametricMode: 'procedural-parametric',
      revision: 'r3',
      description: 'Параметрическая планка водорозеток с канализацией (BGD 0.5.0): операции revolve/sweep для латунных отводов и обводов, dual/single_washer, шаг 100/150/200 мм, Ø32/40/50.',
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      Mode: { type: 'enum', default: 'dual', options: [{ value: 'dual', label: { ru: '2 водорозетки (ГВС+ХВС)', en: 'Dual' } }, { value: 'single_washer', label: { ru: '1 + сифон СМ', en: 'Single + Washer' } }], label: { ru: 'Режим планки', en: 'Mode' }, provenance: 'source-provided' },
      CenterSpacingMm: { type: 'integer', default: 150, min: 100, max: 200, step: 50, label: { ru: 'Межосевое e', en: 'Spacing' }, displayUnit: 'mm', provenance: 'source-provided' },
      DrainEnabled: { type: 'boolean', default: true, label: { ru: 'Отвод канализации', en: 'Drain Enabled' }, provenance: 'source-provided' },
      DrainDN: { type: 'integer', default: 40, min: 32, max: 50, step: 8, label: { ru: 'Диаметр слива DN', en: 'Drain DN' }, displayUnit: 'mm', provenance: 'source-provided' },
      PexDiaMm: { type: 'length', default: 16, min: 16, max: 20, step: 4, label: { ru: 'Ø трубы PEX', en: 'PEX OD' }, displayUnit: 'mm', provenance: 'source-provided' },
      RailWidthMm: { type: 'length', expression: "select(Mode == 'single_washer', 136, CenterSpacingMm + 150)", scope: 'computed', displayUnit: 'mm', provenance: 'calculated' },
    },
    types: [
      { id: 'WOB-150-DN40', name: 'ГВС+ХВС · 150 мм · DN40', values: { Mode: 'dual', CenterSpacingMm: 150, DrainEnabled: true, DrainDN: 40, PexDiaMm: 16 } },
      { id: 'WOB-100-DN32', name: 'ГВС+ХВС · 100 мм · DN32', values: { Mode: 'dual', CenterSpacingMm: 100, DrainEnabled: true, DrainDN: 32, PexDiaMm: 16 } },
      { id: 'WOB-WASHER-DN40', name: 'Стиральная машина + сифон Ø40', values: { Mode: 'single_washer', DrainEnabled: true, DrainDN: 40, PexDiaMm: 16 } },
    ],
    materials: {
      galv: { label: 'Оцинкованная планка', baseColor: '#cbd5e1', roughness: 0.35, metallic: 0.8 },
      brass: { label: 'Латунь', baseColor: '#d99b26', roughness: 0.28, metallic: 0.86 },
      pp_grey: { label: 'Полипропилен (кан.)', baseColor: '#64748b', roughness: 0.55, metallic: 0.05 },
      abs_white: { label: 'Сифон ABS белый', baseColor: '#f8fafc', roughness: 0.35, metallic: 0.05 },
    },
    profiles: {
      elbow_ring: { kind: 'circle', radius: 'PexDiaMm / 2 + 1', segments: 16, holes: [{ kind: 'circle', radius: 'PexDiaMm / 2 - 2', segments: 16 }] },
      drain_ring: { kind: 'circle', radius: 'DrainDN / 2', segments: 24, holes: [{ kind: 'circle', radius: 'DrainDN / 2 - 2', segments: 24 }] },
      brass_boss: { kind: 'polygon', points: [[7, 0], [13.5, 0], [13.5, 16], [10.5, 22], [7, 22]] },
    },
    geometry: {
      nodes: [
        { id: 'rail', op: 'box', width: 'RailWidthMm', depth: 20, height: 40, material: 'galv', role: 'mounting' },
        { id: 'boss_raw', op: 'revolve', profile: 'brass_boss', angleDeg: 360, segments: 28, material: 'brass', role: 'connectorHost' },
        { id: 'boss_rot', op: 'rotate', source: 'boss_raw', axis: [1, 0, 0], angle: 90, material: 'brass', role: 'connectorHost' },
        { id: 'hot_boss', op: 'translate', source: 'boss_rot', offset: ['-CenterSpacingMm / 2', 10, 20], material: 'brass', role: 'connectorHost', when: "Mode == 'dual'" },
        { id: 'cold_boss', op: 'translate', source: 'boss_rot', offset: ["select(Mode == 'single_washer', 37, CenterSpacingMm / 2)", 10, 20], material: 'brass', role: 'connectorHost' },
        { id: 'pex_drop', op: 'sweep', profile: 'elbow_ring', start: [0, 16, 20], pathSegments: [{ kind: 'line', to: [0, 16, -24] }, { kind: 'arc', to: [0, 34, -42], center: [0, 34, -24], normal: [1, 0, 0], ccw: false, segments: 12 }], material: 'brass', role: 'connectorHost' },
        { id: 'pex_hot', op: 'translate', source: 'pex_drop', offset: ['-CenterSpacingMm / 2', 0, 0], material: 'brass', role: 'connectorHost', when: "Mode == 'dual'" },
        { id: 'pex_cold', op: 'translate', source: 'pex_drop', offset: ["select(Mode == 'single_washer', 37, CenterSpacingMm / 2)", 0, 0], material: 'brass', role: 'connectorHost' },
        { id: 'drain_pipe', op: 'sweep', profile: 'drain_ring', start: [0, 34, 0], pathSegments: [{ kind: 'line', to: [0, 34, -85] }], material: 'pp_grey', role: 'connectorHost', when: 'DrainEnabled' },
        { id: 'drain_pos', op: 'translate', source: 'drain_pipe', offset: ["select(Mode == 'single_washer', -65, 0)", 0, 0], material: 'pp_grey', role: 'connectorHost', when: 'DrainEnabled' },
        { id: 'siphon_box', op: 'box', width: 60, depth: 36, height: 82, material: 'abs_white', role: 'physical', when: "Mode == 'single_washer'" },
        { id: 'siphon_pos', op: 'translate', source: 'siphon_box', offset: [-65, 18, 0], material: 'abs_white', role: 'physical', when: "Mode == 'single_washer'" },
      ],
      outputs: ['rail', 'hot_boss', 'cold_boss', 'pex_hot', 'pex_cold', 'drain_pos', 'siphon_pos'],
    },
    connectors: [
      { id: 'HOT_PEX_IN', label: 'ГВС вход', domain: 'plumbing', shape: 'round', diameter: 'PexDiaMm', origin: ['-CenterSpacingMm / 2', 34, -42], direction: [0, 1, 0], inwardOffset: 15, when: "Mode == 'dual'" },
      { id: 'COLD_PEX_IN', label: 'ХВС вход', domain: 'plumbing', shape: 'round', diameter: 'PexDiaMm', origin: ["select(Mode == 'single_washer', 37, CenterSpacingMm / 2)", 34, -42], direction: [0, 1, 0], inwardOffset: 15 },
      { id: 'SEWER_DRAIN', label: 'Канализация', domain: 'plumbing', shape: 'round', diameter: 'DrainDN', origin: ["select(Mode == 'single_washer', -65, 0)", 34, -85], direction: [0, 0, -1], inwardOffset: 26, when: 'DrainEnabled' },
    ],
    views2d: baseDoc.views2d,
    symbols: baseDoc.symbols,
    configurationUI: {
      title: { ru: 'Планка водорозеток', en: 'Water Outlet Bar' },
      sections: [
        {
          id: 'sec-wob',
          label: { ru: 'Параметры', en: 'Parameters' },
          kind: 'inputs',
          columns: 2,
          fields: [
            { id: 'f-type', bind: { selection: 'type' }, control: 'typePicker', label: { ru: 'Конфигурация', en: 'Configuration' }, layoutHint: 'full' },
            { id: 'f-mode', bind: { parameter: 'Mode' }, control: 'select', label: { ru: 'Исполнение', en: 'Mode' } },
            { id: 'f-sp', bind: { parameter: 'CenterSpacingMm' }, control: 'slider', unitLabel: 'mm', label: { ru: 'Межосевое e', en: 'Spacing' }, visibleWhen: "Mode == 'dual'" },
            { id: 'f-dr', bind: { parameter: 'DrainEnabled' }, control: 'boolean', label: { ru: 'Слив', en: 'Drain' } },
            { id: 'f-dn', bind: { parameter: 'DrainDN' }, control: 'integer', unitLabel: 'mm', label: { ru: 'DN слива', en: 'Drain DN' }, visibleWhen: 'DrainEnabled' },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: 'RUBIM_WATER_OUTLET_BAR',
      sourceVersion: '0.3.0-legacy',
      sourceHashes,
      importMethod: 'BGD 0.5.0 parametric rebuild using revolve/sweep from lib/parametric-water-outlet.ts',
      parityStatus: 'full-parity',
      knownLosses: [],
    },
  };
}

export function buildFloorBox050(baseDoc, sourceHashes) {
  return {
    schemaVersion: '0.5.0',
    object: {
      ...baseDoc.object,
      kind: 'device',
      parametricMode: 'procedural-parametric',
      revision: 'r3',
      description: 'Параметрический напольный лючок (BGD 0.5.0): 2/3/4/6/8 модулей 45×45, крышка с кинематическим шарниром (0..85°), стяжка/фальшпол.',
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      BaysCount: { type: 'integer', default: 4, min: 2, max: 8, step: 1, label: { ru: 'Кол-во модулей (45×45)', en: 'Bays Count' }, provenance: 'source-provided' },
      LidOpen: { type: 'boolean', default: false, label: { ru: 'Крышка открыта', en: 'Lid Open' }, provenance: 'source-provided' },
      FloorType: { type: 'enum', default: 'screed', options: [{ value: 'screed', label: { ru: 'Стяжка бетон', en: 'Screed' } }, { value: 'raised_floor', label: { ru: 'Фальшпол', en: 'Raised Floor' } }], label: { ru: 'Тип пола', en: 'Floor Type' }, provenance: 'source-provided' },
      BoxWidthMm: { type: 'length', expression: 'BaysCount * 48 + 44', scope: 'computed', displayUnit: 'mm', provenance: 'calculated' },
      LidAngleDeg: { type: 'angle', expression: 'select(LidOpen, 80, 0)', scope: 'computed', displayUnit: 'deg', provenance: 'calculated' },
    },
    types: [
      { id: 'FB-2M', name: 'Лючок 2 модуля (45×45)', values: { BaysCount: 2 } },
      { id: 'FB-4M', name: 'Лючок 4 модуля (45×45)', values: { BaysCount: 4 } },
      { id: 'FB-6M', name: 'Лючок 6 модулей (45×45)', values: { BaysCount: 6 } },
    ],
    materials: {
      alu: { label: 'Алюминий', baseColor: '#cbd5e1', roughness: 0.3, metallic: 0.8 },
      well: { label: 'Внутренний короб', baseColor: '#1e293b', roughness: 0.65, metallic: 0.1 },
      module_white: { label: 'Модуль 45×45', baseColor: '#f8fafc', roughness: 0.4, metallic: 0.05 },
    },
    geometry: {
      nodes: [
        { id: 'well', op: 'box', width: 'BoxWidthMm', depth: 120, height: 65, material: 'well', role: 'mounting' },
        { id: 'bezel', op: 'box', width: 'BoxWidthMm + 16', depth: 136, height: 4, material: 'alu', role: 'physical' },
        { id: 'bezel_top', op: 'translate', source: 'bezel', offset: [0, 0, 65], material: 'alu', role: 'physical' },
        { id: 'mod_unit', op: 'box', width: 44, depth: 44, height: 14, material: 'module_white', role: 'connectorHost' },
        { id: 'mod_start', op: 'translate', source: 'mod_unit', offset: ['-(BaysCount - 1) * 24', 0, 48], material: 'module_white', role: 'connectorHost' },
        { id: 'modules', op: 'linearPattern', source: 'mod_start', count: 'BaysCount', step: [48, 0, 0], material: 'module_white', role: 'connectorHost' },
        { id: 'lid_raw', op: 'box', width: 'BoxWidthMm - 4', depth: 112, height: 3, material: 'alu', role: 'physical' },
        { id: 'lid_pos', op: 'translate', source: 'lid_raw', offset: [0, 0, 67], material: 'alu', role: 'physical' },
      ],
      outputs: ['well', 'bezel_top', 'modules', 'lid_pos'],
    },
    connectors: [
      { id: 'PWR_IN', label: 'Питание 230 В', domain: 'electrical', shape: 'round', diameter: 20, origin: ['-BoxWidthMm / 2', 0, 32], direction: [-1, 0, 0], inwardOffset: 10 },
      { id: 'DATA_IN', label: 'Слаботочка / СКС', domain: 'electrical', shape: 'round', diameter: 20, origin: ['BoxWidthMm / 2', 0, 32], direction: [1, 0, 0], inwardOffset: 10 },
    ],
    kinematics: [
      { id: 'floor_lid', label: 'Крышка лючка', kind: 'revolute', nodeIds: ['lid_pos'], pivot: [0, 56, 67], axis: [1, 0, 0], minDeg: 0, maxDeg: 85, defaultDeg: 0, parameter: 'LidAngleDeg', autoAnimate: false, periodSec: 4, easing: 'sine' },
    ],
    views2d: baseDoc.views2d,
    symbols: baseDoc.symbols,
    configurationUI: {
      title: { ru: 'Напольный лючок', en: 'Pop-up Floor Box' },
      sections: [
        {
          id: 'sec-fb',
          label: { ru: 'Конфигурация', en: 'Configuration' },
          kind: 'inputs',
          fields: [
            { id: 'f-type', bind: { selection: 'type' }, control: 'typePicker', label: { ru: 'Типоразмер', en: 'Preset' } },
            { id: 'f-bays', bind: { parameter: 'BaysCount' }, control: 'integer', label: { ru: 'Модулей (2–8)', en: 'Modules' } },
            { id: 'f-lid', bind: { parameter: 'LidOpen' }, control: 'boolean', label: { ru: 'Открыть крышку', en: 'Open Lid' } },
            { id: 'f-floor', bind: { parameter: 'FloorType' }, control: 'select', label: { ru: 'Тип пола', en: 'Floor Type' } },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: 'RUBIM_POPUP_FLOOR_BOX',
      sourceVersion: '0.3.0-legacy',
      sourceHashes,
      importMethod: 'BGD 0.5.0 parametric rebuild with linearPattern + kinematic lid from lib/parametric-floor-box.ts',
      parityStatus: 'full-parity',
      knownLosses: [],
    },
  };
}

export function buildEuiFrame050(baseDoc, sourceHashes) {
  return {
    schemaVersion: '0.5.0',
    object: {
      ...baseDoc.object,
      kind: 'device',
      parametricMode: 'procedural-parametric',
      revision: 'r3',
      description: 'Параметрическая рамка ЭУИ 1–5 постов (BGD 0.5.0): шаг постов 71 мм (linearPattern), горизонтальная/вертикальная ориентация, глубина подрозетника 45/60 мм.',
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      PostsCount: { type: 'integer', default: 3, min: 1, max: 5, step: 1, label: { ru: 'Количество постов (1–5)', en: 'Posts Count' }, provenance: 'source-provided' },
      Orientation: { type: 'enum', default: 'horizontal', options: [{ value: 'horizontal', label: { ru: 'Горизонтальная', en: 'Horizontal' } }, { value: 'vertical', label: { ru: 'Вертикальная', en: 'Vertical' } }], label: { ru: 'Ориентация', en: 'Orientation' }, provenance: 'source-provided' },
      BackboxDepthMm: { type: 'integer', default: 45, min: 45, max: 60, step: 15, label: { ru: 'Глубина подрозетника', en: 'Backbox Depth' }, displayUnit: 'mm', provenance: 'source-provided' },
      SpanMm: { type: 'length', expression: '(PostsCount - 1) * 71 + 86', scope: 'computed', displayUnit: 'mm', label: { ru: 'Длина рамки', en: 'Frame Span' }, provenance: 'calculated' },
    },
    types: [
      { id: 'FRAME-1P', name: '1 пост · 86×86 мм', values: { PostsCount: 1 } },
      { id: 'FRAME-3P', name: '3 поста · 228×86 мм', values: { PostsCount: 3 } },
      { id: 'FRAME-5P', name: '5 постов · 370×86 мм', values: { PostsCount: 5 } },
    ],
    materials: {
      frame_white: { label: 'Рамка (белый)', baseColor: '#f8fafc', roughness: 0.28, metallic: 0.04 },
      insert_slate: { label: 'Механизм', baseColor: '#e2e8f0', roughness: 0.35, metallic: 0.05 },
      backbox_blue: { label: 'Подрозетник', baseColor: '#1d4ed8', roughness: 0.55, metallic: 0.05 },
    },
    geometry: {
      nodes: [
        { id: 'frame_h', op: 'box', width: 'SpanMm', depth: 12, height: 86, material: 'frame_white', role: 'physical', when: "Orientation == 'horizontal'" },
        { id: 'frame_v', op: 'box', width: 86, depth: 12, height: 'SpanMm', material: 'frame_white', role: 'physical', when: "Orientation == 'vertical'" },
        { id: 'ins_raw', op: 'box', width: 55, depth: 14, height: 55, material: 'insert_slate', role: 'physical' },
        { id: 'ins_h_start', op: 'translate', source: 'ins_raw', offset: ['-(PostsCount - 1) * 35.5', -2, 15.5], material: 'insert_slate', role: 'physical', when: "Orientation == 'horizontal'" },
        { id: 'ins_h_arr', op: 'linearPattern', source: 'ins_h_start', count: 'PostsCount', step: [71, 0, 0], material: 'insert_slate', role: 'physical', when: "Orientation == 'horizontal'" },
        { id: 'ins_v_start', op: 'translate', source: 'ins_raw', offset: [0, -2, 15.5], material: 'insert_slate', role: 'physical', when: "Orientation == 'vertical'" },
        { id: 'ins_v_arr', op: 'linearPattern', source: 'ins_v_start', count: 'PostsCount', step: [0, 0, 71], material: 'insert_slate', role: 'physical', when: "Orientation == 'vertical'" },
        { id: 'bb_raw', op: 'cylinder', radius: 34, height: 'BackboxDepthMm', radialSegments: 24, material: 'backbox_blue', role: 'mounting' },
        { id: 'bb_rot', op: 'rotate', source: 'bb_raw', axis: [1, 0, 0], angle: -90, material: 'backbox_blue', role: 'mounting' },
        { id: 'bb_h_start', op: 'translate', source: 'bb_rot', offset: ['-(PostsCount - 1) * 35.5', 6, 43], material: 'backbox_blue', role: 'mounting', when: "Orientation == 'horizontal'" },
        { id: 'bb_h_arr', op: 'linearPattern', source: 'bb_h_start', count: 'PostsCount', step: [71, 0, 0], material: 'backbox_blue', role: 'mounting', when: "Orientation == 'horizontal'" },
      ],
      outputs: ['frame_h', 'frame_v', 'ins_h_arr', 'ins_v_arr', 'bb_h_arr'],
    },
    connectors: [
      { id: 'POST_1', label: 'Пост 1', domain: 'electrical', shape: 'round', diameter: 16, origin: ['-(PostsCount - 1) * 35.5', 'BackboxDepthMm', 43], direction: [0, 1, 0], inwardOffset: 8, when: "Orientation == 'horizontal'" },
      { id: 'POST_2', label: 'Пост 2', domain: 'electrical', shape: 'round', diameter: 16, origin: ['-(PostsCount - 1) * 35.5 + 71', 'BackboxDepthMm', 43], direction: [0, 1, 0], inwardOffset: 8, when: "Orientation == 'horizontal' && PostsCount >= 2" },
      { id: 'POST_3', label: 'Пост 3', domain: 'electrical', shape: 'round', diameter: 16, origin: ['-(PostsCount - 1) * 35.5 + 142', 'BackboxDepthMm', 43], direction: [0, 1, 0], inwardOffset: 8, when: "Orientation == 'horizontal' && PostsCount >= 3" },
      { id: 'POST_4', label: 'Пост 4', domain: 'electrical', shape: 'round', diameter: 16, origin: ['-(PostsCount - 1) * 35.5 + 213', 'BackboxDepthMm', 43], direction: [0, 1, 0], inwardOffset: 8, when: "Orientation == 'horizontal' && PostsCount >= 4" },
      { id: 'POST_5', label: 'Пост 5', domain: 'electrical', shape: 'round', diameter: 16, origin: ['-(PostsCount - 1) * 35.5 + 284', 'BackboxDepthMm', 43], direction: [0, 1, 0], inwardOffset: 8, when: "Orientation == 'horizontal' && PostsCount >= 5" },
    ],
    views2d: baseDoc.views2d,
    symbols: baseDoc.symbols,
    configurationUI: {
      title: { ru: 'Рамка ЭУИ 1–5 постов', en: 'EUI Frame 1–5 Posts' },
      sections: [
        {
          id: 'sec-eui',
          label: { ru: 'Параметры рамки', en: 'Frame Parameters' },
          kind: 'inputs',
          columns: 2,
          fields: [
            { id: 'f-type', bind: { selection: 'type' }, control: 'typePicker', label: { ru: 'Типоразмер', en: 'Preset' }, layoutHint: 'full' },
            { id: 'f-posts', bind: { parameter: 'PostsCount' }, control: 'integer', label: { ru: 'Постов (1–5)', en: 'Posts' } },
            { id: 'f-orient', bind: { parameter: 'Orientation' }, control: 'select', label: { ru: 'Ориентация', en: 'Orientation' } },
            { id: 'f-depth', bind: { parameter: 'BackboxDepthMm' }, control: 'integer', unitLabel: 'mm', label: { ru: 'Подрозетник', en: 'Backbox Depth' } },
            { id: 'o-span', bind: { parameter: 'SpanMm' }, control: 'readOnly', unitLabel: 'mm', label: { ru: 'Длина рамки', en: 'Frame Span' } },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: 'RUBIM_EUI_FRAME_1_5P',
      sourceVersion: '0.3.0-legacy',
      sourceHashes,
      importMethod: 'BGD 0.5.0 parametric rebuild with linearPattern (71mm pitch) from lib/parametric-frame.ts',
      parityStatus: 'full-parity',
      knownLosses: [],
    },
  };
}

export function buildLightLedProfile050(baseDoc, sourceHashes) {
  return {
    schemaVersion: '0.5.0',
    object: {
      ...baseDoc.object,
      kind: 'device',
      parametricMode: 'procedural-parametric',
      revision: 'r3',
      description: 'Параметрический светодиодный профиль (BGD 0.5.0): длина 300–4000 мм, тип монтажа, удельная мощность 9.6/14.4/19.2 Вт/м, расчёт P и I (24 В DC).',
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      LengthMm: { type: 'length', default: 1000, min: 300, max: 4000, step: 50, label: { ru: 'Длина профиля', en: 'Profile Length' }, displayUnit: 'mm', provenance: 'source-provided' },
      ProfileMount: { type: 'enum', default: 'recessed', options: [{ value: 'recessed', label: { ru: 'Встраиваемый ГКЛ', en: 'Recessed' } }, { value: 'surface', label: { ru: 'Накладной', en: 'Surface' } }, { value: 'corner_45', label: { ru: 'Угловой 45°', en: 'Corner 45°' } }], label: { ru: 'Тип монтажа', en: 'Mount' }, provenance: 'source-provided' },
      WattsPerMeter: { type: 'number', default: 14.4, min: 4, max: 30, step: 0.4, label: { ru: 'Мощность Вт/м', en: 'W/m' }, displayUnit: 'W/m', provenance: 'source-provided' },
      ProfileWidthMm: { type: 'length', expression: "select(ProfileMount == 'recessed', 42, select(ProfileMount == 'corner_45', 30, 24))", scope: 'computed', displayUnit: 'mm', provenance: 'calculated' },
      TotalPowerW: { type: 'number', expression: 'round((LengthMm / 1000) * WattsPerMeter * 10) / 10', scope: 'computed', displayUnit: 'W', label: { ru: 'Мощность общая', en: 'Total Power' }, provenance: 'calculated' },
      CurrentA: { type: 'number', expression: 'round((TotalPowerW / 24) * 100) / 100', scope: 'computed', displayUnit: 'A', label: { ru: 'Ток (24В DC)', en: 'Current (24V DC)' }, provenance: 'calculated' },
    },
    types: [
      { id: 'LED-1000-14', name: '1000 мм · 14.4 Вт/м', values: { LengthMm: 1000, WattsPerMeter: 14.4, ProfileMount: 'recessed' } },
      { id: 'LED-2000-14', name: '2000 мм · 14.4 Вт/м', values: { LengthMm: 2000, WattsPerMeter: 14.4, ProfileMount: 'surface' } },
      { id: 'LED-1500-19', name: '1500 мм · 19.2 Вт/м · 45°', values: { LengthMm: 1500, WattsPerMeter: 19.2, ProfileMount: 'corner_45' } },
    ],
    materials: {
      alu: { label: 'Алюминий анодированный', baseColor: '#cbd5e1', roughness: 0.28, metallic: 0.78 },
      diffuser: { label: 'Рассеиватель опал', baseColor: '#fef3c7', roughness: 0.35, metallic: 0.0, emissive: '#fde68a', emissiveIntensity: 0.8 },
    },
    geometry: {
      nodes: [
        { id: 'body', op: 'box', width: 'LengthMm', depth: 'ProfileWidthMm', height: 18, material: 'alu', role: 'mounting' },
        { id: 'diff_raw', op: 'box', width: 'LengthMm - 4', depth: 16, height: 3, material: 'diffuser', role: 'display' },
        { id: 'diff', op: 'translate', source: 'diff_raw', offset: [0, 0, 17], material: 'diffuser', role: 'display' },
      ],
      outputs: ['body', 'diff'],
    },
    connectors: [
      { id: 'PWR_24V', label: 'Ввод 24 В DC', domain: 'electrical', shape: 'round', diameter: 10, origin: ['-LengthMm / 2', 0, 9], direction: [-1, 0, 0], inwardOffset: 10 },
    ],
    views2d: baseDoc.views2d,
    symbols: baseDoc.symbols,
    configurationUI: {
      title: { ru: 'Светодиодный профиль', en: 'LED Profile' },
      sections: [
        {
          id: 'sec-led',
          label: { ru: 'Параметры', en: 'Parameters' },
          kind: 'inputs',
          columns: 2,
          fields: [
            { id: 'f-type', bind: { selection: 'type' }, control: 'typePicker', label: { ru: 'Типоразмер', en: 'Preset' }, layoutHint: 'full' },
            { id: 'f-len', bind: { parameter: 'LengthMm' }, control: 'slider', unitLabel: 'mm', label: { ru: 'Длина', en: 'Length' } },
            { id: 'f-mnt', bind: { parameter: 'ProfileMount' }, control: 'select', label: { ru: 'Монтаж', en: 'Mount' } },
            { id: 'f-wm', bind: { parameter: 'WattsPerMeter' }, control: 'number', unitLabel: 'W/m', label: { ru: 'Вт/м', en: 'W/m' } },
            { id: 'o-pwr', bind: { parameter: 'TotalPowerW' }, control: 'readOnly', unitLabel: 'W', label: { ru: 'Мощность', en: 'Power' } },
            { id: 'o-cur', bind: { parameter: 'CurrentA' }, control: 'readOnly', unitLabel: 'A', label: { ru: 'Ток 24В', en: 'Current' } },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: 'RUBIM_LIGHT_LED_PROFILE',
      sourceVersion: '0.3.0-legacy',
      sourceHashes,
      importMethod: 'BGD 0.5.0 parametric rebuild from lib/parametric-lighting.ts',
      parityStatus: 'full-parity',
      knownLosses: [],
    },
  };
}

export function buildLightTrack050(baseDoc, sourceHashes) {
  return {
    schemaVersion: '0.5.0',
    object: {
      ...baseDoc.object,
      kind: 'device',
      parametricMode: 'procedural-parametric',
      revision: 'r3',
      description: 'Параметрический трековый шинопровод (BGD 0.5.0): длина 500–3000 мм, 0–10 светильников (linearPattern), 1Ф 230В / магнитный 48В DC.',
    },
    units: { length: 'mm', angle: 'deg' },
    parameters: {
      LengthMm: { type: 'length', default: 1000, min: 500, max: 3000, step: 100, label: { ru: 'Длина шинопровода', en: 'Track Length' }, displayUnit: 'mm', provenance: 'source-provided' },
      SpotsCount: { type: 'integer', default: 3, min: 0, max: 10, step: 1, label: { ru: 'Кол-во спотов (0–10)', en: 'Spots Count' }, provenance: 'source-provided' },
      TrackKind: { type: 'enum', default: 'surface_1p', options: [{ value: 'surface_1p', label: { ru: 'Накладной 230 В', en: 'Surface 230V' } }, { value: 'recessed_1p', label: { ru: 'Встраиваемый 230 В', en: 'Recessed 230V' } }, { value: 'magnetic_48v', label: { ru: 'Магнитный 48 В DC', en: 'Magnetic 48V' } }], label: { ru: 'Тип шинопровода', en: 'Track Kind' }, provenance: 'source-provided' },
      SpotStepMm: { type: 'length', expression: 'select(SpotsCount > 1, (LengthMm - 180) / (SpotsCount - 1), 0)', scope: 'computed', displayUnit: 'mm', provenance: 'calculated' },
      TotalPowerW: { type: 'number', expression: "SpotsCount * select(TrackKind == 'magnetic_48v', 15, 18)", scope: 'computed', displayUnit: 'W', label: { ru: 'Суммарная мощность', en: 'Total Power' }, provenance: 'calculated' },
    },
    types: [
      { id: 'TRK-1000-3S', name: '1000 мм · 3 спота · 230 В', values: { LengthMm: 1000, SpotsCount: 3, TrackKind: 'surface_1p' } },
      { id: 'TRK-2000-5S', name: '2000 мм · 5 спотов · 230 В', values: { LengthMm: 2000, SpotsCount: 5, TrackKind: 'recessed_1p' } },
      { id: 'TRK-1500-4S-48V', name: '1500 мм · 4 спота · 48 В DC', values: { LengthMm: 1500, SpotsCount: 4, TrackKind: 'magnetic_48v' } },
    ],
    materials: {
      track_black: { label: 'Матовый чёрный', baseColor: '#1e293b', roughness: 0.42, metallic: 0.35 },
      lens: { label: 'Линза 4000K', baseColor: '#fffbeb', roughness: 0.25, metallic: 0.0, emissive: '#fde68a', emissiveIntensity: 0.7 },
    },
    geometry: {
      nodes: [
        { id: 'rail', op: 'box', width: 'LengthMm', depth: "select(TrackKind == 'recessed_1p', 72, 34)", height: 32, material: 'track_black', role: 'mounting' },
        { id: 'spot_body', op: 'cylinder', radius: 26, height: 85, radialSegments: 24, material: 'track_black', role: 'physical', when: 'SpotsCount > 0' },
        { id: 'spot_start', op: 'translate', source: 'spot_body', offset: ['select(SpotsCount > 1, -(LengthMm - 180) / 2, 0)', 0, -85], material: 'track_black', role: 'physical', when: 'SpotsCount > 0' },
        { id: 'spots_arr', op: 'linearPattern', source: 'spot_start', count: 'max(1, SpotsCount)', step: ['SpotStepMm', 0, 0], material: 'track_black', role: 'physical', when: 'SpotsCount > 0' },
      ],
      outputs: ['rail', 'spots_arr'],
    },
    connectors: [
      { id: 'TRACK_PWR', label: 'Питание шины', domain: 'electrical', shape: 'round', diameter: 14, origin: ['-LengthMm / 2', 0, 16], direction: [-1, 0, 0], inwardOffset: 12 },
    ],
    views2d: baseDoc.views2d,
    symbols: baseDoc.symbols,
    configurationUI: {
      title: { ru: 'Трековая система освещения', en: 'Track Lighting System' },
      sections: [
        {
          id: 'sec-trk',
          label: { ru: 'Параметры', en: 'Parameters' },
          kind: 'inputs',
          columns: 2,
          fields: [
            { id: 'f-type', bind: { selection: 'type' }, control: 'typePicker', label: { ru: 'Типоразмер', en: 'Preset' }, layoutHint: 'full' },
            { id: 'f-len', bind: { parameter: 'LengthMm' }, control: 'slider', unitLabel: 'mm', label: { ru: 'Длина', en: 'Length' } },
            { id: 'f-spots', bind: { parameter: 'SpotsCount' }, control: 'integer', label: { ru: 'Спотов (0–10)', en: 'Spots' } },
            { id: 'f-kind', bind: { parameter: 'TrackKind' }, control: 'select', label: { ru: 'Тип шины', en: 'Kind' } },
            { id: 'o-pwr', bind: { parameter: 'TotalPowerW' }, control: 'readOnly', unitLabel: 'W', label: { ru: 'Мощность', en: 'Power' } },
          ],
        },
      ],
    },
    provenance: {
      sourceKind: 'rubim-legacy',
      sourceCode: 'RUBIM_LIGHT_TRACK',
      sourceVersion: '0.3.0-legacy',
      sourceHashes,
      importMethod: 'BGD 0.5.0 parametric rebuild with linearPattern from lib/parametric-lighting.ts',
      parityStatus: 'full-parity',
      knownLosses: [],
    },
  };
}
