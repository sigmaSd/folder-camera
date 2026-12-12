// Is a newer receiver out? The repository's releases also hold the Android app's (v1.0.6) and the engine
// package's (receiver-engine-v1.3.1), so electron-updater's "latest release" would be the wrong one: this reads
// the list and keeps only receiver-vX.Y.Z. A notice only: the window says "x.y.z is out" with a link to the
// release, and nothing is downloaded or installed. Asked at launch and once a day, by a packaged copy that
// hasn't turned it off (Settings); what GitHub sees is a request for the public release list.

export const RELEASES = "https://api.github.com/repos/sigmaSd/folder-camera/releases?per_page=40";
export const DOWNLOADS = "https://sigmasd.github.io/folder-camera/";

export interface Update {
  version: string;
  /** The release's page, with its notes and packages. */
  url: string;
}

/** [major, minor, patch] of a plain x.y.z, else null (a pre-release is not offered). */
function parse(version: string): [number, number, number] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export function newer(candidate: string, current: string): boolean {
  const a = parse(candidate),
    b = parse(current);
  if (!a || !b) return false;
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i];
  return false;
}

interface Release {
  tag_name?: unknown;
  html_url?: unknown;
  draft?: unknown;
  prerelease?: unknown;
}

/** The newest published receiver release above `current`, from GitHub's release list; null if none. */
export function pickUpdate(releases: unknown, current: string): Update | null {
  if (!Array.isArray(releases)) return null;
  let best: Update | null = null;
  for (const r of releases as Release[]) {
    if (r.draft || r.prerelease || typeof r.tag_name !== "string") continue;
    const version = /^receiver-v(.+)$/.exec(r.tag_name)?.[1];
    if (!version || !newer(version, best?.version ?? current)) continue;
    const url =
      typeof r.html_url === "string" && r.html_url.startsWith("https://github.com/") ? r.html_url : DOWNLOADS;
    best = { version, url };
  }
  return best;
}

/** Ask GitHub; null when there's nothing newer or it can't be told (offline, rate-limited). */
export async function checkForUpdate(current: string, get: typeof fetch = fetch): Promise<Update | null> {
  try {
    const response = await get(RELEASES, {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "folder-camera-receiver" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) return null;
    return pickUpdate(await response.json(), current);
  } catch {
    return null;
  }
}
