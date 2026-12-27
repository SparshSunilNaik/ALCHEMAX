import { defineConfig } from 'vitest/config';

export default defineConfig({ test: { root: import.meta.dirname, include: ['test/**/*.test.ts'], environment: 'node', setupFiles: ['test/offline.ts'], testTimeout: 40_000, hookTimeout: 40_000, maxWorkers: 4 } });
