import { describe, it, expect } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseDb, parseCreateColumns } from '../src/core/sqlite.js';

function makeDb(rows, { bigName = false } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hiby-sqlite-'));
  const file = path.join(dir, 'test.db');
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE unrelated (id INTEGER PRIMARY KEY, value TEXT)');
  db.exec('INSERT INTO unrelated (value) VALUES (\'x\')');
  db.exec('CREATE TABLE most_played (path TEXT, name TEXT, info_id INTEGER, frequency INTEGER, begin_time INTEGER, end_time INTEGER)');
  const stmt = db.prepare('INSERT INTO most_played (path, name, info_id, frequency, begin_time, end_time) VALUES (?, ?, ?, ?, ?, ?)');
  for (const r of rows) stmt.run(...r);
  if (bigName) {
    stmt.run('Big/Album/01 - Long.flac', 'L'.repeat(20000), null, 1, 0, 240000);
  }
  db.exec("VACUUM INTO '" + file.replace(/'/g, "''") + "'");
  db.close();
  const buf = fs.readFileSync(file);
  fs.rmSync(dir, { recursive: true, force: true });
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
}

describe('parseDb', () => {
  it('selects most_played even when it is not the first table', () => {
    const buf = makeDb([
      ['Artist/Album (2020)/01 - Song.flac', 'Song', 1, 3, 0, 180000],
      ['Artist/Album (2020)/02 - Other.flac', 'Other', 2, 1, 0, 200000],
    ]);
    const db = parseDb(buf);
    expect(db.tableName).toBe('most_played');
    expect(db.columns).toEqual(['path', 'name', 'info_id', 'frequency', 'begin_time', 'end_time']);
    expect(db.rows).toHaveLength(2);
    expect(db.rows[0]).toEqual(['Artist/Album (2020)/01 - Song.flac', 'Song', 1, 3, 0, 180000]);
  });

  it('reads a payload that spills onto overflow pages', () => {
    const buf = makeDb([
      ['Artist/Album (2020)/01 - Song.flac', 'Song', 1, 3, 0, 180000],
    ], { bigName: true });
    const db = parseDb(buf);
    const long = db.rows.find(r => r[0] === 'Big/Album/01 - Long.flac');
    expect(long).toBeTruthy();
    expect(long[1]).toHaveLength(20000);
  });

  it('rejects non-SQLite data', () => {
    expect(() => parseDb(new Uint8Array(200).buffer)).toThrow(/SQLite/i);
  });
});

describe('parseCreateColumns', () => {
  it('handles quoted names, constraints and nested parens', () => {
    const cols = parseCreateColumns('CREATE TABLE t ("path" TEXT, `name` TEXT, freq INTEGER DEFAULT (0), PRIMARY KEY (path), UNIQUE (name))');
    expect(cols).toEqual(['path', 'name', 'freq']);
  });
});
