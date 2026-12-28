import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { compileBgd } from '@bgd/core';
import { getBgdDbStats, readBgdObjectByIdFromDb } from '@/lib/bgd-db';

const DB_PATH = path.resolve(process.cwd(), 'library.db');
const hasDb = fs.existsSync(DB_PATH);

describe.skipIf(!hasDb)('Legacy SQLite library.db compatibility suite (optional)', () => {
  it('persists legacy snapshot objects and connectors inside library.db', () => {
    const stats = getBgdDbStats();
    expect(stats.objectsCount).toBe(62);
    expect(stats.syntheticCount).toBe(18);
    expect(stats.legacyCount).toBe(44);
    expect(stats.categoriesCount).toBe(10);
    expect(stats.connectorsCount).toBeGreaterThanOrEqual(300);
  });

  it('compiles sample objects read from SQLite read-only backup', () => {
    for (const id of ['rubim-ekf_mrva_63a', 'rubim-stout_svm_0003', 'rubim-abb_s201_c16']) {
      const item = readBgdObjectByIdFromDb(id);
      expect(item, `${id} must exist in legacy library.db`).not.toBeNull();
      const res = compileBgd(item!.document);
      expect(res.ok, `Compile ${id}`).toBe(true);
    }
  });
});
