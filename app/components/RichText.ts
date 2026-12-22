// Renders HTML from the Quran API through the allow-list parser
// (shared/lib/html/sanitize.ts). It is never injected as raw HTML.

import { defineComponent, h, type PropType, type VNodeChild } from "vue";
import { parseHtml, type HtmlNode } from "#shared/lib/html/sanitize";

function render(nodes: HtmlNode[], onFootnote?: (id: string) => void): VNodeChild[] {
  return nodes.map((node) => {
    if (node.type === "text") return node.text;
    if (node.tag === "sup" && node.footnote) {
      const id = node.footnote;
      const label = node.children.map((c) => (c.type === "text" ? c.text : "")).join("") || "*";
      return onFootnote
        ? h("sup", [h("button", { type: "button", class: "footnote-btn", onClick: () => onFootnote(id), "aria-label": `Footnote ${label}` }, label)])
        : h("sup", label);
    }
    if (node.tag === "br") return h("br");
    return h(node.tag, { class: node.className }, render(node.children, onFootnote));
  });
}

export default defineComponent({
  name: "RichText",
  props: {
    html: { type: String, required: true },
    as: { type: String as PropType<"div" | "span">, default: "div" },
    keepClasses: { type: Boolean, default: true },
    dir: { type: String as PropType<"rtl" | "ltr" | undefined>, default: undefined },
    lang: { type: String, default: undefined },
    /** Turn footnote markers into buttons that emit "footnote". */
    footnotes: { type: Boolean, default: false },
  },
  emits: { footnote: (id: string) => typeof id === "string" },
  setup(props, { emit }) {
    return () => {
      const onFootnote = props.footnotes ? (id: string) => emit("footnote", id) : undefined;
      return h(props.as, { dir: props.dir, lang: props.lang }, render(parseHtml(props.html, { keepClasses: props.keepClasses }), onFootnote));
    };
  },
});
