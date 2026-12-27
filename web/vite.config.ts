import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

/** Caminhos relativos: o mesmo build funciona no endereço do projeto e dentro do portfólio. */
export default defineConfig({
  base: "./",
  plugins: [react()],
  build: { target: "es2022", assetsInlineLimit: 0 },
  test: { include: ["tests/**/*.test.ts"] },
});
