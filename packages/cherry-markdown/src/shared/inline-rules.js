import { isLookbehindSupported } from '../utils/regexp.js';

// One grammar source for Cherry hooks and standalone editors. Each hook owns its RegExp.
const builders = {
  Color: () => {
    const ret = {
      begin: isLookbehindSupported() ? '((?<!\\\\))!!' : '(^|[^\\\\])!!',
      end: '!!',
      content: '(#[0-9a-zA-Z]{3,6}|[a-z]{3,20})[\\s]([\\w\\W]+?)',
    };
    ret.reg = new RegExp(ret.begin + ret.content + ret.end, 'g');
    return ret;
  },
  BackgroundColor: () => {
    const ret = {
      begin: isLookbehindSupported() ? '((?<!\\\\))!!!' : '(^|[^\\\\])!!!',
      end: '!!!',
      content: '(#[0-9a-zA-Z]{3,6}|[a-z]{3,10})[\\s]([\\w\\W]+?)',
    };
    ret.reg = new RegExp(ret.begin + ret.content + ret.end, 'g');
    return ret;
  },
  Size: () => {
    const ret = {
      begin: isLookbehindSupported() ? '((?<!\\\\))!' : '(^|[^\\\\])!',
      end: '!',
      content: '([0-9]{1,2})[\\s]([\\w\\W]*?)',
    };
    ret.reg = new RegExp(ret.begin + ret.content + ret.end, 'g');
    return ret;
  },
  Sub: () => {
    const ret = {
      begin: isLookbehindSupported() ? '((?<!\\\\))\\^\\^' : '(^|[^\\\\])\\^\\^',
      end: '\\^\\^',
      content: '([\\w\\W]+?)',
    };
    ret.reg = new RegExp(ret.begin + ret.content + ret.end, 'g');
    return ret;
  },
  Sup: () => {
    const ret = {
      begin: isLookbehindSupported() ? '((?<!\\\\))\\^' : '(^|[^\\\\])\\^',
      end: '\\^',
      content: '([\\w\\W]+?)',
    };
    ret.reg = new RegExp(ret.begin + ret.content + ret.end, 'g');
    return ret;
  },
  Ruby: () => {
    const ret = { begin: '(^| )\\{', end: '\\}( |$)', content: '([^\n]+?)\\|([^\n]+?)' };
    ret.reg = new RegExp(ret.begin + ret.content + ret.end, 'g');
    return ret;
  },
  Underline: () => {
    const ret = { begin: '(^| )\\/', end: '\\/( |$)', content: '([^\\n]+?)' };
    ret.reg = new RegExp(ret.begin + ret.content + ret.end, 'g');
    return ret;
  },
  HighLight: () => {
    const ret = {
      begin: '(^| )==',
      end: '==( |$|\\n)',
      content: '([^\\n]+?)',
    };
    ret.reg = new RegExp(ret.begin + ret.content + ret.end, 'g');
    return ret;
  },
};

export function createInlineRule(name) {
  return builders[name]();
}

export const inlineRules = Object.freeze(
  Object.fromEntries(
    Object.entries(builders).map(([name, create]) => {
      const { begin, content, end } = create();
      return [name, Object.freeze({ begin, content, end })];
    }),
  ),
);
