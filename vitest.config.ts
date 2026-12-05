import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';
import { testEnv } from './vitest.test-env.js';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`. Requires Vite 8, which ships this option.
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    environment: 'node',
    env: testEnv,
    include: ['**/*.spec.ts'],
  },
  plugins: [
    // SWC emits decorator metadata that NestJS DI needs; Vite's default
    // esbuild transform does not.
    swc.vite({
      module: { type: 'es6' },
    }),
  ],
});
