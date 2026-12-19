import { describe, expect, it } from "vite-plus/test";
import { parseFrontMatterContent, stringifyFrontMatter } from "../../src/utils/frontMatter";

describe("front matter serialization", () => {
  it("preserves a multiline field and does not treat its second line as another key", () => {
    const data = { description: "First line\nNote: second line", title: "Example" };

    expect(parseFrontMatterContent(stringifyFrontMatter(data))).toEqual(data);
  });

  it("keeps single-line metadata readable", () => {
    expect(stringifyFrontMatter({ title: "Example" })).toBe("title: Example");
  });

  it("round-trips scalar types and surrounding spaces", () => {
    const data = { count: 0, published: false, date: null, title: " Example " };

    expect(parseFrontMatterContent(stringifyFrontMatter(data))).toEqual(data);
  });
});
