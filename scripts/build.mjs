import { build } from "vite";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const outDir = resolve(root, "dist");

// 1. Build popup HTML/CSS/JS and copy `public/` (manifest.json + icons).
await build({
  root: resolve(root, "src/popup"),
  publicDir: resolve(root, "public"),
  base: "./",
  build: {
    outDir,
    emptyOutDir: true,
    target: "es2022",
    minify: "esbuild",
    rollupOptions: {
      input: resolve(root, "src/popup/popup.html"),
    },
  },
});

// 2. Build standalone IIFE for the MAIN-world content script.
await build({
  root,
  publicDir: false,
  build: {
    outDir,
    emptyOutDir: false,
    target: "es2022",
    minify: "esbuild",
    lib: {
      entry: resolve(root, "src/main.ts"),
      name: "KrillionAnswerSort",
      formats: ["iife"],
      fileName: () => "content.js",
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});

// 3. Build standalone IIFE for the ISOLATED-world settings bridge.
await build({
  root,
  publicDir: false,
  build: {
    outDir,
    emptyOutDir: false,
    target: "es2022",
    minify: "esbuild",
    lib: {
      entry: resolve(root, "src/bridge/extensionBridge.ts"),
      name: "KrillionAnswerSortBridge",
      formats: ["iife"],
      fileName: () => "bridge.js",
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});
