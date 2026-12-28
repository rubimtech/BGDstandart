export interface InvalidFixtureEntry {
  id: string;
  title: string;
  expectedCode: string;
  description: string;
  rawJson: string;
}

/**
 * Explicitly segregated invalid BGD fixtures for conformance tests and Playground diagnostics mode.
 * Never exposed inside the normal data-driven catalog.
 */
export const INVALID_BGD_FIXTURES: InvalidFixtureEntry[] = [
  {
    id: 'invalid-unknown-op',
    title: 'Неизвестная операция (sweep)',
    expectedCode: 'SCHEMA_VALIDATION_ERROR',
    description: 'Документ использует неподдерживаемую операцию sweep.',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.2.0',
        object: { id: 'bad-op', name: 'Bad Op', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: { W: { type: 'length', default: 100 } },
        geometry: { nodes: [{ id: 'n1', op: 'sweep', path: 'p1' }], outputs: ['n1'] },
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-param-cycle',
    title: 'Цикл в формулах параметров',
    expectedCode: 'PARAMETER_CYCLE',
    description: 'Параметр A зависит от B, а B зависит от A.',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.2.0',
        object: { id: 'bad-cycle', name: 'Param Cycle', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: {
          A: { type: 'length', expression: 'B + 10' },
          B: { type: 'length', expression: 'A * 2' },
        },
        geometry: { nodes: [{ id: 'b', op: 'box', width: 'A', depth: 50, height: 50 }], outputs: ['b'] },
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-geometry-cycle',
    title: 'Цикл в DAG геометрии',
    expectedCode: 'GEOMETRY_CYCLE',
    description: 'Узел t1 ссылается на t2, который ссылается обратно на t1.',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.2.0',
        object: { id: 'bad-dag', name: 'DAG Cycle', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: { W: { type: 'length', default: 100 } },
        geometry: {
          nodes: [
            { id: 't1', op: 'translate', source: 't2', offset: [10, 0, 0] },
            { id: 't2', op: 'translate', source: 't1', offset: [0, 10, 0] },
          ],
          outputs: ['t1'],
        },
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-forbidden-expr',
    title: 'Запрещённое выражение (eval)',
    expectedCode: 'EXPR_FORBIDDEN_IDENTIFIER',
    description: 'Попытка вызова eval() внутри выражения параметра.',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.2.0',
        object: { id: 'bad-expr', name: 'Forbidden Expr', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: {
          W: { type: 'length', default: 100 },
          Evil: { type: 'length', expression: 'eval(10)' },
        },
        geometry: { nodes: [{ id: 'b', op: 'box', width: 'W', depth: 'Evil', height: 50 }], outputs: ['b'] },
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-unsupported-version',
    title: 'Неподдерживаемая версия схемы (9.9.0)',
    expectedCode: 'UNSUPPORTED_SCHEMA_VERSION',
    description: 'Неизвестная версия BGD должна отклоняться с явным кодом.',
    rawJson: JSON.stringify(
      {
        schemaVersion: '9.9.0',
        object: { id: 'bad-ver', name: 'Bad Version', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: {},
        geometry: { nodes: [{ id: 'b', op: 'box', width: 100, depth: 100, height: 100 }], outputs: ['b'] },
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-zero-rotate-axis',
    title: 'Нулевая ось rotate',
    expectedCode: 'ZERO_ROTATION_AXIS',
    description: 'Вектор оси поворота [0, 0, 0] запрещён.',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.2.0',
        object: { id: 'bad-axis', name: 'Zero Axis', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: { W: { type: 'length', default: 100 } },
        geometry: {
          nodes: [
            { id: 'b', op: 'box', width: 'W', depth: 'W', height: 40 },
            { id: 'r', op: 'rotate', source: 'b', axis: [0, 0, 0], angle: 45 },
          ],
          outputs: ['r'],
        },
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-pattern-limit',
    title: 'Превышение лимита linearPattern count',
    expectedCode: 'PATTERN_LIMIT_EXCEEDED',
    description: 'count=200 превышает защитный лимит ядра (32).',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.2.0',
        object: { id: 'bad-count', name: 'Pattern Limit', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: { W: { type: 'length', default: 20 } },
        geometry: {
          nodes: [
            { id: 'b', op: 'box', width: 'W', depth: 'W', height: 'W' },
            { id: 'p', op: 'linearPattern', source: 'b', count: 200, step: [30, 0, 0] },
          ],
          outputs: ['p'],
        },
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-self-intersecting-profile',
    title: 'Самопересекающийся профиль',
    expectedCode: 'PROFILE_SELF_INTERSECTION',
    description: 'Полигон в форме «бабочки» пересекает сам себя.',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.2.0',
        object: { id: 'bad-prof', name: 'Self-Intersecting Profile', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: {},
        profiles: {
          bowtie: {
            kind: 'polygon',
            points: [[0, 0], [100, 100], [100, 0], [0, 100]],
          },
        },
        geometry: {
          nodes: [{ id: 'e', op: 'extrude', profile: 'bowtie', height: 50 }],
          outputs: ['e'],
        },
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-missing-material',
    title: 'Отсутствующий материал',
    expectedCode: 'UNKNOWN_MATERIAL',
    description: 'Узел ссылается на несуществующий ID материала.',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.2.0',
        object: { id: 'bad-mat', name: 'Missing Material', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: {},
        materials: {},
        geometry: {
          nodes: [{ id: 'b', op: 'box', width: 100, depth: 80, height: 60, material: 'titanium_missing' }],
          outputs: ['b'],
        },
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-missing-output',
    title: 'Отсутствующий узел в outputs',
    expectedCode: 'MISSING_OUTPUT_REF',
    description: 'Массив outputs ссылается на несуществующий узел.',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.2.0',
        object: { id: 'bad-out', name: 'Missing Output', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: {},
        geometry: {
          nodes: [{ id: 'b', op: 'box', width: 100, depth: 80, height: 60 }],
          outputs: ['ghost_node'],
        },
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-non-ortho-connector',
    title: 'Неортогональный прямоугольный коннектор',
    expectedCode: 'NON_ORTHOGONAL_CONNECTOR_UP',
    description: 'Вектор up не перпендикулярен direction.',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.2.0',
        object: { id: 'bad-conn', name: 'Bad Rect Connector', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: {},
        geometry: { nodes: [{ id: 'b', op: 'box', width: 200, depth: 200, height: 200 }], outputs: ['b'] },
        connectors: [
          {
            id: 'c1',
            domain: 'hvac',
            shape: 'rect',
            width: 200,
            height: 200,
            origin: [0, 0, 0],
            direction: [0, 0, -1],
            up: [0, 0.5, 0.5],
          },
        ],
      },
      null,
      2
    ),
  },
  {
    id: 'invalid-zero-connector-dir',
    title: 'Нулевой вектор direction у коннектора',
    expectedCode: 'ZERO_CONNECTOR_DIRECTION',
    description: 'Направление коннектора равно [0, 0, 0].',
    rawJson: JSON.stringify(
      {
        schemaVersion: '0.1.0',
        object: { id: 'bad-dir', name: 'Zero Dir', category: 'bgd.test' },
        units: { length: 'mm', angle: 'deg' },
        parameters: {},
        geometry: { nodes: [{ id: 'b', op: 'box', width: 100, depth: 100, height: 100 }], outputs: ['b'] },
        connectors: [
          { id: 'c1', domain: 'hvac', shape: 'round', diameter: 100, origin: [0, 0, 0], direction: [0, 0, 0] },
        ],
      },
      null,
      2
    ),
  },
];
