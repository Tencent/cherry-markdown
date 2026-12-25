import type { MarkdownNode } from './transform.js';

// A flow token owns the whole labelled formula before remark-math can mistake
// its closing fence for a new opener and consume the rest of the document.
type Code = number | null;
type State = (code: Code) => State | undefined;
interface Effects {
  enter(type: string): void;
  exit(type: string): void;
  consume(code: number): void;
}
interface CompileContext {
  stack: MarkdownNode[];
  enter(node: MarkdownNode, token: unknown): void;
  exit(token: unknown): void;
  sliceSerialize(token: unknown): string;
}
const lineEnding = (code: Code) => code !== null && code >= -5 && code <= -3;
const space = (code: Code) => code === 32 || code === -2 || code === -1;

function tokenize(this: { interrupt?: boolean }, effects: Effects, ok: State, nok: State): State {
  const { interrupt } = this;
  let label = '';
  let line = '';
  return start;

  function start(code: Code): State | undefined {
    if (code === null || lineEnding(code) || space(code) || code === 96 || code === 36) return nok(code);
    effects.enter('cherryLabelledMath');
    effects.enter('cherryLabelledMathLine');
    return opening(code);
  }
  function opening(code: Code): State | undefined {
    if (code === null || lineEnding(code) || code === 96) return nok(code);
    if (code === 36) {
      if (!label.trim()) return nok(code);
      effects.consume(code);
      return secondDollar;
    }
    label += String.fromCharCode(code);
    effects.consume(code);
    return opening;
  }
  function secondDollar(code: Code): State | undefined {
    if (code !== 36) return nok(code);
    effects.consume(code);
    return openingEnd;
  }
  function openingEnd(code: Code): State | undefined {
    if (space(code)) {
      effects.consume(code!);
      return openingEnd;
    }
    if (!lineEnding(code)) return nok(code);
    effects.exit('cherryLabelledMathLine');
    if (interrupt) {
      effects.exit('cherryLabelledMath');
      return ok(code);
    }
    effects.enter('lineEnding');
    effects.consume(code!);
    effects.exit('lineEnding');
    return bodyStart;
  }
  function bodyStart(code: Code): State | undefined {
    if (code === null) return nok(code);
    if (lineEnding(code)) {
      effects.enter('lineEnding');
      effects.consume(code);
      effects.exit('lineEnding');
      return bodyStart;
    }
    effects.enter('cherryLabelledMathLine');
    return body(code);
  }
  function body(code: Code): State | undefined {
    if (code === null || lineEnding(code)) {
      effects.exit('cherryLabelledMathLine');
      if (/^[ \t]*\$\$[ \t]*$/.test(line)) {
        effects.exit('cherryLabelledMath');
        return ok(code);
      }
      if (code === null) return nok(code);
      line = '';
      effects.enter('lineEnding');
      effects.consume(code);
      effects.exit('lineEnding');
      return bodyStart;
    }
    line += code < 0 ? '\t' : String.fromCharCode(code);
    effects.consume(code!);
    return body;
  }
}

export const labelledMathMicromark = {
  flow: { null: { name: 'cherryLabelledMath', concrete: true, tokenize } },
};
export const labelledMathFromMarkdown = {
  enter: {
    cherryLabelledMath(this: CompileContext, token: unknown) {
      this.enter({ type: 'cherryLabelledMathSource', value: '' }, token);
    },
  },
  exit: {
    cherryLabelledMath(this: CompileContext, token: unknown) {
      this.stack[this.stack.length - 1]!.value = this.sliceSerialize(token);
      this.exit(token);
    },
  },
};
