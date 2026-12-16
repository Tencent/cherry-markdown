// Shared source patterns; each consumer creates its own RegExp state.
// A directive may touch the next # directive, but must not consume the start
// of a word such as #Blue, #RIGHT or #leftover.
export const imagePatterns = Object.freeze({
  size: /#([0-9]+(px|em|pt|pc|in|mm|cm|ex|%)|auto)(?![\w-])/.source,
  decoration: /#(border|shadow|radius|B|S|R)(?![\w-])/.source,
  alignment: /#(center|right|left|float-right|float-left)(?![\w-])/.source,
});
