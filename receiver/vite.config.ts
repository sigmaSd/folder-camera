// The whole toolchain, through Vite+ (`vp`):
//   vp build   the window's page (app/ui/index.html and its script) → app/ui/dist/
//   vp pack    Electron's main process, with the receiver and the window's server in it, one file → dist/app/
//   vp check   format (Oxfmt), lint (Oxlint) and type-check (TypeScript 7) — at commit (.vite-hooks/pre-commit)
//   vp lint    lint and type-check, no formatting: while editing
//   vp test    the tests (Vitest), tests/*.test.ts

import { fileURLToPath } from "node:url";
import { defineConfig } from "vite-plus";

const pages = ["index"]; // one per app/ui/<page>.html
const ui = fileURLToPath(new URL("./app/ui/", import.meta.url)); // a path on Windows too (C:\…, not /C:/…)

export default defineConfig({
  root: ui,
  base: "/",
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "chrome140", // Electron's Chromium
    rollupOptions: { input: Object.fromEntries(pages.map((p) => [p, `${ui}${p}.html`])) },
  },

  fmt: {
    printWidth: 110,
    ignorePatterns: ["app/ui/dist/**", "dist/**", "node/dist/**", "pnpm-lock.yaml", "*.md"],
  },
  lint: {
    ignorePatterns: ["app/ui/dist/**", "dist/**", "node/**"],
    options: { typeAware: true, typeCheck: true },
    rules: {
      // deliberate here: the window starts work it doesn't wait for (each catches and shows its own errors)
      "typescript/no-floating-promises": "off",
      // deliberate here: untyped input (JSON, forms) is cleaned with String(x ?? "")
      "typescript/no-base-to-string": "off",
      "typescript/restrict-template-expressions": "off",
      // deliberate here: [...text] walks code points; [...list] copies a list changed while walked
      "typescript/no-misused-spread": "off",
      "unicorn/no-useless-spread": "off",
    },
    overrides: [{ files: ["tests/**"], rules: { "typescript/require-array-sort-compare": "off" } }],
  },
  // formatted, linted and type-checked when committed (.vite-hooks/pre-commit), not while editing
  staged: { "*": "vp check --fix" },
  test: {
    root: fileURLToPath(new URL(".", import.meta.url)),
    include: ["tests/*.test.ts"],
    testTimeout: 30_000, // a 3072-bit certificate is made on first start: seconds on a slow CI machine
  },
  pack: {
    entry: { electron: "shell/electron/main.ts" },
    outDir: "dist/app",
    format: "esm",
    platform: "node",
    target: "node24",
    clean: true,
    dts: false,
    // dependencies bundled in: the package needs no node_modules (Electron itself is the runtime)
    deps: { alwaysBundle: [/.*/], neverBundle: ["electron"], onlyBundle: false },
  },
});
