import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const webDir = path.dirname(fileURLToPath(import.meta.url));

const backendProxy = {
  "/health": {
    target: "http://127.0.0.1:8081",
    changeOrigin: true
  },
  "/api": {
    target: "http://127.0.0.1:8081",
    changeOrigin: true
  }
};

export default defineConfig({
  root: webDir,
  plugins: [react()],
  resolve: {
    alias: {
      "@artforge/shared": path.resolve(
        webDir,
        "../../packages/shared/src/index.ts"
      )
    }
  },
  server: {
    host: "0.0.0.0",
    port: 3000,
    allowedHosts: true,
    proxy: backendProxy
  },
  preview: {
    host: true,
    port: 4173,
    proxy: backendProxy
  },
  build: {
    outDir: "dist-web",
    emptyOutDir: true
  }
});
