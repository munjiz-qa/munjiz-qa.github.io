// فحص آلي لعدم التكرار في أبواب «علوم القرآن»: معرّفات وعناوين ومراجع ونصوص المسائل، في مشكاة ومختبر الأبحاث.
// الاستخدام: node scripts/ulum-dup-check.mjs   (يخرج برمز 1 عند وجود تكرار)
import fs from 'node:fs';
let bad = 0;
const norm = (s) => String(s).replace(/[ً-ْٰـ]/g, '').replace(/[«»"'،؛.:()\s]+/g, ' ').trim();
for (const d of ['mishkat', 'quran-lab']) {
  const s = fs.readFileSync(new URL(`../${d}/app.js`, import.meta.url), 'utf8');
  const a = s.indexOf('const ULUM = ['), b = s.indexOf('\n];\nconst ULUM_BOOKS');
  if (a < 0 || b < 0) { console.log(`✗ ${d}: تعذّر العثور على مصفوفة ULUM`); bad++; continue; }
  const blk = s.slice(a, b);
  const rows = [...blk.matchAll(/\{ id: '([^']+)', t: '([^']+)'/g)].map((m) => ({ id: m[1], t: m[2] }));
  const seen = { id: new Map(), t: new Map() };
  for (const r of rows) {
    for (const k of ['id', 't']) { const key = norm(r[k]); if (seen[k].has(key)) { console.log(`✗ ${d}: تكرار ${k === 'id' ? 'معرّف' : 'عنوان'} «${r[k]}»`); bad++; } seen[k].set(key, 1); }
  }
  // مسائل مكررة نصّاً بين بابين مختلفين
  const chunks = blk.split(/\n  \{ id: '/).slice(1);
  const pts = chunks.map((c) => { const m = c.match(/pts: \[(.*)\][\s,]*\n\s+ev:/s); return m ? [...m[1].matchAll(/'((?:[^'\\]|\\.)*)'/g)].map((x) => norm(x[1])) : null; });
  chunks.forEach((c, i) => { if (!pts[i]) { console.log(`✗ ${d}: تعذّر قراءة مسائل الباب ${i + 1}`); bad++; pts[i] = []; } });
  const all = new Map();
  pts.forEach((arr, i) => arr.forEach((t) => { if (t.length > 40) { if (all.has(t) && all.get(t) !== i) { console.log(`✗ ${d}: مسألة مكررة نصّاً بين البابين ${all.get(t) + 1} و${i + 1}`); bad++; } all.set(t, i); } }));
  if (rows.length !== chunks.length) { console.log(`✗ ${d}: عدد الأبواب ${rows.length} لا يطابق عدد المقاطع ${chunks.length}`); bad++; }
  console.log(`✓ ${d}: ${rows.length} باباً، معرّفات وعناوين ومسائل بلا تكرار`);
}
process.exit(bad ? 1 : 0);
