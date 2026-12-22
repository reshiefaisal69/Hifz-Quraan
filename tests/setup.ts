/* eslint-disable vue/one-component-per-file -- test stubs */
import { config } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { afterEach } from "vitest";

// Components use <NuxtLink>; outside Nuxt render it as a plain link.
config.global.stubs = {
  transition: true,
  "transition-group": true,
  NuxtLink: defineComponent({
    props: { to: { type: String, required: true } },
    setup(props, { slots, attrs }) {
      return () => h("a", { ...attrs, href: props.to }, slots.default?.());
    },
  }),
  ClientOnly: defineComponent({ setup: (_, { slots }) => () => slots.default?.() }),
};

afterEach(() => {
  window.localStorage.clear();
});
