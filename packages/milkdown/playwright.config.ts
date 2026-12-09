import { defineConfig, devices } from '@playwright/test';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const port = Number(process.env.MILKDOWN_E2E_PORT ?? 4177);
const packageRoot = dirname(fileURLToPath(import.meta.url));
const workspaceRoot = resolve(packageRoot, '../..');
const demoBuildScript = process.env.MILKDOWN_E2E_PREBUILT ? 'build:demo:prepared' : 'build:demo';
// CI sets this only after building and restoring the demo from the same run.
const demoIsPrebuilt = process.env.MILKDOWN_E2E_DEMO_PREBUILT === '1';
const browserMatrix = Boolean(process.env.MILKDOWN_BROWSER_MATRIX);
const useChrome = process.env.MILKDOWN_CHROME === '1';
const sharedBehaviorTests = [
  'shared-behavior.spec.ts',
  'editing-boundaries.spec.ts',
  'table-chart-parser.spec.ts',
  'shadow-host.spec.ts',
  'echarts-transform.spec.ts',
  'bubble-actions.spec.ts',
];
const browserProjects = browserMatrix
  ? [
      { name: 'firefox-matrix', use: { ...devices['Desktop Firefox'] }, testMatch: sharedBehaviorTests },
      { name: 'webkit-matrix', use: { ...devices['Desktop Safari'] }, testMatch: sharedBehaviorTests },
      { name: 'chromium-touch', use: { ...devices['Pixel 5'] }, testMatch: sharedBehaviorTests },
    ]
  : [
      {
        name: useChrome ? 'google-chrome' : 'chromium',
        // Native keyboard handlers must see the real platform in both local Chrome and CI Chromium.
        use: { ...devices['Desktop Chrome'], userAgent: undefined, ...(useChrome ? { channel: 'chrome' } : {}) },
      },
    ];

export default defineConfig({
  testDir: './e2e',
  outputDir: './test-results',
  timeout: 60_000,
  workers: browserMatrix ? 1 : undefined,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  failOnFlakyTests: Boolean(process.env.CI),
  reporter: process.env.CI ? [['line'], ['html', { outputFolder: 'playwright-report', open: 'never' }]] : 'line',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
  },
  webServer: {
    command: `${demoIsPrebuilt ? '' : `vp run -F @cherry-markdown/milkdown ${demoBuildScript} && `}vp preview --config packages/milkdown/vite.demo.config.mjs --host 127.0.0.1 --port ${port}`,
    cwd: workspaceRoot,
    url: `http://127.0.0.1:${port}/index.html`,
    reuseExistingServer: !process.env.CI,
    timeout: 360_000,
  },
  projects: browserProjects,
});
