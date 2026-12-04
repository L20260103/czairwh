import path from "node:path";

import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

// 打包成一个自带 JS/CSS 的 index.html。库存数据在 Supabase，打开时需要网络。
// GitHub Pages 项目站点在 /czairwh/。单文件产物不引用外部资源，设置 base 不改变打包字节。
export default defineConfig({
  // GitHub Pages lives under /czairwh/. The Android app loads the same build from its own folder.
  base: process.env.CAPACITOR ? "./" : "/czairwh/",
  plugins: [
    {
      name: "dev-public-under-base",
      configureServer(server) {
        server.middlewares.use((req, _res, next) => {
          const url = req.url ?? "";
          if (url.startsWith("/czairwh/") && /\.(webmanifest|png)(\?|$)/.test(url)) {
            req.url = url.slice("/czairwh".length);
          }
          next();
        });
      },
    },
    react(),
    tailwindcss(),
    // The app stays one HTML file. The barcode reader is a separate chunk so the
    // first open does not download it. It loads only when the phone has no built-in reader.
    viteSingleFile({ inlinePattern: ["app.js", "*.css"] }),
    {
      name: "split-barcode-decoder",
      enforce: "post",
      config() {
        return { build: { modulePreload: false } };
      },
      outputOptions(out) {
        return {
          ...out,
          codeSplitting: true,
          inlineDynamicImports: false,
          entryFileNames: "app.js",
          chunkFileNames: "chunks/[name]-[hash].js",
        };
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
