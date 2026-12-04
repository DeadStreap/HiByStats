/* FLAC: STREAMINFO duration + Vorbis tags + picture block. */

async function sliceArr(file, start, len) {
  const buf = await file.slice(start, start + len).arrayBuffer();
  return new Uint8Array(buf);
}

export async function parseFlac(file, needCover) {
  const out = { durMs: null, tags: {}, cover: null };
  let head = await sliceArr(file, 0, 4);
  if (head.length < 4 || String.fromCharCode(head[0], head[1], head[2], head[3]) !== 'fLaC') return out;
  let off = 4, guard = 0;
  for (;;) {
    if (++guard > 64 || off > file.size) break;
    const hb = await sliceArr(file, off, 4);
    if (hb.length < 4) break;
    const last = (hb[0] & 0x80) !== 0, type = hb[0] & 0x7f;
    const len = (hb[1] << 16) | (hb[2] << 8) | hb[3];
    const dataStart = off + 4;
    if (type === 0) {
      const si = await sliceArr(file, dataStart, 34);
      if (si.length >= 18) {
        const sr = (si[10] << 12) | (si[11] << 4) | (si[12] >> 4);
        const total = ((si[13] & 0x0f) * 2 ** 32) + (si[14] << 24 | si[15] << 16 | si[16] << 8 | si[17]);
        if (sr > 0) out.durMs = Math.round(total / sr * 1000);
      }
    } else if (type === 4) {
      const d = await sliceArr(file, dataStart, Math.min(len, 131072));
      const dv = new DataView(d.buffer);
      let p = 0;
      if (d.length >= 8) {
        p += 4 + dv.getUint32(0, true); // vendor
        const n = dv.getUint32(p, true); p += 4;
        const td = new TextDecoder();
        for (let i = 0; i < n && p + 4 <= d.length; i++) {
          const cl = dv.getUint32(p, true); p += 4;
          const c = td.decode(d.subarray(p, Math.min(p + cl, d.length))); p += cl;
          const eq = c.indexOf('=');
          if (eq > 0) out.tags[c.slice(0, eq).toUpperCase()] = c.slice(eq + 1);
        }
      }
    } else if (type === 6 && needCover && !out.cover) {
      // picture block: type(4) mimeLen(4) mime descLen(4) desc w/h/depth/colors(16) dataLen(4) data
      const hl = Math.min(len + 4, 8 * 1024 * 1024);
      const d = await sliceArr(file, off, hl);
      try {
        const dv = new DataView(d.buffer);
        let p = 4;
        p += 4; // picture type
        const mimeLen = dv.getUint32(p); p += 4 + mimeLen;
        const descLen = dv.getUint32(p); p += 4 + descLen;
        p += 16;
        const dataLen = dv.getUint32(p); p += 4;
        if (dataLen > 0 && p + dataLen <= d.length) out.cover = new Blob([d.subarray(p, p + dataLen)]);
      } catch (e) {}
    }
    off = dataStart + len;
    if (last) break;
  }
  return out;
}

export { sliceArr };
