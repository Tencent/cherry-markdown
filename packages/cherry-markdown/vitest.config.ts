import { createBrowserTestConfig } from '../../build/test.mjs';
import { cherrySource } from './build/shared/source.js';

const coverageThresholds = process.env.COVERAGE_THRESHOLDS
  ? {
      statements: 77,
      branches: 91.8,
      functions: 85.1,
      lines: 77,
    }
  : undefined;

export default createBrowserTestConfig({
  ...cherrySource(),
  define: {
    BUILD_ENV: '"production"',
  },
  test: {
    unstubGlobals: true,
    coverage: {
      enabled: true,
      include: ['src/**/*.js'],
      thresholds: coverageThresholds,
    },
  },
});
