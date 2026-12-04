/* Minimal read-only SQLite reader. Works in Node (tests) and browser. */

export class DbError extends Error {}

function readVarint(dv, off, out) {
  let result = 0, bytes = 0;
  for (;;) {
    const b = dv.getUint8(off + bytes);
    if (bytes === 8) { out.value = result * 256 + b; out.len = 9; return; }
    result = (result * 128) + (b & 0x7f);
    bytes++;
    if (!(b & 0x80)) { out.value = result; out.len = bytes; return; }
  }
}

export function parseDb(buffer) {
  const dv = new DataView(buffer);
  if (buffer.byteLength < 100 || dv.getUint16(0) === 0) throw new DbError('Это не похоже на файл SQLite');
  const magic = new Uint8Array(buffer, 0, 16);
  const sig = 'SQLite format 3\0';
  for (let i = 0; i < 16; i++) if (magic[i] !== sig.charCodeAt(i)) throw new DbError('Это не похоже на файл SQLite');
  let pageSize = dv.getUint16(16);
  if (pageSize === 1) pageSize = 65536;
  const reserved = dv.getUint8(20);
  const usable = pageSize - reserved;
  const page = (pgno) => new Uint8Array(buffer, (pgno - 1) * pageSize, pageSize);

  function walkTableBtree(pgno, cb) {
    const p = page(pgno);
    const hdrOff = (pgno === 1) ? 100 : 0;
    const type = p[hdrOff];
    const nCell = (p[hdrOff + 3] << 8) | p[hdrOff + 4];
    if (type === 0x05) { // interior table
      const cellStart = hdrOff + 12;
      const rightPtr = (p[cellStart - 4] << 24) | (p[cellStart - 3] << 16) | (p[cellStart - 2] << 8) | p[cellStart - 1];
      for (let i = 0; i < nCell; i++) {
        const o = cellStart + 2 * i;
        const cellOff = (p[o] << 8) | p[o + 1];
        const child = (p[cellOff] << 24) | (p[cellOff + 1] << 16) | (p[cellOff + 2] << 8) | p[cellOff + 3];
        walkTableBtree(child, cb);
      }
      walkTableBtree(rightPtr, cb);
    } else if (type === 0x0d) { // leaf table
      const cellStart = hdrOff + 8;
      for (let i = 0; i < nCell; i++) {
        const o = cellStart + 2 * i;
        const cellOff = (p[o] << 8) | p[o + 1];
        const v = { value: 0, len: 0 };
        readVarint(dv, (pgno - 1) * pageSize + cellOff, v); // payload len
        const P = v.value;
        let off = cellOff + v.len;
        readVarint(dv, (pgno - 1) * pageSize + off, v); // rowid
        off += v.len;
        const X = usable - 35;
        let payloadBytes;
        if (P <= X) {
          payloadBytes = p.subarray(off, off + P);
        } else {
          const M = (((usable - 12) * 32) / 255 - 23) | 0;
          const K = M + ((P - M) % (usable - 4));
          const local = (K <= X) ? K : M;
          const buf = new Uint8Array(P);
          buf.set(p.subarray(off, off + local), 0);
          let op = (p[off + local] << 24) | (p[off + local + 1] << 16) | (p[off + local + 2] << 8) | p[off + local + 3];
          let filled = local;
          while (op > 0 && filled < P) {
            const opg = page(op);
            const next = (opg[0] << 24) | (opg[1] << 16) | (opg[2] << 8) | opg[3];
            const take = Math.min(usable - 4, P - filled);
            buf.set(opg.subarray(4, 4 + take), filled);
            filled += take;
            op = next;
          }
          payloadBytes = buf;
        }
        cb(parseRecord(payloadBytes));
      }
    } else if (type === 0x02 || type === 0x0a) {
      /* index page - ignore */
    } else {
      throw new DbError('Неизвестный тип страницы ' + type + ' (файл повреждён?)');
    }
  }

  function parseRecord(bytes) {
    const rdv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const h = { value: 0, len: 0 };
    readVarint(rdv, 0, h);
    const headerLen = h.value;
    const types = [];
    let to = h.len;
    while (to < headerLen) {
      readVarint(rdv, to, h);
      to += h.len;
      types.push(h.value);
    }
    const vals = [];
    let bo = headerLen;
    const td = new TextDecoder('utf-8');
    for (const t of types) {
      if (t === 0) vals.push(null);
      else if (t >= 1 && t <= 6) {
        const sizes = [0, 1, 2, 3, 4, 6, 8];
        const n = sizes[t];
        let x = 0;
        for (let i = 0; i < n; i++) x = x * 256 + bytes[bo + i];
        if (n && (bytes[bo] & 0x80)) x -= Math.pow(2, n * 8); // signed
        vals.push(x);
        bo += n;
      } else if (t === 7) {
        vals.push(rdv.getFloat64(bo)); bo += 8;
      } else if (t === 8) { vals.push(0); }
      else if (t === 9) { vals.push(1); }
      else if (t >= 12 && t % 2 === 0) { const n = (t - 12) / 2; vals.push(bytes.slice(bo, bo + n)); bo += n; }
      else if (t >= 13) { const n = (t - 13) / 2; vals.push(td.decode(bytes.subarray(bo, bo + n))); bo += n; }
      else vals.push(null);
    }
    return vals;
  }

  // Scan the whole schema: prefer most_played, otherwise the first plausible table.
  let preferred = null, fallback = null;
  walkTableBtree(1, (rec) => {
    if (rec[0] !== 'table') return;
    const name = String(rec[1] || '');
    const sql = String(rec[4] || '');
    const cols = parseCreateColumns(sql);
    const cand = { root: rec[3], columns: cols, name };
    if (name.toLowerCase() === 'most_played') preferred = cand;
    else if (!fallback && cols.length >= 4) fallback = cand;
  });
  const chosen = preferred || fallback;
  if (!chosen || chosen.root == null) throw new DbError('Таблица со статистикой не найдена в БД');

  const rows = [];
  walkTableBtree(chosen.root, (rec) => rows.push(rec));
  return { rows, columns: chosen.columns, tableName: chosen.name, pageSize };
}

export function parseCreateColumns(sql) {
  const m = String(sql).match(/\(([\s\S]*)\)/);
  if (!m) return [];
  const depth = { v: 0 };
  const body = m[1];
  const parts = [];
  let cur = '';
  for (const ch of body) {
    if (ch === '(') depth.v++;
    if (ch === ')') depth.v--;
    if (ch === ',' && depth.v === 0) { parts.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) parts.push(cur);
  return parts.map(p => p.trim().split(/[\s(]/)[0].replace(/^["'`]|["'`]$/g, ''))
    .filter(c => c && !/^(PRIMARY|UNIQUE|CHECK|FOREIGN|CONSTRAINT)$/i.test(c));
}
