// 允许连续指令（如 #left#B），避免把 #Blue、#leftover 等普通标签的前缀当作布局指令。
export const imagePatterns = Object.freeze({
  size: /#([0-9]+(px|em|pt|pc|in|mm|cm|ex|%)|auto)(?![\w-])/.source,
  decoration: /#(border|shadow|radius|B|S|R)(?![\w-])/.source,
  alignment: /#(center|right|left|float-right|float-left)(?![\w-])/.source,
});
