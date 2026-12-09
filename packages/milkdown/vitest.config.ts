import { coverageConfigDefaults } from 'vite-plus';
import { createBrowserTestConfig } from '../../build/test.mjs';

const coverageThresholds =
  process.env.COVERAGE_THRESHOLDS === '1'
    ? {
        statements: 77,
        branches: 59,
        functions: 82,
        lines: 81,
      }
    : undefined;

export default createBrowserTestConfig({
  test: {
    // Complete-manual DOM fixtures and coverage share a bounded CPU/memory budget.
    // Run this package serially; the other packages keep their own concurrency.
    maxWorkers: 1,
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.spec.ts'],
    coverage: {
      enabled: process.env.COVERAGE_THRESHOLDS === '1',
      include: ['src/**/*.ts'],
      exclude: [...coverageConfigDefaults.exclude, '**/*.d.ts'],
      thresholds: coverageThresholds,
    },
  },
});
