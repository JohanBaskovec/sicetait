import { defineConfig } from "vitest/config";

// Les tests portent sur la logique pure : pas besoin du plugin Cloudflare.
export default defineConfig({
  test: { include: ["test/**/*.test.ts"] },
});
