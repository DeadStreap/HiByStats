import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { snapshotApiPlugin } from './snapshot-api.js';

export default defineConfig({
  plugins: [snapshotApiPlugin(), viteSingleFile()],
  build: {
    target: 'es2022',
  },
});
