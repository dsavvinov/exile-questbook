import { access, copyFile, mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

/** The file operations the app needs; an interface so tests can use an in-memory one. */
export interface FileSystem {
  exists(path: string): Promise<boolean>;
  readText(path: string): Promise<string>;
  /** Writes via a temporary file and a rename, so readers never see a half-written file. */
  writeTextAtomic(path: string, text: string): Promise<void>;
  copy(from: string, to: string): Promise<void>;
}

export class NodeFileSystem implements FileSystem {
  async exists(path: string): Promise<boolean> {
    try {
      await access(path);
      return true;
    } catch {
      return false;
    }
  }

  readText(path: string): Promise<string> {
    return readFile(path, "utf8");
  }

  async writeTextAtomic(path: string, text: string): Promise<void> {
    await mkdir(dirname(path), { recursive: true });
    const temporary = `${path}.questbook-tmp`;
    await writeFile(temporary, text, "utf8");
    await rename(temporary, path);
  }

  copy(from: string, to: string): Promise<void> {
    return copyFile(from, to);
  }
}
