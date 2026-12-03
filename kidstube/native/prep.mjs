// يجمع ملفات كيدز تيوب في native/www لتعمل التطبيقات بملفاتها المضمّنة،
// وتجلب المكتبة المحدّثة يومياً من الموقع عند توفر الإنترنت.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
const W = 'www';
rmSync(W, { recursive: true, force: true });
mkdirSync(W, { recursive: true });
for (const f of ['index.html', 'app.js', 'admin.html', 'privacy.html', 'player.html', 'manifest.webmanifest']) cpSync('../' + f, W + '/' + f);
for (const d of ['assets', 'data']) cpSync('../' + d, W + '/' + d, { recursive: true });
cpSync('../assets/mark.svg', W + '/mark.svg');
console.log('www ready');
