import { coverageConfigDefaults } from 'vite-plus';
import { availableParallelism } from 'node:os';
import { createBrowserTestConfig } from '../../build/test.mjs';

const coverageThresholds = process.env.COVERAGE_THRESHOLDS
  ? {
      statements: 77,
      branches: 59,
      functions: 82,
      lines: 81,
    }
  : undefined;

export default createBrowserTestConfig({
  test: {
    // Full-document DOM tests contend when every logical CPU gets a worker.
    // Bound this package's peak load without oversubscribing smaller runners.
    maxWorkers: Math.min(4, availableParallelism()),
    setupFiles: ['./test/setup.ts'],
    include: ['test/**/*.spec.ts'],
    coverage: {
      enabled: true,
      include: ['src/**/*.ts'],
      exclude: [...coverageConfigDefaults.exclude, '**/*.d.ts'],
      thresholds: coverageThresholds,
    },
  },
});
