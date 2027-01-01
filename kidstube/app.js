/* كيدز تيوب من منجز — عالم مشاهدة آمن للأطفال من سنة إلى سبع سنوات.
   البيانات كلها محفوظة في هذا الجهاز فقط. لا حسابات ولا تتبّع. */
(() => {
'use strict';
// وضع المحاكاة (?demo): أسرة تجريبية في مخزن مستقل لا يمس بيانات الأسرة الحقيقية.
const DEMO = /[?&]demo\b/.test(location.search);
const KEY = DEMO ? 'kidstube.demo.v1' : 'kidstube.v1', ADMIN_KEY = 'kidstube.admin.v1';
const $ = (s, r = document) => r.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad2 = n => String(n).padStart(2, '0');
// مفتاح التخزين اليومي بصيغة 2026/12/03 (لا يتغير حفاظاً على السجل المحفوظ)، والعرض بصيغة منجز الموحّدة 03/12/2026 و 18:45
const fmtDate = d => `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
const showDate = k => String(k).split('/').reverse().join('/');
const fmtTime = d => `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const today = () => fmtDate(new Date());
const mins = s => Math.floor(s / 60);
const fmtDur = s => { const m = Math.round(s / 60); return m < 60 ? `${m} دقيقة` : `${Math.floor(m / 60)} س ${m % 60} د`; };
const uid = () => Math.random().toString(36).slice(2, 9);
const thumb = id => `https://i.ytimg.com/vi/${id}/mqdefault.jpg`;
const AVATARS = ['🦁', '🐼', '🐰', '🐻', '🦊', '🐯', '🐸', '🐧', '🦄', '🐢', '🐥', '🐨'];
const CATS = [
  { k: 'all', n: 'الكل', i: '⭐' }, { k: 'quran', n: 'قرآني', i: '📖' }, { k: 'values', n: 'أخلاقي', i: '🤲' },
  { k: 'learn', n: 'أتعلّم', i: '🔤' }, { k: 'songs', n: 'أناشيد', i: '🎵' }, { k: 'stories', n: 'حكايات', i: '📚' },
  { k: 'discover', n: 'أكتشف', i: '🔭' }, { k: 'fun', n: 'مرح', i: '🎈' }
];
const AGE = { '1-3': 'من سنة إلى 3 سنوات', '4-7': 'من 4 إلى 7 سنوات' };
const NO_MUSIC = /بدون موسيقى|بدون موسيقي|بدون ايقاع|بدون إيقاع|without music|no music|vocals only/i;

// ---------- التخزين ----------
const blank = () => ({ v: 1, pin: '', created: today(), profiles: [], hidden: [], added: [], history: [], usage: {}, settings: { breakEvery: 20, breakLen: 1 }, pinChanged: false });
function load() { try { return Object.assign(blank(), JSON.parse(localStorage.getItem(KEY)) || {}); } catch { return blank(); } }
let S = load();
if (DEMO && !S.pin) {
  const u = {}; for (let i = 0; i < 7; i++) { const d = new Date(Date.now() - i * 864e5); u[fmtDate(d)] = { d1: 600 + ((i * 377) % 1500), d2: 300 + ((i * 211) % 700) }; }
  S = Object.assign(blank(), { pin: '1234', pinChanged: true, usage: u, demoSeed: true, profiles: [
    { id: 'd1', name: 'يوسف', avatar: '🦁', age: '4-7', limit: 45, bedOn: false, bedFrom: '20:00', bedTo: '07:00', cats: [], noMusic: false },
    { id: 'd2', name: 'سلمى', avatar: '🐰', age: '1-3', limit: 20, bedOn: false, bedFrom: '19:30', bedTo: '07:00', cats: [], noMusic: false }] });
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };
const adminCfg = () => { try { return JSON.parse(localStorage.getItem(ADMIN_KEY)) || {}; } catch { return {}; } };

// ---------- المكتبة والمرشّح ----------
const NATIVE = location.hostname === 'localhost' && !!window.Capacitor;
const LIVE = 'https://munjiz-qa.github.io/kidstube/';
let LIB = [], CH = { channels: [], blocked: [] }, libUpdated = '';
const norm = s => String(s).toLowerCase().replace(/[ًٌٍَُِّْـ]/g, '').replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const PRE = ['', 'و', 'ف', 'ب', 'ل', 'ك', 'ال', 'وال', 'بال', 'لل', 'فال', 'كال'];
const SUF = ['', 'ه', 'ها', 'هم', 'ات', 'ين', 'ون', 'ان', 'ي', 'يه', 's', 'es', 'ed', 'ing', 'er', 'ers', 'y'];
let blockSet = new Set(), blockPhr = [];
function setBlocked(list) { const b = list.map(norm); blockSet = new Set(b.filter(w => !w.includes(' '))); blockPhr = b.filter(w => w.includes(' ')); }
function isBlocked(t) {
  const ws = norm(t).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (blockPhr.some(p => (' ' + ws.join(' ') + ' ').includes(' ' + p + ' '))) return true;
  return ws.some(w => PRE.some(p => w.startsWith(p) && SUF.some(x => w.endsWith(x) && w.length - p.length - x.length > (x ? 2 : 1) && blockSet.has(w.slice(p.length, w.length - x.length || undefined)))));
}
async function loadLib() {
  const get = async u => { const r = await fetch(u, { cache: 'no-cache' }); if (!r.ok) throw new Error(u); return r.json(); };
  try {

    const both = base => Promise.all([get(base + 'data/videos.json'), get(base + 'data/channels.json')]);
    // في تطبيقات الأجهزة تُجلب أحدث مكتبة من الموقع، وعند انقطاع الإنترنت تُستخدم النسخة المضمّنة.
    const [v, c] = NATIVE ? await both(LIVE).catch(() => both('')) : await both('');
    CH = c; LIB = v.videos || []; libUpdated = v.updated || '';
  } catch { LIB = []; }
  const a = adminCfg();
  setBlocked([...(CH.blocked || []), ...(a.words || [])]);
  const off = new Set(a.offChannels || []), badIds = new Set(a.blockedIds || []);
  LIB = LIB.filter(v => !off.has(v.ch) && !badIds.has(v.id) && !isBlocked(v.t));
}
const chName = id => (CH.channels.find(c => c.id === id) || {}).name || '';
const cleanTitle = t => { const parts = String(t).replace(/#\S+/g, '').split(/\s*[|｜]\s*/).map(x => x.trim()).filter(x => x.length > 2); return parts[0] || String(t); };
function videosFor(p, cat = 'all') {
  const hid = new Set(S.hidden);
  const extra = S.added.filter(v => v.ages.includes(p.age));
  let list = [...extra, ...LIB.filter(v => v.ages.includes(p.age))].filter(v => !hid.has(v.id));
  if (p.cats && p.cats.length) list = list.filter(v => p.cats.includes(v.cat) || v.mine);
  if (p.noMusic) list = list.filter(v => v.cat === 'quran' || NO_MUSIC.test(v.t) || v.mine);
  if (cat !== 'all') list = list.filter(v => v.cat === cat);
  const seen = new Set(); return list.filter(v => !seen.has(v.id) && seen.add(v.id));
}

// ---------- الوقت ----------
const used = pid => (S.usage[today()] || {})[pid] || 0;
const left = p => Math.max(0, p.limit * 60 - used(p.id));
function inBed(p) {
  if (!p.bedOn) return false;
  const n = new Date(), cur = n.getHours() * 60 + n.getMinutes();
  const [a, b] = [p.bedFrom, p.bedTo].map(x => { const [h, m] = x.split(':').map(Number); return h * 60 + m; });
  return a < b ? cur >= a && cur < b : cur >= a || cur < b;
}

// ---------- أدوات العرض ----------
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), 2400); }
function view(html, cls = '') { app.className = cls; app.innerHTML = html; window.scrollTo(0, 0); }
const footer = () => `<div class="foot">كيدز تيوب من <a href="https://munjiz-qa.github.io/" target="_blank" rel="noopener">منجز</a> · <a href="privacy.html">الخصوصية</a> · <a href="download.html">التنزيل</a></div>`;

// ---------- البداية ----------
let current = null; // الطفل الحالي
function start() {
  if (DEMO && S.demoSeed && LIB.length) { S.demoSeed = false; LIB.slice(0, 8).forEach((v, i) => S.history.push({ pid: i % 3 ? 'd1' : 'd2', id: v.id, t: v.t, at: Date.now() - (i + 1) * 3.6e6, sec: 180 + i * 40 })); save(); }
  if (!S.pin) return welcome();
  if (!S.profiles.length) return editKid(null, true);
  pickKid();
}
function welcome() {
  view(`<div class="sky"><div class="center">
    <img class="logo" src="assets/mark.svg" alt="">
    <h1>أهلاً بكم في كيدز تيوب</h1>
    <p class="lead">عالم مشاهدة هادئ وآمن لأطفالكم من سنة إلى سبع سنوات: مقاطع مختارة من قنوات معتمدة، بلا عنف ولا مشاهد غير لائقة ولا سياسة، مع وقت مشاهدة تحددونه أنتم.</p>
    <div class="panel">
      <h2 style="margin:0 0 6px;font-size:1.17em">رمز أولياء الأمور</h2>
      <p class="muted" style="margin:0 0 14px">رمز من 4 أرقام يحمي الإعدادات، ولا يعرفه إلا أنتم.</p>
      <label class="field"><span>الرمز</span><input id="p1" inputmode="numeric" maxlength="4" pattern="[0-9]*" type="password" autocomplete="new-password"></label>
      <label class="field"><span>تأكيد الرمز</span><input id="p2" inputmode="numeric" maxlength="4" pattern="[0-9]*" type="password" autocomplete="new-password"></label>
      <div class="err" id="er" style="color:var(--danger)"></div>
      <button class="btn" id="go" style="width:100%">متابعة</button>
    </div></div>${footer()}</div>`);
  $('#go').onclick = () => {
    const a = $('#p1').value.trim(), b = $('#p2').value.trim();
    if (!/^\d{4}$/.test(a)) return $('#er').textContent = 'الرمز أربعة أرقام.';
    if (a !== b) return $('#er').textContent = 'الرمزان غير متطابقين.';
    S.pin = a; S.pinChanged = true; save(); editKid(null, true);
  };
}
function editKid(id, first = false) {
  const p = S.profiles.find(x => x.id === id) || { id: uid(), name: '', avatar: AVATARS[S.profiles.length % AVATARS.length], age: '4-7', limit: 45, bedOn: true, bedFrom: '20:00', bedTo: '07:00', cats: [], noMusic: false };
  const isNew = !S.profiles.some(x => x.id === p.id);
  view(`<div class="sky"><div class="center">
    <div class="panel" style="max-width:520px">
      <h2 style="margin:0 0 14px;font-size:1.17em">${isNew ? 'إضافة طفل' : 'تعديل بيانات ' + esc(p.name)}</h2>
      <label class="field"><span>الاسم</span><input id="kn" maxlength="20" value="${esc(p.name)}" placeholder="مثال: يوسف"></label>
      <div class="field"><span>الصورة</span><div class="avatars" id="ka">${AVATARS.map(a => `<button type="button" aria-pressed="${a === p.avatar}">${a}</button>`).join('')}</div></div>
      <div class="field"><span>العمر</span><div class="seg" id="kg">${Object.entries(AGE).map(([k, v]) => `<button type="button" data-k="${k}" aria-pressed="${p.age === k}">${v}</button>`).join('')}</div></div>
      <label class="field"><span>وقت المشاهدة اليومي: <b id="kl">${p.limit}</b> دقيقة</span><input id="kli" type="range" min="10" max="180" step="5" value="${p.limit}"></label>
      <div class="field"><span><label><input type="checkbox" id="kb" ${p.bedOn ? 'checked' : ''}> وقت النوم (يتوقف التطبيق تلقائياً)</label></span>
        <div class="two"><input id="kf" type="time" value="${p.bedFrom}" aria-label="من"><input id="kt" type="time" value="${p.bedTo}" aria-label="إلى"></div></div>
      <div class="err" id="er" style="color:var(--danger)"></div>
      <button class="btn" id="ks" style="width:100%">حفظ</button>
      ${first ? '' : `<button class="btn line" id="kc" style="width:100%;margin-top:10px">إلغاء</button>`}
    </div></div></div>`);
  let av = p.avatar, age = p.age;
  $('#ka').onclick = e => { const b = e.target.closest('button'); if (!b) return; av = b.textContent; [...$('#ka').children].forEach(x => x.setAttribute('aria-pressed', x === b)); };
  let touched = !isNew;
  $('#kg').onclick = e => { const b = e.target.closest('button'); if (!b) return; age = b.dataset.k; [...$('#kg').children].forEach(x => x.setAttribute('aria-pressed', x === b)); if (!touched) { const d = age === '1-3' ? 20 : 45; $('#kli').value = d; $('#kl').textContent = d; } };
  $('#kli').oninput = e => { touched = true; $('#kl').textContent = e.target.value; };
  if ($('#kc')) $('#kc').onclick = () => parentHome('kids');
  $('#ks').onclick = () => {
    const name = $('#kn').value.trim().replace(/\s+/g, ' ');
    if (name.length < 2) return $('#er').textContent = 'اكتب اسم الطفل.';
    Object.assign(p, { name, avatar: av, age, limit: +$('#kli').value, bedOn: $('#kb').checked, bedFrom: $('#kf').value || '20:00', bedTo: $('#kt').value || '07:00' });
    if (isNew) S.profiles.push(p); save();
    first ? pickKid() : (toast('تم الحفظ'), parentHome('kids'));
  };
}
function pickKid() {
  current = null;
  view(`<div class="sky"><div class="center">
    <button class="lockbtn" id="lock">🔒 أولياء الأمور</button>
    <img class="logo" src="assets/mark.svg" alt="" style="width:90px;height:90px">
    <h1>من سيشاهد الآن؟</h1>
    <div class="kids">${S.profiles.map(p => `<button class="kid" data-id="${p.id}"><span class="av">${p.avatar}</span>${esc(p.name)}<small>${inBed(p) ? 'وقت النوم 🌙' : left(p) ? 'متبقٍّ ' + Math.ceil(left(p) / 60) + ' دقيقة' : 'انتهى وقت اليوم'}</small></button>`).join('')}</div>
    </div></div>`);
  $('#lock').onclick = () => gate(() => parentHome());
  app.querySelectorAll('.kid').forEach(b => b.onclick = () => enterKid(S.profiles.find(p => p.id === b.dataset.id)));
}
function enterKid(p) {
  current = p;
  if (inBed(p)) return stopScreen('🌙', 'حان وقت النوم', `تصبح على خير يا ${p.name}. نلتقي غداً إن شاء الله.`);
  if (!left(p)) return stopScreen('⏰', 'انتهى وقت المشاهدة اليوم', `أحسنت يا ${p.name}! حان وقت اللعب والقراءة. نلتقي غداً.`);
  kidHome('all');
}
function stopScreen(emo, title, text) {
  view(`<div class="sky"><div class="center"><div class="bigemoji">${emo}</div><h1>${esc(title)}</h1><p class="lead">${esc(text)}</p>
    <button class="btn ghost" id="back">رجوع</button></div></div>`);
  $('#back').onclick = pickKid;
}
function kidHome(cat) {
  const p = current; const list = videosFor(p, cat);
  const avail = new Set(videosFor(p).map(v => v.cat));
  const cats = CATS.filter(c => c.k === 'all' || avail.has(c.k));
  const L = left(p), pct = Math.max(0, Math.min(1, L / (p.limit * 60)));
  view(`<div class="top"><div class="wrap">
      <div class="row"><button class="me" id="who" aria-label="تغيير الطفل"><span class="av">${p.avatar}</span>${esc(p.name)}</button><span class="spacer"></span>
      <div class="ring" style="--p:${pct}" title="الوقت المتبقي"><b>${Math.ceil(L / 60)}<small>دقيقة</small></b></div>
      <button class="iconbtn" id="lock" aria-label="أولياء الأمور">🔒</button></div>
      <div class="cats" role="tablist">${cats.map(c => `<button class="cat" data-k="${c.k}" aria-pressed="${c.k === cat}"><span class="ic">${c.i}</span>${c.n}</button>`).join('')}</div>
    </div></div>
    <div class="wrap"><div class="grid">${list.length ? list.map(card).join('') : `<div class="empty" style="grid-column:1/-1"><div class="bigemoji">🌟</div><p>لا توجد مقاطع في هذا القسم الآن.</p></div>`}</div></div>`, p.age === '1-3' ? 'small-kid' : '');
  $('#who').onclick = pickKid;
  $('#lock').onclick = () => gate(() => parentHome());
  app.querySelectorAll('.cat').forEach(b => b.onclick = () => kidHome(b.dataset.k));
  bindCards(app, list);
}
const card = (v, i) => `<button class="vid" data-id="${v.id}"><div class="th"><img ${i > 7 ? 'loading="lazy"' : ''} src="${thumb(v.id)}" alt="" onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/${v.id}/hqdefault.jpg'"></div><div class="tt">${esc(cleanTitle(v.t))}</div></button>`;
function bindCards(root, list) { root.querySelectorAll('.vid').forEach(b => { b.oncontextmenu = e => e.preventDefault(); b.onclick = () => play(list.find(v => v.id === b.dataset.id) || S.added.find(v => v.id === b.dataset.id), list); }); }

// ---------- المشغّل ----------
// يعمل الفيديو داخل صفحة مشغّل على النطاق الحقيقي (player.html) لضمان التشغيل على الجوال وفي التطبيقات.
const Y = { frame: null, ready: false, s: -1, t: 0, d: 0, vol: 100, muted: false, started: false, pending: null };
let tick = null, playing = null, sinceBreak = 0, lastLog = null, queue = [], hideT = null, readyT = null;
const P = {
  el: $('#player'), over: $('#pOver'), play: $('#pPlay'), prog: $('#pProg'), knob: $('#pKnob'), seek: $('#pSeek'),
  cur: $('#pCur'), dur: $('#pDur'), title: $('#pTitle'), clock: $('#pClock'), mute: $('#pMute'), full: $('#pFull'), zoom: $('#pZoom'), hint: $('#pHint')
};
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); const m = Math.floor(s / 60), h = Math.floor(m / 60); return (h ? h + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
function cmd(c, extra) { try { Y.frame && Y.frame.contentWindow.postMessage(Object.assign({ kt: 1, cmd: c }, extra || {}), '*'); } catch {} }
const YTP = { getPlayerState: () => Y.s, pauseVideo: () => cmd('pause'), playVideo: () => cmd('play'), stopVideo: () => cmd('stop') };
window.addEventListener('message', e => {
  if (!Y.frame || e.source !== Y.frame.contentWindow) return;
  const m = e.data || {}; if (!m.kt) return;
  if (m.ev === 'ready') { Y.ready = true; clearTimeout(readyT); if (Y.pending) { cmd('load', { v: Y.pending }); Y.pending = null; } }
  else if (m.ev === 'state') onState(m.s);
  else if (m.ev === 'time') { Y.t = m.t; Y.d = m.d; Y.vol = m.vol; Y.muted = m.muted; if (m.s !== Y.s) onState(m.s); drawTime(); }
  else if (m.ev === 'error') unavailable(m.code);
});
function drawTime() {
  const pc = Y.d ? Math.min(100, Y.t / Y.d * 100) : 0;
  P.prog.style.width = pc + '%'; P.knob.style.left = pc + '%';
  P.cur.textContent = fmt(Y.t); P.dur.textContent = fmt(Y.d);
  P.mute.textContent = Y.muted || !Y.vol ? '🔇' : '🔊';
}
function unavailable(code) {
  clearTimeout(readyT);
  const net = code === 'net' || code === 'timeout';
  showOver(`<div class="bigemoji">${net ? '📶' : '🌟'}</div><h2>${net ? 'تعذّر الاتصال بالمشغّل' : 'هذا المقطع غير متاح الآن'}</h2><p>${net ? 'تأكدوا من الاتصال بالإنترنت ثم حاولوا مرة أخرى.' : 'لننتقل إلى مقطع آخر ممتع.'}</p><div class="row-btns">${queue.length > 1 ? '<button class="btn" id="oNext">المقطع التالي ⏭</button>' : ''}<button class="btn ghost" id="oBack">رجوع</button></div>`);
  const n = $('#oNext'); if (n) n.onclick = () => step(1);
}
async function play(v, list) {
  const p = current; if (!p || !v) return;
  if (inBed(p) || !left(p)) return enterKid(p);
  if (list && list.length) queue = list;
  if (!queue.some(x => x.id === v.id)) queue = [v, ...queue];
  playing = v; P.el.hidden = false; P.over.hidden = true; P.title.textContent = cleanTitle(v.t);
  Y.t = 0; Y.d = 0; Y.started = false; drawTime(); setStarted(false); showCtl();
  lastLog = { pid: p.id, id: v.id, t: v.t, at: Date.now(), sec: 0 }; S.history.unshift(lastLog); S.history = S.history.slice(0, 400); save();
  if (Y.frame && Y.ready) cmd('load', { v: v.id });
  else if (Y.frame) Y.pending = v.id;
  else {
    const f = document.createElement('iframe');
    f.src = (NATIVE ? LIVE : '') + 'player.html?v=' + encodeURIComponent(v.id);
    f.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';
    f.setAttribute('allowfullscreen', ''); f.title = 'مشغّل الفيديو';
    $('#yt').replaceChildren(f); Y.frame = f; Y.ready = false;
    clearTimeout(readyT); readyT = setTimeout(() => { if (!Y.ready) unavailable('timeout'); }, 25000);
  }
  clearInterval(tick); tick = setInterval(onTick, 1000);
}
function setStarted(on) { P.el.classList.toggle('started', on); P.hint.hidden = on; }
function onState(st) {
  Y.s = st;
  P.play.textContent = st === 1 || st === 3 ? '❚❚' : '▶';
  P.play.setAttribute('aria-label', st === 1 ? 'إيقاف مؤقت' : 'تشغيل');
  if (st === 1 && !Y.started) { Y.started = true; setStarted(true); }
  if (st === 1) autoHide(); else showCtl(true);
  if (st === 0) endScreen();
}
function showCtl(stay) { P.el.classList.remove('idle'); clearTimeout(hideT); if (!stay) autoHide(); }
function autoHide() { clearTimeout(hideT); hideT = setTimeout(() => { if (Y.s === 1 && P.over.hidden) P.el.classList.add('idle'); }, 4000); }
function step(dir) {
  const i = queue.findIndex(x => x.id === playing?.id);
  if (dir < 0 && Y.t > 5) return cmd('seek', { t: 0 });
  const n = queue[(i + dir + queue.length) % queue.length];
  if (n) play(n);
}
function onTick() {
  const p = current; if (!p || !Y.frame) return;
  if (Y.s === 1) {
    const d = today(); (S.usage[d] ||= {})[p.id] = (S.usage[d][p.id] || 0) + 1;
    if (lastLog) lastLog.sec++;
    sinceBreak++;
    if (used(p.id) % 10 === 0) save();
    const L = left(p);
    P.clock.textContent = `⏳ ${Math.ceil(L / 60)} د`;
    if (!L) { YTP.pauseVideo(); save(); return showOver(`<div class="bigemoji">⏰</div><h2>انتهى وقت المشاهدة اليوم</h2><p>أحسنت يا ${esc(p.name)}! وقت اللعب والحركة الآن.</p><button class="btn" id="oBack">حسناً</button>`, () => { closePlayer(); enterKid(p); }); }
    if (inBed(p)) { YTP.pauseVideo(); save(); return showOver(`<div class="bigemoji">🌙</div><h2>حان وقت النوم</h2><p>تصبح على خير يا ${esc(p.name)}.</p><button class="btn" id="oBack">حسناً</button>`, () => { closePlayer(); enterKid(p); }); }
    const be = (S.settings.breakEvery || 0) * 60;
    if (be && sinceBreak >= be) { YTP.pauseVideo(); sinceBreak = 0; breakScreen(); }
  }
}
function showOver(html, onBack) { P.over.innerHTML = html; P.over.hidden = false; showCtl(true); const b = $('#oBack', P.over); if (b) b.onclick = onBack || closePlayer; }
function breakScreen() {
  let s = Math.round((S.settings.breakLen || 1) * 60);
  showOver(`<div class="bigemoji">👀</div><h2>استراحة للعيون</h2><p>انظر بعيداً من النافذة، وتمدّد قليلاً، واشرب الماء.</p><h2 id="bc">${s}</h2>`);
  const t = setInterval(() => { s--; const c = $('#bc'); if (c) c.textContent = s; if (s <= 0) { clearInterval(t); P.over.hidden = true; YTP.playVideo(); } }, 1000);
}
function endScreen() {
  const p = current; save();
  if (!left(p) || inBed(p)) return onTick();
  const pool = videosFor(p, playing.cat).filter(v => v.id !== playing.id);
  const pick = pool.sort(() => Math.random() - .5).slice(0, 4);
  showOver(`<div class="bigemoji">🌟</div><h2>أحسنت! ماذا نشاهد الآن؟</h2><div class="next">${pick.map(card).join('')}</div><button class="btn ghost" id="oBack">العودة للرئيسية</button>`);
  bindCards(P.over, pick);
}
function closePlayer() {
  clearInterval(tick); clearTimeout(hideT); clearTimeout(readyT); save();
  cmd('stop');
  P.el.hidden = true; P.over.hidden = true; P.el.classList.remove('fill');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  if (current) kidHome('all');
}
// ---- أزرار التحكم ----
const fsOK = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
if (!fsOK) P.full.hidden = true;
function toggleFull() {
  const on = document.fullscreenElement || document.webkitFullscreenElement;
  if (on) (document.exitFullscreen || document.webkitExitFullscreen).call(document)?.catch?.(() => {});
  else { const r = (P.el.requestFullscreen || P.el.webkitRequestFullscreen)?.call(P.el); r?.then?.(() => screen.orientation?.lock?.('landscape').catch(() => {})).catch?.(() => {}); }
}
document.addEventListener('fullscreenchange', () => { P.full.textContent = document.fullscreenElement ? '🗗' : '⛶'; P.full.setAttribute('aria-label', document.fullscreenElement ? 'تصغير الشاشة' : 'ملء الشاشة'); });
const on = (id, fn) => { $(id).onclick = e => { e.stopPropagation(); fn(); showCtl(); }; };
on('#pClose', closePlayer);
on('#pPlay', () => (Y.s === 1 || Y.s === 3) ? cmd('pause') : cmd('play'));
on('#pBack', () => cmd('seek', { t: Y.t - 10 }));
on('#pFwd', () => cmd('seek', { t: Math.min(Y.d - 1, Y.t + 10) }));
on('#pPrev', () => step(-1));
on('#pNext', () => step(1));
on('#pVolDown', () => cmd('vol', { v: Math.max(0, (Y.muted ? 0 : Y.vol) - 20) }));
on('#pVolUp', () => cmd('vol', { v: Math.min(100, (Y.muted ? 0 : Y.vol) + 20) }));
on('#pMute', () => cmd(Y.muted || !Y.vol ? 'unmute' : 'mute'));
on('#pFull', toggleFull);
on('#pZoom', () => { const f = P.el.classList.toggle('fill'); P.zoom.textContent = f ? '🔍−' : '🔍+'; P.zoom.setAttribute('aria-label', f ? 'تصغير الصورة' : 'تكبير الصورة'); });
P.seek.onclick = e => { e.stopPropagation(); const r = P.seek.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width; if (Y.d) cmd('seek', { t: Math.max(0, Math.min(1, x)) * Y.d }); showCtl(); };
$('#shield').onclick = () => { if (P.el.classList.contains('idle')) return showCtl(); $('#pPlay').click(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && Y.frame) { cmd('pause'); save(); } });

// ---------- بوابة أولياء الأمور ----------
let fails = 0, lockUntil = 0;
function gate(ok) {
  let v = '';
  const prev = app.innerHTML, prevCls = app.className;
  view(`<div class="sky"><div class="center">
    <div class="bigemoji" style="font-size:54px">🔒</div><h1 style="font-size:28px">لأولياء الأمور فقط</h1>
    <p class="lead" style="margin-bottom:0">أدخلوا الرمز السري</p>
    <div class="pin" id="dots">${'<i></i>'.repeat(4)}</div><div class="err" id="er"></div>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '', 0, '⌫'].map(k => k === '' ? '<span></span>' : `<button data-k="${k}">${k}</button>`).join('')}</div>
    <button class="btn ghost sm" id="cancel" style="margin-top:20px">رجوع</button></div></div>`);
  const dots = () => [...$('#dots').children].forEach((d, i) => d.classList.toggle('on', i < v.length));
  $('#cancel').onclick = () => current ? kidHome('all') : pickKid();
  app.querySelector('.pad').onclick = e => {
    const b = e.target.closest('button'); if (!b) return;
    if (Date.now() < lockUntil) return $('#er').textContent = `حاولوا بعد ${Math.ceil((lockUntil - Date.now()) / 1000)} ثانية`;
    const k = b.dataset.k;
    if (k === '⌫') v = v.slice(0, -1); else if (v.length < 4) v += k;
    dots();
    if (v.length === 4) {
      if (v === S.pin) { fails = 0; ok(); }
      else { fails++; v = ''; dots(); $('#dots').classList.remove('shake'); void $('#dots').offsetWidth; $('#dots').classList.add('shake');
        if (fails >= 5) { lockUntil = Date.now() + 60000; fails = 0; $('#er').textContent = 'محاولات كثيرة. انتظروا دقيقة.'; } else $('#er').textContent = 'الرمز غير صحيح'; }
    }
  };
}

// ---------- لوحة أولياء الأمور ----------
const TABS = [['kids', 'الأطفال'], ['report', 'التقرير'], ['history', 'السجل'], ['library', 'المكتبة'], ['settings', 'الإعدادات']];
function parentHome(tab = 'kids') {
  view(`<div class="parent"><div class="phead"><div class="wrap">
    <div class="row"><h2><img src="assets/mark.svg" alt="">لوحة أولياء الأمور</h2><span class="spacer"></span><button class="btn sm" id="exit">خروج</button></div>
    <div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button role="tab" data-t="${k}" aria-selected="${k === tab}">${n}</button>`).join('')}</div></div></div>
    <div class="wrap"><div class="cards" id="pc"></div></div>${footer()}</div>`);
  $('#exit').onclick = pickKid;
  app.querySelectorAll('.tabs button').forEach(b => b.onclick = () => parentHome(b.dataset.t));
  ({ kids: tKids, report: tReport, history: tHistory, library: tLibrary, settings: tSettings })[tab]($('#pc'));
}
function tKids(el) {
  el.innerHTML = `${!S.pinChanged ? '<div class="note">ننصح بتغيير الرمز السري الافتراضي من تبويب الإعدادات.</div>' : ''}
  <div class="card"><h3>الأطفال</h3>${S.profiles.map(p => `<div class="kidrow"><span class="av">${p.avatar}</span><div style="flex:1"><b>${esc(p.name)}</b><div class="muted">${AGE[p.age]} · ${p.limit} دقيقة يومياً · شاهد اليوم ${fmtDur(used(p.id))}</div></div>
    <button class="btn line sm" data-e="${p.id}">تعديل</button></div>`).join('') || '<p>لا يوجد أطفال بعد.</p>'}
    <button class="btn sm" id="add" style="margin-top:12px">＋ إضافة طفل</button></div>
  ${S.profiles.map(p => `<div class="card"><h3>${p.avatar} محتوى ${esc(p.name)}</h3>
    <p>الأقسام المسموحة (إن لم تختاروا شيئاً تظهر كل الأقسام):</p>
    <div class="chips" data-p="${p.id}">${CATS.slice(1).map(c => `<button class="chip" data-c="${c.k}" aria-pressed="${(p.cats || []).includes(c.k)}">${c.i} ${c.n}</button>`).join('')}</div>
    <p style="margin-top:14px"><label><input type="checkbox" data-nm="${p.id}" ${p.noMusic ? 'checked' : ''}> وضع بدون موسيقى: القرآن الكريم وما نُصّ على خلوّه من الموسيقى فقط</label></p>
    <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn line sm" data-x="${p.id}">＋ 15 دقيقة لليوم فقط</button><button class="btn line sm" data-r="${p.id}">تصفير وقت اليوم</button><button class="btn red sm" data-d="${p.id}">حذف الطفل</button></div></div>`).join('')}`;
  $('#add', el).onclick = () => editKid(null);
  el.querySelectorAll('[data-e]').forEach(b => b.onclick = () => editKid(b.dataset.e));
  el.querySelectorAll('.chips').forEach(box => box.onclick = e => { const b = e.target.closest('.chip'); if (!b) return; const p = S.profiles.find(x => x.id === box.dataset.p); p.cats ||= []; const k = b.dataset.c; p.cats = p.cats.includes(k) ? p.cats.filter(x => x !== k) : [...p.cats, k]; b.setAttribute('aria-pressed', p.cats.includes(k)); save(); });
  el.querySelectorAll('[data-nm]').forEach(c => c.onchange = () => { S.profiles.find(x => x.id === c.dataset.nm).noMusic = c.checked; save(); toast('تم الحفظ'); });
  el.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const d = today(); (S.usage[d] ||= {}); S.usage[d][b.dataset.x] = Math.max(0, (S.usage[d][b.dataset.x] || 0) - 900); save(); toast('أضيفت 15 دقيقة لليوم'); parentHome('kids'); });
  el.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { const d = today(); (S.usage[d] ||= {})[b.dataset.r] = 0; save(); toast('تم تصفير وقت اليوم'); parentHome('kids'); });
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { const p = S.profiles.find(x => x.id === b.dataset.d); if (S.profiles.length === 1) return toast('يلزم طفل واحد على الأقل'); if (b.dataset.sure) { S.profiles = S.profiles.filter(x => x !== p); save(); parentHome('kids'); } else { b.dataset.sure = 1; b.textContent = 'اضغط مرة أخرى للتأكيد'; } });
}
function tReport(el) {
  const days = [...Array(7)].map((_, i) => { const d = new Date(); d.setDate(d.getDate() - i); return fmtDate(d); });
  el.innerHTML = S.profiles.map(p => {
    const vals = days.map(d => (S.usage[d] || {})[p.id] || 0), mx = Math.max(p.limit * 60, ...vals, 1);
    const top = Object.entries(S.history.filter(h => h.pid === p.id).reduce((a, h) => (a[h.id] = (a[h.id] || 0) + 1, a), {})).sort((a, b) => b[1] - a[1]).slice(0, 3);
    return `<div class="card"><h3>${p.avatar} ${esc(p.name)}: آخر 7 أيام</h3><div class="bars">${days.map((d, i) => `<div class="bar"><span>${showDate(d)}</span><div class="bg"><i style="width:${vals[i] / mx * 100}%"></i></div><span>${mins(vals[i])} د</span></div>`).join('')}</div>
    <p style="margin-top:12px">المجموع: ${fmtDur(vals.reduce((a, b) => a + b, 0))} · الحد اليومي ${p.limit} دقيقة</p>
    ${top.length ? `<p>الأكثر مشاهدة: ${top.map(([id, n]) => esc(cleanTitle((S.history.find(h => h.id === id) || {}).t || '')) + ` (${n})`).join('، ')}</p>` : ''}</div>`;
  }).join('');
}
function tHistory(el) {
  const hid = new Set(S.hidden);
  el.innerHTML = `<div class="card"><h3>ما شاهده الأطفال</h3><p>يمكنكم إخفاء أي مقطع فلا يظهر مرة أخرى.</p><div class="list">${S.history.slice(0, 120).map(h => { const p = S.profiles.find(x => x.id === h.pid) || {}; const d = new Date(h.at);
    return `<div class="item ${hid.has(h.id) ? 'off' : ''}"><img src="${thumb(h.id)}" alt="" loading="lazy"><div class="tx"><b>${esc(cleanTitle(h.t))}</b><small>${p.avatar || ''} ${esc(p.name || '')} · ${showDate(fmtDate(d))} ${fmtTime(d)} · ${fmtDur(h.sec || 0)}</small></div><button class="btn line sm" data-h="${h.id}">${hid.has(h.id) ? 'إظهار' : 'إخفاء'}</button></div>`; }).join('') || '<p>لا يوجد سجل بعد.</p>'}</div>
    ${S.history.length ? '<button class="btn line sm" id="clr" style="margin-top:12px">مسح السجل</button>' : ''}</div>`;
  el.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { toggleHide(b.dataset.h); tHistory(el); });
  if ($('#clr', el)) $('#clr', el).onclick = e => { if (e.target.dataset.sure) { S.history = []; save(); tHistory(el); } else { e.target.dataset.sure = 1; e.target.textContent = 'اضغط مرة أخرى للتأكيد'; } };
}
function toggleHide(id) { S.hidden = S.hidden.includes(id) ? S.hidden.filter(x => x !== id) : [...S.hidden, id]; save(); toast(S.hidden.includes(id) ? 'أُخفي المقطع' : 'أُظهر المقطع'); }
function tLibrary(el, q = '', age = 'all') {
  const hid = new Set(S.hidden);
  const all = [...S.added.map(v => ({ ...v, mine: 1 })), ...LIB];
  const list = all.filter(v => (age === 'all' || v.ages.includes(age)) && (!q || norm(v.t).includes(norm(q)) || norm(chName(v.ch)).includes(norm(q))));
  el.innerHTML = `<div class="card"><h3>إضافة مقطع تختارونه</h3><p>الصقوا رابط مقطع من يوتيوب شاهدتموه بأنفسكم ووثقتم بمحتواه.</p>
    <div class="two"><label class="field"><span>رابط المقطع</span><input id="au" dir="ltr" placeholder="https://www.youtube.com/watch?v=..."></label><label class="field"><span>العنوان</span><input id="at" maxlength="80" placeholder="مثال: سورة الفاتحة"></label></div>
    <div class="seg" id="aa"><button type="button" data-k="1-3" aria-pressed="false">${AGE['1-3']}</button><button type="button" data-k="4-7" aria-pressed="true">${AGE['4-7']}</button></div>
    <div class="err" id="ae" style="color:var(--danger)"></div><button class="btn sm" id="ab">إضافة</button></div>
    <div class="card"><h3>مكتبة كيدز تيوب (${all.length} مقطعاً)</h3><p class="muted">آخر تحديث للمكتبة: ${esc(libUpdated)} · تُحدَّث يومياً من القنوات المعتمدة بعد مرورها بمرشّح المحتوى.</p>
    <div class="two"><label class="field"><span>بحث</span><input id="lq" value="${esc(q)}" placeholder="عنوان أو قناة"></label><label class="field"><span>العمر</span><select id="lg"><option value="all">الكل</option>${Object.entries(AGE).map(([k, v]) => `<option value="${k}" ${k === age ? 'selected' : ''}>${v}</option>`).join('')}</select></label></div>
    <div class="list">${list.slice(0, 150).map(v => `<div class="item ${hid.has(v.id) ? 'off' : ''}"><img src="${thumb(v.id)}" alt="" loading="lazy"><div class="tx"><b>${esc(cleanTitle(v.t))}</b><small>${v.mine ? 'أضفتموه أنتم' : esc(chName(v.ch))} · ${(CATS.find(c => c.k === v.cat) || {}).n || ''}</small></div>
      ${v.mine ? `<button class="btn red sm" data-del="${v.id}">حذف</button>` : `<button class="btn line sm" data-h="${v.id}">${hid.has(v.id) ? 'إظهار' : 'إخفاء'}</button>`}</div>`).join('') || '<p>لا نتائج.</p>'}</div></div>`;
  let aAge = '4-7';
  $('#aa', el).onclick = e => { const b = e.target.closest('button'); if (!b) return; aAge = b.dataset.k; [...$('#aa', el).children].forEach(x => x.setAttribute('aria-pressed', x === b)); };
  $('#ab', el).onclick = () => {
    const u = $('#au', el).value.trim(), t = $('#at', el).value.trim();
    const m = u.match(/(?:v=|youtu\.be\/|embed\/|shorts\/|live\/)([\w-]{11})/) || u.match(/^([\w-]{11})$/);
    if (!m) return $('#ae', el).textContent = 'الرابط غير صحيح.';
    if (t.length < 2) return $('#ae', el).textContent = 'اكتبوا عنواناً للمقطع.';
    if (S.added.some(v => v.id === m[1])) return $('#ae', el).textContent = 'المقطع مضاف من قبل.';
    S.added.unshift({ id: m[1], t, ages: [aAge], cat: 'fun', mine: 1, d: today() }); save(); toast('أضيف المقطع'); tLibrary(el);
  };
  const re = () => tLibrary(el, $('#lq', el).value, $('#lg', el).value);
  $('#lq', el).onchange = re; $('#lg', el).onchange = re;
  el.querySelectorAll('[data-h]').forEach(b => b.onclick = () => { toggleHide(b.dataset.h); re(); });
  el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { S.added = S.added.filter(v => v.id !== b.dataset.del); save(); re(); });
}
function tSettings(el) {
  el.innerHTML = `<div class="card"><h3>تغيير الرمز السري</h3><div class="two"><label class="field"><span>الرمز الجديد</span><input id="n1" type="password" inputmode="numeric" maxlength="4"></label><label class="field"><span>التأكيد</span><input id="n2" type="password" inputmode="numeric" maxlength="4"></label></div><div class="err" id="ne" style="color:var(--danger)"></div><button class="btn sm" id="ns">حفظ الرمز</button></div>
  <div class="card"><h3>استراحة العيون</h3><p>يتوقف المقطع تلقائياً بعد مدة متصلة من المشاهدة لاستراحة قصيرة.</p>
    <label class="field"><span>كل</span><select id="be">${[0, 10, 15, 20, 30, 45].map(n => `<option value="${n}" ${n === S.settings.breakEvery ? 'selected' : ''}>${n ? n + ' دقيقة' : 'بدون استراحة'}</option>`).join('')}</select></label></div>
  <div class="card"><h3>نسخة احتياطية</h3><p>انقلوا إعدادات الأطفال والسجل إلى جهاز آخر.</p><div style="display:flex;gap:8px;flex-wrap:wrap"><button class="btn line sm" id="ex">تصدير</button><label class="btn line sm">استيراد<input type="file" id="im" accept=".json,application/json" hidden></label></div></div>
  <div class="card"><h3>عن كيدز تيوب</h3><p>كيف نحمي أطفالكم: لا يظهر إلا محتوى قنوات أطفال معتمدة، ويمر كل عنوان على مرشّح يستبعد العنف والرعب والسياسة والمشاهد غير اللائقة والمقالب والتحديات، ولا تظهر تعليقات ولا روابط خارجية ولا مقترحات يوتيوب، ويُشغَّل المقطع في وضع الخصوصية المعزّزة. وأنتم أصحاب القرار الأخير: أخفوا ما لا ترضونه وأضيفوا ما تثقون به.</p>
    <p class="muted">الإصدار 1.0 · مكتبة ${LIB.length} مقطعاً · آخر تحديث ${esc(libUpdated)}</p></div>
  <div class="card"><h3>إعادة الضبط</h3><p>حذف كل البيانات من هذا الجهاز والبدء من جديد.</p><button class="btn red sm" id="rs">حذف كل البيانات</button></div>`;
  $('#ns', el).onclick = () => { const a = $('#n1', el).value, b = $('#n2', el).value; if (!/^\d{4}$/.test(a)) return $('#ne', el).textContent = 'الرمز أربعة أرقام.'; if (a !== b) return $('#ne', el).textContent = 'الرمزان غير متطابقين.'; S.pin = a; S.pinChanged = true; save(); $('#ne', el).textContent = ''; toast('تم تغيير الرمز'); };
  $('#be', el).onchange = e => { S.settings.breakEvery = +e.target.value; save(); toast('تم الحفظ'); };
  $('#ex', el).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' })); a.download = `kidstube-${today().replace(/\//g, '-')}.json`; a.click(); };
  $('#im', el).onchange = async e => { try { const d = JSON.parse(await e.target.files[0].text()); if (!d.pin || !Array.isArray(d.profiles)) throw 0; S = Object.assign(blank(), d); save(); toast('تم الاستيراد'); parentHome('kids'); } catch { toast('ملف غير صالح'); } };
  $('#rs', el).onclick = e => { if (e.target.dataset.sure) { localStorage.removeItem(KEY); S = load(); start(); } else { e.target.dataset.sure = 1; e.target.textContent = 'اضغط مرة أخرى للتأكيد'; } };
}

// ---------- التشغيل ----------
if ('serviceWorker' in navigator && location.protocol === 'https:' && !NATIVE) navigator.serviceWorker.register('sw.js').catch(() => {});
document.addEventListener('contextmenu', e => { if (!e.target.closest('input,textarea')) e.preventDefault(); });
if (DEMO) { const b = document.createElement('div'); b.className = 'demo-badge'; b.textContent = 'وضع المحاكاة · رمز ولي الأمر 1234'; document.body.append(b); }
loadLib().then(start);
window.__kidstube = { get state() { return S; }, get lib() { return LIB; }, isBlocked };
})();
