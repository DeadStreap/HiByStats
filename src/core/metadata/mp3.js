/* ID3v2 (mp3): text frames + APIC; duration via Xing/CBR estimate. */

async function sliceArr(file, start, len) {
  const buf = await file.slice(start, start + len).arrayBuffer();
  return new Uint8Array(buf);
}

function id3FrameSize(d, p, major) {
  if (major === 4) {
    return ((d[p + 4] & 0x7f) << 21) | ((d[p + 5] & 0x7f) << 14) | ((d[p + 6] & 0x7f) << 7) | (d[p + 7] & 0x7f);
  }
  return (d[p + 4] << 24) | (d[p + 5] << 16) | (d[p + 6] << 8) | d[p + 7];
}

export async function parseMp3(file, needCover) {
  const out = { durMs: null, tags: {}, cover: null };
  let h = await sliceArr(file, 0, 10);
  if (h.length < 10 || String.fromCharCode(h[0], h[1], h[2]) !== 'ID3') return out;
  const major = h[3];
  const tagSize = ((h[6] & 0x7f) << 21) | ((h[7] & 0x7f) << 14) | ((h[8] & 0x7f) << 7) | (h[9] & 0x7f);
  const d = await sliceArr(file, 10, Math.min(tagSize, 4 * 1024 * 1024));
  const td = new TextDecoder('utf-8'), td16 = new TextDecoder('utf-16');
  let p = 0;
  while (p + 10 <= d.length) {
    const id = String.fromCharCode(d[p], d[p + 1], d[p + 2], d[p + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const fsz = id3FrameSize(d, p, major);
    if (fsz <= 0 || p + 10 + fsz > d.length) break;
    const body = d.subarray(p + 10, p + 10 + fsz);
    if (id === 'TIT2' || id === 'TPE1' || id === 'TALB' || id === 'TCON' || id === 'TDRC' || id === 'TYER' || id === 'TDOR' || id === 'TORY') {
      const enc = body[0];
      let txt = '';
      try {
        if (enc === 1) txt = td16.decode(body.subarray(1)).replace(/\u0000+$/g, '');
        else if (enc === 2) txt = new TextDecoder('utf-16be').decode(body.subarray(1)).replace(/\u0000+$/g, '');
        else txt = td.decode(body.subarray(1)).replace(/\u0000+$/g, '');
      } catch (e) {}
      if (txt) out.tags[id] = txt.trim();
    } else if (id === 'APIC' && needCover && !out.cover) {
      try {
        let q = 1; // encoding
        while (body[q] !== 0 && q < body.length) q++; q++; // mime
        q += 1; // picture type
        const enc2 = body[0];
        if (enc2 === 1 || enc2 === 2) {
          while (q + 1 < body.length && !(body[q] === 0 && body[q + 1] === 0)) q += 2;
          q += 2;
        } else {
          while (body[q] !== 0 && q < body.length) q++;
          q++;
        }
        out.cover = new Blob([body.subarray(q)]);
      } catch (e) {}
    }
    p += 10 + fsz;
  }

  // Duration: Xing/Info VBR header or CBR estimate.
  const musicStart = 10 + tagSize;
  const fh = await sliceArr(file, musicStart, 4096);
  for (let i = 0; i + 4 < fh.length; i++) {
    if (fh[i] === 0xff && (fh[i + 1] & 0xe0) === 0xe0) {
      const ver = (fh[i + 1] >> 3) & 3, layer = (fh[i + 1] >> 1) & 3;
      const brIdx = fh[i + 2] >> 4, srIdx = (fh[i + 2] >> 2) & 3;
      const BITR = { 1: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448, 0], 2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384, 0], 3: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0] };
      const SR = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
      if (brIdx > 0 && brIdx < 15 && layer === 1 && SR[ver]) {
        const kbps = BITR[ver === 3 ? 1 : (ver === 2 ? 2 : 3)][brIdx];
        const sr = SR[ver][srIdx];
        const xing = i + 4 + ((ver === 3) ? 17 : 9); // side info (mono assumption)
        let frames = 0;
        if (xing + 12 < fh.length && fh[xing] === 0x58 && fh[xing + 1] === 0x69 && fh[xing + 2] === 0x6e && fh[xing + 3] === 0x67) {
          frames = (fh[xing + 4] << 24) | (fh[xing + 5] << 16) | (fh[xing + 6] << 8) | fh[xing + 7];
        }
        if (frames > 0) out.durMs = Math.round(frames * 1152 / sr * 1000);
        else if (kbps > 0) out.durMs = Math.round(file.size * 8 / kbps);
        break;
      }
    }
  }
  return out;
}

export { sliceArr };
