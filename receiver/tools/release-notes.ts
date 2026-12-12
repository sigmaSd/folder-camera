// A receiver release's notes, as GitHub shows them: docs/releases/v<version>.md, written by hand for the people
// who use the receiver, with its images (docs/releases/images/, linked relatively so they show in the repository
// too) linked at `ref` so they show on the release page, then where to download.
//   node tools/release-notes.ts v<version> [ref]      ref: the git tag or commit the images are at
//                                                    (default: receiver-v<version>, the release's tag)
// Fails when the notes are missing: a release is not made without them (.github/workflows/receiver-release.yml).

import { readFileSync } from "node:fs";

const REPO = "sigmaSd/folder-camera";
const DOWNLOAD = "https://sigmasd.github.io/folder-camera/";

export function releaseNotes(markdown: string, ref: string): string {
  const raw = `https://raw.githubusercontent.com/${REPO}/${ref}/receiver/docs/releases/images/`;
  return `${markdown.trim().replace(/\]\(images\//g, `](${raw}`)}

---

**Download for your system:** ${DOWNLOAD} (or pick a file below; SHA256SUMS lists their checksums).
`;
}

if (import.meta.main) {
  const [version, ref = `receiver-${version}`] = process.argv.slice(2);
  if (!version) {
    console.error("usage: node tools/release-notes.ts v<version> [ref]");
    process.exit(1);
  }
  const file = new URL(`../docs/releases/${version}.md`, import.meta.url);
  let markdown: string;
  try {
    markdown = readFileSync(file, "utf8");
  } catch {
    console.error(`no release notes for ${version}: write receiver/docs/releases/${version}.md first`);
    process.exit(1);
  }
  process.stdout.write(releaseNotes(markdown, ref));
}
