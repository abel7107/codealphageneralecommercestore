import { defineConfig } from "vitest/config";

// Real PostgreSQL integration tests. Run with `npm run test:integration`,
// which prepares the dedicated test database before starting Vitest.
export default defineConfig({
  test: {
    include: ["tests/integration/**/*.test.js"],
    fileParallelism: false,
    testTimeout: 30000,
    hookTimeout: 30000,
  },
});
