import { parseFlac } from './flac.js';
import { parseMp3 } from './mp3.js';
import { parseM4a } from './m4a.js';

export const AUDIO_EXT = /\.(flac|mp3|wav|ogg|oga|opus|m4a|aac|ape|wv|wma|aiff?|alac)$/i;
export const IMG_EXT = /\.(jpe?g|png|webp|bmp)$/i;
export const IMG_PRIORITY = [/^(cover|folder|front|albumart|album)/i, /jpe?g$/i];

export async function parseAudioMeta(file, needCover) {
  const n = file.name.toLowerCase();
  if (n.endsWith('.flac')) return parseFlac(file, needCover);
  if (n.endsWith('.mp3')) return parseMp3(file, needCover);
  if (n.endsWith('.m4a') || n.endsWith('.aac') || n.endsWith('.alac')) return parseM4a(file, needCover);
  return { durMs: null, tags: {}, cover: null };
}

export { parseFlac, parseMp3, parseM4a };
