// @ts-check
import tailwindcss from "@tailwindcss/vite"
import vercel from "@astrojs/vercel"
import sitemap from "@astrojs/sitemap"
import { defineConfig } from "astro/config"
import glsl from "vite-plugin-glsl"

// https://astro.build/config
export default defineConfig({
  site: "https://sujen.co",
  output: "server",
  adapter: vercel(),
  integrations: [sitemap()],
  vite: {
    plugins: [
      tailwindcss(),
      glsl({
        // file globs are optional; these are the common ones
        include: ["**/*.glsl", "**/*.wgsl", "**/*.vert", "**/*.frag"],
        exclude: ["**/node_modules/**", "**/dist/**"],

        // 🔑 Minify shader sources (removes comments & extra whitespace)
        // You can gate this to prod if you want.
        minify: true,
      }),
    ],
  },
})
