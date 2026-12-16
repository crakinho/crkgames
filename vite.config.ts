import { defineConfig } from "vitest/config"

export default defineConfig({
  base: "./",
  build: { target: "es2020", assetsInlineLimit: 0, chunkSizeWarningLimit: 1600 },
  server: { host: true, port: 5173 },
  preview: { host: true, port: 4173 },
  test: { include: ["tests/unit/**/*.test.ts", "tests/simulation/**/*.test.ts"], environment: "node", testTimeout: 120000 },
})
