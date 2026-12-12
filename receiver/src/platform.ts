import { parse, relative, resolve, sep } from "node:path";
import { chmod, link, rename, unlink } from "node:fs/promises";
export const windows = process.platform === "win32";
export function independentRoots(root: string, state: string): boolean {
  const contains = (parent: string, child: string) => {
    const path = relative(parent, child);
    return path === "" || (path !== ".." && !path.startsWith(".." + sep) && !parse(path).root);
  };
  return (
    root !== parse(root).root &&
    state !== parse(state).root &&
    !contains(root, state) &&
    !contains(state, root)
  );
}
export function pathIdentity(path: string): string {
  const prefix = String.fromCharCode(92, 92, 63, 92);
  if (path.startsWith(prefix + "UNC\\")) path = "\\\\" + path.slice(8);
  else if (path.startsWith(prefix)) path = path.slice(4);
  const canonical = resolve(path).normalize("NFC");
  return windows ? canonical.toLowerCase() : canonical;
}
export async function privateMode(path: string, mode: number) {
  if (!windows) await chmod(path, mode);
}
/**
 * Publication never replaces a file (unless `replace`): a hard link, which fails with EEXIST when the target is
 * taken, then on Windows the source removed (no rename there refuses to replace).
 */
export async function publishFile(source: string, target: string, replace = false) {
  if (replace) await rename(source, target);
  else {
    await link(source, target);
    if (windows) await unlink(source);
  }
}
