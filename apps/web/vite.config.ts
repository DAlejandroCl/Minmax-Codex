/// <reference types="vitest/config" />
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv, type Plugin } from "vite";

const pkg = (name: string) =>
  fileURLToPath(new URL(`../../packages/${name}/src/index.ts`, import.meta.url));

/** Rutas públicas indexables (la 404 y las rutas internas no entran). */
const PUBLIC_ROUTES = ["/", "/calculadora", "/armory"] as const;

/**
 * Emite robots.txt y sitemap.xml al compilar. El sitemap exige URLs absolutas, así que solo se genera
 * si hay `SITE_URL` (p. ej. SITE_URL=https://minmax-codex.example); robots.txt se emite siempre.
 */
function seoFiles(siteUrl: string | undefined): Plugin {
  const origin = siteUrl?.replace(/\/$/, "");
  return {
    name: "minmax-seo-files",
    apply: "build",
    generateBundle() {
      const robots = [
        "User-agent: *",
        "Allow: /",
        ...(origin ? [`Sitemap: ${origin}/sitemap.xml`] : []),
      ];
      this.emitFile({ type: "asset", fileName: "robots.txt", source: `${robots.join("\n")}\n` });
      if (!origin) return;
      const urls = PUBLIC_ROUTES.map(
        (r) => `  <url><loc>${origin}${r === "/" ? "/" : r}</loc></url>`,
      );
      const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
      this.emitFile({ type: "asset", fileName: "sitemap.xml", source: xml });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), seoFiles(loadEnv(mode, process.cwd(), "SITE").SITE_URL)],
  // Los paquetes del monorepo se resuelven desde su código fuente: `pnpm dev` no exige compilarlos antes.
  resolve: {
    alias: {
      "@minmax-codex/shared": pkg("shared"),
      "@minmax-codex/optimizer": pkg("optimizer"),
    },
  },
  worker: { format: "es" },
  test: {
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    css: false,
  },
}));
