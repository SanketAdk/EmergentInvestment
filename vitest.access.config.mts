import { defineConfig } from "vitest/config";

// Needs local Supabase. One file at a time: they share a database, and memory is short.
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/access/**/*.test.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
