import { homedir } from "node:os";
import { posix, win32 } from "node:path";

/** Linux defaults follow XDG; an explicit --state always wins. */
export function stateDirectory(
  explicit: string | undefined,
  environment: {
    xdgStateHome?: string;
    home?: string;
    platform?: string;
    localAppData?: string;
  } = {},
): string {
  const paths =
    environment.platform === "win32" || (!environment.platform && process.platform === "win32")
      ? win32
      : posix;
  if (explicit !== undefined) {
    if (!explicit) throw new Error("--state must not be empty");
    return paths.resolve(explicit);
  }
  const home = environment.home && paths.isAbsolute(environment.home) ? environment.home : homedir();
  if (environment.platform === "win32") {
    const local = environment.localAppData;
    return paths.join(
      local && paths.isAbsolute(local) ? local : paths.join(home, "AppData", "Local"),
      "FolderCamera",
    );
  }
  if (environment.platform === "darwin") {
    return paths.join(home, "Library", "Application Support", "FolderCamera");
  }
  const xdg = environment.xdgStateHome;
  return paths.join(
    xdg && paths.isAbsolute(xdg) ? xdg : paths.join(home, ".local", "state"),
    "folder-camera",
  );
}
