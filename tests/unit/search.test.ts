import { beforeEach, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { h, reactive, shallowRef, Suspense } from "vue";
import { chapters } from "../fixtures/data";

const searchQuran = vi.hoisted(() => vi.fn());
vi.mock("~/composables/useQuranData", () => ({ useChapters: () => ({ data: shallowRef(chapters) }) }));
vi.mock("#shared/lib/quran/api", () => ({ browserFetcher: vi.fn(), searchQuran }));

const { default: SearchPage } = await import("~/pages/search.vue");

const found = (verseKey: string) => ({
  query: "", total_results: 1, current_page: 1, total_pages: 1,
  results: [{ verse_key: verseKey, text: "", highlighted: "", translations: [] }],
});

async function open(q: string) {
  const route = reactive({ query: { q } });
  vi.stubGlobal("useHead", vi.fn());
  vi.stubGlobal("useRoute", () => route);
  vi.stubGlobal("useRouter", () => ({
    replace: async (to: string) => { await Promise.resolve(); route.query = { q: new URL(to, "http://x").searchParams.get("q")! }; },
  }));
  const w = mount({ render: () => h(Suspense, null, { default: () => h(SearchPage) }) });
  await flushPromises();
  return w;
}

async function search(w: Awaited<ReturnType<typeof open>>, q: string) {
  await w.find("#search-q").setValue(q);
  await w.find("form").trigger("submit");
  await flushPromises();
}

beforeEach(() => {
  searchQuran.mockReset();
  vi.stubGlobal("scrollTo", vi.fn());
});

it("searches again when the same words are submitted after a failure", async () => {
  searchQuran.mockRejectedValueOnce(new Error("down")).mockResolvedValueOnce(found("1:3"));
  const w = await open("mercy");
  expect(w.find('[role="alert"]').exists()).toBe(true);
  await search(w, "mercy");
  expect(searchQuran).toHaveBeenCalledTimes(2);
  expect(w.find('[role="alert"]').exists()).toBe(false);
  expect(w.text()).toContain("1:3");
});

it("doesn't show old results when a new search fails", async () => {
  searchQuran.mockResolvedValueOnce(found("1:3")).mockRejectedValueOnce(new Error("down"));
  const w = await open("mercy");
  expect(w.text()).toContain("1:3");
  await search(w, "light");
  expect(searchQuran).toHaveBeenCalledTimes(2);
  expect(w.find('[role="alert"]').exists()).toBe(true);
  expect(w.text()).not.toContain("1:3");
});
