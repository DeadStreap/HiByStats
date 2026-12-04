import { normKey } from '../../core/paths.js';
import { AUDIO_EXT, IMG_EXT, IMG_PRIORITY } from '../../core/metadata/index.js';

export async function pickDirHandle() {
  if (!window.showDirectoryPicker) throw Object.assign(new Error('nosupport'));
  return window.showDirectoryPicker({ mode: 'read' });
}

export async function walkDir(dirHandle, prefix, depth, files, images, onProgress) {
  if (depth > 6) return;
  for await (const entry of dirHandle.values()) {
    if (entry.kind === 'directory') {
      if (/^(\.|__|\$|System Volume|RECYCL)/i.test(entry.name)) continue;
      await walkDir(entry, prefix + entry.name + '/', depth + 1, files, images, onProgress);
    } else {
      const nm = entry.name;
      const key = normKey(prefix + nm);
      const dir = normKey(prefix);
      if (AUDIO_EXT.test(nm)) {
        let size = 0;
        try { size = (await entry.getFile()).size; } catch (e) {}
        files.set(key, { getFile: () => entry.getFile(), name: nm, size, dir, rawPath: prefix + nm, rawDir: prefix.replace(/\/$/, '') });
        if (onProgress) onProgress(files.size);
      } else if (IMG_EXT.test(nm) && nm.length < 100) {
        const cand = { getFile: () => entry.getFile(), name: nm, size: 0, dir, rawPath: prefix + nm, rawDir: prefix.replace(/\/$/, '') };
        try { cand.size = (await entry.getFile()).size; } catch (e) {}
        const prev = images.get(dir);
        if (!prev || imgScore(cand) > imgScore(prev)) images.set(dir, cand);
      }
    }
  }
}

export function imgScore(c) {
  let s = c.size;
  for (const re of IMG_PRIORITY) if (re.test(c.name)) s += 10 * 1024 * 1024;
  return s;
}

export async function walkFileList(fileList, files, images, onProgress) {
  for (const f of fileList) {
    const rel = f.webkitRelativePath || f.name;
    const key = normKey(rel);
    const dir = normKey(rel.split('/').slice(0, -1).join('/'));
    const rawDir = rel.split('/').slice(0, -1).join('/');
    const entry = { getFile: () => Promise.resolve(f), name: f.name, size: f.size, dir, rawPath: rel, rawDir };
    if (AUDIO_EXT.test(f.name)) {
      files.set(key, entry);
      if (onProgress) onProgress(files.size);
    } else if (IMG_EXT.test(f.name)) {
      const prev = images.get(dir);
      if (!prev || imgScore(entry) > imgScore(prev)) images.set(dir, entry);
    }
  }
}

export async function findDbHandle(root) {
  if (!root) return null;
  const candidates = [
    ['most_played.db'],
    ['.temp', 'most_played.db'],
    ['temp', 'most_played.db'],
  ];
  for (const path of candidates) {
    try {
      let dir = root;
      for (let i = 0; i < path.length - 1; i++) dir = await dir.getDirectoryHandle(path[i]);
      return await dir.getFileHandle(path[path.length - 1]);
    } catch (e) {}
  }
  try {
    for await (const e of root.values()) {
      if (e.kind === 'file' && /\.db$/i.test(e.name)) return e;
      if (e.kind === 'directory') {
        try {
          for await (const f of e.values()) {
            if (f.kind === 'file' && /most_played\.db$/i.test(f.name)) return f;
          }
        } catch (e2) {}
      }
    }
  } catch (e) {}
  return null;
}

export async function scanHandleRoot(root, onProgress) {
  const files = new Map(), images = new Map();
  await walkDir(root, '', 0, files, images, onProgress);
  return { files, images };
}
