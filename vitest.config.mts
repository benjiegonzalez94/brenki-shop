import { fileURLToPath } from "node:url";

import { defineConfig } from "vitest/config";

/**
 * Configuración de Vitest para pruebas unitarias e integración de Brenki Shop.
 * Replica el alias `@` -> `./src` definido en `tsconfig.json`.
 */
export default defineConfig({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.spec.ts"],
    clearMocks: true,
  },
});
