// 渲染和编辑共用指令边界。允许连续的 # 指令，不能截取普通标签的前缀。
export const imagePatterns = {
  size: /#(?:[0-9]+(?:px|em|pt|pc|in|mm|cm|ex|%)|auto)(?![\p{L}\p{M}\p{N}_-])/gu,
  decoration: /#(?:border|shadow|radius|B|S|R)(?![\p{L}\p{M}\p{N}_-])/gu,
  alignment: /#(?:center|right|left|float-right|float-left)(?![\p{L}\p{M}\p{N}_-])/gu,
};
