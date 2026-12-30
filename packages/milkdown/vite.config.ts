import { defineConfig } from 'vite-plus';

const workspace = (pattern: string) => ({ base: 'workspace' as const, pattern });
const lockfile = workspace('pnpm-lock.yaml');

export default defineConfig({
  run: {
    tasks: {
      runtime: {
        command: 'node scripts/prepare-runtime.mjs',
        cache: {
          // esbuild resolves imports in a separate process. Track the provider
          // explicitly, without depending on the consumer's dist or coverage.
          input: [
            'scripts/prepare-runtime.mjs',
            workspace('packages/cherry-markdown/build/**'),
            workspace('packages/cherry-markdown/src/**/*.js'),
            workspace('packages/cherry-markdown/package.json'),
            lockfile,
          ],
          output: ['src/generated/*.js', 'src/generated/cherry-syntax.ts', 'src/cherry-chart-locale.ts'],
        },
      },
      compile: {
        dependsOn: ['runtime'],
        command: ['tsc --project tsconfig.build.json', 'node scripts/emit-runtime.mjs'],
        cache: { input: [{ auto: true }, 'src/**', '!dist/**', lockfile], output: ['dist/**'] },
      },
    },
  },
});
