import { shallowReactive } from 'vue';
import { generate, type ModelConfig } from '@/services/ai';

type Outcome = 'success' | 'error';
function modelId(config: ModelConfig) {
  return JSON.stringify([config.protocol, config.endpoint.trim(), !!config.exact, config.model.trim()]);
}

export function createModelStatus() {
  const results = shallowReactive(new Map<string, { order: number; outcome?: Outcome }>());
  let sequence = 0;
  function status(config: ModelConfig) {
    return results.get(modelId(config))?.outcome;
  }
  function record(id: string, order: number, outcome: Outcome) {
    if ((results.get(id)?.order ?? 0) < order) results.set(id, { order, outcome });
  }
  const run: typeof generate = async (config, messages, signal, options) => {
    const id = modelId(config);
    sequence += 1;
    const order = sequence;
    const onAbort = () => {
      if (signal.reason?.name === 'TimeoutError') record(id, order, 'error');
    };
    signal.addEventListener('abort', onAbort, { once: true });
    try {
      const text = await generate(config, messages, signal, options);
      if (!signal.aborted) record(id, order, 'success');
      return text;
    } catch (error) {
      if (!signal.aborted) record(id, order, 'error');
      throw error;
    } finally {
      signal.removeEventListener('abort', onAbort);
    }
  };
  // A changed credential invalidates earlier requests, including those still in flight.
  function replaceCredential(config: ModelConfig, outcome?: Outcome) {
    sequence += 1;
    const order = sequence;
    for (const id of results.keys()) {
      const [protocol, address] = JSON.parse(id);
      if (config.protocol === protocol && config.endpoint.trim() === address) results.set(id, { order });
    }
    results.set(modelId(config), { order, outcome });
  }
  return { run, status, replaceCredential };
}
