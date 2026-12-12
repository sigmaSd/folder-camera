import { jpegHeader } from "./jpeg.ts";
import { join, resolve } from "node:path";
import { independentRoots, privateMode, publishFile } from "./platform.ts";
import { createHash } from "node:crypto";
import { mkdir, open, rm } from "node:fs/promises";
import { isAlreadyExists, isNotFound } from "./runtime.ts";
import {
  durableJson,
  filenameFree,
  hashFile,
  names,
  noLinks,
  portableDirectory,
  readJson,
  Serial,
  syncDirectory,
} from "./files.ts";
import { fail, HttpError, type Metadata, metadata, type Receipt, same } from "./validation.ts";

interface StoredReceipt extends Receipt {
  storageRoot?: string;
}
interface Journal {
  storageRoot?: string;
  metadata: Metadata;
  temp: string;
  receivedAt: number;
  committed: boolean;
}
export class PhotoStore {
  readonly root: string;
  readonly state: string;
  private commit = new Serial();
  private locks = new Map<string, { serial: Serial; users: number }>();
  readonly partials: string;
  onCommitted?: (receipt: Receipt) => void;
  readonly receiverId: string;
  readonly maxSize: number;
  readonly timeoutMs: number;
  constructor(
    root: string,
    state: string,
    receiverId: string,
    maxSize = 64 * 1024 * 1024,
    timeoutMs = 240_000,
  ) {
    this.receiverId = receiverId;
    this.maxSize = maxSize;
    this.timeoutMs = timeoutMs;
    this.root = resolve(root);
    this.state = resolve(state);
    this.partials = join(this.root, ".folder-camera-partials");
    if (!independentRoots(this.root, this.state)) {
      throw new Error("State and photo root must be independent directories");
    }
  }
  async init(): Promise<void> {
    await mkdir(this.root, { recursive: true });
    await noLinks(this.root);
    await noLinks(this.state);
    await mkdir(join(this.state, "receipts"), {
      recursive: true,
      mode: 0o700,
    });
    await noLinks(join(this.state, "receipts"));
    await mkdir(join(this.state, "journals"), {
      recursive: true,
      mode: 0o700,
    });
    await noLinks(join(this.state, "journals"));
    await mkdir(this.partials, { recursive: true, mode: 0o700 });
    await noLinks(this.partials);
    await privateMode(this.partials, 0o700);
    // Startup precedes serving; published files with a journal are verified before receipt repair.
    for (const name of await names(join(this.state, "journals"))) {
      if (!/^[0-9a-f-]{36}\.json$/.test(name)) continue;
      const journal = await readJson<Journal>(join(this.state, "journals", name));
      if (!journal) continue;
      await this.recover(journal);
    }
    for (const name of await names(this.partials)) {
      if (/^[0-9a-f-]{36}\.part$/.test(name)) {
        await rm(join(this.partials, name));
      }
    }
  }
  private receiptPath(id: string) {
    return join(this.state, "receipts", `${id}.json`);
  }
  private journalPath(id: string) {
    return join(this.state, "journals", `${id}.json`);
  }
  private async destination(m: Metadata, create = false, root = this.root): Promise<string> {
    if (!independentRoots(resolve(root), this.state)) fail("unsafe_root", 409);
    m = metadata(m, 256 * 1024 * 1024);
    return join(await portableDirectory(root, m.relativePath.split("/"), create), m.filename);
  }
  async receipt(id: string): Promise<Receipt | null> {
    const stored = await readJson<StoredReceipt>(this.receiptPath(id));
    if (!stored) return null;
    const { storageRoot, ...receipt } = stored;
    if (!receipt) return null;
    if (receipt.receiverId !== this.receiverId) {
      fail("receipt_unavailable", 503);
    }
    try {
      const result = await hashFile(
        await this.destination(receipt, false, storageRoot ?? this.root),
        receipt.byteSize,
      );
      if (result.size !== receipt.byteSize || result.hash !== receipt.sha256) {
        fail("receipt_unavailable", 503);
      }
    } catch (e) {
      if (e instanceof HttpError && e.code === "unsafe_root") throw e;
      return fail("receipt_unavailable", 503);
    }
    return receipt;
  }
  private async recover(j: Journal): Promise<void> {
    try {
      const path = await this.destination(j.metadata, false, j.storageRoot ?? this.root);
      const actual = await hashFile(path, j.metadata.byteSize);
      if (actual.size !== j.metadata.byteSize || actual.hash !== j.metadata.sha256) return;
      // A different occupied file is never modified, and a hash mismatch never earns a receipt.
      const r: Receipt = {
        ...j.metadata,
        receiverId: this.receiverId,
        receivedAt: j.receivedAt,
      };
      await durableJson(this.receiptPath(r.photoId), {
        ...r,
        storageRoot: j.storageRoot ?? this.root,
      });
      await rm(this.journalPath(r.photoId));
      await syncDirectory(join(this.state, "journals"));
    } catch (e) {
      if (isNotFound(e) || e instanceof HttpError) return;
      throw e;
    }
  }
  protected persistReceipt(receipt: Receipt, storageRoot: string): Promise<void> {
    return durableJson(this.receiptPath(receipt.photoId), {
      ...receipt,
      storageRoot,
    });
  }
  /** Bind legacy receipts before changing the base; old photos are never redirected. */
  async bindLegacyDestinations(): Promise<void> {
    for (const directory of ["receipts", "journals"]) {
      for (const name of await names(join(this.state, directory))) {
        if (!/^[0-9a-f-]{36}\.json$/.test(name)) continue;
        const path = join(this.state, directory, name);
        const record = await readJson<Record<string, unknown>>(path);
        if (record && !record.storageRoot) {
          await durableJson(path, { ...record, storageRoot: this.root });
        }
      }
    }
  }
  put(m: Metadata, body: ReadableStream<Uint8Array> | null): Promise<Receipt> {
    m = metadata(m, this.maxSize);
    const requestDeadline = Date.now() + this.timeoutMs;
    let lock = this.locks.get(m.photoId);
    if (!lock) {
      lock = { serial: new Serial(), users: 0 };
      this.locks.set(m.photoId, lock);
    }
    lock.users++;
    return lock.serial
      .run(async () => {
        let old = await this.receipt(m.photoId);
        if (old) {
          if (!same(old, m)) {
            await body?.cancel();
            fail("conflict", 409);
          }
        }
        const journal = await readJson<Journal>(this.journalPath(m.photoId));
        if (journal) {
          if (!same(journal.metadata, m)) fail("conflict", 409);
          await this.recover(journal);
          const recovered = await this.receipt(m.photoId);
          if (recovered) {
            old = recovered;
          }
        }
        if (!body) fail("invalid_content", 422);
        const temp = `${crypto.randomUUID()}.part`;
        const tempPath = join(this.partials, temp);
        await noLinks(this.partials);
        const output = await open(tempPath, "wx", 0o600);
        let closed = false;
        const close = async () => {
          if (!closed) {
            closed = true;
            await output.close();
          }
        };
        let published = false;
        try {
          const hash = createHash("sha256");
          let size = 0;
          const prefix = new Uint8Array(256 * 1024);
          let prefixSize = 0;
          let first = new Uint8Array(0);
          let tail = new Uint8Array(0);
          const reader = body.getReader();
          const deadline = requestDeadline;
          try {
            while (true) {
              const remaining = deadline - Date.now();
              if (remaining <= 0) fail("upload_timeout", 408);
              let timer: ReturnType<typeof setTimeout> | undefined;
              const data = await Promise.race([
                reader.read(),
                new Promise<never>((_, reject) => {
                  timer = setTimeout(
                    () => reject(new HttpError("upload_timeout", 408)),
                    Math.min(remaining, 30_000),
                  );
                }),
              ]).finally(() => clearTimeout(timer));
              if (data.done) break;
              const head = data.value.subarray(0, prefix.length - prefixSize);
              prefix.set(head, prefixSize);
              prefixSize += head.length;
              size += data.value.length;
              if (size > m.byteSize || size > this.maxSize) {
                fail(old ? "conflict" : "excessive_size", old ? 409 : 413);
              }
              if (first.length < 2) {
                first = Uint8Array.from([...first, ...data.value.subarray(0, 2 - first.length)]);
              }
              tail = Uint8Array.from(
                [...tail, ...data.value.subarray(Math.max(0, data.value.length - 2))].slice(-2),
              );
              hash.update(data.value);
              let at = 0;
              while (at < data.value.length) {
                at += (await output.write(data.value, at, data.value.length - at)).bytesWritten;
              }
            }
          } catch (e) {
            await reader.cancel().catch(() => {});
            throw e;
          } finally {
            reader.releaseLock();
          }
          if (size !== m.byteSize || hash.digest("hex") !== m.sha256) {
            fail(old ? "conflict" : "content_mismatch", old ? 409 : 422);
          }
          if (
            !jpegHeader(prefix.subarray(0, prefixSize)) ||
            first[0] !== 255 ||
            first[1] !== 216 ||
            tail[0] !== 255 ||
            tail[1] !== 217
          )
            fail("invalid_content", 422);
          await output.sync();
          await close();
          if (old) return old;
          return await this.commit.run(async () => {
            const parent = await portableDirectory(this.root, m.relativePath.split("/"), true);
            await filenameFree(parent, m.filename);
            const receipt: Receipt = {
              ...m,
              receiverId: this.receiverId,
              receivedAt: Date.now(),
            };
            await durableJson(this.journalPath(m.photoId), {
              metadata: m,
              storageRoot: this.root,
              temp,
              receivedAt: receipt.receivedAt,
              committed: false,
            });
            await noLinks(parent);
            await noLinks(this.partials);
            // Platform adapters publish without replacing an occupied name.
            await publishFile(tempPath, join(parent, m.filename));
            published = true;
            await syncDirectory(parent);
            await this.persistReceipt(receipt, this.root);
            await rm(this.journalPath(m.photoId));
            await syncDirectory(join(this.state, "journals"));
            try {
              this.onCommitted?.(receipt);
            } catch {
              /* UI reporting cannot change a committed receipt. */
            }
            return receipt;
          });
        } catch (e) {
          if (isAlreadyExists(e)) fail("conflict", 409);
          if (e instanceof HttpError) throw e;
          if (e instanceof Error && /ENOSPC|No space left|disk full/i.test(e.message))
            fail("insufficient_storage", 507);
          fail("transient_failure", 503);
        } finally {
          await close().catch(() => {});
          // Journal is retained on publication/receipt failure; startup will validate the published bytes.
          await rm(tempPath).catch(() => {});
          if (!published) {
            /* A prior journal is deliberately retained to bind metadata across retries. */
          }
        }
      })
      .finally(() => {
        lock!.users--;
        if (lock!.users === 0) this.locks.delete(m.photoId);
      });
  }
}
