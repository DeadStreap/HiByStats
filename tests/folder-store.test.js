import { describe, it, expect } from 'vitest';
import {
  saveFolderSnapshot, listFolderSnapshots, readFolderSnapshot, deleteFolderSnapshot,
} from '../src/services/snapshots/folder-store.js';

class FakeWritable {
  constructor(handle) { this.handle = handle; this.chunks = []; }
  async write(chunk) {
    if (chunk instanceof Blob) this.chunks.push(new Uint8Array(await chunk.arrayBuffer()));
    else if (chunk instanceof ArrayBuffer) this.chunks.push(new Uint8Array(chunk));
    else this.chunks.push(new Uint8Array(chunk.buffer || chunk));
  }
  async close() {
    const total = this.chunks.reduce((s, c) => s + c.length, 0);
    const out = new Uint8Array(total);
    let off = 0;
    for (const c of this.chunks) { out.set(c, off); off += c.length; }
    this.handle.bytes = out;
    this.handle.modified = new Date();
  }
}

class FakeFileHandle {
  constructor(name, dir) { this.name = name; this.dir = dir; this.bytes = null; this.modified = new Date(0); }
  async createWritable() { return new FakeWritable(this); }
  async getFile() {
    if (!this.bytes) throw new Error('NotFound');
    return new File([this.bytes], this.name, { lastModified: this.modified.getTime() });
  }
}

class FakeDir {
  constructor() { this.files = new Map(); }
  async getFileHandle(name, opts = {}) {
    if (!this.files.has(name)) {
      if (!opts.create) throw new Error('NotFound');
      this.files.set(name, new FakeFileHandle(name, this));
    }
    return this.files.get(name);
  }
  async removeEntry(name) {
    if (!this.files.delete(name)) throw new Error('NotFound');
  }
  async *values() {
    for (const f of this.files.values()) {
      yield { kind: 'file', name: f.name, getFile: () => f.getFile() };
    }
  }
}

describe('folder snapshots', () => {
  it('writes a dated exact DB copy plus meta and reads it back', async () => {
    const dir = new FakeDir();
    const buffer = new Uint8Array([1, 2, 3, 4, 5]).buffer;
    const meta = await saveFolderSnapshot(dir, {
      buffer,
      label: 'Итог 2026',
      date: new Date(2026, 11, 31, 12, 0, 0).toISOString(),
      summary: { tracks: 2, plays: 5, ms: 1000, artists: 1, albums: 1 },
      hash: 'abc',
    });

    expect(meta.fileName).toMatch(/^2026-12-31_12-00_most_played\.db$/);
    expect(meta.metaFileName).toBe(meta.fileName.replace(/_most_played\.db$/, '_meta.json'));
    expect([...dir.files.keys()]).toHaveLength(2);

    const list = await listFolderSnapshots(dir);
    expect(list).toHaveLength(1);
    expect(list[0].label).toBe('Итог 2026');
    expect(list[0].source).toBe('folder');
    expect(list[0].dbSize).toBe(5);
    expect(list[0].summary.plays).toBe(5);

    const read = await readFolderSnapshot(dir, list[0]);
    expect(new Uint8Array(read)).toEqual(new Uint8Array([1, 2, 3, 4, 5]));

    expect(await deleteFolderSnapshot(dir, list[0])).toBe(true);
    expect(dir.files.size).toBe(0);
  });

  it('does not overwrite two snapshots taken in the same minute', async () => {
    const dir = new FakeDir();
    const date = new Date(2026, 0, 2, 3, 4, 0).toISOString();
    const a = await saveFolderSnapshot(dir, { buffer: new Uint8Array([1]).buffer, label: 'A', date });
    const b = await saveFolderSnapshot(dir, { buffer: new Uint8Array([2]).buffer, label: 'B', date });
    expect(a.fileName).not.toBe(b.fileName);
    expect(dir.files.size).toBe(4);
    const list = await listFolderSnapshots(dir);
    expect(list.map(x => x.label).sort()).toEqual(['A', 'B']);
  });
});
