// Shared source patterns; each consumer creates its own RegExp state.
export const imagePatterns = Object.freeze({
  size: /#([0-9]+(px|em|pt|pc|in|mm|cm|ex|%)|auto)/.source,
  decoration: /#(border|shadow|radius|B|S|R)/.source,
  alignment: /#(center|right|left|float-right|float-left)/.source,
});
