import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('architectural package boundaries', () => {
  it('@bgd/core and @bgd/adapter-sdk have zero imports of react, next, three, fs, SQL, or DOM APIs', () => {
    const files = [
      ...collectSourceFiles(path.resolve(process.cwd(), 'packages/core/src')),
      ...collectSourceFiles(path.resolve(process.cwd(), 'packages/adapter-sdk/src')),
    ];
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const code = fs.readFileSync(file, 'utf-8');
      expect(code, `${file} imports forbidden UI/3D/IO dependency`).not.toMatch(
        /from\s+['"](react|next|three|three-bvh-csg|node:fs|node:sqlite|@bgd\/viewer-sdk|@bgd\/adapter-three)/
      );
      expect(code, `${file} uses eval/Function`).not.toMatch(/\b(eval|new\s+Function)\s*\(/);
      expect(code, `${file} references window/document`).not.toMatch(/\b(window|document)\./);
    }
  });

  it('@bgd/editor-core has zero imports of react, next, three, or DOM APIs', () => {
    const files = collectSourceFiles(path.resolve(process.cwd(), 'packages/editor-core/src'));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const code = fs.readFileSync(file, 'utf-8');
      expect(code, `${file} imports forbidden UI/3D dependency`).not.toMatch(
        /from\s+['"](react|next|three|three-bvh-csg|@bgd\/viewer-sdk|@bgd\/adapter-three)/
      );
    }
  });

  it('@bgd/host-bridge and @bgd/viewer-sdk do not depend on Next.js app internals', () => {
    const files = [
      ...collectSourceFiles(path.resolve(process.cwd(), 'packages/host-bridge/src')),
      ...collectSourceFiles(path.resolve(process.cwd(), 'packages/viewer-sdk/src')),
    ];
    for (const file of files) {
      const code = fs.readFileSync(file, 'utf-8');
      expect(code, `${file} imports next/*`).not.toMatch(/from\s+['"]next\//);
      expect(code, `${file} imports app/*`).not.toMatch(/from\s+['"]@\/app\//);
      expect(code, `${file} uses dangerouslySetInnerHTML`).not.toMatch(/dangerouslySetInnerHTML/);
      expect(code, `${file} imports FormDesigner into SDK`).not.toMatch(/BgdFormDesigner/);
    }
  });

  it('/embed route does not import BgdFormDesigner or authoring editors', () => {
    const files = collectSourceFiles(path.resolve(process.cwd(), 'app/embed'));
    for (const file of files) {
      const code = fs.readFileSync(file, 'utf-8');
      expect(code, `${file} leaks FormDesigner into /embed`).not.toMatch(/BgdFormDesigner/);
      expect(code, `${file} leaks Playground into /embed`).not.toMatch(/BgdPlayground/);
    }
  });
});
