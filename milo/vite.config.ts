import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  root: "web",
  base: "/milo-assets/",
  plugins: [react()],
  publicDir: false,
  build: { outDir: "../../public/milo-assets", emptyOutDir: true, manifest: true },
});
