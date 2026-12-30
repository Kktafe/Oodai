import { defineConfig } from 'vitest/config';

export default defineConfig({
  define: { __VERSION__: '"test"', __HELPER__: '"https://helper.test"' },
  test: {
    include: ['tests/unit/**/*.test.ts'], environment: 'jsdom', environmentOptions: { jsdom: { url: 'https://planner.test/' } }, setupFiles: ['tests/unit/setup.ts'],
    coverage: { include: ['src/domain/**', 'src/data/**'], thresholds: { statements: 75, branches: 65, functions: 75, lines: 75 } },
  },
});
