// Sample data for screenshots: two phones paired and a few photos received, by a receiver started on scratch
// folders — as phones do it (the control API's pairing code, then HTTPS pinned to the receiver's certificate),
// with the test photo (tests/fixtures/photo.jpg) under made-up names. Never on a real state folder.
//   node tools/sample-data.ts <state folder of a running receiver started with --bind 127.0.0.1>
// Leaves a fresh pairing code up, so the window shows its QR.

import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { request } from "node:https";
import { join } from "node:path";

const state = process.argv[2];
if (!state || !state.includes("tmp")) {
  console.error("usage: node tools/sample-data.ts <scratch state folder> (a folder under a tmp/ path)");
  process.exit(2);
}
const photo = await readFile(new URL("../tests/fixtures/photo.jpg", import.meta.url));
const ca = await readFile(join(state, "certificate.pem"), "utf8");
const control = JSON.parse(await readFile(join(state, "desktop-instance.json"), "utf8")) as {
  port: number;
  token: string;
};

async function controlCall(path: string) {
  const response = await fetch(`http://127.0.0.1:${control.port}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${control.token}` },
  });
  return (await response.json()) as { endpoint: string };
}

function https(url: string, method: string, headers: Record<string, string>, body: Uint8Array | string) {
  return new Promise<{ status: number; json: unknown }>((resolve, reject) => {
    const req = request(url, { method, headers, ca, agent: false }, (res) => {
      let text = "";
      res.on("data", (b: Buffer) => (text += b));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, json: text ? JSON.parse(text) : null }));
    });
    req.on("error", reject);
    req.end(body);
  });
}

async function pair(deviceName: string) {
  const code = await controlCall("/pairing");
  const r = await https(
    `${code.endpoint}/v1/pair`,
    "POST",
    { "Content-Type": "application/json" },
    JSON.stringify({ ...code, deviceName }),
  );
  return { endpoint: code.endpoint, token: (r.json as { token: string }).token };
}

const pixel = await pair("Pixel 8");
await pair("Galaxy A55");
const photos: [string, string][] = [
  ["Site visits/Rue de Marseille 14/Kitchen", "20261212_091512.jpg"],
  ["Site visits/Rue de Marseille 14/Kitchen", "20261212_091547.jpg"],
  ["Site visits/Rue de Marseille 14/Bathroom", "20261212_093020.jpg"],
  ["Inventory/Shelf B", "20261212_101233.jpg"],
  ["Receipts/December", "20261212_112908.jpg"],
];
for (const [relativePath, filename] of photos) {
  const photoId = randomUUID();
  const meta = {
    version: 1,
    photoId,
    relativePath,
    filename,
    mimeType: "image/jpeg",
    byteSize: photo.length,
    sha256: createHash("sha256").update(photo).digest("hex"),
  };
  const r = await https(
    `${pixel.endpoint}/v1/photos/${photoId}`,
    "PUT",
    {
      Authorization: `Bearer ${pixel.token}`,
      "Content-Type": "image/jpeg",
      "X-FolderCamera-Metadata": Buffer.from(JSON.stringify(meta)).toString("base64url"),
    },
    photo,
  );
  if (r.status !== 200) throw new Error(`${filename}: ${r.status} ${JSON.stringify(r.json)}`);
}
await controlCall("/pairing"); // the QR, for another phone
console.log(`2 phones paired, ${photos.length} photos received.`);
