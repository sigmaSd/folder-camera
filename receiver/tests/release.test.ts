import { existsSync, readFileSync } from "node:fs";
import { test } from "vite-plus/test";
import { releaseNotes } from "../tools/release-notes.ts";
import { assert } from "./helpers.ts";

const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  version: string;
};

test("this version has its release notes, written before it is tagged", () => {
  assert.ok(existsSync(new URL(`../docs/releases/v${pkg.version}.md`, import.meta.url)));
});

test("release notes: images are linked where GitHub's release page can show them, then where to download", () => {
  const notes = releaseNotes("## New\n\n![A screen](images/x.jpg)\n", "receiver-v1.2.3");
  assert.ok(
    notes.includes(
      "](https://raw.githubusercontent.com/sigmaSd/folder-camera/receiver-v1.2.3/receiver/docs/releases/images/x.jpg)",
    ),
  );
  assert.ok(notes.includes("Download for your system"));
});
