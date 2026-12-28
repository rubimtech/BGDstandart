import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    exclude: ['tests/compat/**', 'node_modules/**', '.next/**'],
    globals: false,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, '.'),
      '@bgd/core': path.resolve(__dirname, 'packages/core/src/index.ts'),
      '@bgd/adapter-sdk': path.resolve(__dirname, 'packages/adapter-sdk/src/index.ts'),
      '@bgd/adapter-three': path.resolve(__dirname, 'packages/adapter-three/src/index.ts'),
      '@bgd/editor-core': path.resolve(__dirname, 'packages/editor-core/src/index.ts'),
      '@bgd/host-bridge': path.resolve(__dirname, 'packages/host-bridge/src/index.ts'),
      '@bgd/viewer-sdk': path.resolve(__dirname, 'packages/viewer-sdk/src/index.ts'),
    },
  },
});
