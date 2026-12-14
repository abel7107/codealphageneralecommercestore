import { defineConfig } from "vitest/config";

// Unit tests. They must never touch a real database.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.js"],
    exclude: ["**/node_modules/**", "tests/integration/**"],
  },
});
