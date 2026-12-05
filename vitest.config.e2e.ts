import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { testEnv } from './vitest.test-env.js';

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    environment: 'node',
    env: testEnv,
    include: ['**/*.e2e-spec.ts'],
  },
  plugins: [
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
});
