// The licenses of what the receiver bundles (package.json "dependencies" and everything they need, which
// `vp pack` puts in dist/app/electron.mjs), from node_modules, after `vp install`:
//   app/ui/public/licenses.txt          every license text, shown in the window (Settings → Open-source licenses)
//   ../third_party/licenses/receiver/   a copy of each package's license files
//   ../third_party/receiver/README.md   the table of packages, versions and licenses
// Electron's own (Electron's LICENSE, Chromium's LICENSES.chromium.html) ship beside the app in every package:
// electron-builder puts them there.
//   node tools/licenses.ts           write them
//   node tools/licenses.ts --check   fail if they are out of date (CI, after a dependency change)

import {
  existsSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  mkdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const REPO = join(ROOT, "..");
const LICENSE_FILE = /^(licen[cs]e|notice|copying)([.-].*)?$/i;

interface Package {
  name: string;
  version: string;
  license: string;
  dir: string;
  files: string[];
}

/** The folder of `name` as Node finds it from `from` (a package's folder): its node_modules, then up. */
function locate(name: string, from: string): string {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, "node_modules", name);
    if (existsSync(join(candidate, "package.json"))) return realpathSync(candidate);
    if (dirname(dir) === dir) throw new Error(`${name} is not installed (from ${from}): run vp install`);
  }
}

/** Every package `root` needs at run time, once each, sorted by name. */
function tree(root: string): Package[] {
  const found = new Map<string, Package>();
  const visit = (dir: string, deps: Record<string, string>) => {
    for (const name of Object.keys(deps)) {
      const at = locate(name, dir);
      if (found.has(at)) continue;
      const manifest = JSON.parse(readFileSync(join(at, "package.json"), "utf8"));
      found.set(at, {
        name: manifest.name,
        version: manifest.version,
        license: typeof manifest.license === "string" ? manifest.license : "see the license file",
        dir: at,
        files: readdirSync(at)
          .filter((f) => LICENSE_FILE.test(f))
          .sort(),
      });
      visit(at, manifest.dependencies ?? {});
    }
  };
  visit(root, JSON.parse(readFileSync(join(root, "package.json"), "utf8")).dependencies ?? {});
  return [...found.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
  );
}

const packages = tree(ROOT);
const missing = packages.filter((p) => !p.files.length);
if (missing.length) {
  console.error(`No license file in: ${missing.map((p) => `${p.name}@${p.version}`).join(", ")}`);
  process.exit(1);
}

const text = [
  "Folder Camera Receiver — GPL-3.0-or-later. https://github.com/sigmaSd/folder-camera",
  "",
  "It includes the open-source packages below, under their own licenses. Electron and Chromium's licenses",
  "are in the app's folder (LICENSE.electron.txt, LICENSES.chromium.html).",
  "",
  ...packages.flatMap((p) => [
    "=".repeat(78),
    `${p.name} ${p.version} (${p.license})`,
    "=".repeat(78),
    "",
    // plain line endings, as Git keeps the file (some packages ship CRLF license files)
    ...p.files.map((f) => readFileSync(join(p.dir, f), "utf8").replaceAll("\r\n", "\n").trimEnd() + "\n"),
  ]),
].join("\n");

const table = [
  "# Receiver dependency licenses",
  "",
  "What the desktop receiver bundles, from `receiver/package.json` and `receiver/pnpm-lock.yaml` (exact versions",
  "and integrity hashes there). Each package's license files are copied to `third_party/licenses/receiver/`;",
  "`node tools/licenses.ts` in receiver/ writes this table, the copies and the text the app shows.",
  "Electron and Chromium's licenses ship beside the app in each package.",
  "",
  "| Package | Version | License |",
  "|---|---|---|",
  ...packages.map((p) => `| ${p.name} | ${p.version} | ${p.license} |`),
  "",
].join("\n");

const copies = new Map(
  packages.flatMap((p) =>
    p.files.map(
      (f) => [`${p.name.replace("/", "__")}_${p.version}_${f}`, readFileSync(join(p.dir, f))] as const,
    ),
  ),
);

const outputs = {
  text: join(ROOT, "app", "ui", "public", "licenses.txt"),
  table: join(REPO, "third_party", "receiver", "README.md"),
  copies: join(REPO, "third_party", "licenses", "receiver"),
};

if (process.argv.includes("--check")) {
  const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : "");
  const present = existsSync(outputs.copies) ? readdirSync(outputs.copies).sort() : [];
  const stale =
    read(outputs.text) !== text ||
    read(outputs.table) !== table ||
    present.join("\n") !== [...copies.keys()].sort().join("\n");
  if (stale) {
    console.error(
      "The license files are out of date: run `node tools/licenses.ts` in receiver/ and commit them.",
    );
    process.exit(1);
  }
  console.log(`Licenses up to date (${packages.length} packages).`);
} else {
  writeFileSync(outputs.text, text);
  writeFileSync(outputs.table, table);
  rmSync(outputs.copies, { recursive: true, force: true });
  mkdirSync(outputs.copies, { recursive: true });
  for (const [name, bytes] of copies) writeFileSync(join(outputs.copies, name), bytes);
  console.log(`${packages.length} packages: ${outputs.text}, ${outputs.table}, ${outputs.copies}/`);
}
