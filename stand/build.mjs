// Puts the app together in dist/: its own files, plus what it shares with Binderful.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
const at = (p) => new URL(p, import.meta.url).pathname;
rmSync(at('dist'), { recursive: true, force: true }); mkdirSync(at('dist'));
for (const f of ['core.js', 'ja.js', 'photos.js', 'photos.json', 'store.js', 'qr.js', 'pickle.svg', 'fonts']) cpSync(at('../binder/site/' + f), at('dist/' + f), { recursive: true });
cpSync(at('site'), at('dist'), { recursive: true });
