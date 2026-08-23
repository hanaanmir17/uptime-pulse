/**
 * Vitest configuration for Uptime Pulse's core lib unit tests.
 *
 * Author: Hanaan Mir
 */

import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
    testTimeout: 15_000,
    coverage: {
      provider: "v8",
      include: ["lib/**/*.ts"],
      exclude: ["lib/db.ts", "lib/types.ts"],
    },
  },
});
