import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: false,
    env: { AMAP_WEB_KEY: '', LLM_API_KEY: '' },
    environment: 'node',
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
  },
});
