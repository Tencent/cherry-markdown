import { shallowReactive } from 'vue';
import { generate } from '@/services/ai/client';
import { type ModelConfig } from '@/services/ai/protocol';

type Outcome = 'success' | 'error';
function modelId(config: ModelConfig) {
  return JSON.stringify([config.protocol, config.endpoint.trim(), !!config.exact, config.model.trim()]);
}

export function createModelStatus() {
  const results = shallowReactive(new Map<string, { order: number; outcome?: Outcome }>());
  const output = shallowReactive(new Map<string, { order: number; streamed: boolean }>());
  function observed(config: ModelConfig) {
    return output.get(modelId(config))?.streamed;
  }
  function shouldStream(config: ModelConfig) {
    return config.output === 'stream' || (config.output !== 'full' && observed(config) !== false);
  }
  let active = 0;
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
    active += 1;
    try {
      const delta = options?.onDelta;
      const probe = delta && !options.inline && shouldStream(config);
      let streamed = false;
      const text = await generate(config, messages, signal, {
        ...options,
        onDelta: probe
          ? (chunk) => {
              streamed = true;
              delta(chunk);
            }
          : undefined,
      });
      if (probe && !signal.aborted && (results.get(id)?.order ?? 0) < order && (output.get(id)?.order ?? 0) < order)
        output.set(id, { order, streamed });
      if (!signal.aborted) record(id, order, 'success');
      return text;
    } catch (error) {
      if (!signal.aborted) record(id, order, 'error');
      throw error;
    } finally {
      active -= 1;
      signal.removeEventListener('abort', onAbort);
    }
  };
  // A changed credential invalidates earlier requests, including those still in flight.
  function replaceCredential(config: ModelConfig, outcome?: Outcome, streamed?: boolean) {
    sequence += 1;
    const order = sequence;
    for (const id of results.keys()) {
      const [protocol, address] = JSON.parse(id);
      if (config.protocol === protocol && config.endpoint.trim() === address) {
        results.set(id, { order });
        output.delete(id);
      }
    }
    results.set(modelId(config), { order, outcome });
    if (streamed !== undefined) output.set(modelId(config), { order, streamed });
  }
  return { busy: () => active > 0, run, status, observed, shouldStream, replaceCredential };
}
