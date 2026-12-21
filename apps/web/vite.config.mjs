import { defineConfig } from "vite";
export default defineConfig({
  css: { postcss: { plugins: [] } },
  esbuild: { jsx: "automatic" },
  server: { proxy: { "/api": "http://127.0.0.1:3000" } },
  build: { outDir: "../../dist/web", emptyOutDir: true },
});
