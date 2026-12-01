import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

// /api is the unblinding desk (Vercel function in production; `node desk/server.mjs` locally).
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const desk = env.CODEBREAK_DESK_URL || "http://localhost:8787";
  return {
    plugins: [react()],
    server: { port: 5173, proxy: { "/api": { target: desk, changeOrigin: true } }, fs: { allow: [".."] } },
    build: { target: "es2022", chunkSizeWarningLimit: 4000 },
  };
});
