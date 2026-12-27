// ينسخ ملفات البرنامج إلى native/www لتغليفها.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
rmSync('www', { recursive: true, force: true }); mkdirSync('www');
for (const f of ['index.html', 'style.css', 'data.js', 'app.js', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png', 'lecture-map.pdf', 'fonts']) cpSync('../' + f, 'www/' + f, { recursive: true });
