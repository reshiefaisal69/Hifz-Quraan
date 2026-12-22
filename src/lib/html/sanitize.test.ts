import { describe, expect, it } from "vitest";
import { decodeEntities, htmlToText, parseHtml, type HtmlNode } from "./sanitize";

function flatten(nodes: HtmlNode[]): string {
  return nodes
    .map((n) =>
      n.type === "text"
        ? n.text
        : `<${n.tag}${n.className ? ` class="${n.className}"` : ""}${n.footnote ? ` fn="${n.footnote}"` : ""}>${flatten(n.children)}</${n.tag}>`,
    )
    .join("");
}

describe("parseHtml", () => {
  it("keeps allowed formatting", () => {
    expect(flatten(parseHtml("<p>One <b>two</b> <em>three</em></p>"))).toBe("<p>One <b>two</b> <em>three</em></p>");
  });

  it("drops scripts, styles and iframes with their content", () => {
    const out = flatten(parseHtml('a<script>alert(1)</script>b<style>p{}</style>c<iframe src="x">d</iframe>e'));
    expect(out).toBe("abce");
  });

  it("drops event handlers, links and unknown tags but keeps their text", () => {
    const out = flatten(parseHtml('<p onclick="alert(1)">x</p><a href="javascript:alert(1)">link</a><img src=x onerror=alert(1)>'));
    expect(out).toBe("<p>x</p>link");
  });

  it("never produces markup from encoded text", () => {
    const nodes = parseHtml("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(nodes).toEqual([{ type: "text", text: "scriptalert(1)/script" }]);
  });

  it("handles nested dropped tags and unclosed tags", () => {
    expect(flatten(parseHtml("<svg><svg></svg>x</svg>y"))).toBe("y");
    expect(flatten(parseHtml("<p>open <b>bold"))).toBe("<p>open <b>bold</b></p>");
    expect(flatten(parseHtml("text</p></div>more"))).toBe("textmore");
  });

  it("maps tajweed tags to prefixed spans and filters class names", () => {
    const out = flatten(parseHtml('<tajweed class=ham_wasl>ٱ</tajweed>لْ<span class="end">١</span><span class="a b&quot;onclick">x</span>'));
    expect(out).toBe('<span class="tj-ham_wasl">ٱ</span>لْ<span class="x-end">١</span><span class="x-a">x</span>');
  });

  it("keeps numeric footnote ids only", () => {
    expect(flatten(parseHtml("word<sup foot_note=12345>1</sup>"))).toBe('word<sup fn="12345">1</sup>');
    expect(flatten(parseHtml('word<sup foot_note="1;alert(1)">1</sup>'))).toBe("word<sup>1</sup>");
  });

  it("can drop classes entirely", () => {
    expect(flatten(parseHtml('<span class="x">y</span>', { keepClasses: false }))).toBe("<span>y</span>");
  });
});

describe("decodeEntities", () => {
  it("decodes named and numeric entities and refuses invalid code points", () => {
    expect(decodeEntities("&amp; &quot;&#39;&#x41;&nbsp;")).toBe("& \"'A\u00a0");
    expect(decodeEntities("&#0;&#xD800;&#99999999;")).toBe("");
    expect(decodeEntities("&unknown;")).toBe("&unknown;");
  });
});

describe("htmlToText", () => {
  it("returns readable text without footnote markers", () => {
    expect(htmlToText("<p>In the Name of Allah<sup foot_note=1>1</sup>,</p><p>the Most Merciful</p>")).toBe(
      "In the Name of Allah, the Most Merciful",
    );
  });
});

describe("parseHtml performance", () => {
  it("stays fast on hostile input", () => {
    const inputs = ["<a " + "x=y ".repeat(20000), "<a" + " ".repeat(50000) + "b", "<".repeat(50000), "<p " + 'x="'.repeat(20000), "<!--" + "-".repeat(50000)];
    for (const s of inputs) {
      const start = Date.now();
      parseHtml(s);
      expect(Date.now() - start).toBeLessThan(500);
    }
  });
});
