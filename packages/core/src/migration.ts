import type { BgdDocument, MigrationReport } from './types';

/**
 * Normalizes a validated BGD 0.1.0, 0.2.0, 0.3.0, or 0.4.0 document into the 0.5.0 runtime structure
 * without mutating the caller's object or silently overwriting sourceSchemaVersion.
 */
export function normalizeToLatest(doc: BgdDocument): {
  normalized: BgdDocument;
  report: MigrationReport;
} {
  const cloned = JSON.parse(JSON.stringify(doc)) as BgdDocument;

  if (doc.schemaVersion === '0.5.0' || doc.schemaVersion === '0.6.0') {
    return {
      normalized: cloned,
      report: {
        migrated: false,
        fromVersion: doc.schemaVersion,
        toVersion: doc.schemaVersion,
        preservedSchemaVersion: doc.schemaVersion,
        changes: [],
        losses: [],
      },
    };
  }

  const changes: Array<{ path: string; note: string }> = [];
  if (!cloned.profiles) {
    cloned.profiles = {};
    changes.push({ path: '/profiles', note: 'Initialized empty profiles map for v0.5 IR pipeline' });
  }
  if (!cloned.materials) {
    cloned.materials = {};
    changes.push({ path: '/materials', note: 'Initialized empty materials map for v0.5 IR pipeline' });
  }
  if (!cloned.constraints) {
    cloned.constraints = [];
    changes.push({ path: '/constraints', note: 'Initialized empty constraints array for v0.5 IR pipeline' });
  }
  if (!cloned.views2d) {
    cloned.views2d = {};
    changes.push({ path: '/views2d', note: 'Initialized empty views2d map for v0.5 IR pipeline' });
  }
  if (!cloned.symbols) {
    cloned.symbols = {};
    changes.push({ path: '/symbols', note: 'Initialized empty symbols map for v0.5 IR pipeline' });
  }
  if (!cloned.kinematics) {
    cloned.kinematics = [];
    changes.push({ path: '/kinematics', note: 'Initialized empty kinematics list for v0.5 IR pipeline' });
  }
  if (!cloned.flows) {
    cloned.flows = [];
    changes.push({ path: '/flows', note: 'Initialized empty flows list for v0.5 IR pipeline' });
  }
  if (!cloned.decals) {
    cloned.decals = [];
    changes.push({ path: '/decals', note: 'Initialized empty decals list for v0.5 IR pipeline' });
  }
  if (!cloned.signals) {
    cloned.signals = {};
    changes.push({ path: '/signals', note: 'Initialized empty signals map for v0.5 IR pipeline' });
  }
  if (!cloned.displays) {
    cloned.displays = [];
    changes.push({ path: '/displays', note: 'Initialized empty displays list for v0.5 IR pipeline' });
  }
  if (!cloned.assets) {
    cloned.assets = [];
    changes.push({ path: '/assets', note: 'Initialized empty assets list for v0.5 IR pipeline' });
  }
  if (!cloned.anchors) {
    cloned.anchors = {};
    changes.push({ path: '/anchors', note: 'Initialized empty anchors map for v0.5 IR pipeline' });
  }
  if (!cloned.sketchConstraints) {
    cloned.sketchConstraints = [];
    changes.push({ path: '/sketchConstraints', note: 'Initialized empty sketchConstraints list for v0.5 IR pipeline' });
  }

  return {
    normalized: {
      ...cloned,
      schemaVersion: '0.5.0',
    },
    report: {
      migrated: true,
      fromVersion: doc.schemaVersion,
      toVersion: '0.5.0',
      preservedSchemaVersion: doc.schemaVersion,
      changes,
      losses: [],
    },
  };
}
