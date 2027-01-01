import { resolve } from 'node:path';
import { mainConfig } from './library-config.js';
import { mainEntries, root, src } from './entries.js';

// Reuse the browser Engine target, keeping the editable token API package-private.
const config = mainConfig(
  {
    ...mainEntries.find(({ id }) => id === 'engine-core-esm'),
    root: resolve(root, '../milkdown'),
    entry: resolve(src, 'index.milkdown.js'),
    file: 'cherry/engine.js',
  },
  { isolatedPrism: true },
);
config.build.license = { fileName: 'cherry/THIRD-PARTY-LICENSES.md' };
export default config;
