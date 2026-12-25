// يجمع ملفات «بيتك وعزبتك» في native/www ليُغلَّف كتطبيق أندرويد وويندوز وماك ولينكس.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
const W = 'www';
rmSync(W, { recursive: true, force: true });
mkdirSync(W + '/baytak', { recursive: true });
for (const f of ['index.html', 'config.js', 'privacy.html', 'terms.html', 'install.html', 'manifest.webmanifest', 'sw.js']) cpSync('../' + f, W + '/baytak/' + f);
for (const d of ['assets', 'fonts', 'icons']) cpSync('../' + d, W + '/baytak/' + d, { recursive: true });
rmSync(W + '/baytak/icons/og.png', { force: true }); rmSync(W + '/baytak/icons/icon-1024.png', { force: true });
writeFileSync(W + '/index.html', '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>بيتك وعزبتك</title><style>html,body{margin:0;height:100%;background:#f1f4fa}</style><script>location.replace("baytak/index.html")</script>');
console.log('www ready');
