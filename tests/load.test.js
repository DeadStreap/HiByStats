import { describe, it, expect, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

vi.mock('../src/services/snapshots/repository.js', () => ({
  saveAutoSnapshot: vi.fn(async () => true),
  importSnapshotBuffer: vi.fn(async () => ({ id: 'imported' })),
  restoreAutoStats: vi.fn(async () => null),
}));

import { handleDbFiles } from '../src/services/db/load.js';
import { state } from '../src/state/store.js';

globalThis.document = { querySelector: () => null };

function makeDb(trackPath) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hiby-load-'));
  const file = path.join(dir, 'test.db');
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE most_played (path TEXT, name TEXT, info_id INTEGER, frequency INTEGER, begin_time INTEGER, end_time INTEGER)');
  db.prepare('INSERT INTO most_played VALUES (?, ?, 1, 2, 0, 180000)').run(trackPath, 'Song');
  db.exec("VACUUM INTO '" + file.replace(/'/g, "''") + "'");
  db.close();
  const buf = fs.readFileSync(file);
  fs.rmSync(dir, { recursive: true, force: true });
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

describe('handleDbFiles', () => {
  it('loads the newest .db as current and imports the older one as a snapshot', async () => {
    const files = [
      new File([makeDb('Old/Album/01.flac')], 'old.db', { lastModified: 1000 }),
      new File([makeDb('New/Album/01.flac')], 'new.db', { lastModified: 2000 }),
    ];
    const res = await handleDbFiles(files);
    expect(res).toEqual({ loaded: 1, imported: 1, errors: [] });
    expect(state.player.dbName).toBe('new.db');
    expect(state.library.stats.tracks[0].path).toBe('New/Album/01.flac');
  });

  it('falls back to the next DB when the newest file is corrupt', async () => {
    const files = [
      new File([makeDb('Fallback/Album/01.flac')], 'old.db', { lastModified: 1000 }),
      new File([new Uint8Array(200)], 'broken.db', { lastModified: 3000 }),
    ];
    const res = await handleDbFiles(files);
    expect(res.loaded).toBe(1);
    expect(res.imported).toBe(0);
    expect(res.errors).toHaveLength(1);
    expect(res.errors[0]).toContain('broken.db');
    expect(state.player.dbName).toBe('old.db');
  });
});
