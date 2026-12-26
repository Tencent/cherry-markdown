import { build } from 'vite';
import { buildArguments, selectBuilds } from './build-targets.js';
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

export async function runBuild(moduleUrl, scope) {
  // Validate the entire selection before emitting any files, including addons.
  const selected = selectBuilds(plans[scope](), buildArguments(moduleUrl));
  for (const { configure, ...target } of selected) {
    console.log('[vite build]', target.id, target.format);
    await build(configure(target, scope === 'fast'));
  }
}
