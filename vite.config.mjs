import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  worker: { format: "es" },
  build: {
    outDir: "dist/client",
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes("node_modules") &&
            /highlight\.js|marked|dompurify|katex/.test(id)
          )
            return "markdown";
        },
      },
    },
  },
  optimizeDeps: {
    include: ["react", "react-dom/client"],
  },
  server: {
    host: "127.0.0.1",
    allowedHosts: ["terminal.local"],
    warmup: {
      clientFiles: ["./src/main.jsx"],
    },
  },
  plugins: [react()],
});
