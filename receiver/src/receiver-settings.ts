import { homedir } from "node:os";
import { isAbsolute, join, resolve } from "node:path";
import { hostName, localIp } from "./validation.ts";

export interface ReceiverSettings {
  version: 1;
  root: string;
  port: number;
  /** "auto" (the network the PC is on, followed when it changes) or one of its private IPs. */
  bind: string;
  /**
   * What phones are given to reach this PC: "ip" (the address listened on) or a host name of the local network
   * (pc.home.lan), which keeps working when the PC's IP changes. Receivers before 2.0 don't write it.
   */
  host: string;
}
/** A bind preference is "auto" or a private IP of this PC. */
export const validBind = (bind: string) => bind === "auto" || localIp(bind);
/** A host preference is "ip" or a local host name. */
export const validHost = (host: string) => host === "ip" || hostName(host);
export function integerOption(
  name: string,
  value: string | number | undefined,
  fallback: number,
  min: number,
  max: number,
): number {
  const result = Number(value ?? fallback);
  if (!Number.isInteger(result) || result < min || result > max) {
    throw new Error(`Invalid ${name}`);
  }
  return result;
}
export function receiverSettings(
  values: Map<string, string>,
  saved: Partial<ReceiverSettings> | null,
  home?: string,
): ReceiverSettings {
  if (saved?.version !== undefined && saved.version !== 1) {
    throw new Error("Unsupported receiver configuration version");
  }
  if (saved?.root !== undefined && (typeof saved.root !== "string" || !isAbsolute(saved.root)))
    throw new Error("Invalid saved destination");
  if (saved?.bind !== undefined && typeof saved.bind !== "string") {
    throw new Error("Invalid saved bind preference");
  }
  if (saved?.host !== undefined && (typeof saved.host !== "string" || !validHost(saved.host))) {
    throw new Error("Invalid saved host name");
  }
  const host = values.get("--host") ?? saved?.host ?? "ip";
  if (!validHost(host)) {
    throw new Error("--host must be ip or a local host name such as pc.home.lan");
  }
  const chosenRoot = values.get("--root") ?? saved?.root ?? join(home ?? homedir(), "Captures");
  if (!chosenRoot) throw new Error("--root must not be empty");
  return {
    version: 1,
    root: resolve(chosenRoot),
    port: integerOption("--port", values.get("--port") ?? saved?.port, 8443, 1024, 65535),
    bind: values.get("--bind") ?? saved?.bind ?? "auto",
    host,
  };
}
export function pairingNeeded(devices: { revoked: boolean }[], explicitlyRequested: boolean): boolean {
  return explicitlyRequested || !devices.some((device) => !device.revoked);
}
