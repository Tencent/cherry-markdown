import { runBuild } from './run-build.js';

await runBuild(import.meta.url, 'release');
