import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// O build vai para dist/ e é servido por ../servidor.mjs na raiz do site.
export default defineConfig({
  plugins: [react()],
  base: "/",
  build: {
    outDir: "dist",
    assetsDir: "_app",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        index: "index.html",
        assinar: "assinar.html",
        instalar: "instalar.html",
        sobre: "sobre.html",
        painel: "painel.html",
      },
    },
  },
  server: { port: 5180 },
});
