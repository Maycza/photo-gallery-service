import type { Readable } from "node:stream";

export interface StorageObjectInfo {
  exists: boolean;
  size: number;
}

export interface StorageProvider {
  exists(key: string): Promise<boolean>;
  stat(key: string): Promise<StorageObjectInfo>;
  getStream(key: string): Promise<Readable>;
  putBuffer(key: string, data: Buffer): Promise<void>;
  putStream(key: string, stream: Readable): Promise<void>;
  delete(key: string): Promise<void>;
}