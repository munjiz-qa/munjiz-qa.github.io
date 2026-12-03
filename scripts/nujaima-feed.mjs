// نُجيمة من منجز: يجمع أحدث مقاطع القنوات المعتمدة من خلاصاتها العامة، ويستبعد ما لا يناسب الأطفال،
// ويتحقق من أن كل مقطع قابل للتضمين، ثم يكتب nujaima/data/videos.json.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
const DIR = 'nujaima/data';
const cfg = JSON.parse(readFileSync(`${DIR}/channels.json`, 'utf8'));
const OUT = `${DIR}/videos.json`;
const old = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { videos: [] };
const PER_CHANNEL = 60;
const UA = { 'user-agent': 'Mozilla/5.0 (compatible; NujaimaFeed/1.0)', 'accept-language': 'ar,en;q=0.8' };
const norm = s => s.toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const blocked = cfg.blocked.map(norm);
// المطابقة بالكلمة الكاملة مع السوابق واللواحق الشائعة، حتى لا تُحجب «آدم» بسبب «دم» ولا «الجنة» بسبب «جن».
const PRE = ['', 'و', 'ف', 'ب', 'ل', 'ك', 'ال', 'وال', 'بال', 'لل', 'فال', 'كال'];
const SUF = ['', 'ه', 'ها', 'هم', 'ات', 'ين', 'ون', 'ان', 'ي', 'يه', 's', 'es', 'ed', 'ing', 'er', 'ers', 'y'];
const words = t => norm(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const single = new Set(blocked.filter(w => !w.includes(' ')));
const phrases = blocked.filter(w => w.includes(' '));
const isBlocked = t => {
  const ws = words(t);
  if (phrases.some(p => (' ' + ws.join(' ') + ' ').includes(' ' + p + ' '))) return true;
  return ws.some(w => PRE.some(p => w.startsWith(p) && SUF.some(x => w.endsWith(x) && w.length - p.length - x.length > (x ? 2 : 1) && single.has(w.slice(p.length, w.length - x.length || undefined)))));
};
const catOf = (t, def) => { const n = ' ' + words(t).join(' ') + ' '; for (const [k, c] of Object.entries(cfg.cats)) if (c.words.some(w => { const x = norm(w); return x.length > 3 ? n.includes(x) : n.includes(' ' + x + ' ') || n.includes(' ال' + x + ' '); })) return k; return def; };
const unesc = s => s.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url, { headers: UA }); if (r.ok) return await r.text(); if (r.status === 404 || r.status === 401 || r.status === 403) return null; } catch {}
    await new Promise(r => setTimeout(r, 1500 * (i + 1)));
  }
  return null;
}
async function embeddable(id) {
  const t = await get(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`, 2);
  return !!t;
}
// صفحة «الفيديوهات» في القناة تعطي نحو 30 مقطعاً إضافياً غير القصيرة.
async function pageVideos(chId) {
  const html = await get(`https://www.youtube.com/channel/${chId}/videos?hl=ar`);
  const m = html && html.match(/var ytInitialData = (\{.*?\});<\/script>/s);
  if (!m) return [];
  const out = [];
  const walk = o => { if (!o || typeof o !== 'object') return; if (o.videoRenderer && o.videoRenderer.videoId) { const v = o.videoRenderer; out.push({ id: v.videoId, title: (v.title?.runs || []).map(r => r.text).join('') || v.title?.simpleText || '', len: v.lengthText?.simpleText || '' }); return; } for (const k in o) walk(o[k]); };
  try { walk(JSON.parse(m[1])); } catch {}
  return out;
}
const keep = new Map(old.videos.map(v => [v.id, v]));
const report = [], rej = [];
for (const ch of cfg.channels) {
  const xml = await get(`https://www.youtube.com/feeds/videos.xml?channel_id=${ch.id}`);
  if (!xml) { report.push(`${ch.name}: تعذّر جلب الخلاصة`); continue; }
  const entries = xml.split('<entry>').slice(1);
  let added = 0, rejected = 0, shorts = 0;
  for (const e of entries) {
    const id = (e.match(/<yt:videoId>([^<]+)/) || [])[1];
    const title = unesc((e.match(/<title>([^<]*)/) || [])[1] || '').trim();
    const link = (e.match(/<link rel="alternate" href="([^"]+)/) || [])[1] || '';
    const published = (e.match(/<published>([^<]+)/) || [])[1] || '';
    const views = +((e.match(/views="(\d+)"/) || [])[1] || 0);
    const desc = unesc((e.match(/<media:description>([\s\S]*?)<\/media:description>/) || [])[1] || '');
    if (!id || keep.has(id)) continue;
    if (link.includes('/shorts/')) { shorts++; continue; }
    if (isBlocked(title) || isBlocked(desc.slice(0, 300))) { rejected++; rej.push(title); continue; }
    if (!(await embeddable(id))) { rejected++; continue; }
    keep.set(id, { id, t: title, ch: ch.id, cat: catOf(title, ch.cat), ages: ch.ages, d: published.slice(0, 10).replace(/-/g, '/'), v: views });
    added++;
  }
  for (const p of await pageVideos(ch.id)) {
    if (keep.has(p.id) || !p.title) continue;
    if (isBlocked(p.title)) { rejected++; rej.push(p.title); continue; }
    if (!(await embeddable(p.id))) { rejected++; continue; }
    keep.set(p.id, { id: p.id, t: p.title, ch: ch.id, cat: catOf(p.title, ch.cat), ages: ch.ages, d: '', v: 0, len: p.len });
    added++;
  }
  report.push(`${ch.name}: أضيف ${added}، استُبعد ${rejected}، مقاطع قصيرة ${shorts}`);
}
// أبقِ فقط قنوات القائمة الحالية، وأحدث PER_CHANNEL لكل قناة، وأعد فحص الحظر عند تعديل الكلمات.
const allowed = new Set(cfg.channels.map(c => c.id));
const byCh = {};
for (const v of keep.values()) {
  if (!allowed.has(v.ch) || isBlocked(v.t)) continue;
  const c = cfg.channels.find(x => x.id === v.ch); v.ages = c.ages; v.cat = catOf(v.t, c.cat);
  (byCh[v.ch] ||= []).push(v);
}
const videos = Object.values(byCh).flatMap(a => a.sort((x, y) => (y.d || '0').localeCompare(x.d || '0')).slice(0, PER_CHANNEL));
const now = new Date(Date.now() + 3 * 3600e3).toISOString();
writeFileSync(OUT, JSON.stringify({ updated: now.slice(0, 10).replace(/-/g, '/') + ' ' + now.slice(11, 16), count: videos.length, videos }, null, 0));
console.log(report.join('\n'));
console.log('المجموع', videos.length);
console.log('عيّنة مما استُبعد:\n- ' + rej.slice(0, 80).join('\n- '));
if (videos.length < 20) { console.error('عدد المقاطع أقل من المتوقع'); process.exit(old.videos.length ? 0 : 1); }
