import fs from "fs";
import fsPromises from "fs/promises";
import path from "path";
import { env } from "../config/env";

export interface StorageProvider {
  saveBlob(storageKey: string, data: Buffer): Promise<void>;
  readBlobStream(storageKey: string): fs.ReadStream;
  blobExists(storageKey: string): Promise<boolean>;
  deleteBlob(storageKey: string): Promise<void>;
}

class LocalDiskStorage implements StorageProvider {
  private readonly baseDir: string;

  constructor(baseDir: string) {
    this.baseDir = baseDir;
  }

  private resolveSafePath(storageKey: string): string {
    const cleanName = path.basename(storageKey);
    const fullPath = path.resolve(this.baseDir, cleanName);
    if (!fullPath.startsWith(this.baseDir)) {
      throw new Error("Invalid storage path");
    }
    return fullPath;
  }

  async saveBlob(storageKey: string, data: Buffer): Promise<void> {
    await fsPromises.mkdir(this.baseDir, { recursive: true });
    const fullPath = this.resolveSafePath(storageKey);
    await fsPromises.writeFile(fullPath, data);
  }

  readBlobStream(storageKey: string): fs.ReadStream {
    const fullPath = this.resolveSafePath(storageKey);
    return fs.createReadStream(fullPath);
  }

  async blobExists(storageKey: string): Promise<boolean> {
    try {
      const fullPath = this.resolveSafePath(storageKey);
      await fsPromises.access(fullPath);
      return true;
    } catch {
      return false;
    }
  }

  async deleteBlob(storageKey: string): Promise<void> {
    try {
      const fullPath = this.resolveSafePath(storageKey);
      await fsPromises.unlink(fullPath);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "ENOENT") {
        throw err;
      }
    }
  }
}

export const mediaStorage: StorageProvider = new LocalDiskStorage(
  env.MEDIA_STORAGE_DIR
);
