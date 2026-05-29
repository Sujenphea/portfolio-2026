import path from "path"
import { fileURLToPath } from "url"
import { defineConfig } from "vitest/config"

const __dirname = path.dirname(fileURLToPath(import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      // Stub out the heavy Properties module (Three.js / Loader) for unit tests
      "../../utils/properties": path.resolve(__dirname, "tests/stubs/properties.ts"),
    },
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./tests/setup.ts"],
    include: ["tests/**/*.test.ts", "tests/unit/**/*.test.ts"],
  },
})
