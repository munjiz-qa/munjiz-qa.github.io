// يجهّز مجلد www لتطبيقات نُجيمة: التطبيق يعمل من الموقع المنشور ليحصل دائماً على أحدث مكتبة،
// ومعه صفحة احتياطية تظهر عند انقطاع الإنترنت.
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
const W = 'www';
rmSync(W, { recursive: true, force: true });
mkdirSync(W, { recursive: true });
cpSync('../assets/mark.svg', W + '/mark.svg');
const offline = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>نُجيمة</title>
<style>html,body{margin:0;height:100%;font:600 18px/1.6 Tahoma,sans-serif;color:#fff;background:linear-gradient(160deg,#2f2a7a,#1d6f9a)}main{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px}img{width:120px}h1{margin:16px 0 6px}button{margin-top:18px;min-height:52px;padding:0 28px;border:0;border-radius:99px;background:#ffc94a;color:#3a2600;font:inherit;font-weight:800}</style>
<main><img src="mark.svg" alt=""><h1>نحتاج إلى الإنترنت</h1><p>اطلب من ماما أو بابا تشغيل الإنترنت، ثم اضغط «حاول مرة أخرى».</p><button onclick="location.href='https://munjiz-qa.github.io/nujaima/'">حاول مرة أخرى</button></main></html>`;
writeFileSync(W + '/offline.html', offline);
writeFileSync(W + '/index.html', offline.replace('<main>', '<script>location.replace("https://munjiz-qa.github.io/nujaima/")</script><main>'));
console.log('www ready');
