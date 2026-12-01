import path from "path";
import { fileURLToPath } from "url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const here = path.dirname(fileURLToPath(import.meta.url));
// Follow the API's PORT from server/.env so changing it there is enough.
const apiPort = loadEnv("development", path.resolve(here, "../server"), "").PORT || 3000;

// In development the React app calls relative /api/* URLs and Vite forwards
// them to the Express server, so frontend and API behave as one origin —
// exactly like production on Vercel. API_PROXY_TARGET lets tests use another port.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // "@/components/ui/button" → src/components/ui/button.jsx (shadcn/ui convention;
    // the same alias is declared in jsconfig.json for the editor).
    alias: { "@": path.resolve(here, "src") },
  },
  optimizeDeps: {
    // Libraries that are only imported on demand (PDF download / PDF import).
    // Pre-bundling them at start-up avoids a full page reload in development
    // the first time someone downloads or uploads a PDF.
    include: ["jspdf", "html2canvas-pro", "react-pdftotext"],
  },
  build: {
    // The first-load file is ~680 kB (~210 kB compressed). pdf.js (~400 kB), the
    // PDF download libraries and the app pages are separate files, downloaded
    // only when needed (see App.jsx, pages/Workspace.jsx and lib/pdf.js).
    chunkSizeWarningLimit: 800,
  },
  server: {
    proxy: {
      "/api": process.env.API_PROXY_TARGET || `http://127.0.0.1:${apiPort}`,
    },
  },
});
