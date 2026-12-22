// A small allow-list HTML parser. Quran API text (translations, tafsir,
// tajweed markup, search highlights) arrives as HTML. Instead of injecting it
// with dangerouslySetInnerHTML, we parse it into a tree that only holds
// allowed tags and attributes, and React renders that tree as elements.

export type HtmlNode =
  | { type: "text"; text: string }
  | { type: "element"; tag: AllowedTag; className?: string; footnote?: string; children: HtmlNode[] };

export type AllowedTag =
  | "p" | "br" | "b" | "strong" | "i" | "em" | "u" | "h2" | "h3" | "h4"
  | "ul" | "ol" | "li" | "blockquote" | "span" | "sup" | "sub" | "div";

const ALLOWED: ReadonlySet<string> = new Set<AllowedTag>([
  "p", "br", "b", "strong", "i", "em", "u", "h2", "h3", "h4",
  "ul", "ol", "li", "blockquote", "span", "sup", "sub", "div",
]);

/** Tags renamed to an allowed tag. */
const RENAMED: Readonly<Record<string, AllowedTag>> = {
  h1: "h2", h5: "h4", h6: "h4", tajweed: "span", font: "span", section: "div", article: "div",
};

/** Tags dropped together with everything inside them. */
const DROP_WITH_CONTENT: ReadonlySet<string> = new Set([
  "script", "style", "iframe", "object", "embed", "noscript", "template", "svg", "math",
  "title", "head", "textarea", "select", "button", "form", "video", "audio", "canvas",
]);

const VOID: ReadonlySet<string> = new Set(["br", "hr", "img", "wbr", "input", "meta", "link", "source"]);

const TAG_RE = /<!--[\s\S]*?(?:-->|$)|<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/g;
const ATTR_RE = /([^\s"'>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g;

const NAMED_ENTITIES: Readonly<Record<string, string>> = {
  amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0",
  lsquo: "\u2018", rsquo: "\u2019", ldquo: "\u201c", rdquo: "\u201d",
  ndash: "\u2013", mdash: "\u2014", hellip: "\u2026",
};

export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) return "";
      return String.fromCodePoint(code);
    }
    return NAMED_ENTITIES[body.toLowerCase()] ?? whole;
  });
}

function parseAttributes(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of raw.matchAll(ATTR_RE)) {
    const name = m[1]?.toLowerCase();
    if (!name) continue;
    attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? "");
  }
  return attrs;
}

/** Keeps class tokens made of safe characters and prefixes them, so API classes can't reuse app styles. */
function safeClassName(value: string | undefined, prefix: string): string | undefined {
  if (!value) return undefined;
  const tokens = value
    .split(/\s+/)
    .filter((t) => /^[a-zA-Z0-9_-]{1,40}$/.test(t))
    .slice(0, 5)
    .map((t) => `${prefix}${t}`);
  return tokens.length ? tokens.join(" ") : undefined;
}

export interface ParseOptions {
  /** Prefix for class names kept from the source (default "x-"). */
  classPrefix?: string;
  /** Keep class attributes at all (default true). */
  keepClasses?: boolean;
}

export function parseHtml(input: string, options: ParseOptions = {}): HtmlNode[] {
  const classPrefix = options.classPrefix ?? "x-";
  const keepClasses = options.keepClasses ?? true;
  const root: HtmlNode[] = [];
  type Frame = { tag: string; children: HtmlNode[] };
  const stack: Frame[] = [{ tag: "#root", children: root }];
  let dropping: { tag: string; depth: number } | null = null;
  let last = 0;

  const current = () => stack[stack.length - 1]!.children;
  const pushText = (raw: string) => {
    if (!raw || dropping) return;
    const text = decodeEntities(raw).replace(/[<>]/g, "");
    if (!text) return;
    const kids = current();
    const prev = kids[kids.length - 1];
    if (prev && prev.type === "text") prev.text += text;
    else kids.push({ type: "text", text });
  };

  for (const m of input.matchAll(TAG_RE)) {
    pushText(input.slice(last, m.index));
    last = m.index + m[0].length;
    if (m[0].startsWith("<!--")) continue;

    const closing = m[1] === "/";
    const name = m[2]!.toLowerCase();
    const selfClosing = m[4] === "/" || VOID.has(name);

    if (dropping) {
      if (name === dropping.tag) {
        if (closing) dropping.depth -= 1;
        else if (!selfClosing) dropping.depth += 1;
        if (dropping.depth === 0) dropping = null;
      }
      continue;
    }

    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing && !selfClosing) dropping = { tag: name, depth: 1 };
      continue;
    }

    const tag = (RENAMED[name] ?? (ALLOWED.has(name) ? name : null)) as AllowedTag | null;

    if (closing) {
      // Close back to the nearest matching open element, if any.
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i]!.tag === name) {
          stack.length = i;
          break;
        }
      }
      continue;
    }

    if (!tag) continue; // unknown tag: drop the tag, keep its text

    const attrs = parseAttributes(m[3] ?? "");
    const node: Extract<HtmlNode, { type: "element" }> = { type: "element", tag, children: [] };
    if (keepClasses && (tag === "span" || tag === "div" || tag === "p")) {
      const prefix = name === "tajweed" ? "tj-" : classPrefix;
      const cls = safeClassName(attrs["class"], prefix);
      if (cls) node.className = cls;
    }
    if (tag === "sup" && attrs["foot_note"] && /^\d{1,10}$/.test(attrs["foot_note"])) {
      node.footnote = attrs["foot_note"];
    }
    current().push(node);
    if (!selfClosing && tag !== "br") stack.push({ tag: name, children: node.children });
  }
  pushText(input.slice(last));
  return root;
}

/** Plain text of an HTML string, with footnote markers removed. */
export function htmlToText(input: string): string {
  const out: string[] = [];
  const walk = (nodes: HtmlNode[]) => {
    for (const n of nodes) {
      if (n.type === "text") out.push(n.text);
      else if (n.tag === "sup" && n.footnote) continue;
      else {
        if (n.tag === "br") out.push(" ");
        walk(n.children);
        if (n.tag === "p" || n.tag === "div" || n.tag === "li") out.push(" ");
      }
    }
  };
  walk(parseHtml(input, { keepClasses: false }));
  return out.join("").replace(/\s+/g, " ").trim();
}
