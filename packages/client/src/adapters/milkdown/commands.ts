import { commandsCtx, type CmdKey } from '@milkdown/kit/core';
import type { Ctx } from '@milkdown/kit/ctx';

export function createCommandRunner(source: string) {
  return function callCommand<T>(ctx: Ctx, key: CmdKey<T>, payload?: T, failure = '命令执行失败'): void {
    try {
      ctx.get(commandsCtx).call(key, payload);
    } catch (error) {
      console.warn(`[${source}] ${failure}:`, key, error);
    }
  };
}
