import fs from 'node:fs';

const s = JSON.parse(fs.readFileSync('spec/0.4/bgd.schema.json', 'utf8'));
s.$id = 'https://bgd-spec.local/schemas/0.5/bgd.schema.json';
s.title = 'BGD Document 0.5.0';
s.description =
  'BIM Geometry Definition declarative standard (v0.5.0): extends 0.4.0 with contour profiles (line/arc), revolve, sweep, loft, chamfer, fillet, helix, circularPattern, conditional when guards, semantic anchors, sketchConstraints contract, assembly mates, configuration-aware BOM, and exact interchange asset invalidation.';
s.properties.schemaVersion = { const: '0.5.0' };
s.properties.anchors = {
  type: 'object',
  additionalProperties: { $ref: '#/$defs/anchorDef' },
};
s.properties.sketchConstraints = {
  type: 'array',
  maxItems: 64,
  items: { $ref: '#/$defs/sketchConstraintDef' },
};

// Allow optional 'when' guard on every existing geometryNode branch
for (const branch of s.$defs.geometryNode.oneOf) {
  branch.properties.when = { type: 'string', minLength: 1, maxLength: 512 };
}

// Add 'contour' profile (ordered line + arc segments)
s.$defs.contourSegment = {
  oneOf: [
    {
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'to'],
      properties: {
        kind: { const: 'line' },
        to: { $ref: '#/$defs/vec2Expr' },
      },
    },
    {
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'to'],
      properties: {
        kind: { const: 'arc' },
        to: { $ref: '#/$defs/vec2Expr' },
        radius: { $ref: '#/$defs/scalarExpr' },
        center: { $ref: '#/$defs/vec2Expr' },
        largeArc: { type: 'boolean' },
        ccw: { type: 'boolean' },
        segments: { $ref: '#/$defs/scalarExpr' },
      },
    },
  ],
};

s.$defs.profile.oneOf.push({
  type: 'object',
  additionalProperties: false,
  required: ['kind', 'start', 'segments'],
  properties: {
    id: { type: 'string', maxLength: 120 },
    kind: { const: 'contour' },
    start: { $ref: '#/$defs/vec2Expr' },
    segments: {
      type: 'array',
      minItems: 2,
      maxItems: 128,
      items: { $ref: '#/$defs/contourSegment' },
    },
    holes: {
      type: 'array',
      maxItems: 32,
      items: { $ref: '#/$defs/profileHole' },
    },
  },
});

// Add 3D sweep path segment defs
s.$defs.sweepPathSegment = {
  oneOf: [
    {
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'to'],
      properties: {
        kind: { const: 'line' },
        to: { $ref: '#/$defs/vec3Expr' },
      },
    },
    {
      type: 'object',
      additionalProperties: false,
      required: ['kind', 'to', 'center', 'normal'],
      properties: {
        kind: { const: 'arc' },
        to: { $ref: '#/$defs/vec3Expr' },
        center: { $ref: '#/$defs/vec3Expr' },
        normal: { $ref: '#/$defs/vec3Expr' },
        ccw: { type: 'boolean' },
        segments: { $ref: '#/$defs/scalarExpr' },
      },
    },
  ],
};

// Add v0.5 geometry operations
s.$defs.geometryNode.oneOf.push(
  {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'op', 'profile'],
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 120 },
      op: { const: 'revolve' },
      label: { type: 'string', maxLength: 160 },
      profile: { type: 'string', minLength: 1, maxLength: 120 },
      axisOrigin: { $ref: '#/$defs/vec3Expr' },
      axisDirection: { $ref: '#/$defs/vec3Expr' },
      angleDeg: { $ref: '#/$defs/scalarExpr' },
      segments: { $ref: '#/$defs/scalarExpr' },
      material: { type: 'string', maxLength: 120 },
      role: { $ref: '#/$defs/semanticRole' },
      when: { type: 'string', minLength: 1, maxLength: 512 },
    },
  },
  {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'op', 'profile'],
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 120 },
      op: { const: 'sweep' },
      label: { type: 'string', maxLength: 160 },
      profile: { type: 'string', minLength: 1, maxLength: 120 },
      start: { $ref: '#/$defs/vec3Expr' },
      pathSegments: {
        type: 'array',
        minItems: 1,
        maxItems: 64,
        items: { $ref: '#/$defs/sweepPathSegment' },
      },
      points: {
        type: 'array',
        minItems: 2,
        maxItems: 128,
        items: { $ref: '#/$defs/vec3Expr' },
      },
      twistDeg: { $ref: '#/$defs/scalarExpr' },
      miterLimit: { $ref: '#/$defs/scalarExpr' },
      segmentsPerArc: { $ref: '#/$defs/scalarExpr' },
      material: { type: 'string', maxLength: 120 },
      role: { $ref: '#/$defs/semanticRole' },
      when: { type: 'string', minLength: 1, maxLength: 512 },
    },
  },
  {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'op', 'sections'],
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 120 },
      op: { const: 'loft' },
      label: { type: 'string', maxLength: 160 },
      sections: {
        type: 'array',
        minItems: 2,
        maxItems: 16,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['profile'],
          properties: {
            profile: { type: 'string', minLength: 1, maxLength: 120 },
            elevationZ: { $ref: '#/$defs/scalarExpr' },
            origin: { $ref: '#/$defs/vec3Expr' },
            normal: { $ref: '#/$defs/vec3Expr' },
            rotationDeg: { $ref: '#/$defs/scalarExpr' },
          },
        },
      },
      closed: { type: 'boolean' },
      ruled: { type: 'boolean' },
      material: { type: 'string', maxLength: 120 },
      role: { $ref: '#/$defs/semanticRole' },
      when: { type: 'string', minLength: 1, maxLength: 512 },
    },
  },
  {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'op', 'source', 'count', 'axisOrigin', 'axisDirection'],
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 120 },
      op: { const: 'circularPattern' },
      label: { type: 'string', maxLength: 160 },
      source: { type: 'string', minLength: 1, maxLength: 120 },
      count: { $ref: '#/$defs/scalarExpr' },
      axisOrigin: { $ref: '#/$defs/vec3Expr' },
      axisDirection: { $ref: '#/$defs/vec3Expr' },
      totalAngleDeg: { $ref: '#/$defs/scalarExpr' },
      includeEnd: { type: 'boolean' },
      material: { type: 'string', maxLength: 120 },
      role: { $ref: '#/$defs/semanticRole' },
      when: { type: 'string', minLength: 1, maxLength: 512 },
    },
  },
  {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'op', 'source', 'size'],
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 120 },
      op: { enum: ['chamfer', 'fillet'] },
      label: { type: 'string', maxLength: 160 },
      source: { type: 'string', minLength: 1, maxLength: 120 },
      edgeSelection: { enum: ['top', 'bottom', 'both', 'all-planar'] },
      size: { $ref: '#/$defs/scalarExpr' },
      segments: { $ref: '#/$defs/scalarExpr' },
      material: { type: 'string', maxLength: 120 },
      role: { $ref: '#/$defs/semanticRole' },
      when: { type: 'string', minLength: 1, maxLength: 512 },
    },
  },
  {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'op', 'pitch', 'majorRadius', 'minorRadius'],
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 120 },
      op: { const: 'helix' },
      label: { type: 'string', maxLength: 160 },
      axisOrigin: { $ref: '#/$defs/vec3Expr' },
      axisDirection: { $ref: '#/$defs/vec3Expr' },
      pitch: { $ref: '#/$defs/scalarExpr' },
      turns: { $ref: '#/$defs/scalarExpr' },
      length: { $ref: '#/$defs/scalarExpr' },
      majorRadius: { $ref: '#/$defs/scalarExpr' },
      minorRadius: { $ref: '#/$defs/scalarExpr' },
      hand: { enum: ['right', 'left'] },
      representationMode: { enum: ['simplified', 'detailed'] },
      threadRef: { type: 'string', maxLength: 120 },
      segmentsPerTurn: { $ref: '#/$defs/scalarExpr' },
      material: { type: 'string', maxLength: 120 },
      role: { $ref: '#/$defs/semanticRole' },
      when: { type: 'string', minLength: 1, maxLength: 512 },
    },
  }
);

// Anchors & connector anchor binding + when guard
s.$defs.anchorDef = {
  type: 'object',
  additionalProperties: false,
  required: ['origin', 'normal'],
  properties: {
    origin: { $ref: '#/$defs/vec3Expr' },
    normal: { $ref: '#/$defs/vec3Expr' },
    up: { $ref: '#/$defs/vec3Expr' },
    sourceNodeId: { type: 'string', maxLength: 120 },
    role: { $ref: '#/$defs/semanticRole' },
    when: { type: 'string', minLength: 1, maxLength: 512 },
  },
};

s.$defs.connector.oneOf = [
  {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'domain', 'shape', 'diameter'],
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 120 },
      label: { type: 'string', maxLength: 160 },
      domain: { enum: ['hvac', 'plumbing', 'electrical', 'mechanical', 'generic'] },
      shape: { const: 'round' },
      diameter: { $ref: '#/$defs/scalarExpr' },
      origin: { $ref: '#/$defs/vec3Expr' },
      direction: { $ref: '#/$defs/vec3Expr' },
      anchor: { type: 'string', minLength: 1, maxLength: 120 },
      inwardOffset: { $ref: '#/$defs/scalarExpr' },
      when: { type: 'string', minLength: 1, maxLength: 512 },
    },
  },
  {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'domain', 'shape', 'width', 'height'],
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 120 },
      label: { type: 'string', maxLength: 160 },
      domain: { enum: ['hvac', 'plumbing', 'electrical', 'mechanical', 'generic'] },
      shape: { const: 'rect' },
      width: { $ref: '#/$defs/scalarExpr' },
      height: { $ref: '#/$defs/scalarExpr' },
      origin: { $ref: '#/$defs/vec3Expr' },
      direction: { $ref: '#/$defs/vec3Expr' },
      up: { $ref: '#/$defs/vec3Expr' },
      anchor: { type: 'string', minLength: 1, maxLength: 120 },
      inwardOffset: { $ref: '#/$defs/scalarExpr' },
      when: { type: 'string', minLength: 1, maxLength: 512 },
    },
  },
];

// Sketch constraints contract
s.$defs.sketchConstraintDef = {
  type: 'object',
  additionalProperties: false,
  required: ['id', 'kind', 'targets'],
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 120 },
    kind: { enum: ['distance', 'angle', 'coincident', 'parallel', 'perpendicular', 'concentric'] },
    targets: {
      type: 'array',
      minItems: 1,
      maxItems: 4,
      items: { type: 'string', minLength: 1, maxLength: 120 },
    },
    value: { $ref: '#/$defs/scalarExpr' },
    tolerance: { type: 'number', minimum: 0 },
    note: { type: 'string', maxLength: 300 },
  },
};

// Assembly mates, instance when guard, enriched BOM & asset invalidation
s.$defs.assemblyDef.properties.instances.items.properties.when = {
  type: 'string',
  minLength: 1,
  maxLength: 512,
};
s.$defs.assemblyDef.properties.mates = {
  type: 'array',
  maxItems: 64,
  items: {
    type: 'object',
    additionalProperties: false,
    required: ['id', 'kind', 'parentInstanceId', 'parentAnchor', 'childInstanceId', 'childAnchor'],
    properties: {
      id: { type: 'string', minLength: 1, maxLength: 120 },
      kind: { enum: ['fixed', 'revolute', 'prismatic', 'rigid'] },
      parentInstanceId: { type: 'string', minLength: 1, maxLength: 120 },
      parentAnchor: { type: 'string', minLength: 1, maxLength: 120 },
      childInstanceId: { type: 'string', minLength: 1, maxLength: 120 },
      childAnchor: { type: 'string', minLength: 1, maxLength: 120 },
      axis: { $ref: '#/$defs/vec3Expr' },
      min: { type: 'number' },
      max: { type: 'number' },
      initialValue: { type: 'number' },
      parameter: { type: 'string', maxLength: 120 },
    },
  },
};
s.$defs.assemblyDef.properties.bom.items.properties.revision = { type: 'string', maxLength: 64 };
s.$defs.assemblyDef.properties.bom.items.properties.typeId = { type: 'string', maxLength: 120 };
s.$defs.assemblyDef.properties.bom.items.properties.overridesHash = { type: 'string', maxLength: 64 };
s.$defs.assemblyDef.properties.bom.items.properties.instanceIds = {
  type: 'array',
  items: { type: 'string' },
};

s.$defs.assetRefDef.properties.invalidateOnParameters = {
  type: 'array',
  maxItems: 32,
  items: { type: 'string', minLength: 1, maxLength: 120 },
};
s.$defs.assetRefDef.properties.transform = {
  type: 'object',
  additionalProperties: false,
  properties: {
    translationMm: { $ref: '#/$defs/vec3Expr' },
    rotationDeg: { $ref: '#/$defs/vec3Expr' },
  },
};

// Also allow optional 'when' on vector primitives
for (const vp of s.$defs.vectorPrimitive.oneOf) {
  vp.properties.when = { type: 'string', minLength: 1, maxLength: 512 };
}

fs.mkdirSync('spec/0.5', { recursive: true });
fs.mkdirSync('spec/0.5/examples', { recursive: true });
fs.writeFileSync('spec/0.5/bgd.schema.json', `${JSON.stringify(s, null, 2)}\n`, 'utf8');
console.log('Generated spec/0.5/bgd.schema.json bytes:', fs.statSync('spec/0.5/bgd.schema.json').size);
