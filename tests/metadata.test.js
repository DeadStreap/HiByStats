import { describe, it, expect } from 'vitest';
import { parseM4a } from '../src/core/metadata/m4a.js';
import { parseFlac } from '../src/core/metadata/flac.js';
import { parseMp3 } from '../src/core/metadata/mp3.js';

function u32(n) {
  return new Uint8Array([(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff]);
}

function concat(...parts) {
  const total = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

function atom(type, payload) {
  const bytes = typeof type === 'string'
    ? Uint8Array.from([...type].map(c => c.charCodeAt(0) & 0xff))
    : type;
  return concat(u32(8 + payload.length), bytes, payload);
}

function mvhdV0(timescale, duration) {
  const p = new Uint8Array(20);
  const dv = new DataView(p.buffer);
  dv.setUint32(12, timescale);
  dv.setUint32(16, duration);
  return p;
}

function mvhdV1(timescale, duration) {
  const p = new Uint8Array(32);
  p[0] = 1;
  const dv = new DataView(p.buffer);
  dv.setUint32(20, timescale);
  dv.setBigUint64(24, BigInt(duration));
  return p;
}

describe('parseM4a', () => {
  it('reads mvhd v0 duration and covr cover', async () => {
    const img = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    const dataPayload = concat(u32(13), u32(0), img);
    const data = atom('data', dataPayload);
    const covr = atom('covr', data);
    const ilst = atom('ilst', covr);
    const meta = atom('meta', concat(u32(0), ilst));
    const udta = atom('udta', meta);
    const moov = atom('moov', concat(atom('mvhd', mvhdV0(1000, 180000)), udta));
    const file = new File([moov], 'song.m4a');
    const info = await parseM4a(file, true);
    expect(info.durMs).toBe(180000);
    expect(info.cover).toBeTruthy();
    expect(new Uint8Array(await info.cover.arrayBuffer())).toEqual(img);
  });

  it('reads mvhd v1 duration', async () => {
    const moov = atom('moov', atom('mvhd', mvhdV1(1000, 245000)));
    const file = new File([moov], 'song.m4a');
    const info = await parseM4a(file, false);
    expect(info.durMs).toBe(245000);
  });

  it('reads text atoms including the release date', async () => {
    const text = (value) => atom('data', concat(u32(1), u32(0), new TextEncoder().encode(value)));
    const ilst = atom('ilst', concat(
      atom('©nam', text('Song')),
      atom('©day', text('2021-04-02')),
    ));
    const meta = atom('meta', concat(u32(0), ilst));
    const moov = atom('moov', concat(atom('mvhd', mvhdV0(1000, 180000)), atom('udta', meta)));
    const info = await parseM4a(new File([moov], 'song.m4a'), false);
    expect(info.tags['©nam']).toBe('Song');
    expect(info.tags['©day']).toBe('2021-04-02');
  });
});

describe('parseFlac', () => {
  it('reads STREAMINFO duration and Vorbis tags', async () => {
    const sr = 44100;
    const total = 441000;
    const si = new Uint8Array(34);
    si[0] = 0x10; si[1] = 0x00; si[2] = 0x10; si[3] = 0x00;
    si[10] = (sr >> 12) & 0xff;
    si[11] = (sr >> 4) & 0xff;
    si[12] = ((sr & 0xf) << 4) | (1 << 1) | 0;
    si[13] = (15 << 4) | ((Math.floor(total / 2 ** 32)) & 0xf);
    si[14] = (total >>> 24) & 0xff;
    si[15] = (total >>> 16) & 0xff;
    si[16] = (total >>> 8) & 0xff;
    si[17] = total & 0xff;
    const streaminfo = concat(new Uint8Array([0x00, 0x00, 0x00, 0x22]), si);

    const vendor = new TextEncoder().encode('test');
    const comment = new TextEncoder().encode('TITLE=Test song');
    const vc = new Uint8Array(4 + vendor.length + 4 + 4 + comment.length);
    const dv = new DataView(vc.buffer);
    let p = 0;
    dv.setUint32(p, vendor.length, true); p += 4;
    vc.set(vendor, p); p += vendor.length;
    dv.setUint32(p, 1, true); p += 4;
    dv.setUint32(p, comment.length, true); p += 4;
    vc.set(comment, p);
    const vorbis = concat(new Uint8Array([0x84, (vc.length >> 16) & 0xff, (vc.length >> 8) & 0xff, vc.length & 0xff]), vc);

    const file = new File([concat(new TextEncoder().encode('fLaC'), streaminfo, vorbis)], 'song.flac');
    const info = await parseFlac(file, false);
    expect(info.durMs).toBe(10000);
    expect(info.tags.TITLE).toBe('Test song');
  });
});

function syncsafe(n) {
  return [(n >> 21) & 0x7f, (n >> 14) & 0x7f, (n >> 7) & 0x7f, n & 0x7f];
}

function mp3File(id3Size, audio) {
  const tag = new Uint8Array(10 + id3Size);
  tag.set([0x49, 0x44, 0x33, 0x04, 0x00, 0x00, ...syncsafe(id3Size)], 0);
  const out = new Uint8Array(tag.length + audio.length);
  out.set(tag, 0);
  out.set(audio, tag.length);
  return new File([out], 'test.mp3');
}

function frame(version, bitrateIndex, sampleRateIndex, channelMode = 0) {
  const b1 = 0xe0 | (version << 3) | (1 << 1) | 1;
  const b2 = (bitrateIndex << 4) | (sampleRateIndex << 2);
  const b3 = channelMode << 6;
  return [0xff, b1, b2, b3];
}

function cbrAudio() {
  const audio = new Uint8Array(1024000);
  audio.set(frame(3, 11, 0, 0)); // 192 kbps, 44.1 kHz, stereo
  return audio;
}

function setXing(audio, offset, tag, frames) {
  audio.set([...tag].map(c => c.charCodeAt(0)), offset);
  const dv = new DataView(audio.buffer);
  dv.setUint32(offset + 4, 1); // frames field present
  dv.setUint32(offset + 8, frames);
}

describe('parseMp3', () => {
  it('reads MPEG1 CBR duration without counting the ID3 tag', async () => {
    const info = await parseMp3(mp3File(100000, cbrAudio()), false);
    expect(info.durMs).toBeGreaterThanOrEqual(42660);
    expect(info.durMs).toBeLessThanOrEqual(42675);
  });

  it('reads CBR duration when the file has no ID3 tag', async () => {
    const info = await parseMp3(new File([cbrAudio()], 'no-tag.mp3'), false);
    expect(info.durMs).toBeGreaterThanOrEqual(42660);
    expect(info.durMs).toBeLessThanOrEqual(42675);
  });

  for (const tag of ['Xing', 'Info']) {
    it(`finds a stereo MPEG1 ${tag} header`, async () => {
      const audio = new Uint8Array(4096);
      audio.set(frame(3, 1, 0, 0)); // 32 kbps, stereo
      setXing(audio, 36, tag, 383); // 4-byte frame + 32-byte side info
      const info = await parseMp3(mp3File(0, audio), false);
      expect(info.durMs).toBe(10005);
    });
  }

  it('uses 576 samples for an MPEG2 stereo Xing frame', async () => {
    const audio = new Uint8Array(4096);
    audio.set(frame(2, 8, 0, 0)); // 64 kbps, 22.05 kHz, stereo
    setXing(audio, 21, 'Xing', 383); // 4-byte frame + 17-byte side info
    const info = await parseMp3(mp3File(0, audio), false);
    expect(info.durMs).toBe(10005);
  });
});
