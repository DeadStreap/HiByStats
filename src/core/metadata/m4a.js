/* m4a/mp4: covr atom + mvhd duration. */

async function sliceArr(file, start, len) {
  const buf = await file.slice(start, start + len).arrayBuffer();
  return new Uint8Array(buf);
}

const TEXT_ATOMS = new Set(['©day', '©nam', '©ART', '©alb', 'aART', '©gen', '©wrt', '©cmt', '©grp']);

function decodeM4aText(bytes) {
  try {
    return new TextDecoder('utf-8').decode(bytes)
      .replace(/^\uFEFF/, '').replace(/\u0000+$/g, '').trim();
  } catch (e) {
    return '';
  }
}

export async function parseM4a(file, needCover) {
  const out = { durMs: null, tags: {}, cover: null };

  async function readHeader(off, end) {
    if (off + 8 > end) return null;
    const h = await sliceArr(file, off, 8);
    if (h.length < 8) return null;
    let size = ((h[0] << 24) | (h[1] << 16) | (h[2] << 8) | h[3]) >>> 0;
    const type = String.fromCharCode(h[4], h[5], h[6], h[7]);
    let headerSize = 8;
    if (size === 1) {
      if (off + 16 > end) return null;
      const e = await sliceArr(file, off + 8, 8);
      size = Number(new DataView(e.buffer).getBigUint64(0));
      headerSize = 16;
    } else if (size === 0) {
      size = end - off;
    }
    if (size < headerSize || off + size > end) return null;
    return { size, type, headerSize };
  }

  async function walk(start, end, path, depth) {
    if (depth > 10) return;
    let off = start;
    while (off + 8 <= end) {
      const h = await readHeader(off, end);
      if (!h) return;
      const contentStart = off + h.headerSize;

      if (h.type === 'mvhd' && path.includes('moov')) {
        const b = await sliceArr(file, contentStart, Math.min(h.size - h.headerSize, 32));
        if (b.length >= 20) {
          const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
          const version = b[0];
          if (version === 1 && b.length >= 32) {
            const ts = dv.getUint32(20);
            const dur = Number(dv.getBigUint64(24));
            if (ts) out.durMs = Math.round(dur / ts * 1000);
          } else {
            const ts = dv.getUint32(12);
            const dur = dv.getUint32(16);
            if (ts) out.durMs = Math.round(dur / ts * 1000);
          }
        }
      }

      if (h.type === 'data' && path.includes('covr') && needCover && !out.cover) {
        // data atom payload: 4 bytes type indicator + 4 bytes locale, then image bytes
        const payloadStart = contentStart + 8;
        const payloadLen = h.size - h.headerSize - 8;
        if (payloadLen > 0) {
          const img = await sliceArr(file, payloadStart, Math.min(payloadLen, 8 * 1024 * 1024));
          if (img.length) out.cover = new Blob([img]);
        }
      }

      if (path.endsWith('>ilst') && TEXT_ATOMS.has(h.type)) {
        const child = await readHeader(contentStart, off + h.size);
        if (child && child.type === 'data') {
          const textStart = contentStart + child.headerSize + 8;
          const textLen = child.size - child.headerSize - 8;
          if (textLen > 0 && textLen < 4096) {
            const text = decodeM4aText(await sliceArr(file, textStart, textLen));
            if (text) out.tags[h.type] = text;
          }
        }
      }

      const containers = ['moov', 'udta', 'meta', 'ilst', 'covr'];
      if (containers.includes(h.type)) {
        let childStart = contentStart;
        if (h.type === 'meta') childStart += 4; // full box version/flags
        await walk(childStart, off + h.size, path + '>' + h.type, depth + 1);
      }
      off += h.size;
    }
  }

  try { await walk(0, file.size, '', 0); } catch (e) {}
  return out;
}

export { sliceArr };
