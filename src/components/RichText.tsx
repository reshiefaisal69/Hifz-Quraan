import { Fragment, createElement, type ReactNode } from "react";
import { parseHtml, type HtmlNode, type ParseOptions } from "@/lib/html/sanitize";

function render(nodes: HtmlNode[], keyPrefix: string, onFootnote?: (id: string) => void): ReactNode[] {
  return nodes.map((node, i) => {
    const key = `${keyPrefix}${i}`;
    if (node.type === "text") return <Fragment key={key}>{node.text}</Fragment>;
    if (node.tag === "sup" && node.footnote) {
      const id = node.footnote;
      const label = node.children.map((c) => (c.type === "text" ? c.text : "")).join("") || "*";
      return onFootnote ? (
        <sup key={key}>
          <button type="button" className="footnote-btn" onClick={() => onFootnote(id)} aria-label={`Footnote ${label}`}>
            {label}
          </button>
        </sup>
      ) : (
        <sup key={key}>{label}</sup>
      );
    }
    const children = render(node.children, `${key}-`, onFootnote);
    return createElement(node.tag, { key, className: node.className }, ...(node.tag === "br" ? [] : children));
  });
}

export interface RichTextProps extends ParseOptions {
  html: string;
  as?: "div" | "span";
  className?: string;
  dir?: "rtl" | "ltr";
  lang?: string;
  onFootnote?: (id: string) => void;
}

/** Renders API-provided HTML through the allow-list parser, never as raw HTML. */
export function RichText({ html, as = "div", className, dir, lang, onFootnote, ...options }: RichTextProps) {
  return createElement(as, { className, dir, lang }, ...render(parseHtml(html, options), "n", onFootnote));
}
