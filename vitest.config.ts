import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "#shared": r("./shared"),
      "~": r("./app"),
    },
  },
  test: {
    environment: "happy-dom",
    include: ["shared/**/*.test.ts", "server/**/*.test.ts", "app/**/*.test.ts", "tests/unit/**/*.test.ts"],
    setupFiles: ["./tests/setup.ts"],
    restoreMocks: true,
  },
});
