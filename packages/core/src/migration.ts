import type { BgdDocument, MigrationReport } from './types';

/**
 * Normalizes a validated BGD 0.1.0 or 0.2.0 document into the 0.3.0 runtime structure
 * without mutating the caller's object or silently overwriting sourceSchemaVersion.
 */
export function normalizeToLatest(doc: BgdDocument): {
  normalized: BgdDocument;
  report: MigrationReport;
} {
  const cloned = JSON.parse(JSON.stringify(doc)) as BgdDocument;

  if (doc.schemaVersion === '0.3.0') {
    return {
      normalized: cloned,
      report: {
        migrated: false,
        fromVersion: '0.3.0',
        toVersion: '0.3.0',
        preservedSchemaVersion: '0.3.0',
        changes: [],
        losses: [],
      },
    };
  }

  const changes: Array<{ path: string; note: string }> = [];
  if (!cloned.profiles) {
    cloned.profiles = {};
    changes.push({ path: '/profiles', note: 'Initialized empty profiles map for v0.3 IR pipeline' });
  }
  if (!cloned.materials) {
    cloned.materials = {};
    changes.push({ path: '/materials', note: 'Initialized empty materials map for v0.3 IR pipeline' });
  }
  if (!cloned.constraints) {
    cloned.constraints = [];
    changes.push({ path: '/constraints', note: 'Initialized empty constraints array for v0.3 IR pipeline' });
  }
  if (!cloned.views2d) {
    cloned.views2d = {};
    changes.push({ path: '/views2d', note: 'Initialized empty views2d map for v0.3 IR pipeline' });
  }
  if (!cloned.symbols) {
    cloned.symbols = {};
    changes.push({ path: '/symbols', note: 'Initialized empty symbols map for v0.3 IR pipeline' });
  }
  if (!cloned.kinematics) {
    cloned.kinematics = [];
    changes.push({ path: '/kinematics', note: 'Initialized empty kinematics list for v0.3 IR pipeline' });
  }
  if (!cloned.flows) {
    cloned.flows = [];
    changes.push({ path: '/flows', note: 'Initialized empty flows list for v0.3 IR pipeline' });
  }
  if (!cloned.decals) {
    cloned.decals = [];
    changes.push({ path: '/decals', note: 'Initialized empty decals list for v0.3 IR pipeline' });
  }

  return {
    normalized: {
      ...cloned,
      schemaVersion: '0.3.0',
    },
    report: {
      migrated: true,
      fromVersion: doc.schemaVersion,
      toVersion: '0.3.0',
      preservedSchemaVersion: doc.schemaVersion,
      changes,
      losses: [],
    },
  };
}
