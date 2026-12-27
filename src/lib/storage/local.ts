import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import type { Readable } from "node:stream";
import type { StorageObjectInfo, StorageProvider } from "./provider";

function getStorageRoot(): string {
  const raw =
    process.env.STORAGE_ROOT ??
    path.resolve(process.cwd(), "../srv/gallery-data");

  return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
}

export class LocalStorageProvider implements StorageProvider {
  private readonly root: string;

  constructor(root = getStorageRoot()) {
    this.root = path.resolve(root);
  }

  private resolveSafePath(key: string): string {
    if (!key || key.includes("\0")) {
      throw new Error("Invalid storage key.");
    }

    const normalizedKey = key.replaceAll("\\", "/").replace(/^\/+/, "");
    const resolved = path.resolve(this.root, normalizedKey);
    const relative = path.relative(this.root, resolved);

    if (
      relative === "" ||
      relative.startsWith("..") ||
      path.isAbsolute(relative)
    ) {
      throw new Error("Storage key escapes STORAGE_ROOT.");
    }

    return resolved;
  }

  async exists(key: string): Promise<boolean> {
    const fullPath = this.resolveSafePath(key);
    try {
      await fsp.access(fullPath, fs.constants.R_OK);
      return true;
    } catch {
      return false;
    }
  }

  async stat(key: string): Promise<StorageObjectInfo> {
    const fullPath = this.resolveSafePath(key);
    try {
      const info = await fsp.stat(fullPath);
      return { exists: info.isFile(), size: info.size };
    } catch {
      return { exists: false, size: 0 };
    }
  }

  async getStream(key: string): Promise<Readable> {
    const fullPath = this.resolveSafePath(key);
    const info = await fsp.stat(fullPath);
    if (!info.isFile()) {
      throw new Error("Stored object is not a file.");
    }
    return fs.createReadStream(fullPath);
  }

  async putBuffer(key: string, data: Buffer): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    await fsp.mkdir(path.dirname(fullPath), { recursive: true });
    const tmpPath = `${fullPath}.tmp-${process.pid}-${Date.now()}`;
    await fsp.writeFile(tmpPath, data);
    await fsp.rename(tmpPath, fullPath);
  }

  async putStream(key: string, stream: Readable): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    await fsp.mkdir(path.dirname(fullPath), { recursive: true });
    const tmpPath = `${fullPath}.tmp-${process.pid}-${Date.now()}`;
    await pipeline(stream, fs.createWriteStream(tmpPath));
    await fsp.rename(tmpPath, fullPath);
  }

  async delete(key: string): Promise<void> {
    const fullPath = this.resolveSafePath(key);
    try {
      await fsp.unlink(fullPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw err;
      }
    }
  }
}

let defaultStorage: LocalStorageProvider | null = null;

export function getStorageProvider(): StorageProvider {
  if (!defaultStorage) {
    defaultStorage = new LocalStorageProvider();
  }
  return defaultStorage;
}