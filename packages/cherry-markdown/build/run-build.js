import { build } from 'vite';
import { selectBuilds } from './build-targets.js';
import { mainEntries, addonEntries } from './entries.js';
import { addonConfig, mainConfig } from './library-config.js';

const main = () => mainEntries.map((entry) => ({ ...entry, configure: mainConfig }));
const addons = () => addonEntries().map((entry) => ({ ...entry, configure: addonConfig }));

const plans = {
  release: () => [...addons(), ...main()],
  main,
  addons,
  fast: () => main().filter(({ format }) => format === 'es'),
};

export async function runBuild(scope, args = []) {
  if (!Object.hasOwn(plans, scope)) throw new Error('Expected release, fast, main or addons');
  // Validate the entire selection before emitting any files, including addons.
  const selected = selectBuilds(plans[scope](), args);
  const transforms = new Map();
  for (const { configure, ...target } of selected) {
    console.log('[vite build]', target.id, target.format);
    await build(configure(target, { fast: scope === 'fast', transforms }));
  }
}

if (import.meta.main) {
  process.env.NODE_ENV = 'production';
  await runBuild(process.argv[2], process.argv.slice(3));
}
