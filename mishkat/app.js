'use strict';
/* مشكاة — موسوعة القرآن الذكية. One codebase for the hosted build and the installable PWA build. */
const BUILD = window.MISHKAT_BUILD || 'pwa';
const IS_PWA = BUILD === 'pwa';
/* iOS < 16.4 لا يدعم lookbehind: تقسيم الجمل بلا lookbehind، وكشف الدعم للتعابير الأخرى */
const splitAfter = (t, cls, nl) => String(t).replace(new RegExp('([' + cls + '])\\s+' + (nl ? '|\\n+' : ''), 'g'), (m, a) => (a || '') + '\u0001').split('\u0001');
const IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const LB_OK = (() => { try { new RegExp('(?<!a)b'); return true; } catch (e) { return false; } })();
const LAB = window.MISHKAT_APP === 'lab'; // «مختبر الأبحاث القرآنية»: تطبيق مستقل من الشيفرة نفسها، له اسمه وتخزينه وحساباته
const BRAND = LAB ? 'مختبر الأبحاث القرآنية' : 'مشكاة', HOME = LAB ? 'research' : 'home';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
/* اللغة: العربية أصل المنصة؛ English مترجمة ترجمة كاملة مضمّنة تعمل دون إنترنت؛ بقية اللغات بترجمة Google عند الاتصال، ومعاني القرآن بترجمات معتمدة مضمّنة */
const LANG = (() => { try { return localStorage.getItem('quran-lang') || 'ar'; } catch (e) { return 'ar'; } })();
const NF = new Intl.NumberFormat(LANG === 'ar' ? 'ar-EG' : 'en-US');
const n = x => NF.format(x);
const POS = {N:'اسم',PN:'اسم علم',ADJ:'صفة',ACT_PCPL:'اسم فاعل',PASS_PCPL:'اسم مفعول',PRON:'ضمير',REL:'اسم موصول',DEM:'اسم إشارة',T:'ظرف زمان',LOC:'ظرف مكان',VN:'مصدر',VPERF:'فعل ماضٍ',VIMPF:'فعل مضارع',VIMPV:'فعل أمر',P:'حرف'};
let Q, W, T, TF, GEO;
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const strip = s => s.replace(/[ً-ٰٟۖ-ࣰۭ-ࣿـ]/g, '');
const norm = s => strip(s).replace(/[ٱأإآ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و').replace(/ئ/g,'ي').trim();
const rootFmt = r => r ? r.split('').join(' ') : '—';
const plural = (k, one, few, many) => k === 1 ? one : (k >= 3 && k <= 10 ? few : many);

/* ================= storage: local first, synced to the viewer's private cloud record when available */
const LS = {
  get(k, d) { try { const v = localStorage.getItem((LAB ? 'qlab:' : 'mishkat:') + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem((LAB ? 'qlab:' : 'mishkat:') + k, JSON.stringify(v)); } catch (e) {} },
};
/* accounts (standalone build): visitor, client and full admin. Everything runs in the browser; no outside service is called */
let SESSION = IS_PWA ? LS.get('session', null) : null;
const stateKey = () => SESSION ? 'state@' + SESSION.u : 'state';
const ST = {};
function loadState() {
  for (const k of Object.keys(ST)) delete ST[k];
  Object.assign(ST, { bookmarks: [], last: null, mark: null, notes: {}, log: {}, goal: null, khatma: null, hifz: {}, research: [], prefs: { tafsir: 'muyassar', size: 1, theme: 'auto' }, updated: 0 }, LS.get(stateKey(), {}));
  ST.prefs = Object.assign({ tafsir: 'muyassar', size: 1, theme: 'auto' }, ST.prefs || {});
  cleanState(ST);
}
loadState();
let cloud = null; // {db, uid}
let saveTimer = 0;
/* تنقية البيانات المحفوظة أو المستوردة: أرقام آيات صحيحة فقط، فلا يمر أي نص إلى الصفحة */
function isAyahIx(v) { return Number.isInteger(v) && v >= 0 && v < 6236; }
function cleanHifz(h) { const o = {}; if (h && typeof h === 'object') for (const [k, v] of Object.entries(h)) { if (!/^\d{1,3}:\d{1,3}-\d{1,3}$/.test(k) || !v || typeof v !== 'object') continue; const r = {}; for (const f of ['ef', 'int', 'reps', 'due', 'last']) if (Number.isFinite(+v[f])) r[f] = +v[f]; o[k] = r; } return o; }
function cleanNewPrefs(p) { // إعدادات التلاوة ووضع الحفظ وسجل المراجعة: قيم محدودة فقط، فلا يمر أي نص غير متوقع
  const r = p.rec && typeof p.rec === 'object' ? p.rec : {};
  p.rec = { r: /^[A-Za-z0-9_.-]{1,60}$/.test(r.r) ? r.r : 'Alafasy_128kbps', s: [0.75, 0.9, 1, 1.15, 1.25, 1.5, 1.75, 2, 3, 4, 6, 8].includes(+r.s) ? +r.s : 1, p: [1, 2, 3, 5, 10].includes(+r.p) ? +r.p : 1, b: r.b !== false };
  if (!isAyahIx(p.recAt)) p.recAt = null;
  p.mpHz = [0, 1, 2].includes(+p.mpHz) ? +p.mpHz : 0;
  const L = {}; if (p.hzLog && typeof p.hzLog === 'object') for (const [k, v] of Object.entries(p.hzLog)) if (/^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isInteger(v) && v > 0 && v < 1e4) L[k] = v;
  p.hzLog = L;
}
function cleanNotes(h) { const o = {}; if (h && typeof h === 'object') for (const [k, v] of Object.entries(h)) { if (!/^\d{1,4}$/.test(k) || !isAyahIx(+k) || !v || typeof v.t !== 'string') continue; const t = v.t.trim().slice(0, 800); if (t) o[k] = { t, at: Number.isFinite(+v.at) ? +v.at : 0 }; } return o; }
function cleanLog(h) { const o = {}; if (h && typeof h === 'object') for (const k of Object.keys(h).sort().slice(-400)) { if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !Array.isArray(h[k])) continue; const p = [...new Set(h[k].map(Number).filter(v => Number.isInteger(v) && v >= 1 && v <= 604))]; if (p.length) o[k] = p; } return o; }
/* خطة الختمة والأعمال اليومية: تواريخ وأرقام ومعرّفات قصيرة فقط */
function cleanKplan(w) {
  const D = /^\d{4}-\d{2}-\d{2}$/, I = /^[a-z0-9]{1,24}$/, o = { goal: null, count: 0, items: [], done: {} };
  if (!w || typeof w !== 'object') return o;
  if (w.goal && D.test(w.goal.start) && Number.isInteger(w.goal.days) && w.goal.days >= 1 && w.goal.days <= 1000) o.goal = { start: w.goal.start, days: w.goal.days };
  o.count = Number.isInteger(w.count) && w.count >= 0 && w.count <= 500 ? w.count : 0;
  o.items = (Array.isArray(w.items) ? w.items : []).filter(i => i && typeof i.id === 'string' && I.test(i.id) && typeof i.t === 'string').map(i => ({ id: i.id, t: i.t.slice(0, 40) })).slice(0, 12);
  if (w.done && typeof w.done === 'object') for (const [k, v] of Object.entries(w.done).slice(-150)) if (D.test(k) && Array.isArray(v)) o.done[k] = v.filter(x => typeof x === 'string' && I.test(x)).slice(0, 12);
  return o;
}
function cleanState(x) {
  x.bookmarks = [...new Set((Array.isArray(x.bookmarks) ? x.bookmarks : []).map(Number).filter(isAyahIx))];
  x.last = isAyahIx(x.last) ? x.last : null;
  x.hifz = cleanHifz(x.hifz);
  x.mark = x.mark && isAyahIx(+x.mark.i) ? { i: +x.mark.i, at: Number.isFinite(+x.mark.at) ? +x.mark.at : 0 } : null;
  x.notes = cleanNotes(x.notes); x.log = cleanLog(x.log);
  x.goal = x.goal && Number.isInteger(+x.goal.pages) && +x.goal.pages >= 1 && +x.goal.pages <= 100 ? { pages: +x.goal.pages, at: Number.isFinite(+x.goal.at) ? +x.goal.at : 0 } : null;
  x.khatma = typeof x.khatma === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x.khatma) ? x.khatma : null;
  x.kplan = cleanKplan(x.kplan);
  x.research = (Array.isArray(x.research) ? x.research : []).filter(r => r && typeof r.q === 'string').slice(0, 200);
  const p = x.prefs || {}; x.prefs = { ...p, tafsir: /^[a-z0-9_-]{1,32}$/.test(p.tafsir) ? p.tafsir : 'muyassar', size: [0.9, 1, 1.2, 1.45].includes(+p.size) ? +p.size : 1, theme: ['auto', 'light', 'dark'].includes(p.theme) ? p.theme : 'auto' };
  cleanNewPrefs(x.prefs);
  return x;
}
function save() {
  ST.updated = Date.now();
  LS.set(stateKey(), ST);
  clearTimeout(saveTimer);
  if (cloud) saveTimer = setTimeout(() => {
    cloud.db.doc(`data/users/${cloud.uid}/state/main`).set(JSON.parse(JSON.stringify(ST))).catch(() => {});
  }, 1500);
}

/* ورد القراءة: تُسجَّل الصفحة قراءةً إذا بقيت أمام القارئ نحو ثماني ثوانٍ والصفحة ظاهرة */
const dayKey = (t = Date.now()) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const todayPages = () => ST.log[dayKey()] || [];
const goalPages = () => ST.goal ? ST.goal.pages : 0;
function readStreak() { let k = 0, t = Date.now(); const need = Math.max(1, goalPages()); if ((ST.log[dayKey(t)] || []).length < need) t -= 864e5; for (; k < 400; k++, t -= 864e5) if ((ST.log[dayKey(t)] || []).length < need) break; return k; }
function logReadPage(p) {
  p = +p; if (!(p >= 1 && p <= 604)) return;
  if (logReadPage.p === p) return;
  clearTimeout(logReadPage.t); logReadPage.p = p;
  logReadPage.t = setTimeout(() => {
    if (document.visibilityState === 'hidden') { logReadPage.p = 0; return; }
    const d = dayKey(), a = ST.log[d] || (ST.log[d] = []);
    if (!a.includes(p)) { a.push(p); save(); const c = $('#pgHome'); if (c) c.outerHTML = progHomeCard(); }
  }, window.MISHKAT_DWELL ?? 8000);
}
const logRead = i => { const a = Q.ayat[i]; if (a) logReadPage(a[6]); };
function progHomeCard() {
  const g = goalPages(), t = todayPages().length, st = readStreak(), mk = ST.mark;
  return `<div class="mine3 pgrow" id="pgHome">
    ${mk ? `<a class="mcard" href="#pa${mk.i}"><svg><use href="#i-bookmark"/></svg><span><small>توقفت هنا</small><b>${esc(ref(mk.i))}</b></span></a>` : `<a class="mcard" href="#wird"><svg><use href="#i-bookmark"/></svg><span><small>توقفت هنا</small><b>ضع أول علامة</b></span></a>`}
    <a class="mcard" href="#wird"><svg><use href="#i-time"/></svg><span><small>ورد اليوم</small><b>${g ? `${n(Math.min(t, g))} من ${n(g)} صفحة` : `${n(t)} صفحة`}</b></span></a>
    <a class="mcard" href="#wird"><svg><use href="#i-spark"/></svg><span><small>سلسلة القراءة</small><b>${st ? `${n(st)} ${st === 1 ? 'يوم' : st === 2 ? 'يومان' : st <= 10 ? 'أيام' : 'يوماً'}` : 'ابدأ اليوم'}</b></span></a>
    ${(() => { try { return localStorage.getItem('mishkat:seenVer') === MK_VERSION ? '' : `<a class="wn-new" href="#whatsnew"><b>جديد</b> الإصدار ${MK_VERSION}: باحث للأقسام ورحلات مقترحة وتنظيم أوضح</a>`; } catch (e) { return ''; } })()}
  </div>`;
}

/* ================= data loading */
const FILE_MODE = location.protocol === 'file:';
if (IS_PWA && !FILE_MODE && window.top !== window.self) { document.documentElement.hidden = true; document.documentElement.style.display = 'none'; try { window.top.location.replace(location.href); } catch (e) {} } // لا تُعرض المنصة داخل إطار موقع آخر
window.__ATH = window.__ATH || {};
function scriptData(url) { // file:// pages cannot fetch(); every data file also ships as a .js twin
  if (window.__ATH[url] != null) return Promise.resolve(window.__ATH[url]);
  return new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = url + '.js'; sc.onload = () => { const v = window.__ATH[url]; delete window.__ATH[url]; sc.remove(); v == null ? rej(new Error(url)) : res(v); }; sc.onerror = () => rej(new Error(url)); document.head.appendChild(sc); });
}
/* سلامة البيانات: بصمة SHA-256 لكل ملف بيانات تُضمَّن في app.js عند البناء، ويُرفض أي ملف معدَّل */
const INTEGRITY = {"data/geo.json":"3a381595551873cb2f5612b47aa211a2","data/hadith/abudawud.txt":"add164bbe53224463598b5d5a8771d84","data/hadith/bukhari.txt":"a40d9810e6718b084f4a75ceb094331a","data/hadith/ibnmajah.txt":"8b9a2ecdbd11ad5aebdd3ded1dd5bf95","data/hadith/muslim.txt":"c422cf76a7e81044477b76bc052474a0","data/hadith/nasai.txt":"ca0303322e9a8b85c8beb942f8c55cce","data/hadith/tirmidhi.txt":"3cc7c7bada84ef1fa49d06e5f9666930","data/i18n/aa.json":"ff0afce2a1a1fb4cdb2c5a0ee4b6ddd5","data/i18n/ace.json":"618359c488707831c1c0c2614b2cb915","data/i18n/af.json":"5c2cbf06c87824c7642db89e07bdb9a3","data/i18n/am.json":"6b53bf7773fca1c97208f64e670aff43","data/i18n/as.json":"a03e6e7d24207770ff212e3c128fdfb8","data/i18n/az.json":"9a2d1c189dbb5af844d036e6d15bb81d","data/i18n/ber.json":"98a91046a6305cfab7d62f0fbc4a1b20","data/i18n/bg.json":"ea268344bc76ca41c77539713bfffd12","data/i18n/bm.json":"33e46292b56a284116f76953f0c85c23","data/i18n/bn.json":"ffc365093abbbac927590890c740be32","data/i18n/bs.json":"618c0ac067a840b980019148c761e99e","data/i18n/ca.json":"ebae4fa81efe68985b6a8b969c807646","data/i18n/cs.json":"11e8d22e324421fee781e74545c04f3b","data/i18n/da.json":"25b2747721561f972a4dafe11db2d886","data/i18n/de.json":"bc38949db82bf7d510166dac33b83261","data/i18n/dv.json":"760af1f4fc1fa2d9865bebc25c5c4054","data/i18n/en.json":"c2789840b6be52c89f2d6966d031b381","data/i18n/eo.json":"c68c052a58a03312d08102b99e07b77b","data/i18n/es.json":"6a19bf9ca0c14dccbec911a6ccd7cfda","data/i18n/fa.json":"ec97d3acddbb07d75f5867e96537f54b","data/i18n/ff.json":"95c448a82dd8161bed97c9aeb8865e4b","data/i18n/fi.json":"c1beac4eba992eb6c03ef0bedcc8f8bb","data/i18n/fr.json":"f0544ffced5d6d71b9b6fd78e8e80b3f","data/i18n/gu.json":"ac5aa72bd8db55cb43c401beae08d5c3","data/i18n/ha.json":"5a09adf673079deb868895b0f46fb0a8","data/i18n/he.json":"a9f2af8dee78dd24bc9612712f931b4e","data/i18n/hi.json":"3d06abf625a729f893525c472c6455a9","data/i18n/hr.json":"3163777e50cba19278ee5b4b4e3b116e","data/i18n/hu.json":"93cb551be8e9b815a1507cfffc6ab48d","data/i18n/id.json":"9830ab84f3cdeabc94e6f236e4275394","data/i18n/it.json":"68e589acf3a9c183943654367f4c0eab","data/i18n/ja.json":"808aa8500dc951d7507b884ff2ffc71a","data/i18n/jv.json":"34d5152578fc2c40eb6f5ce0d1674abc","data/i18n/kk.json":"72ad839073ea3dae75878bc0246b33c4","data/i18n/km.json":"90a7a36d7f2c05d5821f3d2c20d391ad","data/i18n/kmr.json":"9a007348126f5d57e817d34b464d9c83","data/i18n/kn.json":"1b54ec1b3257fdb51daf24a0d2bcbddb","data/i18n/ko.json":"26c8a2738bcdc3e34f877d97390712d6","data/i18n/ku.json":"f50be57183ba34685fdb979f6dae7709","data/i18n/ky.json":"bd69fc19e96eb6c57cede1c083f878d1","data/i18n/la.json":"5966a52c0daecaddc23ef433e601dc00","data/i18n/lg.json":"e59891d741e3134ec0a45b6fe22f80e7","data/i18n/ln.json":"0de572c43c838bb310e9de3d15defac7","data/i18n/mk.json":"cad8cb903eb823a779114632e644b68b","data/i18n/ml.json":"594e9b5fdbf4eaddf0c2f32a47d4477f","data/i18n/mr.json":"eb19c66968c124a44dbaf75f037791e3","data/i18n/ms.json":"81bd6233fe861fdd4aa2ac11f06588a4","data/i18n/mt.json":"270f3d24ff338b1e3cdbe9e251aafd29","data/i18n/my.json":"1f98e1a72a9be53ac1b8b5dd4d644c34","data/i18n/ne.json":"ad7cbbc36cb31f7c5855440509f766ba","data/i18n/nl.json":"fcdc07096e42d2177179abdac1d21c98","data/i18n/no.json":"692382f2b31986fce6a6d8331fc13cd4","data/i18n/ny.json":"e4683cb4a328021818532a249ab0edb7","data/i18n/om.json":"b9e2007f7302f3c5bf95308171dcfed1","data/i18n/pa.json":"319b1d55f3fe6c794419ad785935a583","data/i18n/pl.json":"9e89da142b109085458f9e5a38ee1d91","data/i18n/prs.json":"0620e9359c4df54366695f54cfcc47a7","data/i18n/ps.json":"d0fb97ed172cb8a7951adb35e4fc2c2a","data/i18n/pt.json":"a8dd83067a44f58843618988fa783101","data/i18n/rn.json":"2b606776470953d1e1116eb44eaab170","data/i18n/ro.json":"09d4c78ec164fad6381fabab246a7a01","data/i18n/ru.json":"1e0dbb54eeeee16a608c823bb48a72b3","data/i18n/rw.json":"23bdedca33deb7c31cd64746fb88242f","data/i18n/sd.json":"88725c15fbd36d1b41768c5b0ff318e2","data/i18n/si.json":"93adab3f12f9d3ab0ba53172e8bd756f","data/i18n/sk.json":"489521e482347094ac13299eb0bf7afb","data/i18n/sn.json":"839b64e11624a2f3a0f01b73d57db452","data/i18n/so.json":"22a3808ce552028b290efd7873ee8640","data/i18n/sq.json":"84fd879cf25df1484d9a9aee4f21ff68","data/i18n/sr.json":"d9344ea28ee390e0f1b8cec551b3f51b","data/i18n/st.json":"b2418a1d565b4adb1f19a161ac8aa2bd","data/i18n/sv.json":"fade1661fe005e636cf56d44947847fa","data/i18n/sw.json":"f31ccfa6f8acc01552c216a58df4996c","data/i18n/ta.json":"a00bfdffe74d9fb8c3cf969c73bf5d51","data/i18n/te.json":"1084b1e381a29d75dca777bdb14496e2","data/i18n/tg.json":"93bff0a62519e3ec34ad13d182f75246","data/i18n/th.json":"cf60a7b57ad208e862fac37585edb0fa","data/i18n/tl.json":"dc9f07b5c6134e41a7d8b6805cc1865f","data/i18n/tr.json":"5bb2eeacdf9c549cece41cf26e01556c","data/i18n/tt.json":"1dbdb26bde650872ca759fe42934a62a","data/i18n/tw.json":"2a2125cccc37fb45116b7768fa876f2c","data/i18n/ug.json":"4efa236e24ff1f3a1d69a0d3828dd114","data/i18n/uk.json":"0376baaa5792e72c84c1d166946301f6","data/i18n/ur.json":"95e327a53f6650182051d7cc1abc5959","data/i18n/uz.json":"e2521841d5d947289f9cdbe309e15f4e","data/i18n/vi.json":"112514fb89dce46c1b864c330f0dee7b","data/i18n/xh.json":"7ef37aaa6b9266d685fe50c6f6ff5915","data/i18n/yo.json":"0c437c5fa561234c38dfe4e5e0764abd","data/i18n/zh-CN.json":"b221aaac2c0636545f388baae0fda9e3","data/i18n/zh-TW.json":"e5748b0136fb915073dae7d381c73f2d","data/i18n/zu.json":"13830bce01b3ecdb7a94700e7d15cd59","data/qasas.txt":"80574a78941b3c892f213076faad4111","data/quran.txt":"7e5e37a5ed56a512f434350824aa0fa0","data/t/baghawi/0.txt":"7faae25c408cdc26625a7524dca815dc","data/t/baghawi/1.txt":"30173aa5f1fcbd954b9c6bbe45f5d617","data/t/baghawi/10.txt":"7565e6bbed96f16acbb42cefb8f6facb","data/t/baghawi/11.txt":"71e2d5e8f78fb0c30444bec7ad107c84","data/t/baghawi/12.txt":"888811ec46d136bbb3a035eb60d3ff4a","data/t/baghawi/2.txt":"513bb1d9ff2ed425e78d7ab105fafff7","data/t/baghawi/3.txt":"6722e346ca4db204bb7ea92742106176","data/t/baghawi/4.txt":"b437112f9c51d6ea6431837820a05e37","data/t/baghawi/5.txt":"79474312a9168d04530565d73706d72b","data/t/baghawi/6.txt":"8e2c637220c8e6648348f34347c9420e","data/t/baghawi/7.txt":"f10d852add588e55be80e13f2c5335e7","data/t/baghawi/8.txt":"49a1e3d8b1f4660a617b1c810831d907","data/t/baghawi/9.txt":"e4150e87e5db7780c7edb5c4aa9fa309","data/t/gharib/0.txt":"d9643ca7a9e4b3ce54b4536016862492","data/t/ibnkathir/0.txt":"b9f71c8ea4bb6e1a69fa220d922ba81f","data/t/ibnkathir/1.txt":"fef628ff6ab2f8a4249d7b59df680303","data/t/ibnkathir/10.txt":"e9ebcbec4bea5c58332eb26073fd73a2","data/t/ibnkathir/11.txt":"f3ee0d04b0a9c7d651ad34ddc8123418","data/t/ibnkathir/12.txt":"1b976a9e445704d32cf4ec797b96dd91","data/t/ibnkathir/13.txt":"4a6e87593ff4eed81f39ee4deabf020f","data/t/ibnkathir/14.txt":"ac43f8a575ad304fa0bb3525f19b7e67","data/t/ibnkathir/15.txt":"45cd62ec8ea417752e9786b865f8264d","data/t/ibnkathir/16.txt":"3196b23811704529f697ca2fab7230bf","data/t/ibnkathir/17.txt":"f58d8af171c28b480eee69c1e356120e","data/t/ibnkathir/18.txt":"909ab1ac7fae9a08fb67839be52ac345","data/t/ibnkathir/19.txt":"aae865c0f16344a551d3d4010db57e48","data/t/ibnkathir/2.txt":"1bcc4c9bf088ba4c6549d31d6c65eb51","data/t/ibnkathir/20.txt":"6ac5ccb14fba012f687eab70ae563803","data/t/ibnkathir/21.txt":"0b4ef942c43911f1a835815148399ff2","data/t/ibnkathir/22.txt":"e84bcff9a5ea04a2962d5f8b0ff0a1c6","data/t/ibnkathir/23.txt":"896608268ed7e2dc1d954510b16da876","data/t/ibnkathir/24.txt":"07573e0b9362fb51206c28cb6b09b2fc","data/t/ibnkathir/25.txt":"700eb9a4166fd9dd7847252660d74065","data/t/ibnkathir/26.txt":"b289aa3fba775ab933f6608abfe2dbf0","data/t/ibnkathir/27.txt":"e62aa99726ffe79233750c372a02ff18","data/t/ibnkathir/28.txt":"3482541f88ba219443368dcb5102b57e","data/t/ibnkathir/3.txt":"960ab05782deedd3ef636cdfbc156770","data/t/ibnkathir/4.txt":"35e3fa721824520a834d44c6d5fd021b","data/t/ibnkathir/5.txt":"73c13ea42fb37331500cc1a58e07ef6b","data/t/ibnkathir/6.txt":"86e4d3270a53c4444376bea4a86d62da","data/t/ibnkathir/7.txt":"1f0bc0f74f005b942a3ac90b677ae0ff","data/t/ibnkathir/8.txt":"198963d3a1028799c8c685c7084a92ec","data/t/ibnkathir/9.txt":"40dca06d4a4dca7d1cd7aed5678d855a","data/t/jalalayn/0.txt":"808c69712a35d920348120a32cc4b136","data/t/muyassar/0.txt":"c3638ff74728fac6db2a4dcb0d48a12b","data/t/qurtubi/0.txt":"350fbe701785ef42832a49971fd1334f","data/t/qurtubi/1.txt":"69b49609871dfd2e6721fe5b73a95364","data/t/qurtubi/10.txt":"4746ae89f4d87ac3e306fdd3cf938899","data/t/qurtubi/11.txt":"22d9e2f4d222f6fff050ccc4e5fc547d","data/t/qurtubi/12.txt":"e5096a9d84fe5cacdcfb0359f8a4cc68","data/t/qurtubi/13.txt":"a58c6c63dde97bb84f7a46b683b849d5","data/t/qurtubi/14.txt":"ce8e23ae2ac906081de1b026fb4c9567","data/t/qurtubi/15.txt":"e744ea365fb4342a28b2dcd64746f006","data/t/qurtubi/16.txt":"01143d68d66d86db10578d4c5ecc70f7","data/t/qurtubi/17.txt":"f6dc50f4b1f9b7bfda020b181d39c510","data/t/qurtubi/18.txt":"ff81fe5ac87c70538649ceda4a48b719","data/t/qurtubi/19.txt":"3124580bba03ba9dd95ebea99fbb5702","data/t/qurtubi/2.txt":"1953f016d7c806d93d52735c287565d1","data/t/qurtubi/20.txt":"28a9138224c69f482a3ca7cecd64f61f","data/t/qurtubi/21.txt":"b44810e2e2ede712c16d9199ad0a9ac3","data/t/qurtubi/22.txt":"79cab53b39c91e66fab8f37959534e22","data/t/qurtubi/23.txt":"5e9e1cfd7184680a449c250372dd7ce1","data/t/qurtubi/24.txt":"c653c0a8f6a990ed3b06b1303c759111","data/t/qurtubi/25.txt":"f5acf4b4a21aabf020ca4aba50a92657","data/t/qurtubi/26.txt":"5ea26baecf62c5d2ebe1be03f6cc1045","data/t/qurtubi/3.txt":"adc1f2f78cd7a9ea701bb51c7bf2c6c6","data/t/qurtubi/4.txt":"781145f3a0c186c59941f0ca572230cd","data/t/qurtubi/5.txt":"7817db8a204a04f3dddd55240424811e","data/t/qurtubi/6.txt":"ad7e4d93acf6dd023f9f95dce6cd1cc9","data/t/qurtubi/7.txt":"9a8f5186741a80f43f758731c35a4229","data/t/qurtubi/8.txt":"084bc82055350254ac76ca9a582a133a","data/t/qurtubi/9.txt":"5d90458dc5b353c1789f8fb6b6acf30e","data/t/saadi/0.txt":"db815b6ddf5247c31372571e22bfb43a","data/t/saadi/1.txt":"3d675d6e1261c291a050367e8d45c742","data/t/saadi/10.txt":"e3f7b8585d6a1f4d7309a96452115505","data/t/saadi/11.txt":"b2f05d6d2fe897cbfa2c271019916eb9","data/t/saadi/12.txt":"e2625e384fe7395ea7432cdd57d80859","data/t/saadi/2.txt":"33af5b1e2a623c71522b73c2142f2d9a","data/t/saadi/3.txt":"51e53bcd9da2ef33e7b9cde87192b4b7","data/t/saadi/4.txt":"97848b26daa977c4215bc016c4e0196c","data/t/saadi/5.txt":"fb54c7c851141be805e91baa38788762","data/t/saadi/6.txt":"925ee23ae0b1b6f52198d86070cd7d9a","data/t/saadi/7.txt":"b1bcce418884d9eb3bcc2648ecdd84b9","data/t/saadi/8.txt":"03baf29844f76e727280c8faa0e11fae","data/t/saadi/9.txt":"2996a21ab899675d6f74348c527fa48f","data/t/tabari/0.txt":"21aea58e4dfb5cf145507d2a65586a10","data/t/tabari/1.txt":"0386493b0bef93a33f2274b4b8a80f77","data/t/tabari/10.txt":"0a625c3387aca8f7c13e952e7e94720d","data/t/tabari/11.txt":"5d0799a3601daa5e8c1aec5274d80347","data/t/tabari/12.txt":"ce3a4c2baa7e524dd75a9424d167569d","data/t/tabari/13.txt":"ab83e444f25790ff1a14040e16f1eb91","data/t/tabari/14.txt":"c956aa1a645a4befab9e016f1be572b9","data/t/tabari/15.txt":"4cb17f0859f4ab1341a70c45fe46f242","data/t/tabari/16.txt":"194c32676e1ff9452f800df13e997f5e","data/t/tabari/17.txt":"53865d3c86e98520de55ed698c66831f","data/t/tabari/18.txt":"828b76964e337cfa99665ef86acae45c","data/t/tabari/19.txt":"efeef96b7069d3a4352b4e1e5df670dc","data/t/tabari/2.txt":"b46845e07001e4add5abbca72182bf29","data/t/tabari/3.txt":"1b87a27cfe412d44b769a2b409eacbca","data/t/tabari/4.txt":"a0d883cec1eb493dfd4ce203d1b578b8","data/t/tabari/5.txt":"2bd32bc0e11391cd722b76c128094b34","data/t/tabari/6.txt":"167a05d5d934f10837804d98ab768877","data/t/tabari/7.txt":"b2b8e3353dbe8095e67174d6462b9208","data/t/tabari/8.txt":"79ed4d3197d54d2be60f6a8641be4b73","data/t/tabari/9.txt":"785500a3787ff62fc2194836b913e75a","data/tafsir.json":"0b340e92baea2ad150cc24986aefa196","data/topics.txt":"f68fb424e69865b75d9893a3cc68b132","data/tr/aa.txt":"6db3f725119a862fd48797cce594cb57","data/tr/ace.txt":"ebf7a0ce6077a8901d6991216968663e","data/tr/af.txt":"8cb3ff29d1deaf6952dd8dd1bd89469b","data/tr/am.txt":"5a62b3361537d47cf5d239cc4069ceaa","data/tr/as.txt":"bf36c16a778a210cb47134b1ddeb3a05","data/tr/az.txt":"b81701f24c2642e1f11816f73ec88b0f","data/tr/ber.txt":"1147bd28aa6dacc8f569c3ebeb461d0a","data/tr/bg.txt":"ddc0e9863a6f6c464e7fb260f29f46b5","data/tr/bm.txt":"329ed374f974c2a3c2661c7dad03d788","data/tr/bn.txt":"732b3afea91619f7406c68f3baf9acb3","data/tr/bs.txt":"895f5cd361874e0936541ffcf3ddef7c","data/tr/ca.txt":"b9adb72e9dfccad8ab48a1ba9ea2ee17","data/tr/cs.txt":"f56a8b99d853965b420441c9f559b0cd","data/tr/da.txt":"514cdf5202023bce0b9fa3a8e5ea450d","data/tr/dag.txt":"7f6dfc22d3dd0e682742fed3a67a5633","data/tr/de.txt":"3b554c9ab374d00d3ad8dd1d25c2da22","data/tr/dv.txt":"823e9e42083e852b06af3971058dbe8f","data/tr/en.txt":"68759abc70885f8ad84a6d35f58e8b59","data/tr/eo.txt":"e1ddfc523837ec5d8ce5f537f86f3540","data/tr/es.txt":"2e12b4b315a45fc4114764570bc05ac9","data/tr/fa.txt":"739de532508ebeb86f99e68c8500d634","data/tr/ff.txt":"ac4fce5af3c6a7bddd61eb7c03e75b76","data/tr/fi.txt":"5a2734bbc9c60ebbfea035274df02306","data/tr/fr.txt":"514d96682aebd7702dceeb3d95761229","data/tr/gu.txt":"8c1f6f0683737da9bad96153254be6fe","data/tr/ha.txt":"244bb98e4fbfc091f495d3fed55415d1","data/tr/he.txt":"e23b9e3510a0dd9c905d02e711fbd780","data/tr/hi.txt":"2e49c1c92ccb8e49a5c2853d94ec076b","data/tr/hr.txt":"8f52e215197d759197fbd177f7aac08c","data/tr/hu.txt":"9f1d09f4ecb83a7803450a8621371279","data/tr/id.txt":"ce0a3dbb5aaf5b071e4cf7ab81442df0","data/tr/ilp.txt":"9769844d7a19d990b18a112dbc58b442","data/tr/index.json":"bbb5abf5e6429c81e43dfa27739aaafc","data/tr/it.txt":"6fd9d367ffa96feacf10637dbeb15057","data/tr/ja.txt":"76bbe7bb7fb8820b9657beab10b55b75","data/tr/jv.txt":"e6e4faa4b17a44bdb58c3a1e4147555e","data/tr/kk.txt":"3351bf98c181f76c762b2b8ed17506ec","data/tr/km.txt":"3f398183d1248948bb833bde66887a05","data/tr/kmr.txt":"01b8a56c2f518d8090462cc995451bdf","data/tr/kn.txt":"b971aad35b50a36473e0060bcbef8f40","data/tr/knx.txt":"ec559ff35338ae4c82ae7f2df3a12992","data/tr/ko.txt":"3d480d78fdb593eb8b93c15a03981796","data/tr/ku.txt":"4a593acdb3fb3bdc7dc39aa262bd880c","data/tr/ky.txt":"b3ab45d73e9c91456109906e0e0ec684","data/tr/la.txt":"5713c542ce930b7d38b10ac59fdb2edb","data/tr/lg.txt":"f47be5e9e031f55633d08ceeb035672d","data/tr/ln.txt":"0a03ea925fa25343fccd14ff99b4bd7b","data/tr/luy.txt":"dce0ce3054d84f82fb3461a604a65643","data/tr/mk.txt":"5e09a28b9ea6c5872b645a70267b9e58","data/tr/ml.txt":"d6f04a27acd0732ad574197606219dd9","data/tr/mr.txt":"81267e60b4f42938b3a96f119beb17b5","data/tr/mrw.txt":"16aa33b43dc194d2b0d6c395d0d2ef3f","data/tr/ms.txt":"9339cd81b318a107de562ec94ff8d770","data/tr/mt.txt":"ce5f84c2d34b1f99dfb3f239d275ac90","data/tr/my.txt":"e02cb7e9b7960c2f00c33c02c18af9dc","data/tr/ne.txt":"31744c329d68eb08b5fd759e5bc5b7da","data/tr/nl.txt":"fd1a0f11b46a5d520be1fd45217e69bb","data/tr/no.txt":"e8ccab3ce5aff3fae250e4672871082f","data/tr/ny.txt":"82d02cfc3d450874c34398cd1aa10145","data/tr/om.txt":"c85c0d03278e472017cd4374095843bf","data/tr/pa.txt":"f1cfe18b5ee847276ac13d950c893d5d","data/tr/pl.txt":"d182460edec7b416ee45908417b13a8c","data/tr/prs.txt":"9de1463afbef144a37007fc347fc871b","data/tr/ps.txt":"8641a133150303e2c80baa4b13db5b4e","data/tr/pt.txt":"1128c4e578f250e1d7aebfcffbb479c2","data/tr/rn.txt":"5995763ec5e3a7dd21aa8a821c2754c3","data/tr/ro.txt":"3790733ce253647107e46dec267df6df","data/tr/ru.txt":"3a2ee252097bdffa7ab2343ab5a59ecf","data/tr/rw.txt":"380e41a1a83091847be114f95ea436f8","data/tr/sd.txt":"cad418daf644fe9eb82b5db466c14335","data/tr/si.txt":"e35ed062b53090cf4ef6d8f32f5eced5","data/tr/sk.txt":"22f6bae04ffc51c129df4007de32e28f","data/tr/sn.txt":"62fc72ece9072859eb5057dbe668a5f8","data/tr/so.txt":"18b6658ee7de4f4583091c38dfe34068","data/tr/sq.txt":"c919b1f7737a51d8d6c0e20de35bd98c","data/tr/sr.txt":"43716edda5709333c54d40d6b5c8bb94","data/tr/st.txt":"29e7a76cfa9478bb5607b1d93364a417","data/tr/sv.txt":"e2e9ef9491c4975873773aae18107ef7","data/tr/sw.txt":"e4e4becf8ea3be702b516c4860d9fdcb","data/tr/ta.txt":"b64bef347d184666505efb640a79d692","data/tr/te.txt":"fd13ec7ac64f3fa0314a4ce137e0491d","data/tr/tg.txt":"7269bc4d31c63b02bd51a869bb5dd4ea","data/tr/th.txt":"398f48130ac7395152df8c7309d52633","data/tr/tl.txt":"a04af6ca1fa790972d074daa7ea83179","data/tr/tr.txt":"1916c2a115b3da0fd22c5dad367dda6b","data/tr/tt.txt":"92e96de81be9d68fc24a822eb2ea2850","data/tr/tw.txt":"885dbbf376d5a870ce52485d628809f1","data/tr/ug.txt":"232ed978b1a1158fc4c141586e8ea308","data/tr/uk.txt":"5fe630290c5af71fdbdb2bc8e29f19b3","data/tr/ur.txt":"966e68c7d4d0215f39bbb74695fe7a29","data/tr/uz.txt":"ff35602979a11f6c0a693883f5f07eb6","data/tr/vi.txt":"36fca7fdb1cc524253758129a915b455","data/tr/xh.txt":"1df1342445407e592cd7c24bc583a027","data/tr/yao.txt":"e4fb3735b05e1295f30962322f13debc","data/tr/yo.txt":"411cfeb0e30045b121ff674926cbfaba","data/tr/zh-CN.txt":"d49c39b253674555663e80a97ded9feb","data/tr/zh-TW.txt":"6797c91ed8b7af21a5f8b87a337b46f9","data/tr/zu.txt":"03b06a023c1d15befb46bb774e046b61","data/words.txt":"6108e9bdb76a8465b9e167a416c10031"};
async function sha256hex(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function verified(url, t) { const want = INTEGRITY[url]; if (!want || !crypto?.subtle) return true; return (await sha256hex(t)).slice(0, want.length) === want; }
async function getText(url) {
  let t;
  if (FILE_MODE) t = await scriptData(url);
  else { const r = await fetch(url); if (!r.ok) throw new Error(url); t = await r.text(); }
  if (await verified(url, t)) return t;
  if (!FILE_MODE && window.caches) { // نسخة قديمة أو معدَّلة في ذاكرة الجهاز: تُحذف ويُعاد التنزيل مرة واحدة
    try { for (const k of await caches.keys()) await (await caches.open(k)).delete(new URL(url, location.href).href, { ignoreSearch: true }); } catch (e) {}
    const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'v=' + Date.now(), { cache: 'reload' }); if (r.ok) { t = await r.text(); if (await verified(url, t)) return t; }
  }
  console.warn('integrity check failed', url);
  throw new Error('تعذّر التحقق من سلامة ملف البيانات ' + url);
}
async function getJSON(url) { return JSON.parse(await getText(url)); }
async function gz(url) {
  const bin = atob((await getText(url)).trim());
  const buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
  const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
  return JSON.parse(await new Response(s).text());
}
const tcache = {};
async function tafsir(key, s) {
  const b = TF.find(x => x.key === key); const ch = b.map[s - 1]; const k = key + ch;
  if (!tcache[k]) tcache[k] = gz(`data/t/${key}/${ch}.txt`).catch(e => { delete tcache[k]; throw e; });
  return (await tcache[k])[s] || {};
}
let MU = null; // التفسير الميسر كاملاً، للبحث بالمعنى
async function muyassarAll() { if (!MU) MU = gz('data/t/muyassar/0.txt'); return MU; }

/* ================= helpers on the text */
const ref = i => { const a = Q.ayat[i]; return `${Q.surahs[a[0]-1].name} ${n(a[1])}`; };
const refLink = i => `<a data-ayah="${i}">${esc(ref(i))}</a>`;
const ayahText = i => { const a = Q.ayat[i]; let t = []; for (let k = 0; k < a[3]; k++) t.push(W.w[a[2]+k][0]); return t.join(' '); };
const idxOf = (s, a) => { const su = Q.surahs[s-1]; if (!su || a < 1 || a > su.ayas) return -1; return su.first + a - 1; };
function ayahHTML(i, hl, clickable = true) {
  const a = Q.ayat[i]; let h = '';
  for (let k = 0; k < a[3]; k++) { const wi = a[2]+k, f = esc(W.w[wi][0]);
    h += (hl && hl.has(wi)) ? `<mark>${f}</mark> ` : clickable ? `<span class="w" data-word="${wi}">${f}</span> ` : f + ' '; }
  return `<div class="ayah">${h}<span class="num" data-ayah="${i}">﴿${n(a[1])}﴾</span></div>`;
}
let wordsByLemma, wordsByRoot, surahOf, uniqForms, rootByKey;
function prep() {
  wordsByLemma = new Map(); wordsByRoot = new Map();
  W.w.forEach((w, i) => { (wordsByLemma.get(w[1]) || wordsByLemma.set(w[1], []).get(w[1])).push(i);
    if (w[2] >= 0) (wordsByRoot.get(w[2]) || wordsByRoot.set(w[2], []).get(w[2])).push(i); });
  surahOf = new Int16Array(W.w.length); Q.ayat.forEach(a => { for (let k = 0; k < a[3]; k++) surahOf[a[2]+k] = a[0]; });
  W.a = new Int32Array(W.w.length); Q.ayat.forEach((a, i) => { for (let k = 0; k < a[3]; k++) W.a[a[2]+k] = i; });
  const fm = new Map(); W.w.forEach(w => { const k = strip(w[0]); fm.set(k, (fm.get(k) || 0) + 1); }); uniqForms = fm;
  rootByKey = new Map(); W.roots.forEach((r, i) => rootByKey.set(norm(r[0]), i));
}
const topicItem = (cat, name) => { const c = T.find(x => x.id === cat); if (!c) return null; const k = c.items.findIndex(x => x.n === name || x.n.startsWith(name)); return k < 0 ? null : { c, k, it: c.items[k] }; };
const itemAyat = it => it ? (it.a || (it.r ? it.r.flatMap(([s, e]) => { const o = []; for (let i = s; i <= e; i++) o.push(i); return o; }) : [])) : [];

/* رقم الإصدار: مصدر واحد تقرؤه الرئيسية والإعدادات وصفحة ما الجديد */
const MK_VERSION = window.MK_VERSION = '٥';
/* ================= navigation */
const NAV = LAB ? [
  ['المختبر', [['research','بحث جديد','i-flask'],['mine','أبحاثي','i-bookmark'],['prayer','مواقيت الصلاة','i-time'],['adhkar','أذكار الصباح والمساء','i-sun',1]]],
  ['أدوات التحقق', [['mushaf','القرآن الكريم','i-book'],['words','المعجم المفهرس','i-abc']]],
  ['التطبيق', [['guide','دليل المختبر','i-info'],['account','حسابي','i-user'],['settings','الإعدادات','i-gear'],['admin','لوحة الإدارة','i-shield']]],
] : [
  ['', [['home','الرئيسية','i-home']]],
  ['اقرأ وتدبّر', [['mushaf','القرآن الكريم','i-book'],['tafasir','التفاسير وأسباب النزول','i-book',1],['search','البحث بالمعنى','i-search'],['recite','التلاوة المتصلة','i-play',1],['ask','اسأل مشكاة','i-spark'],['topics','الموسوعة الموضوعية','i-grid'],['mawdui','التفسير الموضوعي','i-grid',1],['kids','ركن الأطفال','i-kids',1],['tawhid','التوحيد في القرآن','i-tawhid',1],['asma','أسماء الله الحسنى وصفاته','i-asma',1],['jannah','وصف الجنة في القرآن','i-jannah',1],['rusul','الأنبياء والمرسلون','i-rusul',1],['tawsiyat','توصيات القرآن','i-tawsiyat',1],['maadin','المعادن في القرآن','i-maadin',1],['maal','المال والتجارة','i-maal',1],['fiqhq','الفقه من القرآن','i-fiqhq',1],['amal','العمل في القرآن','i-amal',1],['taqwa','التقوى','i-taqwa',1],['mumin','صفات المؤمن في القرآن','i-mumin',1],['taamul','التعاملات في القرآن','i-taamul',1],['sabr','الصبر في القرآن','i-sabr',1],['bir','البر في القرآن','i-bir',1],['jud','الجود والعمل الخيري','i-jud',1],['firasa','الفراسة في القرآن','i-firasa',1],['zkq','الزكاة في القرآن','i-zkq',1],['krb','تفريج الكرب وإنظار المعسر','i-krb',1],['ttw','التطوع والتعاون على الخير','i-ttw',1],['itam','الإطعام وإكرام الضيف','i-itam',1],['waqf','الوقف والصدقة الجارية','i-waqf',1],['hwj','قضاء الحوائج والإصلاح','i-hwj',1],['kfl','كفالة اليتيم ورعاية الأرملة','i-kfl',1],['hayawan','الحيوانات والطير في القرآن','i-hayawan',1],['nikah','الزواج والطلاق في القرآن','i-nikah',1],['tifl','الأطفال وأحكامهم في القرآن','i-tifl',1],['qasasx','قصص القرآن المستفيضة','i-qasasx',1],['nabat','النبات في القرآن','i-nabat',1]], 'p1'],
  ['احفظ وتعبّد', [['adhkar','أذكار الصباح والمساء','i-sun'],['tasbih','التسبيح والمسبحة','i-tasbih',1],['duaa','أدعية القرآن','i-hands',1],['duaq','الدعاء في القرآن','i-hands',1],['adiya','أدعية المناسبات','i-adiya',1],['ibadat','فقه العبادات','i-manasik',1],['ruqya','الرقية الشرعية','i-ruqya',1],['hajj','الحج والعمرة','i-hajj',1],['arbain','الأحاديث الأربعون النووية','i-arbain',1],['hadithq','الأحاديث النبوية في القرآن','i-hadithq',1],['hijri','التقويم الهجري','i-cal',1],['khatma','خطة الختمة والأوسمة','i-check',1],['giveplan','خطة عطاء أسبوعية','i-giveplan',1],['hifz','الحفظ والتسميع','i-mic'],['wird','وردي وتقدّمي','i-time'],['saved','محفوظاتي','i-bookmark'],['prayer','مواقيت الصلاة','i-time']], 'p2'],
  ['ابحث وحقّق', [['research','مختبر الأبحاث','i-flask'],['ulum','علوم القرآن','i-ulum',1],['jamal','الصور الجمالية في القرآن','i-jamal',1],['amthal','أمثال القرآن','i-amthal',1],['naskh','الناسخ والمنسوخ ومتشابه الآيات','i-naskh',1],['words','المعجم المفهرس','i-abc'],['stats','الإحصاء العام','i-chart'],['taam','الفاكهة والطعام في القرآن','i-taam',1],['zakat','حاسبة الزكاة','i-calc',1],['mawarith','حاسبة المواريث','i-calc',1],['lafz','عدّاد الألفاظ','i-chart',1]], 'p3'],
  ['اكتشف وتأمّل', [['awwalin','أخبار الأولين والآخرين','i-scroll'],['hadarat','الحضارات المذكورة في القرآن','i-hadarat',1],['ijaz','الإعجاز العلمي','i-atom'],['map','أطلس القرآن','i-map'],['timeline','الخط الزمني','i-time'],['sira','السيرة النبوية من القرآن الكريم','i-sira',1],['graph','شبكة المعرفة','i-graph'],['nisaa','ركن المرأة','i-flower',1],['nsira','سير نساء القرآن','i-nsira',1],['rijal','ركن الرجل','i-user',1],['rsifat','صفات الرجال','i-rsifat',1],['usra','ركن الأسرة','i-family',1],['shifa','الأمراض والعلاج','i-heal',1],['tibb','الطب والشفاء','i-tibb',1],['wazifa','وظيفة الإنسان','i-wazifa',1]], 'p4'],
  ['التطبيق', [['guide','دليل التطبيق','i-info'],['whatsnew','ما الجديد','i-spark'],['about','المنهج والمصادر','i-info'],['account','حسابي','i-user'],['settings','الإعدادات','i-gear'],['admin','لوحة الإدارة','i-shield']]],
];
let isOwner = false;
function navHTML() {
  return NAV.map(([sec, items, pc]) => (sec ? `<div class="sec${pc ? ' ' + pc : ''}">${pc ? '<i class="dot"></i>' : ''}${sec}</div>` : '') + items.filter(([v]) => ((v !== 'admin' && v !== 'cms') || (IS_PWA ? isAdmin() : isOwner)) && (v !== 'account' || IS_PWA))
    .map(([v, l, ic, nw]) => `<a href="#${v}" data-v="${v}"><svg><use href="#${ic}"/></svg>${l}${nw ? '<span class="new">جديد</span>' : ''}</a>`).join('')).join('');
}
function drawNav() { $('#nav').innerHTML = navHTML(); }
/* مسارات مشكاة: كل قسم بوصفه ولونه ومساره، تُبنى منها الرئيسية وروابط «تابع الاستكشاف» */
const PATHS = [
  ['p1', 'اقرأ وتدبّر', 'النص الكريم ومعانيه: تلاوة، وبحث بالفكرة، وموضوعات مفهرسة.', [
    ['mushaf', 'i-book', 'القرآن الكريم', 'صفحات مصحف المدينة متصلة بخط مجمع الملك فهد، مع التفسير والمعاني لكل آية.', () => `${n(Q.surahs.length)} سورة`],
    ['recite', 'i-play', 'التلاوة المتصلة', 'استمع إلى المصحف متصلاً مع تظليل الآية الجارية، واختر القارئ والسرعة وتكرار الآية للحفظ.', () => ''],
    ['tafasir', 'i-book', 'التفاسير وأسباب النزول', 'ثمانية تفاسير لكل آية، وأسباب النزول مقتطفة من نصوص المفسرين مع نسبتها إلى كتبها، وبحث فيها.', () => `${n(TF.length)} كتب`],
    ['search', 'i-search', 'البحث بالمعنى', 'اكتب الفكرة بلغتك، فتظهر الآيات الأقرب إليها مرتبةً.', () => `${n(Q.ayat.length)} آية`],
    ['ask', 'i-spark', 'اسأل مشكاة', 'سؤالك يُجاب من الآيات وأقوال المفسرين والمداخل الموضوعية.', () => ''],
    ['topics', 'i-grid', 'الموسوعة الموضوعية', 'الأنبياء والأقوام والأماكن والأحكام، كل موضوع بآياته.', () => `${n(T.length)} فهرساً`],
    ['mawdui', 'i-grid', 'التفسير الموضوعي', 'فهرس موضوعات القرآن (التوحيد والأخلاق والقصص والأحكام) مربوطة بآياتها، مع التعمق بالرأي واللطائف من أمهات التفسير بألفاظها.', () => '٢٧ موضوعاً'],
    ['kids', 'i-kids', 'ركن الأطفال', 'قصص القرآن مصوّرة للأطفال، كل مشهد بآيته، مع أسئلة ونجوم وسور قصيرة للحفظ.', () => `${n(KIDS.length)} قصة`],
    ['tawhid', 'i-tawhid', 'التوحيد في القرآن الكريم', 'معنى التوحيد وأقسامه وبراهينه من آيات القرآن، ودعوة الرسل إليه، ونقيضه الشرك وثمراته، بالأحاديث الصحيحة وأقوال المفسرين.', () => `${n(TAWHID.nay)} آية`],
    ['asma', 'i-asma', 'أسماء الله الحسنى وصفاته', 'القائمة الكاملة للأسماء التسعة والتسعين بمعنى كل اسم ومواضعه في القرآن، والأسماء المركبة والمضافة والفروق بينها، وصفات الله العلى بآياتها وشرح المفسرين بلفظه.', () => `${n(99)} اسماً و${n(21)} صفة`],
    ['jannah', 'i-jannah', 'وصف الجنة وأنواعها في القرآن الكريم', 'أسماء الجنة ودرجاتها، وأنهارها وقصورها ونعيمها وأهلها، ورؤية الله ورضوانه، والطريق إليها، بالآيات والأحاديث الصحيحة وأقوال المفسرين.', () => `${n(JANNAH.nay)} آية`],
    ['maal', 'i-maal', 'المال والتجارة في القرآن الكريم', 'نظرة القرآن إلى المال قيمةً وسلوكاً: زينته وفتنته وكسبه وإنفاقه والاعتدال فيه والتحذير من الاكتناز، بآياتها ونقول المفسرين.', () => `${n(44)} موضعاً قرآنياً`],
    ['tawsiyat', 'i-tawsiyat', 'توصيات القرآن الكريم من كلام رب العالمين', 'الوصايا والأوامر والتوجيهات المباشرة من الله تعالى لعباده، مبوّبة بحسب موضوعها: الوصايا العشر ووصية لقمان والعقيدة والأسرة والأخلاق والمال والمجتمع، بآياتها ونقول المفسرين.', () => `${n(55)} توصية قرآنية`],
    ['rusul', 'i-rusul', 'الأنبياء والمرسلون في القرآن الكريم', 'الأنبياء الخمسة والعشرون المذكورون بأسمائهم بترتيبهم الزمني وأقوامهم، والنبي والرسول وأولو العزم، ومن ذُكروا بلا اسم، بآياتها بخط المصحف وأقوال المفسرين وأحاديث البخاري.', () => `${n(25)} نبياً`],
    ['fiqhq', 'i-fiqhq', 'الفقه من القرآن الكريم', 'آيات الأحكام مبوّبة على أبواب الفقه: الطهارة والصلاة والمعاملات والأسرة والمواريث والحدود والأطعمة، بآياتها بخط المصحف وأقوال السعدي والقرطبي وابن كثير بألفاظها، والخلاف كما قاله أصحابه.', () => `${n(43)} مسألة`],
    ['amal', 'i-amal', 'العمل في القرآن الكريم', 'منزلة العمل والكسب والسعي في الأرض: إتقانه وأمانته وحلاله، وقصص العمل عند الأنبياء، وأجر العامل، بآياتها بخط المصحف وأقوال المفسرين بألفاظها.', () => `${n(35)} محوراً`],
    ['taqwa', 'i-taqwa', 'التقوى في القرآن الكريم', 'معنى التقوى وحقيقتها وصفات المتقين وثمراتها وأسبابها، بآياتها بخط المصحف وأقوال المفسرين بألفاظها.', () => `${n(33)} محوراً`],
    ['mumin', 'i-mumin', 'صفات المؤمن في القرآن الكريم', 'الصفات التي وصف الله بها المؤمنين الصادقين: وجل القلب والتسليم، وخصال الفلاح، وصفات عباد الرحمن، وأخلاق المتقين والمحسنين، وأعمال القلب، وثمرات الإيمان، بآياتها بخط المصحف وأقوال المفسرين بألفاظها.', () => `${n(52)} محوراً`],
    ['taamul', 'i-taamul', 'التعاملات في القرآن الكريم', 'آداب التعامل بين الناس وأخلاقه: الصدق والوفاء بالعهد والشهادة والعدل والإصلاح والعفو وآداب الجوار والمجالس وحق المحتاج، بآياتها بخط المصحف وأقوال المفسرين بألفاظها.', () => `${n(26)} محوراً`],
    ['sabr', 'i-sabr', 'الصبر في القرآن الكريم', 'حقيقة الصبر وأنواعه: على الطاعة وعن المعصية وعلى البلاء، وصبر يعقوب وأيوب وإسماعيل وموسى وخاتم الرسل، وجزاء الصابرين، بآياتها بخط المصحف وأقوال المفسرين بألفاظها.', () => `${n(42)} محوراً`],
    ['bir', 'i-bir', 'البر في القرآن الكريم', 'معنى البر وصوره: الآية الجامعة في البقرة، وبر الوالدين، والبر بالأقارب واليتامى والمساكين، والتعاون على البر، والأبرار وجزاؤهم، بآياتها بخط المصحف وأقوال المفسرين بألفاظها.', () => `${n(26)} محوراً`],
    ['jud', 'i-jud', 'يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري', 'الجود والكرم والإنفاق والصدقة، ومساعدة المحتاج والمسكين، ورعاية اليتيم والأيامى، وآداب العطاء وثمرته وعاقبة البخل، بآياتها بخط المصحف وأقوال المفسرين وأحاديث البخاري ومسلم بألفاظها.', () => `${n(35)} محوراً`],
    ['firasa', 'i-firasa', 'الفراسة في القرآن الكريم', 'المتوسمون والسيما ولحن القول، وفراسة الأنبياء والصالحين كعزيز مصر وبنت صاحب مدين ويعقوب، والاستدلال بالقرائن وضوابط الفراسة، بآياتها بخط المصحف وأقوال المفسرين وأحاديث البخاري ومسلم بألفاظها.', () => `${n(23)} محوراً`],
    ['zkq', 'i-zkq', "الزكاة في القرآن الكريم: فرضها ومصارفها وأثرها", "آيات الزكاة في القرآن: اقترانها بالصلاة، وفرضها، ومصارفها الثمانية، وأثرها، والوعيد في منعها، مع التفسير والأحاديث الصحيحة.", () => `${n(21)} محوراً`],
    ['krb', 'i-krb', "الإنفاق في الأزمات وتفريج الكرب وإنظار المعسر في القرآن والسنة", "إنظار المعسر والتصدق عليه، وفك الرقاب والغارمون، والإنفاق وقت الشدة، والصبر عند الابتلاء، والتكافل وستر المسلم، بالآيات وأقوال المفسرين وأحاديث الصحيحين.", () => `${n(22)} محوراً`],
    ['ttw', 'i-ttw', "التطوع والعمل الجماعي والتعاون على الخير في القرآن والسنة", "التطوع بالخير والمسارعة إلى الخيرات والتعاون على البر والتقوى والأمة الداعية إلى الخير وعمارة المساجد، بآياتها بخط المصحف وأقوال المفسرين وأحاديث الصحيحين بألفاظها.", () => `${n(22)} محوراً`],
    ['itam', 'i-itam', "إطعام الطعام وإكرام الضيف في القرآن والسنة", "آيات إطعام المسكين واليتيم والأسير والحضّ على الطعام، وضيف إبراهيم وآداب الضيافة، وكفارات الإطعام والصيام والسحور، بآياتها بخط المصحف وأقوال المفسرين وأحاديث الصحيحين.", () => `${n(22)} محوراً`],
    ['waqf', 'i-waqf', "الوقف والصدقة الجارية: أثر الخير الباقي", "ما يبقى للإنسان بعد موته من الخير: الصدقة الجارية والعلم النافع والوقف في السنة وعمل الصحابة، بالآيات وأقوال المفسرين وأحاديث الصحيحين.", () => `${n(20)} محوراً`],
    ['hwj', 'i-hwj', "قضاء حوائج الناس والإصلاح بينهم في القرآن والسنة", "الإصلاح بين الناس والنجوى بالخير والأمر بالمعروف وإعانة المحتاج والشفاعة الحسنة والإحسان إلى الجار وابن السبيل، بآياتها وأقوال المفسرين وأحاديث البخاري ومسلم بألفاظها.", () => `${n(21)} محوراً`],
    ['kfl', 'i-kfl', "كفالة اليتيم ورعاية الأرملة والضعيف في القرآن والسنة", "آيات اليتيم والمستضعفين ومن فقد زوجها، مع أحاديث كفالة اليتيم والسعي على الأرملة والمسكين ورحمة الضعفاء.", () => `${n(22)} محوراً`],
    ['giveplan', 'i-giveplan', "خطة عطاء أسبوعية", "اقتراحات عملية للجود والعمل الخيري على أيام الأسبوع، كل اقتراح مرتبط بآيته أو حديثه، وعلّم ما أنجزتَه وتقدّمك محفوظ على جهازك.", () => `٧ أيام`],
    ['nsira', 'i-nsira', 'سِيَر نساء القرآن', 'سيرة كل امرأة ذكرها القرآن باسمها أو وصفها: مريم وآسية وأم موسى وبلقيس وغيرهن، بمواضعها بخط المصحف وأقوال المفسرين بألفاظها وما يُستفاد من سيرتها.', () => `${n(13)} سيرة`],
    ['hayawan', 'i-hayawan', 'الحيوانات والطير في القرآن الكريم', 'الهدهد والنملة والحوت والناقة والكلب والغراب والنحل والبعوضة والعنكبوت وغيرها: مواضع ذكرها بخط المصحف وأقوال المفسرين بألفاظها في وجه العبرة، مع الإنجليزية.', () => `${n(36)} كائناً`],
    ['nikah', 'i-nikah', 'الزواج والطلاق وأحكام الأسرة المسلمة', 'الخطبة والعقد، والمهر والمتعة، والمعاشرة والنشوز والشقاق، والفراق وما بعده، وبرّ الوالدين، بآياتها بخط المصحف وأقوال السعدي والقرطبي بألفاظها، والخلاف كما قاله أصحابه.', () => `${n(21)} مسألة`],
    ['tifl', 'i-tifl', 'الأطفال وأحكامهم في القرآن', 'النسب وحق اليتيم وحرمة النفس، والتربية ووصايا لقمان والدعاء بصلاح الذرية، والاستئذان والبلوغ والرشد، بآياتها بخط المصحف وأقوال السعدي والقرطبي بألفاظها، والخلاف كما قاله أصحابه.', () => `${n(13)} مسألة`],
    ['maadin', 'i-maadin', 'المعادن في القرآن الكريم', 'الحديد والنحاس والذهب والفضة واللؤلؤ والمرجان وما أخرجه الله من الأرض: كل موضع بآياته بخط المصحف وبنقول حرفية من التفسير والحديث ومعناها بالإنجليزية.', () => `${n(34)} موضعاً قرآنياً`],
    ['qasasx', 'i-qasasx', 'قصص القرآن المستفيضة والعبر', 'عشر قصص من الأنبياء والصالحين بمواضعها ودروسها، وثماني أمم سابقة بأسباب هلاكها وسنن الله فيها، بنقول حرفية من التفسير.', () => `${n(10)} قصص · ${n(8)} أمم`],
    ['nabat', 'i-nabat', 'النبات في القرآن الكريم', 'ما ذكره القرآن من نبات وشجر وزرع وثمر آيةً وعبرةً ودليلاً على قدرة الله وبعثه الموتى، بمواضعه بخط المصحف وأقوال المفسرين بلفظها.', () => `${n(10)} نباتات · ${n(8)} آيات · ${n(7)} أمثال`]]],
  ['p2', 'احفظ وتعبّد', 'رفيقك اليومي: حفظ بخطة مراجعة، وأذكار الصباح والمساء، ومواقيت الصلاة.', [
    ['hifz', 'i-mic', 'الحفظ والتسميع', 'إخفاء تدريجي، واختبار بالكتابة والصوت، وجدول مراجعة.', () => ''],
    ['wird', 'i-time', 'وردي وتقدّمي', 'علامة «توقفت هنا»، وهدف الصفحات اليومي وسلسلة القراءة، وملاحظاتك على الآيات، ونسخ احتياطي ومزامنة بين أجهزتك.', () => { const g = goalPages(); return g ? `${n(Math.min(todayPages().length, g))} من ${n(g)} صفحة اليوم` : ''; }],
    ['saved', 'i-bookmark', 'محفوظاتي', 'الآيات التي علّمتها ومقاطع حفظك في مكان واحد.', () => `${n(ST.bookmarks.length)} علامة`],
    ['prayer', 'i-time', 'مواقيت الصلاة', 'حسب بلدك ومذهبك، مع اتجاه القبلة والتاريخ الهجري.', () => ''],
    ['adhkar', 'i-sun', 'أذكار الصباح والمساء', 'تظهر في وقتها حسب مدينتك، بنصوص حصن المسلم وتخريجها، مع عدّاد لكل ذكر.', () => ''],
    ['tasbih', 'i-tasbih', "التسبيح والمسبحة الإلكترونية: أنواع التسبيح والذكر بنصوصها الصحيحة", "مسبحة إلكترونية تعمل دون اتصال، وأنواع التسبيح والذكر: بعد الصلاة، وسبحان الله وبحمده، والباقيات الصالحات، والاستغفار، والصلاة على النبي، مع الأحاديث بلفظها وآيات التسبيح بخط المصحف.", () => `${n(17)} ذكراً`],
    ['duaa', 'i-hands', 'أدعية القرآن', 'كل دعاء في القرآن بموضوعه ومن دعا به وسبب نزوله، وكيف تستعمله في يومك.', () => `${n(THEMES.duaa.groups.reduce((t, g) => t + g[1].length, 0))} دعاءً`],
    ['duaq', 'i-hands', 'الدعاء في القرآن الكريم', 'دعاء الأنبياء والصالحين بنصه الحرفي ومناسبته وما يُستفاد منه من أقوال المفسرين بألفاظها، مع آداب الدعاء وإجابته.', () => `${n(63)} محوراً`],
    ['adiya', 'i-adiya', 'أدعية القرآن والسنة بالمناسبة', 'أدعية الكرب والمرض والسفر والنوم والصلاة وليلة القدر وغيرها، بنص المصحف والأحاديث الصحيحة بتخريجها ودرجتها، وأقوال المفسرين.', () => `${n(13)} مناسبة`],
    ['ibadat', 'i-manasik', 'فقه العبادات: الصيام والزكاة', 'أحكام الصيام والزكاة خطوة بخطوة من الآيات والأحاديث الصحيحة وأقوال المفسرين، مع الخلاف المعتبر بين المذاهب.', () => `${n(6)} باباً`],
    ['arbain', 'i-arbain', 'الأحاديث الأربعون النووية', 'الأحاديث الأربعون النووية، كل حديث بتخريجه ودرجته وشرح موجز لمعناه.', () => `${n(40)} حديثاً`],
    ['hadithq', 'i-hadithq', 'الأحاديث النبوية وذكرها في القرآن الكريم', 'أحاديث صحيحة بنصها وتخريجها مرتبطة بآياتها: السنة في القرآن، والتفسير النبوي، وآيات تلاها النبي ﷺ، وفضل آيات وسور، ونزول الآيات، مع أقوال المفسرين.', () => `${n(50)} مادة`],
    ['ruqya', 'i-ruqya', 'الرقية الشرعية', 'الرقية الشرعية بأدلتها: تعريفها وأنواعها، وأنواع المعالجين ومعايير التمييز بينهم، وأسباب المس والسحر، وكيفية التحصن منهما، مع الأحاديث الصحيحة بتخريجها وأقوال العلماء بمصادرها.', () => `${n(RUQYA.h.length)} حديثاً`],
    ['hajj', 'i-hajj', 'الحج والعمرة', 'أصل الحج في الأمم السابقة، وآياته ومناسكه خطوةً خطوة من القرآن والسنة بأحاديثها المخرّجة، مع رسوم متحركة للطواف والسعي وأيام المناسك وفضل الحج والعمرة.', () => 'آيات وأحاديث ومناسك'],
    ['hijri', 'i-cal', 'التقويم الهجري', 'الأيام الفاضلة والأيام البيض وأيام لا يُصام فيها، مع المناسبات بأدلتها وتذكير بصيام الغد.', () => ''],
    ['khatma', 'i-check', 'خطة الختمة والأوسمة', 'قسّم ختمتك على الأيام، وتابع أوسمتك وأعمالك اليومية، مبنية على ما تقرؤه في المصحف.', () => '']]],
  ['p3', 'ابحث وحقّق', 'أدوات الباحث: أبحاث موثقة، ومعجم الألفاظ والجذور، والإحصاء.', [
    ['research', 'i-flask', 'مختبر الأبحاث', 'بحث كامل في أي موضوع من الآيات والتفاسير والصحاح، بمصادره.', () => ''],
    ['ulum', 'i-ulum', 'علوم القرآن', 'أبواب مسلسلة مفهرسة: النزول، والمكي والمدني، وأسباب النزول، والجمع، والقراءات، والرسم، والنسخ، والمحكم والمتشابه، والعام والخاص، والمطلق والمقيد، والمنطوق والمفهوم، والأمثال، والأقسام، والجدل، والقصص، والإعجاز، والتفسير، وآداب التلاوة، والمقدَّم والمؤخَّر، ومشكل القرآن، والوجوه والنظائر، والفضائل، والوقف والابتداء، وأسماء القرآن وسوره، والمناسبات، والاحتباك، وغريب القرآن، والفواصل، والإيجاز والإطناب، والالتفات، والكناية، والمجاز والاستعارة، والتشبيه، والتكرار، وإعراب القرآن، وأحكام التجويد، وفواتح السور، والمبهمات، والاستفهام، ومعاني الأدوات، والأمر والنهي، والخبر، والقصر.', () => `${n(ULUM.length)} ${ULUM.length > 10 ? 'باباً' : 'أبواب'}`],
    ['jamal', 'i-jamal', 'الصور الجمالية في القرآن الكريم', 'التشبيه والاستعارة ومشاهد الكون والقيامة وتصوير النفس، وذكر القرآن للجمال والزينة والصبر الجميل، بأقوال المفسرين بلفظها.', () => `${n(JAMAL.nay)} آية`],
    ['amthal', 'i-amthal', 'أمثال القرآن', 'الأمثال المضروبة في القرآن بآياتها ووجه التمثيل فيها وشرحها بنقول المفسرين، وما يفسّرها من الأمثال النبوية.', () => '38 مثلاً'],
    ['naskh', 'i-naskh', 'الناسخ والمنسوخ ومتشابه الآيات', 'حقيقة النسخ وأقسامه وأمثلته بأقوال المفسرين، ومتشابه ألفاظ الآيات مع إبراز مواضع الاختلاف.', () => `${n(9)} أحكام منسوخة`],
    ['words', 'i-abc', 'المعجم المفهرس', 'كل لفظ وجذر في المصحف بمواضعه وصيغه.', () => `${n(W.roots.length)} جذراً`],
    ['stats', 'i-chart', 'الإحصاء العام', 'السور والكلمات والحروف وأقسام الكلم بالأرقام الموثقة.', () => `${n(W.w.length)} كلمة`],
    ['taam', 'i-taam', 'الفاكهة والطعام في القرآن الكريم', 'التين والزيتون والنخل والعسل واللبن والمن والسلوى بآياتها، وأحكام الحلال والطيبات وآداب الطعام وترك الإسراف، بالأحاديث الصحيحة وأقوال المفسرين.', () => `${n(TAAM.k.length)} صنفاً`],
    ['zakat', 'i-calc', 'حاسبة الزكاة', 'نصاب الذهب والفضة والعروض والأنعام والزروع وزكاة الفطر بمقاديرها الشرعية.', () => ''],
    ['mawarith', 'i-calc', 'حاسبة المواريث', 'أنصبة الورثة بالكسور والمبلغ، مع الحجب والعَول والردّ، وأدلتها من سورة النساء.', () => ''],
    ['lafz', 'i-chart', 'عدّاد الألفاظ', 'كم مرة ورد أي جذر أو لفظ في القرآن، وتوزيعه على السور مكيّها ومدنيّها.', () => '']]],
  ['p4', 'اكتشف وتأمّل', 'رحلة في أخبار القرآن وآياته الكونية، على الخريطة والزمن.', [
    ['awwalin', 'i-scroll', 'أخبار الأولين والآخرين', 'قصص الأمم السابقة وأخبار الغيب الآتي، من الآيات.', () => ''],
    ['hadarat', 'i-hadarat', 'الحضارات المذكورة في القرآن الكريم', 'عاد وثمود وفرعون وسبأ وذو القرنين وغيرهم: مكانهم وزمنهم بحسب المفسرين، وعمرانهم وسبب زوالهم ودروسهم، بالآيات بخط المصحف وأقوال المفسرين بلفظها.', () => '١٤ حضارة'],
    ['ijaz', 'i-atom', 'الإعجاز العلمي في القرآن الكريم', 'آيات كونية وطبية وجيولوجية وفلكية بنصها بخط المصحف وأقوال المفسرين بألفاظها وما يقوله العلم اليوم، مع درجة كل ربط وحدوده ومراجعه.', () => `${n(28)} محوراً`],
    ['map', 'i-map', 'أطلس القرآن', 'خريطة بلا إنترنت للأماكن والأمم المذكورة ومسارات الأنبياء، مع وسم ما هو اجتهاد غير جازم.', () => ''],
    ['timeline', 'i-time', 'الخط الزمني', 'قصص الأنبياء والأقوام والحضارات على خط زمني تفاعلي، وأحداث السيرة بسنواتها.', () => ''],
    ['sira', 'i-sira', 'السيرة النبوية من القرآن الكريم', 'أحداث السيرة والغزوات من بدء الوحي إلى الوفاة، كل حدث بآياته وأحاديثه وأقوال المفسرين.', () => `${n(30)} حدثاً`],
    ['graph', 'i-graph', 'شبكة المعرفة', 'علاقات الأنبياء بأقوامهم وأماكنهم والسور.', () => ''],
    ['asnaf', 'i-asnaf', 'أقسام الناس في القرآن', 'المؤمنون والكافرون والمنافقون، والسابقون وأصحاب اليمين والشمال، والأبرار والفجار، والمتقون والمحسنون والمستضعفون وأهل الكتاب، بالآيات والأحاديث الصحيحة وأقوال المفسرين.', () => `${n(ASNAF.nay)} آية`],
    ['nisaa', 'i-flower', 'ركن المرأة في القرآن', 'النساء اللاتي ذكرهن القرآن وقصصهن، ومكانة المرأة وحقوقها وأحكامها وحمايتها، بآياتها.', () => ''],
    ['rijal', 'i-user', 'ركن الرجل في القرآن', 'رجال ذكرهم القرآن وقصصهم، وخصال الرجولة، ومسؤوليات الرجل وأحكامه، بآياتها.', () => ''],
    ['rsifat', 'i-rsifat', 'صفات الرجال في القرآن الكريم', 'الصفات التي وصف الله بها الرجال: صدق العهد والثبات والذكر والنصيحة والصدع بالحق ومسؤوليات الجماعة، بآياتها بخط المصحف وأقوال المفسرين بألفاظها.', () => `${n(23)} محوراً`],
    ['shifa', 'i-heal', 'الأمراض والعلاج في القرآن', 'أمراض القلوب والأبدان والشفاء، ورخص المريض وأحكامه، والوقاية وحفظ الصحة بآياتها.', () => ''],
    ['tibb', 'i-tibb', 'الطب والشفاء في القرآن الكريم', 'العسل والغذاء والصيام والصحة النفسية والطهارة والحمل والرضاعة في القرآن، بآياتها وأقوال المفسرين والأحاديث الصحيحة بألفاظها، مع تنبيه طبي صريح.', () => `${n(36)} موضعاً`],
    ['usra', 'i-family', 'ركن الأسرة في القرآن', 'الزواج، والوالدان والأبناء، والتربية في البيت، وقصص الأسر، وإصلاح ما بين الزوجين، وصلة الأرحام، بآياتها.', () => ''],
    ['wazifa', 'i-wazifa', 'وظيفة الإنسان في القرآن', 'لماذا خُلق الإنسان وما وظيفته: العبادة والخلافة وعمارة الأرض والأمانة، وختامها «يا ليتني قدّمت لحياتي».', () => `${n(WAZIFA.ch.length)} أبواب`]]],
];
const PATH_OF = {}; PATHS.forEach((p, gi) => p[3].forEach((x, i) => { PATH_OF[x[0]] = [gi, i]; }));
const secTotal = () => PATHS.reduce((t, g) => t + g[3].length, 0);
const finderHTML = (id) => `<form class="sfind" role="search"><svg><use href="#i-search"/></svg><input type="search" class="sf-in" id="${id}" placeholder="ابحث عن قسم بين ${n(secTotal())} قسماً" aria-label="ابحث عن قسم" autocomplete="off"><span class="sf-n muted small" aria-live="polite"></span></form>`;
const normAr = x => (x || '').replace(/[\u064B-\u065F\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').toLowerCase().trim();
/* باحث الأقسام: يرشّح بطاقات الرئيسية وفهرس الجوال وقائمة «المزيد» بالاسم والوصف */
function bindFinder(root) {
  const ins = [...root.querySelectorAll('.sf-in')]; if (!ins.length) return;
  root.querySelectorAll('form.sfind').forEach(f => f.addEventListener('submit', e => e.preventDefault()));
  const items = [...root.querySelectorAll('.mi-tile,.scard,.nav a,.jr-step')];
  items.forEach(a => { a._q = normAr(a.dataset.q || a.textContent); });
  const run = src => {
    const q = normAr(src.value); ins.forEach(i => { if (i !== src) i.value = src.value; });
    let hits = 0;
    items.forEach(a => { const ok = !q || a._q.includes(q); a.hidden = !ok; if (ok && q && a.matches('.mi-tile,.scard,.nav a')) hits++; });
    root.querySelectorAll('.mi-group,.path').forEach(g => { g.hidden = !!q && !g.querySelector('.mi-tile:not([hidden]),.scard:not([hidden])'); });
    root.querySelectorAll('.mi-group').forEach(g => g.classList.toggle('finding', !!q));
    root.querySelectorAll('.nav .sec').forEach(sc => { let nx = sc.nextElementSibling, any = false; while (nx && !nx.classList.contains('sec')) { if (!nx.hidden) any = true; nx = nx.nextElementSibling; } sc.hidden = !!q && !any; });
    root.querySelectorAll('.journeys').forEach(j => { j.hidden = !!q; });
    const perInput = !!root.querySelector('.mi-tile') && !!root.querySelector('.scard');
    ins.forEach(i => { const o = i.parentNode.querySelector('.sf-n'); if (o) o.textContent = q ? (hits ? `${n(perInput ? hits / 2 : hits)} نتيجة` : 'لا يوجد قسم بهذا الاسم') : ''; });
  };
  ins.forEach(i => { i.addEventListener('input', () => run(i)); i.addEventListener('keydown', e => { if (e.key === 'Enter') { const f = items.find(a => !a.hidden && a.matches('.mi-tile,.scard,.nav a') && a.offsetParent); if (f) { e.preventDefault(); if (root.id === 'sheet') closeDrawer(); location.hash = f.getAttribute('href'); } } }); });
}
/* رحلات مقترحة: مسارات مرتبة من أقسام قائمة فعلاً، تُرشد الزائر من أين يبدأ */
const JOURNEYS = [
  ['أول مرة في مشكاة؟', 'ابدأ بهذا الترتيب', ['mushaf', 'search', 'tafasir', 'adhkar', 'guide']],
  ['طالب علم', 'من الأصول إلى الأدلة', ['tafasir', 'ulum', 'naskh', 'amthal', 'words']],
  ['لبيتك وأسرتك', 'للكبار والصغار معاً', ['usra', 'nikah', 'tifl', 'kids', 'nisaa', 'nsira', 'rijal', 'duaa']],
  ['رحلة إيمانية', 'من التوحيد إلى الجنة', ['tawhid', 'asma', 'rusul', 'wazifa', 'amal', 'sabr', 'bir', 'jud', 'mumin', 'jannah']],
  ['العبادة والمناسبات', 'ما تحتاجه في يومك وسنتك', ['prayer', 'ibadat', 'fiqhq', 'hajj', 'hijri', 'adiya', 'duaq']],
];
function journeysHTML() {
  const info = {}; PATHS.forEach(g => g[3].forEach(x => { info[x[0]] = [x[1], x[2], g[0]]; }));
  info.guide = ['i-info', 'دليل التطبيق', 'p1'];
  return `<section class="journeys" aria-label="رحلات مقترحة"><div class="sec-head"><div><span class="eyebrow">من أين أبدأ؟</span><h2>رحلات مقترحة</h2></div></div><div class="jr-grid">${JOURNEYS.map(([t, d, ids]) => `<div class="jr"><b>${t}</b><small>${d}</small><ol>${ids.filter(v => info[v]).map(v => `<li><a class="jr-step ${info[v][2]}" href="#${v}" data-q="${esc(info[v][1])}"><svg><use href="#${info[v][0]}"/></svg>${info[v][1]}</a></li>`).join('')}</ol></div>`).join('')}</div></section>`;
}
const sCard = ([v, ic, t, d, meta], pc, big) => { let m = ''; try { m = meta(); } catch (e) {} return `<a class="scard ${pc}${big ? ' big' : ''}" href="#${v}" data-q="${esc(t + ' ' + d)}"><span class="sic"><svg><use href="#${ic}"/></svg></span><span class="stx"><b>${t}</b><span>${d}</span></span><span class="sft">${m ? `<em>${m}</em>` : '<em></em>'}<i aria-hidden="true">←</i></span></a>`; };
function nextPaths(v) {
  const at = PATH_OF[v]; if (!at || LAB) return '';
  const [gi, i] = at, g = PATHS[gi], ng = PATHS[(gi + 1) % PATHS.length];
  const same = g[3].filter((x, k) => k !== i).slice(0, 2).map(x => [x, g[0]]), other = [[ng[3][0], ng[0]]];
  return `<section class="nextpaths no-print"><div class="np-head"><span class="eyebrow">تابع الاستكشاف</span><a href="#home" class="np-all">كل الأقسام</a></div><div class="np-grid">${[...same, ...other].map(([x, pc]) => sCard(x, pc)).join('')}</div></section>`;
}
let curRoute = '';
const V = html => { $('#view').innerHTML = html + nextPaths(curRoute); };
/* ورد القراءة والمزامنة وما الجديد: وحدة تُحمَّل عند أول فتح من progress.js */
function progLoad(fn, ...a) {
  if (window.progressUI) return progressUI[fn](...a);
  if (!progLoad.s) { progLoad.s = document.createElement('script'); progLoad.s.src = 'progress.js'; document.head.appendChild(progLoad.s); }
  progLoad.s.addEventListener('load', () => progressUI[fn](...a), { once: true });
  progLoad.s.addEventListener('error', () => { progLoad.s.remove(); progLoad.s = null; V(`<p class="loading">تعذّر فتح هذا القسم، تحقق من الاتصال ثم أعد المحاولة.</p>`); }, { once: true });
}
const wird = () => { V(`<p class="loading">جارٍ التحميل…</p>`); progLoad('wird'); };
const whatsnew = () => { V(`<p class="loading">جارٍ التحميل…</p>`); progLoad('whatsnew'); };
/* أدوات المسلم (التقويم الهجري، الزكاة، المواريث، عدّاد الألفاظ، خطة الختمة): ملف tools.js يُحمَّل عند أول فتح ويعمل دون اتصال */
function toolsLoad(then) {
  if (window.MTOOLS) return then();
  if (!toolsLoad.s) { toolsLoad.s = document.createElement('script'); toolsLoad.s.src = 'tools.js'; document.head.appendChild(toolsLoad.s); }
  toolsLoad.s.addEventListener('load', then, { once: true });
  toolsLoad.s.addEventListener('error', () => { toolsLoad.s.remove(); toolsLoad.s = null; V(`<p class="loading">تعذّر فتح القسم، تحقق من الاتصال ثم أعد المحاولة.</p>`); }, { once: true });
}
const tool = k => () => { if (window.MTOOLS) return MTOOLS[k](); V(`<p class="loading">جارٍ فتح القسم…</p>`); toolsLoad(() => { if (curRoute === k) MTOOLS[k](); }); };
const views = { hijri: tool('hijri'), khatma: tool('khatma'), zakat: tool('zakat'), mawarith: tool('mawarith'), lafz: tool('lafz'), wird, whatsnew, recite, prayer: () => { prOff = 0; prayer(); }, adhkar, home: LAB ? research : home, mine: () => research(null, true), mushaf, stats, words, topics, search, ask, hifz, saved, map: atlas, timeline, graph, settings, about, admin, guide, account, awwalin, ijaz, research, kids, ulum, duaa, nisaa, rijal, shifa, usra, ruqya };
/* وحدات البيانات الكبيرة (mods/*.js): لا تُحمَّل إلا عند أول فتح للقسم، فيخفّ app.js ويبدأ التطبيق أسرع */
const MODS = {};
function needMod(key) {
  if (window[key.toUpperCase()]) return true;
  const h = location.hash;
  if (!MODS[key]) {
    const s = MODS[key] = document.createElement('script'); s.src = 'mods/' + key + '.js'; document.head.appendChild(s);
    s.addEventListener('error', () => { s.remove(); MODS[key] = null; if (location.hash === h) V(`<p class="loading">تعذّر فتح هذا القسم، تحقق من الاتصال ثم أعد المحاولة.</p>`); }, { once: true });
  }
  V(`<p class="loading">جارٍ فتح القسم…</p>`);
  MODS[key].addEventListener('load', () => { if (location.hash === h) route(); }, { once: true });
  return false;
}
function route() {
  const h = (location.hash || '#' + HOME).slice(1);
  let m, cur;
  curRoute = /^lafz\//.test(h) ? 'lafz' : /^(s|a|p|ps|pa)\d/.test(h) ? 'mushaf' : /^tf\d/.test(h) || h === 'tafasir' || h === 'tfbooks' ? 'tafasir' : /^hadarat-/.test(h) ? 'hadarat' : /^k-/.test(h) ? 'kids' : /^t-/.test(h) ? 'topics' : /^(root|lem)\d/.test(h) ? 'words' : h;
  if (/^lafz\//.test(h)) { cur = 'lafz'; views.lafz(); }
  else if (m = h.match(/^s(\d+)$/)) { cur = 'mushaf'; surah(+m[1]); }
  else if (m = h.match(/^a(\d+)-(\d+)$/)) { cur = 'mushaf'; surah(+m[1], +m[2]); }
  else if (m = h.match(/^p(\d+)$/)) { cur = 'mushaf'; mpOpen(+m[1]); }
  else if (m = h.match(/^ps(\d+)$/)) { cur = 'mushaf'; mpOpen(1, { surah: Math.max(1, Math.min(114, +m[1])) }); }
  else if (m = h.match(/^pa(\d+)$/)) { cur = 'mushaf'; mpOpen(1, { ayah: Math.min(6235, +m[1]) }); }
  else if (h === 'tfbooks') { cur = 'tafasir'; tafasirOpen2(-1, 0); }
  else if (m = h.match(/^tf(\d+)(?:-(\d+))?$/)) { cur = 'tafasir'; tafasirOpen2(Math.max(1, Math.min(114, +m[1])), +m[2] || 0); }
  else if (m = h.match(/^t-([a-z]+)$/)) { cur = 'topics'; topic(m[1]); }
  else if (!LAB && (m = h.match(/^k-([a-z]+)$/))) { cur = 'kids'; kids(m[1]); }
  else if (m = h.match(/^hadarat-([a-z]+)$/)) { cur = 'hadarat'; hadarat(m[1]); }
  else if (m = h.match(/^root(\d+)$/)) { cur = 'words'; rootView(+m[1]); }
  else if (m = h.match(/^lem(\d+)$/)) { cur = 'words'; lemmaView(+m[1]); }
  else if (m = h.match(/^hadithq-([a-z0-9_]+)$/)) { cur = 'hadithq'; views.hadithq(); }
  else { cur = views[h] ? h : HOME; if (LAB && cur === 'home') cur = 'research'; if (LAB && cur === 'about') cur = 'guide'; if (LAB && !['research', 'mine', 'prayer', 'adhkar', 'mushaf', 'words', 'guide', 'account', 'settings', 'admin'].includes(cur)) cur = 'research'; views[cur](); }
  setCur(cur); noteRecent(cur);
  if (!/^(a|p|ps|pa)\d/.test(h)) window.scrollTo(0, 0);
}
function setCur(v) { $$('#nav a,#tabbar a').forEach(a => { if (a.dataset.v === v) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, 2600); }
async function copyText(s) { try { await navigator.clipboard.writeText(s); toast('نُسخ النص'); } catch (e) { toast('تعذّر النسخ، حدّد النص يدوياً'); } }

/* ================= daily ayah */
let siteCfg = {};
/* آية اليوم: تُختار بحسب المناسبة الإسلامية في التاريخ الهجري (تقويم أم القرى) أو يوم الأسبوع، وإلا فمن قائمة مختارة،
   ومع كل آية سبب اختيارها ومصدره. الأحاديث المذكورة من الصحيحين أو السنن بدرجتها. */
const DAILY = [
  [2,255,'آية الكرسي، وهي أعظم آية في كتاب الله (صحيح مسلم، عن أُبيّ بن كعب).'],
  [2,286,'خاتمة سورة البقرة: «لا يكلف الله نفساً إلا وسعها»، و«من قرأ بالآيتين من آخر سورة البقرة في ليلة كفتاه» (البخاري ومسلم).'],
  [3,190,'آيات التفكر في خلق السماوات والأرض، قرأها النبي ﷺ حين قام من الليل (البخاري ومسلم، عن ابن عباس).'],
  [3,200,'الوصية بالصبر والمصابرة والمرابطة والتقوى طريقاً إلى الفلاح.'],
  [13,28,'طمأنينة القلوب بذكر الله.'],
  [14,7,'وعد الله بالزيادة لمن شكر نعمه.'],
  [16,97,'الحياة الطيبة جزاءُ العمل الصالح مع الإيمان، للرجال والنساء.'],
  [17,23,'برّ الوالدين مقروناً بتوحيد الله وعبادته.'],
  [18,10,'دعاء أصحاب الكهف: الرحمة والرشد من عند الله.'],
  [20,114,'«وقل ربِّ زدني علماً»: أمرٌ بطلب الزيادة من العلم والدعاء به.'],
  [21,87,'دعوة ذي النون، «لم يدعُ بها رجل مسلم في شيء قط إلا استجاب الله له» (الترمذي، وصححه الألباني).'],
  [24,35,'آية النور: «الله نور السماوات والأرض».'],
  [25,63,'من صفات عباد الرحمن: التواضع والحلم.'],
  [29,69,'وعد الله بالهداية لمن جاهد نفسه في سبيله.'],
  [31,17,'وصية لقمان لابنه: الصلاة، والأمر بالمعروف، والصبر.'],
  [33,41,'الأمر بذكر الله ذكراً كثيراً.'],
  [39,53,'من أرجى آيات القرآن: «لا تقنطوا من رحمة الله».'],
  [40,60,'«ادعوني أستجب لكم»: وعد الله بإجابة الدعاء.'],
  [49,13,'ميزان الكرامة عند الله: التقوى، لا النسب ولا اللون.'],
  [55,13,'«فبأي آلاء ربكما تكذبان»: تذكير متكرر بنعم الله.'],
  [57,4,'معيّة الله وعلمه بكل ما نعمل أينما كنا.'],
  [59,22,'من أسماء الله الحسنى في خاتمة سورة الحشر.'],
  [65,2,'«ومن يتق الله يجعل له مخرجاً»: وعد بالفرج لأهل التقوى.'],
  [67,1,'مطلع سورة الملك، «سورة من القرآن ثلاثون آية شفعت لرجل حتى غُفر له» (الترمذي وحسّنه).'],
  [94,5,'«فإن مع العسر يسراً»: بشارة بأن الفرج يصحب الشدة.'],
  [2,152,'«فاذكروني أذكركم»: فضل ذكر الله.'],
  [2,186,'قرب الله من عباده وإجابته دعاءهم.'],
  [3,8,'دعاء الراسخين في العلم بالثبات على الهداية.'],
  [3,139,'«ولا تهنوا ولا تحزنوا»: علوّ المؤمنين بإيمانهم.'],
  [4,58,'أداء الأمانات إلى أهلها والعدل في الحكم.'],
  [5,8,'العدل مع الناس ولو كان بيننا وبينهم خصومة.'],
  [6,162,'الإخلاص: الصلاة والنسك والحياة والممات كلها لله.'],
  [7,56,'«إن رحمت الله قريب من المحسنين».'],
  [9,51,'التوكل والرضا بما كتب الله.'],
  [10,62,'أولياء الله لا خوف عليهم ولا هم يحزنون.'],
  [11,88,'«وما توفيقي إلا بالله»: نسبة التوفيق إلى الله وحده.'],
  [12,87,'«ولا تيأسوا من روح الله»: الأمل في رحمة الله.'],
  [15,9,'تكفّل الله بحفظ القرآن.'],
  [16,128,'معيّة الله للمتقين والمحسنين.'],
  [17,9,'القرآن يهدي للتي هي أقوم.'],
  [18,46,'الباقيات الصالحات خير من زينة الدنيا.'],
  [19,96,'محبة يجعلها الرحمن للمؤمنين العاملين.'],
  [22,46,'العمى الحقيقي عمى القلوب لا الأبصار.'],
  [23,1,'«قد أفلح المؤمنون»: مطلع صفات أهل الفلاح.'],
  [28,77,'التوازن بين طلب الآخرة ونصيب الدنيا، مع الإحسان.'],
  [30,21,'المودة والرحمة بين الزوجين من آيات الله.'],
  [35,28,'«إنما يخشى الله من عباده العلماء»: العلم طريق الخشية.'],
  [41,34,'«ادفع بالتي هي أحسن»: مقابلة الإساءة بالإحسان.'],
  [42,30,'ما يصيب الإنسان بما كسبت يداه، والله يعفو عن كثير.'],
  [50,16,'قرب الله من الإنسان وعلمه بما توسوس به نفسه.'],
  [51,56,'الغاية من خلق الجن والإنس: عبادة الله.'],
  [58,11,'رفعة الذين آمنوا والذين أوتوا العلم درجات.'],
  [64,16,'«فاتقوا الله ما استطعتم»: التكليف على قدر الطاقة.'],
  [73,20,'«فاقرؤوا ما تيسّر من القرآن»: تيسير القراءة والقيام.'],
  [89,27,'خطاب النفس المطمئنة.'],
  [93,5,'«ولسوف يعطيك ربك فترضى»: بشارة للنبي ﷺ.'],
  [103,1,'سورة العصر، قال الإمام الشافعي: لو تدبّر الناس هذه السورة لوسعتهم (ذكره ابن كثير).']];
const HM = ['', 'المحرّم', 'صفر', 'ربيع الأول', 'ربيع الآخر', 'جمادى الأولى', 'جمادى الآخرة', 'رجب', 'شعبان', 'رمضان', 'شوال', 'ذو القعدة', 'ذو الحجة'];
function hijriParts(d) {
  try { const o = {}; new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d).forEach(x => o[x.type] = parseInt(x.value, 10)); return o.month ? { d: o.day, m: o.month, y: o.year } : null; } catch (e) { return null; }
}
/* المناسبة بحسب التاريخ الهجري ويوم الأسبوع: [عنوان, سورة, آية, سبب الاختيار] */
function dailyOccasion(h, wd, k) {
  const pick = a => a[k % a.length];
  if (h) {
    const { d, m } = h;
    if (m === 9) {
      if (d === 1) return ['أول أيام رمضان', 2, 185, 'بداية شهر رمضان، الشهر الذي أُنزل فيه القرآن، وفي الآية الأمر بصيامه.'];
      if (d === 17) return ['ذكرى غزوة بدر', 3, 123, 'السابع عشر من رمضان يوم غزوة بدر الكبرى سنة ٢ هـ على المشهور عند أهل السيرة، والآية تذكّر بنصر الله فيها.'];
      if (d === 20) return ['ذكرى فتح مكة', 110, 1, 'فُتحت مكة في رمضان سنة ٨ هـ (البخاري)، وأرّخه ابن إسحاق بالعشرين منه، وسورة النصر تبشّر بالفتح.'];
      if (d >= 21) return ['العشر الأواخر من رمضان', 97, 3, 'العشر الأواخر التي تُتحرّى فيها ليلة القدر، قال ﷺ: «تحرَّوا ليلة القدر في الوتر من العشر الأواخر من رمضان» (البخاري).'];
      const x = pick([[2, 183], [2, 184], [2, 185], [2, 186], [2, 187]]);
      return ['شهر رمضان', x[0], x[1], 'من آيات الصيام في سورة البقرة، نقرؤها في شهر رمضان المبارك.'];
    }
    if (m === 10 && d === 1) return ['عيد الفطر', 2, 185, 'يوم عيد الفطر، وفي الآية: «ولتكملوا العدة ولتكبروا الله على ما هداكم»، وهي أصل التكبير في العيد.'];
    if (m === 10 && d <= 8) return ['ست من شوال', 6, 160, 'أيام صيام الست من شوال، قال ﷺ: «من صام رمضان ثم أتبعه ستاً من شوال كان كصيام الدهر» (مسلم)، والحسنة بعشر أمثالها.'];
    if (m === 12) {
      if (d === 8) return ['يوم التروية', 2, 197, 'الثامن من ذي الحجة يوم التروية، يتوجه فيه الحجاج إلى منى، والآية في أحكام الحج وآدابه.'];
      if (d === 9) return ['يوم عرفة', 5, 3, 'يوم عرفة، وفيه نزلت هذه الآية على النبي ﷺ وهو قائم بعرفة في حجة الوداع (البخاري ومسلم، عن عمر بن الخطاب).'];
      if (d === 10) return ['عيد الأضحى', 108, 2, 'يوم النحر عيد الأضحى، والآية تأمر بالصلاة لله والنحر له.'];
      if (d <= 13 && d >= 11) return ['أيام التشريق', 2, 203, 'أيام التشريق هي «الأيام المعدودات» (ابن عباس، علّقه البخاري)، وقال ﷺ: «أيام التشريق أيام أكل وشرب وذكر لله» (مسلم).'];
      if (d <= 7) { const x = pick([[89, 2, 'أقسم الله بالليالي العشر، وهي عشر ذي الحجة عند جمهور المفسرين (ابن كثير).'], [22, 28, '«ويذكروا اسم الله في أيام معلومات»، والأيام المعلومات أيام العشر (ابن عباس، علّقه البخاري).'], [22, 27, 'آية الأذان بالحج، نقرؤها في أيام الحج.']]);
        return ['العشر الأوائل من ذي الحجة', x[0], x[1], x[2] + ' وقال ﷺ: «ما العمل في أيام أفضل منها في هذه» (البخاري).']; }
    }
    if (m === 1) {
      if (d === 1) return ['رأس السنة الهجرية', 9, 40, 'بداية سنة هجرية جديدة، والتقويم الهجري يبدأ بهجرة النبي ﷺ، والآية تذكر خروجه مع صاحبه في الغار.'];
      if (d === 9) return ['تاسوعاء', 10, 90, 'التاسع من المحرّم، قال ﷺ: «لئن بقيت إلى قابل لأصومنّ التاسع» (مسلم)، والآية في نجاة بني إسرائيل بعبور البحر.'];
      if (d === 10) return ['يوم عاشوراء', 26, 65, 'يوم عاشوراء نجّى الله فيه موسى وقومه، فصامه النبي ﷺ وأمر بصيامه (البخاري ومسلم).'];
      return ['شهر الله المحرّم', 9, 36, 'المحرّم أول الأشهر الحُرُم في العام الهجري، قال ﷺ: «أفضل الصيام بعد رمضان شهر الله المحرّم» (مسلم).'];
    }
    if (m === 3 && d === 12) return ['ربيع الأول', 21, 107, 'الثاني عشر من ربيع الأول هو المشهور عند كثير من أهل السيرة يوماً لمولد النبي ﷺ، والآية في بعثته رحمةً للعالمين.'];
    if (m === 3) { const x = pick([[33, 21], [68, 4], [9, 128], [3, 164], [48, 29]]); return ['شهر ربيع الأول', x[0], x[1], 'في ربيع الأول وُلد النبي ﷺ وفيه وصل إلى المدينة مهاجراً، فاخترنا آية في صفته ﷺ.']; }
    if (m === 7 && d === 27) return ['الإسراء والمعراج', 17, 1, 'يذكر كثير من الناس أن الإسراء والمعراج كان في ٢٧ رجب، وتاريخه مختلف فيه عند العلماء، والآية أول سورة الإسراء.'];
    if ((m === 7 && d === 1) || (m === 11 && d === 1)) return ['من الأشهر الحُرُم', 9, 36, 'بداية شهر ' + HM[m] + '، وهو من الأشهر الحُرُم الأربعة التي ذكرتها الآية.'];
    if (m === 8 && d >= 20) return ['استقبال رمضان', 2, 183, 'اقتراب شهر رمضان، والآية فاتحة آيات الصيام.'];
  }
  if (wd === 5) { const x = pick([[62, 9, 'يوم الجمعة، والآية تأمر بالسعي إلى ذكر الله عند النداء لصلاتها.'], [62, 10, 'يوم الجمعة، والآية في الانتشار في الأرض بعد الصلاة مع ذكر الله كثيراً.'], [18, 10, 'يوم الجمعة، ويُستحب فيه قراءة سورة الكهف لحديث أبي سعيد الخدري (الحاكم والبيهقي، وصححه الألباني).']]); return ['يوم الجمعة', x[0], x[1], x[2]]; }
  if (wd === 1) return ['يوم الاثنين', 96, 1, 'سُئل النبي ﷺ عن صوم الاثنين فقال: «ذاك يوم وُلدت فيه، ويوم بُعثت، أو أُنزل عليّ فيه» (مسلم)، و«اقرأ» أول ما نزل من القرآن.'];
  return null;
}
function dailyPick(date) {
  const now = date || new Date();
  if (siteCfg.featured) { const i = idxOf(siteCfg.featured.s, siteCfg.featured.a); if (i >= 0) return { i, tag: 'آية مختارة', why: siteCfg.featuredNote || '' , h: hijriParts(now) }; }
  const k = Math.floor((now.getTime() - now.getTimezoneOffset() * 6e4) / 864e5), h = hijriParts(now);
  const o = dailyOccasion(h, now.getDay(), k);
  if (o) { const i = idxOf(o[1], o[2]); if (i >= 0) return { i, tag: o[0], why: o[3], h, occ: true }; }
  const [s, a, w] = DAILY[k % DAILY.length]; return { i: idxOf(s, a), tag: 'آية اليوم', why: w, h };
}
function dailyIndex() { return dailyPick().i; }

/* ================= home */
/* بطاقة المصحف في أعلى الرئيسية: متابعة القراءة والانتقال إلى سورة أو جزء */
function mpHomeCard(last) {
  return `<section class="mphome" aria-label="المصحف الشريف"><div class="mh-pat" aria-hidden="true"></div>
    <div class="mh-head"><span class="mh-ic"><svg><use href="#i-book"/></svg></span><span><span class="eyebrow">مصحف المدينة النبوية · ٦٠٤ صفحات</span><h2>المصحف الشريف</h2></span></div>
    <p class="mh-lead">${last != null ? `توقفت عند <b>${esc(ref(last))}</b>` : 'اقرأ القرآن متصلاً صفحةً بعد صفحة، بخط مجمع الملك فهد ونصّه.'}</p>
    <div class="mh-go"><a class="btn mh-pri" href="${last != null ? `#pa${last}` : '#p1'}"><svg><use href="#i-book"/></svg>${last != null ? 'أكمل القراءة' : 'ابدأ القراءة'}</a>${last != null ? '<a class="btn mh-sec" href="#p1">من الفاتحة</a>' : '<a class="btn mh-sec" href="#mushaf">فهرس السور</a>'}</div>
    <div class="mh-sel"><select id="mhSur" aria-label="اختر سورة"><option value="">اختر سورة…</option>${Q.surahs.map(s => `<option value="${s.n}">${n(s.n)}. ${s.name}</option>`).join('')}</select>
    <select id="mhJuz" aria-label="اختر جزءاً"><option value="">اختر جزءاً…</option>${Array.from({ length: 30 }, (_, j) => `<option value="${j + 1}">الجزء ${n(j + 1)}</option>`).join('')}</select></div>
  </section>`;
}
function home() {
  const dp = dailyPick(), di = dp.i;
  const last = ST.last != null ? ST.last : null;
  const due = dueList();
  const hr = new Date().getHours(), greet = hr < 12 ? 'صباح الخير' : 'مساء الخير';
  const QUICK = ['الصبر على البلاء', 'بر الوالدين', 'التوكل على الله', 'الرزق', 'التوبة'];
  V(`<div class="stack home2">
  <div class="toprow">${mpHomeCard(last)}<div class="tr-side">${adhHomeCard()}${prHomeCard()}</div></div>
  <div class="hero2">
    <section class="daily stack tight"><div class="dl-top"><span class="eyebrow">${dp.occ ? 'آية اليوم' : esc(dp.tag)} · ${esc(ref(di))}</span>${dp.occ ? `<span class="dl-occ">${esc(dp.tag)}</span>` : ''}${dp.h ? `<span class="dl-hj">${n(dp.h.d)} ${HM[dp.h.m]} ${String(dp.h.y).replace(/\d/g, x => '٠١٢٣٤٥٦٧٨٩'[x])} هـ</span>` : ''}</div>
      ${ayahHTML(di, null, false)}
      ${dp.why ? `<p class="dl-why"><b>${siteCfg.featured ? 'تعليق' : 'سبب الاختيار'}:</b> ${esc(dp.why)}</p>` : ''}
      <div class="toolbar"><button class="btn" data-ayah="${di}">التفسير</button><button class="btn" data-card="${di}"><svg><use href="#i-image"/></svg>بطاقة للمشاركة</button><a class="btn" href="#a${Q.ayat[di][0]}-${Q.ayat[di][1]}">في سياقها</a></div>
    </section>
    <section class="welcome">
      <div class="wl-pat" aria-hidden="true"></div>
      <div class="wl-top"><span class="eyebrow">${greet}${SESSION ? ' · ' + esc(SESSION.name) : ''}</span>${adhChip()}</div>
      <h1>القرآن الكريم بين يديك: اقرأ، وابحث، وتدبّر</h1>
      <p class="lead">موسوعة واحدة تجمع المصحف وتفاسيره، والبحث بالمعنى، والحفظ، والأبحاث الموثقة، تعمل على جهازك دون إنترنت.</p>
      <form class="wl-search" id="homeQ" role="search"><svg><use href="#i-search"/></svg><input type="search" id="homeQi" placeholder="عمّ تبحث في القرآن؟ اكتب فكرة أو كلمة" aria-label="ابحث في القرآن"><button class="btn primary" type="submit">ابحث</button></form>
      <div class="wl-chips"><span class="muted small">جرّب:</span>${QUICK.map(q => `<button type="button" class="chip" data-hq="${esc(q)}">${esc(q)}</button>`).join('')}</div>
    </section>
    <section class="mindex" aria-label="أقسام مشكاة"><div class="mi-head"><b>أقسام مشكاة</b><span class="muted small">${n(secTotal())} قسماً في ${n(PATHS.length)} فئات</span></div>${finderHTML('sfM')}${recentHTML()}
      ${PATHS.map(([pc, t, , items]) => `<div class="mi-group ${pc}"><div class="mi-t"><i class="dot"></i>${t}<em>${n(items.length)}</em></div><div class="mi-grid">${items.map(([v, ic, tt, dd]) => `<a class="mi-tile" href="#${v}" data-q="${esc(tt + ' ' + dd)}"><svg><use href="#${ic}"/></svg><span>${tt}</span></a>`).join('')}</div>${items.length > 6 ? `<button type="button" class="mi-all" data-all aria-expanded="false">عرض كل أقسام الفئة (${n(items.length)})</button>` : ''}</div>`).join('')}
      <div class="mi-more"><a href="#stats">القرآن بالأرقام</a><a href="#guide">دليل التطبيق</a><a href="#about">المنهج والمصادر</a></div>
    </section>
  </div>
  <div class="today">
    <div class="mine3">
      ${last != null ? `<a class="mcard" href="#pa${last}"><svg><use href="#i-book"/></svg><span><small>أكمل القراءة</small><b>${esc(ref(last))}</b></span></a>` : `<a class="mcard" href="#p1"><svg><use href="#i-book"/></svg><span><small>ابدأ القراءة</small><b>افتح المصحف</b></span></a>`}
      <a class="mcard" href="#hifz"><svg><use href="#i-mic"/></svg><span><small>مراجعة اليوم</small><b>${n(due.length)} مقطع</b></span></a>
      <a class="mcard" href="#saved"><svg><use href="#i-bookmark"/></svg><span><small>علاماتك</small><b>${n(ST.bookmarks.length)} آية</b></span></a>
    </div>
    ${progHomeCard()}
    <div class="pill-row acct-row">${cloud ? '<span class="chip ok">تقدّمك محفوظ في حسابك ويتزامن بين أجهزتك</span>' : SESSION ? `<a class="chip ok" href="#account">حسابك: ${esc(SESSION.name)} · ${ROLE[SESSION.role]}</a>` : IS_PWA ? '<span class="chip">تقدّمك محفوظ على هذا الجهاز</span><a class="chip acc" href="#account">ادخل إلى حسابك</a>' : '<span class="chip">تقدّمك محفوظ على هذا الجهاز</span>'}${IS_PWA && !FILE_MODE && !isStandalone() ? '<button class="chip acc" id="homeInst">ثبّت مشكاة على جهازك</button>' : ''}</div>
  </div>
  ${journeysHTML()}
  <section class="paths">
    <div class="sec-head"><div><span class="eyebrow">مسارات مشكاة · ${n(secTotal())} قسماً</span><h2>اختر طريقك في الموسوعة</h2></div>${finderHTML('sfD')}<a class="btn" href="#guide">دليل التطبيق</a></div>
    ${PATHS.map(([pc, t, d, items], gi) => `<div class="path ${pc}"><div class="path-head"><span class="pnum">${n(gi + 1)}</span><div><h3>${t}</h3><span class="pcount">${n(items.length)} ${items.length > 10 ? 'قسماً' : 'أقسام'}</span><p>${d}</p></div></div><div class="path-grid">${items.map((x, i) => sCard(x, pc, i === 0)).join('')}</div></div>`).join('')}
  </section>
  <section class="numbers">
    <div class="sec-head"><div><span class="eyebrow">القرآن بالأرقام</span><h2>إحصاء موثق من نص المصحف</h2></div><a class="btn" href="#stats">الإحصاء الكامل</a></div>
    <div class="grid tiles">${[['سورة',Q.surahs.length],['آية',Q.ayat.length],['كلمة',W.w.length],['جذراً',W.roots.length],['كتب تفسير',TF.length]].map(([k,v]) => `<div class="tile"><b>${n(v)}</b><span>${k}</span></div>`).join('')}</div>
  </section>
  <section class="stack tight">
    <div class="sec-head"><div><span class="eyebrow">الموسوعة الموضوعية</span><h2>موضوعات مختارة</h2></div><a class="btn" href="#topics">كل الفهارس (${n(T.length)})</a></div>
    <div class="cat-rail">${T.slice(0, 10).map(c => `<a class="cat" href="#t-${c.id}"><span class="eyebrow">${n(c.items.length)} مدخلاً</span><h3>${c.title}</h3><p>${esc(c.intro)}</p></a>`).join('')}</div>
  </section>
  <footer class="hfoot">
    <div class="hf-brand"><img src="icons/icon-192.png" alt=""><span><b>مشكاة</b><small>موسوعة القرآن الذكية · مصحف المدينة النبوية، رواية حفص عن عاصم</small></span></div>
    <nav class="hf-links"><a href="#about">المنهج والمصادر</a><a href="#guide">دليل التطبيق</a><a href="#settings">الإعدادات</a>${IS_PWA ? '<a href="#account">حسابي</a>' : ''}</nav>
  </footer>
  </div>`);
  const go = q => { if (!q.trim()) return; window.scrollTo(0, 0); $('#qinput').value = q; history.replaceState(null, '', '#search'); curRoute = 'search'; setCur('search'); search(q); };
  $('#homeQ').onsubmit = e => { e.preventDefault(); go($('#homeQi').value); };
  $('#mhSur').onchange = e => { if (+e.target.value) location.hash = 'ps' + e.target.value; };
  $('#mhJuz').onchange = e => { const j = +e.target.value; if (j) location.hash = 'pa' + Q.ayat.findIndex(a => a[5] === j); };
  $$('[data-hq]').forEach(b => b.onclick = () => go(b.dataset.hq));
  bindFinder($('#view'));
  $$('.mi-all').forEach(b => b.onclick = () => { const g = b.closest('.mi-group'), o = g.classList.toggle('open'); b.setAttribute('aria-expanded', o); b.textContent = o ? 'إخفاء' : `عرض كل أقسام الفئة (${n(g.querySelectorAll('.mi-tile').length)})`; });
  const hi = $('#homeInst'); if (hi) hi.onclick = installApp;
}


/* ================= ركن الأطفال: قصص القرآن مصوّرة ومرتبطة بآياتها
   الحكاية مبسّطة من نص الآيات وتفسير الميسّر؛ الآيات تُعرض بنصها من المصحف، والرسوم أصلية لا تصوّر الأنبياء ولا الملائكة ولا أحداً من البشر. */
const KSV = (() => {
  const g = (x, y, s, b) => `<g transform="translate(${x} ${y}) scale(${s || 1})">${b}</g>`;
  const SKY = {
    day: ['#9fd3ff', '#e9f6ff'], dusk: ['#ffb877', '#ffe7c4'], night: ['#16204f', '#3a4a8f'], storm: ['#5d6987', '#a9b3c8'], cave: ['#2b2438', '#4a3f5c'], dawn: ['#c9b6ff', '#ffe2c6'], sea: ['#0e3a5c', '#1d5f86'],
  };
  const stars = (k, seed) => { let s = seed || 7, o = ''; for (let i = 0; i < k; i++) { s = (s * 9301 + 49297) % 233280; const x = 10 + (s % 300); s = (s * 9301 + 49297) % 233280; const y = 6 + (s % 70); o += `<circle cx="${x}" cy="${y}" r="${1 + (i % 3) * .5}" fill="#fff" opacity="${.55 + (i % 4) * .1}"/>`; } return o; };
  const E = {
    sun: (x, y, s) => g(x, y, s, `<circle r="20" fill="#ffd34d"/><circle r="27" fill="#ffd34d" opacity=".25"/>`),
    moon: (x, y, s) => g(x, y, s, `<path d="M8-16a18 18 0 1 0 0 32a14 14 0 1 1 0-32z" fill="#fff4c2"/>`),
    stars: (x, y, s, k) => stars(k || 18, x + y),
    star: (x, y, s) => g(x, y, s, `<path d="M0-9l2.6 5.6 6.1.7-4.5 4.2 1.2 6L0 4.5-5.4 7.5l1.2-6-4.5-4.2 6.1-.7z" fill="#ffe27a"/>`),
    cloud: (x, y, s) => g(x, y, s, `<g fill="#fff" opacity=".92"><ellipse cx="0" cy="0" rx="26" ry="12"/><ellipse cx="18" cy="-6" rx="16" ry="11"/><ellipse cx="-16" cy="-4" rx="13" ry="9"/></g>`),
    darkcloud: (x, y, s) => g(x, y, s, `<g fill="#4c5672"><ellipse cx="0" cy="0" rx="34" ry="14"/><ellipse cx="22" cy="-8" rx="20" ry="13"/><ellipse cx="-20" cy="-5" rx="16" ry="11"/></g>`),
    rain: () => Array.from({ length: 34 }, (_, i) => `<line x1="${(i * 37) % 320}" y1="${20 + (i * 13) % 60}" x2="${(i * 37) % 320 - 5}" y2="${34 + (i * 13) % 60}" stroke="#dfe8ff" stroke-width="1.4" opacity=".7"/>`).join(''),
    sea: (x, y) => `<path d="M0 ${y}q20-8 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0V180H0z" fill="#2e86c1"/><path d="M0 ${y + 14}q20-7 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0V180H0z" fill="#1f6fa5"/><path d="M0 ${y + 30}q20-6 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0V180H0z" fill="#185a88"/>`,
    bigwaves: (x, y) => `<path d="M0 ${y}q25-30 50 0t50 0 50 0 50 0 50 0 50 0 50 0V180H0z" fill="#2a74a8"/><path d="M0 ${y + 22}q25-24 50 0t50 0 50 0 50 0 50 0 50 0 50 0V180H0z" fill="#1c5a87"/>`,
    deep: (x, y) => `<rect x="0" y="${y}" width="320" height="${180 - y}" fill="#0b2f4d"/>` + Array.from({ length: 9 }, (_, i) => `<circle cx="${20 + i * 35}" cy="${y + 20 + (i % 3) * 30}" r="${2 + i % 3}" fill="#9fd3ff" opacity=".35"/>`).join(''),
    desert: (x, y) => `<path d="M0 ${y}q60-22 130-4t110-6 80 8V180H0z" fill="#e9c27a"/><path d="M0 ${y + 18}q80-18 160 0t160-4V180H0z" fill="#dcae5e"/>`,
    grass: (x, y) => `<path d="M0 ${y}q80-14 160 0t160 0V180H0z" fill="#7cc46b"/><path d="M0 ${y + 16}q80-10 160 0t160 0V180H0z" fill="#5fae55"/>`,
    hills: (x, y) => `<path d="M0 ${y}q50-40 100-10t110-20 110 18V180H0z" fill="#9bd38a"/><path d="M0 ${y + 20}q70-26 150-6t170-8V180H0z" fill="#74bb67"/>`,
    river: (x, y) => `<path d="M0 ${y}h320V180H0z" fill="#86c97a"/><path d="M0 ${y + 18}q80-10 160 0t160 0v34q-80 10-160 0t-160 0z" fill="#3c9bd6"/><path d="M0 ${y + 30}q80-8 160 0t160 0" stroke="#bfe6ff" stroke-width="2" fill="none" opacity=".7"/>`,
    floor: (x, y) => `<rect x="0" y="${y}" width="320" height="${180 - y}" fill="#c9a77a"/><path d="M0 ${y}h320" stroke="#a8875c" stroke-width="3"/>`,
    ark: (x, y, s) => g(x, y, s, `<path d="M-62 0h124l-18 26H-44z" fill="#8a5a2b"/><path d="M-62 0h124" stroke="#5e3b1a" stroke-width="4"/><path d="M-56 9h112M-50 18h100" stroke="#6e4520" stroke-width="2"/><rect x="-34" y="-26" width="68" height="26" rx="3" fill="#b07a40"/><path d="M-40-26h80l-40-18z" fill="#7b4a22"/><rect x="-24" y="-18" width="10" height="9" rx="2" fill="#ffe7a8"/><rect x="-5" y="-18" width="10" height="9" rx="2" fill="#ffe7a8"/><rect x="14" y="-18" width="10" height="9" rx="2" fill="#ffe7a8"/>`),
    boat: (x, y, s) => g(x, y, s, `<path d="M-36 0h72l-12 14h-48z" fill="#9b6a3a"/><path d="M0 0v-40" stroke="#5e3b1a" stroke-width="3"/><path d="M2-38l26 30H2z" fill="#f4efe2"/><path d="M-2-34l-20 26h20z" fill="#e4dccb"/>`),
    whale: (x, y, s) => g(x, y, s, `<path d="M-70 0c0-30 40-42 80-34s50 26 40 44c-10 18-60 22-90 12C-55 18-70 12-70 0z" fill="#4b6f9e"/><path d="M48 8c14-6 22-20 30-30-2 14-2 26 6 36-12-2-24-2-36-6z" fill="#3d5c86"/><path d="M-62 8c20 10 70 12 100 0" stroke="#9ab8dd" stroke-width="3" fill="none"/><circle cx="-44" cy="-8" r="4" fill="#fff"/><circle cx="-45" cy="-8" r="2" fill="#123"/><path d="M-20-34q4-14 0-22M-16-34q10-10 14-20" stroke="#bfe6ff" stroke-width="3" fill="none" stroke-linecap="round"/>`),
    fire: (x, y, s) => g(x, y, s, `<path d="M-40 0c-6-24 10-32 8-50 14 10 18 24 16 34 6-8 6-22 2-34 18 12 26 32 22 50z" fill="#ff7a2f"/><path d="M-26 0c-2-14 8-20 8-30 8 8 12 16 10 26 4-4 6-12 4-20 10 8 12 18 10 24z" fill="#ffc23d"/><path d="M-50 2h100" stroke="#6b3a1a" stroke-width="6" stroke-linecap="round"/>`),
    coolfire: (x, y, s) => g(x, y, s, `<path d="M-40 0c-6-24 10-32 8-50 14 10 18 24 16 34 6-8 6-22 2-34 18 12 26 32 22 50z" fill="#9ad8c6" opacity=".75"/><path d="M-50 2h100" stroke="#6b3a1a" stroke-width="6" stroke-linecap="round"/>` + [[-28, -16, '#ff8fb1'], [-8, -30, '#ffd34d'], [12, -14, '#fff'], [26, -26, '#ff8fb1'], [-18, -40, '#fff']].map(([a, b, c]) => `<g transform="translate(${a} ${b})"><circle r="3" fill="#ffd34d"/>${[0, 72, 144, 216, 288].map(r => `<ellipse rx="3" ry="5.5" cy="-6" fill="${c}" transform="rotate(${r})"/>`).join('')}</g>`).join('')),
    palm: (x, y, s) => g(x, y, s, `<path d="M0 0c2-24 0-46-4-64" stroke="#8a5a2b" stroke-width="6" fill="none"/><g fill="#3f9b4a"><path d="M-4-64c-20-6-34 2-40 12 14-8 26-8 40-12z"/><path d="M-4-64c18-8 34-2 40 8-14-6-26-6-40-8z"/><path d="M-4-64c-12-14-28-16-36-10 14 0 24 4 36 10z"/><path d="M-4-64c10-16 26-18 34-12-14 0-24 6-34 12z"/></g><circle cx="-6" cy="-60" r="3" fill="#a0522d"/><circle cx="0" cy="-58" r="3" fill="#a0522d"/>`),
    tree: (x, y, s) => g(x, y, s, `<rect x="-4" y="-30" width="8" height="30" fill="#8a5a2b"/><circle cy="-44" r="22" fill="#4caf50"/><circle cx="-14" cy="-36" r="14" fill="#43a047"/><circle cx="14" cy="-36" r="14" fill="#5cbf60"/>`),
    gourd: (x, y, s) => g(x, y, s, `<path d="M-50 0q20-30 50-24t50 24" stroke="#3f8a3a" stroke-width="4" fill="none"/>` + [[-40, -14], [-20, -26], [4, -30], [28, -22], [44, -10]].map(([a, b]) => `<path d="M${a} ${b}c-14-4-20-18-12-26 6 4 14 4 18 0 6 10 4 22-6 26z" fill="#5cbf60" stroke="#3f8a3a"/>`).join('') + `<ellipse cx="-8" cy="-6" rx="10" ry="7" fill="#f2b33d"/><ellipse cx="20" cy="-4" rx="8" ry="6" fill="#f2b33d"/>`),
    mountain: (x, y, s) => g(x, y, s, `<path d="M-80 0L-20-70 10-40 34-62 90 0z" fill="#7d8aa8"/><path d="M-20-70l-12 20 10-4 8 8 8-12zM34-62l-8 14 8-2 6 6 4-8z" fill="#f1f4fb"/>`),
    basket: (x, y, s) => g(x, y, s, `<path d="M-26-6h52l-6 16h-40z" fill="#c8964a"/><path d="M-24-2h48M-22 4h44" stroke="#9b6e2f" stroke-width="2"/><path d="M-20-6q20-16 40 0" fill="#f6e7c4"/><ellipse cx="0" cy="12" rx="34" ry="4" fill="#bfe6ff" opacity=".6"/>`),
    reeds: (x, y, s) => g(x, y, s, [-12, -4, 4, 12].map((a, i) => `<path d="M${a} 0q${i % 2 ? 4 : -4}-24 ${i % 2 ? 2 : -2}-${40 + i * 4}" stroke="#4f8f3a" stroke-width="3" fill="none"/><ellipse cx="${a + (i % 2 ? 2 : -2)}" cy="-${40 + i * 4}" rx="3" ry="8" fill="#8a5a2b"/>`).join('')),
    palace: (x, y, s) => g(x, y, s, `<rect x="-60" y="-50" width="120" height="50" fill="#e8d3a8"/><rect x="-70" y="-62" width="22" height="62" fill="#dcc391"/><rect x="48" y="-62" width="22" height="62" fill="#dcc391"/><path d="M-70-62h22l-11-14zM48-62h22l-11-14z" fill="#c4a06a"/><path d="M-16 0v-30a16 16 0 0 1 32 0V0z" fill="#8a6a3a"/>` + [-40, 28].map(a => `<rect x="${a}" y="-40" width="12" height="16" rx="6" fill="#8a6a3a"/>`).join('')),
    ant: (x, y, s) => g(x, y, s, `<g fill="#3b2a20"><ellipse cx="-9" cy="0" rx="6" ry="5"/><ellipse cx="0" cy="0" rx="4" ry="3.5"/><ellipse cx="8" cy="-1" rx="4.5" ry="4"/></g><g stroke="#3b2a20" stroke-width="1.3" fill="none"><path d="M-3 2l-5 7M0 3l0 8M3 2l5 7M-3-2l-5-6M3-2l5-6M10-4q4-6 8-6M10-4q6-4 9 0"/></g><circle cx="10" cy="-2" r="1" fill="#fff"/>`),
    anthill: (x, y, s) => g(x, y, s, `<path d="M-30 0q30-34 60 0z" fill="#b8865a"/><ellipse cx="0" cy="-8" rx="6" ry="4" fill="#5a3b22"/>`),
    bird: (x, y, s) => g(x, y, s, `<path d="M-12 0q6-8 12 0q6-8 12 0" stroke="#1b2559" stroke-width="2.4" fill="none" stroke-linecap="round"/>`),
    stonebird: (x, y, s) => g(x, y, s, `<path d="M-12 0q6-8 12 0q6-8 12 0" stroke="#3a2a1a" stroke-width="2.4" fill="none" stroke-linecap="round"/><circle cx="0" cy="6" r="2.5" fill="#8a6a4a"/>`),
    hoopoe: (x, y, s) => g(x, y, s, `<ellipse cx="0" cy="0" rx="18" ry="11" fill="#e3a35a"/><path d="M-4-6l-8-18M0-8l-2-20M4-7l6-18M8-5l12-14" stroke="#e3a35a" stroke-width="4" stroke-linecap="round"/><path d="M-4-6l-8-18M0-8l-2-20M4-7l6-18M8-5l12-14" stroke="#2b1d12" stroke-width="1.4" stroke-dasharray="3 9" stroke-dashoffset="-9"/><path d="M-2 2q-10 10-26 6 10-2 14-10z" fill="#2b1d12"/><path d="M-6 4h18" stroke="#fff" stroke-width="2" stroke-dasharray="3 3"/><circle cx="12" cy="-3" r="2" fill="#1b1b1b"/><path d="M16-2l16 4-16 1z" fill="#3b2a20"/><path d="M-2 10l-2 10M4 10l2 10" stroke="#3b2a20" stroke-width="2"/>`),
    letter: (x, y, s) => g(x, y, s, `<rect x="-22" y="-14" width="44" height="28" rx="3" fill="#fff8e6" stroke="#c9a15a"/><path d="M-22-14l22 16 22-16" stroke="#c9a15a" fill="none"/><circle cx="0" cy="6" r="5" fill="#c0392b"/>`),
    cave: (x, y, s) => g(x, y, s, `<path d="M-110 0q10-90 110-96t110 96z" fill="#8f7e6a"/><path d="M-110 0q10-90 110-96t110 96" stroke="#6f604f" stroke-width="4" fill="none"/><path d="M-44 0q2-56 44-58t44 58z" fill="#2a2018"/>`),
    dog: (x, y, s) => g(x, y, s, `<ellipse cx="0" cy="-8" rx="22" ry="9" fill="#c99a5b"/><circle cx="-24" cy="-12" r="8" fill="#c99a5b"/><path d="M-30-18l-4-10 8 6z" fill="#a8783e"/><path d="M-30-6h-16M-34-2h-14" stroke="#c99a5b" stroke-width="5" stroke-linecap="round"/><path d="M22-8q12-6 14 4" stroke="#c99a5b" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M-26-13h4" stroke="#3b2a20" stroke-width="1.6" stroke-linecap="round"/>`),
    coins: (x, y, s) => g(x, y, s, [[-8, 0], [6, -2], [0, -8]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="8" ry="4" fill="#cfd6e4" stroke="#8a93a8"/>`).join('')),
    elephant: (x, y, s) => g(x, y, s, `<ellipse cx="0" cy="-30" rx="40" ry="26" fill="#8d97a8"/><circle cx="-38" cy="-40" r="18" fill="#8d97a8"/><path d="M-52-36q-14 20-4 38" stroke="#8d97a8" stroke-width="9" fill="none" stroke-linecap="round"/><ellipse cx="-30" cy="-42" rx="9" ry="13" fill="#7a8496"/><circle cx="-44" cy="-44" r="2.2" fill="#1b1b1b"/><g fill="#8d97a8"><rect x="-30" y="-12" width="12" height="16" rx="3"/><rect x="-8" y="-12" width="12" height="16" rx="3"/><rect x="12" y="-12" width="12" height="16" rx="3"/><rect x="26" y="-14" width="10" height="16" rx="3"/></g><path d="M40-34q8 4 6 14" stroke="#7a8496" stroke-width="3" fill="none"/><path d="M-12-56h30l-6 12h-20z" fill="#b5462e"/>`),
    kaaba: (x, y, s) => g(x, y, s, `<rect x="-30" y="-46" width="60" height="46" fill="#1b1b1f"/><rect x="-30" y="-36" width="60" height="7" fill="#d4af37"/><rect x="10" y="-22" width="10" height="22" fill="#d4af37" opacity=".85"/>`),
    stones: (x, y, s) => g(x, y, s, [[-30, 0], [-10, -4], [8, 0], [26, -3], [0, 6], [-20, 8], [18, 8]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="6" ry="4" fill="#8a6a4a"/>`).join('')),
    straw: (x, y, s) => g(x, y, s, Array.from({ length: 16 }, (_, i) => `<path d="M${-60 + i * 8} 0l${(i % 3) * 4 - 4}-10" stroke="#c9a15a" stroke-width="2"/>`).join('')),
    well: (x, y, s) => g(x, y, s, `<ellipse cx="0" cy="0" rx="34" ry="10" fill="#3a2a1a"/><path d="M-34 0v-18h68V0" fill="#a68a64"/><ellipse cx="0" cy="-18" rx="34" ry="10" fill="#8e7454"/><ellipse cx="0" cy="-18" rx="24" ry="6" fill="#1c140c"/><path d="M-30-18v-30M30-18v-30M-34-48h68" stroke="#6e4520" stroke-width="4"/><path d="M0-48v26" stroke="#c9a15a" stroke-width="2"/><rect x="-5" y="-26" width="10" height="8" fill="#8a5a2b"/>`),
    caravan: (x, y, s) => g(x, y, s, `<path d="M-30 0v-14h-6l2-10q10-8 20-4l6 10h24q4-14 16-12 6 4 4 14l4 16" stroke="#9b6e2f" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M-16-24q16-14 30 0z" fill="#b5462e"/>`),
    camel: (x, y, s) => g(x, y, s, `<path d="M-30 0v-26M-18 0v-24M14 0v-24M26 0v-26" stroke="#c48f4a" stroke-width="6" stroke-linecap="round"/><path d="M-34-26q0-14 16-18 10-18 24-4 14-12 22 4l10 4q8-14 8-28l8-2q6 10 0 14l-4 18q-10 14-24 14h-50q-10 0-10-2z" fill="#d9a35c"/><circle cx="40" cy="-62" r="1.8" fill="#1b1b1b"/>`),
    calf: (x, y, s) => g(x, y, s, `<ellipse cx="0" cy="-14" rx="14" ry="9" fill="#e7c08a"/><circle cx="-14" cy="-20" r="6" fill="#e7c08a"/><path d="M-8 -6v8M8-6v8" stroke="#e7c08a" stroke-width="4"/>`),
    storehouse: (x, y, s) => g(x, y, s, `<rect x="-60" y="-40" width="120" height="40" fill="#e3c894"/><path d="M-66-40h132L0-66z" fill="#b8864a"/><rect x="-12" y="-26" width="24" height="26" fill="#8a5a2b"/>` + [-44, -30, 30, 44].map(a => `<ellipse cx="${a}" cy="-8" rx="7" ry="9" fill="#d9b06a" stroke="#a87d3c"/>`).join('') + `<g fill="#e8b84a">${[-50, -40, 40, 50].map((a, i) => `<path d="M${a} 0v-${14 + i % 2 * 4}" stroke="#c9a15a" stroke-width="2"/>`).join('')}</g>`),
    wheat: (x, y, s) => g(x, y, s, [-10, 0, 10].map(a => `<path d="M${a} 0v-30" stroke="#c9a15a" stroke-width="2"/>${[0, 1, 2, 3].map(k => `<ellipse cx="${a + (k % 2 ? 3 : -3)}" cy="${-28 + k * 5}" rx="2.5" ry="4" fill="#e8b84a"/>`).join('')}`).join('')),
    statues: (x, y, s) => g(x, y, s, [[-50, 30], [-24, 38], [6, 54], [36, 36], [60, 28]].map(([a, h]) => `<rect x="${a - 9}" y="-${h}" width="18" height="${h}" rx="3" fill="#a5a9b4"/><rect x="${a - 12}" y="-6" width="24" height="6" fill="#868b98"/>`).join('')),
    broken: (x, y, s) => g(x, y, s, `<rect x="-60" y="-14" width="18" height="14" rx="2" fill="#a5a9b4"/><path d="M-36 0l6-10 10 4 2 6z" fill="#a5a9b4"/><rect x="-6" y="-54" width="22" height="54" rx="3" fill="#a5a9b4"/><rect x="-10" y="-6" width="30" height="6" fill="#868b98"/><path d="M30 0l8-12 14 6-2 6zM50 0l4-8 8 2 2 6z" fill="#a5a9b4"/><path d="M8-58l14-14" stroke="#6e4520" stroke-width="4" stroke-linecap="round"/><path d="M18-74l12 8-6 6-10-6z" fill="#7d8aa8"/>`),
    scale: (x, y, s) => g(x, y, s, `<path d="M0 0v-46M-30-40h60" stroke="#8a6a3a" stroke-width="3"/><path d="M-30-40l-10 20h20zM30-40l-10 20h20z" fill="none" stroke="#8a6a3a" stroke-width="2"/><path d="M-40-20h20M20-20h20" stroke="#8a6a3a" stroke-width="3"/><circle cx="-30" cy="-23" r="2" fill="#b5462e"/><rect x="-12" y="-2" width="24" height="4" fill="#8a6a3a"/>`),
    path: (x, y) => `<path d="M140 180q20-40 20-70t-6-30" stroke="#e8d9b5" stroke-width="22" fill="none" opacity=".85"/>`,
    lamp: (x, y, s) => g(x, y, s, `<path d="M0-40v14" stroke="#c9a15a" stroke-width="2"/><path d="M-12-26h24l-4 18h-16z" fill="#f2c94c" opacity=".9"/><circle cy="-14" r="18" fill="#ffd34d" opacity=".25"/>`),
    heart: (x, y, s) => g(x, y, s, `<path d="M0 10C-24-6-18-26-6-24c4 0 6 4 6 6 0-2 2-6 6-6 12-2 18 18-6 34z" fill="#ff6f8f"/>`),
    rock: (x, y, s) => g(x, y, s, `<path d="M-40 0q4-30 34-34 30 0 46 34z" fill="#a08c74"/><path d="M-6-34q8 14 2 34" stroke="#7e6c56" stroke-width="2" fill="none"/>`),
    crow: (x, y, s) => g(x, y, s, `<ellipse cx="0" cy="-10" rx="15" ry="8" fill="#23232b"/><circle cx="-14" cy="-16" r="6" fill="#23232b"/><path d="M-20-16l-9 3 9 2z" fill="#4a4a56"/><path d="M13-10l16 5-16 3z" fill="#23232b"/><path d="M-4-2v7M4-2v7" stroke="#4a4a56" stroke-width="2"/><circle cx="-15" cy="-17" r="1.3" fill="#fff"/>`),
    mound: (x, y, s) => g(x, y, s, `<path d="M-30 0q30-28 60 0z" fill="#9a7650"/><path d="M-30 0q30-12 60 0" stroke="#7b5c3b" stroke-width="2" fill="none"/>`),
    vines: (x, y, s) => g(x, y, s, `<path d="M-54 0v-38M54 0v-38" stroke="#8a5a2b" stroke-width="4"/><path d="M-58-38q28 16 58 0t58 0" stroke="#3f8a3a" stroke-width="5" fill="none"/>` + [[-36, -30], [-10, -26], [16, -30], [40, -26]].map(([a, b]) => `<g fill="#7d3c98"><circle cx="${a}" cy="${b}" r="5"/><circle cx="${a - 6}" cy="${b + 8}" r="5"/><circle cx="${a + 6}" cy="${b + 8}" r="5"/><circle cx="${a}" cy="${b + 15}" r="5"/></g>`).join('')),
    spring: (x, y, s) => g(x, y, s, `<ellipse cx="0" cy="0" rx="40" ry="9" fill="#5cb3e6"/><ellipse cx="0" cy="-1" rx="28" ry="5" fill="#9fd8f5"/><path d="M0-2q-12-28 0-44q12 16 0 44z" fill="#7cc6ee" opacity=".9"/><circle cx="-16" cy="-14" r="3" fill="#bfe6fa"/><circle cx="16" cy="-20" r="3" fill="#bfe6fa"/>`),
    deadtree: (x, y, s) => g(x, y, s, `<path d="M0 0v-46M0-24l-16-16M0-34l14-14M0-14l12-8" stroke="#6b5a4a" stroke-width="5" fill="none" stroke-linecap="round"/>`),
    wall: (x, y, s) => g(x, y, s, `<rect x="-64" y="-90" width="128" height="90" fill="#7b8494"/>` + [0, 1, 2, 3, 4].map(i => `<path d="M-64-${i * 18}h128" stroke="#5b6475" stroke-width="2"/>`).join('') + [0, 1, 2, 3, 4].map(i => [-40, -8, 24, 52].map(a => `<path d="M${a + (i % 2 ? 0 : 14)}-${i * 18}v-18" stroke="#5b6475" stroke-width="2"/>`).join('')).join('')),
    ironbars: (x, y, s) => g(x, y, s, [0, 1, 2].map(i => `<rect x="${-34 + i * 6}" y="${-i * 10 - 10}" width="${68 - i * 12}" height="9" rx="2" fill="#98a2b3" stroke="#6b7586"/>`).join('')),
    cow: (x, y, s) => g(x, y, s, `<ellipse cx="0" cy="-28" rx="36" ry="19" fill="#e8b84a"/><circle cx="-38" cy="-36" r="12" fill="#e8b84a"/><path d="M-44-46l-4-10M-32-46l2-10" stroke="#a8761f" stroke-width="3" stroke-linecap="round"/><g fill="#e8b84a"><rect x="-24" y="-14" width="9" height="16" rx="3"/><rect x="14" y="-14" width="9" height="16" rx="3"/></g><path d="M36-34q10 4 8 18" stroke="#a8761f" stroke-width="3" fill="none"/><circle cx="-42" cy="-38" r="1.8" fill="#2b1b0b"/>`),
    dates: (x, y, s) => g(x, y, s, [[-8, 0], [4, 6], [-2, 14], [10, 16], [-12, 12]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx="4" ry="6" fill="#a2522a"/>`).join('')),
    garden: (x, y, s) => g(x, y, s, `<path d="M-60 0h120" stroke="#8a5a2b" stroke-width="4"/>` + [-44, -22, 0, 22, 44].map(a => `<circle cx="${a}" cy="-14" r="13" fill="#4caf50"/><circle cx="${a - 4}" cy="-18" r="3" fill="#e5533d"/><circle cx="${a + 5}" cy="-10" r="3" fill="#e5533d"/>`).join('')),
    burnt: (x, y, s) => g(x, y, s, `<path d="M-60 0h120" stroke="#3a3128" stroke-width="4"/>` + [-44, -22, 0, 22, 44].map(a => `<path d="M${a} 0v-18M${a}-8l-8-8M${a}-10l8-8" stroke="#2b2520" stroke-width="3" fill="none" stroke-linecap="round"/>`).join('')),
  };
  return spec => {
    const [sky, ground, gy = 130, ...items] = spec; const [c1, c2] = SKY[sky] || SKY.day; const id = 'k' + Math.random().toString(36).slice(2, 8);
    let s = `<svg class="ksv" viewBox="0 0 320 180" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="320" height="180" fill="url(#${id})"/>`;
    if (sky === 'night' || sky === 'cave') s += stars(22, 3);
    if (sky === 'storm') s += E.rain();
    const back = items.filter(it => ['sun', 'moon', 'cloud', 'darkcloud', 'mountain', 'stars', 'star', 'bird', 'stonebird', 'palace', 'kaaba', 'palm', 'tree'].includes(it[0]) && it[4] !== 'front');
    const front = items.filter(it => !back.includes(it));
    back.forEach(([k, x, y, sc, a]) => { s += E[k](x, y, sc, a); });
    if (ground && E[ground]) s += E[ground](0, gy);
    front.forEach(([k, x, y, sc, a]) => { s += E[k](x, y, sc, a); });
    return s + '</svg>';
  };
})();

/* القصص: كل مشهد بآيته (سورة، آية[، آية النهاية]) ورسمه. السرد مبسّط للأطفال من الآيات وتفسير الميسّر */
const KIDS = [
  { id: 'nuh', t: 'سفينة نوح', age: '٥+', c: '#2e86c1', cover: ['storm', 'bigwaves', 120, ['darkcloud', 80, 30], ['darkcloud', 240, 40], ['ark', 160, 112, 1.1]],
    scenes: [
      ['دعا نوحٌ عليه السلام قومَه إلى عبادة الله وحده زمناً طويلاً جداً: ألف سنة إلا خمسين عاماً، وكان صبوراً لا يملّ.', [29, 14], ['dusk', 'grass', 140, ['sun', 260, 60], ['palm', 40, 150, .9], ['tree', 280, 150, .8], ['heart', 160, 90, 1.4]]],
      ['أمره الله أن يصنع سفينة كبيرة، فكان قومه يمرّون به ويسخرون منه، وهو يعمل بثقة ويقين.', [11, 37, 38], ['day', 'desert', 140, ['sun', 50, 40], ['cloud', 230, 40], ['ark', 170, 128, 1.2]]],
      ['ولما جاء أمر الله، حمل في السفينة من كل نوع من الحيوانات زوجين اثنين، ومعه المؤمنون، وقال: باسم الله مجراها ومرساها.', [11, 40, 41], ['dusk', 'grass', 145, ['darkcloud', 70, 40], ['ark', 180, 130, 1.1], ['camel', 60, 165, .45], ['elephant', 280, 168, .4], ['bird', 120, 60, 1], ['bird', 150, 50, .8]]],
      ['جاء الطوفان، فجرت السفينة بمن فيها في موج كالجبال، والله يحفظهم.', [11, 42], ['storm', 'bigwaves', 118, ['darkcloud', 60, 30], ['darkcloud', 200, 26], ['darkcloud', 300, 44], ['ark', 150, 104, 1]]],
      ['ثم أمر الله الأرض أن تبلع ماءها، والسماء أن تتوقف، ورست السفينة على جبل الجوديّ بسلام.', [11, 44], ['dawn', 'sea', 150, ['mountain', 170, 150, 1.2], ['ark', 170, 96, .7], ['sun', 280, 50], ['bird', 70, 60, 1]]],
    ],
    learn: ['الصبر على فعل الخير مهما طال الوقت.', 'نطيع أمر الله ولو سخر منا الناس.', 'النجاة مع الإيمان والعمل الصالح.'],
    quiz: [['كم سنة لبث نوح يدعو قومه؟', ['تسعمائة وخمسين سنة', 'مائة سنة', 'عشر سنوات'], 0], ['أين رست السفينة؟', ['على جبل الجودي', 'على شاطئ البحر', 'في الصحراء'], 0], ['ماذا حمل نوح في السفينة؟', ['من كل زوجين اثنين والمؤمنين', 'الذهب والفضة', 'لا شيء'], 0]],
    mem: [11, 41] },
  { id: 'ibrahim', t: 'إبراهيم والأصنام', age: '٦+', c: '#e67e22', cover: ['dusk', 'floor', 140, ['coolfire', 160, 138, 1.4]],
    scenes: [
      ['كان قوم إبراهيم عليه السلام يعبدون تماثيل صنعوها بأيديهم، فسألهم: ما هذه التماثيل التي أنتم لها عاكفون؟', [21, 52], ['day', 'floor', 140, ['statues', 160, 140, 1.2]]],
      ['فلما خرجوا، كسّر الأصنام كلها إلا كبيرها، ليفكّروا ويرجعوا إلى الحق.', [21, 58], ['day', 'floor', 140, ['broken', 160, 140, 1.2]]],
      ['سألوه: أأنت فعلت هذا؟ قال: بل فعله كبيرهم، فاسألوهم إن كانوا ينطقون. فعرفوا في أنفسهم أن الأصنام لا تنفع ولا تتكلم.', [21, 62, 63], ['day', 'floor', 140, ['statues', 160, 140, 1], ['letter', 270, 60, .9]]],
      ['غضبوا وألقوه في نار عظيمة، فقال الله: يا نار كوني برداً وسلاماً على إبراهيم. فخرج منها سالماً.', [21, 68, 69], ['night', 'floor', 145, ['moon', 260, 40], ['coolfire', 160, 140, 1.5]]],
    ],
    learn: ['الله وحده يستحق العبادة.', 'نستعمل عقولنا ونسأل ونفكّر.', 'من توكّل على الله حفظه.'],
    quiz: [['ماذا قال الله للنار؟', ['كوني برداً وسلاماً', 'اشتعلي أكثر', 'انطفئي غداً'], 0], ['أيّ صنم تركه إبراهيم؟', ['كبيرهم', 'أصغرهم', 'لم يترك شيئاً'], 0], ['لماذا كسر الأصنام؟', ['ليفكّر قومه أنها لا تنفع', 'ليلعب', 'ليأخذها'], 0]],
    mem: [21, 69] },
  { id: 'yunus', t: 'يونس في بطن الحوت', age: '٥+', c: '#1abc9c', cover: ['sea', 'deep', 60, ['whale', 160, 110, 1.2]],
    scenes: [
      ['يونس عليه السلام رسول من الله. خرج من بلده غاضباً من قومه، وركب سفينة مملوءة بالناس.', [37, 139, 140], ['day', 'sea', 130, ['sun', 270, 40], ['cloud', 80, 40], ['boat', 160, 128, 1.3]]],
      ['اضطربت السفينة، فاقترعوا فوقعت القرعة عليه، فألقي في البحر فابتلعه حوت عظيم.', [37, 141, 142], ['storm', 'bigwaves', 120, ['darkcloud', 90, 30], ['boat', 230, 110, .8], ['whale', 120, 150, .9]]],
      ['في ظلمات الليل والبحر وبطن الحوت نادى: لا إله إلا أنت سبحانك إني كنت من الظالمين.', [21, 87], ['night', 'deep', 70, ['moon', 260, 30], ['whale', 160, 120, 1.15]]],
      ['ولأنه كان من المسبّحين نجّاه الله، فألقاه الحوت على الشاطئ وهو مريض، وأنبت الله عليه شجرة من يقطين.', [37, 143, 146], ['dawn', 'desert', 140, ['sun', 60, 50], ['sea', 0, 160], ['gourd', 180, 140, 1.2]]],
      ['ثم أرسله الله إلى قومه وهم مائة ألف أو يزيدون، فآمنوا جميعاً، فمتّعهم الله إلى حين.', [37, 147, 148], ['day', 'grass', 140, ['sun', 270, 40], ['palm', 60, 150, .9], ['palm', 250, 150, .8], ['heart', 160, 100, 1.4]]],
    ],
    learn: ['ندعو الله في كل وقت، وهو يسمعنا حتى في الظلام.', 'نعترف بالخطأ ونتوب إلى الله.', 'الصبر وعدم الغضب.'],
    quiz: [['ماذا قال يونس في بطن الحوت؟', ['لا إله إلا أنت سبحانك إني كنت من الظالمين', 'أريد أن أنام', 'لا شيء'], 0], ['ماذا أنبت الله عليه؟', ['شجرة من يقطين', 'نخلة', 'وردة'], 0], ['كم كان عدد قومه؟', ['مائة ألف أو يزيدون', 'عشرة', 'ألف'], 0]],
    mem: [21, 87] },
  { id: 'musa', t: 'موسى الرضيع في النهر', age: '٥+', c: '#3498db', cover: ['dawn', 'river', 120, ['palm', 40, 130, .9], ['palm', 290, 130, .8], ['basket', 170, 148, 1.2], ['reeds', 250, 165, 1]],
    scenes: [
      ['خافت أم موسى على طفلها من فرعون، فألهمها الله: أرضعيه، فإذا خفت عليه فألقيه في النهر، ولا تخافي ولا تحزني إنا رادّوه إليك.', [28, 7], ['night', 'river', 120, ['moon', 260, 40], ['basket', 150, 148, 1.1], ['reeds', 60, 165, 1]]],
      ['حمل الماءُ الصندوقَ فالتقطه آل فرعون، فقالت امرأة فرعون: قرة عين لي ولك، لا تقتلوه، عسى أن ينفعنا.', [28, 8, 9], ['day', 'river', 125, ['palace', 170, 125, 1], ['palm', 40, 125, .8], ['basket', 240, 152, .9]]],
      ['قالت أم موسى لأخته: تتبّعي أثره، فراقبته من بعيد، ورفض الطفل كل المرضعات.', [28, 11, 12], ['day', 'river', 125, ['palace', 220, 125, .8], ['reeds', 60, 165, 1.1], ['basket', 130, 152, .8]]],
      ['فدلّتهم أخته على أهل بيت يكفلونه، فردّه الله إلى أمه كي تقرّ عينها ولا تحزن، ولتعلم أن وعد الله حق.', [28, 12, 13], ['dusk', 'grass', 140, ['sun', 260, 50], ['heart', 160, 96, 1.6], ['palm', 50, 150, .9]]],
    ],
    learn: ['وعد الله حق لا يتخلّف.', 'الثقة بالله عند الخوف.', 'الأخت الذكية تعاون أهلها.'],
    quiz: [['أين وضعت أم موسى طفلها؟', ['في صندوق في النهر', 'في الغابة', 'عند الجيران'], 0], ['ماذا قالت امرأة فرعون؟', ['قرة عين لي ولك لا تقتلوه', 'أبعدوه عني', 'لا أعرفه'], 0], ['لماذا رُدّ موسى إلى أمه؟', ['كي تقرّ عينها ولا تحزن', 'لأنه بكى', 'بالصدفة'], 0]],
    mem: [28, 13] },
  { id: 'naml', t: 'سليمان والنملة', age: '٤+', c: '#27ae60', cover: ['day', 'hills', 130, ['sun', 270, 40], ['anthill', 160, 158, 1.4], ['ant', 110, 166, 1.4], ['ant', 210, 168, 1.2], ['ant', 70, 172, 1.1]],
    scenes: [
      ['ورث سليمانُ أباه داود عليهما السلام، وعلّمه الله منطق الطير، وأعطاه من كل شيء.', [27, 16], ['day', 'grass', 140, ['sun', 60, 40], ['bird', 140, 60, 1.2], ['bird', 180, 46, 1], ['bird', 220, 66, 1.1], ['palace', 200, 140, .7]]],
      ['وجُمع لسليمان جنوده من الجن والإنس والطير، فساروا في نظام عجيب.', [27, 17], ['dusk', 'desert', 135, ['sun', 260, 50], ['bird', 80, 50, 1], ['bird', 110, 40, 1], ['bird', 140, 56, 1], ['caravan', 170, 160, .9]]],
      ['فلما أتوا على وادي النمل قالت نملة: يا أيها النمل ادخلوا مساكنكم لا يحطمنّكم سليمان وجنوده وهم لا يشعرون.', [27, 18], ['day', 'hills', 130, ['anthill', 160, 158, 1.5], ['ant', 90, 166, 1.6], ['ant', 230, 168, 1.3], ['ant', 190, 172, 1.2]]],
      ['فتبسّم سليمان ضاحكاً من قولها، وشكر ربه: رب أوزعني أن أشكر نعمتك التي أنعمت عليّ.', [27, 19], ['dawn', 'grass', 140, ['sun', 160, 60], ['heart', 160, 112, 1.2], ['ant', 120, 166, 1.2], ['ant', 200, 166, 1.2]]],
    ],
    learn: ['الرحمة بالحيوانات الصغيرة.', 'القائد يحمي من معه، كما فعلت النملة.', 'نشكر الله على نعمه.'],
    quiz: [['ماذا قالت النملة؟', ['ادخلوا مساكنكم', 'اهربوا إلى البحر', 'لا تخافوا'], 0], ['ماذا فعل سليمان؟', ['تبسّم وشكر الله', 'غضب', 'نام'], 0], ['من جنود سليمان؟', ['الجن والإنس والطير', 'الأسود فقط', 'لا أحد'], 0]],
    mem: [27, 19] },
  { id: 'hudhud', t: 'الهدهد وملكة سبأ', age: '٦+', c: '#d35400', cover: ['day', 'desert', 140, ['sun', 270, 40], ['hoopoe', 150, 90, 1.6], ['palace', 260, 142, .5]],
    scenes: [
      ['تفقّد سليمانُ الطيرَ فلم يجد الهدهد، فقال: ما لي لا أرى الهدهد؟', [27, 20], ['day', 'grass', 140, ['bird', 80, 60, 1.2], ['bird', 130, 50, 1], ['bird', 200, 64, 1.1], ['bird', 250, 50, 1]]],
      ['جاء الهدهد وقال: جئتك من سبأ بنبأ يقين؛ وجدت امرأة تملكهم ولها عرش عظيم.', [27, 22, 23], ['dusk', 'desert', 140, ['hoopoe', 110, 92, 1.3], ['palace', 240, 140, .7]]],
      ['ووجدتها وقومها يسجدون للشمس من دون الله، وزيّن لهم الشيطان أعمالهم.', [27, 24], ['day', 'desert', 145, ['sun', 160, 50, 1.4], ['palace', 260, 145, .55], ['hoopoe', 60, 110, .9]]],
      ['كتب سليمان كتاباً وأرسله مع الهدهد: إنه من سليمان، وإنه بسم الله الرحمن الرحيم.', [27, 28, 30], ['day', 'desert', 145, ['hoopoe', 140, 76, 1.2], ['letter', 196, 100, 1.1], ['palace', 260, 145, .5]]],
      ['وفي النهاية قالت الملكة: أسلمتُ مع سليمان لله رب العالمين.', [27, 44], ['dawn', 'grass', 145, ['palace', 160, 140, .9], ['sun', 270, 46], ['heart', 60, 70, .9]]],
    ],
    learn: ['نتأكّد من الخبر قبل أن ننقله.', 'نحب الخير وندعو إليه بالحكمة.', 'الطاعة والاستئذان (الهدهد عاد ليخبر).'],
    quiz: [['من أين جاء الهدهد بالخبر؟', ['من سبأ', 'من مصر', 'من البحر'], 0], ['بمَ بدأ كتاب سليمان؟', ['بسم الله الرحمن الرحيم', 'مرحباً', 'السلام عليكم فقط'], 0], ['ماذا فعلت الملكة في النهاية؟', ['أسلمت لله رب العالمين', 'هربت', 'غضبت'], 0]],
    mem: [27, 30] },
  { id: 'kahf', t: 'أصحاب الكهف', age: '٦+', c: '#8e44ad', cover: ['night', 'hills', 150, ['moon', 260, 36], ['cave', 160, 160, 1], ['dog', 210, 162, .8]],
    scenes: [
      ['فتية آمنوا بربهم، فزادهم الله هدى، وثبّت قلوبهم على الحق.', [18, 13], ['dawn', 'hills', 140, ['sun', 160, 60], ['heart', 160, 110, 1.3]]],
      ['لجؤوا إلى الكهف ودعوا: ربنا آتنا من لدنك رحمة وهيئ لنا من أمرنا رشداً.', [18, 10], ['night', 'hills', 150, ['moon', 70, 40], ['cave', 170, 165, 1]]],
      ['ناموا في الكهف، والشمس تميل عنهم عند الشروق والغروب، وكلبهم باسط ذراعيه عند الباب.', [18, 17, 18], ['day', 'hills', 150, ['sun', 270, 40], ['cave', 150, 165, 1], ['dog', 200, 166, .9]]],
      ['ولبثوا في كهفهم ثلاث مائة سنين وازدادوا تسعاً، ثم أيقظهم الله.', [18, 25], ['night', 'hills', 150, ['moon', 260, 36], ['cave', 150, 165, 1], ['dog', 200, 166, .9]]],
      ['أرسلوا أحدهم بنقودهم الفضية إلى المدينة ليشتري طعاماً طيباً، وأوصوه أن يتلطّف.', [18, 19], ['day', 'grass', 150, ['palace', 220, 150, .7], ['coins', 120, 140, 2], ['tree', 50, 152, .8]]],
    ],
    learn: ['الثبات على الإيمان.', 'الدعاء عند الشدة.', 'الرفقة الصالحة تعين على الخير.'],
    quiz: [['كم لبثوا في الكهف؟', ['ثلاثمائة سنين وازدادوا تسعاً', 'يوماً واحداً', 'سنة'], 0], ['من كان معهم عند باب الكهف؟', ['كلبهم', 'قطة', 'حصان'], 0], ['بماذا دعوا الله؟', ['ربنا آتنا من لدنك رحمة', 'أن يصيروا أغنياء', 'لم يدعوا'], 0]],
    mem: [18, 10] },
  { id: 'fil', t: 'أصحاب الفيل', age: '٤+', c: '#7f8c8d', cover: ['dusk', 'desert', 140, ['kaaba', 250, 140, .9], ['elephant', 100, 150, .9], ['stonebird', 150, 40, 1.2], ['stonebird', 190, 56, 1], ['stonebird', 230, 36, 1.1]],
    scenes: [
      ['جاء جيش كبير معه فيل عظيم يريد هدم الكعبة بيت الله.', [105, 1], ['day', 'desert', 145, ['sun', 270, 40], ['elephant', 120, 160, 1], ['kaaba', 260, 145, .7]]],
      ['لكن الله أبطل مكرهم وجعل كيدهم في تضليل، فلم يصلوا إلى ما أرادوا.', [105, 2], ['dusk', 'desert', 145, ['kaaba', 220, 145, 1], ['elephant', 80, 160, .7]]],
      ['أرسل الله عليهم طيراً أبابيل، جماعات بعد جماعات، ترميهم بحجارة من سجيل.', [105, 3, 4], ['dusk', 'desert', 150, ...Array.from({ length: 9 }, (_, i) => ['stonebird', 30 + i * 32, 30 + (i % 3) * 18, 1]), ['stones', 160, 160, 1.2]]],
      ['فصاروا كأوراق الزرع اليابسة التي أكلتها الدواب، وحفظ الله بيته.', [105, 5], ['dawn', 'desert', 145, ['kaaba', 160, 145, 1.1], ['straw', 160, 168, 1.2], ['sun', 270, 46]]],
    ],
    learn: ['الله يحفظ بيته الحرام.', 'قوة الله أكبر من كل قوة.', 'لا نعتدي على مقدسات الناس.'],
    quiz: [['ماذا أراد أصحاب الفيل؟', ['هدم الكعبة', 'زيارة السوق', 'السباحة'], 0], ['ماذا أرسل الله عليهم؟', ['طيراً أبابيل', 'مطراً', 'رياحاً فقط'], 0], ['في أي سورة القصة؟', ['سورة الفيل', 'سورة البقرة', 'سورة الناس'], 0]],
    mem: [105, 1] },
  { id: 'yusuf', t: 'يوسف ورؤيا الكواكب', age: '٧+', c: '#c0392b', cover: ['night', 'desert', 150, ['moon', 70, 40], ['sun', 260, 44, .8], ...Array.from({ length: 11 }, (_, i) => ['star', 110 + (i % 6) * 24, 30 + Math.floor(i / 6) * 30, 1])],
    scenes: [
      ['رأى يوسف عليه السلام في منامه أحد عشر كوكباً والشمس والقمر له ساجدين، فقال له أبوه: لا تقصص رؤياك على إخوتك.', [12, 4, 5], ['night', 'desert', 150, ['moon', 70, 40], ['sun', 260, 44, .8], ...Array.from({ length: 11 }, (_, i) => ['star', 110 + (i % 6) * 24, 30 + Math.floor(i / 6) * 30, 1])]],
      ['حسده إخوته فألقوه في بئر عميقة، وأوحى الله إليه أنه سيخبرهم بما فعلوا يوماً.', [12, 15], ['dusk', 'desert', 150, ['well', 160, 160, 1.3], ['sun', 270, 50]]],
      ['مرّت قافلة فأرسلوا من يجلب الماء، فلما أدلى دلوه قال: يا بشرى هذا غلام.', [12, 19], ['day', 'desert', 150, ['well', 110, 160, 1], ['caravan', 230, 160, 1], ['sun', 280, 40]]],
      ['صبر يوسف حتى جعله الله أميناً على خزائن الأرض في مصر، يوزّع الطعام بالعدل في سنين الشدة.', [12, 55], ['day', 'grass', 150, ['storehouse', 160, 150, 1], ['wheat', 60, 168, 1], ['wheat', 270, 168, 1]]],
      ['جاءه إخوته فعفا عنهم وقال: لا تثريب عليكم اليوم يغفر الله لكم. وتحققت رؤياه.', [12, 92], ['dawn', 'grass', 150, ['sun', 160, 60], ['heart', 160, 112, 1.4], ['palm', 50, 155, .8]]],
    ],
    learn: ['الصبر يجعل العاقبة جميلة.', 'العفو عمّن أساء إلينا.', 'الأمانة والعدل في العمل.'],
    quiz: [['كم كوكباً رأى يوسف؟', ['أحد عشر', 'سبعة', 'ثلاثة'], 0], ['أين ألقاه إخوته؟', ['في البئر', 'في البحر', 'في الغابة'], 0], ['ماذا قال لإخوته في النهاية؟', ['لا تثريب عليكم اليوم', 'لن أسامحكم', 'اذهبوا'], 0]],
    mem: [12, 92] },
  { id: 'salih', t: 'ناقة صالح', age: '٦+', c: '#a0522d', cover: ['dusk', 'desert', 140, ['sun', 260, 50], ['rock', 90, 150, 1.3], ['camel', 180, 160, 1.1]],
    scenes: [
      ['دعا صالحٌ عليه السلام قومَه ثمود: يا قوم اعبدوا الله ما لكم من إله غيره.', [11, 61], ['day', 'desert', 140, ['sun', 270, 40], ['rock', 80, 150, 1.2], ['rock', 220, 150, 1.4]]],
      ['جعل الله لهم ناقة آية، وقال صالح: ذروها تأكل في أرض الله ولا تمسّوها بسوء.', [11, 64], ['day', 'desert', 145, ['camel', 160, 160, 1.2], ['well', 270, 170, .6], ['palm', 50, 160, .8]]],
      ['لكنهم ظلموا فعقروا الناقة، فقال لهم: تمتعوا في داركم ثلاثة أيام.', [11, 65], ['storm', 'desert', 145, ['darkcloud', 160, 40], ['rock', 160, 150, 1.4]]],
      ['نجّى الله صالحاً والمؤمنين معه برحمة منه، وأخذ الظالمين.', [11, 66], ['dawn', 'grass', 145, ['sun', 160, 60], ['heart', 160, 108, 1.3], ['palm', 60, 150, .8], ['palm', 260, 150, .8]]],
    ],
    learn: ['الوفاء بالعهد وعدم الاعتداء.', 'الرفق بالحيوان.', 'الظلم عاقبته سيئة.'],
    quiz: [['ما الآية التي أعطاها الله لثمود؟', ['الناقة', 'السفينة', 'العصا'], 0], ['ماذا طلب صالح من قومه؟', ['ألا يمسّوا الناقة بسوء', 'أن يركبوها', 'أن يبيعوها'], 0], ['من نجّى الله؟', ['صالحاً والمؤمنين', 'لا أحد', 'الظالمين'], 0]],
    mem: [91, 13] },
  { id: 'luqman', t: 'وصايا لقمان لابنه', age: '٥+', c: '#16a085', cover: ['day', 'grass', 140, ['sun', 270, 40], ['tree', 80, 150, 1.2], ['path', 0, 0], ['lamp', 220, 110, 1.2]],
    scenes: [
      ['قال لقمان لابنه وهو يعظه: يا بني لا تشرك بالله، إن الشرك لظلم عظيم.', [31, 13], ['day', 'grass', 140, ['sun', 160, 50], ['tree', 70, 150, 1], ['lamp', 240, 110, 1.2]]],
      ['ووصّى الله الإنسان بوالديه: حملته أمه وهناً على وهن، أن اشكر لي ولوالديك.', [31, 14], ['dawn', 'grass', 145, ['heart', 160, 96, 1.8], ['tree', 60, 150, .8], ['tree', 270, 150, .8]]],
      ['يا بني إنها إن تك مثقال حبة من خردل في صخرة أو في السماوات أو في الأرض يأت بها الله.', [31, 16], ['night', 'hills', 150, ['moon', 260, 36], ['rock', 150, 160, 1.4], ['star', 152, 128, .7]]],
      ['يا بني أقم الصلاة، وأمر بالمعروف وانه عن المنكر، واصبر على ما أصابك.', [31, 17], ['dusk', 'grass', 145, ['sun', 160, 60], ['lamp', 160, 116, 1.4], ['palm', 50, 150, .8]]],
      ['ولا تصعّر خدّك للناس ولا تمش في الأرض مرحاً، واقصد في مشيك واغضض من صوتك.', [31, 18, 19], ['day', 'grass', 140, ['sun', 270, 40], ['path', 0, 0], ['tree', 60, 150, .9], ['bird', 200, 60, 1]]],
    ],
    learn: ['نعبد الله وحده.', 'برّ الوالدين وشكرهما.', 'التواضع وخفض الصوت وحسن الخلق.'],
    quiz: [['بماذا بدأ لقمان وصيته؟', ['لا تشرك بالله', 'العب كثيراً', 'نم مبكراً'], 0], ['من أوصانا الله بشكرهما بعد شكره؟', ['الوالدين', 'الجيران فقط', 'لا أحد'], 0], ['كيف نمشي؟', ['بتواضع واعتدال', 'بتكبّر', 'بسرعة ونصرخ'], 0]],
    mem: [31, 17] },
  { id: 'ibnadam', t: 'ابنا آدم والغراب', age: '٦+', c: '#7d5a3c', cover: ['dusk', 'desert', 146, ['sun', 250, 46], ['crow', 160, 150, 1.5], ['mound', 80, 160, 1]],
    scenes: [
      ['قدّم ابنا آدم كلٌّ منهما قرباناً إلى الله، فتقبّل الله من أحدهما ولم يتقبّل من الآخر.', [5, 27], ['day', 'grass', 140, ['sun', 50, 40], ['cloud', 250, 40], ['basket', 110, 150, 1.2], ['basket', 210, 150, 1.2]]],
      ['غضب الذي لم يُتقبَّل منه، وقال لأخيه: لأقتلنّك! فقال له أخوه بهدوء: إنما يتقبّل الله من المتّقين.', [5, 27], ['storm', 'grass', 146, ['darkcloud', 80, 40], ['darkcloud', 230, 34], ['heart', 160, 120, 1.3]]],
      ['قال الأخ الطيّب: لو مددتَ يدك إليّ لتقتلني فلن أمدّ يدي إليك لأقتلك، إني أخاف الله ربّ العالمين.', [5, 28], ['dawn', 'grass', 146, ['sun', 260, 56], ['lamp', 160, 150, 1.4], ['heart', 90, 130, .9]]],
      ['لكنّ نفسه زيّنت له القتل فقتل أخاه، وأصبح من الخاسرين.', [5, 30], ['storm', 'desert', 146, ['darkcloud', 70, 40], ['darkcloud', 210, 34], ['rock', 160, 156, 1.1]]],
      ['فأرسل الله غراباً يحفر في الأرض ليُريَه كيف يستر جسد أخيه، فقال نادماً: يا ويلتا، أعجزتُ أن أكون مثل هذا الغراب؟', [5, 31], ['day', 'desert', 146, ['sun', 60, 40], ['cloud', 240, 40], ['crow', 130, 156, 1.6], ['mound', 220, 160, 1.2]]],
    ],
    learn: ['لا نحسد أحداً على نعمة الله، ولا نؤذي أحداً.', 'نخاف الله ونبتعد عن الأذى حتى لو غضبنا.', 'نتعلّم حتى من الطيور، وإذا أخطأنا نندم ونرجع إلى الله.'],
    quiz: [['ماذا أرسل الله ليُري ابن آدم كيف يستر أخاه؟', ['غراباً', 'صقراً', 'ذئباً'], 0], ['ماذا قال الأخ الطيب؟', ['إني أخاف الله ربّ العالمين', 'سأنتقم منك', 'لا أبالي'], 0], ['ممّن يتقبّل الله؟', ['من المتّقين', 'من الأغنياء فقط', 'من الأقوياء'], 0]],
    mem: [5, 28] },
  { id: 'ayyub', t: 'أيوب الصابر', age: '٥+', c: '#2e8b8b', cover: ['dawn', 'desert', 148, ['sun', 250, 54], ['spring', 160, 158, 1.5], ['palm', 60, 150, .8]],
    scenes: [
      ['كان أيوب عبداً صالحاً، أصابه مرضٌ وضرٌّ شديد، فصبر ولجأ إلى الله، ووصفه الله بأنه صابر، نعم العبد.', [38, 44], ['night', 'desert', 150, ['moon', 250, 44], ['lamp', 160, 146, 1.3]]],
      ['ونادى أيوب ربّه: إني مسّني الضرّ وأنت أرحم الراحمين.', [21, 83], ['night', 'hills', 150, ['stars', 0, 0], ['moon', 70, 44], ['heart', 170, 120, 1.4]]],
      ['فاستجاب الله له، وقال له: اضرب الأرض برجلك، هذا ماءٌ بارد تغتسل به وتشرب منه.', [38, 42], ['day', 'desert', 148, ['sun', 50, 40], ['cloud', 250, 40], ['spring', 170, 156, 1.6]]],
      ['فكشف الله عنه ما به من ضرّ، وجاء الفرج بعد الصبر.', [21, 84], ['dawn', 'grass', 148, ['sun', 160, 60], ['heart', 100, 130, 1], ['palm', 260, 150, .9]]],
      ['وأعطاه الله أهله ومثلهم معهم، رحمةً منه وتذكرةً لأصحاب العقول.', [38, 43], ['day', 'grass', 146, ['sun', 56, 40], ['palm', 70, 150, .9], ['tree', 250, 150, .9], ['heart', 150, 130, 1.1], ['heart', 190, 126, .9]]],
    ],
    learn: ['نصبر على المرض والمصائب ونثق بالله.', 'ندعو الله وحده، فهو أرحم الراحمين.', 'الفرج يأتي بعد الصبر.'],
    quiz: [['ماذا قال أيوب في دعائه؟', ['مسّني الضرّ وأنت أرحم الراحمين', 'أريد كنزاً', 'لا شيء'], 0], ['ماذا أمره الله أن يفعل؟', ['يضرب الأرض برجله فيخرج ماء بارد', 'يسافر بعيداً', 'يترك بيته'], 0], ['بماذا وصف الله أيوب؟', ['صابراً، نعم العبد', 'كسولاً', 'غاضباً'], 0]],
    mem: [21, 83] },
  { id: 'jannatayn', t: 'صاحب الجنتين', age: '٧+', c: '#6a8f2a', cover: ['day', 'grass', 142, ['sun', 52, 40], ['vines', 100, 150, 1], ['palm', 250, 150, 1]],
    scenes: [
      ['ضرب الله مثلاً برجلين: جعل لأحدهما بستانين من أعناب ونخل، وبينهما زرع، وفجّر بينهما نهراً.', [18, 32, 33], ['day', 'river', 138, ['sun', 52, 40], ['vines', 90, 140, .9], ['palm', 240, 140, 1], ['palm', 290, 145, .8]]],
      ['فقال صاحب البستان لصاحبه وهو يحاوره: أنا أكثر منك مالاً وأعزّ نفراً! وظنّ أن بستانه لن يفنى أبداً.', [18, 34, 35], ['day', 'grass', 142, ['sun', 260, 40], ['coins', 120, 150, 1.4], ['garden', 230, 152, .9]]],
      ['فنصحه صاحبه المؤمن: هلّا قلتَ حين دخلت بستانك: ما شاء الله، لا قوة إلا بالله!', [18, 38, 39], ['dawn', 'grass', 144, ['sun', 160, 56], ['lamp', 160, 150, 1.3], ['heart', 250, 130, 1]]],
      ['فأهلك الله ثمر البستان، فأصبح خالياً، وأخذ صاحبه يقلّب كفّيه حسرةً على ما أنفق فيه.', [18, 42], ['storm', 'desert', 144, ['darkcloud', 70, 40], ['darkcloud', 220, 34], ['burnt', 150, 156, 1], ['deadtree', 260, 156, 1]]],
      ['وقال: يا ليتني لم أشرك بربي أحداً! ولم يجد من ينصره من دون الله، فالنصر لله الحقّ وهو خير ثواباً.', [18, 43, 44], ['dawn', 'hills', 146, ['sun', 250, 50], ['lamp', 150, 150, 1.4], ['heart', 100, 130, 1]]],
    ],
    learn: ['نقول: ما شاء الله، لا قوة إلا بالله، حين نرى نعمة.', 'المال لا يُغني عن الله شيئاً.', 'نشكر الله على نعمه ولا نتكبّر على أحد.'],
    quiz: [['ماذا نقول حين نرى نعمة جميلة؟', ['ما شاء الله، لا قوة إلا بالله', 'أنا الذي صنعتها', 'لا شيء'], 0], ['ماذا كان في بستان الرجل؟', ['أعناب ونخل', 'ورود فقط', 'حجارة'], 0], ['من الذي أهلك ثمر البستان؟', ['الله', 'الجيران', 'لا أحد'], 0]],
    mem: [18, 39] },
  { id: 'bayt', t: 'بناء الكعبة', age: '٥+', c: '#1b1b1f', cover: ['day', 'desert', 148, ['sun', 250, 44], ['kaaba', 160, 152, 1.5], ['stones', 70, 160, 1]],
    scenes: [
      ['جعل الله البيت الحرام مكاناً يرجع إليه الناس ويأمنون فيه.', [2, 125], ['day', 'desert', 148, ['sun', 56, 40], ['cloud', 250, 40], ['kaaba', 160, 152, 1.3]]],
      ['وأمر الله إبراهيم وإسماعيل عليهما السلام أن يطهّرا بيته للطائفين والعاكفين والرُّكَّع السجود.', [2, 125], ['dawn', 'desert', 148, ['sun', 260, 54], ['kaaba', 150, 152, 1.2], ['lamp', 250, 150, 1]]],
      ['ورفع إبراهيم وإسماعيل قواعد البيت، حجراً فوق حجر، وهما يعملان بصبر وتعاون.', [2, 127], ['day', 'desert', 148, ['sun', 50, 40], ['stones', 90, 158, 1.2], ['kaaba', 200, 152, .8]]],
      ['وكانا يقولان: ربّنا تقبّل منّا، إنك أنت السميع العليم.', [2, 127], ['dusk', 'desert', 148, ['sun', 260, 60], ['kaaba', 150, 152, 1.2], ['heart', 70, 130, 1], ['bird', 230, 60, 1]]],
      ['ودعا إبراهيم: ربّ اجعل هذا البلد آمناً، وارزق أهله من الثمرات.', [2, 126], ['night', 'desert', 148, ['moon', 260, 44], ['kaaba', 150, 152, 1.2], ['palm', 60, 152, .8], ['wheat', 250, 156, 1]]],
    ],
    learn: ['نبني الخير ونسأل الله أن يتقبّله منّا.', 'نتعاون في الأعمال الصالحة كما تعاون إبراهيم وإسماعيل.', 'الكعبة بيت الله، وهي قبلتنا في الصلاة.'],
    quiz: [['من رفع قواعد البيت؟', ['إبراهيم وإسماعيل', 'نوح وهود', 'موسى وهارون'], 0], ['ماذا قالا بعد البناء؟', ['ربنا تقبّل منا إنك أنت السميع العليم', 'انتهينا', 'لا شيء'], 0], ['ماذا دعا إبراهيم لهذا البلد؟', ['أن يكون آمناً ويُرزق أهله من الثمرات', 'أن يصير كبيراً فقط', 'لا شيء'], 0]],
    mem: [2, 127] },
  { id: 'nakhla', t: 'النخلة والرُّطَب', age: '٦+', c: '#b0713a', cover: ['dawn', 'desert', 150, ['sun', 250, 50], ['palm', 150, 156, 1.5], ['dates', 160, 100, 1]],
    scenes: [
      ['حملت مريم عليها السلام بأمر الله، فابتعدت إلى مكانٍ بعيد.', [19, 22], ['dusk', 'desert', 150, ['sun', 260, 60], ['mountain', 80, 150, .9], ['palm', 220, 154, .9]]],
      ['وجاءها ألم الولادة إلى جذع النخلة، فقالت: يا ليتني متّ قبل هذا!', [19, 23], ['night', 'desert', 150, ['moon', 250, 44], ['palm', 150, 156, 1.4]]],
      ['فناداها من تحتها: لا تحزني، قد جعل ربّك تحتك جدول ماء.', [19, 24], ['dawn', 'desert', 148, ['sun', 260, 54], ['palm', 100, 154, 1.2], ['spring', 220, 158, 1.4]]],
      ['وقال لها: حرّكي جذع النخلة يسقط عليك رُطباً طازجاً.', [19, 25], ['day', 'desert', 148, ['sun', 56, 40], ['palm', 150, 156, 1.5], ['dates', 148, 96, 1.1], ['dates', 168, 108, .9]]],
      ['فكُلي واشربي وطيبي نفساً، وإن رأيتِ أحداً فقولي: إني نذرتُ للرحمن صوماً فلن أكلّم اليوم إنسياً.', [19, 26], ['day', 'grass', 148, ['sun', 250, 44], ['palm', 90, 154, 1.1], ['spring', 220, 158, 1.2], ['dates', 100, 160, 1]]],
    ],
    learn: ['الله يرعى عباده ولا ينساهم وقت الشدة.', 'نأخذ بالأسباب ونتوكّل على الله، كما أُمرت بهزّ النخلة.', 'نصبر ونثق برحمة الله.'],
    quiz: [['ماذا أمرها الله أن تفعل بجذع النخلة؟', ['تهزّه فيسقط عليها رطب طازج', 'تقطعه', 'تنام تحته'], 0], ['ماذا جعل الله تحتها؟', ['جدول ماء', 'جبلاً', 'بيتاً'], 0], ['ماذا تقول إن رأت أحداً؟', ['نذرتُ للرحمن صوماً فلن أكلّم اليوم إنسياً', 'لا أعرفكم', 'تعالوا إليّ'], 0]],
    mem: [19, 25] },
  { id: 'qarnayn', t: 'ذو القرنين والسدّ', age: '٨+', c: '#6b7280', cover: ['dawn', 'hills', 146, ['sun', 250, 50], ['mountain', 60, 150, 1.1], ['wall', 170, 156, 1.2], ['mountain', 290, 150, 1.1]],
    scenes: [
      ['سأل الناس عن ذي القرنين، وكان ملكاً صالحاً مكّن الله له في الأرض وآتاه من كل شيء سبباً.', [18, 83, 84], ['day', 'hills', 146, ['sun', 56, 40], ['path', 160, 156, 1], ['mountain', 260, 150, 1]]],
      ['وسار في الأرض حتى بلغ مغرب الشمس، فقال: من ظلم فسوف نعذّبه، ومن آمن وعمل صالحاً فله الجزاء الحسن ونقول له قولاً يسيراً.', [18, 86, 88], ['dusk', 'sea', 140, ['sun', 160, 88], ['boat', 90, 150, 1], ['bird', 240, 60, 1]]],
      ['ثم بلغ بين جبلين، فوجد قوماً لا يكادون يفهمون كلاماً، فشكوا إليه فساد يأجوج ومأجوج.', [18, 93, 94], ['day', 'hills', 146, ['sun', 50, 40], ['mountain', 80, 150, 1.2], ['mountain', 250, 150, 1.2], ['path', 165, 160, 1]]],
      ['قال: ما أعطاني ربّي خيرٌ من مالكم، فأعينوني بقوّة، أجعل بينكم وبينهم سدّاً.', [18, 95], ['day', 'hills', 146, ['sun', 260, 40], ['ironbars', 120, 158, 1.2], ['ironbars', 200, 158, 1], ['mountain', 40, 150, .9]]],
      ['فجاءوا بقطع الحديد حتى ملأوا ما بين الجبلين، وأشعلوا عليه النار حتى صار أحمر، وصبّ عليه النحاس المذاب.', [18, 96], ['dusk', 'hills', 146, ['sun', 260, 60], ['mountain', 50, 150, 1], ['fire', 160, 156, .9], ['ironbars', 240, 160, 1]]],
      ['فلم يستطيعوا أن يتسلّقوه ولم يقدروا على ثقبه، فقال: هذا رحمة من ربي، فإذا جاء وعد ربي جعله مستوياً بالأرض، وكان وعد ربي حقاً.', [18, 97, 98], ['dawn', 'hills', 146, ['sun', 250, 50], ['mountain', 50, 150, 1.1], ['wall', 170, 158, 1.2], ['mountain', 290, 150, 1.1]]],
    ],
    learn: ['القوة والمال نعمة من الله نستعملها لنفع الناس.', 'نتعاون: أعينوني بقوة.', 'نقول: هذا من فضل ربي، ولا نتكبّر.'],
    quiz: [['ماذا بنى ذو القرنين؟', ['سدّاً من الحديد والنحاس', 'قصراً من الذهب', 'سفينة'], 0], ['بماذا استعان على بنائه؟', ['بقوّة الناس وعملهم', 'بالسحر', 'بلا أحد'], 0], ['ماذا قال عند اكتماله؟', ['هذا رحمة من ربي', 'أنا الأقوى', 'لا شيء'], 0]],
    mem: [18, 98] },
  { id: 'hadiqa', t: 'أصحاب الحديقة', age: '٧+', c: '#3f8a3a', cover: ['dawn', 'grass', 146, ['sun', 52, 50], ['garden', 160, 156, 1.4], ['palm', 270, 150, .9]],
    scenes: [
      ['كان لقومٍ حديقة جميلة مليئة بالثمار، وحلفوا ليقطفنّ ثمارها في الصباح الباكر، ولم يقولوا: إن شاء الله.', [68, 17, 18], ['dawn', 'grass', 146, ['sun', 56, 50], ['garden', 160, 156, 1.3], ['palm', 270, 152, .9]]],
      ['فمرّ عليها بلاء من ربّك وهم نائمون، فأصبحت كالليل المظلم.', [68, 19, 20], ['night', 'desert', 146, ['moon', 250, 44], ['darkcloud', 80, 40], ['burnt', 160, 156, 1.2]]],
      ['وفي الصباح نادى بعضهم بعضاً، ومشَوا وهم يتهامسون: لا يدخلنّها اليوم عليكم فقير.', [68, 21, 24], ['dawn', 'grass', 146, ['sun', 260, 56], ['path', 0, 0, 1], ['palm', 60, 150, .8], ['stones', 160, 160, 1]]],
      ['فلمّا رأوها قالوا: إنّا لضالّون الطريق! ثم قالوا: بل نحن محرومون.', [68, 26, 27], ['dusk', 'desert', 146, ['sun', 250, 66], ['burnt', 150, 156, 1.2], ['deadtree', 260, 156, 1]]],
      ['فقال أعدلهم: ألم أقل لكم لولا تسبّحون؟ فقالوا: سبحان ربّنا إنّا كنّا ظالمين.', [68, 28, 29], ['dawn', 'grass', 146, ['sun', 160, 60], ['lamp', 160, 150, 1.4], ['heart', 90, 130, 1]]],
      ['وتلاوموا وقالوا: يا ويلنا إنّا كنّا طاغين، عسى ربّنا أن يبدلنا خيراً منها، إنّا إلى ربّنا راغبون.', [68, 30, 32], ['day', 'grass', 146, ['sun', 56, 40], ['garden', 160, 156, 1.2], ['heart', 250, 130, 1.1]]],
    ],
    learn: ['نعطي الفقير حقّه ولا نبخل.', 'نقول: إن شاء الله، فيما نعزم عليه.', 'إذا أخطأنا نتوب ونرجع إلى الله.'],
    quiz: [['ماذا أراد أصحاب الحديقة؟', ['ألّا يعطوا الفقراء شيئاً', 'أن يوزّعوها على الناس', 'أن يبيعوها'], 0], ['ماذا قال أعدلهم؟', ['ألم أقل لكم لولا تسبّحون', 'لا بأس', 'اذهبوا'], 0], ['ماذا قالوا بعد أن رأوا الحديقة؟', ['سبحان ربنا إنا كنا ظالمين', 'لا ذنب لنا', 'سنعيد بناءها وحدنا'], 0]],
    mem: [68, 29] },
  { id: 'baqara', t: 'البقرة', age: '٨+', c: '#c58a1f', cover: ['day', 'grass', 146, ['sun', 52, 40], ['cow', 160, 158, 1.6], ['wheat', 270, 160, 1]],
    scenes: [
      ['أمر الله بني إسرائيل على لسان موسى أن يذبحوا بقرة، فظنّوا أنه يمزح، فقال: أعوذ بالله أن أكون من الجاهلين.', [2, 67], ['day', 'grass', 146, ['sun', 56, 40], ['cow', 160, 158, 1.5], ['wheat', 270, 160, 1]]],
      ['ثم أخذوا يسألون: ما هي؟ وما لونها؟ فجاءهم الوصف: بقرة صفراء شديدة الصفرة تسرّ الناظرين.', [2, 68, 69], ['dusk', 'grass', 146, ['sun', 250, 60], ['cow', 150, 158, 1.6], ['cloud', 80, 40]]],
      ['وقالوا: وإنّا إن شاء الله لمهتدون. فقيل لهم: بقرة لا تحرث الأرض ولا تسقي الزرع، سليمة لا عيب فيها.', [2, 70, 71], ['day', 'grass', 146, ['sun', 260, 40], ['cow', 150, 158, 1.5], ['wheat', 70, 160, 1], ['wheat', 250, 160, 1]]],
      ['فذبحوها وهم كادوا ألّا يفعلوا.', [2, 71], ['dawn', 'desert', 146, ['sun', 160, 60], ['cow', 150, 158, 1.5], ['stones', 250, 164, 1]]],
      ['ثم أمرهم الله أن يضربوا القتيل ببعضها، ليُريهم كيف يحيي الله الموتى، لعلّهم يعقلون.', [2, 72, 73], ['day', 'grass', 146, ['sun', 50, 40], ['heart', 160, 120, 1.4], ['palm', 70, 152, .9], ['tree', 260, 152, .9]]],
    ],
    learn: ['نطيع أمر الله بسرعة ولا نكثر الجدال والتعقيد.', 'الله قادر على إحياء الموتى.', 'نقول: إن شاء الله، فيما نريد فعله.'],
    quiz: [['بماذا أمرهم الله أن يذبحوا؟', ['بقرة', 'ناقة', 'خروفاً'], 0], ['ما لون البقرة؟', ['صفراء فاقع لونها', 'سوداء', 'بيضاء'], 0], ['ماذا أراهم الله بذلك؟', ['كيف يحيي الله الموتى', 'كيف يطير الناس', 'لا شيء'], 0]],
    mem: [2, 73] },
];
const KSURAHS = [[1, 'الفاتحة'], [112, 'الإخلاص'], [113, 'الفلق'], [114, 'الناس'], [108, 'الكوثر'], [103, 'العصر'], [105, 'الفيل'], [106, 'قريش'], [107, 'الماعون'], [110, 'النصر'], [111, 'المسد'], [109, 'الكافرون'], [97, 'القدر'], [99, 'الزلزلة'], [94, 'الشرح'], [93, 'الضحى']];
const kidsStars = () => LS.get('kids', {}) || {};
function kidsRef([s, a, b]) { const i = idxOf(s, a); return `<a class="k-ref" data-ayah="${i}">${esc(Q.surahs[s - 1].name)} ${n(a)}${b ? `<span>–${n(b)}</span>` : ''}</a>`; }
function kidsAyat([s, a, b]) { const o = []; for (let k = a; k <= (b || a); k++) { const i = idxOf(s, k); if (i >= 0) o.push(ayahHTML(i, null, false)); } return o.join(''); }
function kids(id) {
  if (id === 'quiz') return kidsChallenge();
  const st = kidsStars(), total = KIDS.reduce((t, k) => t + (st[k.id] || 0), 0);
  const story = id && KIDS.find(k => k.id === id);
  if (!story) {
    V(`<div class="stack kids">
      <section class="k-hero"><div class="k-hero-art">${KSV(['dawn', 'hills', 130, ['sun', 260, 50], ['cloud', 80, 40], ['ark', 90, 128, .55], ['palm', 300, 140, .8], ['bird', 170, 50, 1], ['bird', 200, 40, .8]])}</div>
        <div class="k-hero-tx"><span class="eyebrow">ركن الأطفال</span><h1>قصص القرآن للأطفال</h1><p class="lead">حكايات مصوّرة من القرآن الكريم، كل مشهد مرتبط بآيته. اقرأ القصة، وتعلّم منها، وأجب عن الأسئلة لتجمع النجوم.</p>
        <div class="toolbar"><a class="btn pri k-cta" href="#k-quiz">تحدّي الأسئلة</a></div><div class="k-stars" aria-label="نجومك"><span>نجومك</span><b>${'★'.repeat(Math.min(total, 10))}${total > 10 ? ' +' + n(total - 10) : ''}</b><em>${n(total)} من ${n(KIDS.length * 3)}</em></div></div></section>
      <section><div class="sec-head"><div><span class="eyebrow">${n(KIDS.length)} قصة</span><h2>اختر قصة</h2></div></div>
      <div class="k-grid">${KIDS.map((k, i) => `<a class="k-card" href="#k-${k.id}" style="--kc:${k.c}"><span class="k-art">${KSV(k.cover)}</span><span class="k-meta"><span class="k-num">${n(i + 1)}</span><b>${k.t}</b><small>${n(k.scenes.length)} مشاهد · العمر ${k.age}</small><span class="k-st" aria-label="النجوم">${'★'.repeat(st[k.id] || 0)}${'☆'.repeat(3 - (st[k.id] || 0))}</span></span></a>`).join('')}</div></section>
      <section class="panel stack tight"><div class="sec-head"><div><span class="eyebrow">احفظ مع مشكاة</span><h2>سور قصيرة للحفظ</h2></div><a class="btn" href="#hifz">الحفظ والتسميع</a></div>
        <p class="muted small">ابدأ بالسور القصيرة، واقرأها مع والديك، ثم سمّعها في صفحة الحفظ.</p>
        <div class="k-surahs">${KSURAHS.map(([s, nm]) => `<a class="chip" href="#s${s}">سورة ${nm}</a>`).join('')}</div></section>
      <section class="panel stack tight k-parents"><h3>للآباء والمربّين</h3>
        <ul><li>السرد مبسّط من نص الآيات وتفسير الميسّر، ونص كل آية يظهر كما في المصحف، وتفتح تفسيرها بلمسة على رقمها.</li><li>الرسوم أصلية، تصوّر الطبيعة والحيوانات والأشياء فقط، ولا تصوّر الأنبياء ولا الملائكة ولا أحداً من الصحابة.</li><li>اقرأ القصة مع طفلك، واسأله عمّا تعلّم، ثم احفظا معاً آية القصة.</li><li>للتوسع في القصص للكبار: <a href="#t-qasas">قصص القرآن الموسّعة</a> بنقول ابن كثير والطبري والقرطبي.</li></ul></section>
    </div>`);
    return;
  }
  const qs = story.quiz; const ix = KIDS.indexOf(story), nx = KIDS[(ix + 1) % KIDS.length];
  V(`<div class="stack kids k-story" style="--kc:${story.c}">
    <nav class="crumbs"><a href="#kids">ركن الأطفال</a> › <span>${story.t}</span></nav>
    <header class="k-head"><span class="k-art big">${KSV(story.cover)}</span><div><span class="eyebrow">قصة من القرآن · العمر ${story.age}</span><h1>${story.t}</h1></div></header>
    <ol class="k-scenes">${story.scenes.map(([tx, r, art], i) => `<li class="k-scene"><span class="k-art">${KSV(art)}</span><div class="k-tx"><span class="k-sn">المشهد ${n(i + 1)}</span><p>${esc(tx)}</p>
      <details class="k-ayah"><summary>اقرأ الآية: ${kidsRef(r)}</summary><div class="k-ay">${kidsAyat(r)}</div></details></div></li>`).join('')}</ol>
    <section class="panel k-learn"><h2>ماذا تعلّمنا؟</h2><ul>${story.learn.map(x => `<li>${esc(x)}</li>`).join('')}</ul></section>
    <section class="panel k-quiz" id="kquiz"><h2>أسئلة القصة</h2><p class="muted small">اختر الجواب الصحيح، ولكل جواب صحيح من المحاولة الأولى نجمة.</p>
      ${qs.map(([q, ops], qi) => { const ord = ops.map((o, k) => [o, k]).sort((a, b) => ((a[1] * 7 + qi * 3) % 5) - ((b[1] * 7 + qi * 3) % 5)); return `<fieldset class="k-q" data-q="${qi}"><legend>${n(qi + 1)}. ${esc(q)}</legend>${ord.map(([o, k]) => `<button type="button" class="k-op" data-k="${k}">${esc(o)}</button>`).join('')}<span class="k-fb" aria-live="polite"></span></fieldset>`; }).join('')}
      <div class="k-score" id="kscore" hidden></div></section>
    <section class="panel k-mem"><h2>احفظ آية القصة</h2>${kidsAyat(story.mem)}<div class="toolbar">${kidsRef(story.mem)}<a class="btn" href="#a${story.mem[0]}-${story.mem[1]}">في سياقها من المصحف</a></div></section>
    <a class="k-next" href="#k-${nx.id}" style="--kc:${nx.c}"><span class="k-art">${KSV(nx.cover)}</span><span><small>القصة التالية</small><b>${nx.t}</b></span><i aria-hidden="true">←</i></a>
  </div>`);
  const got = new Set();
  $$('.k-q').forEach(f => f.querySelectorAll('.k-op').forEach(b => b.onclick = () => {
    if (f.dataset.done) return; const qi = +f.dataset.q, right = qs[qi][2] === +b.dataset.k;
    b.classList.add(right ? 'ok' : 'no'); const fb = f.querySelector('.k-fb');
    if (right) { f.dataset.done = 1; if (!f.dataset.miss) got.add(qi); fb.textContent = 'أحسنت! ★'; f.querySelectorAll('.k-op').forEach(x => x.disabled = true); }
    else { f.dataset.miss = 1; fb.textContent = 'حاول مرة أخرى'; }
    if ([...$$('.k-q')].every(x => x.dataset.done)) { const all = kidsStars(); all[story.id] = Math.max(all[story.id] || 0, got.size); LS.set('kids', all); const sc = $('#kscore'); sc.hidden = false; sc.innerHTML = `<b>${'★'.repeat(got.size)}${'☆'.repeat(3 - got.size)}</b> ${got.size === 3 ? 'ما شاء الله! أجبت عن كل الأسئلة من أول مرة.' : 'أحسنت! أعد قراءة القصة وحاول مرة أخرى لتجمع كل النجوم.'}`; }
  }));
}


/* تحدّي الأسئلة: عشرة أسئلة عشوائية من كل القصص، ولكل جواب صحيح من المحاولة الأولى نقطة */
function kidsChallenge() {
  const pool = []; KIDS.forEach(k => k.quiz.forEach(([q, ops, c]) => pool.push({ q, ops, c, st: k.t, col: k.c })));
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const qs = pool.slice(0, 10), best = +(LS.get('kidsq', 0) || 0);
  V(`<div class="stack kids k-story" style="--kc:#2e86c1">
    <nav class="crumbs"><a href="#kids">ركن الأطفال</a> › <span>تحدّي الأسئلة</span></nav>
    <header class="k-head"><div><span class="eyebrow">تحدّي الأسئلة</span><h1>هل تذكر القصص؟</h1><p class="lead">عشرة أسئلة من كل قصص الركن. اختر الجواب الصحيح، ولكل جواب صحيح من المحاولة الأولى نقطة.</p><p class="muted small">أفضل نتيجة لك: ${n(best)} من ${n(10)}</p></div></header>
    <section class="panel k-quiz" id="kquiz">${qs.map((o, qi) => {
      const ord = o.ops.map((t, k) => [t, k]).sort(() => Math.random() - .5);
      return `<fieldset class="k-q" data-q="${qi}"><legend>${n(qi + 1)}. ${esc(o.q)} <span class="k-from" style="--kc:${o.col}">${esc(o.st)}</span></legend>${ord.map(([t, k]) => `<button type="button" class="k-op" data-k="${k}">${esc(t)}</button>`).join('')}<span class="k-fb" aria-live="polite"></span></fieldset>`;
    }).join('')}<div class="k-score" id="kscore" hidden></div></section>
    <div class="toolbar"><a class="btn" href="#kids">رجوع إلى القصص</a><button type="button" class="btn k-again" id="kagain" hidden>جولة جديدة</button></div>
  </div>`);
  const got = new Set();
  $$('.k-q').forEach(f => f.querySelectorAll('.k-op').forEach(b => b.onclick = () => {
    if (f.dataset.done) return; const qi = +f.dataset.q, right = qs[qi].c === +b.dataset.k;
    b.classList.add(right ? 'ok' : 'no'); const fb = f.querySelector('.k-fb');
    if (right) { f.dataset.done = 1; if (!f.dataset.miss) got.add(qi); fb.textContent = 'أحسنت! ★'; f.querySelectorAll('.k-op').forEach(x => x.disabled = true); }
    else { f.dataset.miss = 1; fb.textContent = 'حاول مرة أخرى'; }
    if ([...$$('.k-q')].every(x => x.dataset.done)) {
      const sc = got.size; if (sc > best) LS.set('kidsq', sc);
      const el = $('#kscore'); el.hidden = false;
      el.innerHTML = `<b>${n(sc)} من ${n(10)}</b> ${sc === 10 ? 'ما شاء الله! نتيجة كاملة.' : sc >= 7 ? 'أحسنت! أنت تحفظ القصص جيداً.' : 'أحسنت! أعد قراءة القصص وحاول مرة أخرى.'}`;
      $('#kagain').hidden = false;
    }
  }));
  const again = $('#kagain'); if (again) again.onclick = () => kidsChallenge();
}


/* ================= علوم القرآن: أبواب مسلسلة مفهرسة، لكل باب تمهيد موجز ومراجعه، وشواهده من الآيات بنصها، وتفسيرها من الميسّر بنصه، ونقل بلفظه من كتب التفسير المضمّنة */
const ULUM = [
  { id: 'nuzul', t: 'نزول القرآن وكيفيته', ref: 'الإتقان للسيوطي، النوع السادس عشر: في كيفية إنزاله؛ مباحث في علوم القرآن لمناع القطان، مبحث نزول القرآن',
    intro: 'نزل القرآن الكريم على النبي ﷺ من عند الله بواسطة جبريل عليه السلام. وتدل الآيات على أن ابتداء نزوله كان في شهر رمضان في ليلة القدر، ثم نزل مفرّقاً على حسب الوقائع في نحو ثلاث وعشرين سنة، ليثبّت الله به فؤاد النبي ﷺ، ويُقرأ على الناس على مُكث.',
    pts: ['ابتداء النزول في رمضان، في ليلة مباركة هي ليلة القدر.', 'نزل منجّماً (مفرّقاً) لا جملة واحدة، وذكر العلماء من حِكمه تثبيت قلب النبي ﷺ وتيسير الحفظ والفهم والتدرج في التشريع.', 'الواسطة في النزول جبريل عليه السلام، الروح الأمين.'],
    ev: [[2, 185, 'ليلة القدر'], [97, 1, 'جملة'], [44, 3, 'ليلة القدر'], [17, 106, 'مفرقا/نجوما/فرقناه/شيئا بعد شيء'], [25, 32, 'جملة'], [26, 193, 'هو جبريل/جبريل']] },
  { id: 'awwal', t: 'أول ما نزل وآخر ما نزل', ref: 'الإتقان للسيوطي، النوع السابع: معرفة أول ما نزل، والنوع الثامن: معرفة آخر ما نزل',
    intro: 'اعتنى العلماء بمعرفة أول ما نزل من القرآن وآخره، لما فيه من معرفة تاريخ التشريع وتدرّجه، وتمييز الناسخ من المنسوخ. والأصح أن أول ما نزل صدر سورة العلق، ثم نزل صدر سورة المدثر بعد فترة الوحي. واختلفوا في آخر ما نزل على أقوال، منها آية «واتقوا يوماً ترجعون فيه إلى الله».',
    pts: ['أول ما نزل على الإطلاق: «اقرأ باسم ربك الذي خلق» إلى قوله: «علّم الإنسان ما لم يعلم».', 'بعد فترة الوحي نزل صدر سورة المدثر.', 'في آخر ما نزل أقوال، ولا يُرفع منها قول إلى النبي ﷺ صريحاً، وإنما هو اجتهاد الصحابة بحسب ما علم كل منهم.'],
    ev: [[96, 1, 'أول شيء نزل/أول ما نزل'], [74, 1, 'أول ما نزل/أول شيء نزل'], [2, 281, 'آخر آية/آخر ما نزل'], [5, 3, 'يوم عرفة/عرفة']] },
  { id: 'makki', t: 'المكي والمدني', ref: 'الإتقان للسيوطي، النوع الأول: معرفة المكي والمدني؛ البرهان في علوم القرآن للزركشي، النوع التاسع',
    intro: 'المشهور عند العلماء أن المكي ما نزل قبل الهجرة، والمدني ما نزل بعدها، ولو نزل بمكة. ويُعرف ذلك بالنقل عن الصحابة والتابعين، لا بالاجتهاد وحده. ومن فوائده معرفة الناسخ والمنسوخ، وتاريخ التشريع، وأسلوب الدعوة في كل مرحلة.',
    pts: ['يغلب على المكي: الدعوة إلى التوحيد والبعث، وقصص الأنبياء، وقِصر الآيات، والخطاب بـ«يا أيها الناس».', 'يغلب على المدني: تفصيل الأحكام والحدود والجهاد، وذكر أهل الكتاب والمنافقين، والخطاب بـ«يا أيها الذين آمنوا».', 'في عدد من السور خلاف بين العلماء في كونها مكية أو مدنية، وفي بعض السور آيات مستثناة.'],
    ev: [[6, 1, 'مكية'], [2, 1, 'مدنية'], [55, 1, 'مكية'], [13, 1, 'مدنية']] },
  { id: 'asbab', t: 'أسباب النزول', ref: 'الإتقان للسيوطي، النوع التاسع: معرفة سبب النزول؛ أسباب النزول للواحدي؛ لباب النقول للسيوطي',
    intro: 'سبب النزول: ما نزلت الآية أو الآيات متحدثة عنه أو مبيّنة لحكمه أيام وقوعه، من حادثة أو سؤال. ولا طريق لمعرفته إلا النقل الصحيح عمّن شاهد التنزيل. ومعرفته تعين على فهم الآية ودفع الإشكال عنها، والعبرة بعموم اللفظ لا بخصوص السبب عند جمهور العلماء.',
    pts: ['لا يُعرف سبب النزول بالرأي، وإنما بالرواية الصحيحة عن الصحابة.', 'قد يتعدد السبب والنازل واحد، وقد تنزل آيات متعددة في سبب واحد.', 'العبرة بعموم اللفظ لا بخصوص السبب، فيشمل الحكم كل من كانت حاله كحال من نزلت فيه.'],
    ev: [[2, 189, 'نزلت'], [58, 1, 'خولة/نزلت'], [80, 1, 'ابن أم مكتوم'], [93, 3, 'نزلت'], [24, 11, 'الإفك/نزلت']] },
  { id: 'jam', t: 'جمع القرآن وتدوينه', ref: 'الإتقان للسيوطي، النوع الثامن عشر: في جمعه وترتيبه؛ المرشد الوجيز لأبي شامة',
    intro: 'جُمع القرآن ثلاث مرات: في عهد النبي ﷺ حفظاً في الصدور وكتابة في الرقاع والعُسب واللخاف، ثم في عهد أبي بكر الصديق رضي الله عنه في صحف مجموعة بعد استشهاد كثير من القرّاء يوم اليمامة، ثم في عهد عثمان بن عفان رضي الله عنه نسخاً للمصاحف على حرف قريش وإرسالها إلى الأمصار. وقد تكفّل الله بحفظه.',
    pts: ['الجمع الأول في عهد النبي ﷺ: حفظ في الصدور وكتابة متفرقة بين يديه.', 'الجمع الثاني في عهد أبي بكر: جمع ما كُتب في صحف واحدة بإشارة عمر، وتولاه زيد بن ثابت.', 'الجمع الثالث في عهد عثمان: نسخ المصاحف وتوحيد الناس عليها، ومنه رسم المصحف العثماني الذي يُكتب به المصحف اليوم.'],
    ev: [[15, 9, 'لحافظون'], [75, 17, 'جمعه'], [56, 78, 'مكنون'], [98, 2, 'مطهرة/صحف']] },
  { id: 'qiraat', t: 'القراءات والأحرف السبعة', ref: 'الإتقان للسيوطي، النوع السادس عشر (المسألة في الأحرف السبعة) والأنواع من الثاني والعشرين إلى السابع والعشرين في أقسام القراءات؛ النشر في القراءات العشر لابن الجزري',
    intro: 'ثبت في الصحيحين أن النبي ﷺ قال: «إن هذا القرآن أُنزل على سبعة أحرف فاقرؤوا ما تيسّر منه». واختلف العلماء في المراد بالأحرف السبعة على أقوال كثيرة. أما القراءات فهي وجوه أداء ألفاظ القرآن المنقولة بالسند إلى النبي ﷺ، وضابط القراءة المقبولة عند ابن الجزري: صحة السند، وموافقة رسم أحد المصاحف العثمانية ولو احتمالاً، وموافقة العربية ولو بوجه.',
    pts: ['الأحرف السبعة رخصة وتيسير على الأمة في القراءة، وهي غير القراءات السبع المشهورة.', 'القراءات العشر متواترة عند جمهور العلماء، ورواية حفص عن عاصم هي الأشيع اليوم، وهي رواية المصحف في مشكاة.', 'ما فقد ركناً من أركان القبول الثلاثة فهو شاذ لا يُقرأ به في الصلاة.'],
    ev: [[73, 4, 'ترتيلا/رتل/الترتيل/تمهل'], [54, 17, 'يسرنا'], [75, 18, 'قرأناه/قراءته']] },
  { id: 'rasm', t: 'رسم المصحف وضبطه', ref: 'الإتقان للسيوطي، النوع السادس والسبعون: في مرسوم الخط وآداب كتابته؛ المقنع في رسم مصاحف الأمصار لأبي عمرو الداني',
    intro: 'الرسم العثماني هو الطريقة التي كُتبت بها المصاحف في عهد عثمان رضي الله عنه، وفيه حذف وزيادة وإبدال ووصل وفصل يخالف قواعد الإملاء المعتادة أحياناً. والجمهور على وجوب التزامه في كتابة المصحف. أما الضبط (النقط والشكل) فأُضيف بعد ذلك تيسيراً للقراءة الصحيحة.',
    pts: ['الرسم توقيفي أو كالتوقيفي عند الجمهور، فلا يُغيَّر المصحف إلى الإملاء الحديث.', 'من حِكم الرسم احتماله لأكثر من قراءة صحيحة في الكلمة الواحدة.', 'بدأ أبو الأسود الدؤلي بنقط الإعراب حفظاً للسان من اللحن، ثم أضاف نصر بن عاصم ويحيى بن يعمر نقط الإعجام، ثم وضع الخليل بن أحمد الشكل المعروف اليوم.'],
    ev: [[1, 4, 'مالك/ملك'], [96, 4, 'بالقلم'], [68, 1, 'القلم']] },
  { id: 'naskh', t: 'الناسخ والمنسوخ', ref: 'الإتقان للسيوطي، النوع السابع والأربعون: في ناسخه ومنسوخه؛ الناسخ والمنسوخ لأبي جعفر النحاس',
    intro: 'النسخ: رفع حكم شرعي بدليل شرعي متأخر عنه. وهو واقع في القرآن عند جمهور العلماء، ومن حِكمه التدرّج في التشريع ومراعاة مصالح العباد. ولا يثبت النسخ بالاحتمال، بل بنص أو إجماع أو معرفة التاريخ مع تعذّر الجمع.',
    pts: ['لا نسخ في الأخبار والعقائد، وإنما في الأحكام العملية.', 'من أمثلته المشهورة: تحويل القبلة من بيت المقدس إلى الكعبة، والتدرّج في تحريم الخمر.', 'إذا أمكن الجمع بين الآيتين فلا يُصار إلى النسخ.'],
    ev: [[2, 106, 'النسخ/ننسخ'], [2, 144, 'القبلة/بيت المقدس'], [5, 90, 'الخمر/تحريم']] },
  { id: 'muhkam', t: 'المحكم والمتشابه', ref: 'الإتقان للسيوطي، النوع الثالث والأربعون: في المحكم والمتشابه؛ البرهان للزركشي',
    intro: 'وصف الله القرآن كله بأنه محكم بمعنى الإتقان، وكله متشابه بمعنى أنه يشبه بعضه بعضاً في الحسن والصدق. وفي آية آل عمران قسّمه إلى آيات محكمات هن أم الكتاب، وأُخر متشابهات. والراسخون في العلم يردّون المتشابه إلى المحكم، ويقولون: آمنا به كلٌّ من عند ربنا.',
    pts: ['المحكم: ما اتضح معناه ولم يحتمل إلا وجهاً واحداً، والمتشابه: ما احتمل أوجهاً أو خفي معناه.', 'طريقة الراسخين ردّ المتشابه إلى المحكم، وطريقة أهل الزيغ اتباع المتشابه ابتغاء الفتنة.', 'اختلف العلماء في الوقف على لفظ الجلالة في قوله «وما يعلم تأويله إلا الله» أو وصله بما بعده.'],
    ev: [[3, 7, 'المحكم/المتشابه/الراسخون'], [11, 1, 'أحكمت'], [39, 23, 'متشابها']] },
  { id: 'amm', t: 'العام والخاص', ref: 'الإتقان للسيوطي، النوع الخامس والأربعون: في عامه وخاصه؛ البرهان للزركشي',
    intro: 'العام: اللفظ المستغرق لجميع ما يصلح له دفعة واحدة، والخاص: ما دلّ على بعض أفراده. والتخصيص: قصر العام على بعض أفراده بدليل، وقد يكون المخصِّص متصلاً بالآية كالاستثناء والشرط، أو منفصلاً في آية أخرى أو في السنة.',
    pts: ['من صيغ العموم: «كل» و«جميع» والأسماء الموصولة وأسماء الشرط والنكرة في سياق النفي والجمع المعرّف بأل.', 'مثال المخصِّص المتصل: الاستثناء في قوله «إن الإنسان لفي خسر إلا الذين آمنوا».', 'مثال المخصِّص المنفصل: عموم «والمطلقات يتربصن» خصّته آية الحوامل «وأولات الأحمال أجلهن أن يضعن حملهن».'],
    ev: [[103, 2, 'الإنسان/الاستثناء'], [2, 228, 'المطلقات/عام'], [65, 4, 'الحامل/الأحمال']] },
  { id: 'mutlaq', t: 'المطلق والمقيد', ref: 'الإتقان للسيوطي، النوع التاسع والأربعون: في مطلقه ومقيده؛ البرهان للزركشي',
    intro: 'المطلق: اللفظ الدالّ على فرد شائع في جنسه دون قيد، مثل «رقبة». والمقيد: ما قُيّد بوصف أو شرط يقلّل شيوعه، مثل «رقبة مؤمنة». وإذا ورد اللفظ مطلقاً في موضع ومقيداً في آخر، نظر العلماء: هل يُحمل المطلق على المقيد أم يُعمل بكلٍّ في موضعه؟',
    pts: ['إذا اتحد الحكم والسبب حُمل المطلق على المقيد باتفاق، كالدم: أُطلق في آية المائدة وقُيّد بالمسفوح في آية الأنعام.', 'إذا اختلف الحكم والسبب معاً فلا حمل، ويُعمل بكلٍّ في موضعه.', 'إذا اتحد الحكم واختلف السبب ففيه خلاف مشهور، كالرقبة في كفارة القتل قُيّدت بالإيمان وأُطلقت في كفارة الظهار: فحملها الشافعية والمالكية على المقيد، ولم يحملها الحنفية.'],
    ev: [[4, 92, 'مؤمنة/الرقبة'], [58, 3, 'مؤمنة/رقبة'], [6, 145, 'مسفوحا/المسفوح']] },
  { id: 'mantuq', t: 'المنطوق والمفهوم', ref: 'الإتقان للسيوطي، النوع الخمسون: في منطوقه ومفهومه؛ البرهان للزركشي',
    intro: 'المنطوق: ما دلّ عليه اللفظ في محل النطق. والمفهوم: ما دلّ عليه اللفظ لا في محل النطق. وهو نوعان: مفهوم موافقة يكون فيه المسكوت عنه موافقاً للمنطوق في الحكم أو أولى منه، ومفهوم مخالفة يكون فيه المسكوت عنه مخالفاً له.',
    pts: ['مثال مفهوم الموافقة: النهي عن قول «أف» للوالدين يدل بالأولى على تحريم ضربهما وشتمهما.', 'مثال مفهوم المخالفة: الأمر بالتثبت في خبر الفاسق يُفهم منه قبول خبر العدل الثقة.', 'لا يُعمل بمفهوم المخالفة إذا خرج القيد مخرج الغالب، كقوله «وربائبكم اللاتي في حجوركم»، فالربيبة تحرم وإن لم تكن في الحجر عند الجمهور.'],
    ev: [[17, 23, 'التأفيف/الضرب'], [49, 6, 'خبر الواحد/التثبت'], [4, 23, 'حجوركم/الغالب']] },
  { id: 'amthal', t: 'أمثال القرآن', ref: 'الإتقان للسيوطي، النوع السادس والستون: في أمثاله؛ أمثال القرآن لابن القيم',
    intro: 'ضرب الله في القرآن الأمثال ليقرّب المعاني المعقولة بصور محسوسة، ويحثّ على التفكر والاعتبار. وجعل فهمها علامة على العلم فقال: «وتلك الأمثال نضربها للناس وما يعقلها إلا العالمون».',
    pts: ['من الأمثال ما هو مصرّح فيه بلفظ المثل أو التشبيه، كمثل المنافقين بالذي استوقد ناراً.', 'ومنها أمثال كامنة تُفهم من المعنى دون لفظ المثل، وجمل جرت مجرى الأمثال على الألسنة.', 'من فوائدها: التذكير والوعظ، والحث والزجر، وتقرير المراد في العقل وتصويره في صورة المحسوس.'],
    ev: [[29, 43, 'الأمثال/العالمون'], [14, 24, 'النخلة/طيبة'], [2, 17, 'استوقد/مثل']] },
  { id: 'aqsam', t: 'أقسام القرآن', ref: 'الإتقان للسيوطي، النوع السابع والستون: في أقسامه؛ التبيان في أقسام القرآن لابن القيم',
    intro: 'القسم في القرآن لتأكيد الخبر وتقريره في النفوس. وأركانه: المقسَم به، والمقسَم عليه، وأداة القسم (الواو والباء والتاء). وأقسم الله بذاته في مواضع، وأقسم بمخلوقاته لعظمتها ودلالتها عليه.',
    pts: ['لله أن يقسم بما شاء من خلقه، أما المخلوق فلا يقسم إلا بالله.', 'أكثر ما يُقسَم عليه في القرآن: التوحيد، وصدق الرسول ﷺ والقرآن، والجزاء والبعث، وأحوال الإنسان.', 'في قوله «لا أقسم» قولان مشهوران: أن «لا» صلة لتأكيد القسم، أو أنها ردّ لكلام سابق ثم يبدأ القسم، وذهب السعدي إلى أنها للاستفتاح والاهتمام بالمقسم عليه.'],
    ev: [[51, 23, 'أقسم/لحق'], [95, 1, 'أقسم/التين'], [75, 1, 'زائدة/صلة']] },
  { id: 'jadal', t: 'جدل القرآن', ref: 'الإتقان للسيوطي، النوع الثامن والستون: في جدل القرآن؛ البرهان للزركشي',
    intro: 'اشتمل القرآن على أقوى الحجج في إثبات التوحيد والنبوة والبعث، بأسلوب يفهمه العامة ويقنع الخاصة. وأمر الله بالجدال بالتي هي أحسن، وذكر مناظرات الأنبياء لأقوامهم.',
    pts: ['من طرقه: الاستدلال بالبدء على الإعادة، كقوله «قل يحييها الذي أنشأها أول مرة».', 'ومنها دليل التمانع في إثبات الوحدانية: «لو كان فيهما آلهة إلا الله لفسدتا».', 'ومنها إلزام الخصم بما يعجز عنه، كقول إبراهيم عليه السلام: «فإن الله يأتي بالشمس من المشرق فأت بها من المغرب».'],
    ev: [[36, 79, 'أنشأها/الإعادة'], [21, 22, 'لفسدتا/التمانع'], [2, 258, 'المشرق/حاج']] },
  { id: 'mujmal', t: 'المجمل والمبين', ref: 'الإتقان للسيوطي، النوع السادس والأربعون: في مجمله ومبينه؛ البرهان للزركشي',
    intro: 'المجمل: ما لم تتضح دلالته على المراد منه، فيحتاج إلى بيان. والمبين: ما اتضحت دلالته بنفسه أو بغيره. ويقع البيان بالقرآن نفسه، أو بالسنة، فقد قال تعالى: «وأنزلنا إليك الذكر لتبين للناس ما نزل إليهم».',
    pts: ['من المجمل الذي بيّنته السنة: الأمر بإقامة الصلاة وإيتاء الزكاة، فبيّن النبي ﷺ أوقاتها وعددها ومقاديرها.', 'وقد يقع البيان في الآية نفسها، كقوله «من الفجر» بعد «الخيط الأبيض من الخيط الأسود»، وفيه حديث عدي بن حاتم في الصحيحين.', 'لا يجوز تأخير البيان عن وقت الحاجة إلى العمل عند جمهور الأصوليين.'],
    ev: [[16, 44, 'لتبين/البيان'], [2, 187, 'عدي بن حاتم/الخيط الأبيض'], [6, 141, 'حقه/الزكاة']] },
  { id: 'qasas', t: 'قصص القرآن', ref: 'البرهان للزركشي؛ مباحث في علوم القرآن لمناع القطان، باب قصص القرآن',
    intro: 'قصص القرآن أخبار صادقة عن الأمم الماضية والأنبياء والحوادث، سيقت للعبرة لا للتسلية. وسمّاها الله أحسن القصص، وجعل فيها تثبيتاً لفؤاد النبي ﷺ وذكرى للمؤمنين.',
    pts: ['أنواعها: قصص الأنبياء مع أقوامهم، وقصص حوادث وأشخاص غير الأنبياء كأصحاب الكهف وذي القرنين، وحوادث في زمن النبي ﷺ كبدر وأحد.', 'تكرار القصة في القرآن يأتي في كل موضع بفائدة جديدة وسياق مختلف، وفيه بيان البلاغة وتقرير العبرة.', 'من مقاصدها: تقرير التوحيد، وتصديق الأنبياء، والتسلية والتثبيت، والعبرة بعاقبة المكذبين. وقصص الأنبياء مفصّلة في «قصص القرآن» من الموسوعة الموضوعية.'],
    ev: [[12, 3, 'أحسن القصص'], [12, 111, 'عبرة'], [11, 120, 'فؤادك/نثبت']] },
  { id: 'ijazq', t: 'إعجاز القرآن', ref: 'الإتقان للسيوطي، النوع الرابع والستون: في إعجاز القرآن؛ دلائل الإعجاز لعبد القاهر الجرجاني',
    intro: 'تحدّى الله العرب، وهم أهل الفصاحة، أن يأتوا بمثل القرآن، ثم بعشر سور مثله، ثم بسورة واحدة، فعجزوا. وهذا العجز دليل على أنه كلام الله، وأنه المعجزة الباقية للنبي ﷺ.',
    pts: ['مراحل التحدي: بمثل القرآن كله، ثم بعشر سور، ثم بسورة واحدة، وأُخبروا أنهم لن يفعلوا.', 'من وجوه الإعجاز التي ذكرها العلماء: النظم والبلاغة، والإخبار بالغيب، والتشريع المحكم، وسلامته من الاختلاف والتناقض.', 'وأما ما يُعرف بالإعجاز العلمي فله ضوابط عند العلماء، وتفصيله في قسم «الإعجاز العلمي».'],
    ev: [[17, 88, 'بمثله/الإنس والجن'], [11, 13, 'عشر سور'], [2, 23, 'بسورة/تحداهم']] },
  { id: 'tafsir', t: 'التفسير ومناهجه وطبقات المفسرين', ref: 'الإتقان للسيوطي، النوع السابع والسبعون: في معرفة تفسيره وتأويله، والنوع الثمانون: في طبقات المفسرين؛ مقدمة في أصول التفسير لابن تيمية',
    intro: 'التفسير: بيان معاني القرآن والكشف عن مراد الله بقدر الطاقة البشرية. وقد أمر الله بتدبر كتابه، ووضع العلماء له أصولاً: أحسن طرقه تفسير القرآن بالقرآن، ثم بالسنة، ثم بأقوال الصحابة، ثم بأقوال التابعين، ثم بمقتضى لغة العرب.',
    pts: ['التفسير بالمأثور: ما نُقل عن القرآن والسنة والصحابة والتابعين، والتفسير بالرأي: الاجتهاد المنضبط بأصول اللغة والشرع، أما الرأي المجرد عن الدليل فمذموم.', 'من أشهر مفسري الصحابة: ابن عباس، وابن مسعود، وأُبيّ بن كعب، وعلي بن أبي طالب رضي الله عنهم. ومن التابعين: مجاهد، وعكرمة، وسعيد بن جبير، وقتادة، والحسن البصري.', 'ثم جاءت كتب التفسير الجامعة، ومن أعظمها تفسير الطبري، ثم القرطبي، وابن كثير، والبغوي، وهي مضمّنة في مشكاة.'],
    ev: [[38, 29, 'ليدبروا/التدبر'], [4, 82, 'التدبر/اختلافا'], [47, 24, 'أقفالها']] },
  { id: 'adab', t: 'آداب التلاوة وحملة القرآن', ref: 'الإتقان للسيوطي، النوع الخامس والثلاثون: في آداب تلاوته وتاليه؛ التبيان في آداب حملة القرآن للنووي',
    intro: 'لتلاوة القرآن آداب ظاهرة وباطنة، تجمع بين تعظيم كلام الله وتدبره والعمل به. ومن أعظمها: الإخلاص، والطهارة، والاستعاذة، والترتيل، وحضور القلب.',
    pts: ['يُستحب أن يقرأ على طهارة، مستقبلاً القبلة، في مكان نظيف، وأن يستعيذ قبل القراءة.', 'الترتيل والتأني مع التدبر أفضل من الإسراع، والبكاء والخشوع عند القراءة من صفات العلماء.', 'يُسنّ سجود التلاوة عند آيات السجدة، وألا يُقطع حديث القرآن بكلام الناس لغير حاجة.'],
    ev: [[16, 98, 'الاستعاذة/أعوذ'], [17, 109, 'يبكون/البكاء'], [56, 79, 'المطهرون/طاهر']] },
  { id: 'muqaddam', t: 'المقدَّم والمؤخَّر', ref: 'الإتقان للسيوطي، في مقدَّمه ومؤخَّره؛ البرهان للزركشي',
    intro: 'التقديم والتأخير فنٌّ من فنون البلاغة في القرآن، يأتي لأغراض كالاهتمام بالمقدَّم والتشويق وإفادة الحصر ومراعاة الفواصل. وقد ذكر المفسرون في مواضع أن في الآية تقديماً وتأخيراً في ترتيب الكلام لا في ترتيب المعنى.',
    pts: ['الأصل في الكلام إجراؤه على ترتيبه، فلا يُدَّعى التقديم والتأخير إلا بدليل يوجبه من اللغة أو الشرع أو السياق.', 'من أمثلته عند بعض المفسرين: «ولم يجعل له عوجا قيِّما» أي أنزله قيِّماً ولم يجعل له عوجاً، و«ولولا كلمة سبقت من ربك لكان لزاماً وأجل مسمى».', 'ومنه قوله «إني متوفيك ورافعك إليّ»، وقد اختلف المفسرون في معنى الوفاة ووجه الترتيب فيها.'],
    ev: [[18, 1, 'تقديم/التقديم/قيما'], [20, 129, 'لزاما/أجل مسمى'], [3, 55, 'متوفيك/رافعك']] },
  { id: 'mushkil', t: 'مشكل القرآن وموهم الاختلاف', ref: 'الإتقان للسيوطي، في مشكل القرآن وما يوهم الاختلاف والتناقض؛ تأويل مشكل القرآن لابن قتيبة؛ دفع إيهام الاضطراب عن آي الكتاب للشنقيطي',
    intro: 'القرآن كله من عند الله، وقد نفى عنه الاختلاف: «ولو كان من عند غير الله لوجدوا فيه اختلافاً كثيراً». وقد يظنّ بعض الناس في آيات تعارضاً في الظاهر، وقد عُني العلماء بجمع ما أُشكل وبيان وجه الجمع بين الآيات.',
    pts: ['قواعد دفع الإيهام: الجمع بين النصين، أو حمل كل منهما على حال أو زمان أو مقام يختلف عن الآخر، أو حمل أحدهما على المجاز.', 'مثال: «فلا أنساب بينهم يومئذ ولا يتساءلون» مع «وأقبل بعضهم على بعض يتساءلون»؛ فُسّر بأن يوم القيامة مواقف متعددة، ففي بعضها لا يتساءلون وفي بعضها يتساءلون.', 'مثال آخر: «كلٌّ من عند الله» مع «ما أصابك من سيئة فمن نفسك»؛ فالأول في الخلق والتقدير، والثاني في السبب والكسب.'],
    ev: [[23, 101, 'يتساءلون/أنساب'], [37, 27, 'يتساءلون'], [4, 79, 'من نفسك/من عند الله']] },
  { id: 'wujuh', t: 'الوجوه والنظائر', ref: 'الإتقان للسيوطي، في الوجوه والنظائر؛ الأشباه والنظائر في القرآن لمقاتل بن سليمان؛ نزهة الأعين النواظر لابن الجوزي',
    intro: 'الوجوه: اللفظ المشترك الذي يُستعمل في معانٍ متعددة بحسب السياق، كلفظ «الأمة». والنظائر: الألفاظ المتواطئة التي تدل على معنى واحد. وقد صُنّفت في هذا العلم كتب، منها كتاب مقاتل بن سليمان وكتاب ابن الجوزي.',
    pts: ['معرفة الوجوه تعين المفسر على تحديد المعنى المراد في السياق، ولا يُستغنى فيها عن القرائن.', 'من أمثلة لفظ «الأمة»: الجماعة من الناس، والإمام القدوة كقوله «إن إبراهيم كان أمة قانتاً لله»، والدين والملة كقوله «إنا وجدنا آباءنا على أمة»، والمدة والحين كقوله «إلى أمة معدودة».', 'ليس لأحد أن يفسّر اللفظ بمعنى من معانيه دون نظر في السياق وأقوال أهل التفسير.'],
    ev: [[16, 120, 'أمة/قانتا'], [43, 22, 'أمة/ملة'], [11, 8, 'أمة معدودة']] },
  { id: 'fadail', t: 'فضائل القرآن', ref: 'الإتقان للسيوطي، في فضائل القرآن وخواصه؛ فضائل القرآن لأبي عبيد القاسم بن سلام؛ التبيان في آداب حملة القرآن للنووي',
    intro: 'للقرآن فضل عظيم على سائر الكلام، فهو كلام الله وآخر الكتب وأفضلها، وبه هداية الخلق وشفاء الصدور. وقد جاءت النصوص في فضل تلاوته وتعلمه وتعليمه وحفظه والعمل به، وفي بيان منزلة أهله.',
    pts: ['في صحيح البخاري عن عثمان رضي الله عنه أن النبي ﷺ قال: «خيركم من تعلّم القرآن وعلّمه».', 'وفي صحيح مسلم أنه ﷺ قال: «اقرؤوا القرآن فإنه يأتي يوم القيامة شفيعاً لأصحابه».', 'وفي الصحيحين أنه ﷺ قال: «الماهر بالقرآن مع السفرة الكرام البررة، والذي يقرؤه ويتتعتع فيه وهو عليه شاق له أجران».'],
    ev: [[35, 29, 'يتلون/كتاب الله'], [59, 21, 'جبل/خاشعا'], [17, 9, 'أقوم/يهدي']] },
  { id: 'waqf', t: 'الوقف والابتداء', ref: 'النشر في القراءات العشر لابن الجزري، باب الوقف والابتداء؛ الإتقان للسيوطي، في معرفة الوقف والابتداء؛ القطع والائتناف لأبي جعفر النحاس',
    intro: 'الوقف: قطع الصوت عن الكلمة زمناً يتنفس فيه القارئ عادةً بنية استئناف القراءة. والابتداء: الشروع في القراءة بعد قطع أو وقف. وهما علم يعين على فهم المعنى وصحة الأداء، وقد جعله العلماء من أصول القراءة.',
    pts: ['أقسام الوقف عند كثير من المقرئين: تام يحسن الوقف عليه والابتداء بما بعده، وكافٍ، وحسن، وقبيح لا يجوز تعمّد الوقف عليه لأنه يغيّر المعنى أو يفسده.', 'روت أم سلمة رضي الله عنها أن النبي ﷺ كان يقطع قراءته آية آية، فالوقف على رؤوس الآي سنّة عند جمع من أهل العلم.', 'في رواية حفص عن عاصم سكتات لطيفة دون تنفس، منها ما في سورة الكهف «ولم يجعل له عوجا» وسورة يس «من مرقدنا».'],
    ev: [[2, 2, 'الوقف/لا ريب فيه'], [3, 7, 'الوقف/والراسخون'], [36, 52, 'مرقدنا/السكت']] },
  { id: 'asmaa', t: 'أسماء القرآن وسوره', ref: 'الإتقان للسيوطي، في أسماء القرآن وأسماء السور؛ البرهان للزركشي، في أسماء القرآن',
    intro: 'للقرآن الكريم أسماء وأوصاف كثيرة جاءت في كتاب الله، أشهرها القرآن والكتاب والفرقان والذكر والتنزيل. وقد عُني العلماء بجمعها وبيان دلالتها، كما عُنوا بأسماء السور وما ورد فيها من الأحاديث والآثار.',
    pts: ['من أسمائه الواردة في التنزيل: القرآن «إنا أنزلناه قرآنا عربيا»، والكتاب «ذلك الكتاب لا ريب فيه»، والفرقان «تبارك الذي نزّل الفرقان على عبده»، والذكر «إنا نحن نزلنا الذكر وإنا له لحافظون»، والتنزيل «وإنه لتنزيل رب العالمين».', 'ومن أوصافه في الآيات: النور والهدى والشفاء والرحمة والموعظة والروح، وفي كل وصف منها وجه من وجوه فضله وأثره في القلوب.', 'ورد في الأحاديث تسمية بعض السور، ومنه قوله ﷺ: «اقرؤوا الزهراوين: البقرة وسورة آل عمران» رواه مسلم.', 'وقد يكون للسورة الواحدة أكثر من اسم، فالفاتحة تسمى أم الكتاب والسبع المثاني، والتوبة تسمى براءة.'],
    ev: [[12, 2, 'قرآنا/عربيا'], [25, 1, 'الفرقان/نزل'], [15, 87, 'السبع المثاني/والقرآن العظيم']] },
  { id: 'munasabat', t: 'علم المناسبات', ref: 'البرهان للزركشي، في ذكر مناسبة الآيات والسور؛ الإتقان للسيوطي، في مناسبات الآيات والسور؛ نظم الدرر في تناسب الآيات والسور للبقاعي',
    intro: 'المناسبة: الارتباط والصلة بين آية وآية، أو سورة وسورة، أو فاتحة السورة وخاتمتها. وهو علم يكشف جانباً من بلاغة نظم القرآن وإحكام ترتيبه، وقد ذكر الزركشي والسيوطي أن أبا بكر النيسابوري من أوائل من اشتهر بإظهاره.',
    pts: ['من أنواعها: مناسبة الآية لما قبلها، ومناسبة أول السورة لآخر ما قبلها، ومناسبة اسم السورة لمقصودها.', 'ترتيب الآيات في السور توقيفي، وأما ترتيب السور ففيه خلاف بين القول بالتوقيف والقول بالاجتهاد، وقد سبق في باب جمع القرآن.', 'مثّل بعضهم بأن الفاتحة ختمت بسؤال الهداية «اهدنا الصراط المستقيم»، وافتُتحت البقرة بقوله «ذلك الكتاب لا ريب فيه هدى للمتقين» كأنه جواب لذلك الطلب.', 'ينبّه العلماء إلى أن المناسبة اجتهاد في فهم النظم لا يُقطع به، فلا يُتكلَّف الربط حيث لا يظهر، ولا يُجعل أصلاً في الحكم على النص.'],
    ev: [[1, 6, 'اهدنا الصراط المستقيم/الهداية'], [2, 2, 'ذلك الكتاب/هدى'], [2, 286, 'آمن الرسول/خاتمة']] },
  { id: 'ihtibak', t: 'الاحتباك', ref: 'الإتقان للسيوطي، في الإيجاز والإطناب؛ البرهان للزركشي، في الحذف',
    intro: 'الاحتباك: أن يُحذف من أول الكلام ما أُثبت نظيره في آخره، ويُحذف من آخره ما أُثبت نظيره في أوله، فيدل كل طرف على ما حُذف من الآخر. وأصله من حَبْك الثوب أي إحكام نسجه، وهو من أدق فنون الإيجاز بالحذف في البلاغة.',
    pts: ['من أشهر أمثلته قوله تعالى «فئة تقاتل في سبيل الله وأخرى كافرة»: حُذف من الأولى «مؤمنة» لدلالة «كافرة» عليه، وحُذف من الثانية «تقاتل في سبيل الطاغوت» لدلالة الأولى عليه.', 'ومنه «جعل لكم الليل لتسكنوا فيه والنهار مبصرا»: حُذف من الأول «لتبصروا فيه» ومن الثاني «لتسكنوا فيه»، فدل كل طرف على نظيره.', 'فائدته الإيجاز مع تمام البيان، وتحريك الذهن لإدراك المحذوف من القرينة.']
    ,
    ev: [[3, 13, 'فئتين/كافرة'], [10, 67, 'لتسكنوا فيه/مبصرا']] },
  { id: 'gharib', t: 'غريب القرآن', ref: 'الإتقان للسيوطي، في معرفة غريبه؛ مفردات ألفاظ القرآن للراغب الأصفهاني؛ نزهة القلوب للسجستاني',
    intro: 'غريب القرآن: الألفاظ التي يخفى معناها على من لم يقف على لغة العرب ودلالاتها. وقد عُني به الصحابة والتابعون، وعلى رأسهم عبد الله بن عباس ترجمان القرآن، ثم تتابعت فيه المصنفات.',
    pts: ['ذكر السيوطي في الإتقان مسائل نافع بن الأزرق لابن عباس عن غريب القرآن، وفيها يفسّر الكلمة ويستشهد على معناها بشعر العرب.', 'من أشهر المصنفات فيه: غريب القرآن لابن قتيبة، ونزهة القلوب لأبي بكر السجستاني، ومفردات ألفاظ القرآن للراغب الأصفهاني.', 'مثال التوقف في الغريب: لما قرأ عمر رضي الله عنه «وفاكهة وأبا» وسأل عن معنى «الأب»، ثم قال: «نُهينا عن التكلف»، كما في صحيح البخاري عن أنس رضي الله عنه.', 'يُفسَّر الغريب بما صحّ من النقل عن الصحابة والتابعين وبما تدل عليه لغة العرب وسياق الآية، لا بمجرد الرأي.'],
    ev: [[80, 31, 'الأب/وفاكهة'], [2, 19, 'الصيب/كصيب']] },
  { id: 'fawasil', t: 'الفواصل ورؤوس الآي', ref: 'الإتقان للسيوطي، في فواصل الآي؛ البيان في عد آي القرآن لأبي عمرو الداني؛ البرهان للزركشي',
    intro: 'الفاصلة: كلمة آخر الآية، وهي كقافية الشعر وسجعه في الموقع لا في الحقيقة، وقد فرّق جمع من العلماء بين الفاصلة القرآنية والسجع الصناعي. ولها أثر في عدّ الآي وفي بلاغة النظم.',
    pts: ['عدد آيات القرآن على العدّ الكوفي المنسوب إلى أبي عبد الرحمن السلمي عن علي رضي الله عنه ستة آلاف ومئتان وست وثلاثون آية، وللمدارس الأخرى عدٌّ يخالفه في بعض المواضع.', 'من أغراض الفاصلة مراعاة نظم الآي: كحذف الضمير في «ما ودّعك ربك وما قلى» أي وما قلاك، مراعاةً لما قبله وما بعده.', 'ومنه تأخير الفاعل في «فأوجس في نفسه خيفة موسى» مراعاةً لرؤوس الآي، مع وضوح المعنى.'],
    ev: [[93, 3, 'ودعك/قلى'], [20, 67, 'فأوجس/خيفة']] },
  { id: 'ijaz', t: 'الإيجاز والإطناب', ref: 'الإتقان للسيوطي، في الإيجاز والإطناب؛ البرهان للزركشي، في الإيجاز والإطناب',
    intro: 'الإيجاز: جمع المعاني الكثيرة في ألفاظ قليلة. والإطناب: زيادة اللفظ على المعنى لفائدة. وهما بابان من أبواب البلاغة يُعرف بهما حسن الإيراد ومطابقة الكلام لمقتضى الحال.',
    pts: ['الإيجاز نوعان: إيجاز قِصَر لا حذف فيه، كقوله تعالى «ولكم في القصاص حياة»، وإيجاز حذف، كقوله «واسأل القرية» أي أهل القرية.', 'من فوائد الإطناب التفصيل بعد الإجمال، كقوله تعالى في جواب موسى عليه السلام «هي عصاي أتوكأ عليها وأهشّ بها على غنمي ولي فيها مآرب أخرى».', 'ومنه ذكر الخاص بعد العام تنبيهاً على فضله، كقوله «حافظوا على الصلوات والصلاة الوسطى».'],
    ev: [[2, 179, 'القصاص/حياة'], [12, 82, 'القرية/واسأل'], [2, 238, 'الصلاة الوسطى']] },
  { id: 'iltifat', t: 'الالتفات', ref: 'الإتقان للسيوطي، في الالتفات؛ البرهان للزركشي، في الالتفات',
    intro: 'الالتفات: نقل الكلام من أسلوب إلى أسلوب آخر، من تكلم أو خطاب أو غيبة، تجديداً لنشاط السامع وتنبيهاً له. وهو من فنون البلاغة التي أكثر العلماء من تتبعها في القرآن.',
    pts: ['من أشهر أمثلته سورة الفاتحة: «الحمد لله رب العالمين الرحمن الرحيم مالك يوم الدين» بأسلوب الغيبة، ثم «إياك نعبد وإياك نستعين» بأسلوب الخطاب.', 'ومنه الانتقال من الخطاب إلى الغيبة في قوله «حتى إذا كنتم في الفلك وجرين بهم بريح طيبة».', 'ومنه الانتقال من الغيبة إلى الخطاب في قوله «وقالوا اتخذ الرحمن ولداً * لقد جئتم شيئاً إدّاً».'],
    ev: [[1, 5, 'إياك نعبد/الالتفات'], [10, 22, 'الفلك/وجرين بهم']] },
  { id: 'kinaya', t: 'الكناية والتعريض', ref: 'الإتقان للسيوطي، في الكناية والتعريض؛ البرهان للزركشي، في الكناية والتعريض',
    intro: 'الكناية: لفظ أُريد به لازم معناه مع جواز إرادة المعنى الأصلي. والتعريض: أن يُمال بالكلام إلى جانب يدل على غرض لا يُصرَّح به. وللقرآن في ذلك أدب رفيع في التعبير عما يُستحى من ذكره.',
    pts: ['من الكناية «ولا تجعل يدك مغلولة إلى عنقك ولا تبسطها كل البسط»، كنايةً عن البخل والإسراف.', 'ومنها قوله تعالى «أو لامستم النساء»، وقد فسّره ابن عباس رضي الله عنه بالجماع كنايةً، وفي الآية خلاف بين العلماء في المراد بالملامسة.', 'ومن التعريض قوله «ولا جناح عليكم فيما عرّضتم به من خطبة النساء» في المعتدّات.'],
    ev: [[17, 29, 'مغلولة/يدك'], [2, 235, 'عرضتم/خطبة النساء'], [5, 6, 'لامستم/النساء']] },
  { id: 'majaz', t: 'المجاز والاستعارة', ref: 'الإتقان للسيوطي، في مجازه؛ البرهان للزركشي، في الحقيقة والمجاز؛ مجاز القرآن لأبي عبيدة معمر بن المثنى',
    intro: 'المجاز: استعمال اللفظ في غير ما وُضع له لعلاقة مع قرينة تمنع إرادة المعنى الأصلي، والاستعارة مجاز علاقته المشابهة. واختلف العلماء في وقوعه في القرآن، فذهب الجمهور إلى وقوعه، ومنعه بعضهم كابن تيمية وابن القيم والشنقيطي.',
    pts: ['من أمثلة الاستعارة قوله تعالى «واخفض لهما جناح الذل من الرحمة»، شبّه التواضع والرفق بخفض جناح الطائر.', 'ومنها «واشتعل الرأس شيباً»، شبّه انتشار الشيب في الرأس باشتعال النار.', 'ومنه قوله تعالى في الجدار «يريد أن ينقضّ» مما يراه القائلون بالمجاز إسناداً مجازياً، إذ الإرادة للعاقل.', 'من منع المجاز رأى أن ما سُمّي مجازاً هو حقيقة في سياقه، وأن هذا التقسيم حادث بعد القرون الأولى، وذكر ذلك ابن تيمية في الإيمان وغيره.'],
    ev: [[17, 24, 'جناح الذل'], [19, 4, 'اشتعل الرأس شيبا'], [18, 77, 'جدارا يريد']] },
  { id: 'tashbih', t: 'التشبيه', ref: 'الإتقان للسيوطي، في تشبيهه واستعاراته؛ البرهان للزركشي، في التشبيه',
    intro: 'التشبيه: إلحاق أمر بآخر في وصف مشترك بأداة لغرض. وأركانه أربعة: المشبَّه والمشبَّه به والأداة ووجه الشبه، ويكثر في القرآن لتقريب المعنى وإيضاحه للذهن.',
    pts: ['من التشبيه التمثيلي قوله تعالى «مثلهم كمثل الذي استوقد ناراً فلما أضاءت ما حوله ذهب الله بنورهم».', 'ومنه «والذين كفروا أعمالهم كسراب بقيعة يحسبه الظمآن ماءً حتى إذا جاءه لم يجده شيئاً»، تشبيه لأعمالهم بسراب لا ينفع.', 'ومن التشبيه البليغ ما حُذفت أداته ووجه شبهه كقوله «هنّ لباس لكم وأنتم لباس لهنّ»، أي في الستر والملابسة.'],
    ev: [[24, 39, 'سراب بقيعة'], [2, 187, 'لباس لهن'], [2, 17, 'استوقد نارا']] },
  { id: 'takrar', t: 'التكرار في القرآن', ref: 'الإتقان للسيوطي، في التكرار؛ البرهان للزركشي، في التكرار؛ أسرار التكرار في القرآن للكرماني',
    intro: 'التكرار: إعادة اللفظ أو المعنى لفائدة كالتوكيد والتقرير والتنبيه والتذكير. وقد عُني العلماء بتوجيه المكرَّر في القرآن وبيان أسراره، ومن أشهر ما صُنّف في ذلك كتاب أسرار التكرار في القرآن للكرماني.',
    pts: ['من أشهر التكرار قوله تعالى «فبأي آلاء ربكما تكذبان» في سورة الرحمن، وقد تكرر إحدى وثلاثين مرة بعد تعداد النعم.', 'ومنه «ويل يومئذ للمكذبين» في سورة المرسلات، وتكرر عشر مرات.', 'ومنه «ولقد يسّرنا القرآن للذكر فهل من مدّكر» في سورة القمر، وتكرر أربع مرات بعد ذكر كل قصة.'],
    ev: [[55, 13, 'فبأي آلاء'], [77, 15, 'ويل يومئذ'], [54, 17, 'ولقد يسرنا']] },
  { id: 'irab', t: 'إعراب القرآن', ref: 'الإتقان للسيوطي، في إعرابه؛ البرهان للزركشي، في معرفة الإعراب؛ إعراب القرآن للنحاس؛ مشكل إعراب القرآن لمكي بن أبي طالب؛ التبيان في إعراب القرآن للعكبري',
    intro: 'الإعراب: تغيّر أواخر الكلم لاختلاف العوامل الداخلة عليها لفظاً أو تقديراً، وهو فرع عن المعنى، فبه يتبيّن الفاعل من المفعول والمبتدأ من الخبر. وقد عُني العلماء بإعراب القرآن لأنه يوضح المعنى ويدفع الإشكال، ومن أشهر ما صُنّف فيه إعراب القرآن للنحاس، ومشكل إعراب القرآن لمكي بن أبي طالب، والتبيان في إعراب القرآن للعكبري.',
    pts: ['الإعراب فرع المعنى، فلا يصح وجه إعرابي يخالف المقصود من الآية، وهذا أصل يردّ إليه المفسر والمعرب ما اختلف فيه.', 'من أمثلة أثر الإعراب في المعنى قوله تعالى «إنما يخشى الله من عباده العلماء»، فلفظ الجلالة مفعول به و«العلماء» فاعل، وقد قُرئ شاذاً برفع لفظ الجلالة ونصب «العلماء» فيتغيّر المعنى.', 'ومنه «أن الله بريء من المشركين ورسوله» برفع «ورسوله» على الابتداء، ويُروى أن لحناً في قراءة هذه الآية بالجر كان من أسباب وضع ضبط الإعراب في المصحف.', 'ومن القراءات المتواترة التي يتغير بها الإعراب قوله تعالى «فتلقى آدم من ربه كلمات»، فقد قرأ الجمهور برفع «آدم» على الفاعلية ونصب «كلمات»، وقرأ ابن كثير بنصب «آدم» ورفع «كلمات»، والمعنى متقارب.'],
    ev: [[35, 28, 'يخشى الله من عباده العلماء'], [9, 3, 'بريء من المشركين'], [2, 37, 'فتلقى آدم']] },
  { id: 'tajwid', t: 'أحكام التجويد', ref: 'النشر في القراءات العشر لابن الجزري؛ التمهيد في علم التجويد لابن الجزري؛ الإتقان للسيوطي، في آداب التلاوة',
    intro: 'التجويد لغةً: التحسين، واصطلاحاً: إعطاء كل حرف حقَّه ومستحقَّه من الصفات والمخارج والأحكام. وهو من تمام الأمر الإلهي بترتيل القرآن، وأصوله مأخوذة بالتلقي والمشافهة عن القرّاء المتصلة أسانيدهم بالنبي ﷺ.',
    pts: ['قال تعالى «ورتل القرآن ترتيلاً»، ورُوي عن علي رضي الله عنه تفسير الترتيل بأنه تجويد الحروف ومعرفة الوقوف.', 'للنون الساكنة والتنوين أربعة أحكام: الإظهار كقوله «من آمن»، والإدغام كقوله «من يقول»، والإقلاب كقوله «أنبئهم»، والإخفاء كقوله «أنتم».', 'للمدّ أنواع، منها المدّ الطبيعي ومقداره حركتان، وهو الذي لا تقوم ذات الحرف إلا به، ومنها المدّ المتصل والمنفصل إذا جاء بعد حرف المدّ همز.', 'لا يُؤخذ التجويد من الكتب وحدها، بل بالتلقّي من مقرئ متقن، وكتب التجويد تضبط القواعد وتحفظها.'],
    ev: [[73, 4, 'ورتل القرآن'], [2, 33, 'أنبئهم'], [35, 15, 'أنتم الفقراء']] },
  { id: 'fawatih', t: 'فواتح السور والحروف المقطعة', ref: 'الإتقان للسيوطي، في فواتح السور؛ البرهان للزركشي، في فواتح السور',
    intro: 'افتُتحت تسع وعشرون سورة بحروف مقطّعة، وهي بغير تكرار أربعة عشر حرفاً: ا ل م ص ر ك ه ي ع ط س ح ق ن. وللعلماء في معناها أقوال مشهورة، وقد عدّها كثير منهم من المتشابه الذي لا يُجزم بمعناه.',
    pts: ['من العلماء من رأى أنها من المتشابه الذي استأثر الله بعلمه، فلا تُفسَّر بمعنى معيّن.', 'وقيل: هي أسماء للسور التي افتُتحت بها، وقيل: هي أسماء لله تعالى أو للقرآن.', 'وقيل: هي تنبيه على إعجاز القرآن، فهو مؤلَّف من حروف العرب التي يعرفونها ومع ذلك عجزوا عن الإتيان بمثله.', 'ومما يُلحظ في هذه الفواتح أن يعقبها في أكثر السور ذكرُ القرآن أو الكتاب، كقوله «الم ذلك الكتاب لا ريب فيه».'],
    ev: [[2, 1, 'الحروف المقطعة/فواتح السور'], [19, 1, 'كهيعص'], [42, 1, 'حم']] },
  { id: 'mubham', t: 'المبهمات في القرآن', ref: 'الإتقان للسيوطي، في المبهمات؛ البرهان للزركشي، في المبهمات؛ التعريف والإعلام فيما أُبهم في القرآن من الأسماء والأعلام للسهيلي',
    intro: 'المبهمات: ما أُبهم في القرآن من أسماء الأشخاص والأماكن والأزمنة والأعداد، فجاء بوصفه أو نسبته ولم يُسمَّ بعينه. وقد صنّف فيه السهيلي «التعريف والإعلام»، وعقد له السيوطي والزركشي بابين في كتابيهما. والمقصود من الإبهام في الغالب العبرةُ والموعظة لا الشخص، فتبقى الآية عامة المعنى ويُستفاد منها لكل من كان على مثل الحال.',
    pts: ['الأصل في المبهم أن يُترك على إبهامه، ولا يُعيَّن إلا بدليل صحيح من الكتاب أو السنة، لأن أكثر ما رُوي في تعيينه عن التابعين ومن بعدهم، وفي بعضه خلاف كثير.', 'من فوائد الإبهام: الاكتفاء بما هو مقصود من العبرة، وستر من لا فائدة في ذكره، وإفادة العموم ليدخل في الحكم كل من كان على الوصف نفسه.', 'ومما أُبهم في القرآن «الذي حاجّ إبراهيم في ربه»، وقد ذكر المفسرون أنه النمروذ، فهو بيان من أقوال أهل التفسير لا نصٌّ في الآية.', 'ومنه «الذي مرّ على قرية»، قال فريق: هو عزير، وقال آخرون: هو إرمياء، فاختُلف في تعيينه، وهذا يؤيد القاعدة السابقة في ترك الجزم بما لا دليل عليه.', 'ومنه «رجل مؤمن من آل فرعون» و«رجل من أقصى المدينة يسعى»، وقد ذكر المفسرون في تسميتهما أقوالاً، منها حزقيل، ونقلوا في ذلك الخلاف.', 'ومنه «ملك يأخذ كل سفينة غصباً» في قصة الخضر، وللمفسرين في اسمه أقوال، وقد ذكر القرطبي منها هدد بن بدد والجلندي.', 'ومما يُستفاد من هذا الباب أن عدم معرفة الاسم لا يضر بفهم الآية ولا يقدح في العمل بها، وأن الاشتغال بتعيين المبهمات بلا سند مما يُعدّ من فضول العلم.'],
    ev: [[2, 258, 'نمروذ/نمرود'], [2, 259, 'عزير/إرميا'], [40, 28, 'حزقيل/خبرك'], [28, 20, 'حزقيل بن صبورا/حزقيل'], [18, 79, 'هدد بن بدد/الجلندي']] },
  { id: 'istifham', t: 'الاستفهام في القرآن وأغراضه', ref: 'الإتقان للسيوطي، في الخبر والإنشاء وأقسام الكلام؛ البرهان للزركشي، في أساليب القرآن؛ مفتاح العلوم للسكاكي، في الاستفهام',
    intro: 'الاستفهام: طلب العلم بشيء لم يكن معلوماً من قبل، وأدواته الهمزة وهل وما ومن ومتى وأيان وكيف وأين وأنّى وكم وأيّ. وهو في القرآن كثير، لكنه في الأغلب لا يُراد به حقيقة الاستخبار لأن علم الله محيط بكل شيء، وإنما يخرج إلى أغراض بلاغية يعرفها السياق، كالتقرير والإنكار والتوبيخ والتنبيه والتعجّب.',
    pts: ['الاستفهام الحقيقي لا يكون من الله تعالى لأنه عالم بكل شيء، فإذا وقع في كلامه حُمل على غرض بلاغي يدل عليه المقام، وهذا ما نصّ عليه أهل البلاغة والتفسير.', 'من أغراضه التقرير، وهو حمل المخاطب على الإقرار بما يعرفه، كقوله تعالى «ألست بربكم قالوا بلى»، فالسؤال لإقامة الحجة على الإقرار لا لطلب الجواب.', 'ومنها الإنكار والتوبيخ، كقوله «أفلا يتدبرون القرآن»، أي كيف لا يتدبرونه، وهو إنكار لتركهم التدبر وتوبيخ عليه.', 'ومنها الاستفهام عن العلة والحكمة على سبيل الاستعلام، كقول الملائكة «أتجعل فيها من يفسد فيها»، وقد نبّه المفسرون إلى أن الملائكة لا تعترض، وإنما سألت لتعلم الحكمة.', 'ومنها التنبيه على دلائل القدرة والتذكير بها، كقوله «أفرأيتم ما تمنون»، يلفت إلى خلق الإنسان ليُقام به الدليل على البعث.', 'ومنها التهديد والتخويف، كقوله «أفلا تتقون»، أي أفلا تخافون عقابه، وهو أسلوب يجمع الحجة والوعيد.', 'ومنها التحقير والتهويل والتعجّب ولكل منها شواهد في السور، والمرجع في تعيين الغرض إلى السياق وقرائن الكلام وأقوال المفسرين.'],
    ev: [[7, 172, 'ألست بربكم'], [4, 82, 'أفلا يتدبرون'], [2, 30, 'أتجعل فيها'], [56, 58, 'أفرأيتم ما تمنون'], [10, 31, 'أفلا تتقون'], [75, 36, 'أيحسب الإنسان']] },
  { id: 'adawat', t: 'معاني الأدوات (حروف المعاني)', ref: 'الإتقان للسيوطي، في معاني الأدوات التي يحتاج إليها المفسر؛ البرهان للزركشي، في معرفة الأدوات؛ مغني اللبيب لابن هشام الأنصاري',
    intro: 'حروف المعاني: أدوات تدل على معنى في غيرها، كالباء وإلى وبلى وكلّا ولعلّ، وبها تتحدد دلالة التراكيب. وقد أفرد لها العلماء مصنفات، منها «مغني اللبيب» لابن هشام، وأوصى السيوطي المفسر بمعرفة الأدوات لأن الغفلة عنها تُدخل الخطأ في فهم الآية والاستنباط منها.',
    pts: ['«بلى» حرف جواب يختص بإبطال النفي، فيكون ما بعده إثباتاً لما نُفي، كقوله تعالى «بلى من أسلم وجهه لله»، وقد فسّرها القرطبي بأنها ردّ عليهم وتكذيب.', '«كلّا» حرف ردع وزجر في الأغلب، يُنفى به ما قبله، كقوله «كلا سيعلمون»، وقد تأتي بمعنى حقاً عند بعضهم، فيحتاج إلى النظر في السياق.', '«إلى» لانتهاء الغاية، ومن مسائلها ما اختلفوا فيه في آية الوضوء: هل تدخل المرافق في الغسل، وقد بسط القرطبي الخلاف فيها.', '«أو» تأتي للتخيير والإباحة والتنويع والشك وغيرها، ويحدد المعنى السياق، كما في «أو جاء أحد منكم من الغائط» فهي للتنويع بين أسباب الحدث.', '«لعلّ» في كلام الله تعالى للتعليل والترجّي المنسوب إلى المخاطبين، كقوله «لعلكم تعقلون»، أي لكي تعلموا معانيه كما ذكر القرطبي.', '«مثنى وثلاث ورباع» ألفاظ معدولة عن أعداد مكررة، ولذلك مُنعت من الصرف، وقد جاءت في آية النكاح، ومعرفة أصلها اللغوي من تمام فهم الآية.', 'والتزام معاني الأدوات من جملة ما اشترطه أهل العلم فيمن يتصدى للتفسير والاستنباط، لأن الخطأ في الأداة يغيّر الحكم.'],
    ev: [[2, 112, 'بلى'], [78, 4, 'كلا سيعلمون'], [5, 6, 'إلى المرافق'], [5, 6, 'أو جاء أحد منكم'], [12, 2, 'لعلكم تعقلون'], [4, 3, 'مثنى وثلاث']] },
  { id: 'amrnahy', t: 'الأمر والنهي ودلالاتهما', ref: 'الإتقان للسيوطي، في الخبر والإنشاء وأقسام الكلام؛ البرهان للزركشي، في أساليب القرآن؛ كتب أصول الفقه في مباحث الأمر والنهي',
    intro: 'الأمر: طلب فعل الشيء على وجه الاستعلاء، والنهي: طلب الكفّ عن الشيء على وجه الاستعلاء، وهما من أقسام الإنشاء الطلبي. وقد بحثهما الأصوليون والمفسرون لأن عليهما مدار التكاليف، وللعلماء كلام في دلالة صيغتهما: هل هي للوجوب والتحريم أصلاً، وما القرائن التي تصرفها إلى غير ذلك من المعاني.',
    pts: ['الأصل عند جمهور الأصوليين أن الأمر المطلق للوجوب ما لم تصرفه قرينة، وأن النهي المطلق للتحريم، وفي المسألة تفصيل وخلاف مبسوط في كتب الأصول.', 'من أمثلة الأمر الذي معناه الوجوب «وأقيموا الصلاة»، وقد قال القرطبي: أمر معناه الوجوب ولا خلاف فيه.', 'وقد يخرج الأمر عن الوجوب إلى الإباحة، كقوله تعالى «وإذا حللتم فاصطادوا»، فالأمر هنا بعد حظر، ونقل القرطبي أنه أمر إباحة بإجماع.', 'وقد يخرج إلى التهديد، كقوله تعالى «اعملوا ما شئتم»، ونقل القرطبي عن ابن بحر أنه أمر تهديد، أي بعد ما علمتم الوعيد فاعملوا ما شئتم فستجازون.', 'ومن أغراضه الندب والإرشاد، كقوله تعالى «فكاتبوهم إن علمتم فيهم خيراً»، وقد بسط المفسرون الخلاف في دلالة الأمر فيها.', 'والنهي كقوله تعالى «فلا تقل لهما أف»، وقد ذكر الأصوليون أنه ينبّه على تحريم الإيذاء بأقل الألفاظ، فيُفهم منه تحريم ما هو أشدّ منه من باب أولى.', 'والمرجع في تعيين دلالة الصيغة إلى السياق والقرائن وأقوال أهل التفسير والأصول، ولا يُجزم بأحد المعاني دون دليل.'],
    ev: [[2, 43, 'أقيموا الصلاة/وأقيموا'], [5, 2, 'وإذا حللتم فاصطادوا/فاصطادوا'], [41, 40, 'اعملوا ما شئتم'], [24, 33, 'فكاتبوهم'], [17, 23, 'فلا تقل لهما أف/أف']] },
  { id: 'khabar', t: 'الخبر وأغراضه في القرآن', ref: 'الإتقان للسيوطي، في الخبر والإنشاء وأقسام الكلام؛ البرهان للزركشي، في أساليب القرآن؛ مفتاح العلوم للسكاكي، في الخبر',
    intro: 'الخبر: الكلام الذي يحتمل الصدق والكذب لذاته، والأصل فيه أن يُلقى لإفادة المخاطب الحكم أو لازمه. وكل خبر في القرآن صدق، لأنه كلام الله تعالى، لكنه قد يخرج عن أصل الإفادة إلى أغراض بلاغية يدل عليها السياق، كالأمر والنهي وإظهار الضعف والتحسّر والتحذير.',
    pts: ['من الخبر ما يُراد به الأمر، كقوله تعالى «والمطلقات يتربصن بأنفسهن»، وقد قال القرطبي: وهذا خبر والمراد الأمر.', 'ومنه «والوالدات يرضعن أولادهن حولين كاملين»، وقد نقل القرطبي أنه خبر معناه الأمر على الوجوب لبعض الوالدات وعلى الندب لبعضهن، ونقل قولاً بأنه خبر عن المشروعية.', 'ومن أغراض الخبر إظهار الضعف والتحسّر، كقول امرأة عمران «رب إني وضعتها أنثى»، فليس القصد إعلام الله بما يعلمه، وإنما هو إظهار الحال بين يديه، وقد شرح القرطبي سبب قولها.', 'ومنه الخبر الذي يُقصد به التذكير بالحقيقة الكبرى والتخويف، كقوله تعالى «كل نفس ذائقة الموت»، وقد قال ابن كثير في تفسيرها إنه إخبار عام يعم جميع الخليقة.', 'ومنه الإخبار بما هو معلوم لتنزيله منزلة المجهول لتنبيه الغافل، كقوله «إنك ميت وإنهم ميتون»، وقد ذكر القرطبي أنه خطاب للنبي ﷺ يخبره بموته وموتهم.', 'والتمييز بين الخبر الحقيقي والخبر الذي يُراد به غيره باب مهم للمفسر، لأنه يؤثر في استنباط الأحكام، كما في آيتي العدة والرضاع.'],
    ev: [[2, 228, 'والمراد الأمر/يتربصن'], [2, 233, 'خبر معناه الأمر/والوالدات يرضعن'], [3, 36, 'إني وضعتها أنثى'], [3, 185, 'كل نفس ذائقة الموت'], [39, 30, 'إنك ميت']] },
  { id: 'qasr', t: 'القصر والحصر', ref: 'الإتقان للسيوطي، في أساليب القرآن؛ البرهان للزركشي، في أساليب القرآن؛ مفتاح العلوم للسكاكي، في القصر؛ مغني اللبيب لابن هشام، في معاني إنما وإلا',
    intro: 'القصر: تخصيص شيء بشيء بطريق مخصوص، ويسمى الحصر والاختصاص، وطرقه المشهورة: النفي والاستثناء كقوله «ما... إلا»، وأداة «إنما»، والعطف بـ«لا» و«بل» و«لكن»، وتقديم ما حقه التأخير. وهو من أساليب البلاغة التي يُستنبط منها كثير من المعاني، وقد عدّه العلماء من علوم المعاني.',
    pts: ['من طرق القصر النفي والاستثناء، كقوله تعالى «وما محمد إلا رسول»، فهو قصر الموصوف على الصفة، وقد ذكر القرطبي إعراب الآية وسبب نزولها.', 'ومنه «ما على الرسول إلا البلاغ»، وقد قال القرطبي في معناها: أي ليس له الهداية والتوفيق، وإنما عليه البلاغ، وفي هذا ردّ على من ظنّ غير ذلك.', 'ومن طرق القصر «إنما»، كقوله تعالى «إنما يخشى الله من عباده العلماء»، وقد سبق في باب الإعراب أن الإعراب يؤثر في معناها.', 'ومنه «إنما أنت منذر»، وقد فسّره القرطبي بأن المراد أنك معلّم ومخوّف، وليس عليك إلا ذلك.', 'ومن طرقه تقديم ما حقه التأخير، كقوله تعالى «إياك نعبد»، فقد نقل القرطبي أن المفعول قُدِّم اهتماماً، وذكر أهل البلاغة أنه يفيد الاختصاص أيضاً، فلا يُعبد غيره.', 'وتحديد نوع القصر ومقصوده يرجع فيه إلى السياق والمقام، وقد يكون حقيقياً أو إضافياً، فالإضافي يقصر الشيء على غيره بالنسبة إلى معتقد المخاطب لا على الإطلاق.'],
    ev: [[3, 144, 'وما محمد إلا رسول'], [5, 99, 'ما على الرسول إلا البلاغ'], [35, 28, 'إنما يخشى الله'], [13, 7, 'إنما أنت منذر'], [1, 5, 'إياك نعبد']] },
];
const ULUM_BOOKS = ['qurtubi', 'ibnkathir', 'tabari', 'baghawi', 'saadi'];
function ulumExcerpt(t, kw) {
  const s = String(t || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(); if (!s) return '';
  const DI = /[\u064B-\u0652\u0670\u0640]/; let pl = '', pos = []; for (let i = 0; i < s.length; i++) if (!DI.test(s[i])) { pl += s[i]; pos.push(i); }
  const k0 = String(kw).replace(/[\u064B-\u0652\u0670\u0640]/g, ''); const f = pl.indexOf(k0); if (f < 0) return ''; const at = pos[f];
  let a = Math.max(s.lastIndexOf('.', at), s.lastIndexOf('،', Math.max(0, at - 160)), at - 260); a = a < 0 ? 0 : a + 1;
  let b = s.indexOf('.', at + kw.length); if (b < 0 || b - at > 420) b = Math.min(s.length, at + 360);
  return (a > 0 ? '… ' : '') + s.slice(a, b + 1).trim() + (b + 1 < s.length ? ' …' : '');
}
async function ulumEvidence(el) {
  const [s, a, kw] = el.dataset.ev.split('|'); const S = +s, A = +a;
  let mu = '', q = null;
  try { mu = (await tafsir('muyassar', S))[A] || ''; } catch (e) {}
  for (const w of kw.split('/')) { for (const k of ULUM_BOOKS) { try { const t = (await tafsir(k, S))[A]; const x = ulumExcerpt(t, w); if (x) { q = [k, x]; break; } } catch (e) {} } if (q) break; }
  const bk = q && TF.find(b => b.key === q[0]);
  el.innerHTML = (mu ? `<p class="u-mu"><b>التفسير الميسر:</b> <span class="notranslate">${esc(String(mu).replace(/<[^>]+>/g, ''))}</span></p>` : '') +
    (q ? `<figure class="qs-quote u-q"><blockquote class="notranslate">${esc(q[1])}</blockquote><figcaption><b>${esc(bk.title)}</b> · <span>عند تفسير</span> <span>${esc(ref(idxOf(S, A)))}</span></figcaption></figure>` : '');
}
/* بيانات WAZIFA في mods/wazifa.js: تُحمَّل عند أول فتح للقسم */
/* ================= وظيفة الإنسان في القرآن الكريم (#wazifa)
   الآيات من المصحف المضمّن، والتفسير الميسر ونقول المفسرين بلفظها من data/t،
   ونصوص الأحاديث مقتطعة بلفظها من الكتب الستة المضمّنة (data/hadith) بترقيمها. */
function wazifa() {
  if (!needMod('wazifa')) return;
  const Z = WAZIFA, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const dig = k => LANG === 'ar' ? String(k).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) : k;
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 9); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayahHTML(i, null, false)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const ayCard = ([t, r, kw, nt]) => `<article class="wz-ay"><h4>${t}</h4><div class="u-ref">${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}</div>
    <div class="th-ay">${ays(r)}</div><p class="wz-note">${esc(nt)}</p>
    <details class="wz-tf"><summary>التفسير</summary><div class="u-tf" data-ev="${r[0]}|${r[1]}|${esc(kw)}"><p class="muted small">جارٍ تحميل التفسير…</p></div></details></article>`;
  const hCard = h => `<article class="wz-h" id="wzh-${h.id}"><h4>${h.t}</h4>
    <blockquote class="wz-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="wz-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="wz-tx"><span>رواه</span> <b>${bk(h.b)}</b> <span class="num">(${dig(h.k)})</span></p>
    ${h.gr || h.dg ? `<p class="wz-gr"><span>درجته</span> ${h.gr ? `<em class="wz-badge">${h.gr}</em>` : ''}${h.dg ? `<span class="wz-dg">${esc(h.dg.replace(/[؛\s]+$/, ''))}</span>` : ''}</p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote wz-q"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<p class="wz-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.a))}</figcaption></figure>`; };
  const evLink = ev => Array.isArray(ev) ? refLink(idxOf(ev[0], ev[1])) : `<a href="#wazifa" data-wzh="${ev}">${esc(Z.h[ev].t)}</a>`;
  const send = () => `<section class="wz-send"><h3>ماذا أقدّم لحياتي؟</h3><p class="muted">خلاصة عملية من النصوص السابقة، كل بند بدليله:</p>
    <ol class="wz-list">${Z.send.map(([t, d, ev]) => `<li><b>${t}</b><p>${esc(d)}</p><span class="wz-ev"><span>الدليل</span> ${evLink(ev)}</span></li>`).join('')}</ol></section>`;
  const body = c => `<p class="u-intro">${esc(c.d)}</p>
    <h3 class="wz-st">الآيات</h3><div class="wz-grid">${c.ay.map(ayCard).join('')}</div>
    ${c.q.length ? `<h3 class="wz-st">أقوال المفسرين</h3><div class="wz-grid">${c.q.map(qCard).join('')}</div>` : ''}
    ${c.h.length ? `<h3 class="wz-st">من السنة الصحيحة</h3><div class="wz-grid">${c.h.map(k => hCard(Z.h[k])).join('')}</div>` : ''}
    ${c.send ? send() : ''}`;
  const nAy = Z.ch.reduce((t, c) => t + c.ay.length, 0), nQ = Z.ch.reduce((t, c) => t + c.q.length, 0);
  V(`<div class="stack ulum wz">
    <section class="u-hero wz-hero"><span class="eyebrow">اكتشف وتأمّل</span><h1>وظيفة الإنسان في القرآن الكريم</h1>
      <p class="lead">لماذا خُلق الإنسان؟ وما وظيفته في الأرض؟ الجواب من القرآن الكريم بآياته وتفسيرها من أمهات كتب التفسير، والسنة الصحيحة بتخريجها، في تسعة أبواب ختامها «يا ليتني قدّمت لحياتي».</p>
      <div class="wz-stats"><span><b class="num">${n(Z.ch.length)}</b> <span>أبواب</span></span><span><b class="num">${n(nAy)}</b> <span>آية</span></span><span><b class="num">${n(Object.keys(Z.h).length)}</b> <span>أحاديث</span></span><span><b class="num">${n(nQ)}</b> <span>نقلاً</span></span></div></section>
    <aside class="panel wz-sum"><h2>خلاصة القرآن في وظيفة الإنسان</h2><p>وظيفة الإنسان في القرآن ترجع إلى أصل واحد هو عبادة الله، وتتفرع عنه وظائف: أن يكون خليفة يعمر الأرض بالحق والعدل، وأن يحمل الأمانة، وأن يجتاز الابتلاء بحسن العمل، وأن يشكر النعم، وأن يصلح نفسه بالتزكية وغيره بالدعوة، وأن يقدّم لحياته الباقية قبل أن يقول: يا ليتني قدّمت لحياتي.</p></aside>
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${Z.ch.map((c, i) => `<li${c.hl ? ' class="wz-hl"' : ''}><a href="#wazifa" data-wzj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${Z.ch.map((c, i) => `<details class="u-ch panel wz-ch${c.hl ? ' wz-layt' : ''}" id="wz-${c.id}"${i === 0 || c.hl ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight">${body(c)}</div></details>`).join('')}
    <p class="muted small">نصوص الآيات من المصحف، والتفسير الميسر ونقول المفسرين بلفظها من كتب التفسير المضمّنة، ونصوص الأحاديث من الكتب الستة المضمّنة بترقيمها وأحكامها كما وردت، والتمهيدات والفوائد صياغة موجزة.</p>
  </div>`);
  const go = el => { const d = el.closest('details.wz-ch'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-wzj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#wz-' + a.dataset.wzj)); });
  $$('[data-wzh]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#wzh-' + a.dataset.wzh)); });
  $$('.wz-tf').forEach(d => d.addEventListener('toggle', () => { if (d.open) d.querySelectorAll('.u-tf[data-ev]:not([data-done])').forEach(el => { el.dataset.done = 1; ulumEvidence(el); }); }));
}
views.wazifa = wazifa;
function ulum() {
  V(`<div class="stack ulum">
    <section class="u-hero"><span class="eyebrow">ابحث وحقّق</span><h1>علوم القرآن</h1><p class="lead">أبواب مسلسلة في علوم القرآن، لكل باب تمهيد موجز ومراجعه من أمهات الكتب، ثم شواهده من الآيات بنصها، وتفسيرها من الميسّر بنصه، ونقل بلفظه من كتب التفسير المضمّنة. وتُضاف أبواب جديدة تباعاً.</p></section>
    <nav class="panel u-index" aria-label="فهرس الأبواب"><h2>فهرس الأبواب</h2><ol>${ULUM.map((c, i) => `<li><a href="#ulum" data-uj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${ULUM.map((c, i) => `<details class="u-ch panel" id="u-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">الباب ${n(i + 1)}: ${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.intro)}</p>
      <h3>مسائل الباب</h3><ol class="u-pts">${c.pts.map(x => `<li>${esc(x)}</li>`).join('')}</ol>
      <h3>الشواهد من القرآن وأقوال المفسرين</h3>
      ${c.ev.map(([s, a, kw]) => { const ix = idxOf(s, a); return `<div class="u-ev"><div class="u-ref">${refLink(ix)}</div>${ayahHTML(ix, null, false)}<div class="u-tf" data-ev="${s}|${a}|${esc(kw)}"><p class="muted small">جارٍ تحميل التفسير…</p></div></div>`; }).join('')}
      <p class="u-src"><b>المراجع:</b> ${esc(c.ref)}.</p></div></details>`).join('')}
    <p class="muted small">التمهيد ومسائل الباب تلخيص لما في المراجع المذكورة مع كل باب، والآيات من المصحف بنصها، والتفسير منقول بلفظه من الكتب المضمّنة في مشكاة.</p>
  </div>`);
  const load = d => { if (d.open) d.querySelectorAll('.u-tf[data-ev]:not([data-done])').forEach(el => { el.dataset.done = 1; ulumEvidence(el); }); };
  $$('.u-ch').forEach(d => { d.addEventListener('toggle', () => load(d)); load(d); });
  $$('[data-uj]').forEach(a => a.onclick = e => { e.preventDefault(); const d = $('#u-' + a.dataset.uj); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
}


/* ================= أقسام موضوعية: أدعية القرآن، والمرأة في القرآن، والرجل في القرآن
   لكل مدخل: آياته من المصحف بنصها، وتفسيرها من الميسّر بنصه، ونقل بلفظه من كتب التفسير المضمّنة عند الآية (سبب النزول أو المناسبة)، ثم تمهيد موجز أو طريقة الاستعمال. */
const THEMES = {
  duaa: { t: 'أدعية القرآن', ey: 'احفظ وتعبّد', ic: 'i-hands',
    lead: 'كل دعاء في القرآن الكريم بموضوعه، ومن دعا به ومناسبته، وسبب نزوله أو ما نزل فيه منقولاً بلفظه من كتب التفسير، ثم كيف تستعمله في يومك.',
    note: 'نص الدعاء من المصحف، والتفسير من الميسّر، والنقل بلفظه من كتب التفسير المضمّنة. وما في «كيف تستعمله» إرشاد عام، وما نُسب فيه إلى السنة فمن الصحيحين أو السنن كما هو مذكور.',
    groups: [
      ['الهداية والثبات', [
        ['اهدنا الصراط المستقيم', 'دعاء الفاتحة، يقرؤه المسلم في كل ركعة', [1, 6, 7], 'الإرشاد/أرشدنا/الهداية', 'أعظم دعاء وأجمعه: سؤال الهداية إلى طريق الحق والثبات عليه.', 'يُقرأ في كل ركعة من الصلاة، فاستحضر معناه وأنت تقرؤه، وادعُ به في سجودك وخارج الصلاة.'],
        ['ربنا لا تزغ قلوبنا بعد إذ هديتنا', 'دعاء الراسخين في العلم', [3, 8], 'الراسخ/تزغ', 'سؤال الثبات على الهداية وطلب الرحمة.', 'ادعُ به عند الفتن والشبهات، وبعد طاعة تخشى أن تفتر عنها.'],
        ['ربنا أتمم لنا نورنا واغفر لنا', 'دعاء المؤمنين يوم القيامة', [66, 8], 'نورهم/الصراط/أتمم', 'يدعو به المؤمنون حين يُطفأ نور المنافقين على الصراط.', 'ادعُ به راجياً تمام النور يوم القيامة، ومع التوبة النصوح التي ذُكرت قبله في الآية.'],
      ]],
      ['المغفرة والتوبة', [
        ['ربنا ظلمنا أنفسنا', 'دعاء آدم وزوجه بعد الأكل من الشجرة', [7, 23], 'آدم/الكلمات', 'اعتراف بالذنب وطلب المغفرة والرحمة، وهو من الكلمات التي تلقّاها آدم من ربه في قول جمع من المفسرين.', 'ادعُ به بعد كل ذنب، معترفاً نادماً عازماً على ألا تعود.'],
        ['رب إني ظلمت نفسي فاغفر لي', 'دعاء موسى عليه السلام بعد قتل القبطي', [28, 16], 'القبطي/ظلمت', 'توبة سريعة واعتراف صادق، فغفر الله له.', 'ادعُ به حين تقع في خطأ، ولا تؤخر التوبة.'],
        ['لا إله إلا أنت سبحانك إني كنت من الظالمين', 'دعاء يونس عليه السلام في بطن الحوت', [21, 87, 88], 'يونس/الظلمات', 'توحيد وتسبيح واعتراف، فاستجاب الله له ونجّاه من الغم.', 'في سنن الترمذي من حديث سعد بن أبي وقاص أن النبي ﷺ قال إنه لم يدعُ بها رجل مسلم في شيء قط إلا استجاب الله له. فادعُ به في الكرب والضيق.'],
        ['ربنا اغفر لنا ذنوبنا وإسرافنا في أمرنا', 'دعاء الربيين الذين قاتلوا مع الأنبياء', [3, 147], 'ربيون/إسرافنا', 'طلب المغفرة والثبات والنصر معاً.', 'ادعُ به عند الشدة، وقدّم الاستغفار بين يدي حاجتك.'],
        ['ربنا اغفر لنا ولإخواننا الذين سبقونا بالإيمان', 'دعاء من جاء بعد المهاجرين والأنصار', [59, 10], 'غلا/سبقونا', 'دعاء للمؤمنين السابقين، وسؤال سلامة القلب من الغل.', 'ادعُ به لوالديك ولمن سبقك من المؤمنين، وتعاهد به قلبك.'],
        ['رب اغفر لي ولوالدي ولمن دخل بيتي مؤمناً', 'دعاء نوح عليه السلام', [71, 28], 'نوح/ولوالدي', 'دعاء جامع لنفسه ووالديه والمؤمنين والمؤمنات.', 'ادعُ به لك ولوالديك ولأهل بيتك وللمسلمين.'],
      ]],
      ['الدنيا والآخرة', [
        ['ربنا آتنا في الدنيا حسنة وفي الآخرة حسنة', 'دعاء من يجمع خيري الدنيا والآخرة', [2, 201], 'حسنة', 'أجمع دعاء لخير الدنيا والآخرة والوقاية من النار.', 'في الصحيحين من حديث أنس أنه كان أكثر دعاء النبي ﷺ. وفي سنن أبي داود أنه ﷺ كان يقوله بين الركنين في الطواف.'],
        ['ربنا ما خلقت هذا باطلاً سبحانك', 'دعاء أولي الألباب المتفكرين', [3, 191, 194], 'الألباب/تفكر', 'تفكّر في الخلق ينتهي إلى سؤال الوقاية من النار والمغفرة وحسن الخاتمة.', 'في الصحيحين من حديث ابن عباس أن النبي ﷺ قرأ هذه الآيات من آخر آل عمران حين قام من الليل. فاقرأها عند قيامك وتفكّر فيها.'],
        ['ربنا اصرف عنا عذاب جهنم', 'من دعاء عباد الرحمن', [25, 65, 66], 'غراما', 'خوف من النار مع عمل صالح وقيام بالليل.', 'ادعُ به في قيام الليل، فقد ذُكر في الآية قبله: «والذين يبيتون لربهم سجداً وقياماً».'],
        ['رب ابنِ لي عندك بيتاً في الجنة', 'دعاء امرأة فرعون', [66, 11], 'آسية/امرأة فرعون', 'آثرت جوار الله على قصر فرعون، فضربها الله مثلاً للذين آمنوا.', 'ادعُ به عند الابتلاء في سبيل الحق، واطلب الجار قبل الدار.'],
        ['توفني مسلماً وألحقني بالصالحين', 'دعاء يوسف عليه السلام في تمام النعمة', [12, 101], 'يوسف/توفني', 'شكر على النعمة وسؤال حسن الخاتمة.', 'ادعُ به عند تمام النعم، ولا تغترّ بها.'],
      ]],
      ['الصبر والنصر', [
        ['ربنا أفرغ علينا صبراً وثبت أقدامنا', 'دعاء جيش طالوت عند لقاء جالوت', [2, 250], 'جالوت/طالوت', 'سؤال الصبر والثبات والنصر عند لقاء العدو.', 'ادعُ به عند الامتحانات والمواقف الصعبة.'],
        ['ربنا أفرغ علينا صبراً وتوفنا مسلمين', 'دعاء سحرة فرعون بعد إيمانهم', [7, 126], 'السحرة', 'ثبتوا على الإيمان أمام وعيد فرعون.', 'ادعُ به حين تُبتلى في دينك.'],
        ['ربنا لا تجعلنا فتنة للقوم الظالمين', 'دعاء قوم موسى المؤمنين', [10, 85, 86], 'فتنة', 'توكّل على الله وسؤال النجاة من تسلّط الظالمين.', 'ادعُ به حين تخاف ظلماً، مع التوكل الذي بدأ به الدعاء.'],
        ['ربنا عليك توكلنا وإليك أنبنا', 'دعاء إبراهيم والذين معه', [60, 4, 5], 'إبراهيم/أسوة', 'توكل وإنابة وطلب المغفرة.', 'ادعُ به قبل كل أمر مهم.'],
      ]],
      ['الأسرة والذرية والوالدان', [
        ['رب ارحمهما كما ربياني صغيراً', 'دعاء للوالدين أمر الله به', [17, 24], 'الوالدين/ارحمهما', 'جزء من الأمر ببر الوالدين وخفض الجناح لهما.', 'ادعُ به لوالديك أحياءً وأمواتاً، في صلاتك وكل وقت.'],
        ['ربنا هب لنا من أزواجنا وذرياتنا قرة أعين', 'دعاء عباد الرحمن', [25, 74], 'قرة', 'سؤال صلاح الأهل والذرية والإمامة في الخير.', 'ادعُ به لأسرتك، ومع الزواج وعند الحمل والولادة.'],
        ['رب هب لي من لدنك ذرية طيبة', 'دعاء زكريا عليه السلام في محراب مريم', [3, 38], 'زكريا/المحراب', 'رأى كرامة الله لمريم فسأل الولد الصالح.', 'ادعُ به لطلب الذرية، فقد بشّره الله بيحيى.'],
        ['رب لا تذرني فرداً وأنت خير الوارثين', 'دعاء زكريا عليه السلام', [21, 89, 90], 'زكريا', 'استجاب الله له ووهب له يحيى وأصلح له زوجه.', 'ادعُ به لطلب الذرية، مع المسارعة في الخيرات كما ذكرت الآية.'],
        ['رب اجعلني مقيم الصلاة ومن ذريتي', 'دعاء إبراهيم عليه السلام', [14, 40, 41], 'إبراهيم/مقيم الصلاة', 'سأل لنفسه وذريته إقامة الصلاة، والمغفرة له ولوالديه وللمؤمنين.', 'ادعُ به لنفسك وأولادك، وعلّمه لهم.'],
        ['رب أوزعني أن أشكر نعمتك التي أنعمت عليّ وعلى والديّ', 'دعاء من بلغ أشده وبلغ أربعين سنة', [46, 15], 'أربعين/أشده', 'شكر وعمل صالح وصلاح الذرية وتوبة.', 'ادعُ به عند بلوغ الأربعين وفي كل نعمة.'],
      ]],
      ['العلم والعمل والشكر', [
        ['رب زدني علماً', 'دعاء علّمه الله نبيه ﷺ', [20, 114], 'علما/وحيه', 'ذكر العلماء أن الله لم يأمر نبيه ﷺ بطلب الزيادة من شيء إلا من العلم.', 'ادعُ به قبل الدرس والقراءة والمذاكرة.'],
        ['رب اشرح لي صدري ويسر لي أمري', 'دعاء موسى عليه السلام قبل ذهابه إلى فرعون', [20, 25, 28], 'فرعون/اشرح/عقدة', 'سأل انشراح الصدر وتيسير الأمر وفصاحة اللسان.', 'ادعُ به قبل الكلام والتدريس والمقابلات والمهمات الصعبة.'],
        ['ربنا تقبل منا إنك أنت السميع العليم', 'دعاء إبراهيم وإسماعيل وهما يرفعان قواعد البيت', [2, 127, 128], 'القواعد/البيت', 'يعملان أعظم عمل ويسألان القبول.', 'ادعُ به بعد كل عمل صالح، ولا تغترّ بعملك.'],
        ['رب أوزعني أن أشكر نعمتك', 'دعاء سليمان عليه السلام لما سمع النملة', [27, 19], 'النملة/أوزعني', 'شكر على النعمة وسؤال العمل الصالح.', 'ادعُ به كلما تجددت لك نعمة.'],
        ['رب هب لي حكماً وألحقني بالصالحين', 'دعاء إبراهيم عليه السلام', [26, 83, 85], 'حكما/لسان صدق/الحكم/العلم', 'سأل العلم والصلاح والذكر الحسن والجنة.', 'ادعُ به لنفسك في طلب العلم والذكر الحسن.'],
        ['رب أدخلني مدخل صدق وأخرجني مخرج صدق', 'دعاء علّمه الله نبيه ﷺ', [17, 80], 'الهجرة/المدينة', 'ذكر جماعة من المفسرين أنه نزل في الهجرة من مكة إلى المدينة.', 'ادعُ به عند الانتقال إلى عمل أو بلد أو مرحلة جديدة.'],
      ]],
      ['الكرب والحاجة', [
        ['أني مسني الضر وأنت أرحم الراحمين', 'دعاء أيوب عليه السلام', [21, 83, 84], 'أيوب', 'دعاء بأدب عظيم، فكشف الله ضره وآتاه أهله ومثلهم معهم.', 'ادعُ به في المرض والبلاء، مع الصبر.'],
        ['رب إني لما أنزلت إليّ من خير فقير', 'دعاء موسى عليه السلام في مدين', [28, 24], 'مدين/فقير', 'قاله بعد أن سقى للمرأتين، وهو غريب جائع، ففتح الله له.', 'ادعُ به عند الحاجة إلى رزق أو عمل أو زوج صالح.'],
        ['ربنا آتنا من لدنك رحمة وهيئ لنا من أمرنا رشداً', 'دعاء أصحاب الكهف', [18, 10], 'الكهف/الفتية', 'لجؤوا إلى الله حين ضاقت بهم الأرض.', 'ادعُ به عند الحيرة في أمر، مع الاستخارة.'],
        ['رب إني أعوذ بك أن أسألك ما ليس لي به علم', 'دعاء نوح عليه السلام بعد غرق ابنه', [11, 47], 'ابنه/نوح', 'تأدّب مع الله وتسليم لحكمه.', 'ادعُ به حين يُغلق عنك أمر تمنيته.'],
      ]],
      ['الاستعاذة والتحصين', [
        ['رب أعوذ بك من همزات الشياطين', 'دعاء علّمه الله نبيه ﷺ', [23, 97, 98], 'همزات', 'استعاذة من وساوس الشياطين وحضورهم.', 'ادعُ به عند الغضب والوسوسة وقبل الأعمال.'],
        ['ربنا لا تؤاخذنا إن نسينا أو أخطأنا', 'خواتيم سورة البقرة', [2, 286], 'قد فعلت/نسينا', 'في صحيح مسلم من حديث ابن عباس أن الله قال عند كل دعوة منها: قد فعلت.', 'في الصحيحين من حديث أبي مسعود: من قرأ الآيتين من آخر سورة البقرة في ليلة كفتاه. فاقرأهما كل ليلة.'],
        ['قل أعوذ برب الفلق، قل أعوذ برب الناس', 'المعوّذتان', [113, 1, 5], 'لبيد/سحر/الفلق', 'استعاذة من شر الخلق والحسد والسحر والوسواس.', 'في صحيح البخاري من حديث عائشة أن النبي ﷺ كان إذا أوى إلى فراشه نفث في كفيه بالإخلاص والمعوذتين ومسح بهما جسده. وفي سنن أبي داود والترمذي قراءتها ثلاثاً صباحاً ومساءً.'],
      ]],
    ] },
  nisaa: { t: 'ركن المرأة في القرآن', ey: 'اكتشف وتأمّل', ic: 'i-flower',
    lead: 'ركنٌ جامع للمرأة كما ذكرها القرآن الكريم: النساء اللاتي ذكرهن وقصصهن، ومكانتها وحقوقها، وأحوالها وأحكامها، وما شرعه الله لحمايتها وصون كرامتها، كلٌّ بآياته وتفسيره ونقل بلفظه من كتب التفسير.',
    note: 'نص الآيات من المصحف، والتفسير من الميسّر، والنقل بلفظه من كتب التفسير المضمّنة، وأقربها لأحكام النساء «الجامع لأحكام القرآن» للقرطبي. والتمهيد تلخيص موجز، وتفصيل الأحكام ومذاهب الفقهاء في كتب الفقه.',
    groups: [
      ['نساء ذكرهن القرآن', [
        ['مريم ابنة عمران', 'المرأة الوحيدة المذكورة باسمها في القرآن، وسُمّيت سورة باسمها', [3, 42, 43], 'مريم/اصطفاك', 'اصطفاها الله وطهّرها على نساء العالمين، وكانت عابدة قانتة، وولدت عيسى عليه السلام بلا أب آية للناس.', ''],
        ['امرأة عمران أم مريم', 'نذرت ما في بطنها لخدمة بيت الله', [3, 35, 37], 'حنة/محررا', 'نذرت حملها لله، فتقبّل الله منها مريم بقبول حسن وأنبتها نباتاً حسناً.', ''],
        ['زوج آدم عليه السلام', 'أم البشر', [2, 35], 'حواء', 'أسكنها الله الجنة مع آدم، ثم تابا معاً فتاب الله عليهما.', ''],
        ['زوج إبراهيم عليه السلام', 'بُشّرت بإسحاق ومن وراء إسحاق يعقوب', [11, 71, 73], 'سارة/فضحكت', 'بشّرتها الملائكة بالولد على كبر، فعجبت، فقالوا: أتعجبين من أمر الله.', ''],
        ['أم موسى عليه السلام', 'أوحى الله إليها فألقت ابنها في اليم', [28, 7, 13], 'أم موسى/فارغا', 'ربط الله على قلبها، وردّ إليها ابنها وفاءً بوعده.', ''],
        ['أخت موسى عليه السلام', 'تتبّعت أخاها ودلّت على أمه', [28, 11, 12], 'قصيه/أخته', 'مثال لحسن التصرّف والحكمة في الموقف الصعب.', ''],
        ['امرأة فرعون', 'ضربها الله مثلاً للذين آمنوا', [66, 11], 'آسية', 'آمنت في قصر أعتى الطغاة، وسألت بيتاً عند الله في الجنة.', ''],
        ['ابنتا صاحب مدين', 'الحياء والعفة وحسن الاختيار', [28, 23, 26], 'تمشي على استحياء/مدين', 'سقى لهما موسى، فجاءته إحداهما تمشي على استحياء، وأشارت على أبيها باستئجار القوي الأمين.', ''],
        ['ملكة سبأ', 'ملكة عاقلة شاورت قومها ثم أسلمت', [27, 32, 44], 'بلقيس/أفتوني', 'استشارت قومها ولم تستبدّ، وانتهت إلى الإسلام مع سليمان لله رب العالمين.', ''],
        ['امرأة العزيز', 'راودت يوسف ثم اعترفت بالحق', [12, 23, 51], 'راودته/حصحص', 'قصتها عبرة في الفتنة والعفة، وانتهت باعترافها: «الآن حصحص الحق».', ''],
        ['امرأة نوح وامرأة لوط', 'مثل للذين كفروا', [66, 10], 'خانتاهما', 'كانتا تحت نبيين صالحين فلم يغنيا عنهما من الله شيئاً، فالنجاة بالعمل لا بالنسب.', ''],
        ['المجادلة خولة بنت ثعلبة', 'سمع الله قولها من فوق سبع سماوات', [58, 1, 4], 'خولة/تجادلك', 'جادلت في شأن زوجها حين ظاهر منها، فنزلت أحكام الظهار.', ''],
        ['امرأة أبي لهب', 'حمّالة الحطب', [111, 4, 5], 'حمالة الحطب/أم جميل', 'كانت تؤذي النبي ﷺ، فذكر الله جزاءها.', ''],
        ['أمهات المؤمنين', 'زوجات النبي ﷺ', [33, 32, 34], 'نساء النبي', 'خاطبهن الله بالتقوى وحسن القول والقرار في البيوت وإقامة الصلاة.', ''],
        ['براءة أم المؤمنين عائشة', 'حادثة الإفك', [24, 11, 12], 'عائشة/الإفك', 'أنزل الله براءتها في آيات تُتلى، وأدّب المؤمنين في التثبت من الأخبار.', ''],
      ]],
      ['نساء أخريات في قصص القرآن', [
        ['هاجر أم إسماعيل', 'أسكنها إبراهيم بوادٍ غير ذي زرع عند البيت', [14, 37], 'هاجر/غير ذي زرع', 'ترك إبراهيم عليه السلام زوجه وولده بوادٍ لا زرع فيه عند البيت المحرم، ودعا لهما، فكان من صبرها وتوكلها على الله بدءُ عمارة مكة.', ''],
        ['امرأة زكريا عليه السلام', 'وُهب لها يحيى بعد العقم والكبر', [3, 40], 'عاقر/امرأتي', 'كانت عاقراً وقد بلغ زكريا الكبر، فوهب الله لهما يحيى، آيةً على أن قدرة الله لا تحدّها الأسباب.', ''],
        ['بنات لوط عليه السلام', 'دعا قومه إلى النكاح الحلال', [11, 78], 'بناتي', 'قال لوط عليه السلام لقومه: «هؤلاء بناتي هن أطهر لكم»، يدعوهم إلى الزواج الحلال بدل الفاحشة، وقال كثير من المفسرين: أراد نساء أمته.', ''],
        ['التي نقضت غزلها', 'مثلٌ لمن ينقض العهد بعد توكيده', [16, 92], 'غزلها/خرقاء', 'ضرب الله بها المثل لمن ينقض عهده بعد توكيده، كمن تغزل غزلها ثم تنقضه أنكاثاً.', ''],
        ['حفصة وعائشة رضي الله عنهما', 'حفظ أسرار البيت والتوبة إلى الله', [66, 3, 5], 'حفصة', 'أسرّ النبي ﷺ إلى بعض أزواجه حديثاً فأفشته، فدعا الله الاثنتين إلى التوبة، وفي ذلك أدب حفظ أسرار البيت.', ''],
        ['المرأة التي وهبت نفسها للنبي ﷺ', 'حكم من خصائص النبي ﷺ', [33, 50], 'وهبت', 'أحلّ الله لنبيه ﷺ امرأةً مؤمنة إن وهبت نفسها له، خالصةً له من دون المؤمنين، فهو حكم من خصائصه ﷺ.', ''],
      ]],
      ['مكانتها وحقوقها', [
        ['المساواة في الأجر والجزاء', 'الرجل والمرأة في العمل الصالح سواء', [3, 195], 'ذكر أو أنثى/أم سلمة', 'لا يضيع الله عمل عامل من ذكر أو أنثى.', ''],
        ['صفات المؤمنين والمؤمنات', 'عشر صفات مشتركة', [33, 35], 'المسلمين والمسلمات/أم سلمة', 'ذكر الله الرجال والنساء معاً في عشر صفات وأعدّ لهم مغفرة وأجراً عظيماً.', ''],
        ['الحياة الطيبة', 'جزاء العمل الصالح مع الإيمان', [16, 97], 'حياة طيبة', 'وعد بالحياة الطيبة لكل من عمل صالحاً من ذكر أو أنثى.', ''],
        ['النهي عن وأد البنات', 'تكريم الأنثى منذ ولادتها', [81, 8, 9], 'الموءودة', 'أبطل الإسلام عادة الجاهلية في دفن البنات أحياء.', ''],
        ['حق المهر', 'صداق المرأة حق لها', [4, 4], 'صدقاتهن/نحلة', 'المهر عطية واجبة للمرأة لا يأخذ منه أحد إلا برضاها.', ''],
        ['حقها في الميراث', 'نصيب مفروض', [4, 7], 'نصيب/الأقربون', 'جعل الله للنساء نصيباً مفروضاً من الميراث.', ''],
        ['المعاشرة بالمعروف', 'حسن العشرة في الزواج', [4, 19], 'بالمعروف/عاشروهن', 'أمر الله بمعاشرة الزوجات بالمعروف، ونهى عن إرثهن كرهاً وعضلهن.', ''],
        ['المودة والرحمة', 'الزواج آية من آيات الله', [30, 21], 'مودة/المودة', 'جعل الله بين الزوجين مودة ورحمة وسكناً.', ''],
      ]],
      ['أحوالها وأحكامها', [
        ['الأمومة والحمل والرضاع', 'وصية خاصة بالأم', [31, 14], 'وهنا/وهن/فصاله', 'ذكر الله حمل الأم وهناً على وهن وفصاله في عامين.', ''],
        ['الرضاعة', 'حولان كاملان', [2, 233], 'حولين/الرضاعة', 'أحكام الرضاع ونفقة المرضع وكسوتها بالمعروف.', ''],
        ['الحجاب والستر', 'آداب اللباس والزينة', [24, 31], 'زينتهن/خمرهن', 'أمر المؤمنات بغض البصر وحفظ الفرج وعدم إبداء الزينة إلا لمن ذُكروا.', ''],
        ['الجلباب', 'أمارة الحشمة والصيانة', [33, 59], 'جلابيبهن', 'أمر الله نساء النبي ﷺ وبناته ونساء المؤمنين بإدناء الجلابيب.', ''],
        ['العدة', 'حكمة وحفظ للحقوق', [2, 228], 'قروء', 'عدة المطلقة ثلاثة قروء، ولهن مثل الذي عليهن بالمعروف.', ''],
        ['الطلاق بإحسان', 'إمساك بمعروف أو تسريح بإحسان', [2, 229], 'تسريح بإحسان/مرتان', 'نظّم الله الطلاق وحفظ للمرأة حقها ونهى عن أخذ ما آتاها زوجها.', ''],
        ['بيعة النساء', 'بايعت المؤمنات النبي ﷺ', [60, 12], 'يبايعنك', 'بايعن على التوحيد والعفة وترك المعاصي، فصارت لهن ذمة مستقلة.', ''],
        ['هجرة المؤمنات', 'امتحان المهاجرات وحمايتهن', [60, 10], 'فامتحنوهن/امتحان/يمتحن/المهاجرات', 'أمر الله بامتحان المهاجرات وعدم ردّهن إلى الكفار.', ''],
      ]],
      ['حمايتها وكرامتها في الأحكام', [
        ['حماية العرض وحدّ القذف', 'عقوبة من يرمي المحصنات', [24, 4, 5], 'المحصنات/يرمون', 'شدّد الله عقوبة من يرمي المحصنات بغير بيّنة، فجعل عليه الحد، وردّ شهادته، وسمّاه فاسقاً إلا من تاب.', ''],
        ['اللعان', 'إذا اتهم الزوج زوجه ولا شهود له', [24, 6, 9], 'اللعان/يلاعن/لاعن', 'شرع الله اللعان بين الزوجين إذا اتهم الرجل امرأته ولا شهود له، ويدرأ عنها العذاب أن تشهد أربع شهادات بالله.', ''],
        ['الإيلاء', 'لا هجر بيمين فوق أربعة أشهر', [2, 226, 227], 'الإيلاء/يؤلون', 'منع الله أن يحلف الرجل على هجر امرأته أكثر من أربعة أشهر، رفعاً للضرر عنها؛ فإما أن يفيء وإما أن يطلّق.', ''],
        ['عدة الوفاة', 'أربعة أشهر وعشر', [2, 234], 'أربعة أشهر وعشرا/عدة', 'جعل الله عدة المتوفى عنها زوجها أربعة أشهر وعشراً، ثم لها أن تتصرف في نفسها بالمعروف.', ''],
        ['متعة المطلقة', 'حقٌّ على المتقين', [2, 241], 'متاع/المتعة', 'أوجب الله للمطلقات متاعاً بالمعروف حقاً على المتقين، جبراً لخاطرهن وإحساناً عند الفراق.', ''],
        ['الولاية المشتركة في الإيمان', 'المؤمنون والمؤمنات بعضهم أولياء بعض', [9, 71], 'أولياء بعض', 'جعل الله المؤمنين والمؤمنات أولياء بعض، يأمرون بالمعروف وينهون عن المنكر ويقيمون الصلاة، فالمرأة شريكة في الإصلاح.', ''],
        ['تحريم أذى المؤمنات', 'بهتان وإثم مبين', [33, 58], 'يؤذون', 'توعّد الله من يؤذي المؤمنين والمؤمنات بغير ما اكتسبوا بأنه قد احتمل بهتاناً وإثماً مبيناً.', ''],
        ['فتنة المؤمنات في دينهن', 'وعيد لمن عذّبهن ثم لم يتب', [85, 10], 'فتنوا', 'توعّد الله الذين فتنوا المؤمنين والمؤمنات عن دينهم ثم لم يتوبوا بعذاب جهنم وعذاب الحريق.', ''],
      ]],
    ] },
  rijal: { t: 'ركن الرجل في القرآن', ey: 'اكتشف وتأمّل', ic: 'i-user',
    lead: 'ركنٌ جامع للرجل كما ذكره القرآن الكريم: رجال من غير الأنبياء ذكرهم وقصصهم، وخصال الرجولة وصفات المؤمنين، ومسؤولياته وأحكامه، كلٌّ بآياته وتفسيره ونقل بلفظه من كتب التفسير.',
    note: 'نص الآيات من المصحف، والتفسير من الميسّر، والنقل بلفظه من كتب التفسير المضمّنة. والتمهيد تلخيص موجز، وتفصيل الأحكام ومذاهب الفقهاء في كتب الفقه. وقصص الأنبياء في «قصص القرآن» من الموسوعة الموضوعية.',
    groups: [
      ['رجال ذكرهم القرآن', [
        ['لقمان الحكيم', 'آتاه الله الحكمة، ووعظ ابنه', [31, 12, 13], 'لقمان/الحكمة', 'رجل صالح حكيم، سُمّيت سورة باسمه، وفيها وصاياه لابنه.', ''],
        ['ذو القرنين', 'ملك صالح مكّن الله له في الأرض', [18, 83, 84], 'ذو القرنين', 'بلغ مغرب الشمس ومطلعها، وبنى السد، ونسب الفضل إلى ربه.', ''],
        ['العبد الصالح صاحب موسى', 'آتاه الله رحمة وعلماً من لدنه', [18, 65], 'الخضر', 'تعلّم منه موسى عليه السلام أن وراء ظاهر الأحداث حكمة.', ''],
        ['مؤمن آل فرعون', 'يكتم إيمانه ويدافع عن موسى', [40, 28], 'مؤمن/يكتم إيمانه', 'دافع عن الحق بحكمة في مجلس فرعون، فوقاه الله سيئات ما مكروا.', ''],
        ['الرجل الذي جاء يسعى', 'صاحب سورة يس', [36, 20, 21], 'حبيب/يسعى', 'جاء من أقصى المدينة ينصح قومه باتباع المرسلين.', ''],
        ['زيد بن حارثة', 'الصحابي الوحيد المذكور باسمه في القرآن', [33, 37], 'زيد', 'ذُكر اسمه في سياق أحكام التبنّي.', ''],
        ['طالوت', 'ملك اختاره الله لبني إسرائيل', [2, 247], 'طالوت', 'زاده الله بسطة في العلم والجسم، فالقيادة بالعلم والقوة لا بالمال.', ''],
        ['قارون', 'آتاه الله الكنوز فبغى', [28, 76, 81], 'قارون', 'فرح بماله وقال إنما أوتيته على علم عندي، فخسف الله به وبداره الأرض.', ''],
        ['فرعون وهامان', 'رأسا الطغيان', [28, 6, 8], 'هامان', 'علا فرعون في الأرض وجعل أهلها شيعاً، فكانت عاقبته الغرق.', ''],
        ['أبو لهب', 'عمّ النبي ﷺ وعدوه', [111, 1, 3], 'أبو لهب/تبت', 'لم ينفعه نسبه ولا ماله، فالنجاة بالإيمان.', ''],
        ['صاحب الجنتين', 'مثل الغني المغترّ', [18, 32, 35], 'الجنتين', 'اغترّ بماله وظن أنه لا يبيد، فأحاط الله بثمره.', ''],
        ['ابن نوح', 'أبى أن يركب السفينة', [11, 42, 43], 'ابنه', 'لم تنفعه قرابة أبيه، فالنجاة باتباع الحق.', ''],
      ]],
      ['رجال آخرون في قصص القرآن', [
        ['الفتية أصحاب الكهف', 'شباب آمنوا بربهم فزادهم الله هدى', [18, 13, 14], 'فتية', 'شبابٌ آمنوا بربهم فزادهم الله هدى، وربط على قلوبهم فقاموا بالتوحيد أمام قومهم.', ''],
        ['أصحاب الأخدود والغلام', 'ثبات على التوحيد حتى الموت', [85, 4, 8], 'الأخدود/الغلام', 'قومٌ عُذّبوا بالنار في الأخدود لأنهم آمنوا بالله العزيز الحميد، وفي تفسيرها قصة الغلام الذي ثبت على التوحيد.', ''],
        ['الذي مرّ على قرية', 'أماته الله مائة عام ثم بعثه', [2, 259], 'عزير', 'أماته الله مائة عام ثم بعثه، فلما تبيّن له قال: أعلم أن الله على كل شيء قدير.', ''],
        ['الذي حاجّ إبراهيم في ربه', 'ملك طغى فبُهت أمام الحجة', [2, 258], 'نمروذ/نمرود', 'ملكٌ آتاه الله الملك فطغى وجادل إبراهيم في ربه، فأقام عليه إبراهيم الحجة فبُهت الذي كفر.', ''],
        ['آزر أبو إبراهيم', 'دعوة الأب إلى التوحيد برفق', [6, 74], 'آزر', 'دعا إبراهيم عليه السلام أباه إلى التوحيد وترك الأصنام، وفي القصة أن الهداية لا تُورث بالقرابة.', ''],
        ['السامري', 'أضلّ بني إسرائيل بالعجل', [20, 85, 88], 'السامري', 'أضلّ بني إسرائيل بعجلٍ جسدٍ له خوار، فكان مثلاً لمن يفتن الناس عن دينهم.', ''],
        ['الذي انسلخ من آيات الله', 'علم بلا عمل', [7, 175, 176], 'بلعام', 'آتاه الله آياته فانسلخ منها واتبع هواه، فضرب الله له مثل الكلب، تحذيراً من العلم بلا عمل.', ''],
        ['الوليد بن المغيرة', 'كفران النعمة وعناد الحق', [74, 11, 16], 'الوليد', 'آتاه الله مالاً ممدوداً وبنين شهوداً، فعاند آيات الله، فكان عبرة في كفران النعمة.', ''],
        ['صاحب النبي ﷺ في الغار', 'لا تحزن إن الله معنا', [9, 40], 'أبو بكر/أبي بكر', 'قال النبي ﷺ لصاحبه في الغار: «لا تحزن إن الله معنا»، فأنزل الله سكينته عليه، وأجمع المفسرون أن الصاحب أبو بكر الصديق رضي الله عنه.', ''],
        ['الثلاثة الذين خُلّفوا', 'نجّاهم الصدق', [9, 118], 'كعب بن مالك', 'تخلّفوا عن غزوة تبوك ثم صدقوا، فضاقت عليهم الأرض بما رحبت حتى تاب الله عليهم، فكان الصدق نجاتهم.', ''],
        ['عبد الله بن أم مكتوم', 'الأعمى الذي جاء يسعى', [80, 1, 4], 'أم مكتوم', 'جاء يطلب العلم فعاتب الله نبيه ﷺ لأجله، وفيه أن قدر الرجل بإقباله على الهدى لا بمكانته في قومه.', ''],
        ['أبرهة وأصحاب الفيل', 'جاء يهدم الكعبة فحمى الله بيته', [105, 1, 5], 'أبرهة', 'جاء بجيشه وفيله ليهدم الكعبة، فأرسل الله عليهم طيراً أبابيل، فحمى الله بيته.', ''],
      ]],
      ['صفات الرجال المؤمنين', [
        ['رجال صدقوا ما عاهدوا الله عليه', 'الوفاء بالعهد', [33, 23], 'أنس بن النضر/صدقوا', 'مدح الله رجالاً ثبتوا على عهدهم حتى لقوه.', ''],
        ['رجال لا تلهيهم تجارة ولا بيع عن ذكر الله', 'عُمّار المساجد', [24, 36, 37], 'لا تلهيهم', 'يعملون ويتاجرون ولا يشغلهم ذلك عن الصلاة والزكاة.', ''],
        ['رجال يحبون أن يتطهروا', 'أهل مسجد قباء', [9, 108], 'قباء/يتطهروا', 'مدح الله طهارتهم الظاهرة والباطنة.', ''],
        ['عباد الرحمن', 'صفات جامعة للمؤمن', [25, 63, 64], 'هونا/الحلم/بالسكينة', 'تواضع وحلم وقيام بالليل واعتدال في الإنفاق.', ''],
      ]],
      ['خصال الرجولة كما يرسمها القرآن', [
        ['صدق الوعد', 'خُلُق إسماعيل عليه السلام', [19, 54], 'صادق الوعد', 'أثنى الله على إسماعيل عليه السلام بأنه كان صادق الوعد، فالوفاء بالوعد من شيم الرجال.', ''],
        ['الحلم والإنابة', 'خُلُق إبراهيم عليه السلام', [11, 75], 'حليم', 'وصف الله إبراهيم عليه السلام بأنه حليمٌ أوّاهٌ منيب، فالرجولة حلمٌ ورقّة قلب ورجوع إلى الله.', ''],
        ['الوفاء بالتكاليف', 'إبراهيم الذي وفّى', [53, 37], 'وفى', 'أثنى الله على إبراهيم عليه السلام بأنه وفّى، أي أتمّ ما أُمر به وبلّغ ما أُرسل به.', ''],
        ['إكرام الضيف', 'سنة إبراهيم عليه السلام', [51, 24, 27], 'الضيف/ضيف', 'جاء ضيف إبراهيم المكرمون، فراغ إلى أهله فجاء بعجلٍ سمين وقرّبه إليهم، فصار إكرام الضيف من هدي الأنبياء.', ''],
        ['الشورى', 'وأمرهم شورى بينهم', [42, 38], 'شورى', 'من صفات المؤمنين التي ذكرها الله أن أمرهم شورى بينهم، فلا يستبدّ الرجل برأيه فيما يعمّ غيره.', ''],
        ['كظم الغيظ والعفو', 'صفة المحسنين', [3, 134], 'الكاظمين', 'أعدّ الله الجنة للمتقين الذين ينفقون في السراء والضراء، والكاظمين الغيظ، والعافين عن الناس.', ''],
        ['الشدة في الحق والرحمة بالمؤمنين', 'صفة أصحاب النبي ﷺ', [48, 29], 'أشداء', 'وصف الله أصحاب النبي ﷺ بأنهم أشداء على الكفار رحماء بينهم، تراهم ركعاً سجداً يبتغون فضلاً من الله ورضواناً.', ''],
        ['الصبر والثبات', 'ربّيون ما وهنوا', [3, 146], 'ربيون', 'كم من نبي قاتل معه ربّيون كثير، فما وهنوا لما أصابهم في سبيل الله وما ضعفوا وما استكانوا.', ''],
      ]],
      ['مسؤولياته وأحكامه', [
        ['القوامة', 'مسؤولية رعاية وإنفاق', [4, 34], 'قوامون', 'جعل الله القوامة للرجال بما فضّل وبما أنفقوا، وهي رعاية وحماية.', ''],
        ['النفقة', 'على قدر السعة', [65, 7], 'ذو سعة/سعته/النفقة', 'ينفق كل رجل على أهله بحسب قدرته.', ''],
        ['العدل بين الزوجات', 'شرط التعدد', [4, 3], 'تعدلوا', 'أباح الله التعدد إلى أربع بشرط العدل، فإن خيف الجور فواحدة.', ''],
        ['المهر والوفاء به', 'حق للزوجة', [4, 20, 21], 'قنطارا/ميثاقا', 'نهى الله الرجل أن يأخذ مما آتى زوجته شيئاً، وسمّى الزواج ميثاقاً غليظاً.', ''],
        ['غض البصر', 'أمر للمؤمنين قبل المؤمنات', [24, 30], 'يغضوا', 'غض البصر وحفظ الفرج أزكى للنفس.', ''],
        ['الأبوة والتربية', 'وقاية الأهل من النار', [66, 6], 'قوا أنفسكم/أهليكم', 'أمر الله المؤمنين بوقاية أنفسهم وأهليهم بالتعليم والتأديب.', ''],
        ['بر الوالدين', 'الإحسان إليهما', [17, 23], 'أف/إحسانا', 'قرن الله الإحسان إلى الوالدين بعبادته.', ''],
        ['السعي في الرزق', 'العمل بعد الصلاة', [62, 10], 'فانتشروا', 'أمر الله بالانتشار في الأرض وابتغاء فضله مع ذكره كثيراً.', ''],
        ['الشهادة والأمانة', 'توثيق الحقوق', [2, 282], 'رجالكم/شهيدين', 'أمر الله بكتابة الدَّين والإشهاد عليه حفظاً للحقوق.', ''],
        ['السعي إلى الجمعة', 'ترك البيع وقت النداء', [62, 9], 'الجمعة', 'أمر الله المؤمنين إذا نودي للصلاة يوم الجمعة أن يسعوا إلى ذكر الله ويذروا البيع، والجمعة واجبة على الرجال.', ''],
        ['القتال دفاعاً عن الحق', 'كُتب عليكم القتال وهو كره لكم', [2, 216], 'كتب عليكم القتال', 'فرض الله القتال في سبيله دفاعاً عن الدين والنفس وهو كره للنفوس، وقد يكره المرء شيئاً وهو خير له.', ''],
      ]],
    ] },
  shifa: { t: 'الأمراض والعلاج في القرآن', ey: 'اكتشف وتأمّل', ic: 'i-heal', ul: 'كيف تنتفع به',
    lead: 'ما ذكره القرآن الكريم من أمراض القلوب والأبدان، والشفاء والعلاج، ورُخص المريض وأحكامه، وصبر الأنبياء على البلاء، وأسباب الوقاية وحفظ الصحة، كلٌّ بآياته وتفسيره ونقل بلفظه من كتب التفسير.',
    note: 'نص الآيات من المصحف، والتفسير من الميسّر، والنقل بلفظه من كتب التفسير المضمّنة، والتمهيد تلخيص موجز. وهذا القسم بيان لهدايات القرآن، لا وصفة طبية ولا بديل عن الطبيب؛ فالتداوي والأخذ بالأسباب مشروع، والرقية بالقرآن والدعاء لا تعارضهما.',
    groups: [
      ['القرآن شفاء', [
        ['وننزل من القرآن ما هو شفاء ورحمة', 'القرآن شفاء للمؤمنين', [17, 82], 'شفاء/الشفاء', 'وصف الله كتابه بأنه شفاء ورحمة للمؤمنين، وذكر المفسرون أنه شفاء لما في القلوب من الشك والجهل، ويُرقى به من الأمراض.', 'اجعل لك ورداً من القرآن تتدبره، فهو أول علاج لما في الصدر من همّ وشك وقسوة.'],
        ['شفاء لما في الصدور', 'موعظة وهدى ورحمة', [10, 57], 'شفاء/الصدور', 'خاطب الله الناس بأن القرآن موعظة من ربهم وشفاء لما في الصدور من أدواء الشبهات والشهوات.', 'إذا ضاق صدرك فاقرأ متدبراً، واستحضر أن الخطاب موجّه إليك.'],
        ['قل هو للذين آمنوا هدى وشفاء', 'ينتفع به من آمن', [41, 44], 'شفاء/هدى', 'القرآن هدى وشفاء للمؤمنين، وهو على المعرضين عمى، فالانتفاع به على قدر الإيمان.', 'أقبل على القرآن بقلب مصدّق، فبقدر الإقبال يكون الانتفاع.'],
        ['ويشف صدور قوم مؤمنين', 'شفاء الصدور بنصر الحق', [9, 14, 15], 'خزاعة/غيظ', 'وعد الله المؤمنين بأن يشفي صدورهم ويذهب غيظ قلوبهم بنصر الحق.', 'ثق بوعد الله، فإن ما في الصدر من ألم الظلم يذهبه الله بعدله.'],
      ]],
      ['أمراض القلوب', [
        ['في قلوبهم مرض', 'مرض الشك والنفاق', [2, 10], 'شك/النفاق', 'أول ما ذكره القرآن من أمراض القلوب: مرض الشك والنفاق، ومن أصرّ عليه زاده الله مرضاً.', 'افحص قلبك بصدق، واسأل الله اليقين، فالمرض الذي يُترك يزيد.'],
        ['فيطمع الذي في قلبه مرض', 'مرض الشهوة', [33, 32], 'مرض/الشهوة/الفجور', 'فسّر المفسرون المرض هنا بالشك والنفاق، وقيل: الشهوة والفجور، فنهى الله عن الخضوع بالقول سدّاً للباب.', 'احفظ كلامك ونظرك، فسدّ أبواب الفتنة من علاج القلب.'],
        ['ثم قست قلوبكم', 'قسوة القلب', [2, 74], 'قست/القسوة', 'شبّه الله القلوب القاسية بالحجارة أو أشد قسوة، بعد أن رأى أصحابها الآيات.', 'إذا أحسست بقسوة قلبك فأكثر من ذكر الموت وزيارة المرضى والصدقة.'],
        ['كلا بل ران على قلوبهم', 'الران من الذنوب', [83, 14], 'ران/الرين', 'الران: ما يغطي القلب من تتابع الذنوب حتى يحجبه عن الحق.', 'بادر بالتوبة بعد كل ذنب، فالاستغفار يجلو القلب.'],
        ['أم يحسدون الناس', 'مرض الحسد', [4, 54], 'يحسدون/الحسد', 'ذمّ الله الحسد على ما آتى الله الناس من فضله، وهو من أشد أمراض القلوب.', 'إذا رأيت نعمة على غيرك فقل: ما شاء الله، واسأل الله من فضله.'],
        ['اجتنبوا كثيراً من الظن', 'سوء الظن والتجسس والغيبة', [49, 12], 'الظن/الغيبة', 'نهى الله عن سوء الظن والتجسس والغيبة، وشبّه الغيبة بأكل لحم الأخ ميتاً.', 'احمل كلام إخوانك على أحسن وجه، وأمسك لسانك عن الغائب.'],
        ['ولا تصعّر خدك للناس', 'الكبر والخيلاء', [31, 18, 19], 'تتكبر/الكبر/تحتقر', 'من وصايا لقمان لابنه: النهي عن الكبر والمشي في الأرض مرحاً.', 'تواضع لمن هو دونك، فالتواضع علاج الكبر.'],
        ['ومن يوق شح نفسه', 'الشح والبخل', [59, 9], 'شح/الشح', 'الشح مرض في النفس، ومن وقاه الله منه فهو من المفلحين، كما وصف الأنصار بالإيثار.', 'عوّد نفسك العطاء ولو بالقليل، فالإنفاق يداوي الشح.'],
      ]],
      ['علاج القلوب', [
        ['ألا بذكر الله تطمئن القلوب', 'الذكر طمأنينة', [13, 28], 'تطمئن/ذكر الله', 'جعل الله ذكره سبب طمأنينة القلوب وسكونها.', 'اجعل لك أذكاراً ثابتة في الصباح والمساء، وارجع إليها عند القلق.'],
        ['ذكروا الله فاستغفروا لذنوبهم', 'الاستغفار والتوبة', [3, 135], 'فاستغفروا/استغفر', 'من صفات المتقين أنهم إذا أذنبوا ذكروا الله فاستغفروا ولم يصرّوا.', 'لا تؤخر التوبة، واجعل الاستغفار عادة يومية.'],
        ['واستعينوا بالصبر والصلاة', 'الصبر والصلاة', [2, 153], 'معين/الصبر على', 'أمر الله المؤمنين بالاستعانة على شدائدهم بالصبر والصلاة.', 'إذا نزل بك همّ فقم إلى الصلاة، وادعُ في سجودك.'],
        ['ادفع بالتي هي أحسن', 'علاج العداوة', [41, 34, 35], 'ادفع/أحسن', 'أرشد الله إلى دفع الإساءة بالإحسان، فتنقلب العداوة مودة.', 'قابل الإساءة بكلمة طيبة أو هدية، وانظر أثرها.'],
        ['ألم يأن للذين آمنوا أن تخشع قلوبهم', 'علاج القسوة بالخشوع', [57, 16], 'تخشع/قست', 'عاتب الله المؤمنين على تأخر الخشوع، وحذّرهم من حال من قست قلوبهم بطول الأمد.', 'اجعل لك وقتاً تقرأ فيه القرآن بتأنٍّ وتدبر، بعيداً عن الشواغل.'],
      ]],
      ['المريض: رُخصه وأحكامه', [
        ['فمن كان منكم مريضاً أو على سفر', 'الفطر للمريض', [2, 184, 185], 'مريضا/المريض', 'رخّص الله للمريض في الفطر في رمضان ثم القضاء، وختم الآية بقوله: يريد الله بكم اليسر.', 'إذا أشار عليك الطبيب الثقة بالفطر فخذ برخصة الله.'],
        ['ففدية من صيام أو صدقة أو نسك', 'المريض في الحج', [2, 196], 'أذى من رأسه/كعب بن عجرة', 'من كان مريضاً أو به أذى من رأسه وهو محرم، فله أن يحلق ويفدي. وفي الصحيحين أنها نزلت في كعب بن عجرة.', 'الشريعة تراعي المرض حتى في المناسك، فلا تتكلف ما يضرك.'],
        ['وإن كنتم مرضى أو على سفر … فتيمموا', 'التيمم للمريض', [4, 43], 'مرضى/التيمم', 'أباح الله التيمم للمريض الذي يضره الماء، تيسيراً عليه.', 'تعلّم صفة التيمم، فقد تحتاجها في مرض أو سفر.'],
        ['ليس على الأعمى حرج ولا على المريض حرج', 'رفع الحرج', [48, 17], 'حرج/المريض', 'رفع الله الحرج عن المريض فيما يعجز عنه من التكاليف، ومنها الخروج إلى الجهاد.', 'لا تحمّل نفسك فوق طاقتها، فالله لا يكلف نفساً إلا وسعها.'],
        ['علم أن سيكون منكم مرضى', 'التخفيف في قيام الليل', [73, 20], 'مرضى/فاقرءوا', 'خفّف الله قيام الليل ومراعاة الأعذار ومنها المرض: فاقرؤوا ما تيسر منه.', 'إذا مرضت فصلِّ ما تستطيع، فالقليل الدائم خير.'],
      ]],
      ['البلاء والشفاء في قصص الأنبياء', [
        ['وإذا مرضت فهو يشفين', 'إبراهيم ينسب الشفاء إلى ربه', [26, 80], 'مرضت/يشفين', 'قالها إبراهيم عليه السلام، فنسب المرض إلى نفسه أدباً، والشفاء إلى الله.', 'خذ بالدواء، واعلم أن الشافي هو الله، واسأله الشفاء.'],
        ['أيوب: أني مسني الضر', 'صبر على المرض وشفاء', [21, 83, 84], 'البلاء/ابتلي/الضر', 'ابتُلي أيوب عليه السلام في بدنه وأهله وماله فصبر، فكشف الله ضره وآتاه أهله ومثلهم معهم.', 'ادعُ في مرضك بأدب أيوب، واصبر، فالفرج قريب.'],
        ['اركض برجلك هذا مغتسل بارد وشراب', 'سبب الشفاء', [38, 41, 44], 'اركض/مغتسل', 'أمر الله أيوب أن يضرب الأرض برجله فنبعت عين اغتسل منها وشرب فشُفي، وأثنى عليه: إنا وجدناه صابراً.', 'الشفاء من الله، ويأتي مع الأخذ بالأسباب التي يهيئها.'],
        ['وأبرئ الأكمه والأبرص', 'معجزة عيسى بإذن الله', [3, 49], 'الأكمه/الأبرص', 'من معجزات عيسى عليه السلام إبراء الأكمه والأبرص وإحياء الموتى بإذن الله.', 'كل شفاء بإذن الله، فاسأله وحده.'],
        ['وابيضت عيناه من الحزن', 'يعقوب وشفاء بصره', [12, 84, 86], 'ابيضت/الحزن', 'ذهب بصر يعقوب عليه السلام من الحزن على يوسف، فشكا بثّه إلى الله، ثم ارتدّ بصيراً لما أُلقي قميص يوسف على وجهه.', 'اشكُ همّك إلى الله وحده، فهو كاشفه.'],
        ['فنبذناه بالعراء وهو سقيم', 'يونس وشجرة اليقطين', [37, 145, 146], 'سقيم/يقطين', 'خرج يونس عليه السلام من بطن الحوت سقيماً، فأنبت الله عليه شجرة من يقطين.', 'رحمة الله تحيط بالمريض، ويهيئ له ما يصلحه.'],
      ]],
      ['الوقاية وحفظ الصحة', [
        ['كلوا واشربوا ولا تسرفوا', 'الاعتدال في الطعام', [7, 31], 'الطب/تسرفوا', 'أباح الله الطيبات ونهى عن الإسراف. وذكر بعض المفسرين أن هذه الآية جمعت أصول حفظ الصحة.', 'اعتدل في طعامك وشرابك، فالإسراف ضرر على البدن.'],
        ['يخرج من بطونها شراب … فيه شفاء للناس', 'العسل', [16, 68, 69], 'شفاء/العسل', 'أخبر الله أن في العسل شفاء للناس، وجمهور المفسرين على أن الضمير في «فيه» يعود إلى العسل.', 'العسل من الطيبات النافعة، ولا يُغني ذلك عن استشارة الطبيب في المرض.'],
        ['ولا تلقوا بأيديكم إلى التهلكة', 'حفظ النفس', [2, 195], 'التهلكة', 'نهى الله عن إلقاء النفس في التهلكة، وحفظ النفس من مقاصد الشريعة.', 'تجنّب ما يضر بدنك، وخذ بأسباب السلامة.'],
        ['إنما الخمر والميسر … رجس', 'تحريم المسكرات', [5, 90, 91], 'الخمر/رجس', 'حرّم الله الخمر لما فيها من فساد العقل والبدن، وما توقعه من العداوة والبغضاء.', 'ابتعد عن كل مسكر ومخدر، فهو هلاك للعقل والبدن.'],
        ['حرمت عليكم الميتة والدم ولحم الخنزير', 'طهارة المطعوم', [5, 3], 'الميتة/الدم', 'حرّم الله الخبائث من المطعومات، وأباح الطيبات.', 'تحرَّ الحلال الطيب في طعامك.'],
        ['ويسألونك عن المحيض قل هو أذى', 'الطهارة وحفظ الأبدان', [2, 222], 'المحيض/أذى', 'سمّى الله المحيض أذى، وأمر باعتزال النساء فيه، وأثنى على المتطهرين.', 'الطهارة عبادة ووقاية معاً.'],
        ['وثيابك فطهر', 'النظافة', [74, 4], 'الثياب/طهارة', 'من أوائل ما نزل: الأمر بتطهير الثياب، وفسّره كثير من السلف بتطهير العمل والنفس أيضاً.', 'احرص على نظافة بدنك وثوبك ومكانك.'],
      ]],
    ] },
  usra: { t: 'ركن الأسرة في القرآن', ey: 'اكتشف وتأمّل', ic: 'i-family',
    lead: 'الأسرة كما بناها القرآن الكريم: الزواج وأسسه، والوالدان والأبناء، والتربية في البيت، وقصص الأسر في القرآن، وما يُصلح ما بين الزوجين، وصلة الأرحام والميراث، كلٌّ بآياته وتفسيره ونقل بلفظه من كتب التفسير.',
    note: 'نص الآيات من المصحف، والتفسير من الميسّر، والنقل بلفظه من كتب التفسير المضمّنة. والتمهيد تلخيص موجز، وتفصيل الأحكام ومذاهب الفقهاء في كتب الفقه. وما يخص المرأة والرجل ففي «ركن المرأة» و«ركن الرجل»، والأدعية الخاصة بالأسرة في «أدعية القرآن».',
    groups: [
      ['بناء الأسرة', [
        ['أصل الأسرة: نفس واحدة', 'الناس كلهم أسرة واحدة', [4, 1], 'نفس واحدة', 'افتتح الله سورة النساء بأن الناس خُلقوا من نفس واحدة وخُلق منها زوجها، وأمر بتقواه وبصلة الأرحام.', ''],
        ['الزواج سنة المرسلين', 'جعل الله لهم أزواجاً وذرية', [13, 38], 'أزواجا وذرية', 'أرسل الله رسلاً من قبل النبي ﷺ وجعل لهم أزواجاً وذرية، فالزواج من هدي الأنبياء لا ينافي الرسالة.', ''],
        ['تيسير الزواج', 'وأنكحوا الأيامى منكم', [24, 32], 'الأيامى', 'أمر الله بتزويج من لا زوج له من الرجال والنساء والصالحين من العبيد والإماء، ووعد الفقراء بالغنى من فضله.', ''],
        ['الدين أولاً في الاختيار', 'ولأمة مؤمنة خير من مشركة', [2, 221], 'ولأمة مؤمنة', 'جعل الله الإيمان أول ما يُنظر إليه في الزواج، فالأمة المؤمنة خير من مشركة ولو أعجبتكم، والعبد المؤمن خير من مشرك.', ''],
        ['المحرّمات من النساء', 'حفظ الأرحام والأنساب', [4, 23], 'حرمت عليكم', 'بيّن الله من يحرم نكاحهن من النسب والرضاع والمصاهرة، صيانةً للأرحام وحفظاً لحرمة البيوت.', ''],
        ['الزوجان لباس', 'هن لباس لكم وأنتم لباس لهن', [2, 187], 'لباس', 'وصف الله كلاً من الزوجين بأنه لباس للآخر: سترٌ وسكنٌ وقرب، وهو من أبلغ ما وُصفت به صلة الزوجين.', ''],
      ]],
      ['الوالدان والأبناء', [
        ['الوصية بالوالدين مع الثبات على الحق', 'ووصينا الإنسان بوالديه حسناً', [29, 8], 'ووصينا/حسنا', 'أوصى الله بالإحسان إلى الوالدين، فإن جاهدا الولد على الشرك فلا يطعهما، ويبقى برّه بهما.', ''],
        ['مصاحبة الوالدين بالمعروف', 'ولو خالفا في الدين', [31, 15], 'وصاحبهما', 'أمر الله بمصاحبة الوالدين في الدنيا معروفاً ولو كانا مشركين، مع اتباع سبيل من أناب إليه.', ''],
        ['النهي عن قتل الأولاد خشية الفقر', 'نحن نرزقهم وإياكم', [17, 31], 'إملاق', 'نهى الله عن قتل الأولاد خشية الفقر، وتكفّل برزقهم ورزق آبائهم، وجعل قتلهم خطئاً كبيراً.', ''],
        ['الأولاد زينة الحياة', 'والباقيات الصالحات خير', [18, 46], 'زينة الحياة', 'المال والبنون زينة الحياة الدنيا، والأعمال الصالحات الباقية خيرٌ عند الله ثواباً وأملاً.', ''],
        ['فتنة الأهل والأولاد', 'الحذر مع العفو والصفح', [64, 14, 15], 'عدوا لكم/فتنة', 'حذّر الله من أن يصدّ الأزواج والأولاد عن طاعته، وأمر مع ذلك بالعفو والصفح والمغفرة.', ''],
        ['حفظ النسب', 'ادعوهم لآبائهم', [33, 4, 5], 'ادعوهم لآبائهم', 'أمر الله أن يُنسب كل ولد إلى أبيه، وأبطل نسبة الولد إلى غير أبيه، حفظاً للأنساب والحقوق.', ''],
        ['اليتيم في كنف الأسرة', 'فإخوانكم', [2, 220], 'فإخوانكم', 'أذن الله بمخالطة اليتامى في المعيشة على وجه الإصلاح، وسمّاهم إخواناً، والله يعلم المفسد من المصلح.', ''],
      ]],
      ['التربية في البيت', [
        ['وصايا لقمان: المراقبة والصلاة والصبر', 'تربية بالحكمة', [31, 16, 17], 'مثقال حبة/أقم الصلاة', 'علّم لقمان ابنه أن الله يأتي بمثقال حبة من خردل، وأمره بالصلاة والأمر بالمعروف والنهي عن المنكر والصبر.', ''],
        ['وصية إبراهيم ويعقوب لأبنائهما', 'فلا تموتن إلا وأنتم مسلمون', [2, 132, 133], 'ووصى بها', 'وصّى إبراهيم بنيه وكذلك يعقوب بالثبات على الإسلام، وسأل يعقوب بنيه عند موته: ما تعبدون من بعدي.', ''],
        ['أمر الأهل بالصلاة', 'واصطبر عليها', [20, 132], 'وأمر أهلك', 'أمر الله نبيه ﷺ أن يأمر أهله بالصلاة ويصطبر عليها، وتكفّل برزقه.', ''],
        ['إسماعيل يأمر أهله', 'وكان عند ربه مرضياً', [19, 55], 'يأمر أهله', 'أثنى الله على إسماعيل عليه السلام بأنه كان يأمر أهله بالصلاة والزكاة، وكان عند ربه مرضياً.', ''],
        ['آداب الاستئذان داخل البيت', 'ثلاث عورات لكم', [24, 58, 59], 'ثلاث عورات', 'أدّب الله الأطفال والخدم بالاستئذان في ثلاثة أوقات داخل البيت، فإذا بلغ الأطفال الحلم استأذنوا في كل وقت.', ''],
      ]],
      ['قصص أسر في القرآن', [
        ['إبراهيم وإسماعيل: البلاء والتسليم', 'يا أبت افعل ما تؤمر', [37, 102, 107], 'أرى في المنام', 'شاور إبراهيم ابنه في رؤياه، فأجاب الابن: افعل ما تؤمر ستجدني إن شاء الله من الصابرين، ففداه الله بذبح عظيم.', ''],
        ['ابنا آدم', 'أول جريمة بين أخوين', [5, 27, 31], 'هابيل/قابيل', 'تقبّل الله قربان أحد ابني آدم ولم يتقبل من الآخر فحسده وقتله، ثم أصبح من النادمين، فكانت القصة عبرة في الحسد بين الإخوة.', ''],
        ['يعقوب وبنوه', 'لا تقصص رؤياك على إخوتك', [12, 5, 6], 'لا تقصص/إخوتك', 'نهى يعقوب ابنه يوسف أن يقصّ رؤياه على إخوته خشية كيدهم، فكان مثلاً في حكمة الأب ورعايته.', ''],
        ['يوسف يعفو عن إخوته', 'لا تثريب عليكم اليوم', [12, 92], 'لا تثريب', 'لما قدر يوسف عليه السلام على إخوته عفا عنهم وقال: لا تثريب عليكم اليوم يغفر الله لكم، فاجتمع شمل الأسرة.', ''],
        ['آل عمران', 'ذرية بعضها من بعض', [3, 33, 34], 'ذرية بعضها', 'اصطفى الله آدم ونوحاً وآل إبراهيم وآل عمران على العالمين، ذريةً بعضها من بعض في الإيمان والصلاح.', ''],
        ['موسى وأهله في الطريق', 'امكثوا إني آنست ناراً', [28, 29], 'لأهله امكثوا/بأهله', 'سار موسى عليه السلام بأهله من مدين، فلما آنس ناراً قال لأهله: امكثوا لعلي آتيكم منها بخبر أو جذوة لعلكم تصطلون.', ''],
        ['لوط وأهله', 'فأسر بأهلك بقطع من الليل', [11, 81], 'فأسر بأهلك', 'أمر الله لوطاً عليه السلام أن يسري بأهله ليلاً إلا امرأته، فالنجاة لمن آمن من الأسرة.', ''],
      ]],
      ['حين يختلف الزوجان', [
        ['التحكيم بين الزوجين', 'حكماً من أهله وحكماً من أهلها', [4, 35], 'حكما', 'إذا خيف الشقاق بين الزوجين بُعث حكمٌ من أهل الزوج وحكمٌ من أهل الزوجة، فإن أرادا إصلاحاً وفّق الله بينهما.', ''],
        ['والصلح خير', 'إذا خافت امرأة من بعلها نشوزاً', [4, 128], 'والصلح خير', 'إذا خافت المرأة من زوجها نشوزاً أو إعراضاً فلا جناح عليهما أن يصطلحا، والصلح خير.', ''],
        ['الطلاق لعدّتهن', 'لا تخرجوهن من بيوتهن', [65, 1], 'لعدتهن', 'أمر الله أن يكون الطلاق في وقت تستقبل فيه المرأة عدتها، ونهى عن إخراج المطلقة من بيتها في العدة، لعل الله يُحدث بعد ذلك أمراً.', ''],
        ['ولا تنسوا الفضل بينكم', 'المعروف حتى عند الفراق', [2, 237], 'الفضل بينكم', 'أوصى الله الزوجين عند الطلاق قبل الدخول بالعفو والسماحة، وقال: «ولا تنسوا الفضل بينكم».', ''],
        ['النهي عن الإضرار', 'ولا تمسكوهن ضراراً', [2, 231], 'ضرارا', 'نهى الله الأزواج عن إمساك المطلقات للإضرار بهن، وجعل ذلك ظلماً للنفس واتخاذاً لآيات الله هزواً.', ''],
        ['النهي عن العضل', 'أن ينكحن أزواجهن', [2, 232], 'تعضلوهن', 'نهى الله الأولياء أن يمنعوا المطلقة من الرجوع إلى زوجها إذا تراضيا بينهم بالمعروف.', ''],
      ]],
      ['الأسرة الكبيرة: الأرحام والميراث', [
        ['صلة الرحم', 'وتقطعوا أرحامكم', [47, 22, 23], 'أرحامكم', 'قرن الله قطيعة الأرحام بالإفساد في الأرض، وتوعّد من فعل ذلك باللعن.', ''],
        ['الإحسان إلى ذوي القربى', 'وبالوالدين إحساناً وبذي القربى', [4, 36], 'وبذي القربى', 'أمر الله بعبادته وحده، ثم بالإحسان إلى الوالدين وذوي القربى واليتامى والمساكين والجار.', ''],
        ['الميراث فريضة من الله', 'يوصيكم الله في أولادكم', [4, 11], 'يوصيكم الله', 'تولّى الله قسمة الميراث بنفسه، وبيّن أنصبة الأولاد والوالدين، وقال: «فريضة من الله».', ''],
        ['النفقة على الأقربين', 'قل ما أنفقتم من خير فللوالدين والأقربين', [2, 215], 'والأقربين', 'جعل الله الوالدين والأقربين أول من يُنفق عليه، ثم اليتامى والمساكين وابن السبيل.', ''],
        ['البيت سكن', 'والله جعل لكم من بيوتكم سكناً', [16, 80], 'سكنا', 'امتنّ الله على الناس بأن جعل لهم من بيوتهم سكناً يطمئنون فيه، فالبيت مأوى الأسرة وموضع راحتها.', ''],
        ['لمّ شمل الأسرة في الجنة', 'ألحقنا بهم ذريتهم', [52, 21], 'ألحقنا بهم ذريتهم', 'وعد الله المؤمنين أن يلحق بهم ذريتهم المؤمنة في الجنة وإن قصر عملهم، فتجتمع الأسرة المؤمنة في دار الكرامة.', ''],
      ]],
    ] },
};
function theme(id) {
  const T0 = THEMES[id]; let k = 0;
  V(`<div class="stack ulum theme th-${id}">
    <section class="u-hero"><span class="eyebrow">${T0.ey}</span><h1>${T0.t}</h1><p class="lead">${T0.lead}</p></section>
    <nav class="panel u-index th-index" aria-label="الفهرس"><h2>الفهرس</h2>${T0.groups.map(([g, items], gi) => `<details${gi === 0 ? ' open' : ''}><summary>${g} <em>${n(items.length)}</em></summary><ol>${items.map(it => { k++; return `<li><a href="#${id}" data-tj="${id}-${k}"><span class="u-n">${n(k)}</span>${it[0]}</a></li>`; }).join('')}</ol></details>`).join('')}</nav>
    ${(() => { let j = 0; return T0.groups.map(([g, items]) => `<section class="th-group"><h2 class="th-gt">${g}</h2>${items.map(([t, sub, r, kw, tx, use]) => { j++; const [s, a, b] = r, ix = idxOf(s, a); const ays = []; const last = Math.min(b || a, a + 3); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) ays.push(ayahHTML(i, null, false)); } if ((b || a) > last) ays.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`);
      return `<details class="u-ch panel th-item" id="${id}-${j}"><summary><span class="u-n">${n(j)}</span><span class="u-t">${t}<small>${sub}</small></span></summary>
      <div class="u-body stack tight"><div class="u-ref">${refLink(ix)}${b ? `<span>–${n(b)}</span>` : ''}</div><div class="th-ay">${ays.join('')}</div>
      <p class="u-intro">${esc(tx)}</p>
      <div class="u-tf" data-ev="${s}|${a}|${esc(kw)}"><p class="muted small">جارٍ تحميل التفسير…</p></div>
      ${use ? `<div class="th-use"><b>${T0.ul || 'كيف تستعمله'}</b><p>${esc(use)}</p></div>` : ''}</div></details>`; }).join('')}</section>`).join(''); })()}
    <p class="muted small">${T0.note}</p>
  </div>`);
  const load = d => { if (d.open) d.querySelectorAll('.u-tf[data-ev]:not([data-done])').forEach(el => { el.dataset.done = 1; ulumEvidence(el); }); };
  $$('.th-item').forEach(d => d.addEventListener('toggle', () => load(d)));
  $$('[data-tj]').forEach(a => a.onclick = e => { e.preventDefault(); const d = $('#' + a.dataset.tj); d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
}
function duaa() { theme('duaa'); }
function nisaa() { theme('nisaa'); }
function rijal() { theme('rijal'); }
/* بيانات TAWHID في mods/tawhid.js: تُحمَّل عند أول فتح للقسم */
/* ================= التوحيد في القرآن الكريم: معناه وأقسامه وبراهينه، ودعوة الرسل إليه، ونقيضه الشرك، وثمراته
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الكتب الستة المضمّنة (data/hadith)،
   ونقول المفسرين بلفظها من data/t؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function tawhid() {
  if (!needMod('tawhid')) return;
  const D = TAWHID, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah tw-q"><span class="tw-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num tw-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const ayCard = it => `<article class="tw-ay"><h3>${it.t}</h3><div class="u-ref">${refOf(it.r)}</div>
    <div class="tw-ays">${ays(it.r)}</div><p class="tw-note">${esc(it.n)}</p>
    <div class="tw-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a>${it.h ? `<a class="btn" href="#tawhid" data-twh="${it.h}">الحديث بتخريجه</a>` : ''}</div></article>`;
  const hCard = h => `<article class="tw-h" id="twh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="tw-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="tw-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="tw-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    ${h.gr || h.dg ? `<p class="tw-gr"><span>درجته</span> ${h.gr ? `<em class="tw-badge">${h.gr}</em>` : ''}${h.dg ? `<span class="tw-dg notranslate" translate="no">${esc(h.dg.replace(/[؛\s]+$/, ''))}</span>` : ''}</p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote tw-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<p class="tw-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption>
    <p class="tw-note small">${esc(q.n)}</p></figure>`; };
  const body = c => { const hs = D.h.filter(h => h.ch === c.id), qs = D.q.filter(q => q.ch === c.id);
    return `<div class="tw-grid">${c.ay.map(ayCard).join('')}</div>
      ${hs.length ? `<h3 class="tw-sub"><svg><use href="#i-scroll"/></svg>من السنة الصحيحة</h3><div class="tw-grid">${hs.map(hCard).join('')}</div>` : ''}
      ${qs.length ? `<h3 class="tw-sub"><svg><use href="#i-book"/></svg>من أقوال المفسرين</h3><div class="tw-grid">${qs.map(qCard).join('')}</div>` : ''}`; };
  const kinds = `<section class="panel tw-kinds"><h2>أقسام التوحيد</h2>
    <div class="tw-kgrid">${D.k.map((k, i) => { const ix = idxOf(k.r[0], k.r[1]); return `<div class="tw-k tw-k${i + 1}"><span class="tw-kn">${n(i + 1)}</span><b>${k.t}</b><p>${esc(k.d)}</p>
      <span class="tw-kay"><small>الشاهد</small> ${refLink(ix)}</span><span class="tw-ko">${esc(k.o)}</span><a class="tw-kgo" href="#tawhid" data-twj="${k.id}">اقرأ الباب</a></div>`; }).join('')}</div>
    <p class="muted small">${esc('تقسيم استقرائي من نصوص القرآن ذكره أهل العلم للتعليم، وهو تقسيم ثلاثي مشهور؛ ومنهم من جعله قسمين: توحيد المعرفة والإثبات (الربوبية والأسماء والصفات)، وتوحيد الطلب والقصد (الألوهية). والمعنى واحد.')}</p></section>`;
  V(`<div class="stack ulum tw">
    <section class="u-hero tw-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>التوحيد في القرآن الكريم</h1>
      <p class="lead">إفراد الله بالربوبية والألوهية والأسماء والصفات من آيات القرآن: معناه وأقسامه وبراهينه، ودعوة الرسل إليه، ونقيضه الشرك، وثمراته، بالأحاديث الصحيحة وأقوال المفسرين.</p>
      <div class="tw-stats"><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.h.length)}</b> <span>حديثاً</span></span><span><b class="num">${n(D.q.length)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>باباً</span></span></div></section>
    ${kinds}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#tawhid" data-twj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel tw-ch" id="tw-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${body(c)}</div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونصوص الأحاديث من الكتب الستة المضمّنة بترقيمها، ونقول المفسرين بلفظها من كتبهم المضمّنة؛ أما التمهيدات والفوائد فصياغة موجزة. وأحكام أحاديث السنن من المحدثين كما وردت في النسخة المضمّنة.</p>
  </div>`);
  const go = el => { if (!el) return; const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-twj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#tw-' + a.dataset.twj)); });
  $$('[data-twh]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#twh-' + a.dataset.twh)); });
}
views.tawhid = tawhid;
function shifa() { theme('shifa'); }
function usra() { theme('usra'); }
/* بيانات RUQYA في mods/ruqya.js: تُحمَّل عند أول فتح للقسم */
/* ================= التداوي بالقرآن: آيات الشفاء والرقية الشرعية بأدلتها
   نصوص الأحاديث مقتطعة بلفظها من الكتب الستة المضمّنة (data/hadith)، ونقول المفسرين بلفظها من data/t،
   ويُبنى عليه قسم «الأمراض والعلاج» (#shifa) دون تكرار تفسير آياته. */
function ruqya() {
  if (!needMod('ruqya')) return;
  const R = RUQYA, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const notice = `<aside class="ruq-alert" role="note"><svg><use href="#i-info"/></svg><div><b>تنबيه مهم</b><p>هذا القسم بيان شرعي لهدي القرآن والسنة في الرقية، وليس استشارة طبية ولا وصفة علاج. الرقية لا تغني عن الطبيب ولا تؤخر مراجعته، ومن وجد عرضاً طارئاً أو مستمراً فليبادر إلى الطبيب المختص، مع الرقية والدعاء.</p></div></aside>`;
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayahHTML(i, null, false)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const ayCard = (it, c) => `<article class="ruq-ay"><h3>${it.t}</h3><div class="u-ref">${refLink(idxOf(it.r[0], it.r[1]))}${it.r[2] ? `<span>–${n(it.r[2])}</span>` : ''}</div>
    <div class="th-ay">${ays(it.r)}</div><p class="ruq-note">${esc(it.n)}</p>
    <div class="ruq-links">${c.id === 'asl' && THEMES.shifa ? `<a class="btn" href="#shifa"><svg><use href="#i-heal"/></svg>تفسيرها ومسائلها في قسم الأمراض والعلاج</a>` : ''}${it.h ? `<a class="btn" href="#ruqya" data-ruqh="${it.h}">الحديث بتخريجه</a>` : ''}</div></article>`;
  const hCard = h => `<article class="ruq-h" id="ruqh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="ruq-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="ruq-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="ruq-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${LANG === 'ar' ? k.replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]) : k})</span>`).join(' · ')}</p>
    ${h.gr || h.dg ? `<p class="ruq-gr"><span>درجته</span> ${h.gr ? `<em class="ruq-badge">${h.gr}</em>` : ''}${h.dg ? `<span class="ruq-dg">${esc(h.dg.replace(/[؛\s]+$/, ''))}</span>` : ''}</p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const qCard = q => { const b = q.bk && TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote ruq-q"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<p class="ruq-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · ${b ? `<span>نقل بلفظه من</span> <span>${esc(b.title)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}` : `<span>${q.ref}</span> <small class="muted">من كتاب غير مضمّن في مشكاة، يُراجع في مطبوعاته</small>`}</figcaption>
    <p class="ruq-note">${esc(q.n)}</p></figure>`; };
  const list = (arr, cls) => `<ol class="ruq-list ${cls}">${arr.map(([t, d]) => `<li><b>${t}</b><p>${esc(d)}</p></li>`).join('')}</ol>`;
const hid = id => R.h.find(h => h.id === id);
  const chips = ids => ids && ids.length ? `<div class="ruq-chips">${ids.map(i => { const h = hid(i); return h ? `<a class="ruq-chip" href="#ruqya" data-ruqh="${h.id}">${esc(h.t)}</a>` : ''; }).join('')}</div>` : '';
  const blk = (b, c) => {
    const k = b[0];
    if (k === 'sub') return `<h3 class="ruq-sub">${esc(b[1])}</h3>`;
    if (k === 'p') return `<p class="ruq-p">${esc(b[1])}</p>`;
    if (k === 'list') return `<ol class="ruq-list ${b[1]}">${b[2].map(([t, d, ev]) => `<li><b>${esc(t)}</b><p>${esc(d)}</p>${chips(ev)}</li>`).join('')}</ol>`;
    if (k === 'ay') return `<div class="ruq-grid">${b[1].map(it => ayCard(it, c)).join('')}</div>`;
    if (k === 'h') return `<div class="ruq-grid">${b[1].map(i => hCard(hid(i))).join('')}</div>`;
    if (k === 'q') return `<div class="ruq-grid">${b[1].map(i => qCard(R.q.find(q => q.id === i))).join('')}</div>`;
    if (k === 'links') return `<div class="ruq-links">${b[1].map(([id, t]) => R.ch.some(x => x.id === id) ? `<a class="btn" href="#ruqya" data-ruqj="${id}">${esc(t)}</a>` : typeof views[id] === 'function' ? `<a class="btn" href="#${id}">${esc(t)}</a>` : '').join('')}</div>`;
    if (k === 'cards') return `<div class="ruq-grid">${b[1].map(o => `<article class="ruq-card ruq-${o.cls}"><div class="ruq-chead"><h3>${esc(o.t)}</h3><em class="ruq-tag">${esc(o.tag)}</em></div><p class="ruq-note">${esc(o.d)}</p>${chips(o.ev)}</article>`).join('')}</div>`;
    if (k === 'cmp') return `<div class="ruq-cmp">${b[1].map(([t, cls, items]) => `<section class="ruq-col ruq-${cls}"><h3>${esc(t)}</h3><ul class="ruq-ul">${items.map(([a, d, ev]) => `<li><b>${esc(a)}</b><p>${esc(d)}</p>${chips(ev)}</li>`).join('')}</ul></section>`).join('')}</div>`;
    return '';
  };
  const body = c => {
    if (c.blocks) return c.blocks.map(b => blk(b, c)).join('');
    if (c.ay) return `<div class="ruq-grid">${c.ay.map(it => ayCard(it, c)).join('')}</div>`;
    if (c.id === 'ulama') return `<div class="ruq-grid">${R.q.filter(q => !q.ch).map(qCard).join('')}</div>`;
    if (c.id === 'dawabit') return list(R.rules, 'ruq-rules');
    if (c.id === 'kayf') return list(R.steps, 'ruq-steps');
    const hs = R.h.filter(h => h.ch === c.id).map(hCard).join('');
    return (c.id === 'mahadhir' ? list(R.warn, 'ruq-warn') : '') + `<div class="ruq-grid">${hs}</div>`;
  };
  const nAy = R.ch.reduce((t, c) => t + (c.ay || []).length, 0);
  V(`<div class="stack ulum ruq">
    <section class="u-hero ruq-hero"><span class="eyebrow">احفظ وتعبّد</span><h1>الرقية الشرعية والتداوي بالقرآن</h1>
      <p class="lead">تعريف الرقية الشرعية وأدلتها، وأنواعها، وأنواع المعالجين ومعايير التمييز بينهم، وأسباب المس والسحر، وكيفية التحصن منهما، بالآيات والأحاديث الصحيحة بتخريجها وأقوال المفسرين بألفاظها.</p>
      <div class="ruq-stats"><span><b class="num">${n(nAy)}</b> <span>آية</span></span><span><b class="num">${n(R.h.length)}</b> <span>حديثاً</span></span><span><b class="num">${n(R.q.length)}</b> <span>نقلاً</span></span></div></section>
    ${notice}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${R.ch.map((c, i) => `<li><a href="#ruqya" data-ruqj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${R.ch.map((c, i) => `<details class="u-ch panel ruq-ch" id="ruq-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${body(c)}</div></details>`).join('')}
    ${notice}
    <p class="muted small">نصوص الآيات من المصحف، ونصوص الأحاديث من الكتب الستة المضمّنة بترقيمها، ونقول المفسرين بلفظها، والتمهيدات والفوائد صياغة موجزة. وأحكام أحاديث السنن من المحدثين كما وردت في النسخة المضمّنة.</p>
  </div>`);
  const go = el => { const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-ruqj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#ruq-' + a.dataset.ruqj)); });
  $$('[data-ruqh]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#ruqh-' + a.dataset.ruqh)); });
}

/* ================= statistics (from v1) */
function stats() {
  const S = Q.surahs, tot = W.w.length, c = Q.checks;
  const mk = S.filter(s => s.type === 'مكية'), md = S.filter(s => s.type === 'مدنية');
  const lf = Q.letters, maxL = lf[0][1];
  const topL = W.lemmas.map((l, i) => [i, l]).filter(([i, l]) => l[2] !== 'P').sort((a, b) => b[1][3] - a[1][3]).slice(0, 15);
  const topR = W.roots.map((r, i) => [i, r]).sort((a, b) => b[1][1] - a[1][1]).slice(0, 15);
  const posC = {}; W.w.forEach(w => { const p = Q.pos[w[3]]; posC[p] = (posC[p] || 0) + 1; });
  const grp = {'الأسماء':['N','PN','ADJ','ACT_PCPL','PASS_PCPL','PRON','REL','DEM','T','LOC','VN'],'الأفعال':['VPERF','VIMPF','VIMPV'],'الحروف':['P']};
  const gsum = Object.entries(grp).map(([k, v]) => [k, v.reduce((s, p) => s + (posC[p] || 0), 0)]);
  const longest = [...S].sort((a, b) => b.ayas - a.ayas)[0], shortest = [...S].sort((a, b) => a.words - b.words)[0];
  V(`<div class="stack">
  <div><div class="eyebrow">الإحصاء العام للقرآن الكريم</div><h1>كل لفظ، وكل جذر، وكل حرف في المصحف</h1>
  <p class="lead">إحصاء مبني على نص مصحف المدينة النبوية (مجمع الملك فهد، رواية حفص عن عاصم) مطابقاً بمدونة القرآن الصرفية.</p></div>
  <div class="grid tiles">
    ${[['السور',S.length],['الآيات',Q.ayat.length],['الكلمات',tot],['الصيغ المختلفة',uniqForms.size],['اللمّات (الأصول المعجمية)',W.lemmas.length],['الجذور',W.roots.length],['الحروف',c.letters],['الأجزاء',30],['الصفحات',604],['سجدات التلاوة',Q.sajdas.length]]
      .map(([k, v]) => `<div class="tile"><b>${n(v)}</b><span>${k}</span></div>`).join('')}
  </div>
  <div class="cols">
    <section class="panel stack"><h2>تحقق سلامة النص</h2>
      <p class="muted" style="margin:0">قوبل رسم كل آية في نسخة مجمع الملك فهد (الإصدار ١٣) بنص مدونة القرآن العربية المبني على نسخة «تنزيل» الموثقة، بعد تجريد الحروف من الحركات والعلامات.</p>
      <div class="pill-row"><span class="chip ok">مطابقة تامة في ${n(Q.ayat.length - 2)} آية من ${n(Q.ayat.length)}</span><span class="chip">${n(S.length)} سورة</span><span class="chip">العدّ الكوفي</span></div>
      <p style="margin:0;font-size:.9rem">الآيتان المتبقيتان (يوسف ٣٩ و٤١: «يَا صَاحِبَيِ السِّجْنِ») تختلفان في رسم الياء الصغيرة فقط، والقراءة واحدة.</p>
      <p class="src" style="margin:0">بصمة الملف (SHA-256): <code>${c.sha256_hafs}</code></p>
    </section>
    <section class="panel stack"><h2>أقسام الكلم</h2>
      <div class="hbars">${gsum.map(([k, v]) => `<div class="hbar" style="grid-template-columns:4.2em 1fr 7em"><span>${k}</span><i style="width:${(v/tot*100).toFixed(1)}%"></i><em>${n(v)} (${n(+(v/tot*100).toFixed(1))}٪)</em></div>`).join('')}</div>
      <div class="pill-row">${Object.entries(posC).sort((a, b) => b[1] - a[1]).map(([p, v]) => `<span class="chip">${POS[p]}: ${n(v)}</span>`).join('')}</div>
      <h3>المكي والمدني</h3>
      <div class="pill-row"><span class="chip gold">مكية: ${n(mk.length)} سورة · ${n(mk.reduce((s, x) => s + x.ayas, 0))} آية</span><span class="chip gold">مدنية: ${n(md.length)} سورة · ${n(md.reduce((s, x) => s + x.ayas, 0))} آية</span></div>
      <p class="muted" style="margin:0;font-size:.9rem">أطول السور: ${longest.name} (${n(longest.ayas)} آية). أقصرها: ${shortest.name} (${n(shortest.words)} كلمات). متوسط كلمات الآية: ${n(+(tot/Q.ayat.length).toFixed(1))}.</p>
    </section>
  </div>
  <div class="cols">
    <section class="panel stack"><h2>تكرار الحروف</h2><p class="muted" style="margin:0;font-size:.88rem">عدد مرات ورود كل حرف في رسم المصحف (الهمزة وألف الوصل حرفان مستقلان).</p>
      <div class="hbars">${lf.map(([k, v]) => `<div class="hbar"><span class="k">${k}</span><i style="width:${(v/maxL*100).toFixed(1)}%"></i><em>${n(v)}</em></div>`).join('')}</div></section>
    <div class="stack">
    <section class="panel stack"><h2>أكثر الألفاظ وروداً</h2><div class="list">${topL.map(([i, l]) => `<div class="row" data-lem="${i}"><span class="t"><b style="font-family:var(--f-quran);font-size:1.2rem">${esc(l[0])}</b> <span class="muted">· ${rootFmt(l[1])}</span></span><span class="n">${n(l[3])}</span></div>`).join('')}</div></section>
    <section class="panel stack"><h2>أكثر الجذور وروداً</h2><div class="list">${topR.map(([i, r]) => `<div class="row" data-root="${i}"><span class="t"><b>${rootFmt(r[0])}</b></span><span class="n">${n(r[1])}</span></div>`).join('')}</div></section>
    </div>
  </div></div>`);
}

/* بيانات TAAM في mods/taam.js: تُحمَّل عند أول فتح للقسم */
/* ================= الفاكهة والطعام في القرآن الكريم: ما سمّاه القرآن من الثمار والأطعمة والأشربة، وأحكام الحلال والطيبات، وآداب الطعام وترك الإسراف، وشكر النعمة وإطعام الطعام
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الكتب الستة المضمّنة (data/hadith)،
   ونقول المفسرين بلفظها من data/t؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد، ولا يُنسب إلى طعام أثر علاجي بغير نص. */
function taam() {
  if (!needMod('taam')) return;
  const D = TAAM, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah tm-q"><span class="tm-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num tm-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const ayCard = it => `<article class="tm-ay"><h3>${it.t}</h3><div class="u-ref">${refOf(it.r)}</div>
    <div class="tm-ays">${ays(it.r)}</div><p class="tm-note">${esc(it.n)}</p>
    <div class="tm-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a>${it.h ? `<a class="btn" href="#taam" data-tmh="${it.h}">الحديث بتخريجه</a>` : ''}</div></article>`;
  const hCard = h => `<article class="tm-h" id="tmh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="tm-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="tm-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="tm-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    ${h.gr || h.dg ? `<p class="tm-gr"><span>درجته</span> ${h.gr ? `<em class="tm-badge">${h.gr}</em>` : ''}${h.dg ? `<span class="tm-dg notranslate" translate="no">${esc(h.dg.replace(/[؛\s]+$/, ''))}</span>` : ''}</p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote tm-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<p class="tm-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption>
    <p class="tm-note small">${esc(q.n)}</p></figure>`; };
  const body = c => { const hs = D.h.filter(h => h.ch === c.id), qs = D.q.filter(q => q.ch === c.id);
    return `<div class="tm-grid">${c.ay.map(ayCard).join('')}</div>
      ${hs.length ? `<h3 class="tm-sub"><svg><use href="#i-scroll"/></svg>من السنة الصحيحة</h3><div class="tm-grid">${hs.map(hCard).join('')}</div>` : ''}
      ${qs.length ? `<h3 class="tm-sub"><svg><use href="#i-book"/></svg>من أقوال المفسرين</h3><div class="tm-grid">${qs.map(qCard).join('')}</div>` : ''}`; };
  const cname = Object.fromEntries(D.cats);
  const foods = `<section class="panel tm-foods"><h2>ما سمّاه القرآن من الطعام والشراب</h2><p class="muted small">اضغط على أي صنف لتقرأ آيته وبابه.</p>
    <div class="tm-chips" role="group"><button type="button" class="tm-chip on" data-tmc="">الكل</button>${D.cats.map(([id, t]) => `<button type="button" class="tm-chip" data-tmc="${id}">${t}</button>`).join('')}</div>
    <div class="tm-fgrid">${D.k.map(k => { const ix = idxOf(k.r[0], k.r[1]); return `<div class="tm-f tm-c-${k.c}" data-c="${k.c}"><span class="tm-fc">${cname[k.c]}</span><b>${k.t}</b><p>${esc(k.d)}</p>
      <span class="tm-kay"><small>الشاهد</small> ${refLink(ix)}</span><a class="tm-kgo" href="#taam" data-tmj="${k.c}">اقرأ الباب</a></div>`; }).join('')}</div></section>`;
  const note = `<div class="tm-warn" role="note"><b>تنبيه</b><p>هذا القسم يعرض ما ورد في القرآن والسنة الصحيحة وأقوال المفسرين بنصوصها، وليس نصيحة طبية؛ وما ورد من ذكر الشفاء نقتصر فيه على لفظ النص دون زيادة، ولا يغني عن مراجعة الطبيب المختص.</p></div>`;
  V(`<div class="stack ulum tm">
    <section class="u-hero tm-hero"><span class="eyebrow">ابحث وحقّق</span><h1>الفاكهة والطعام في القرآن الكريم</h1>
      <p class="lead">الفواكه والأطعمة التي سمّاها القرآن بآياتها، وأحكام الطعام في الحلال والطيبات، وآدابه والاعتدال فيه، وشكر النعمة وإطعام الطعام، بالأحاديث الصحيحة وأقوال المفسرين.</p>
      <div class="tm-stats"><span><b class="num">${n(D.k.length)}</b> <span>صنفاً</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.h.length)}</b> <span>حديثاً</span></span><span><b class="num">${n(D.q.length)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>باباً</span></span></div></section>
    ${note}
    ${foods}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#taam" data-tmj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel tm-ch" id="tm-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${body(c)}</div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونصوص الأحاديث من الكتب الستة المضمّنة بترقيمها، ونقول المفسرين بلفظها من كتبهم المضمّنة؛ أما التمهيدات والفوائد فصياغة موجزة. وأحكام أحاديث السنن من المحدثين كما وردت في النسخة المضمّنة.</p>
  </div>`);
  const go = el => { if (!el) return; const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-tmj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#tm-' + a.dataset.tmj)); });
  $$('[data-tmh]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#tmh-' + a.dataset.tmh)); });
  $$('[data-tmc]').forEach(b => b.onclick = () => { const c = b.dataset.tmc; $$('[data-tmc]').forEach(x => x.classList.toggle('on', x === b)); $$('.tm-f').forEach(f => { f.hidden = !!c && f.dataset.c !== c; }); });
}
views.taam = taam;
/* الحج والعمرة: بيانات HAJJ وعرضه في mods/hajj.js */
function hajj() { if (!needMod('hajj')) return; window.hajjView(); }
views.hajj = hajj;
/* ================= أدعية المناسبات والمناسك والعبادات: يُحمَّل fiqh.js (البيانات والعرض) عند أول فتح */
function fiqhOpen(key) {
  if (window.fiqhRender) return fiqhRender(key);
  if (!fiqhOpen.s) { V(`<p class="loading">جارٍ فتح القسم…</p>`); fiqhOpen.s = document.createElement('script'); fiqhOpen.s.src = 'fiqh.js'; document.head.appendChild(fiqhOpen.s); }
  fiqhOpen.s.addEventListener('load', () => { if (location.hash === '#' + key) fiqhRender(key); }, { once: true });
  fiqhOpen.s.addEventListener('error', () => { fiqhOpen.s.remove(); fiqhOpen.s = null; V(`<p class="loading">تعذّر فتح القسم، تحقق من الاتصال ثم أعد المحاولة.</p>`); }, { once: true });
}
views.adiya = () => fiqhOpen('adiya');
views.ibadat = () => fiqhOpen('ibadat');
/* ================= الأنبياء والمرسلون في القرآن الكريم: الخمسة والعشرون المذكورون بأسمائهم بترتيبهم الزمني وأقوامهم، والنبي والرسول، وأولو العزم، ومن ذُكروا بلا اسم ومن اختُلف في نبوتهم
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من صحيح البخاري المضمّن (data/hadith)،
   ونقول المفسرين بلفظها من data/t؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد، ولا يُنسب إلى نبي ما لم يرد في القرآن أو الحديث الصحيح أو قول مفسر منقول بلفظه. */
function rusul() {
  if (!needMod('rusul')) return;
  const D = RUSUL, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const ayCard = it => `<article class="rs-ay"><h3>${it.t}</h3><div class="u-ref">${refOf(it.r)}</div>
    <div class="rs-ays">${ays(it.r)}</div><p class="rs-note">${esc(it.n)}</p>
    <div class="rs-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div></article>`;
  const hCard = h => `<article class="rs-h" id="rsh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p>
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<p class="rs-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption>
    <p class="rs-note small">${esc(q.n)}</p></figure>`; };
  const hadarat = typeof views.hadarat === 'function';
  const pCard = p => { const hs = D.h.filter(h => h.p === p.id && h.ch === 'named'), rl = p.lb.some(l => /رسول|المرسلين/.test(l[0]));
    const full = p.id === 'muhammad' ? 'محمد' : p.n;
    return `<details class="rs-p panel" id="rs-p-${p.id}" data-ulu="${p.ulu}" data-rl="${rl ? 1 : 0}"><summary><span class="u-n">${n(p.k)}</span><span class="rs-sn"><b class="u-t">${p.n}</b><span class="rs-e">${p.e}</span></span>
      <span class="rs-chips">${p.ulu ? '<span class="rs-chip gold">أولو العزم من الرسل</span>' : ''}${rl ? '<span class="rs-chip">رسول</span>' : ''}<span class="rs-chip muted"><span class="num">${n(p.c)}</span> <span>مرة</span></span></span></summary>
      <div class="u-body stack tight">
        <h4 class="rs-h4">ملخص ما صرّح به القرآن</h4><p class="rs-sum">${esc(p.s)}</p>
        <p class="rs-meta"><b>قومه</b> ${esc(p.qw)}${hadarat && p.hd ? ` · <a href="#hadarat-${p.hd}">قوم النبي في ركن الحضارات</a>` : ''}</p>
        <div class="rs-lb"><b>وصفه القرآن</b> ${p.lb.length ? `<ul>${p.lb.map(([t, s, a]) => `<li>${t} <span class="u-ref">${refLink(idxOf(s, a))}</span></li>`).join('')}</ul>` : `<span class="muted small">لم يصرّح القرآن بوصفه نبياً أو رسولاً بلفظ الآية؛ والتفاصيل في النقل أدناه.</span>`}</div>
        <h4 class="rs-h4">آيات مختارة</h4>
        <div class="rs-grid">${p.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
        <h4 class="rs-h4">مواضع قصته</h4>
        <p class="rs-sites small"><span class="num">${n(p.c)}</span> <span>مرة</span> · <span class="num">${n(p.ns)}</span> <span>سورة</span> · ${p.sr.slice(0, 6).map(r => refLink(r[0])).join('، ')}</p>
        <h4 class="rs-h4">من أقوال المفسرين</h4>${qCard({ ...p.q, ch: 'p' })}
        ${hs.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${hs.map(hCard).join('')}</div>` : ''}
        <div class="rs-links"><a class="btn" href="#pa${idxOf(p.ay[0][0], p.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a><a class="btn" data-open="anbiya|${esc(full)}" href="#t-anbiya">القصة الموسّعة</a></div>
      </div></details>`; };
  const body = c => { const hs = c.id === 'named' ? [] : D.h.filter(h => h.ch === c.id), qs = D.q.filter(q => q.ch === c.id);
    return `${c.id === 'named' ? `<div class="rs-chips2" role="group"><button type="button" class="rs-fc on" data-rsf="">الكل</button><button type="button" class="rs-fc" data-rsf="ulu">أولو العزم</button><button type="button" class="rs-fc" data-rsf="rl">وُصفوا بالرسالة</button></div>
        <ol class="rs-line" aria-label="الأنبياء بترتيبهم الزمني">${D.p.map(p => `<li><a href="#rusul" data-rsp="${p.id}"><span class="u-n">${n(p.k)}</span>${p.n}</a></li>`).join('')}</ol>
        <div class="rs-plist">${D.p.map(pCard).join('')}</div>` : ''}
      ${c.ay.length ? `<div class="rs-grid">${c.ay.map(ayCard).join('')}</div>` : ''}
      ${qs.length ? `<h3 class="rs-sub"><svg><use href="#i-book"/></svg>من أقوال المفسرين</h3><div class="rs-grid">${qs.map(qCard).join('')}</div>` : ''}
      ${hs.length ? `<h3 class="rs-sub"><svg><use href="#i-scroll"/></svg>من السنة الصحيحة</h3><div class="rs-grid">${hs.map(hCard).join('')}</div>` : ''}`; };
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>الترتيب الزمني تقريبي: لم يرد في القرآن ولا في الصحيح ترتيب تاريخي لجميع الأنبياء، وهو على ما ذكره المؤرخون والمفسرون كابن كثير في «قصص الأنبياء» و«البداية والنهاية»، وفي بعضه خلاف. والتلخيصات صياغتنا مما صرّح به القرآن، أما الآيات والأحاديث ونقول المفسرين فبألفاظها من المصادر المضمّنة.</p></div>`;
  V(`<div class="stack ulum rs">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الأنبياء والمرسلون في القرآن الكريم</h1>
      <p class="lead">الأنبياء الخمسة والعشرون المذكورون بأسمائهم، والنبي والرسول وأولو العزم، ومن ذُكروا بلا اسم، بآياتها ونقول المفسرين وأحاديث البخاري.</p>
      <div class="rs-stats"><span><b class="num">${n(D.p.length)}</b> <span>نبياً</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.h.length)}</b> <span>حديثاً</span></span><span><b class="num">${n(D.q.length + D.p.length)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>باباً</span></span></div></section>
    ${note}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#rusul" data-rsj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch" id="rs-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${body(c)}</div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من صحيح البخاري المضمّن بترقيمها، ونقول المفسرين بلفظها من كتبهم المضمّنة؛ أما التمهيدات والملخصات فصياغة موجزة مما صرّح به القرآن، ولا يُنسب إلى نبي ما لم يرد في القرآن أو في حديث صحيح أو في قول مفسر منقول بلفظه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-rsj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#rs-' + a.dataset.rsj)); });
  $$('[data-rsp]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#rs-p-' + a.dataset.rsp)); });
  $$('[data-rsf]').forEach(b => b.onclick = () => { const f = b.dataset.rsf; $$('[data-rsf]').forEach(x => x.classList.toggle('on', x === b));
    $$('.rs-p').forEach(p => { p.hidden = f === 'ulu' ? p.dataset.ulu !== '1' : f === 'rl' ? p.dataset.rl !== '1' : false; });
    $$('.rs-line li').forEach((li, i) => { const p = D.p[i]; li.hidden = f === 'ulu' ? !p.ulu : f === 'rl' ? !p.lb.some(l => /رسول|المرسلين/.test(l[0])) : false; }); });
}
views.rusul = rusul;
/* ================= الفقه من القرآن الكريم: آيات الأحكام مبوّبة على أبواب الفقه، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال العلماء بلفظها من كتبهم المضمّنة (السعدي والقرطبي وابن كثير)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد،
   ولا يرجّح الباب بين المذاهب: يعرض الخلاف كما قاله أصحابه. */
function fiqhq() {
  if (!needMod('fiqhq')) return;
  const D = FIQHQ, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel fq-t" id="fq-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['ibadat', 'فقه العبادات: الصيام والزكاة', 'الصيام والزكاة: أحكامهما من الآيات وأقوال المفسرين والخلاف بين المذاهب.'], ['hajj', 'الحج والعمرة', 'مناسك الحج والعمرة خطوة بخطوة بآياتها.'], ['nikah', 'الزواج والطلاق وأحكام الأسرة المسلمة', 'الخطبة والعقد والمهر والمعاشرة والنشوز والفراق وبرّ الوالدين.'], ['tifl', 'الأطفال وأحكامهم في القرآن', 'النسب واليتيم والتربية والاستئذان والبلوغ والرشد.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال العلماء مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«الجامع لأحكام القرآن» للقرطبي و«تفسير القرآن العظيم» لابن كثير؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما بين الأقوال من خلاف يُعرض كما قاله أصحابه دون ترجيح من مشكاة. هذا الباب للتعلّم والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs fq">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الفقه من القرآن الكريم</h1>
      <p class="lead">آيات الأحكام مبوّبة على أبواب الفقه، بآياتها بخط المصحف وأقوال العلماء بألفاظها من كتب التفسير والأحكام المضمّنة، مع معنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>مسألة</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field fq-find" type="search" placeholder="ابحث في المسائل" aria-label="ابحث في المسائل" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#fiqhq" data-fqj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch fq-ch" id="fq-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال العلماء بلفظها من كتبهم المضمّنة؛ أما عناوين المسائل وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى عالم قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-fqj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#fq-ch-' + a.dataset.fqj)); });
  const f = $('.fq-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.fq-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.fq-ch'); if (c) c.open = true; } });
    $$('.fq-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.fq-t')].some(t => !t.hidden); }); };
}
views.fiqhq = fiqhq;
/* ================= قصص القرآن المستفيضة والعبر: قصص الأنبياء والصالحين بدروسها، وعبر الأمم السابقة وسنن الله فيها
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونقول المفسرين والأحاديث بلفظها من data/t وdata/hadith؛
   والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد، ولا يُنسب إلى نبي أو قوم ما لم يرد في القرآن أو الحديث الصحيح أو قول مفسر منقول بلفظه. */
function qasasx() {
  if (!needMod('qasasx')) return;
  const D = QASASX, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b], cap) => { const o = [], last = Math.min(b || a, a + cap - 1); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] > r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn && q.en ? `<p class="rs-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const hCard = h => `<article class="rs-h" id="qmh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p>
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const hadarat = typeof views.hadarat === 'function';
  const HD = { nuh: 'nuh', ad: 'ad', thamud: 'thamud', lut: 'lut', madyan: 'madyan', firaun: 'firaun', saba: 'saba' };
  const epCard = e => `<article class="rs-ay"><h3>${e.t}</h3><div class="u-ref">${refOf(e.r)}</div><div class="rs-ays">${ays(e.r, 5)}</div></article>`;
  const lsCard = (l, i) => `<article class="qm-ls"><h3><span class="u-n">${num(i + 1)}</span>${l.t}</h3>
    <div class="u-ref">${refOf(l.r)}</div><div class="rs-ays">${ays(l.r, 4)}</div>${qCard(l.q)}</article>`;
  const sCard = (st, k) => { const hs = D.h.filter(h => h.p === st.id);
    return `<details class="rs-p panel" id="qm-s-${st.id}"><summary><span class="u-n">${num(k + 1)}</span><span class="rs-sn"><b class="u-t">${st.n}</b></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(st.eps.length)}</span> <span>مواضع القصة في القرآن</span></span><span class="rs-chip gold"><span class="num">${n(st.ls.length)}</span> <span>الدروس المستفادة</span></span></span></summary>
      <div class="u-body stack tight">
        <h4 class="rs-h4">تمهيد القصة</h4><p class="rs-sum">${esc(st.intro)}</p>
        ${st.sb ? `<div class="qm-sum"><div><b>سبب الهلاك</b><p>${st.sb}</p></div><div><b>كيف هلكوا</b><p>${st.uq}</p></div><div class="g"><b>السنة الإلهية المستفادة</b><p>${st.sn}</p></div></div>` : ''}
        ${hadarat && HD[st.id] ? `<p class="small"><a href="#hadarat-${HD[st.id]}">الجانب الحضاري والآثار في ركن الحضارات</a></p>` : ''}
        <h4 class="rs-h4">مواضع القصة في القرآن</h4><div class="rs-grid">${st.eps.map(epCard).join('')}</div>
        ${st.ctx ? `<h4 class="rs-h4">من أقوال المفسرين</h4>${qCard(st.ctx)}` : ''}
        <h4 class="rs-h4">الدروس المستفادة</h4><div class="qm-lsl">${st.ls.map(lsCard).join('')}</div>
        ${hs.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${hs.map(hCard).join('')}</div>` : ''}
        <div class="rs-links"><a class="btn" href="#pa${idxOf(st.eps[0].r[0], st.eps[0].r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a>${st.cat === 'a' ? '<a class="btn" href="#rusul">الأنبياء والمرسلون</a>' : ''}</div>
      </div></details>`; };
  const snCard = (l, i) => `<article class="qm-ls"><h3><span class="u-n">${num(i + 1)}</span>${l.t}</h3>
    <div class="u-ref">${refOf(l.r)}</div><div class="rs-ays">${ays(l.r, 3)}</div>${qCard(l.q)}</article>`;
  const chapters = [
    { id: 'a', t: 'قصص الأنبياء والصالحين ودروسها', d: 'قصة كل نبي وصالح كما تتابعت في مواضعها من القرآن، يليها أقوال المفسرين ثم الدروس المستفادة وكل درس مربوط بآيته وبقول مفسر بلفظه.', body: () => `<ol class="rs-line" aria-label="القصص">${D.s.map((s, i) => `<li><a href="#qasasx" data-qmp="${s.id}"><span class="u-n">${num(i + 1)}</span>${s.n}</a></li>`).join('')}</ol><div class="rs-plist">${D.s.map(sCard).join('')}</div>` },
    { id: 'u', t: 'عبر من الأمم السابقة', d: 'الأمم التي أهلكها الله بعد التكذيب: لماذا هلكوا، وكيف، وما السنة الإلهية المستفادة؛ والعبرة هنا غير ركن الحضارات الذي يعرض الحضارة والآثار.', body: () => `<ol class="rs-line" aria-label="الأمم">${D.u.map((s, i) => `<li><a href="#qasasx" data-qmp="${s.id}"><span class="u-n">${num(i + 1)}</span>${s.n}</a></li>`).join('')}</ol><div class="rs-plist">${D.u.map(sCard).join('')}</div>` },
    { id: 'sn', t: 'السنن الإلهية في الأمم', d: 'آيات قرّرها القرآن قاعدةً في هلاك الأمم وبقائها، بتفسيرها من السعدي بلفظه.', body: () => `<div class="qm-lsl">${D.sn.map(snCard).join('')}</div>` },
  ];
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>التمهيدات وعناوين الدروس صياغتنا موجزة مما صرّح به القرآن، أما الآيات بلفظ مصحف المدينة، والدروس وأقوال المفسرين والأحاديث فبألفاظها من المصادر المضمّنة، ولا يُنسب إلى نبي أو قوم ما لم يرد في القرآن أو في حديث صحيح أو في قول مفسر منقول بلفظه. الترجمة الإنجليزية لنقول المفسرين موجزة بالمعنى.</p></div>`;
  V(`<div class="stack ulum rs qm">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>قصص القرآن المستفيضة والعبر</h1>
      <p class="lead">عشر قصص من قصص الأنبياء والصالحين بمواضعها في القرآن، وثماني أمم سابقة بأسباب هلاكها وسنن الله فيها، والدروس المستفادة بأقوال المفسرين بلفظها.</p>
      <div class="rs-stats"><span><b class="num">${n(D.s.length)}</b> <span>قصص</span></span><span><b class="num">${n(D.u.length)}</b> <span>أمم</span></span><span><b class="num">${n(D.nls)}</b> <span>درساً</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.h.length)}</b> <span>حديثاً</span></span></div></section>
    ${note}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${chapters.map((c, i) => `<li><a href="#qasasx" data-qmj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${chapters.map((c, i) => `<details class="u-ch panel rs-ch" id="qm-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${c.body()}</div></details>`).join('')}
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-qmj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#qm-' + a.dataset.qmj)); });
  $$('[data-qmp]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#qm-s-' + a.dataset.qmp)); });
}
views.qasasx = qasasx;
/* ================= الأحاديث النبوية وذكرها في القرآن الكريم: ستة أبواب، كل مادة آية ثم حديث صحيح بتخريجه ودرجته ثم بيان الصلة ونقل من المفسرين
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الكتب الستة المضمّنة (data/hadith)،
   ونقول المفسرين بلفظها من data/t؛ والبيانات في mods/hadithq.js وتُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد، ولا يُذكر فيها حديث ضعيف. */
function hadithq() {
  if (!needMod('hadithq')) return;
  const D = HADITHQ, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah hq-q"><span class="hq-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num hq-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const hCard = h => `<div class="hq-h"><blockquote class="hq-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    <p class="hq-tx"><span>رواه</span> <b>${bk(h.b)}</b> <span class="num">(${num(h.n)})</span></p>
    <p class="hq-gr"><span>درجته</span> <em class="hq-badge">${esc(h.gr)}</em></p></div>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote hq-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn && q.en ? `<p class="hq-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const src = e => [...new Set(e.h.map(h => h.b))];
  const kind = e => src(e).some(b => b !== 'bukhari' && b !== 'muslim') ? 'sunan' : src(e).join(' ');
  const eCard = (e, i) => `<details class="hq-e panel" id="hq-${e.id}" data-k="${kind(e)}"><summary><span class="u-n">${n(i + 1)}</span><span class="hq-sn"><b class="u-t">${e.t}</b>
      <span class="hq-e2">${e.ay.map(r => refOf(r)).join(' ، ')}</span></span>
      <span class="hq-chips">${src(e).map(b => `<span class="hq-chip">${HAD_SHORT[b]}</span>`).join('')}</span></summary>
    <div class="u-body stack tight">
      <div class="hq-ays">${e.ay.map(ays).join('')}</div>
      ${e.h.map(hCard).join('')}
      ${enOn ? `<div class="hq-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(e.en_h)}</p></div>` : ''}
      <div class="th-use"><b>الصلة بين الحديث والآية</b><p>${esc(e.f)}</p></div>
      <h4 class="hq-h4">من أقوال المفسرين</h4>${qCard(e.q)}
      <div class="hq-links"><a class="btn" href="#pa${idxOf(e.ay[0][0], e.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0; const idxOfE = {}; D.e.forEach(e => { idxOfE[e.id] = k++; });
  const body = c => `<div class="hq-list">${D.e.filter(e => e.ch === c.id).map(e => eCard(e, idxOfE[e.id])).join('')}</div>`;
  const note = `<div class="hq-warn" role="note"><b>تنبيه المنهج</b><p>الآية بلفظ مصحف المدينة (مجمع الملك فهد)، والحديث مقتطع بلفظه من الكتب الستة المضمّنة بتخريجه ورقمه، ودرجته من الصحيحين أو من مصدر البيانات لأحاديث السنن؛ ونقل المفسر بلفظه من التفاسير المضمّنة. أما العناوين وبيان وجه الصلة فصياغة موجزة مبنية على الحديث وقول المفسر، ولا حديث ضعيف في هذا الباب.</p></div>`;
  const rq = typeof views.ruqya === 'function', ul = typeof views.ulum === 'function', ar = typeof views.arbain === 'function';
  const see = c => c.id === 'fadl' && rq ? '<p class="small hq-see"><a href="#ruqya">الرقية الشرعية</a></p>' : c.id === 'asbab' && ul ? '<p class="small hq-see"><a href="#ulum">علوم القرآن</a></p>' : '';
  V(`<div class="stack ulum hq">
    <section class="u-hero hq-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الأحاديث النبوية وذكرها في القرآن الكريم</h1>
      <p class="lead">بكل حديث صحيح آيته ونصه المخرَّج وبيان الصلة بينهما بأقوال المفسرين، في ستة أبواب: السنة في القرآن، والتفسير النبوي، وآيات تلاها النبي ﷺ، وفضل آيات وسور، وأحاديث نزول الآيات، وآيات في دعائه ﷺ.</p>
      <div class="hq-stats"><span><b class="num">${n(D.e.length)}</b> <span>مادة</span></span><span><b class="num">${n(D.nh)}</b> <span>حديثاً</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.ch.length)}</b> <span>باباً</span></span></div></section>
    ${note}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#hadithq" data-hqj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    <div class="hq-tools" role="search"><input id="hqs" type="search" class="hq-search" aria-label="ابحث في الباب" placeholder="ابحث في الآيات والأحاديث والعناوين"><div class="hq-chips2" role="group"><button type="button" class="hq-fc on" data-hqf="">الكل</button><button type="button" class="hq-fc" data-hqf="bukhari">البخاري</button><button type="button" class="hq-fc" data-hqf="muslim">مسلم</button><button type="button" class="hq-fc" data-hqf="sunan">السنن</button></div></div>
    <p class="hq-none muted" hidden>لا نتائج مطابقة.</p>
    ${D.ch.map((c, i) => `<details class="u-ch panel hq-ch" id="hq-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span> <em class="hq-cnt">${n(D.e.filter(e => e.ch === c.id).length)}</em></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${body(c)}${see(c)}</div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الكتب الستة المضمّنة بترقيمها، ونقول المفسرين بلفظها من كتبهم المضمّنة؛ أما العناوين وبيان وجه الصلة فصياغة موجزة.${ar ? ' وللأحاديث الجامعة انظر «الأحاديث الأربعون النووية».' : ''}</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-hqj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#hq-ch-' + a.dataset.hqj)); });
  const rows = $$('.hq-e'); let flt = '';
  const nz = s => norm(String(s || '')).replace(/\s+/g, ' ');
  rows.forEach(r => { r._t = nz(r.textContent); });
  const apply = () => { const q = nz($('#hqs').value); let any = 0;
    rows.forEach(r => { const show = (!flt || r.dataset.k.split(' ').includes(flt)) && (!q || r._t.includes(q)); r.hidden = !show; if (show) any++; });
    $$('.hq-ch').forEach(c => { const v = [...c.querySelectorAll('.hq-e')].some(r => !r.hidden); c.hidden = !v; if (v && (q || flt)) c.open = true; });
    $('.hq-none').hidden = any > 0; };
  $('#hqs').oninput = apply;
  $$('[data-hqf]').forEach(b => b.onclick = () => { flt = b.dataset.hqf; $$('[data-hqf]').forEach(x => x.classList.toggle('on', x === b)); apply(); });
  const h = location.hash.match(/^#hadithq[:\/-](.+)$/); if (h) go($('#hq-' + decodeURIComponent(h[1])));
}
views.hadithq = hadithq;
/* ================= توصيات القرآن الكريم من كلام رب العالمين: الوصايا والأوامر والتوجيهات المباشرة من الله تعالى لعباده
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونقول المفسرين بلفظها من data/t؛ والبيانات تُبنى بسكربت من هذه المصادر.
   حدّ الركن: نص الوصية أو الأمر ذاته ودلالته، لا غاية الخلق (وظيفة الإنسان) ولا أصناف الناس ولا تفصيل الأحكام (فقه العبادات). */
function tawsiyat() {
  if (!needMod('tawsiyat')) return;
  const D = TAWSIYAT, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah tw-q"><span class="tw-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num tw-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote tw-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn && q.en ? `<p class="tw-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const card = it => `<article class="tw-i panel" id="tw-${it.id}" data-wd="${it.wd}" data-s="${esc(it.t + ' ' + it.n)}"><header><h3>${it.t}</h3>${it.wd ? '<span class="tw-chip gold">بلفظ الوصية</span>' : ''}</header>
    <div class="u-ref">${refOf(it.r)}</div><div class="tw-ays">${ays(it.r)}</div>
    <p class="tw-note"><b>ما توصي به الآيات</b> ${esc(it.n)}</p>
    <h4 class="tw-h4">من أقوال المفسرين</h4>${qCard(it.q)}
    <div class="tw-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div></article>`;
  const body = c => D.i.filter(x => x.ch === c.id).map(card).join('');
  const nIt = D.i.length;
  V(`<div class="stack ulum tw">
    <section class="u-hero tw-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>توصيات القرآن الكريم من كلام رب العالمين</h1>
      <p class="lead">الوصايا والأوامر والتوجيهات المباشرة التي خاطب الله بها عباده في القرآن، مبوّبة بحسب موضوعها: كل توصية بآياتها بخط المصحف وبنقل حرفي من كتب التفسير.</p>
      <div class="tw-stats"><span><b class="num">${n(nIt)}</b> <span>توصية قرآنية</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nwd)}</b> <span>بلفظ الوصية</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    <div class="tw-warn" role="note"><b>تنبيه المنهج</b><p>هذا الركن للتوصية الصريحة نفسها: ما أمر الله به عباده أو نهاهم عنه أو أوصاهم به في الآيات، فلا يكرر «وظيفة الإنسان في القرآن» (غاية الخلق ومهمته) ولا «أقسام الناس» (أصناف المخاطبين) ولا «فقه العبادات» و«الفقه من القرآن الكريم» (تفصيل الأحكام). عناوين التوصيات وملخصاتها صياغتنا مما دلت عليه الآيات نفسها، أما الآيات ونقول المفسرين فبألفاظها من المصادر المضمّنة.</p></div>
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#tawsiyat" data-twj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t} <span class="muted small">(<span class="num">${n(D.i.filter(x => x.ch === c.id).length)}</span>)</span></a></li>`).join('')}</ol></nav>
    <div class="tw-tools"><div class="tw-chips2" role="group"><button type="button" class="tw-fc on" data-twf="">الكل</button><button type="button" class="tw-fc" data-twf="wd">بلفظ الوصية</button></div>
      <input type="search" class="tw-find" id="tw-find" placeholder="${LANG === 'ar' ? 'ابحث في التوصيات…' : 'Search the counsels…'}" aria-label="${LANG === 'ar' ? 'ابحث في التوصيات' : 'Search the counsels'}"></div>
    <p class="tw-none muted" id="tw-none" hidden>لا توجد توصية مطابقة.</p>
    ${D.ch.map((c, i) => `<details class="u-ch panel tw-ch" id="tw-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="tw-grid">${body(c)}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، والنقول من تفسير السعدي بلفظها من الكتاب المضمّن، وما بين معقوفين فيها من أصل الكتاب، وما انتهى بنقاط فهو اقتطاع من الجملة. ولا يُنسب إلى الله تعالى في هذا الركن إلا ما نصّت عليه الآيات.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-twj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#tw-ch-' + a.dataset.twj)); });
  const apply = () => { const f = ($('.tw-fc.on') || {}).dataset ? $('.tw-fc.on').dataset.twf : '', q = ($('#tw-find').value || '').trim(); let shown = 0;
    $$('.tw-i').forEach(c => { const ok = (f !== 'wd' || c.dataset.wd === '1') && (!q || c.dataset.s.includes(q)); c.hidden = !ok; if (ok) shown++; });
    $$('.tw-ch').forEach(d => { const any = $$('.tw-i', d).some(c => !c.hidden); d.hidden = !any; if ((q || f) && any) d.open = true; });
    $('#tw-none').hidden = shown > 0; };
  $$('[data-twf]').forEach(b => b.onclick = () => { $$('[data-twf]').forEach(x => x.classList.toggle('on', x === b)); apply(); });
  $('#tw-find').oninput = apply;
}
views.tawsiyat = tawsiyat;
/* ================= الزواج والطلاق وأحكام الأسرة المسلمة في القرآن: مسائل الزواج والفراق والوالدين، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال العلماء بلفظها من كتبهم المضمّنة (السعدي والقرطبي وابن كثير)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد،
   ولا يرجّح الباب بين المذاهب: يعرض الخلاف كما قاله أصحابه. */
function nikah() {
  if (!needMod('nikah')) return;
  const D = NIKAH, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel nk-t" id="nk-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['fiqhq', 'الفقه من القرآن الكريم', 'مسائل النكاح والمهر والمحرَّمات والتعدد والطلاق والخلع والعدة والإيلاء والظهار والرضاع والنفقة واللعان.'], ['tifl', 'الأطفال وأحكامهم في القرآن', 'النسب واليتيم والتربية والاستئذان والبلوغ والرشد.'], ['usra', 'ركن الأسرة في القرآن', 'الزواج والوالدان والأبناء والتربية وقصص الأسر.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال العلماء مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما بين الأقوال من خلاف يُعرض كما قاله أصحابه دون ترجيح من مشكاة. هذا الركن للتعلّم والمدارسة وليس فتوى، ويُرجع في النوازل الأسرية إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs fq">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الزواج والطلاق وأحكام الأسرة المسلمة</h1>
      <p class="lead">آيات الزواج والفراق وأحكام الأسرة: الخطبة والعقد والمهر والمعاشرة والنشوز والفراق والوالدان والأولاد، بآياتها بخط المصحف وأقوال العلماء بألفاظها، ومعنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>مسألة</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="panel rs-note"><b>مسائل أخرى في الأسرة تجدها في «الفقه من القرآن»</b><p>النكاح والمهر، والمحرَّمات من النساء، والتعدد، والطلاق والخلع، والعدة، والإيلاء والظهار، والرضاع والحضانة، والنفقة، واللعان: كلها في باب «الأسرة» من «الفقه من القرآن الكريم»، فلم تُكرَّر هنا.</p>${typeof views.fiqhq === 'function' ? `<a class="btn" href="#fiqhq">افتح باب الأسرة في الفقه من القرآن</a>` : ''}</div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field nk-find" type="search" placeholder="ابحث في المسائل" aria-label="ابحث في المسائل" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#nikah" data-nkj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch nk-ch" id="nk-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال العلماء بلفظها من كتبهم المضمّنة؛ أما عناوين المسائل وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى عالم قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-nkj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#nk-ch-' + a.dataset.nkj)); });
  const f = $('.nk-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.nk-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.nk-ch'); if (c) c.open = true; } });
    $$('.nk-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.nk-t')].some(t => !t.hidden); }); };
}
views.nikah = nikah;
/* ================= العمل في القرآن الكريم: منزلة العمل والكسب والسعي في الأرض، مبوّبة بمحاورها، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير والقرطبي)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function amal() {
  if (!needMod('amal')) return;
  const D = AMAL, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel am-t" id="am-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['wazifa', 'وظيفة الإنسان في القرآن', 'الوظيفة الوجودية للإنسان: العبادة والخلافة والعمارة والأمانة.'], ['fiqhq', 'الفقه من القرآن الكريم', 'أحكام المعاملات المالية من الآيات: الربا والبيع والدَّين.'], ['asnaf', 'أقسام الناس وأنواعهم', 'أصناف الناس في القرآن بحسب أعمالهم ومقاماتهم.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في الأقوال من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs am">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>العمل في القرآن الكريم</h1>
      <p class="lead">منزلة العمل والكسب والسعي في الأرض كما وردت في القرآن: آياتها بخط المصحف وأقوال المفسرين بألفاظها في معناها وما يُستفاد منها، مع معنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field am-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#amal" data-amj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch am-ch" id="am-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-amj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#am-ch-' + a.dataset.amj)); });
  const f = $('.am-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.am-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.am-ch'); if (c) c.open = true; } });
    $$('.am-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.am-t')].some(t => !t.hidden); }); };
}
views.amal = amal;
/* ================= الأطفال وأحكامهم في القرآن: مسائل النسب واليتيم والتربية والبلوغ، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال العلماء بلفظها من كتبهم المضمّنة (السعدي والقرطبي وابن كثير)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد،
   ولا يرجّح الباب بين المذاهب: يعرض الخلاف كما قاله أصحابه. */
function tifl() {
  if (!needMod('tifl')) return;
  const D = TIFL, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel tl-t" id="tl-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['fiqhq', 'الفقه من القرآن الكريم', 'الرضاع والحضانة والنفقة والميراث والوصية.'], ['nikah', 'الزواج والطلاق وأحكام الأسرة المسلمة', 'برّ الوالدين والحمل والفصال وأحكام الأسرة.'], ['kids', 'الأطفال في القرآن', 'قصص الأطفال والصغار في القرآن.'], ['usra', 'ركن الأسرة في القرآن', 'الزواج والوالدان والأبناء والتربية وقصص الأسر.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال العلماء مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما بين الأقوال من خلاف يُعرض كما قاله أصحابه دون ترجيح من مشكاة. هذا الركن للتعلّم والمدارسة وليس فتوى، ويُرجع في أحكام الأطفال والوصاية والحجر إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs fq">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الأطفال وأحكامهم في القرآن</h1>
      <p class="lead">آيات الأطفال وأحكامهم: النسب وحق اليتيم وحرمة النفس والتربية والدعاء بصلاح الذرية والاستئذان والبلوغ والرشد، بآياتها بخط المصحف وأقوال العلماء بألفاظها، ومعنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>مسألة</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="panel rs-note"><b>مسائل أخرى تخص الطفل تجدها في بابَين آخرين</b><p>الرضاع والحضانة والنفقة وميراث الأولاد ووصية الوالدين في باب «الأسرة» من «الفقه من القرآن الكريم»، وبرّ الوالدين والحمل والفصال في «الزواج والطلاق وأحكام الأسرة المسلمة»؛ فلم تُكرَّر هنا.</p><div class="rs-links">${typeof views.fiqhq === 'function' ? `<a class="btn" href="#fiqhq">افتح باب الأسرة في الفقه من القرآن</a>` : ''}${typeof views.nikah === 'function' ? `<a class="btn" href="#nikah">افتح الزواج والطلاق وأحكام الأسرة</a>` : ''}</div></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field tl-find" type="search" placeholder="ابحث في المسائل" aria-label="ابحث في المسائل" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#tifl" data-tlj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch tl-ch" id="tl-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال العلماء بلفظها من كتبهم المضمّنة؛ أما عناوين المسائل وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى عالم قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-tlj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#tl-ch-' + a.dataset.tlj)); });
  const f = $('.tl-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.tl-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.tl-ch'); if (c) c.open = true; } });
    $$('.tl-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.tl-t')].some(t => !t.hidden); }); };
}
views.tifl = tifl;
/* ================= الحيوانات والطير في القرآن الكريم: كل كائن بمواضع ذكره بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير والقرطبي) في وجه العبرة؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function hayawan() {
  if (!needMod('hayawan')) return;
  const D = HAYAWAN, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel hy-t" id="hy-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['rusul', 'الأنبياء والمرسلون', 'قصص الأنبياء والمرسلين بآياتها وأحاديثها.'], ['qasasx', 'قصص القرآن المستفيضة', 'قصص الأنبياء مفصّلة بأقوال المفسرين.'], ['amthal', 'أمثال القرآن', 'الأمثال المضروبة في القرآن وأمثال النبي ﷺ.'], ['taam', 'الفاكهة والطعام في القرآن', 'ما ذُكر من الطعام والشراب والثمار، ومنه العسل واللحم.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في الأقوال من أحاديث وآثار وقصص فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. وكل كائن ورد في أكثر من باب (قصص الأنبياء، الأمثال) فهنا جمع لمواضعه وأقوال المفسرين في عبرته، وللتفصيل الكامل يُنظر الباب الآخر. هذا الباب للتدبّر والمدارسة وليس فتوى.</p></div>`;
  V(`<div class="stack ulum rs hy">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الحيوانات والطير في القرآن الكريم</h1>
      <p class="lead">ما ذُكر في القرآن من الحيوان والطير والدواب، كل كائن بمواضع ذكره بخط المصحف وأقوال المفسرين بألفاظها في وجه العبرة والحكمة من ذكره، مع معنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>كائن</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field hy-find" type="search" placeholder="ابحث في الكائنات" aria-label="ابحث في الكائنات" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#hayawan" data-hyj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch hy-ch" id="hy-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة؛ أما عناوين الكائنات وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-hyj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#hy-ch-' + a.dataset.amj)); });
  const f = $('.hy-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.hy-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.hy-ch'); if (c) c.open = true; } });
    $$('.hy-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.hy-t')].some(t => !t.hidden); }); };
}
views.hayawan = hayawan;
/* ================= سِيَر نساء القرآن: سيرة كل امرأة ذكرها القرآن باسمها أو بوصفها، بمواضعها ودروسها
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونقول المفسرين والأحاديث بلفظها من data/t وdata/hadith؛
   والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد، ولا يُنسب إلى امرأة ما لم يرد في القرآن أو الحديث الصحيح أو قول مفسر منقول بلفظه. */
function nsira() {
  if (!needMod('nsira')) return;
  const D = NSIRA, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b], cap) => { const o = [], last = Math.min(b || a, a + cap - 1); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] > r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn && q.en ? `<p class="rs-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const hCard = h => `<article class="rs-h" id="nsh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p>
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const epCard = e => `<article class="rs-ay"><h3>${e.t}</h3><div class="u-ref">${refOf(e.r)}</div><div class="rs-ays">${ays(e.r, 5)}</div></article>`;
  const lsCard = (l, i) => `<article class="ns-ls"><h3><span class="u-n">${num(i + 1)}</span>${l.t}</h3>
    <div class="u-ref">${refOf(l.r)}</div><div class="rs-ays">${ays(l.r, 4)}</div>${qCard(l.q)}</article>`;
  const wCard = (w, k) => { const hs = D.h.filter(h => h.p === w.id);
    return `<details class="rs-p panel" id="ns-w-${w.id}"><summary><span class="u-n">${num(k + 1)}</span><span class="rs-sn"><b class="u-t">${w.n}</b></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(w.eps.length)}</span> <span>مواضعها في القرآن</span></span><span class="rs-chip gold"><span class="num">${n(w.ls.length)}</span> <span>ما يُستفاد من سيرتها</span></span></span></summary>
      <div class="u-body stack tight">
        <h4 class="rs-h4">تمهيد السيرة</h4><p class="rs-sum">${esc(w.intro)}</p>
        <h4 class="rs-h4">مواضعها في القرآن</h4><div class="rs-grid">${w.eps.map(epCard).join('')}</div>
        ${w.ctx ? `<h4 class="rs-h4">من أقوال المفسرين</h4>${qCard(w.ctx)}` : ''}
        <h4 class="rs-h4">ما يُستفاد من سيرتها</h4><div class="ns-lsl">${w.ls.map(lsCard).join('')}</div>
        ${hs.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${hs.map(hCard).join('')}</div>` : ''}
        <div class="rs-links"><a class="btn" href="#pa${idxOf(w.eps[0].r[0], w.eps[0].r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a><a class="btn" href="#nisaa">ركن المرأة</a></div>
      </div></details>`; };
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>التمهيدات وعناوين الدروس صياغتنا الموجزة مما صرّح به القرآن، أما الآيات بلفظ مصحف المدينة، وأقوال المفسرين والأحاديث فبألفاظها من المصادر المضمّنة. وما لم يُسمَّ في القرآن من هؤلاء النساء نبّهنا إليه، وما نُقل من أسمائهن فمن المفسرين لا من القرآن. الترجمة الإنجليزية لنقول المفسرين موجزة بالمعنى.</p></div>`;
  const side = `<p class="small">هذا الباب سيَر النساء المذكورات؛ أما مكانة المرأة وحقوقها وأحكامها فتجدها في <a href="#nisaa">ركن المرأة</a>، وأحكام الأسرة في <a href="#nikah">ركن الزواج والطلاق</a>.</p>`;
  const chapters = D.c.map(c => ({ ...c, ws: D.w.filter(w => w.cat === c.id) }));
  V(`<div class="stack ulum rs ns">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>سِيَر نساء القرآن</h1>
      <p class="lead">سيرة كل امرأة ذكرها القرآن باسمها أو بوصفها: مواضعها في المصحف بخطه، وأقوال المفسرين بألفاظها، وما يُستفاد من سيرتها، وكل ذلك بالمعنى بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.w.length)}</b> <span>سيرة</span></span><span><b class="num">${n(D.nls)}</b> <span>درساً</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.h.length)}</b> <span>حديثاً</span></span></div></section>
    ${note}${side}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${chapters.map((c, i) => `<li><a href="#nsira" data-nsj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${chapters.map((c, i) => `<details class="u-ch panel rs-ch" id="ns-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>
      <ol class="rs-line" aria-label="${esc(c.t)}">${c.ws.map(w => `<li><a href="#nsira" data-nsp="${w.id}"><span class="u-n">${num(D.w.indexOf(w) + 1)}</span>${w.n}</a></li>`).join('')}</ol>
      <div class="rs-plist">${c.ws.map(w => wCard(w, D.w.indexOf(w))).join('')}</div></div></details>`).join('')}
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-nsj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#ns-' + a.dataset.nsj)); });
  $$('[data-nsp]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#ns-w-' + a.dataset.nsp)); });
}
views.nsira = nsira;
/* ================= الدعاء في القرآن الكريم: أدعية الأنبياء والصالحين وآداب الدعاء وإجابته، مبوّبة بمحاورها، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير والقرطبي)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function duaq() {
  if (!needMod('duaq')) return;
  const D = DUAQ, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel dq-t" id="dq-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['duaa', 'أدعية القرآن', 'فهرس الأدعية القرآنية القصيرة بموضوعاتها وكيف تستعملها في يومك.'], ['adiya', 'أدعية المناسبات', 'أدعية الكرب والسفر والنوم وليلة القدر وغيرها بنص المصحف والأحاديث الصحيحة.'], ['rusul', 'الأنبياء والمرسلون', 'قصص الأنبياء الذين وردت أدعيتهم في هذا الباب.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في الأقوال من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs dq">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الدعاء في القرآن الكريم</h1>
      <p class="lead">دعاء الأنبياء والصالحين في القرآن بنصه الحرفي ومناسبته وما يُستفاد منه من أقوال المفسرين بألفاظها، مع آداب الدعاء وإجابته، ومعنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field dq-find" type="search" placeholder="ابحث في الأدعية" aria-label="ابحث في الأدعية" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#duaq" data-dqj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch dq-ch" id="dq-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-dqj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#dq-ch-' + a.dataset.dqj)); });
  const f = $('.dq-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.dq-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.dq-ch'); if (c) c.open = true; } });
    $$('.dq-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.dq-t')].some(t => !t.hidden); }); };
}
views.duaq = duaq;
/* ================= النبات في القرآن الكريم: نباتات وأشجار ذكرها القرآن بمواضعها ودروسها، وآيات القدرة والبعث في الإنبات، والأمثال المضروبة بالنبات
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونقول المفسرين والأحاديث بلفظها من data/t وdata/hadith؛
   والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد، ولا يُنسب إلى نبات ما لم يرد في القرآن أو الحديث الصحيح أو قول مفسر منقول بلفظه. */
function nabat() {
  if (!needMod('nabat')) return;
  const D = NABAT, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b], cap) => { const o = [], last = Math.min(b || a, a + cap - 1); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] > r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn && q.en ? `<p class="rs-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const hCard = h => `<article class="rs-h" id="nbh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p>
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const epCard = e => `<article class="rs-ay"><h3>${e.t}</h3><div class="u-ref">${refOf(e.r)}</div><div class="rs-ays">${ays(e.r, 5)}</div></article>`;
  const lsCard = (l, i) => `<article class="nb-ls"><h3><span class="u-n">${num(i + 1)}</span>${l.t}</h3>
    <div class="u-ref">${refOf(l.r)}</div><div class="rs-ays">${ays(l.r, 4)}</div>${qCard(l.q)}</article>`;
  const pCard = (st, k) =>
    `<details class="rs-p panel" id="nb-p-${st.id}"><summary><span class="u-n">${num(k + 1)}</span><span class="rs-sn"><b class="u-t">${st.n}</b></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(st.eps.length)}</span> <span>مواضع الذكر في القرآن</span></span><span class="rs-chip gold"><span class="num">${n(st.ls.length)}</span> <span>الدروس والعبر</span></span></span></summary>
      <div class="u-body stack tight">
        <h4 class="rs-h4">تمهيد</h4><p class="rs-sum">${esc(st.intro)}</p>
        <h4 class="rs-h4">مواضع الذكر في القرآن</h4><div class="rs-grid">${st.eps.map(epCard).join('')}</div>
        <h4 class="rs-h4">الدروس والعبر</h4><div class="nb-lsl">${st.ls.map(lsCard).join('')}</div>
        <div class="rs-links"><a class="btn" href="#pa${idxOf(st.eps[0].r[0], st.eps[0].r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a>${typeof views.taam === 'function' ? '<a class="btn" href="#taam">باب الفاكهة والطعام</a>' : ''}</div>
      </div></details>`;
  const list = a => `<div class="nb-lsl">${a.map(lsCard).join('')}</div>`;
  const chapters = [
    { id: 'p', t: 'نباتات وأشجار ذكرها القرآن', d: 'كل نبات أو شجرة بمواضع ذكرها في القرآن بخط المصحف، ثم دروسه وكل درس مربوط بآيته وبقول مفسر بلفظه.', body: () => `<ol class="rs-line" aria-label="النباتات">${D.p.map((s, i) => `<li><a href="#nabat" data-nbp="${s.id}"><span class="u-n">${num(i + 1)}</span>${s.n}</a></li>`).join('')}</ol><div class="rs-plist">${D.p.map(pCard).join('')}</div>` },
    { id: 'sg', t: 'آيات القدرة والبعث في الإنبات', d: 'الإنبات بعد الموت دليل صريح في القرآن على البعث، وفيه النظر إلى الطعام والشجر آية على قدرة الله وحكمته.', body: () => list(D.sg) },
    { id: 'am', t: 'الأمثال المضروبة بالنبات', d: 'ضرب الله بالنبات والشجر أمثالاً للإيمان والكفر وللدنيا وللقلوب، بتفسيرها من السعدي وابن كثير بلفظهما.', body: () => list(D.am) },
    { id: 'h', t: 'من السنة الصحيحة في النبات', d: 'أحاديث البخاري في الغرس والزرع وتشبيه المؤمن بالنبات، بنصها وتخريجها.', body: () => `<div class="rs-grid">${D.h.map(hCard).join('')}</div>` },
  ];
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>التمهيدات وعناوين الدروس صياغتنا موجزة مما صرّح به القرآن، أما الآيات بلفظ مصحف المدينة، والدروس وأقوال المفسرين والأحاديث فبألفاظها من المصادر المضمّنة، ولا يُنسب إلى نبات أو شجرة ما لم يرد في القرآن أو في حديث صحيح أو في قول مفسر منقول بلفظه. الترجمة الإنجليزية لنقول المفسرين موجزة بالمعنى. وهذا الباب غير باب «الفاكهة والطعام» الذي يعرض الطعام وأحكامه وآدابه؛ هنا النبات آيةً وعبرةً.</p></div>`;
  V(`<div class="stack ulum rs nb">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>النبات في القرآن الكريم</h1>
      <p class="lead">ما ذكره القرآن من نبات وشجر وزرع وثمر، آيةً وعبرةً ودليلاً على قدرة الله وبعثه الموتى، لكل نبات مواضعه بخط المصحف وأقوال المفسرين بلفظها.</p>
      <div class="rs-stats"><span><b class="num">${n(D.p.length)}</b> <span>نباتاً</span></span><span><b class="num">${n(D.sg.length)}</b> <span>آيات</span></span><span><b class="num">${n(D.am.length)}</b> <span>أمثال</span></span><span><b class="num">${n(D.nls)}</b> <span>درساً</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.h.length)}</b> <span>حديثاً</span></span></div></section>
    ${note}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${chapters.map((c, i) => `<li><a href="#nabat" data-nbj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${chapters.map((c, i) => `<details class="u-ch panel rs-ch" id="nb-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${c.body()}</div></details>`).join('')}
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-nbj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#nb-' + a.dataset.nbj)); });
  $$('[data-nbp]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#nb-p-' + a.dataset.nbp)); });
}
views.nabat = nabat;
/* ================= المال والتجارة في القرآن الكريم: المال قيمةً وسلوكاً
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونقول المفسرين بلفظها من data/t؛ والبيانات تُبنى بسكربت من هذه المصادر.
   حدّ الباب: نظرة الآيات إلى المال والكسب والإنفاق والاعتدال والرزق، لا تفصيل أحكام المعاملات (فمكانها الفقه من القرآن). */
function maal() {
  if (!needMod('maal')) return;
  const D = MAAL, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah mq-q"><span class="mq-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num mq-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote mq-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn && q.en ? `<p class="mq-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const card = it => `<article class="mq-i panel" id="mq-${it.id}" data-s="${esc(it.t + ' ' + it.n)}"><header><h3>${it.t}</h3></header>
    <div class="u-ref">${refOf(it.r)}</div><div class="mq-ays">${ays(it.r)}</div>
    <p class="mq-note"><b>ما تدل عليه الآيات</b> ${esc(it.n)}</p>
    <h4 class="mq-h4">من أقوال المفسرين</h4>${qCard(it.q)}
    <div class="mq-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div></article>`;
  const body = c => D.i.filter(x => x.ch === c.id).map(card).join('');
  const nIt = D.i.length;
  V(`<div class="stack ulum mq">
    <section class="u-hero mq-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>المال والتجارة في القرآن الكريم</h1>
      <p class="lead">نظرة القرآن إلى المال: قيمةً وسلوكاً، من الكسب والتجارة إلى الإنفاق والاعتدال والتحذير من الاكتناز والفتنة، بآياتها ونقول المفسرين.</p>
      <div class="mq-stats"><span><b class="num">${n(nIt)}</b> <span>موضع قرآني</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(nIt)}</b> <span>نقل حرفي</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    <div class="mq-warn" role="note"><b>تنبيه المنهج</b><p>هذا الباب للمال قيمةً وسلوكاً: نظرة الآيات إلى المال والكسب والتجارة والإنفاق والاعتدال والاكتناز والرزق. أما أحكام المعاملات التفصيلية (الربا والدَّين والبيع والوصية والعقود وزكاة الأموال) فمكانها «الفقه من القرآن الكريم» و«فقه العبادات»، وأما العمل والإتقان فمكانه «العمل في القرآن»، ومن الوصايا في المال «توصيات القرآن». عناوين الآيات وملخصاتها صياغتنا مما دلت عليه الآيات نفسها، أما الآيات ونقول المفسرين فبألفاظها من المصادر المضمّنة.</p></div>
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#maal" data-mqj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t} <span class="muted small">(<span class="num">${n(D.i.filter(x => x.ch === c.id).length)}</span>)</span></a></li>`).join('')}</ol></nav>
    <div class="mq-tools"><input type="search" class="mq-find" id="mq-find" placeholder="${LANG === 'ar' ? 'ابحث في آيات المال…' : 'Search the verses on wealth…'}" aria-label="${LANG === 'ar' ? 'ابحث في آيات المال' : 'Search the verses on wealth'}"></div>
    <p class="mq-none muted" id="mq-none" hidden>لا توجد آية مطابقة.</p>
    ${D.ch.map((c, i) => `<details class="u-ch panel mq-ch" id="mq-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="mq-grid">${body(c)}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، والنقول من تفسير السعدي بلفظها من الكتاب المضمّن، وما بين معقوفين فيها من أصل الكتاب، وما انتهى بنقاط فهو اقتطاع من الجملة.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-mqj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#mq-ch-' + a.dataset.mqj)); });
  const apply = () => { const q = ($('#mq-find').value || '').trim(); let shown = 0;
    $$('.mq-i').forEach(c => { const ok = !q || c.dataset.s.includes(q); c.hidden = !ok; if (ok) shown++; });
    $$('.mq-ch').forEach(d => { const any = $$('.mq-i', d).some(c => !c.hidden); d.hidden = !any; if (q && any) d.open = true; });
    $('#mq-none').hidden = shown > 0; };
  $('#mq-find').oninput = apply;
}
views.maal = maal;
/* ================= البر في القرآن الكريم: معنى البر وصوره مبوّبة بمحاورها، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير والقرطبي)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function bir() {
  if (!needMod('bir')) return;
  const D = BIR, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel br-t" id="br-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['tawsiyat', 'توصيات القرآن الكريم من كلام رب العالمين', 'الوصايا والتوجيهات المباشرة من الله، ومنها الوصية بالوالدين.'], ['asnaf', 'أقسام الناس في القرآن', 'أصناف الناس في القرآن، ومنهم الأبرار والمقربون وأصحاب اليمين.'], ['nikah', 'الزواج والطلاق وأحكام الأسرة المسلمة', 'أحكام الأسرة، ومنها برّ الوالدين والإنفاق عليهما.'], ['jannah', 'وصف الجنة وأنواعها في القرآن الكريم', 'أسماء الجنة ودرجاتها ونعيمها وأهلها.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في الأقوال من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs br">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>البر في القرآن الكريم</h1>
      <p class="lead">معنى البر وصوره كما وردت في القرآن: الآية الجامعة في البقرة، وبر الوالدين، والبر بالأقارب واليتامى والمساكين، والتعاون على البر، والأبرار وجزاؤهم؛ بآياتها بخط المصحف وأقوال المفسرين بألفاظها، مع معنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>حدود الباب</b><p>يقتصر هذا الباب على لفظ «البر» ومشتقاته في الآيات (البر، تبروهم، برًّا بوالديه، الأبرار، بررة) وعلى ما ينتظم معها من صور الإحسان إلى الأقارب والضعفاء التي ذُكرت في آية البقرة الجامعة؛ فلا يكرر «توصيات القرآن» ولا «أقسام الناس» ولا أحكام الأسرة المفصّلة في «الزواج والطلاق وأحكام الأسرة المسلمة»، وإنما يحيل إليها.</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field br-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#bir" data-brj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch br-ch" id="br-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-brj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#br-ch-' + a.dataset.brj)); });
  const f = $('.br-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.br-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.br-ch'); if (c) c.open = true; } });
    $$('.br-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.br-t')].some(t => !t.hidden); }); };
}
views.bir = bir;
/* ================= الصبر في القرآن الكريم: حقيقة الصبر وأنواعه ومواطنه وجزاؤه، مبوّبة بمحاورها، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير والقرطبي)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function sabr() {
  if (!needMod('sabr')) return;
  const D = SABR, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel sb-t" id="sb-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['wazifa', 'وظيفة الإنسان في القرآن', 'الوظيفة الوجودية للإنسان: العبادة والخلافة والعمارة والأمانة.'], ['qasasx', 'قصص القرآن المستفيضة والعبر', 'قصص الأنبياء والأمم بعبرها وسننها.'], ['asnaf', 'أقسام الناس وأنواعهم', 'أصناف الناس في القرآن بحسب أعمالهم ومقاماتهم.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في الأقوال من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs sb">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الصبر في القرآن الكريم</h1>
      <p class="lead">حقيقة الصبر وأنواعه ومواطنه وقصص الصابرين وجزاؤهم كما وردت في القرآن: آياتها بخط المصحف وأقوال المفسرين بألفاظها في معناها وما يُستفاد منها، مع معنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field sb-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#sabr" data-sbj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch sb-ch" id="sb-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-sbj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#sb-ch-' + a.dataset.sbj)); });
  const f = $('.sb-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.sb-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.sb-ch'); if (c) c.open = true; } });
    $$('.sb-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.sb-t')].some(t => !t.hidden); }); };
}
views.sabr = sabr;
/* ================= التعاملات في القرآن الكريم: آداب التعامل بين الناس وأخلاقه، مبوّبة بمحاورها، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير والقرطبي)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function taamul() {
  if (!needMod('taamul')) return;
  const D = TAAMUL, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel tq-t" id="tq-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['fiqhq', 'الفقه من القرآن الكريم', 'أحكام المعاملات المالية من الآيات: الربا والبيع والدَّين والعقود.'], ['amal', 'العمل في القرآن الكريم', 'منزلة العمل والكسب وأمانة الكيل والوزن والأجرة.'], ['asnaf', 'أقسام الناس وأنواعهم', 'أصناف الناس في القرآن بحسب أعمالهم ومقاماتهم.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في الأقوال من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs tq">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>التعاملات في القرآن الكريم</h1>
      <p class="lead">آداب التعامل بين الناس وأخلاقه كما وردت في القرآن: الصدق والوفاء بالعهد والشهادة والعدل والإصلاح والعفو وآداب الجوار والمجالس وحق المحتاج، بآياتها بخط المصحف وأقوال المفسرين بألفاظها، مع معنى كل قول بالإنجليزية. أما الأحكام المالية من بيع ودَين وربا فمحلها «الفقه من القرآن الكريم».</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field tq-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#taamul" data-tqj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch tq-ch" id="tq-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-tqj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#tq-ch-' + a.dataset.tqj)); });
  const f = $('.tq-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.tq-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.tq-ch'); if (c) c.open = true; } });
    $$('.tq-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.tq-t')].some(t => !t.hidden); }); };
}
views.taamul = taamul;
/* ================= المعادن في القرآن الكريم: الحديد والنحاس والذهب والفضة والجواهر وما أخرجه الله من الأرض
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونقول المفسرين والحديث بلفظها من data/t وdata/hadith؛ والبيانات تُبنى بسكربت من هذه المصادر.
   حدّ الباب: المعدن ذاته ودلالته واستعماله، لا طعام الجنة (الفاكهة والطعام) ولا وصف الجنة ولا قصص الأنبياء. */
function maadin() {
  if (!needMod('maadin')) return;
  const D = MAADIN, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah mn-q"><span class="mn-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num mn-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const enP = q => enOn && q.en ? `<p class="mn-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : '';
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote mn-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>${enP(q)}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const hCard = h => `<figure class="qs-quote mn-qt mn-hd"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>${enP(h)}
    <figcaption><b>${h.b}</b> · <span>رقم</span> <span class="num">${AR(h.n)}</span></figcaption></figure>`;
  const card = it => `<article class="mn-i panel" id="mn-${it.id}" data-m="${it.m}" data-s="${esc(it.t + ' ' + it.n)}"><header><h3>${it.t}</h3></header>
    <div class="u-ref">${refOf(it.r)}</div><div class="mn-ays">${ays(it.r)}</div>
    <p class="mn-note"><b>ما تدل عليه الآيات</b> ${esc(it.n)}</p>
    <h4 class="mn-h4">من أقوال المفسرين</h4>${it.q.map(qCard).join('')}
    ${it.h.length ? `<h4 class="mn-h4">من السنة النبوية</h4>${it.h.map(hCard).join('')}` : ''}
    <div class="mn-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div></article>`;
  const body = c => D.i.filter(x => x.ch === c.id).map(card).join('');
  const nIt = D.i.length;
  const MET = [['', 'الكل'], ['fe', 'الحديد'], ['cu', 'النحاس والقطر'], ['au', 'الذهب'], ['ag', 'الفضة'], ['gem', 'الجواهر'], ['earth', 'الأرض']];
  V(`<div class="stack ulum mn">
    <section class="u-hero mn-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>المعادن في القرآن الكريم</h1>
      <p class="lead">ما ذكره القرآن من المعادن والجواهر وما أخرجه الله من الأرض: الحديد والنحاس والذهب والفضة واللؤلؤ والمرجان، كل موضع بآياته بخط المصحف وبنقل حرفي من كتب التفسير والحديث ومعناه بالإنجليزية.</p>
      <div class="mn-stats"><span><b class="num">${n(nIt)}</b> <span>موضع</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>من أقوال المفسرين</span></span><span><b class="num">${n(D.nh)}</b> <span>حديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    <div class="mn-warn" role="note"><b>تنبيه المنهج</b><p>هذا الباب لما نصّ عليه القرآن من المعادن والجواهر وما يتصل بها (استعمالها وصهرها وزينتها ونقدها وكنزها وأحكام الإنفاق فيها): فلا يكرر «الفاكهة والطعام» ولا «وصف الجنة» ولا «قصص الأنبياء». عناوين الأقسام وملخصاتها صياغتنا مما دلت عليه الآيات نفسها، وما قاله المفسرون ينسب إليهم بلفظهم المنقول من الكتب المضمّنة، وليس فيه ادعاء علمي غير منقول.</p></div>
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#maadin" data-mnj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t} <span class="muted small">(<span class="num">${n(D.i.filter(x => x.ch === c.id).length)}</span>)</span></a></li>`).join('')}</ol></nav>
    <div class="mn-tools"><div class="mn-chips2" role="group">${MET.map(([k, t], i) => `<button type="button" class="mn-fc${i ? '' : ' on'}" data-mnf="${k}">${t}</button>`).join('')}</div>
      <input type="search" class="mn-find" id="mn-find" placeholder="${LANG === 'ar' ? 'ابحث في المعادن…' : 'Search the minerals…'}" aria-label="${LANG === 'ar' ? 'ابحث في المعادن' : 'Search the minerals'}"></div>
    <p class="mn-none muted" id="mn-none" hidden>لا يوجد موضع مطابق.</p>
    ${D.ch.map((c, i) => `<details class="u-ch panel mn-ch" id="mn-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="mn-grid">${body(c)}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، والنقول من كتب التفسير والحديث المضمّنة بلفظها، وما بين معقوفين فيها من أصل الكتاب، وما انتهى بنقاط فهو اقتطاع من الجملة. وما ذُكر من أقوال المفسرين في تفسير لفظ فهو لهم لا حكم على الآية.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-mnj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#mn-ch-' + a.dataset.mnj)); });
  const apply = () => { const on = $('.mn-fc.on'), f = on ? on.dataset.mnf : '', q = ($('#mn-find').value || '').trim(); let shown = 0;
    $$('.mn-i').forEach(c => { const ok = (!f || c.dataset.m.split(' ').includes(f)) && (!q || c.dataset.s.includes(q)); c.hidden = !ok; if (ok) shown++; });
    $$('.mn-ch').forEach(d => { const any = $$('.mn-i', d).some(c => !c.hidden); d.hidden = !any; if ((q || f) && any) d.open = true; });
    $('#mn-none').hidden = shown > 0; };
  $$('[data-mnf]').forEach(b => b.onclick = () => { $$('[data-mnf]').forEach(x => x.classList.toggle('on', x === b)); apply(); });
  $('#mn-find').oninput = apply;
}
views.maadin = maadin;
/* ================= صفات الرجال في القرآن الكريم: وصف الله للرجال بصفاتهم الاجتماعية والأخلاقية، مبوّبة بمحاورها، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير والقرطبي)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُنسب نص باليد. */
function rsifat() {
  if (!needMod('rsifat')) return;
  const D = RSIFAT, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel rf-t" id="rf-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['rijal', 'ركن الرجل في القرآن', 'رجال ذكرهم القرآن وقصصهم، وخصال الرجولة، ومسؤوليات الرجل وأحكامه.'], ['usra', 'ركن الأسرة', 'أحكام الأسرة ومسؤولياتها بآياتها.'], ['amal', 'العمل في القرآن الكريم', 'منزلة العمل والكسب والسعي وأمانته وأجره.'], ['nikah', 'الزواج والطلاق وأحكام الأسرة المسلمة', 'أحكام الزواج والطلاق بآياتها وأقوال العلماء.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في الأقوال من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs rf">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>صفات الرجال في القرآن الكريم</h1>
      <p class="lead">الصفات التي وصف الله بها الرجال في القرآن بوصفهم الاجتماعي والأخلاقي: صدق العهد والثبات والذكر والنصيحة والصدع بالحق ومسؤوليات الجماعة، وأمثالهم وفتيانهم؛ آياتها بخط المصحف وأقوال المفسرين بألفاظها مع معنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>ما يميّز هذا الباب</b><p>يتتبّع هذا الباب لفظ «الرجال» ووصف الله للرجال في القرآن بصفاتهم الاجتماعية والأخلاقية: الوفاء والثبات والذكر والنصيحة والصدع بالحق والمسؤولية في الجماعة. أما قصص الرجال من غير الأنبياء فمحلها «ركن الرجل في القرآن»، وأحكام الأسرة ومسؤولياتها الفقهية فمحلها «ركن الأسرة» و«الزواج والطلاق»، وليس هذا الباب عرضاً عاماً لصفات الإيمان.</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field rf-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#rsifat" data-rfj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch rf-ch" id="rf-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-rfj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#rf-ch-' + a.dataset.rfj)); });
  const f = $('.rf-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.rf-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.rf-ch'); if (c) c.open = true; } });
    $$('.rf-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.rf-t')].some(t => !t.hidden); }); };
}
views.rsifat = rsifat;
/* ================= الطب والشفاء في القرآن الكريم: إشارات الصحة والغذاء والنفس والطهارة بآياتها ونقول المفسرين والأحاديث الصحيحة
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونقول المفسرين والأحاديث بلفظها من data/t وdata/hadith؛ والبيانات تُبنى بسكربت من هذه المصادر.
   حدّ الباب: ليس كتاب طب ولا وصفة علاجية؛ وهو غير «الأمراض والعلاج» (#shifa) وغير «التداوي بالقرآن» (#ruqya). */
function tibb() {
  if (!needMod('tibb')) return;
  const D = TIBB, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah tb-q"><span class="tb-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num tb-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote tb-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn && q.en ? `<p class="tb-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const hCard = h => `<figure class="qs-quote tb-ht"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn && h.en ? `<p class="tb-qen notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p>` : ''}
    <figcaption><span>رواه</span> <b>${h.bn}</b> · <span class="num">${n(h.n)}</span>${h.gr ? ` · <span>الحكم</span>: <span class="notranslate" translate="no" lang="ar" dir="rtl">${esc(h.gr)}</span>` : ''}</figcaption></figure>`;
  const card = it => `<article class="tb-i panel" id="tb-${it.id}" data-hd="${it.hd}" data-s="${esc(it.t + ' ' + it.n)}"><header><h3>${it.t}</h3>${it.hd ? '<span class="tb-chip gold">مع حديث نبوي</span>' : ''}</header>
    <div class="u-ref">${refOf(it.r)}</div><div class="tb-ays">${ays(it.r)}</div>
    <p class="tb-note"><b>ما تشير إليه الآيات</b> ${esc(it.n)}</p>
    <h4 class="tb-h4">من أقوال المفسرين</h4>${it.qs.map(qCard).join('')}
    ${it.h.length ? `<h4 class="tb-h4">من السنة الصحيحة</h4>${it.h.map(hCard).join('')}` : ''}
    <div class="tb-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div></article>`;
  const body = c => D.i.filter(x => x.ch === c.id).map(card).join('');
  const nIt = D.i.length, sh = typeof views.shifa === 'function', rq = typeof views.ruqya === 'function', ij = typeof views.ijaz === 'function';
  const see = [sh && '<a href="#shifa">الأمراض والعلاج في القرآن</a>', rq && '<a href="#ruqya">الرقية الشرعية</a>', ij && '<a href="#ijaz">الإعجاز العلمي</a>'].filter(Boolean).join(' · ');
  V(`<div class="stack ulum tb">
    <section class="u-hero tb-hero"><span class="eyebrow">اكتشف وتأمّل</span><h1>الطب والشفاء في القرآن الكريم</h1>
      <p class="lead">ما أشار إليه القرآن الكريم من أسباب الصحة والمرض والعسل والغذاء والصيام والصحة النفسية والطهارة والحمل والرضاعة، كل موضع بآياته بخط المصحف ونقل حرفي من كتب التفسير وأحاديث صحيحة بألفاظها.</p>
      <div class="tb-stats"><span><b class="num">${n(nIt)}</b> <span>موضع</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nhd)}</b> <span>حديثاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    <aside class="tb-alert" role="note"><svg><use href="#i-info"/></svg><div><b>تنبيه طبي مهم</b><p>هذا الباب بيان لما أشار إليه القرآن والسنة الصحيحة وأقوال المفسرين، وليس كتاب طب ولا وصفة علاجية ولا بديلاً عن الطبيب. ما ذُكر فيه من العسل أو التمر أو غيرهما إنما هو نقل عن المفسرين لا ادّعاء علمي، فلا يُترك علاج ولا يُؤخَّر طبيب بسببه. وفي المرض والأعراض الشديدة راجع الطبيب المختص.</p></div></aside>
    <div class="tb-warn" role="note"><b>حدّ الباب</b><p>هذا الباب في الإشارات الصحية والغذائية والنفسية في القرآن. وهو غير «الأمراض والعلاج في القرآن» (فهرس آيات المرض والعلاج) وغير «التداوي بالقرآن» (الرقية الشرعية) وغير «الإعجاز العلمي». عناوين المواضع وملخصاتها صياغتنا مما دلّت عليه الآيات، أما الآيات وأقوال المفسرين والأحاديث فبألفاظها من المصادر المضمّنة، ولا يُنسب إلى الله أو إلى رسوله أو إلى مفسّر إلا ما نصّ عليه.</p>${see ? `<p class="small tb-see">${see}</p>` : ''}</div>
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#tibb" data-tbj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t} <span class="muted small">(<span class="num">${n(D.i.filter(x => x.ch === c.id).length)}</span>)</span></a></li>`).join('')}</ol></nav>
    <div class="tb-tools"><div class="tb-chips2" role="group"><button type="button" class="tb-fc on" data-tbf="">الكل</button><button type="button" class="tb-fc" data-tbf="hd">مع حديث نبوي</button></div>
      <input type="search" class="tb-find" id="tb-find" placeholder="${LANG === 'ar' ? 'ابحث في الطب والشفاء…' : 'Search medicine and healing…'}" aria-label="${LANG === 'ar' ? 'ابحث في الطب والشفاء' : 'Search medicine and healing'}"></div>
    <p class="tb-none muted" id="tb-none" hidden>لا يوجد موضع مطابق.</p>
    ${D.ch.map((c, i) => `<details class="u-ch panel tb-ch" id="tb-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="tb-grid">${body(c)}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، والنقول من كتب التفسير والأحاديث من الكتب الستة بألفاظها من المصادر المضمّنة، وما انتهى بنقاط فهو اقتطاع من الجملة. وهذا الباب لا يغني عن الطبيب.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-tbj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#tb-ch-' + a.dataset.tbj)); });
  const apply = () => { const f = ($('.tb-fc.on') || {}).dataset ? $('.tb-fc.on').dataset.tbf : '', q = ($('#tb-find').value || '').trim(); let shown = 0;
    $$('.tb-i').forEach(c => { const ok = (f !== 'hd' || c.dataset.hd === '1') && (!q || c.dataset.s.includes(q)); c.hidden = !ok; if (ok) shown++; });
    $$('.tb-ch').forEach(d => { const any = $$('.tb-i', d).some(c => !c.hidden); d.hidden = !any; if ((q || f) && any) d.open = true; });
    $('#tb-none').hidden = shown > 0; };
  $$('[data-tbf]').forEach(b => b.onclick = () => { $$('[data-tbf]').forEach(x => x.classList.toggle('on', x === b)); apply(); });
  $('#tb-find').oninput = apply;
}
views.tibb = tibb;
/* ================= صفات المؤمن في القرآن الكريم: وصف الله للمؤمنين الصادقين مبوّباً بمحاوره، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير والقرطبي)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function mumin() {
  if (!needMod('mumin')) return;
  const D = MUMIN, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel mu-t" id="mu-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['asnaf', 'أقسام الناس وأنواعهم', 'أصناف الناس في القرآن بحسب أعمالهم ومقاماتهم.'], ['wazifa', 'وظيفة الإنسان في القرآن', 'الوظيفة الوجودية للإنسان: العبادة والخلافة والعمارة والأمانة.'], ['tawsiyat', 'توصيات القرآن الكريم من كلام رب العالمين', 'الوصايا التي أوصى الله بها عباده في العقيدة والعبادة والأسرة والخلق.'], ['rijal', 'ركن الرجل', 'ما ذكره القرآن عن الرجال وخصال الرجولة ومسؤولياته.'], ['nisaa', 'ركن المرأة', 'ما ذكره القرآن عن النساء وأحكامهن وصفاتهن.'], ['bir', 'البر في القرآن الكريم', 'معنى البر وصوره: الآية الجامعة في البقرة وبر الوالدين والبر بالأقارب واليتامى.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في الأقوال من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs mu">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>صفات المؤمن في القرآن الكريم</h1>
      <p class="lead">الصفات التي وصف الله بها المؤمنين الصادقين: المؤمنون حقاً، وأهل الفلاح في سورة المؤمنون، وعباد الرحمن، والمتقون والمحسنون، وصفات القلب والأخلاق، وثمرات الإيمان؛ بآياتها بخط المصحف وأقوال المفسرين بألفاظها، مع معنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field mu-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#mumin" data-muj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch mu-ch" id="mu-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-muj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#mu-ch-' + a.dataset.muj)); });
  const f = $('.mu-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.mu-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.mu-ch'); if (c) c.open = true; } });
    $$('.mu-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.mu-t')].some(t => !t.hidden); }); };
}
views.mumin = mumin;
/* ================= التقوى في القرآن الكريم: معنى التقوى وثمراتها وأسبابها وصفات المؤمنين، مبوّبة بمحاورها، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير والقرطبي)؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function taqwa() {
  if (!needMod('taqwa')) return;
  const D = TAQWA, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const tCard = (t, k) => `<details class="rs-p panel tq-t" id="tq-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال العلماء</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['wazifa', 'وظيفة الإنسان في القرآن', 'الوظيفة الوجودية للإنسان: العبادة والخلافة والعمارة والأمانة.'], ['asnaf', 'أقسام الناس وأنواعهم', 'أصناف الناس في القرآن بحسب أعمالهم ومقاماتهم.'], ['tawsiyat', 'توصيات القرآن الكريم من كلام رب العالمين', 'وصايا الله لعباده في العقيدة والعبادة والأسرة والمال والمجتمع.'], ['mumin', 'صفات المؤمن في القرآن الكريم', 'صفات المؤمنين بالتفصيل: الإيمان والعبادة والأخلاق والمعاملة.'], ['bir', 'البر في القرآن الكريم', 'معنى البر وصوره: بر الوالدين والأقارب والتعاون على البر، وجزاء الأبرار.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير و«الجامع لأحكام القرآن» للقرطبي؛ والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في الأقوال من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs tq">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>التقوى في القرآن الكريم</h1>
      <p class="lead">معنى التقوى وحقيقتها وصفات المتقين وثمراتها وأسبابها كما بيّنها القرآن: آياتها بخط المصحف وأقوال المفسرين بألفاظها، مع معنى كل قول بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field tq-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#taqwa" data-tqj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch tq-ch" id="tq-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-tqj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#tq-ch-' + a.dataset.tqj)); });
  const f = $('.tq-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.tq-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.tq-ch'); if (c) c.open = true; } });
    $$('.tq-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.tq-t')].some(t => !t.hidden); }); };
}
views.taqwa = taqwa;
/* ================= يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري: الآيات بنص مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه،
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير)، وأحاديث البخاري ومسلم بلفظها وترقيمها؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function jud() {
  if (!needMod('jud')) return;
  const D = JUD, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const bkn = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم' };
  const hCard = h => `<article class="rs-h" id="jdh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> <b>${bkn[h.b]}</b> <span class="num">(${AR(h.k)})</span></p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p></article>`;
  const tCard = (t, k) => `<details class="rs-p panel jd-t" id="jd-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span>${t.h.length ? `<span class="rs-chip muted"><span class="num">${n(t.h.length)}</span> <span>حديث</span></span>` : ''}</span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال المفسرين</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      ${t.h.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${t.h.map(k => hCard(D.h[k])).join('')}</div>` : ''}
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['bir', 'البر في القرآن الكريم', 'معنى البر: الآية الجامعة وبر الوالدين والإحسان إلى الأقارب واليتامى والمساكين.'], ['maal', 'المال والتجارة في القرآن الكريم', 'المال قيمةً وسلوكاً: الكسب والإنفاق والاعتدال والكنز.'], ['wazifa', 'وظيفة الإنسان في القرآن الكريم', 'وظيفة الإنسان في القرآن: العبادة والخلافة والعمارة والأمانة، وفيه فصل «يا ليتني قدّمت لحياتي».'], ['tawsiyat', 'توصيات القرآن الكريم من كلام رب العالمين', 'الوصايا والتوجيهات المباشرة من الله في العقيدة والعبادة والأسرة والمال.'], ['asnaf', 'أقسام الناس وأنواعهم في القرآن', 'أصناف الناس في القرآن بحسب أعمالهم ومقاماتهم.'], ['jannah', 'وصف الجنة وأنواعها في القرآن الكريم', 'أسماء الجنة ودرجاتها ونعيمها وأهلها.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة النبوية وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير؛ والأحاديث من «صحيح البخاري» و«صحيح مسلم» بلفظها وترقيمها، ولم يُذكر حديث غيرهما. والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في أقوال المفسرين من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs jd">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري</h1>
      <p class="lead">الجود والكرم والعطاء في القرآن الكريم، وكل صور العمل الخيري: الإنفاق والصدقة، ومساعدة المحتاج والمسكين، ورعاية اليتيم والأيامى ومن فقد الزوج، وإطعام الطعام؛ بآياتها بخط المصحف وأقوال المفسرين وأحاديث البخاري ومسلم بألفاظها، مع معنى كل نص بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.nh)}</b> <span>حديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>حدود الباب</b><p>يمتد هذا الباب من عنوان «يا ليتني قدّمت لحياتي» الوارد في سورة الفجر إلى كل ما قدّمه القرآن من معاني الجود والعطاء ومساعدة أهل الحاجة. ولا يكرر «البر في القرآن» في آيته الجامعة وبر الوالدين، ولا «المال والتجارة» في أحكام التعامل بالمال، ولا «وظيفة الإنسان» في معنى العبادة والاستخلاف، وإنما يحيل إليها. ولفظ «الأرملة» بعينه لم يرد في القرآن؛ وإنما ورد «الأيامى» (من لا زوج له) في سورة النور، وورد «الأرملة» في حديث البخاري الذي يُذكر في محله.</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field jd-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#jud" data-jdj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch jd-ch" id="jd-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة، والأحاديث بلفظها وترقيمها من البخاري ومسلم؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-jdj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#jd-ch-' + a.dataset.jdj)); });
  const f = $('.jd-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.jd-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.jd-ch'); if (c) c.open = true; } });
    $$('.jd-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.jd-t')].some(t => !t.hidden); }); };
}
views.jud = jud;
/* ================= خطة عطاء أسبوعية (#giveplan): اقتراحات عملية للعطاء على أيام الأسبوع، كل اقتراح مرتبط بآيته أو حديثه في أبواب الموسوعة؛ والتقدّم يُحفظ على جهازك فقط. */
function giveplan() {
  const DAYS = [["السبت", [["ابدأ أسبوعك بصدقة ولو يسيرة، ولو بنصف تمرة.", 0, [["البخاري ١٤١٧", "#jud"], ["البقرة ٢٦١", "#a2-261"]]], ["خصّص مبلغاً ثابتاً من دخلك للأسبوع وسمّه «ما أقدّمه لحياتي».", 0, [["الفجر ٢٤", "#a89-24"], ["البخاري ٦٤٤٢", "#jud"]]], ["انوِ ما تعطيه خالصاً لوجه الله، بلا انتظار شكر ولا جزاء.", 0, [["الإنسان ٩", "#a76-9"]]]]], ["الأحد", [["أطعم محتاجاً أو شاركه وجبة، أو ادعُ ضيفاً إلى طعامك.", 0, [["الإنسان ٨", "#a76-8"], ["الذاريات ٢٦", "#a51-26"]]], ["فكّر في الجار القريب: هل في بيته حاجة تعرفها؟", 0, [["النساء ٣٦", "#a4-36"]]], ["ادّخر من طعام اليوم حصة لمن لا يجد.", 0, [["البلد ١٤", "#a90-14"]]]]], ["الاثنين", [["زُر قريباً أو صِل رحماً، وأعطِه ما يحتاج إن كان محتاجاً.", 0, [["الإسراء ٢٦", "#a17-26"]]], ["قل قولاً معروفاً لمن لا تستطيع إعطاءه اليوم، واعتذر بلطف.", 0, [["البقرة ٢٦٣", "#a2-263"]]], ["اجعل لقريب أو صديق هدية صغيرة بلا مناسبة.", 0, [["النساء ٣٦", "#a4-36"]]]]], ["الثلاثاء", [["اسأل عن يتيم أو أرملة أو أسرة ضعيفة، وساهم في كفالتهم أو زيارتهم.", 0, [["البخاري ٥٣٥٣", "#jud"], ["البخاري ٥٣٠٤", "#jud"]]], ["أعِن عاجزاً أو مسنّاً في قضاء حاجة.", 0, [["البخاري ٢٤٤٢", "#hwj"]]], ["احفظ مال يتيم أو أمانة لأحد ولا تفرّط فيها.", 0, [["النساء ١٠", "#a4-10"]]]]], ["الأربعاء", [["أصلح بين متخاصمين، أو اقضِ حاجة لأحد من غير أن يسأل.", 0, [["النساء ١١٤", "#a4-114"], ["البخاري ٢٤٤٢", "#hwj"]]], ["سامح معسراً مدينتَه لك أو أمهله.", 0, [["البقرة ٢٨٠", "#a2-280"]]], ["فرّج كربة: اتصل بمن علمتَ أنه في ضيق وسأله إن كان يحتاج شيئاً.", 0, [["مسلم ٢٦٩٩", "#hwj"]]]]], ["الخميس", [["تصدّق بصدقة خفية لا يعلم بها أحد.", 0, [["البقرة ٢٧١", "#a2-271"], ["البخاري ١٤٢٣", "#jud"]]], ["ساهم في مشروع خير جارٍ: وقف أو سقيا أو علم ينتفع به.", 0, [["مسلم ١٦٣١", "#jud"], ["يس ١٢", "#a36-12"]]], ["اغرس غرساً أو ازرع زرعاً ينتفع به الناس.", 0, [["البخاري ٢٣٢٠", "#jud"]]]]], ["الجمعة", [["أخرج صدقة الأسبوع قبل الصلاة، وادعُ للمحتاجين.", 0, [["البقرة ٢٧٤", "#a2-274"]]], ["راجع ما قدّمته هذا الأسبوع واكتب ما تنوي زيادته.", 0, [["الحشر ١٨", "#a59-18"]]], ["احذر من شحّ النفس: أعطِ شيئاً أحبّ إليك مما اعتدت.", 0, [["التغابن ١٦", "#a64-16"], ["آل عمران ٩٢", "#a3-92"]]]]]];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const now = new Date(), back = (now.getDay() + 1) % 7, st0 = new Date(now.getFullYear(), now.getMonth(), now.getDate() - back);
  const wk = `${st0.getFullYear()}-${st0.getMonth() + 1}-${st0.getDate()}`;
  let S = {}; try { S = JSON.parse(lsGet('gp') || '{}'); } catch (e) { S = {}; }
  if (S.w !== wk) { S = { w: wk, d: {} }; lsSet('gp', JSON.stringify(S)); }
  const total = DAYS.reduce((s, d) => s + d[1].length, 0), today = back;
  const doneN = () => Object.keys(S.d).filter(k => S.d[k]).length;
  const card = (d, i) => `<details class="panel gp-day"${i === today ? ' open' : ''}><summary><b class="u-t">${d[0]}</b>${i === today ? '<span class="rs-chip gp-today">اليوم</span>' : ''}<span class="rs-chip muted gp-cnt" data-gpc="${i}"></span></summary>
    <div class="stack tight">${d[1].map((a, j) => `<label class="gp-act"><input type="checkbox" data-gpk="${i}-${j}"${S.d[i + '-' + j] ? ' checked' : ''}><span class="gp-t"><span>${a[0]}</span><span class="gp-refs">${a[2].map(r => `<a class="btn gp-ref" href="${r[1]}">${r[0]}</a>`).join('')}</span></span></label>`).join('')}</div></details>`;
  V(`<div class="stack ulum rs gp">
    <section class="u-hero rs-hero"><span class="eyebrow">اعمل وتعبّد</span><h1>خطة عطاء أسبوعية</h1>
      <p class="lead">اقتراحات عملية للجود والعمل الخيري على أيام الأسبوع، يرتبط كل اقتراح بآيته أو حديثه في أبواب الموسوعة. علّم ما أنجزتَه، ويبدأ الأسبوع من يوم السبت ويُحفظ تقدّمك على جهازك فقط.</p></section>
    <div class="panel gp-sum"><div class="gp-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${total}"><i></i></div><p class="gp-pct"><b class="num"></b> <span>من</span> <b class="num">${AR(total)}</b> <span>عملاً هذا الأسبوع</span></p><button class="btn gp-reset" type="button">ابدأ الأسبوع من جديد</button></div>
    <div class="rs-warn" role="note"><b>تنبيه</b><p>هذه اقتراحات للتذكير والتدريب على العطاء، وليست أحكاماً شرعية. يُرجع في الزكاة والكفارات والنذور إلى أهل العلم، وتجد حاسبة الزكاة في قسمها.</p></div>
    ${DAYS.map(card).join('')}
    <div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> <a class="btn" href="#jud">يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري</a></div>
  </div>`);
  const upd = () => { const c = doneN(); const b = $('.gp-bar'); b.setAttribute('aria-valuenow', c); b.firstElementChild.style.width = (100 * c / total) + '%'; $('.gp-pct .num').textContent = AR(c);
    DAYS.forEach((d, i) => { const k = d[1].filter((a, j) => S.d[i + '-' + j]).length; const e = $(`[data-gpc="${i}"]`); if (e) e.textContent = AR(k) + ' / ' + AR(d[1].length); }); };
  $$('[data-gpk]').forEach(c => c.onchange = () => { S.d[c.dataset.gpk] = c.checked; lsSet('gp', JSON.stringify(S)); upd(); });
  $('.gp-reset').onclick = () => { S = { w: wk, d: {} }; lsSet('gp', JSON.stringify(S)); $$('[data-gpk]').forEach(c => c.checked = false); upd(); };
  upd();
}
views.giveplan = giveplan;
/* ================= باب kfl (#kfl): الآيات بنص مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة،
   وأحاديث البخاري ومسلم بلفظها وترقيمها؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function kfl() {
  if (!needMod('kfl')) return;
  const D = KFL, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const bkn = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم' };
  const hCard = h => `<article class="rs-h" id="kfh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> <b>${bkn[h.b]}</b> <span class="num">(${AR(h.k)})</span></p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p></article>`;
  const tCard = (t, k) => `<details class="rs-p panel kf-t" id="kf-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span>${t.h.length ? `<span class="rs-chip muted"><span class="num">${n(t.h.length)}</span> <span>حديث</span></span>` : ''}</span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال المفسرين</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      ${t.h.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${t.h.map(k => hCard(D.h[k])).join('')}</div>` : ''}
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [["jud", "يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري", "الإنفاق وأهل الحاجة، ومنهم اليتامى والأيامى."], ["bir", "البر في القرآن الكريم", "معنى البر والإحسان إلى الأقارب واليتامى."]].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة النبوية وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير؛ والأحاديث من «صحيح البخاري» و«صحيح مسلم» بلفظها وترقيمها، ولم يُذكر حديث غيرهما. والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في أقوال المفسرين من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs kf">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>كفالة اليتيم ورعاية الأرملة والضعيف في القرآن والسنة</h1>
      <p class="lead">آيات اليتامى في حفظ مالهم ومخالطتهم وحسن معاملتهم وإكرامهم، وآيات من فقد زوجها، وآيات الضعفاء والمستضعفين، مع أحاديث صحيحة في كافل اليتيم والساعي على الأرملة والمسكين ورحمة الضعفاء.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.nh)}</b> <span>حديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>حدود الباب</b><p>يضم الباب آيات اليتامى وأحكام أموالهم، وآيات الإحسان إليهم وإطعامهم، وآيات الضعفاء والمستضعفين، وآيات من توفي عنها زوجها (عدّتها ومتاعها ونصيبها)، وأحاديث البخاري ومسلم في الكفالة والسعي والرحمة. تنبيه: لفظ «الأرملة» لم يرد في القرآن الكريم، وإنما ورد في السنة؛ فالمعروض في القرآن آيات المتوفى عنهن أزواجهن، لا لفظ الأرملة. ولفظ «الضعيفين» (اليتيم والمرأة) لم نجده في البخاري ومسلم فلم نورده. وما سبق تفصيله في أبواب أخرى يُحال إليه ولا يُكرَّر: الإنفاق على اليتامى وأكل أموالهم في «يا ليتني قدّمت لحياتي»، والبر والإحسان في «البر في القرآن الكريم».</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field kf-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#kfl" data-kfj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch kf-ch" id="kf-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة، والأحاديث بلفظها وترقيمها من البخاري ومسلم؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-kfj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#kf-ch-' + a.dataset.kfj)); });
  const f = $('.kf-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.kf-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.kf-ch'); if (c) c.open = true; } });
    $$('.kf-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.kf-t')].some(t => !t.hidden); }); };
}
views.kfl = kfl;
/* ================= باب hwj (#hwj): الآيات بنص مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة،
   وأحاديث البخاري ومسلم بلفظها وترقيمها؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function hwj() {
  if (!needMod('hwj')) return;
  const D = HWJ, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const bkn = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم' };
  const hCard = h => `<article class="rs-h" id="hjh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> <b>${bkn[h.b]}</b> <span class="num">(${AR(h.k)})</span></p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p></article>`;
  const tCard = (t, k) => `<details class="rs-p panel hj-t" id="hj-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span>${t.h.length ? `<span class="rs-chip muted"><span class="num">${n(t.h.length)}</span> <span>حديث</span></span>` : ''}</span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال المفسرين</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      ${t.h.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${t.h.map(k => hCard(D.h[k])).join('')}</div>` : ''}
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [["bir", "البر في القرآن الكريم", "معنى البر وصوره: الآية الجامعة وبر الوالدين والأقارب واليتامى والمساكين والتعاون على البر."], ["jud", "يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري", "الجود والإنفاق والصدقة ومساعدة المحتاج ورعاية اليتيم وآداب العطاء."], ["taamul", "التعاملات في القرآن الكريم", "آداب التعامل بين الناس: الصدق والوفاء والعدل والإصلاح والعفو وآداب الجوار."], ["nikah", "الزواج والطلاق وأحكام الأسرة المسلمة", "الخطبة والعقد والمعاشرة والنشوز والشقاق والفراق وما بعده."], ["mumin", "صفات المؤمن في القرآن الكريم", "الصفات التي وصف الله بها المؤمنين: الإيمان والعبادة والأخلاق والمعاملة."]].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة النبوية وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير؛ والأحاديث من «صحيح البخاري» و«صحيح مسلم» بلفظها وترقيمها، ولم يُذكر حديث غيرهما. والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في أقوال المفسرين من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs hj">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>قضاء حوائج الناس والإصلاح بينهم في القرآن والسنة</h1>
      <p class="lead">آيات الإصلاح بين الناس والنجوى بالخير، والأمر بالمعروف وإعانة المحتاج، والشفاعة الحسنة، والإحسان إلى الجار وابن السبيل، مع أحاديث الصحيحين في قضاء حاجة الأخ وتنفيس الكربة وستر المسلم وعون الله للعبد.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.nh)}</b> <span>حديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>حدود الباب</b><p>حدود الباب: يجمع الآيات التي تأمر بالإصلاح بين الناس وتعين المحتاج وتشفع له وتحسن إلى الجار وابن السبيل، بأقوال السعدي وابن كثير بألفاظها وأحاديث البخاري ومسلم بألفاظها. وقد وردت في القرآن ألفاظ الإصلاح والشفاعة الحسنة وإعانة ذي القرنين والإحسان إلى الجار، أما عبارة «قضاء الحوائج» نفسها فلم ترد فيه بلفظها، وإنما ورد المعنى في آيات الإحسان وفي الأحاديث، وعبارة «تنفيس الكرب» جاءت في الحديث لا في القرآن. أما معنى البر وآياته الجامعة فمحله باب «البر»، والإنفاق والصدقة محلهما باب «الجود»، وأحكام الشقاق بين الزوجين باب «الزواج والطلاق».</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field hj-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#hwj" data-hjj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch hj-ch" id="hj-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة، والأحاديث بلفظها وترقيمها من البخاري ومسلم؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-hjj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#hj-ch-' + a.dataset.hjj)); });
  const f = $('.hj-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.hj-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.hj-ch'); if (c) c.open = true; } });
    $$('.hj-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.hj-t')].some(t => !t.hidden); }); };
}
views.hwj = hwj;
/* ================= باب itam (#itam): الآيات بنص مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة،
   وأحاديث البخاري ومسلم بلفظها وترقيمها؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function itam() {
  if (!needMod('itam')) return;
  const D = ITAM, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const bkn = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم' };
  const hCard = h => `<article class="rs-h" id="ith-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> <b>${bkn[h.b]}</b> <span class="num">(${AR(h.k)})</span></p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p></article>`;
  const tCard = (t, k) => `<details class="rs-p panel it-t" id="it-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span>${t.h.length ? `<span class="rs-chip muted"><span class="num">${n(t.h.length)}</span> <span>حديث</span></span>` : ''}</span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال المفسرين</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      ${t.h.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${t.h.map(k => hCard(D.h[k])).join('')}</div>` : ''}
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [["bir", "البر في القرآن الكريم", "معنى البر وصوره: الآية الجامعة في البقرة، وبر الوالدين، والبر بالأقارب واليتامى والمساكين، والتعاون على البر، والأبرار وجزاؤهم، بآياتها بخط المصحف وأقوال المفسرين بألفاظها."], ["jud", "يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري", "الجود والكرم والإنفاق والصدقة، ومساعدة المحتاج والمسكين، ورعاية اليتيم والأيامى، وآداب العطاء وثمرته وعاقبة البخل، بآياتها بخط المصحف وأقوال المفسرين وأحاديث البخاري ومسلم بألفاظها."], ["taamul", "التعاملات في القرآن الكريم", "آداب التعامل بين الناس وأخلاقه: الصدق والوفاء بالعهد والشهادة والعدل والإصلاح والعفو وآداب الجوار والمجالس وحق المحتاج، بآياتها بخط المصحف وأقوال المفسرين بألفاظها."]].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة النبوية وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير؛ والأحاديث من «صحيح البخاري» و«صحيح مسلم» بلفظها وترقيمها، ولم يُذكر حديث غيرهما. والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في أقوال المفسرين من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs it">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>إطعام الطعام وإكرام الضيف في القرآن والسنة</h1>
      <p class="lead">مواضع القرآن في إطعام المسكين واليتيم والأسير، والحضّ على طعام المسكين وذمّ من تركه، وضيف إبراهيم وقصص الضيافة وآدابها، وما رُتّب على الإطعام من كفارات وفدية، والصيام والسحور، بآياتها بخط المصحف وأقوال المفسرين بألفاظها وأحاديث البخاري ومسلم بنصّها.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.nh)}</b> <span>حديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>حدود الباب</b><p>حدود الباب: آيات الإطعام والحضّ عليه والضيافة وما يتصل بها من أحكام الطعام. لم يرد في القرآن لفظ «إكرام الضيف» نصاً، وإنما ورد وصف ضيف إبراهيم بأنهم «المكرمَون» وسياق قراه لهم وقصة ضيف لوط؛ والأحاديث في إكرام الضيف مأخوذة من الصحيحين. وأما حديث «من فطّر صائماً» فليس في البخاري ولا مسلم فلم يُورَد هنا، والباب يقتصر على ما في الصحيحين من فضل الصيام والسحور وتعجيل الفطر. وللإنفاق العام وأحاديث الجود يُنظر باب «يا ليتني قدّمت لحياتي»، وللبر والأقارب باب البر.</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field it-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#itam" data-itj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch it-ch" id="it-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة، والأحاديث بلفظها وترقيمها من البخاري ومسلم؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-itj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#it-ch-' + a.dataset.itj)); });
  const f = $('.it-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.it-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.it-ch'); if (c) c.open = true; } });
    $$('.it-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.it-t')].some(t => !t.hidden); }); };
}
views.itam = itam;
/* ================= باب ttw (#ttw): الآيات بنص مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة،
   وأحاديث البخاري ومسلم بلفظها وترقيمها؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function ttw() {
  if (!needMod('ttw')) return;
  const D = TTW, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const bkn = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم' };
  const hCard = h => `<article class="rs-h" id="tth-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> <b>${bkn[h.b]}</b> <span class="num">(${AR(h.k)})</span></p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p></article>`;
  const tCard = (t, k) => `<details class="rs-p panel tt-t" id="tt-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span>${t.h.length ? `<span class="rs-chip muted"><span class="num">${n(t.h.length)}</span> <span>حديث</span></span>` : ''}</span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال المفسرين</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      ${t.h.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${t.h.map(k => hCard(D.h[k])).join('')}</div>` : ''}
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [["bir", "البر في القرآن الكريم", "معنى البر وصوره: الآية الجامعة في البقرة، وبر الوالدين، والبر بالأقارب واليتامى والمساكين، والتعاون على البر، والأبرار وجزاؤهم، بآياتها بخط المصحف وأقوال المفسرين بألفاظها."], ["jud", "يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري", "الجود والكرم والإنفاق والصدقة، ومساعدة المحتاج والمسكين، ورعاية اليتيم والأيامى، وآداب العطاء وثمرته وعاقبة البخل، بآياتها بخط المصحف وأقوال المفسرين وأحاديث البخاري ومسلم بألفاظها."], ["taamul", "التعاملات في القرآن الكريم", "آداب التعامل بين الناس وأخلاقه: الصدق والوفاء بالعهد والشهادة والعدل والإصلاح والعفو وآداب الجوار والمجالس وحق المحتاج، بآياتها بخط المصحف وأقوال المفسرين بألفاظها."], ["mumin", "صفات المؤمن في القرآن الكريم", "الصفات التي وصف الله بها المؤمنين الصادقين: وجل القلب والتسليم، وخصال الفلاح، وصفات عباد الرحمن، وأخلاق المتقين والمحسنين، وأعمال القلب، وثمرات الإيمان، بآياتها بخط المصحف وأقوال المفسرين بألفاظها."]].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة النبوية وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير؛ والأحاديث من «صحيح البخاري» و«صحيح مسلم» بلفظها وترقيمها، ولم يُذكر حديث غيرهما. والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في أقوال المفسرين من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs tt">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>التطوع والعمل الجماعي والتعاون على الخير في القرآن والسنة</h1>
      <p class="lead">مواضع القرآن في التطوع بالخير والمسارعة إلى الخيرات والاستباق إليها، والتعاون على البر والتقوى والأخوّة والتواصي، والأمة الداعية إلى الخير الآمرة بالمعروف الناهية عن المنكر، وعمارة المساجد وسقاية الحاج، بآياتها بخط المصحف وأقوال المفسرين بألفاظها وأحاديث البخاري ومسلم.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.nh)}</b> <span>حديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>حدود الباب</b><p>حدود الباب: آيات التطوع والمسارعة والتعاون والعمل الجماعي والدعوة إلى الخير وعمارة المساجد. لفظ «التطوع» ورد في القرآن بصيغة الفعل «تطوّع» وبصيغة «المطّوّعين»، ولم يرد لفظ «العمل الجماعي» ولا «العمل التطوعي» بعينهما، والباب يعرض الآيات الدالة على معناهما. وقد اقتصر الباب من آية «وتعاونوا على البر والتقوى» على جانب النهي عن التعاون على الإثم والعدوان، ويُنظر في صور البر وآيته الجامعة وبر الوالدين والأقارب في باب «البر في القرآن الكريم»، وفي آيات الإنفاق والصدقة في باب «يا ليتني قدّمت لحياتي»، وفي آداب التعامل في باب «التعاملات»، وفي صفات المؤمنين في باب «صفات المؤمن».</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field tt-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#ttw" data-ttj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch tt-ch" id="tt-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة، والأحاديث بلفظها وترقيمها من البخاري ومسلم؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-ttj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#tt-ch-' + a.dataset.ttj)); });
  const f = $('.tt-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.tt-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.tt-ch'); if (c) c.open = true; } });
    $$('.tt-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.tt-t')].some(t => !t.hidden); }); };
}
views.ttw = ttw;
/* ================= باب krb (#krb): الآيات بنص مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة،
   وأحاديث البخاري ومسلم بلفظها وترقيمها؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function krb() {
  if (!needMod('krb')) return;
  const D = KRB, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const bkn = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم' };
  const hCard = h => `<article class="rs-h" id="krh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> <b>${bkn[h.b]}</b> <span class="num">(${AR(h.k)})</span></p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p></article>`;
  const tCard = (t, k) => `<details class="rs-p panel kr-t" id="kr-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span>${t.h.length ? `<span class="rs-chip muted"><span class="num">${n(t.h.length)}</span> <span>حديث</span></span>` : ''}</span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال المفسرين</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      ${t.h.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${t.h.map(k => hCard(D.h[k])).join('')}</div>` : ''}
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [["jud", "يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري", "الجود والكرم والإنفاق والصدقة، ومساعدة المحتاج والمسكين، ورعاية اليتيم والأيامى، وآداب العطاء وثمرته وعاقبة البخل، بآياتها بخط المصحف وأقوال المفسرين وأحاديث البخاري ومسلم بألفاظها."], ["sabr", "الصبر في القرآن الكريم", "حقيقة الصبر وأنواعه: على الطاعة وعن المعصية وعلى البلاء، وصبر يعقوب وأيوب وإسماعيل وموسى وخاتم الرسل، وجزاء الصابرين، بآياتها بخط المصحف وأقوال المفسرين بألفاظها."], ["fiqhq", "الفقه من القرآن الكريم", "أحكام المعاملات المالية من الآيات: الربا والبيع والدَّين."], ["taamul", "التعاملات في القرآن الكريم", "آداب التعامل بين الناس وأخلاقه: الصدق والوفاء بالعهد والشهادة والعدل والإصلاح والعفو وآداب الجوار والمجالس وحق المحتاج، بآياتها بخط المصحف وأقوال المفسرين بألفاظها."], ["bir", "البر في القرآن الكريم", "معنى البر وصوره: الآية الجامعة في البقرة، وبر الوالدين، والبر بالأقارب واليتامى والمساكين، والتعاون على البر، والأبرار وجزاؤهم، بآياتها بخط المصحف وأقوال المفسرين بألفاظها."]].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة النبوية وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير؛ والأحاديث من «صحيح البخاري» و«صحيح مسلم» بلفظها وترقيمها، ولم يُذكر حديث غيرهما. والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في أقوال المفسرين من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs kr">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الإنفاق في الأزمات وتفريج الكرب وإنظار المعسر في القرآن والسنة</h1>
      <p class="lead">الآيات التي جاءت في إنظار المعسر والتصدق عليه والتيسير في الحقوق، وفك الرقاب والإعانة عليه، والغارمين، والإنفاق وقت الحاجة والمجاعة، والابتلاء والصبر عليه وإحياء الرجاء، وأخوّة المؤمنين وتعاونهم، بآياتها بخط المصحف وأقوال المفسرين بألفاظها، مع أحاديث الصحيحين في تنفيس الكربة وإنظار المعسر والتجاوز عنه وستر المسلم وإعانة الملهوف.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.nh)}</b> <span>حديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>حدود الباب</b><p>حدود الباب: يجمع الباب الآيات المتعلقة بإنظار المعسر والتيسير عليه، وفك الرقبة والكفارات، والغارمين، والإنفاق وقت الشدة، والابتلاء والتكافل، وأقوال السعدي وابن كثير فيها بألفاظها، وأحاديث البخاري ومسلم بألفاظها. وعبارة «تفريج الكرب» و«ستر المسلم» و«إغاثة الملهوف» من ألفاظ الحديث وليست من ألفاظ القرآن، وإنما يرد في القرآن لفظ العسر واليسر والنظرة إلى ميسرة والرقبة والغارمين والمسغبة والابتلاء والإخوّة والشفاعة الحسنة. وإنظار المعسر ورد في الحديث الصحيح بألفاظ منها «تجاوزوا عنه» و«فلينفّس عن معسر أو يضع عنه»، وحديث «من أنظر معسراً أظلّه الله في ظلّه» لم يُدرج لأنه في صحيح مسلم ضمن حديث طويل. أما الجود والصدقة عموماً فمحلّهما باب الجود، والصبر وأنواعه باب الصبر، وأحكام الدين والربا باب الفقه من القرآن الكريم.</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field kr-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#krb" data-krj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch kr-ch" id="kr-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة، والأحاديث بلفظها وترقيمها من البخاري ومسلم؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-krj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#kr-ch-' + a.dataset.krj)); });
  const f = $('.kr-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.kr-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.kr-ch'); if (c) c.open = true; } });
    $$('.kr-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.kr-t')].some(t => !t.hidden); }); };
}
views.krb = krb;
/* ================= باب zkq (#zkq): الآيات بنص مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة،
   وأحاديث البخاري ومسلم بلفظها وترقيمها؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function zkq() {
  if (!needMod('zkq')) return;
  const D = ZKQ, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const bkn = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم' };
  const hCard = h => `<article class="rs-h" id="zkh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> <b>${bkn[h.b]}</b> <span class="num">(${AR(h.k)})</span></p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p></article>`;
  const tCard = (t, k) => `<details class="rs-p panel zk-t" id="zk-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span>${t.h.length ? `<span class="rs-chip muted"><span class="num">${n(t.h.length)}</span> <span>حديث</span></span>` : ''}</span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال المفسرين</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      ${t.h.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${t.h.map(k => hCard(D.h[k])).join('')}</div>` : ''}
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [["zakat", "حاسبة الزكاة", "نصاب الذهب والفضة والعروض والأنعام والزروع وزكاة الفطر"], ["bir", "البر في القرآن الكريم", "معنى البر والإحسان إلى الأقارب واليتامى."], ["maal", "المال والتجارة في القرآن الكريم", "المال قيمةً وسلوكاً: الكسب والإنفاق والاعتدال والكنز."], ["jud", "يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري", "الجود والإنفاق وآدابه وثمرته وأهل الحاجة."]].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة النبوية وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير؛ والأحاديث من «صحيح البخاري» و«صحيح مسلم» بلفظها وترقيمها، ولم يُذكر حديث غيرهما. والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في أقوال المفسرين من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs zk">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الزكاة في القرآن الكريم: فرضها ومصارفها وأثرها</h1>
      <p class="lead">آيات الزكاة في القرآن مرتّبة بحسب موضوعاتها: اقترانها بالصلاة، وفرضها ومصارفها الثمانية، وأثرها في تطهير النفس والمال، والوعيد في منعها، مع ما تيسّر من تفسير السعدي وابن كثير، والأحاديث الصحيحة في أركان الإسلام وفي نصاب الزكاة وفضلها. وحاسبة الزكاة موجودة في القسم المذكور في «ذات الصلة» أدناه؛ وهذا الباب للنص والتدبّر وليس فتوى.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.nh)}</b> <span>حديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>حدود الباب</b><p>حدود الباب: نصوص الزكاة وآياتها وما اقتُطع من التفسير والصحيحين بلفظه، دون ترجيح بين أقوال الفقهاء ولا إفتاء في مسألة بعينها. أما مقادير الزكاة وحسابها ففي «حاسبة الزكاة»، وأما الإنفاق والصدقة عموماً ففي أبواب المال والبر. ولفظ «الزكاة» في الآيات المكية يُراد به عند المفسرين أحياناً الطهارة والمواساة، كما بيّنه السعدي في سورة النساء.</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field zk-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#zkq" data-zkj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch zk-ch" id="zk-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة، والأحاديث بلفظها وترقيمها من البخاري ومسلم؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-zkj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#zk-ch-' + a.dataset.zkj)); });
  const f = $('.zk-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.zk-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.zk-ch'); if (c) c.open = true; } });
    $$('.zk-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.zk-t')].some(t => !t.hidden); }); };
}
views.zkq = zkq;
/* ================= باب waqf (#waqf): الآيات بنص مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة،
   وأحاديث البخاري ومسلم بلفظها وترقيمها؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function waqf() {
  if (!needMod('waqf')) return;
  const D = WAQF, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const bkn = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم' };
  const hCard = h => `<article class="rs-h" id="wqh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> <b>${bkn[h.b]}</b> <span class="num">(${AR(h.k)})</span></p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p></article>`;
  const tCard = (t, k) => `<details class="rs-p panel wq-t" id="wq-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span>${t.h.length ? `<span class="rs-chip muted"><span class="num">${n(t.h.length)}</span> <span>حديث</span></span>` : ''}</span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال المفسرين</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      ${t.h.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${t.h.map(k => hCard(D.h[k])).join('')}</div>` : ''}
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [["jud", "يا ليتني قدّمت لحياتي: الجود والكرم والعمل الخيري", "الجود والإنفاق وأهل الحاجة، وآية «ونكتب ما قدموا وآثارهم» وحديث الصدقة الجارية."], ["maal", "المال والتجارة في القرآن الكريم", "نظرة القرآن إلى المال قيمةً وسلوكاً: كسبه وإنفاقه والتحذير من الاكتناز."], ["bir", "البر في القرآن الكريم", "معنى البر والإحسان إلى الأقارب واليتامى."], ["zakat", "حاسبة الزكاة", "نصاب الذهب والفضة والعروض والأنعام والزروع وزكاة الفطر بمقاديرها الشرعية."], ["fiqhq", "الفقه من القرآن الكريم", "آيات الأحكام مبوّبة على أبواب الفقه، ومنها المعاملات والمواريث."]].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة النبوية وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في مشكاة: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير؛ والأحاديث من «صحيح البخاري» و«صحيح مسلم» بلفظها وترقيمها، ولم يُذكر حديث غيرهما. والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». وما ورد في أقوال المفسرين من أحاديث فهو كما أورده صاحب الكتاب، وقد يكون في إسناده كلام. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs wq">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الوقف والصدقة الجارية: أثر الخير الباقي</h1>
      <p class="lead">ما يبقى للإنسان بعد موته من أعمال الخير: الصدقة الجارية والعلم النافع، والوقف في السنة النبوية وعمل الصحابة، والآيات التي تتناول الأثر الباقي والإنفاق في سبيل الله والبر، بآياتها بخط المصحف وأقوال السعدي وابن كثير بألفاظها وأحاديث البخاري ومسلم بنصها.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.nh)}</b> <span>حديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>حدود الباب</b><p>حدود الباب: لفظ «الوقف» بعينه لم يرد في القرآن الكريم، فلا تُنسب إليه أحكامه؛ والباب يجمع الآيات التي تتناول الباقيات الصالحات وأثر العمل بعد صاحبه والإنفاق والنذر وعمارة المساجد، ويعرض في محور مستقل أحاديث الصحيحين في الوقف وفعل الصحابة. أما حديث «إذا مات ابن آدم انقطع عمله» والآية «ونكتب ما قدموا وآثارهم» فموضعهما باب «يا ليتني قدّمت لحياتي»، وتفصيل أحكام الوقف الفقهية ومذاهب العلماء فيها خارج نطاق الباب.</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field wq-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#waqf" data-wqj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch wq-ch" id="wq-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة، والأحاديث بلفظها وترقيمها من البخاري ومسلم؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-wqj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#wq-ch-' + a.dataset.wqj)); });
  const f = $('.wq-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.wq-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.wq-ch'); if (c) c.open = true; } });
    $$('.wq-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.wq-t')].some(t => !t.hidden); }); };
}
views.waqf = waqf;
/* ================= الفراسة في القرآن الكريم: الآيات بنص مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه،
   وأقوال المفسرين بلفظها من كتبهم المضمّنة (السعدي وابن كثير والقرطبي)، وأحاديث البخاري ومسلم بلفظها وترقيمها؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُنسب نص بالكتابة اليدوية. */
function firasa() {
  if (!needMod('firasa')) return;
  const D = FIRASA, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const bkn = { bukhari: 'صحيح البخاري', muslim: 'صحيح مسلم' };
  const hCard = h => `<article class="rs-h" id="frsh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>رواه</span> <b>${bkn[h.b]}</b> <span class="num">(${AR(h.k)})</span></p>
    <p class="rs-gr"><span>درجته</span> <em class="rs-badge">${h.gr}</em></p></article>`;
  const tCard = (t, k) => `<details class="rs-p panel frs-t" id="frs-${t.id}" data-ch="${t.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip muted"><span class="num">${n(t.q.length)}</span> <span>نقلاً</span></span>${t.h.length ? `<span class="rs-chip muted"><span class="num">${n(t.h.length)}</span> <span>حديث</span></span>` : ''}</span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال المفسرين</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}</div>
      ${t.h.length ? `<h4 class="rs-h4">من السنة الصحيحة</h4><div class="rs-grid">${t.h.map(k => hCard(D.h[k])).join('')}</div>` : ''}
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`;
  let k = 0;
  const cross = [['taqwa', 'التقوى في القرآن الكريم', 'معنى التقوى وثمراتها، ومنها الفرقان والنور.'], ['mumin', 'صفات المؤمن في القرآن الكريم', 'الصفات التي وصف الله بها المؤمنين الصادقين.'], ['qasasx', 'قصص القرآن المستفيضة والعبر', 'قصص الأنبياء والصالحين بدروسها.'], ['rusul', 'الأنبياء والمرسلون في القرآن الكريم', 'الأنبياء المذكورون بأسمائهم بترتيبهم الزمني.'], ['asnaf', 'أقسام الناس وأنواعهم في القرآن', 'أصناف الناس في القرآن، ومنهم المنافقون.'], ['taamul', 'التعاملات في القرآن الكريم', 'آداب التعامل بين الناس وأخلاقه.']].filter(c => typeof views[c[0]] === 'function');
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>نصوص الآيات بلفظ مصحف المدينة النبوية وبخطه، وأقوال المفسرين مقتطعة بلفظها من كتبهم المضمّنة في الموقع: «تيسير الكريم الرحمن» للسعدي و«تفسير القرآن العظيم» لابن كثير و«الجامع لأحكام القرآن» للقرطبي؛ والأحاديث من «صحيح البخاري» و«صحيح مسلم» بلفظها وترقيمها، ولم يُعدّ في أحاديث الباب غيرهما. وقد أورد المفسرون حديث «اتقوا فراسة المؤمن فإنه ينظر بنور الله»، قال الترمذي عنه: غريب، وتكلّم العلماء في أسانيده، وليس في الصحيحين؛ فيرد في الباب حيث أورده المفسر في كلامه ولا يُنسب إلينا. وما رواه القرطبي من وقائع الصحابة والسلف فبصيغة «رُوي» ولم نتحقق من أسانيده. والاقتطاع قد يحذف ما بين المقتطفات وتدل عليه علامة «…». والفراسة هنا استدلال بالعلامات وتأمل وفهم، وليست علم غيب ولا حكماً شرعياً. هذا الباب للتدبّر والمدارسة وليس فتوى، ويُرجع في النوازل إلى أهل العلم.</p></div>`;
  V(`<div class="stack ulum rs frs">
    <section class="u-hero rs-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>الفراسة في القرآن الكريم</h1>
      <p class="lead">الفراسة في القرآن الكريم: المتوسمون، والسيما، ولحن القول، وفراسة الأنبياء والصالحين، والاستدلال بالقرائن، وضوابطها؛ بآياتها بخط المصحف وأقوال المفسرين وأحاديث البخاري ومسلم بألفاظها، مع معنى كل نص بالإنجليزية.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.nh)}</b> <span>حديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-warn" role="note"><b>حدود الباب</b><p>لفظ «الفراسة» بعينه لم يرد في القرآن؛ وإنما ورد «المتوسمين» في سورة الحجر، وفسّره المفسرون بالمتفرسين والمتأملين والناظرين، وورد معنى الاستدلال بالعلامات في «السيما» و«لحن القول» وغيرهما، فجمع هذا الباب ما يتصل بها من الآيات والقصص والتفسير. وهو لا يكرر «التقوى في القرآن» ولا «صفات المؤمن» ولا «قصص القرآن» ولا «الأنبياء والمرسلين»، وإنما يحيل إليها.</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>` : ''}
    <input class="field frs-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#firasa" data-frsj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch frs-ch" id="frs-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين بلفظها من كتبهم المضمّنة، والأحاديث بلفظها وترقيمها من البخاري ومسلم؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» فوصف موضوعي مجرّد لا يتضمن حكماً من عندنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-frsj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#frs-ch-' + a.dataset.frsj)); });
  const f = $('.frs-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.frs-t').forEach(t => { t.hidden = !!q && !normAr(t.querySelector('summary').textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.frs-ch'); if (c) c.open = true; } });
    $$('.frs-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.frs-t')].some(t => !t.hidden); }); };
}
views.firasa = firasa;
/* ================= باب التسبيح (#tasbih): مسبحة إلكترونية تعمل دون اتصال، وأنواع التسبيح والذكر بنصوصها من الصحاح وآيات التسبيح بخط المصحف؛ البيانات تُبنى بسكربت من الكتب المضمّنة. */
function tasbih() {
  if (!needMod('tasbih')) return;
  const D = TASBIH, enOn = LANG !== 'ar', T = (a, e) => enOn ? e : a;
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const bk = k => (HAD_BOOKS[k] || [k])[0];
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const hCard = h => `<article class="rs-h" id="tsbh-${h.id}"><h3>${T(h.t, h.te)}</h3>
    <blockquote class="rs-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>${T('', 'Meaning of the hadith in English')}</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="rs-tx"><span>${T('رواه', 'Narrated by')}</span> <b>${bk(h.b)}</b> <span class="num">(${AR(h.k)})</span></p>
    <p class="rs-gr"><span>${T('درجته', 'Grade')}</span> <em class="rs-badge">${T(h.gr, h.gr === 'صحيح' ? 'Sahih (authentic)' : 'Hasan sahih gharib')}</em>${h.dg ? ` <span class="muted small">${T(h.dg, 'the verdict of al-Tirmidhi in his Jami')}</span>` : ''}</p></article>`;
  const aySec = a => a.length ? `<h4 class="rs-h4">${T('الآيات', 'Verses')}</h4><div class="rs-grid">${a.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>` : '';
  /* ---- الأذكار القابلة للعدّ ---- */
  const BASIC = [
    { id: 'b1', t: 'سبحان الله', te: 'Subhan Allah (Glory be to Allah)', ar: 'سُبْحَانَ اللَّهِ', en: 'Glory be to Allah.', n: 33, bs: 'ثلاثاً وثلاثين بعد كل صلاة (مسلم ٥٩٧)', be: '33 times after every prayer (Muslim 597)' },
    { id: 'b2', t: 'الحمد لله', te: 'Al-hamdu lillah (Praise be to Allah)', ar: 'الْحَمْدُ لِلَّهِ', en: 'Praise be to Allah.', n: 33, bs: 'ثلاثاً وثلاثين بعد كل صلاة (مسلم ٥٩٧)', be: '33 times after every prayer (Muslim 597)' },
    { id: 'b3', t: 'الله أكبر', te: 'Allahu akbar (Allah is the Greatest)', ar: 'اللَّهُ أَكْبَرُ', en: 'Allah is the Greatest.', n: 33, bs: 'ثلاثاً وثلاثين بعد كل صلاة (مسلم ٥٩٧)', be: '33 times after every prayer (Muslim 597)' },
    { id: 'b4', t: 'لا إله إلا الله', te: 'La ilaha illa Allah (no god but Allah)', ar: 'لَا إِلَهَ إِلَّا اللَّهُ', en: 'There is no god but Allah.', n: 0, bs: 'لم يرد فيها عدد مقيّد بهذا اللفظ المختصر', be: 'No fixed count is reported for this short wording' },
  ];
  const ITEMS = BASIC.concat(D.dh.filter(d => d.pre).map(d => ({ id: d.id, ar: d.ar, en: d.e, n: d.n || 0, bs: d.bs, be: d.n ? '' : 'No fixed count is reported', t: d.t, te: d.te })));
  const SEQ = [ { ar: BASIC[0].ar, en: BASIC[0].en, n: 33 }, { ar: BASIC[1].ar, en: BASIC[1].en, n: 33 }, { ar: BASIC[2].ar, en: BASIC[2].en, n: 33 },
    { ar: D.dh[0].ar, en: D.dh[0].e, n: 1 } ];
  const st = Object.assign({ sel: 'd10', target: 100, counts: {}, rounds: {}, total: {}, vib: true, seq: false, si: 0 }, LS.get('tasbih', {}) || {});
  const save = () => LS.set('tasbih', st);
  const item = id => ITEMS.find(x => x.id === id) || ITEMS[0];
  const cur = () => { if (st.seq) { const s = SEQ[st.si]; return { key: 'q' + st.si, ar: s.ar, en: s.en, target: s.n }; } const d = item(st.sel); return { key: d.id, ar: d.ar, en: d.en, target: st.target }; };
  const ex = (k, o) => o[k] || 0;
  const opts = ITEMS.map(d => `<option value="${d.id}"${d.id === st.sel ? ' selected' : ''}>${esc(T(d.t, d.te))}</option>`).join('');
  const rosary = `<section class="panel tsb-rosary" id="tsbRosary" aria-labelledby="tsbH">
    <div class="tsb-head"><h2 id="tsbH">${T('المسبحة الإلكترونية', 'The electronic tasbih')}</h2>
      <span class="muted small">${T('عدّك محفوظ على جهازك ويعمل دون اتصال', 'Your count is saved on your device and works offline')}</span></div>
    <div class="tsb-pick"><label for="tsbSel" class="muted small">${T('الذكر', 'Dhikr')}</label><select id="tsbSel" class="field"${st.seq ? ' disabled' : ''}>${opts}</select>
      <button type="button" class="btn tsb-seqb" id="tsbSeq" aria-pressed="${st.seq}">${T('ورد ما بعد الصلاة', 'After-prayer sequence')}</button></div>
    <div class="tsb-text notranslate" lang="ar" dir="rtl" id="tsbText"></div>
    <p class="tsb-en notranslate" lang="en" dir="ltr" id="tsbEn"></p>
    <p class="tsb-bs muted small" id="tsbBs"></p>
    <div class="tsb-targets" role="group" aria-label="${T('العدد المستهدف', 'Target count')}" id="tsbTargets">
      ${[33, 99, 100, 1000].map(v => `<button type="button" class="chip tsb-t" data-t="${v}">${n(v)}</button>`).join('')}
      <button type="button" class="chip tsb-t" data-t="0">${T('مفتوح', 'Open')}</button>
      <input class="field tsb-custom" id="tsbCustom" type="number" min="1" max="100000" inputmode="numeric" placeholder="${T('عدد آخر', 'Other')}" aria-label="${T('عدد مستهدف آخر', 'Another target count')}"></div>
    <button type="button" class="tsb-tap" id="tsbTap" aria-label="${T('سبّح', 'Count one tasbih')}">
      <svg viewBox="0 0 120 120" aria-hidden="true"><circle class="tsb-trk" cx="60" cy="60" r="54"/><circle class="tsb-prg" id="tsbRing" cx="60" cy="60" r="54" transform="rotate(-90 60 60)"/></svg>
      <b class="tsb-cnt num" id="tsbCnt">٠</b><span class="tsb-of" id="tsbOf"></span></button>
    <p class="tsb-msg" id="tsbMsg" role="status" aria-live="polite"></p>
    <div class="tsb-acts"><button type="button" class="btn" id="tsbUndo">${T('تراجع', 'Undo')}</button>
      <button type="button" class="btn" id="tsbReset">${T('تصفير', 'Reset')}</button>
      <button type="button" class="btn" id="tsbVib" aria-pressed="${st.vib}">${T('الاهتزاز', 'Vibration')}</button></div>
    <p class="tsb-stat muted small" id="tsbStat"></p></section>`;
  /* ---- المحتوى ---- */
  const dCard = (d, k) => `<details class="rs-p panel tsb-t2" id="tsb-${d.id}" data-ch="${d.ch}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${T(d.t, d.te)}</b><span class="rs-e">${d.n ? T(d.bs, '') : ''}</span></span>
    <span class="rs-chips">${d.n ? `<span class="rs-chip muted"><span class="num">${n(d.n)}</span> <span>${T('مرة', 'times')}</span></span>` : ''}${d.h.length ? `<span class="rs-chip muted"><span class="num">${n(d.h.length)}</span> <span>${T('حديث', 'hadith')}</span></span>` : ''}</span></summary>
    <div class="u-body stack tight">
      ${d.ar ? `<blockquote class="tsb-ar notranslate" translate="no" lang="ar" dir="rtl">${esc(d.ar)}</blockquote>${enOn ? `<p class="tsb-en2 notranslate" translate="no" lang="en" dir="ltr">${esc(d.e)}</p>` : ''}` : ''}
      ${d.bs ? `<p class="muted small"><b>${T('العدد', 'Count')}:</b> ${T(d.bs, d.n ? ('As reported: ' + d.n + ' times') : 'No fixed count is reported')}</p>` : ''}
      ${d.pre ? `<button type="button" class="btn tsb-use" data-use="${d.id}"><svg><use href="#i-tasbih"/></svg>${T('سبّح بهذا الذكر', 'Count this dhikr')}</button>` : ''}
      ${aySec(d.ay)}
      ${d.h.length ? `<h4 class="rs-h4">${T('من السنة', 'From the Sunnah')}</h4><div class="rs-grid">${d.h.map(k => hCard(D.h[k])).join('')}</div>` : ''}
    </div></details>`;
  const qCard = (q, k) => `<details class="rs-p panel tsb-t2" id="tsb-${q.id}" data-ch="qur"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${T(q.t, q.te)}</b></span></summary>
    <div class="u-body stack tight">${aySec(q.ay)}<div class="rs-links"><a class="btn" href="#pa${idxOf(q.ay[0][0], q.ay[0][1])}"><svg><use href="#i-book"/></svg>${T('افتح في المصحف', 'Open in the Mushaf')}</a></div></div></details>`;
  let k = 0;
  const chHtml = D.ch.map((c, i) => `<details class="u-ch panel rs-ch tsb-ch" id="tsb-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${T(c.t, c.te)}</span></summary>
    <div class="u-body stack tight"><p class="u-intro">${esc(T(c.d, c.de))}</p><div class="rs-plist">${c.id === 'qur' ? D.q.map(q => qCard(q, ++k)).join('') : D.dh.filter(d => d.ch === c.id).map(d => dCard(d, ++k)).join('')}</div></div></details>`).join('');
  const cross = [['adhkar', 'أذكار الصباح والمساء', 'Morning and evening adhkar'], ['duaq', 'الدعاء في القرآن', 'Supplication in the Quran'], ['ruqya', 'التداوي بالقرآن', 'Healing with the Quran']].filter(c => typeof views[c[0]] === 'function');
  V(`<div class="stack ulum rs tsb">
    <section class="u-hero rs-hero"><span class="eyebrow">${T('ذكر وتسبيح', 'Remembrance and glorification')}</span><h1>${T('التسبيح والمسبحة الإلكترونية: أنواع التسبيح والذكر بنصوصها الصحيحة', 'Tasbih and the Electronic Prayer Beads: Kinds of Glorification and Remembrance with Their Authentic Texts')}</h1>
      <p class="lead">${T('مسبحة إلكترونية بنقرة واحدة تعمل دون اتصال وتحفظ عدّك، ثم أنواع التسبيح والذكر: بعد الصلاة، وسبحان الله وبحمده، والباقيات الصالحات، والاستغفار، والصلاة على النبي ﷺ، والتهليل والحوقلة، كلٌّ بنصه من الأحاديث بلفظها وترقيمها وآيات التسبيح بخط المصحف.', 'A one-tap electronic tasbih that works offline and saves your count, then the kinds of glorification and remembrance: after prayer, Subhan Allah wa bihamdih, the lasting good deeds, seeking forgiveness, sending blessings on the Prophet ﷺ, tahlil and hawqala, each with its text from the hadiths verbatim and numbered, and the verses of glorification in the Mushaf script.')}</p>
      <div class="rs-stats"><span><b class="num">${n(D.nd)}</b> <span>${T('ذكراً', 'dhikrs')}</span></span><span><b class="num">${n(D.nh)}</b> <span>${T('حديثاً', 'hadiths')}</span></span><span><b class="num">${n(D.nay)}</b> <span>${T('آية', 'verses')}</span></span></div></section>
    ${rosary}
    <div class="rs-warn" role="note"><b>${T('تنبيه المنهج', 'Method note')}</b><p>${T('الأحاديث مقتطعة آلياً بلفظها وترقيمها من «صحيح البخاري» و«صحيح مسلم» المضمّنين في الموسوعة، إلا حديث التحصّن بسم الله فمن «جامع الترمذي» وقد قال فيه الترمذي: «حسن صحيح غريب». والآيات بنص مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه. أما الأعداد فكما وردت في الحديث، وما لم يرد فيه عدد فلا عدد له في المسبحة إلا ما تختاره أنت لتنظيم وردك. هذا الباب للعبادة والتدبّر وليس فتوى. ولفظ «لا حول ولا قوة إلا بالله» هو لفظ الصحيحين، وما يُزاد عليه في بعض الأذكار المتداولة («العلي العظيم») ليس في لفظ الصحيحين المنقول هنا؛ ولفظ التهليل المنقول هو لفظ الصحيحين دون زيادة «يحيي ويميت».', 'The hadiths are excerpted automatically, verbatim and with their numbers, from Sahih al-Bukhari and Sahih Muslim bundled in the Encyclopedia, except the hadith of seeking protection in the name of Allah, which is from Jami al-Tirmidhi, where al-Tirmidhi said: "hasan sahih gharib". The verses are in the Madina Mushaf text (King Fahd Complex, edition 18) and script. Counts are as the hadith reports them; where no count is reported, the beads carry none except what you choose to organise your own wird. This chapter is for worship and reflection and is not a fatwa. The wording of "there is no might nor power except with Allah" is that of the two Sahihs; what some circulating dhikrs add ("the Most High, the Magnificent") is not in the two Sahihs\' wording quoted here, and the tahlil quoted is the wording of the two Sahihs without the addition "He gives life and causes death".')}</p></div>
    ${cross.length ? `<div class="rs-links" role="group" aria-label="${T('ينظر أيضاً', 'See also')}"><b class="muted small">${T('ينظر أيضاً', 'See also')}</b> ${cross.map(c => `<a class="btn" href="#${c[0]}">${T(c[1], c[2])}</a>`).join('')}</div>` : ''}
    <input class="field tsb-find" type="search" placeholder="${T('ابحث في الأذكار', 'Search the dhikrs')}" aria-label="${T('ابحث في الأذكار', 'Search the dhikrs')}" autocomplete="off">
    <nav class="panel u-index" aria-label="${T('الفهرس', 'Index')}"><h2>${T('الفهرس', 'Index')}</h2><ol>${D.ch.map((c, i) => `<li><a href="#tasbih" data-tsbj="${c.id}"><span class="u-n">${n(i + 1)}</span>${T(c.t, c.te)}</a></li>`).join('')}</ol></nav>
    ${chHtml}
    <p class="muted small">${T('الأحاديث بلفظها وترقيمها من كتب الحديث المضمّنة، والآيات بخط مصحف المدينة؛ وترجمة المعنى الإنجليزية للتقريب وليست بديلاً عن النص العربي.', 'The hadiths are verbatim and numbered from the bundled hadith books and the verses are in the Madina Mushaf script; the English is a translation of the meaning for approximation and is no substitute for the Arabic text.')}</p>
  </div>`);
  /* ---- منطق المسبحة ---- */
  const C = 2 * Math.PI * 54, ring = $('#tsbRing'); ring.style.strokeDasharray = C;
  const paint = () => { const c = cur(), cnt = ex(c.key, st.counts), tg = c.target;
    $('#tsbText').textContent = c.ar; $('#tsbEn').textContent = enOn ? c.en : ''; $('#tsbEn').hidden = !enOn;
    const it = st.seq ? null : item(st.sel); $('#tsbBs').textContent = st.seq ? T(`الخطوة ${n(st.si + 1)} من ${n(SEQ.length)}`, `Step ${st.si + 1} of ${SEQ.length}`) : (it ? T(it.bs || '', it.be || '') : '');
    $('#tsbCnt').textContent = n(cnt); $('#tsbOf').textContent = tg ? T(`من ${n(tg)}`, `of ${tg}`) : T('بلا حدّ', 'no limit');
    ring.style.strokeDashoffset = tg ? C * (1 - Math.min(cnt / tg, 1)) : C;
    $$('.tsb-t').forEach(b => { const on = !st.seq && +b.dataset.t === st.target; b.setAttribute('aria-pressed', on); b.disabled = st.seq; });
    $('#tsbCustom').disabled = st.seq; $('#tsbSel').disabled = st.seq; $('#tsbSeq').setAttribute('aria-pressed', st.seq); $('#tsbVib').setAttribute('aria-pressed', st.vib);
    const r = ex(c.key, st.rounds), tot = ex(c.key, st.total);
    $('#tsbStat').textContent = T(`الدورات المكتملة: ${n(r)} · مجموع التسبيح بهذا الذكر: ${n(tot)}`, `Completed rounds: ${r} · total for this dhikr: ${tot}`); };
  const vib = p => { if (st.vib) { try { navigator.vibrate?.(p); } catch (e) {} } };
  const say = m => { $('#tsbMsg').textContent = m; };
  $('#tsbTap').onclick = () => { const c = cur(), k = c.key;
    st.counts[k] = ex(k, st.counts) + 1; st.total[k] = ex(k, st.total) + 1;
    if (c.target && st.counts[k] >= c.target) { st.counts[k] = 0; st.rounds[k] = ex(k, st.rounds) + 1; vib([30, 40, 30]);
      if (st.seq) { if (st.si < SEQ.length - 1) { st.si++; say(T('تمّت هذه الخطوة، انتقل إلى التي بعدها', 'Step complete, moving to the next')); } else { st.si = 0; say(T('تمّ ورد ما بعد الصلاة، تقبّل الله منك', 'The after-prayer sequence is complete. May Allah accept it from you')); } }
      else say(T('تمّت الدورة بحمد الله', 'Round complete, praise be to Allah')); }
    else { vib(12); say(''); }
    save(); paint(); };
  $('#tsbUndo').onclick = () => { const k = cur().key; if (ex(k, st.counts) > 0) { st.counts[k]--; st.total[k] = Math.max(0, ex(k, st.total) - 1); save(); say(''); paint(); } };
  let rt = 0; $('#tsbReset').onclick = e => { const b = e.currentTarget;
    if (!rt) { rt = setTimeout(() => { rt = 0; b.textContent = T('تصفير', 'Reset'); }, 3000); b.textContent = T('اضغط مرة أخرى للتأكيد', 'Press again to confirm'); return; }
    clearTimeout(rt); rt = 0; b.textContent = T('تصفير', 'Reset'); const k = cur().key; st.counts[k] = 0; if (st.seq) st.si = 0; save(); say(''); paint(); };
  $('#tsbVib').onclick = () => { st.vib = !st.vib; save(); paint(); if (st.vib) vib(20); };
  $('#tsbSeq').onclick = () => { st.seq = !st.seq; if (st.seq) st.si = 0; save(); say(''); paint(); };
  $('#tsbSel').onchange = e => { st.sel = e.target.value; const d = item(st.sel); if (d.n) st.target = d.n; else if (!st.target) st.target = 0; save(); say(''); paint(); };
  $$('.tsb-t').forEach(b => b.onclick = () => { st.target = +b.dataset.t; save(); say(''); paint(); });
  $('#tsbCustom').onchange = e => { const v = Math.max(1, Math.min(100000, parseInt(e.target.value, 10) || 0)); if (v) { st.target = v; e.target.value = ''; save(); paint(); } };
  $$('[data-use]').forEach(b => b.onclick = () => { st.seq = false; st.sel = b.dataset.use; const d = item(st.sel); if (d.n) st.target = d.n; $('#tsbSel').value = st.sel; save(); say(''); paint(); $('#tsbRosary').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  paint();
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-tsbj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#tsb-ch-' + a.dataset.tsbj)); });
  const f = $('.tsb-find');
  if (f) f.oninput = () => { const q = normAr(f.value);
    $$('.tsb-t2').forEach(t => { t.hidden = !!q && !normAr(t.textContent).includes(q); if (q && !t.hidden) { const c = t.closest('.tsb-ch'); if (c) c.open = true; } });
    $$('.tsb-ch').forEach(c => { c.hidden = !!q && ![...c.querySelectorAll('.tsb-t2')].some(t => !t.hidden); }); };
}
views.tasbih = tasbih;
/* ================= mushaf */
function mushaf() {
  let sort = 'n', dir = 1, filt = '';
  const draw = () => {
    const rows = Q.surahs.filter(s => !filt || s.type === filt).sort((a, b) => (a[sort] > b[sort] ? 1 : -1) * dir);
    $('#stbl').innerHTML = rows.map(s => `<tr class="clk" data-mps="${s.n}"><td>${n(s.n)}</td><td><b>${s.name}</b> <a class="chip" href="#s${s.n}">دراسة</a></td><td>${s.type}</td><td>${n(s.ayas)}</td><td>${n(s.words)}</td><td>${n(s.letters)}</td><td>${n(Q.ayat[s.first][5])}</td><td>${n(Q.ayat[s.first][6])}</td></tr>`).join('');
  };
  V(`<div class="stack"><div><div class="eyebrow">المصحف وفهرس السور</div><h1>السور المئة والأربع عشرة</h1><p class="lead">اضغط على السورة لقراءتها، وعلى أي كلمة لمعرفة جذرها ومعناها، وعلى رقم الآية لتفسيرها وحفظها ومشاركتها.</p></div>
  <div class="toolbar"><a class="btn pri" href="${ST.last != null ? `#pa${ST.last}` : '#p1'}"><svg><use href="#i-book"/></svg>${ST.last != null ? `أكمل القراءة في المصحف: ${esc(ref(ST.last))}` : 'اقرأ المصحف متصلاً من أوله'}</a>${ST.last != null ? '<a class="btn" href="#p1">من أول المصحف</a>' : ''}</div>
  <p class="muted small" style="margin:0">القراءة المتصلة على صفحات مصحف المدينة النبوية (٦٠٤ صفحات)، بخط مجمع الملك فهد ونصه. اضغط اسم السورة لقراءتها في المصحف، أو «دراسة» لعرض ألفاظها وتفسيرها آيةً آية.</p>
  <div class="toolbar"><div class="seg" id="tseg"><button aria-pressed="true" data-f="">الكل</button><button aria-pressed="false" data-f="مكية">المكية</button><button aria-pressed="false" data-f="مدنية">المدنية</button></div>
   <select id="juzSel" aria-label="الانتقال إلى جزء"><option value="">الانتقال إلى جزء…</option>${Array.from({length: 30}, (_, j) => `<option value="${j+1}">الجزء ${n(j+1)}</option>`).join('')}</select></div>
  <div class="tablebox"><table><thead><tr>${[['n','م'],['name','السورة'],['type','النزول'],['ayas','الآيات'],['words','الكلمات'],['letters','الحروف'],['juz','الجزء'],['page','الصفحة']].map(([k, l]) => `<th data-sort="${k}">${l}</th>`).join('')}</tr></thead><tbody id="stbl"></tbody></table></div></div>`);
  draw();
  $('#view thead').onclick = e => { const k = e.target.dataset.sort; if (!k || k === 'juz' || k === 'page') return; dir = sort === k ? -dir : 1; sort = k; draw(); };
  $('#stbl').onclick = e => { if (e.target.closest('a')) return; const r = e.target.closest('[data-mps]'); if (r) location.hash = 'ps' + r.dataset.mps; };
  $('#tseg').onclick = e => { const b = e.target.closest('button'); if (!b) return; filt = b.dataset.f; $('#tseg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); };
  $('#juzSel').onchange = e => { const j = +e.target.value; if (!j) return; const i = Q.ayat.findIndex(a => a[5] === j); location.hash = `pa${i}`; };
}
/* المصحف المتصل (صفحات مصحف المدينة): يُحمَّل عند أول فتح من mushaf.js */
function mpOpen(p, opt) {
  INTEGRITY['data/mushaf.txt'] = '183ddc3b7ae7fdc81416991f24f580cd'; // بصمة ملف المصحف المتصل: نص مجمع الملك فهد وصفحات مصحف المدينة
  if (window.mushafRead) return mushafRead(p, opt);
  if (!mpOpen.s) { V(`<p class="loading">جارٍ فتح المصحف…</p>`); mpOpen.s = document.createElement('script'); mpOpen.s.src = 'mushaf.js'; document.head.appendChild(mpOpen.s); }
  mpOpen.s.addEventListener('load', () => mushafRead(p, opt), { once: true });
  mpOpen.s.addEventListener('error', () => { mpOpen.s.remove(); mpOpen.s = null; V(`<p class="loading">تعذّر فتح المصحف، تحقق من الاتصال ثم أعد المحاولة.</p>`); }, { once: true });
}
/* وحدات تُحمَّل عند أول استعمال: study.js (اختبار الحفظ وبحث التفاسير) وrecite.js (التلاوة المتصلة) */
const XMODS = {};
function loadMod(src) { return XMODS[src] || (XMODS[src] = new Promise((ok, no) => { const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = () => { XMODS[src] = null; el.remove(); no(new Error('mod ' + src)); }; document.head.appendChild(el); })); }
function recitePlay(i, scope, opt) { return loadMod('recite.js').then(() => recStart(i, scope, opt)).catch(() => toast('تعذّر تحميل مشغّل التلاوة، تحقق من الاتصال')); }
function recite() { V('<p class="loading">جارٍ تجهيز التلاوة…</p>'); loadMod('recite.js').then(() => { if (curRoute === 'recite') reciteView(); }).catch(() => V('<p class="loading">تعذّر فتح التلاوة، تحقق من الاتصال ثم أعد المحاولة.</p>')); }
let readObs = null;
function surah(sn, focusA) {
  const s = Q.surahs[sn - 1]; if (!s) return mushaf();
  const ay = []; for (let i = s.first; i < s.first + s.ayas; i++) ay.push(i);
  const lc = new Map(); ay.forEach(i => { const a = Q.ayat[i]; for (let k = 0; k < a[3]; k++) { const l = W.w[a[2]+k][1]; if (W.lemmas[l][2] !== 'P') lc.set(l, (lc.get(l) || 0) + 1); } });
  const top = [...lc].sort((a, b) => b[1] - a[1]).slice(0, 12);
  const bas = sn !== 1 && sn !== 9 ? `<div class="ayah basmala">بِسۡمِ ٱللَّهِ ٱلرَّحۡمَٰنِ ٱلرَّحِيمِ</div>` : '';
  V(`<div class="stack"><div><div class="eyebrow">سورة رقم ${n(sn)} · ${s.type}</div><h1>سورة ${s.name}</h1>
    <div class="pill-row" style="margin-top:8px"><span class="chip">${n(s.ayas)} آية</span><span class="chip">${n(s.words)} كلمة</span><span class="chip">${n(s.letters)} حرف</span><span class="chip">${n(lc.size)} لفظاً مختلفاً</span><span class="chip">الجزء ${n(Q.ayat[s.first][5])} · الصفحة ${n(Q.ayat[s.first][6])}</span></div>
    <div class="toolbar" style="margin-top:10px">${sn > 1 ? `<a class="btn" href="#s${sn-1}">→ ${Q.surahs[sn-2].name}</a>` : ''}${sn < 114 ? `<a class="btn" href="#s${sn+1}">${Q.surahs[sn].name} ←</a>` : ''}
    <a class="btn pri" href="#ps${sn}"><svg><use href="#i-book"/></svg>اقرأها في المصحف</a><a class="btn" href="#hifz" data-hifz="${sn}"><svg><use href="#i-mic"/></svg>احفظ هذه السورة</a>${IS_PWA ? `<button class="btn" id="playSurah"><svg><use href="#i-play"/></svg>استمع</button>` : ''}</div></div>
    <section class="panel"><h3>أكثر ألفاظ السورة وروداً</h3><div class="pill-row" style="margin-top:8px">${top.map(([l, c]) => `<a class="chip acc" data-lem="${l}">${esc(W.lemmas[l][0])} · ${n(c)}</a>`).join('')}</div></section>
    <section class="panel" id="reader"><p class="muted small" style="margin:0 0 6px">اضغط أي كلمة لمعرفة جذرها ووزنها ومواضعها، أو رقم الآية لعرض تفسيرها.</p>${bas}
    ${ay.map(i => `<div class="occ" id="ay${i}" data-i="${i}">${ayahHTML(i)}</div>`).join('')}</section></div>`);
  if (focusA) { const el = $('#ay' + (s.first + focusA - 1)); if (el) { el.scrollIntoView({ block: 'center' }); el.style.background = 'var(--accent-soft)'; } }
  else window.scrollTo(0, 0);
  if (readObs) readObs.disconnect();
  readObs = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { ST.last = +e.target.dataset.i; logRead(ST.last); clearTimeout(surah.t); surah.t = setTimeout(save, 800); } }, { rootMargin: '-40% 0px -55% 0px' });
  $$('#reader .occ').forEach(el => readObs.observe(el));
  const pb = $('#playSurah'); if (pb) pb.onclick = () => recitePlay(s.first, 'surah');
}

/* ================= audio (PWA build only: the hosted frame does not allow outside media) */
let audio = null;
function audioUrl(i) { const a = Q.ayat[i]; return `https://everyayah.com/data/Alafasy_128kbps/${String(a[0]).padStart(3,'0')}${String(a[1]).padStart(3,'0')}.mp3`; }
function playFrom(i, end, btn) {
  if (audio) { audio.pause(); audio = null; if (btn) btn.innerHTML = '<svg><use href="#i-play"/></svg>استمع'; return; }
  audio = new Audio(); let cur = i;
  const go = () => { audio.src = audioUrl(cur); audio.play().catch(() => toast('تعذّر تشغيل التلاوة، تحقق من الاتصال')); $$('.occ').forEach(e => e.style.background = ''); const el = $('#ay' + cur); if (el) { el.style.background = 'var(--accent-soft)'; el.scrollIntoView({ block: 'center', behavior: 'smooth' }); } };
  audio.onended = () => { if (cur < end) { cur++; go(); } else { audio = null; if (btn) btn.innerHTML = '<svg><use href="#i-play"/></svg>استمع'; } };
  if (btn) btn.innerHTML = '<svg><use href="#i-play"/></svg>إيقاف';
  go();
}

/* ================= words explorer (from v1) */
function words() {
  let mode = 'roots', q = '';
  const draw = () => {
    const nq = norm(q); let rows;
    if (mode === 'roots') rows = W.roots.map((r, i) => ({ k: `root${i}`, t: `<b>${rootFmt(r[0])}</b> <span class="muted">· ${n(new Set(wordsByRoot.get(i).map(w => W.w[w][1])).size)} لمّة</span>`, c: r[1], s: norm(r[0]) }));
    else if (mode === 'lemmas') rows = W.lemmas.map((l, i) => ({ k: `lem${i}`, t: `<b style="font-family:var(--f-quran);font-size:1.2rem">${esc(l[0])}</b> <span class="muted">· ${l[2]==='V'?'فعل':l[2]==='N'?'اسم':'حرف'} · ${rootFmt(l[1])}</span>`, c: l[3], s: norm(l[0]) }));
    else rows = [...uniqForms].map(([f, c]) => ({ k: '', f, t: `<b style="font-family:var(--f-quran);font-size:1.2rem">${esc(f)}</b>`, c, s: norm(f) }));
    if (nq) rows = rows.filter(r => r.s.includes(nq.replace(/\s/g, '')));
    rows.sort((a, b) => b.c - a.c);
    $('#wcount').textContent = `${n(rows.length)} نتيجة`;
    const lim = +($('#wlist').dataset.lim || 300);
    $('#wlist').innerHTML = rows.slice(0, lim).map(r => `<div class="row" ${r.k ? `data-go="${r.k}"` : `data-form="${esc(r.f)}"`}><span class="t">${r.t}</span><span class="n">${n(r.c)}</span></div>`).join('') + (rows.length > lim ? `<button class="btn more" id="wmore">عرض المزيد (${n(rows.length - lim)})</button>` : '');
    const mb = $('#wmore'); if (mb) mb.onclick = () => { $('#wlist').dataset.lim = lim + 500; draw(); };
  };
  V(`<div class="stack"><div><div class="eyebrow">المعجم المفهرس</div><h1>الألفاظ والجذور</h1><p class="lead">${n(W.roots.length)} جذراً و${n(W.lemmas.length)} لمّة و${n(uniqForms.size)} صيغة مختلفة. اختر الجذر أو اللفظ لعرض عدد وروده وتوزيعه على السور وجميع مواضعه.</p></div>
  <div class="toolbar"><div class="seg" id="wseg"><button aria-pressed="true" data-m="roots">الجذور</button><button aria-pressed="false" data-m="lemmas">الألفاظ</button><button aria-pressed="false" data-m="forms">الصيغ كما رُسمت</button></div>
  <input id="wq" type="search" placeholder="اكتب جذراً أو لفظاً، مثل: رحم أو كتاب"><span class="muted" id="wcount"></span></div>
  <section class="panel"><div class="list" id="wlist"></div></section></div>`);
  $('#wseg').onclick = e => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.m; $('#wlist').dataset.lim = 300; $('#wseg').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); draw(); };
  $('#wq').oninput = e => { q = e.target.value; $('#wlist').dataset.lim = 300; draw(); };
  $('#wlist').onclick = e => { const r = e.target.closest('.row'); if (!r) return; if (r.dataset.go) location.hash = r.dataset.go; else formView(r.dataset.form); };
  draw();
}
function distBar(ws) {
  const c = new Array(115).fill(0); ws.forEach(w => c[surahOf[w]]++); const m = Math.max(...c);
  return `<div class="dist" aria-label="التوزيع على السور">${c.slice(1).map((v, i) => `<i title="${Q.surahs[i].name}: ${n(v)}" style="height:${(v/m*100)}%"></i>`).join('')}</div><div class="muted" style="display:flex;justify-content:space-between;font-size:.75rem"><span>الفاتحة</span><span>الناس</span></div>`;
}
function occList(ws, title, sub, extra = '') {
  const ay = [...new Set(ws.map(w => W.a[w]))], hl = new Set(ws);
  const bySurah = new Map(); ws.forEach(w => bySurah.set(surahOf[w], (bySurah.get(surahOf[w]) || 0) + 1));
  const forms = new Map(); ws.forEach(w => { const f = strip(W.w[w][0]); forms.set(f, (forms.get(f) || 0) + 1); });
  V(`<div class="stack"><div><a class="btn" href="#words">→ المعجم المفهرس</a></div>
  <div><div class="eyebrow">${sub}</div><h1 style="font-family:var(--f-quran);font-weight:400;font-size:2.2rem">${title}</h1>
  <div class="pill-row" style="margin-top:8px"><span class="chip acc">ورد ${n(ws.length)} مرة</span><span class="chip">في ${n(ay.length)} آية</span><span class="chip">في ${n(bySurah.size)} سورة</span></div></div>
  ${extra}
  <section class="panel stack"><h3>التوزيع على السور</h3>${distBar(ws)}
   <div class="pill-row">${[...bySurah].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([s, c]) => `<a class="chip" href="#s${s}">${Q.surahs[s-1].name}: ${n(c)}</a>`).join('')}</div></section>
  <section class="panel stack"><h3>الصيغ الواردة (${n(forms.size)})</h3><div class="pill-row">${[...forms].sort((a, b) => b[1] - a[1]).map(([f, c]) => `<span class="chip" style="font-family:var(--f-quran);font-size:1rem">${esc(f)} · ${n(c)}</span>`).join('')}</div></section>
  <section class="panel"><h3>المواضع</h3><div id="occ"></div></section></div>`);
  renderOcc($('#occ'), ay, hl);
}
function renderOcc(el, ay, hl, step = 100, extra) {
  let shown = 0;
  const more = () => { const part = ay.slice(shown, shown + step); shown += part.length;
    el.querySelector('.more')?.remove();
    el.insertAdjacentHTML('beforeend', part.map(i => `<div class="occ"><div class="ref">${refLink(i)}<span>· الجزء ${n(Q.ayat[i][5])} · الصفحة ${n(Q.ayat[i][6])}</span></div>${ayahHTML(i, hl)}${extra ? extra(i) : ''}</div>`).join('') + (shown < ay.length ? `<button class="btn more">عرض المزيد (${n(ay.length - shown)})</button>` : ''));
    el.querySelector('.more')?.addEventListener('click', more); };
  more();
}
function rootView(ri) { const r = W.roots[ri]; if (!r) return words();
  const ws = wordsByRoot.get(ri); const lem = new Map(); ws.forEach(w => lem.set(W.w[w][1], (lem.get(W.w[w][1]) || 0) + 1));
  occList(ws, rootFmt(r[0]), 'الجذر', `<section class="panel stack"><h3>الألفاظ المشتقة من الجذر (${n(lem.size)})</h3><div class="list">${[...lem].sort((a, b) => b[1] - a[1]).map(([l, c]) => `<div class="row" data-lem="${l}"><span class="t"><b style="font-family:var(--f-quran);font-size:1.15rem">${esc(W.lemmas[l][0])}</b> <span class="muted">· ${W.lemmas[l][2]==='V'?'فعل':W.lemmas[l][2]==='N'?'اسم':'حرف'}</span></span><span class="n">${n(c)}</span></div>`).join('')}</div></section>`); }
function lemmaView(li) { const l = W.lemmas[li]; if (!l) return words();
  const ws = wordsByLemma.get(li); const ri = W.roots.findIndex(r => r[0] === l[1]);
  occList(ws, esc(l[0]), `لفظ (${l[2]==='V'?'فعل':l[2]==='N'?'اسم':'حرف'})`, ri >= 0 ? `<div class="toolbar"><a class="btn" href="#root${ri}">الجذر: ${rootFmt(l[1])} · ${n(W.roots[ri][1])} مرة</a></div>` : ''); }
function formView(f) { const ws = []; W.w.forEach((w, i) => { if (strip(w[0]) === f) ws.push(i); }); occList(ws, esc(f), 'صيغة كما رُسمت في المصحف'); }

/* ================= topics (from v1) */
function topics() {
  const tot = T.reduce((s, c) => s + c.items.length, 0);
  V(`<div class="stack"><div><div class="eyebrow">الموسوعة الموضوعية</div><h1>كل ما ذُكر في القرآن، مبوّباً</h1><p class="lead">${n(T.length)} فهرساً و${n(tot)} مدخلاً، لكل مدخل عدد مرات وروده ومواضعه ونصوص آياته، مع مصادره من أمهات الكتب.</p></div>
  <div class="grid cats">${T.map(c => `<a class="cat" href="#t-${c.id}"><span class="eyebrow">${n(c.items.length)} مدخلاً</span><h3>${c.title}</h3><p>${esc(c.intro)}</p></a>`).join('')}</div></div>`);
}
function topic(id, openName) {
  const c = T.find(x => x.id === id); if (!c) return topics();
  let html = '', g = null;
  c.items.forEach((it, k) => {
    if (it.g && it.g !== g && !it.g.startsWith('القوم:')) { g = it.g; html += `<div class="grp">${esc(g)}</div>`; }
    const meta = [it.c ? `<span class="chip acc">${n(it.c)} مرة</span>` : '', it.a ? `<span class="chip">${n(it.a.length)} آية</span>` : '', it.ra && !it.c ? `<span class="chip gold">${n(it.ra)} آية في ${n(it.r.length)} ${plural(it.r.length,'موضع','مواضع','موضعاً')}</span>` : it.ra ? `<span class="chip gold">${n(it.r.length)} مقطع</span>` : ''].join('');
    html += `<details class="item" data-k="${k}"><summary><span class="t">${esc(it.n)}</span><span class="meta">${meta}</span></summary><div class="body"></div></details>`;
  });
  V(`<div class="stack"><div><a class="btn" href="#topics">→ الموسوعة الموضوعية</a></div>
  <div><div class="eyebrow">${n(c.items.length)} مدخلاً</div><h1>${c.title}</h1><p class="lead">${esc(c.intro)}</p></div>
  <section class="panel" id="tpanel">${html}<div class="src" style="margin-top:14px"><b>طريقة العدّ:</b> ${esc(c.method)}<br><b>المصادر:</b> ${esc(c.src)}${c.notes ? `<br><b>ملحوظة:</b> ${esc(c.notes)}` : ''}</div></section></div>`);
  $('#tpanel').addEventListener('toggle', e => { const d = e.target; if (!d.open || d.dataset.done) return; d.dataset.done = 1;
    const it = c.items[+d.dataset.k], body = d.querySelector('.body');
    let h = ''; if (it.d) h += `<p style="margin:8px 0">${esc(it.d)}</p>`;
    if (it.g && it.g.startsWith('القوم:')) h += `<p class="muted" style="margin:4px 0">${esc(it.g)}</p>`;
    if (it.note) h += `<div class="note">${esc(it.note)}</div>`;
    body.innerHTML = h + (id === 'qasas' && it.r ? '<div class="qx"></div>' : '') + '<div class="occs"></div>'; const box = body.querySelector('.occs');
    if (id === 'qasas' && it.r) qasasBlock(it, body.querySelector('.qx'));
    if (it.w || (!it.r && it.a)) { const hl = new Set(it.w || []);
      if (it.w) box.insertAdjacentHTML('beforeend', `<div style="margin:8px 0">${distBar(it.w)}</div>`);
      box.insertAdjacentHTML('beforeend', `<h3 style="margin-top:10px">مواضع الورود</h3><div class="o1"></div>`); renderOcc(box.querySelector('.o1'), it.a, hl, 40); }
    if (it.r) { box.insertAdjacentHTML('beforeend', `<h3 style="margin-top:14px">${id === 'qasas' ? 'نص القصة في مواضعها من القرآن' : it.w || it.a ? 'المواضع التفصيلية' : 'المواضع'}</h3>` + it.r.map(([s, e], j) => `<div class="passage"><div class="ref"><a data-ayah="${s}">${esc(ref(s))}${e > s ? ' – ' + n(Q.ayat[e][1]) : ''}</a><span>· ${n(e-s+1)} ${plural(e-s+1,'آية','آيات','آية')}</span></div><div class="pbody"></div></div>`).join(''));
      box.querySelectorAll('.passage').forEach((p, j) => { const [s, e] = it.r[j]; const pb = p.querySelector('.pbody');
        const fill = lim => { let h = ''; for (let i = s; i <= Math.min(e, s + lim - 1); i++) h += ayahHTML(i, null);
          if (e - s + 1 > lim) h += `<button class="btn" data-all>عرض بقية المقطع (${n(e-s+1-lim)} آية)</button>`; pb.innerHTML = h; pb.querySelector('[data-all]')?.addEventListener('click', () => fill(1e4)); };
        fill(it.r.length > 6 ? 2 : 6); }); }
  }, true);
  if (openName) { const k = c.items.findIndex(x => x.n === openName); const d = k >= 0 && $(`#tpanel details[data-k="${k}"]`); if (d) { d.open = true; setTimeout(() => d.scrollIntoView({ block: 'start' }), 50); } }
}

/* ================= القصص القرآني الموسّع: ملخص مجمّع من كل المواضع بآياته، ونقول بحروفها من أمهات التفاسير، والعبر وتطبيقها في واقعنا */
let QX = null;
const qasasData = () => QX || (QX = gz('data/qasas.txt').catch(e => { QX = null; throw e; }));
const QBOOK = { ibnkathir: ['تفسير ابن كثير', 'تفسير القرآن العظيم، لابن كثير (ت ٧٧٤هـ)'], tabari: ['تفسير الطبري', 'جامع البيان عن تأويل آي القرآن، لابن جرير الطبري (ت ٣١٠هـ)'], qurtubi: ['تفسير القرطبي', 'الجامع لأحكام القرآن، لأبي عبد الله القرطبي (ت ٦٧١هـ)'] };
const rngRef = ([s, e]) => `<a data-ayah="${s}">${esc(ref(s))}${e > s ? '–' + n(Q.ayat[e][1]) : ''}</a>`;
async function qasasBlock(it, el) {
  if (!el) return; el.innerHTML = '<p class="muted small">جارٍ تحميل القصة…</p>';
  let d; try { d = (await qasasData())[it.n]; } catch (e) { el.innerHTML = '<p class="muted small">تعذّر تحميل ملخص القصة. تحقق من الاتصال ثم أعد فتح القصة.</p>'; return; }
  if (!d) { el.innerHTML = ''; return; }
  const yt = 'https://www.youtube.com/results?search_query=' + encodeURIComponent('قصة ' + it.n.replace(/[()]/g, ' ') + ' قصص القرآن');
  el.innerHTML = `<div class="qstory">
    <section class="qs-sum"><h3>القصة في سطور</h3><p class="muted small">مجمّعة من كل مواضعها في القرآن، وكل نقطة موثّقة بآياتها. اضغط رقم الآية لقراءتها وتفسيرها.</p>
      <ol class="qs-steps">${d.s.map(([t, r]) => `<li><span>${esc(t)}</span> <span class="qs-ref">${rngRef(r)}</span></li>`).join('')}</ol></section>
    <section class="qs-books"><h3>من أمهات الكتب</h3><p class="muted small">نصوص منقولة بحروفها من كتب التفسير المضمّنة في المنصة، عند آيات القصة.</p>
      ${d.q.map(([k, i, t]) => `<figure class="qs-quote"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(t).replace(/\n/g, '<br>')}</blockquote><figcaption><b>${esc(QBOOK[k][0])}</b> <span class="muted">${esc(QBOOK[k][1])}</span><span class="qs-at">عند ${refLink(i)} · <a data-ayah="${i}">اقرأ التفسير كاملاً</a></span></figcaption></figure>`).join('')}
      <p class="small muted">للتوسع في القصة: ${esc(d.b)}.</p></section>
    <section class="qs-lessons"><h3>العبر والدروس</h3><div class="qs-grid">${d.l.map(([a, b]) => `<div class="qs-lesson"><b>${esc(a)}</b><p><span class="qs-now">في واقعنا اليوم:</span> ${esc(b)}</p></div>`).join('')}</div></section>
    <a class="btn qs-video" href="${yt}" target="_blank" rel="noopener noreferrer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg><span>شاهد القصة مرئية</span><span class="small muted">بحث في يوتيوب</span></a>
  </div>`;
}

/* ================= smart (meaning) search: BM25 over the ayah + التفسير الميسر, with root expansion and a concept thesaurus */
const THES = {
  'الوالدين':['والد','والدين','ابوين','احسانا','بر'],'الام':['ام','والده','امه'],'الاب':['اب','ابيه','والد'],'الزواج':['نكاح','زوج','ازواج'],'الطلاق':['طلاق','عده'],'الاولاد':['ولد','اولاد','بنين','ذريه'],
  'المال':['مال','اموال','انفاق','كنز'],'الرزق':['رزق','رزقا'],'الموت':['موت','توفي','اجل','الموت'],'التوبه':['توبه','توب','استغفار','مغفره'],'الدعاء':['دعا','ادعو','دعوه'],
  'الكذب':['كذب','افك','زور'],'الصدق':['صدق','صادقين'],'العدل':['عدل','قسط','ميزان'],'الظلم':['ظلم','بغي'],'الحسد':['حسد'],'الغضب':['غيظ','غضب'],'الخوف':['خوف','خشيه','رهب'],
  'القلق':['حزن','خوف','ضيق','طمانينه'],'الحزن':['حزن','ضيق','تحزن'],'السعاده':['فرح','طمانينه','طيبه','بشري'],'الطمانينه':['طمانينه','سكينه','تطمئن'],'البيئه':['ارض','فساد','ماء','زرع'],
  'الفضاء':['سماء','نجوم','كواكب','افلاك'],'الكون':['سماوات','ارض','خلق','نجوم'],'المرض':['مرض','ضر','شفاء','سقيم'],'الشفاء':['شفاء','يشفين'],'الجار':['جار'],'اليتيم':['يتيم','يتامي'],
  'الفقير':['فقير','مسكين','فقراء'],'الفقر':['فقر','فقراء','مسكين'],'الربا':['ربا'],'الخمر':['خمر','ميسر'],'السرقه':['سرق','سارق'],'الحجاب':['جلابيب','خمرهن','زينتهن','يغضضن'],
  'الصيام':['صيام','صوم','رمضان'],'الصلاه':['صلاه','اقيموا','ركوع','سجود'],'الحج':['حج','عمره','البيت'],'الزكاه':['زكاه','صدقه','صدقات'],'الجنه':['جنه','جنات','فردوس','نعيم'],
  'النار':['نار','جحيم','جهنم','سعير'],'العلم':['علم','عقل','تفكر','حكمه'],'التفكر':['تفكر','تدبر','يعقلون','الباب'],'الحرب':['قتال','حرب'],'السلام':['سلم','صلح','سلام'],
  'الامانه':['امانه','امانات','عهد'],'الوقت':['عصر','دهر','ليل','نهار'],'الاسراف':['اسراف','تبذير','مسرفين'],'التواضع':['تواضع','مرحا','تصعر','هونا'],'الكبر':['كبر','استكبار','متكبر'],
  'الشكر':['شكر','شاكرين'],'الصبر':['صبر','صابرين'],'التوكل':['توكل','وكيل'],'الرحمه':['رحمه','رحيم','رحمن'],'المغفره':['مغفره','غفور','غفر'],'الاخلاق':['خلق','احسان','معروف'],
  'الغيبه':['غيبه','يغتب','تجسسوا'],'الكلام':['قول','قولا','لسان'],'الهدايه':['هدي','هدايه','يهدي'],'الحريه':['اكراه','عتق','رقبه'],'المراه':['نساء','امراه','مومنات'],'الطفل':['طفل','رضاع','مولود'],
  'الماء':['ماء','مطر','انهار','عيون'],'الشمس':['شمس','ضحي'],'القمر':['قمر','اهله'],'المطر':['مطر','غيث','ودق'],'الجبال':['جبال','رواسي'],'البحر':['بحر','بحار','يم'],
  'الصداقه':['خليل','اخلاء','صاحب','ولي'],'الاخوه':['اخوه','اخ','اخوانا'],'العمل':['عمل','سعي','كسب'],'التجاره':['تجاره','بيع','شراء'],'الدين':['دين','تداينتم','قرض'],
};
const SUF = ['تموه','يهما','يهم','يها','هما','كما','يه','هم','هن','كم','نا','ها','ون','ين','ات','ان','وا','ه','ي'];
const suf = t => { for (const x of SUF) if (t.endsWith(x) && t.length - x.length >= 3) return t.slice(0, -x.length); return t; };
const pre = t => { const m = t.match(/^(?:[وف]?[بكل]?ال|[وف]?لل)/); return m && t.length - m[0].length >= 2 ? t.slice(m[0].length) : t; };
function stems(t) { // candidate stems: Arabic prefixes are ambiguous (والدين = و+الدين or الوالدين), so keep every reading
  t = norm(t).replace(/[^ء-ي]/g, ''); const c = new Set([suf(pre(t)), suf(t)]);
  if (t.length > 4 && /^[وف]/.test(t)) c.add(suf(pre(t.slice(1))));
  return [...c].filter(x => x.length > 1);
}
const stem = t => stems(t)[0] || '';
const STOP = new Set(['من','في','علي','الي','عن','ما','لا','ان','او','ثم','قد','هو','هي','هم','الذي','الذين','التي','كان','كل','ذلك','هذا','هذه','لم','لن','اذا','اذ','بل','حتي','مع','الا','عند','يا','ايها','انه','انهم','قال','قالوا','لهم','له','لكم','به','بها','وما','ولا','فيه','فيها','ومن','منه','منهم','الله']);
const tokens = s => norm(s).split(/[^ء-ي]+/).filter(w => w.length > 1 && !STOP.has(w)).flatMap(stems);
let SIDX = null;
async function buildSearchIndex() {
  if (SIDX) return SIDX;
  const mu = await muyassarAll();
  const inv = new Map(), len = new Float32Array(Q.ayat.length), lemmaRoots = new Map();
  Q.ayat.forEach((a, i) => {
    const tf = new Map();
    for (const t of tokens(a[4])) tf.set(t, (tf.get(t) || 0) + 2);
    for (const t of tokens((mu[a[0]] || {})[a[1]] || '')) tf.set(t, (tf.get(t) || 0) + 1);
    let L = 0; for (const [t, f] of tf) { L += f; (inv.get(t) || inv.set(t, []).get(t)).push(i, f); }
    len[i] = L;
  });
  W.lemmas.forEach(l => { if (!l[1]) return; const ri = rootByKey.get(norm(l[1])); const k = stem(l[0]); if (ri != null && k.length > 1) (lemmaRoots.get(k) || lemmaRoots.set(k, new Set()).get(k)).add(ri); });
  const avg = len.reduce((s, x) => s + x, 0) / len.length;
  const rootAyat = new Map(); wordsByRoot.forEach((ws, ri) => rootAyat.set(ri, new Set(ws.map(w => W.a[w]))));
  SIDX = { inv, len, avg, mu, lemmaRoots, rootAyat };
  return SIDX;
}
async function smartSearch(q, limit = 40) {
  const X = await buildSearchIndex(); const N = Q.ayat.length;
  const qn = norm(q).replace(/[^ء-ي ]/g, ' ');
  let terms = tokens(qn); const concepts = [];
  for (const w of qn.split(/\s+/)) { const k = w.startsWith('ال') ? w : 'ال' + w; const th = THES[k] || THES[w]; if (th) { concepts.push(k); terms.push(...th.flatMap(stems)); } }
  terms = [...new Set(terms)].filter(Boolean);
  const score = new Float64Array(N), hitT = new Map();
  for (const t of terms) { const p = X.inv.get(t); if (!p) continue; const df = p.length / 2; const idf = Math.log(1 + (N - df + .5) / (df + .5));
    for (let j = 0; j < p.length; j += 2) { const i = p[j], f = p[j+1]; score[i] += idf * (f * 2.2) / (f + 1.2 * (.25 + .75 * X.len[i] / X.avg)); (hitT.get(i) || hitT.set(i, new Set()).get(i)).add(t); } }
  const roots = new Set();
  for (const t of tokens(qn)) { const ri = rootByKey.get(t); if (ri != null) roots.add(ri); const s = X.lemmaRoots.get(t); if (s) s.forEach(r => roots.add(r)); }
  for (const ri of roots) { const set = X.rootAyat.get(ri); if (!set || set.size > 2500) continue; const idf = Math.log(1 + N / set.size); for (const i of set) score[i] += 0.9 * idf; }
  const ids = []; for (let i = 0; i < N; i++) if (score[i] > 0) ids.push(i);
  ids.sort((a, b) => score[b] - score[a]);
  return { ids: ids.slice(0, limit), total: ids.length, score, terms, roots: [...roots], concepts, hitT, mu: X.mu };
}
function snippet(text, terms) {
  const parts = text.split(/(\s+)/); const tset = new Set(terms);
  return parts.map(p => (p.trim() && stems(p).some(x => tset.has(x))) ? `<b>${esc(p)}</b>` : esc(p)).join('');
}
function search(q0) {
  const q = typeof q0 === 'string' ? q0 : ($('#qinput').value || '');
  const EX = ['الصبر على البلاء','بر الوالدين','آداب الكلام مع الناس','خلق السماوات والأرض','الرزق والتوكل','التوبة والمغفرة','حقوق اليتيم'];
  V(`<div class="stack"><div><div class="eyebrow">البحث بالمعنى</div><h1>ابحث بالفكرة، لا بالحرف فقط</h1><p class="lead">اكتب ما تريد بلغتك المعتادة. يبحث «مشكاة» في نص الآيات وفي معانيها من التفسير الميسر، ويوسّع بحثك بالجذور القرآنية والمترادفات، ثم يرتب الآيات بالأقرب إلى سؤالك. يعمل دون إنترنت.</p></div>
  <form class="toolbar" id="sform"><input id="sq" type="search" value="${esc(q)}" placeholder="مثال: الصبر على البلاء"><div class="seg" id="smode"><button type="button" aria-pressed="true" data-m="meaning">بالمعنى</button><button type="button" aria-pressed="false" data-m="exact">بالنص الحرفي</button><button type="button" aria-pressed="false" data-m="tafsir">الآيات والتفاسير</button></div><button class="btn pri">بحث</button></form>
  <div class="suggest">${EX.map(x => `<button type="button" data-q="${x}">${x}</button>`).join('')}</div>
  <div id="sres"></div></div>`);
  let mode = 'meaning';
  $('#smode').onclick = e => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.m; $('#smode').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); run(); };
  $('#sform').onsubmit = e => { e.preventDefault(); run(); };
  $('.suggest').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#sq').value = b.dataset.q; run(); };
  const run = async () => {
    const raw = $('#sq').value.trim(); if (!raw) { $('#sres').innerHTML = ''; return; }
    if (!ARX.test(raw) && I18N.mean) return meanSearch(raw);
    if (mode === 'exact') return exactSearch(raw);
    if (mode === 'tafsir') { $('#sres').innerHTML = '<p class="loading">جارٍ تجهيز فهرس البحث (مرة واحدة فقط)…</p>'; try { await loadMod('study.js'); await tafsirSearch(raw, $('#sres')); } catch (e) { $('#sres').innerHTML = '<p class="muted">تعذّر تحميل أداة البحث، تحقق من الاتصال ثم أعد المحاولة.</p>'; } return; }
    $('#sres').innerHTML = '<p class="loading">جارٍ تجهيز فهرس المعاني (مرة واحدة فقط)…</p>';
    const r = await smartSearch(raw, 60);
    const top = r.ids.length ? r.score[r.ids[0]] : 1;
    $('#sres').innerHTML = `<div class="stack"><section class="panel stack tight"><div class="pill-row"><span class="chip acc">${n(r.total)} آية ذات صلة</span>${r.concepts.map(c => `<span class="chip gold">مفهوم: ${esc(c)}</span>`).join('')}${r.roots.slice(0, 8).map(ri => `<a class="chip" href="#root${ri}">الجذر ${rootFmt(W.roots[ri][0])}</a>`).join('')}</div>
      <p class="muted small" style="margin:0">مرتبة بالأقرب. يظهر تحت كل آية معناها من التفسير الميسر، والكلمات التي طابقت بحثك مظللة.</p></section>
      <section class="panel"><div id="shits"></div></section>
      ${true ? `<section class="panel"><div class="toolbar"><span>${IS_PWA ? 'أتريد الآيات مع أقوال المفسرين والمداخل الموضوعية معاً؟' : 'أتريد جواباً مركّزاً مع الأدلة؟'}</span><a class="btn pri" href="#ask" id="toAsk"><svg><use href="#i-spark"/></svg>اسأل مشكاة عن «${esc(raw)}»</a></div></section>` : ''}</div>`;
    const ta = $('#toAsk'); if (ta) ta.onclick = () => { pendingAsk = raw; };
    if (!r.ids.length) { $('#shits').innerHTML = '<p class="muted">لم أجد آيات قريبة. جرّب كلمة أخرى قريبة من المعنى.</p>'; return; }
    renderOcc($('#shits'), r.ids, null, 20, i => `<p class="snip">${snippet((r.mu[Q.ayat[i][0]] || {})[Q.ayat[i][1]] || '', r.terms)}</p><div class="why"><span class="chip">درجة القرب ${n(Math.max(1, Math.round(r.score[i] / top * 100)))}٪</span></div>`);
  };
  const meanSearch = raw => { // بحث بلغة الزائر في ترجمة المعاني المعتمدة المضمّنة
    const STOP = new Set(['the','and','for','that','with','from','this','are','was','were','who','what','which','about','into','have','has','not','but','his','her','they','them','you','your','our','their','its','how','why','when','verses','verse','quran']);
    const ws = raw.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter(w => w.length > 2 && !STOP.has(w)).map(w => w.length > 5 ? w.slice(0, w.length - 2) : w);
    if (!ws.length) { $('#sres').innerHTML = ''; return; }
    const sc = new Map(); I18N.mean.forEach((t, i) => { const lt = ' ' + t.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '') + ' '; let k = 0; for (const w of ws) if (lt.includes(w)) k += lt.includes(' ' + w) ? 2 : 1; if (k) sc.set(i, k + ws.filter(w => lt.includes(w)).length * 3); });
    const ids = [...sc.keys()].sort((a, b) => sc.get(b) - sc.get(a)), top = ids.length ? sc.get(ids[0]) : 1;
    $('#sres').innerHTML = `<div class="stack"><section class="panel stack tight"><div class="pill-row"><span class="chip acc">${n(ids.length)} آية ذات صلة</span></div><p class="muted small" style="margin:0">بحث في ترجمة معاني القرآن المعتمدة بلغتك، مرتّبة بالأقرب. ويمكنك البحث بالعربية أيضاً.</p></section><section class="panel"><div id="shits"></div></section></div>`;
    if (!ids.length) { $('#shits').innerHTML = '<p class="muted">لم أجد آيات قريبة. جرّب كلمة أخرى قريبة من المعنى.</p>'; return; }
    renderOcc($('#shits'), ids.slice(0, 200), null, 20, i => `<div class="why"><span class="chip">درجة القرب ${n(Math.max(1, Math.round(sc.get(i) / top * 100)))}٪</span></div>`);
  };
  const exactSearch = raw => {
    const nq = norm(raw); const rx = new RegExp(nq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g');
    const hits = []; let cnt = 0; Q.ayat.forEach((a, i) => { const m = a[4].match(rx); if (m) { hits.push(i); cnt += m.length; } });
    const nr = nq.replace(/\s/g, ''); const roots = W.roots.map((r, i) => [i, r]).filter(([i, r]) => norm(r[0]) === nr);
    const lems = W.lemmas.map((l, i) => [i, l]).filter(([i, l]) => norm(l[0]) === nr).sort((a, b) => b[1][3] - a[1][3]);
    const bySurah = new Set(hits.map(i => Q.ayat[i][0]));
    $('#sres').innerHTML = `<div class="stack">${roots.length || lems.length ? `<section class="panel"><h3>في المعجم</h3><div class="pill-row" style="margin-top:8px">${roots.map(([i, r]) => `<a class="chip acc" href="#root${i}">الجذر ${rootFmt(r[0])} · ${n(r[1])} مرة</a>`).join('')}${lems.map(([i, l]) => `<a class="chip" href="#lem${i}" style="font-family:var(--f-quran)">${esc(l[0])} · ${n(l[3])}</a>`).join('')}</div></section>` : ''}
      <section class="panel"><div class="pill-row"><span class="chip acc">${n(cnt)} مرة</span><span class="chip">في ${n(hits.length)} آية</span><span class="chip">في ${n(bySurah.size)} سورة</span></div><div id="shits"></div></section></div>`;
    if (hits.length) renderOcc($('#shits'), hits, null, 60); else $('#shits').innerHTML = '<p class="muted">لا توجد نتائج. جرّب البحث بالمعنى أو كتابة الكلمة دون «ال».</p>';
  };
  if (q) run();
}

/* ================= ask (hosted build): the model answers from the app's own verified texts through page tools */
let pendingAsk = null, chatTurns = [], askCtl = null;
const BOOKS = () => TF.map(b => `${b.key}: ${b.title} (${b.author})`).join('، ');
const RULES = () => `أنت «مشكاة»، مساعد بحثي في القرآن الكريم داخل تطبيق يحوي نص مصحف المدينة النبوية (رواية حفص) وثمانية كتب تفسير: ${BOOKS()}، وفهارس موضوعية وإحصاءات صرفية.
القواعد:
١. اكتب بالعربية الفصحى الواضحة، بصياغة علمية مهذبة وموجزة.
٢. لا تذكر نص آية من حفظك أبداً؛ استعمل الأدوات لجلب النص، وانقله كما جاء حرفياً في سطر يبدأ بـ «> ».
٣. استشهد بكل آية تذكرها بالصيغة [رقم_السورة:رقم_الآية] مثل [2:255]، فيحوّلها التطبيق إلى رابط.
٤. إذا نقلت عن تفسير فاذكر اسمه، ولا تنسب إليه ما لم يرد في نص الأداة.
٥. في الأحكام الفقهية اعرض أقوال المذاهب كما في كتب التفسير المتاحة (القرطبي خاصة)، وانصح بالرجوع إلى أهل العلم، ولا تُصدر فتوى شخصية.
٦. للأعداد والإحصاءات استعمل أداة word_stats ولا تقدّر من عندك، واذكر أن العدّ وفق مدونة القرآن الصرفية.
٧. إن لم تجد في الأدوات ما يكفي فقل ذلك بوضوح.
٨. اجعل الجواب منظماً بعناوين قصيرة ونقاط عند الحاجة، ولا يتجاوز ٣٥٠ كلمة إلا إذا طُلب التفصيل.`;
const askTools = () => [
  { name: 'search_quran', description: 'بحث بالمعنى في الآيات وتفسيرها الميسر. يعيد أقرب الآيات مع المرجع [سورة:آية] ونص الآية بالرسم العثماني ومعناها من التفسير الميسر.',
    inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'عبارة البحث بالعربية' }, limit: { type: 'number' } }, required: ['query'] },
    async execute(inp) { stepLog('البحث في الآيات عن: ' + String(inp.query)); const r = await smartSearch(String(inp.query || ''), Math.min(12, Number(inp.limit) || 8));
      return r.ids.map(i => ({ ref: `${Q.ayat[i][0]}:${Q.ayat[i][1]}`, surah: Q.surahs[Q.ayat[i][0]-1].name, text: ayahText(i), muyassar: ((r.mu[Q.ayat[i][0]] || {})[Q.ayat[i][1]] || '').slice(0, 500) })); } },
  { name: 'get_ayat', description: 'يجلب نص آية أو مقطع (حتى ١٥ آية) بالرسم العثماني مع معناها من التفسير الميسر.',
    inputSchema: { type: 'object', properties: { surah: { type: 'number' }, from: { type: 'number' }, to: { type: 'number' } }, required: ['surah', 'from'] },
    async execute(inp) { const s = Number(inp.surah), a = Number(inp.from), b = Math.min(Number(inp.to) || a, a + 14); stepLog(`جلب ${Q.surahs[s-1]?.name || s} ${a}${b > a ? '–' + b : ''}`);
      const mu = await muyassarAll(); const out = []; for (let k = a; k <= b; k++) { const i = idxOf(s, k); if (i < 0) throw new Error('مرجع غير صحيح'); out.push({ ref: `${s}:${k}`, text: ayahText(i), muyassar: (mu[s] || {})[k] || '' }); } return out; } },
  { name: 'get_tafsir', description: 'يجلب نص تفسير آية من أحد الكتب: muyassar, gharib, jalalayn, saadi, baghawi, ibnkathir, tabari, qurtubi. يعيد حتى ٦٠٠٠ حرف.',
    inputSchema: { type: 'object', properties: { book: { type: 'string' }, surah: { type: 'number' }, ayah: { type: 'number' } }, required: ['book', 'surah', 'ayah'] },
    async execute(inp) { const b = TF.find(x => x.key === String(inp.book)); if (!b) throw new Error('اسم الكتاب غير معروف'); const s = Number(inp.surah), a = Number(inp.ayah); stepLog(`قراءة ${b.title}: ${Q.surahs[s-1]?.name || s} ${a}`);
      const t = await tafsir(b.key, s); let txt = t[a]; let k = a; while (!txt && k > 1) { k--; txt = t[k]; } return { book: b.title, author: b.author, ref: `${s}:${k}`, text: (txt || 'لا يوجد نص').slice(0, 6000) }; } },
  { name: 'word_stats', description: 'إحصاء لفظ أو جذر في القرآن: عدد مرات الورود وعدد الآيات وأكثر السور وروداً، وفق مدونة القرآن الصرفية.',
    inputSchema: { type: 'object', properties: { word: { type: 'string', description: 'اللفظ أو الجذر بالعربية، مثل: رحم أو الصلاة' } }, required: ['word'] },
    async execute(inp) { const w = norm(String(inp.word || '')).replace(/\s/g, ''); stepLog('إحصاء لفظ: ' + w); const out = [];
      const ri = rootByKey.get(w); if (ri != null) { const ws = wordsByRoot.get(ri); out.push({ type: 'root', root: W.roots[ri][0], count: ws.length, ayat: new Set(ws.map(x => W.a[x])).size, top_surahs: topSurahs(ws) }); }
      const st = stem(w); W.lemmas.forEach((l, li) => { if (norm(l[0]) === w || norm(l[0]) === st) { const ws = wordsByLemma.get(li); out.push({ type: 'lemma', lemma: l[0], root: l[1], count: ws.length, top_surahs: topSurahs(ws) }); } });
      return out.length ? out.slice(0, 6) : 'لم يُعثر على اللفظ في المعجم'; } },
  { name: 'topic_index', description: 'بحث في الموسوعة الموضوعية (الأنبياء، الأقوام، الأماكن، القصص، الأحكام الفقهية، العلوم، الأمثال…). يعيد المداخل المطابقة مع وصفها وعددها وأول مواضعها.',
    inputSchema: { type: 'object', properties: { query: { type: 'string' } }, required: ['query'] },
    async execute(inp) { const q = norm(String(inp.query || '')); stepLog('البحث في الموسوعة الموضوعية: ' + String(inp.query)); const out = [];
      for (const c of T) for (const it of c.items) if (norm(it.n + ' ' + (it.d || '') + ' ' + (it.g || '')).includes(q) || norm(c.title).includes(q)) { const ay = itemAyat(it).slice(0, 8); out.push({ category: c.title, entry: it.n, description: it.d || '', note: it.note || '', count: it.c || null, refs: ay.map(i => `${Q.ayat[i][0]}:${Q.ayat[i][1]}`) }); if (out.length >= 10) return out; }
      return out.length ? out : 'لا توجد مداخل مطابقة'; } },
];
function topSurahs(ws) { const m = new Map(); ws.forEach(w => m.set(surahOf[w], (m.get(surahOf[w]) || 0) + 1)); return [...m].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([s, c]) => `${Q.surahs[s-1].name}: ${n(c)}`); }
let stepBox = null;
function stepLog(s) { if (stepBox) stepBox.insertAdjacentHTML('beforeend', `<span>• ${esc(s)}</span>`); }
function md(text) {
  const lines = esc(text).split('\n'); let h = '', inList = false;
  for (let ln of lines) {
    ln = ln.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\[(\d{1,3}):(\d{1,3})(?:[-–](\d{1,3}))?\]/g, (m, s, a, b) => { const i = idxOf(+s, +a); return i < 0 ? m : `<a class="cite" data-ayah="${i}">${esc(Q.surahs[+s-1].name)} ${n(+a)}${b ? '–' + n(+b) : ''}</a>`; });
    if (/^\s*&gt;\s?/.test(ln)) { if (inList) { h += '</ul>'; inList = false; } h += `<blockquote>${ln.replace(/^\s*&gt;\s?/, '')}</blockquote>`; continue; }
    if (/^\s*[-•*]\s+/.test(ln)) { if (!inList) { h += '<ul>'; inList = true; } h += `<li>${ln.replace(/^\s*[-•*]\s+/, '')}</li>`; continue; }
    if (inList) { h += '</ul>'; inList = false; }
    if (/^#{1,4}\s/.test(ln)) { h += `<h3>${ln.replace(/^#+\s/, '')}</h3>`; continue; }
    if (ln.trim()) h += `<p>${ln}</p>`;
  }
  return h + (inList ? '</ul>' : '');
}
async function askOffline() {
  const EX = ['الصبر عند المصيبة','الجنة وصفاتها','قصة يوسف','آية الوضوء','الخوف والخشية','حقوق اليتيم'];
  V(`<div class="stack" style="max-width:900px"><div><div class="eyebrow">مساعد البحث</div><h1>اسأل مشكاة</h1><p class="lead">اكتب سؤالك أو موضوعك، فيجمع لك مساعد البحث من داخل التطبيق: أقرب الآيات مع تفسيرها الميسر، والمداخل الموضوعية، وإحصاء الألفاظ، وأقوال المفسرين في الآية الأقرب. يعمل كله على جهازك دون إنترنت ودون أي خدمة خارجية.</p></div>
  <form class="toolbar" id="oform"><input id="oq" type="search" placeholder="مثال: ما الآيات التي تتحدث عن الصبر عند المصيبة؟"><button class="btn pri"><svg><use href="#i-spark"/></svg>ابحث وأجب</button></form>
  <div class="suggest" id="osug">${EX.map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div><div id="ores"></div>
  <div class="note">المساعد يجمع النصوص ويرتّبها، ولا يؤلّف جواباً ولا يفتي. اقرأ الآيات في سياقها، وارجع إلى أهل العلم في الأحكام.</div></div>`);
  $('#osug').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#oq').value = b.dataset.q; $('#oform').requestSubmit(); };
  $('#oform').onsubmit = async e => { e.preventDefault(); const q = $('#oq').value.trim(); if (!q) return;
    $('#ores').innerHTML = '<p class="loading">جارٍ البحث في الآيات والتفاسير والموسوعة…</p>';
    const r = await smartSearch(q, 8); const qn = norm(q);
    const qt = qn.split(/\s+/).filter(w => w.length > 2 && !STOP.has(w));
    const topicsHit = []; for (const c of T) for (const it of c.items) { const hay = norm(it.n + ' ' + (it.d || '')); const sc = qt.filter(w => hay.includes(w.replace(/^ال/, ''))).length; if (sc) topicsHit.push([sc, c, it]); }
    topicsHit.sort((a, b) => b[0] - a[0]);
    const stats = []; const seen = new Set(); for (const t of qt) { for (const st of stems(t)) { const ri = rootByKey.get(st); if (ri != null && !seen.has(ri)) { seen.add(ri); stats.push(ri); } } } for (const ri of r.roots) if (!seen.has(ri) && stats.length < 4) { seen.add(ri); stats.push(ri); }
    const best = r.ids[0]; let tf = '';
    if (best != null) { const a = Q.ayat[best]; const parts = await Promise.all(['saadi', 'ibnkathir', 'qurtubi'].map(k => tafsir(k, a[0]).then(t => [k, t[a[1]]]).catch(() => [k, null])));
      tf = parts.filter(([, t]) => t).map(([k, t]) => { const b = TF.find(x => x.key === k); return `<details class="item"><summary><span class="t">${b.title}</span><span class="muted small">${b.author}</span></summary><div class="tafsir" style="margin-top:8px">${esc(t.length > 1800 ? t.slice(0, 1800) + '…' : t)}</div></details>`; }).join(''); }
    $('#ores').innerHTML = `<div class="stack">
      <section class="panel stack tight"><h2>أقرب الآيات إلى سؤالك</h2>${r.ids.length ? '<div id="oocc"></div>' : '<p class="muted">لم أجد آيات قريبة. جرّب صياغة أخرى أو كلمة مرادفة.</p>'}</section>
      ${best != null && tf ? `<section class="panel stack tight"><h2>أقوال المفسرين في ${esc(ref(best))}</h2>${tf}<button class="btn" data-ayah="${best}" style="align-self:flex-start">التفاسير الثمانية كاملة</button></section>` : ''}
      ${topicsHit.length ? `<section class="panel stack tight"><h2>في الموسوعة الموضوعية</h2><div class="list">${topicsHit.slice(0, 8).map(([, c, it]) => `<a class="row" href="#t-${c.id}" data-open="${c.id}|${esc(it.n)}"><span class="t"><b>${esc(it.n)}</b> <span class="muted small">· ${esc(c.title)}</span></span><span class="n">${it.c ? n(it.c) + ' مرة' : ''}</span></a>`).join('')}</div></section>` : ''}
      ${stats.length ? `<section class="panel stack tight"><h2>إحصاء الألفاظ</h2><div class="list">${stats.slice(0, 4).map(ri => { const ws = wordsByRoot.get(ri); return `<a class="row" href="#root${ri}"><span class="t">الجذر <b>${rootFmt(W.roots[ri][0])}</b> <span class="muted small">· في ${n(new Set(ws.map(w => W.a[w])).size)} آية، وأكثره في ${topSurahs(ws).slice(0, 2).map(x => x.split(':')[0]).join(' و')}</span></span><span class="n">${n(ws.length)} مرة</span></a>`; }).join('')}</div></section>` : ''}</div>`;
    if (r.ids.length) renderOcc($('#oocc'), r.ids, null, 8, i => `<p class="snip">${snippet((r.mu[Q.ayat[i][0]] || {})[Q.ayat[i][1]] || '', r.terms)}</p>`);
  };
  if (pendingAsk) { $('#oq').value = pendingAsk; pendingAsk = null; $('#oform').requestSubmit(); }
}
async function ask() {
  const EX = ['ما الآيات التي تتحدث عن الصبر عند المصيبة؟ وما معناها؟','كم مرة ورد ذكر الجنة في القرآن، وما أبرز صفاتها؟','لخّص قصة يوسف عليه السلام من القرآن بإيجاز','ما أقوال المفسرين في آية الوضوء؟','ما الفرق بين الخوف والخشية في الاستعمال القرآني؟'];
  V(`<div class="stack" style="max-width:860px"><div><div class="eyebrow">مساعد ذكي</div><h1>اسأل مشكاة</h1><p class="lead">اكتب سؤالك، فيبحث المساعد في نصوص هذا التطبيق نفسها: الآيات، والتفاسير الثمانية، والفهارس الموضوعية، والإحصاءات، ثم يجيب ويذكر مواضع الآيات. اضغط أي مرجع لفتح الآية وتفسيرها.</p></div>
  <div class="note">المساعد أداة للبحث والتدبر، وليس مفتياً. راجع النصوص المذكورة، وارجع إلى أهل العلم في الأحكام.</div>
  <div class="chat" id="chat"></div>
  <div class="suggest" id="asug">${EX.map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>
  <form class="stack tight" id="aform"><textarea class="field" id="aq" rows="3" placeholder="اكتب سؤالك هنا…"></textarea>
   <div class="toolbar"><button class="btn pri" id="asend"><svg><use href="#i-spark"/></svg>أرسل</button><button class="btn" type="button" id="astop" hidden>إيقاف</button><button class="btn ghost" type="button" id="aclear">محادثة جديدة</button><span class="muted small" id="astat"></span></div></form></div>`);
  const chat = $('#chat');
  const drawTurns = () => { chat.innerHTML = chatTurns.map(t => t.role === 'user' ? `<div class="msg me">${esc(t.content)}</div>` : `<div class="msg ai">${md(t.content)}</div>`).join(''); };
  drawTurns();
  if (IS_PWA) return askOffline();
  const sample = await claude?.use?.('sample').catch(() => null);
  if (!sample) { $('#astat').textContent = 'المساعد غير متاح في هذا العرض. سجّل الدخول إلى حسابك وافتح الرابط مباشرة.'; $('#asend').disabled = true; }
  $('#asug').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#aq').value = b.dataset.q; $('#aform').requestSubmit(); };
  $('#aclear').onclick = () => { chatTurns = []; drawTurns(); };
  $('#astop').onclick = () => askCtl?.abort();
  $('#aform').onsubmit = async e => {
    e.preventDefault(); const q = $('#aq').value.trim(); if (!q || !sample) return;
    $('#aq').value = ''; $('#asug').hidden = true;
    chatTurns.push({ role: 'user', content: q }); drawTurns();
    chat.insertAdjacentHTML('beforeend', `<div class="msg ai" id="live"><div class="steps" id="steps"><span>جارٍ التفكير والبحث في النصوص…</span></div><div class="ans"></div></div>`);
    stepBox = $('#steps'); const ans = $('#live .ans');
    $('#asend').disabled = true; $('#astop').hidden = false; askCtl = new AbortController();
    try {
      const input = [{ role: 'user', content: RULES() + '\n\nسأطرح عليك أسئلتي الآن.' }, { role: 'assistant', content: 'حسناً، سأجيب من نصوص التطبيق مع ذكر المواضع.' }, ...chatTurns];
      const { text } = await sample(input, { tools: askTools(), cache: false, signal: askCtl.signal, onText: ({ text }) => { ans.innerHTML = md(text); } });
      chatTurns.push({ role: 'assistant', content: text });
    } catch (err) {
      const msg = { not_granted: 'لم يُسمح للمساعد بالعمل. يمكنك السماح له من قائمة الأذونات في الصفحة.', rate_limited: 'كثرت الطلبات في وقت قصير. انتظر دقيقة ثم أعد السؤال.', cancelled: 'أُوقف الجواب.' }[err?.code] || 'تعذّر الحصول على جواب الآن. أعد المحاولة بعد قليل.';
      if (err?.text) chatTurns.push({ role: 'assistant', content: err.text + '\n\n' + msg }); else { chatTurns.pop(); toast(msg); }
    } finally { stepBox = null; $('#asend') && ($('#asend').disabled = false); $('#astop') && ($('#astop').hidden = true); drawTurns(); }
  };
  if (pendingAsk) { $('#aq').value = pendingAsk; pendingAsk = null; }
}

/* ================= hifz: progressive hiding, typed check, voice recitation, spaced review */
const DAY = 864e5;
function hzKey(s, a, b) { return `${s}:${a}-${b}`; }
function dueList() { const now = Date.now(); return Object.entries(ST.hifz).filter(([k, v]) => v.due <= now).sort((a, b) => a[1].due - b[1].due); }
function grade(key, q) { // SM-2 مبسّط: q = 1 صعب، 3 متوسط، 5 سهل
  const v = ST.hifz[key] || { ef: 2.5, int: 0, reps: 0 };
  if (q < 3) { v.reps = 0; v.int = 1; } else { v.reps++; v.int = v.reps === 1 ? 1 : v.reps === 2 ? 3 : Math.round(v.int * v.ef); }
  v.ef = Math.max(1.3, v.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  v.due = Date.now() + v.int * DAY; v.last = Date.now(); v.q = q;
  ST.hifz[key] = v; save(); return v;
}
let hzSel = { s: 1, a: 1, b: 7 }, hzQueue = [];
/* سجل المراجعة اليومي: عدد المقاطع المراجَعة كل يوم، تُحسب منه سلسلة الأيام المتتالية */
function hzLog() { const L = ST.prefs.hzLog = ST.prefs.hzLog || {}, k = dayKey(new Date()); L[k] = (L[k] || 0) + 1; const ks = Object.keys(L).sort(); while (ks.length > 120) { const old = ks.shift(); L[old] = undefined; } save(); }
function hzStreak() { const L = ST.prefs.hzLog || {}; let d = new Date(), c = 0; if (!L[dayKey(d)]) d.setDate(d.getDate() - 1); while (L[dayKey(d)]) { c++; d.setDate(d.getDate() - 1); } return c; }
function hzStreakHTML() { const L = ST.prefs.hzLog || {}, t = L[dayKey(new Date())] || 0, st = hzStreak();
  return `<div class="pill-row"><span class="chip${t ? ' ok' : ''}">راجعت اليوم: ${n(t)}</span><span class="chip gold">سلسلة المراجعة: ${n(st)} ${plural(st, 'يوم', 'أيام', 'يوماً')}</span></div>`; }
function hifz() {
  const due = dueList();
  const sOpts = Q.surahs.map(s => `<option value="${s.n}" ${s.n === hzSel.s ? 'selected' : ''}>${n(s.n)}. ${s.name}</option>`).join('');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const voiceOK = IS_PWA && !!SR;
  V(`<div class="stack"><div><div class="eyebrow">الحفظ والتسميع</div><h1>احفظ، وسمّع، وراجع في موعدك</h1><p class="lead">اختر مقطعاً، ثم تدرّج: اقرأ، ثم أخفِ الكلمات تدريجياً، ثم سمّع بصوتك أو بالكتابة. بعد كل تسميع قيّم مستواك، فيحدد التطبيق موعد المراجعة التالية بطريقة التكرار المتباعد.</p></div>
  <section class="panel stack tight"><h3>مراجعات اليوم</h3>${hzStreakHTML()}${due.length > 1 ? `<div class="toolbar"><button class="btn pri" id="hzRun" type="button">ابدأ مراجعة اليوم (${n(due.length)})</button><span class="muted small">اختبار قصير لكل مقطع بالتتابع، ثم يُسجَّل تقييمك.</span></div>` : ''}${due.length ? due.slice(0, 12).map(([k, v]) => { const [s, r] = k.split(':'); const [a, b] = r.split('-'); return `<div class="due"><span><b>${Q.surahs[s-1].name}</b> ${n(+a)}–${n(+b)} <span class="muted small">· آخر تقييم: ${['','صعب','','متوسط','','سهل'][v.q] || '—'}</span></span><button class="btn" data-hzgo="${k}">راجع الآن</button></div>`; }).join('') : `<p class="muted small" style="margin:0">لا توجد مراجعات مستحقة اليوم. ${Object.keys(ST.hifz).length ? `لديك ${n(Object.keys(ST.hifz).length)} مقطعاً في جدولك.` : 'ابدأ بأول مقطع من الأسفل.'}</p>`}</section>
  <section class="panel stack">
    <div class="toolbar"><label>السورة <select id="hzS">${sOpts}</select></label><label>من الآية <input id="hzA" type="number" min="1" style="width:5.5em" value="${hzSel.a}"></label><label>إلى <input id="hzB" type="number" min="1" style="width:5.5em" value="${hzSel.b}"></label><button class="btn pri" id="hzLoad">اعرض المقطع</button></div>
    <div class="toolbar"><div class="seg" id="hzMode"><button aria-pressed="true" data-m="read">قراءة</button><button aria-pressed="false" data-m="hint">أوائل الكلمات</button><button aria-pressed="false" data-m="hide">إخفاء كامل</button><button aria-pressed="false" data-m="type">تسميع بالكتابة</button><button aria-pressed="false" data-m="voice">تسميع بالصوت</button><button aria-pressed="false" data-m="quiz">اختبار قصير</button></div></div>
    <div id="hzBox"></div>
  </section></div>`);
  let mode = 'read';
  const load = () => {
    const s = +$('#hzS').value, su = Q.surahs[s-1];
    let a = Math.max(1, Math.min(su.ayas, +$('#hzA').value || 1)), b = Math.max(a, Math.min(su.ayas, +$('#hzB').value || a, a + 19));
    $('#hzA').value = a; $('#hzB').value = b; hzSel = { s, a, b };
    const ids = []; for (let k = a; k <= b; k++) ids.push(su.first + k - 1);
    const key = hzKey(s, a, b), rec = ST.hifz[key];
    const wordsHTML = ids.map(i => { const A = Q.ayat[i]; let h = ''; for (let k = 0; k < A[3]; k++) { const f = W.w[A[2]+k][0]; h += `<span class="hz-word" data-w="${A[2]+k}" data-h="${esc(strip(f).slice(0, 1))}">${esc(f)}</span> `; } return h + `<span class="num">﴿${n(A[1])}﴾</span> `; }).join('');
    let tool = '';
    if (mode === 'quiz') tool = '<div id="hzQuiz"></div>';
    if (mode === 'type') tool = `<textarea class="field" id="hzType" rows="4" placeholder="اكتب المقطع من حفظك، ولا حاجة إلى التشكيل…"></textarea><div class="toolbar"><button class="btn pri" id="hzCheck">صحّح</button><span id="hzScore" class="muted"></span></div>`;
    if (mode === 'voice') tool = voiceOK ? `<div class="toolbar"><button class="mic" id="hzMic" aria-label="ابدأ التسميع"><svg><use href="#i-mic"/></svg></button><div class="stack tight" style="flex:1;min-width:200px"><span id="hzVStat" class="muted">اضغط الميكروفون وابدأ التلاوة. تُعلَّم الكلمات الصحيحة بالأخضر أثناء قراءتك.</span><div class="meter"><i id="hzBar" style="width:0"></i></div></div></div><p class="muted small" style="margin:0">يعتمد التعرف على الصوت على خدمة المتصفح (كروم أو إيدج أو سفاري) ويحتاج إلى اتصال بالإنترنت.</p>`
      : `<div class="note">${IS_PWA ? 'متصفحك لا يدعم التعرف على الكلام. استعمل كروم أو إيدج أو سفاري الحديث.' : 'التسميع بالصوت يعمل في نسخة التطبيق المثبّت على الجوال أو الكمبيوتر، لأن النسخة المستضافة لا تسمح بالوصول إلى الميكروفون. استعمل الآن «تسميع بالكتابة».'}</div>`;
    $('#hzBox').innerHTML = `<div class="stack tight"><div class="pill-row"><span class="chip">${n(ids.length)} ${plural(ids.length,'آية','آيات','آية')}</span><span class="chip">${n(ids.reduce((x, i) => x + Q.ayat[i][3], 0))} كلمة</span>${rec ? `<span class="chip gold">المراجعة القادمة: ${new Date(rec.due).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })}</span>` : ''}</div>
      <div class="ayah" id="hzText">${wordsHTML}</div>${tool}
      <div class="panel stack tight" style="background:var(--bg)"><b>كيف كان حفظك لهذا المقطع؟</b><div class="toolbar"><button class="btn" data-g="1">صعب، أعده غداً</button><button class="btn" data-g="3">متوسط</button><button class="btn pri" data-g="5">سهل، أتقنته</button></div></div></div>`;
    const words = $$('#hzText .hz-word');
    if (mode === 'quiz') { $('#hzText').hidden = true; const qb = $('#hzQuiz'); qb.innerHTML = '<p class="loading">جارٍ تجهيز الاختبار…</p>';
      loadMod('study.js').then(() => hifzQuiz(qb, ids, key, g => { const v = grade(key, g); hzLog(); toast(`حُفظ تقييمك. المراجعة القادمة بعد ${n(v.int)} ${plural(v.int,'يوم','أيام','يوماً')}`); if (hzQueue.length) { hzOpen(hzQueue.shift()); } else load(); })).catch(() => { qb.innerHTML = '<p class="muted">تعذّر تحميل الاختبار، تحقق من الاتصال.</p>'; }); }
    if (mode === 'hint') words.forEach(w => w.classList.add('hint'));
    if (mode === 'hide' || mode === 'type' || mode === 'voice') words.forEach(w => w.classList.add('hide'));
    $('#hzText').onclick = e => { const w = e.target.closest('.hz-word'); if (w) w.classList.remove('hide', 'hint'); };
    $$('[data-g]').forEach(b => b.onclick = () => { const v = grade(key, +b.dataset.g); hzLog(); toast(`حُفظ تقييمك. المراجعة القادمة بعد ${n(v.int)} ${plural(v.int,'يوم','أيام','يوماً')}`); load(); });
    const sk = x => { const t = norm(x).replace(/[^ء-ي]/g, '').replace(/ا/g, ''); return suf(pre(t)) || t; };
    const expected = words.map(w => sk(w.textContent));
    if (mode === 'type') $('#hzCheck').onclick = () => {
      const got = norm($('#hzType').value).split(/\s+/).filter(Boolean).map(sk);
      let j = 0, ok = 0; words.forEach((w, k) => { w.classList.remove('hide', 'ok', 'bad');
        const at = got.indexOf(expected[k], j); if (at >= 0 && at - j <= 2) { w.classList.add('ok'); ok++; j = at + 1; } else w.classList.add('bad'); });
      $('#hzScore').textContent = `صحيح ${n(ok)} من ${n(words.length)} كلمة (${n(Math.round(ok / words.length * 100))}٪)`;
    };
    if (mode === 'voice' && voiceOK) {
      let rec = null, pos = 0;
      const mark = () => { words.forEach((w, k) => w.classList.toggle('cur', k === pos)); $('#hzBar').style.width = (pos / words.length * 100) + '%'; };
      const feed = txt => { for (const t of norm(txt).split(/\s+/).filter(Boolean)) { const st = sk(t); for (let look = 0; look < 3 && pos + look < words.length; look++) if (expected[pos + look] === st || expected[pos + look].startsWith(st) && st.length > 2) { for (let k = pos; k < pos + look; k++) { words[k].classList.remove('hide'); words[k].classList.add('bad'); } words[pos + look].classList.remove('hide'); words[pos + look].classList.add('ok'); pos += look + 1; break; } } mark(); if (pos >= words.length) { rec?.stop(); $('#hzVStat').textContent = `أتممت المقطع. الكلمات الصحيحة ${n($$('#hzText .ok').length)} من ${n(words.length)}.`; } };
      $('#hzMic').onclick = () => {
        if (rec) { rec.stop(); return; }
        rec = new SR(); rec.lang = 'ar-SA'; rec.continuous = true; rec.interimResults = false;
        rec.onresult = e => { for (let r = e.resultIndex; r < e.results.length; r++) if (e.results[r].isFinal) feed(e.results[r][0].transcript); };
        rec.onerror = e => { $('#hzVStat').textContent = e.error === 'not-allowed' ? 'لم يُسمح باستعمال الميكروفون. اسمح به من إعدادات المتصفح.' : 'توقف التعرف على الصوت. اضغط الميكروفون للمتابعة.'; };
        rec.onend = () => { rec = null; $('#hzMic').classList.remove('on'); };
        rec.start(); $('#hzMic').classList.add('on'); $('#hzVStat').textContent = 'أستمع إليك الآن…'; mark();
      };
    }
  };
  $('#hzLoad').onclick = load;
  $('#hzS').onchange = () => { const su = Q.surahs[+$('#hzS').value - 1]; $('#hzA').value = 1; $('#hzB').value = Math.min(su.ayas, 7); load(); };
  $('#hzMode').onclick = e => { const b = e.target.closest('button'); if (!b) return; mode = b.dataset.m; $('#hzMode').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x === b)); load(); };
  const hzOpen = (k, m = 'quiz') => { const [s, r] = k.split(':'); const [a, b] = r.split('-'); $('#hzS').value = s; $('#hzA').value = a; $('#hzB').value = b; mode = m; $('#hzMode').querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', x.dataset.m === m)); load(); $('#hzBox').scrollIntoView({ block: 'start' }); };
  $('#view').firstElementChild.addEventListener('click', e => { const g = e.target.closest('[data-hzgo]'); if (g) { hzQueue = []; return hzOpen(g.dataset.hzgo, 'hide'); }
    if (e.target.closest('#hzRun')) { hzQueue = due.map(x => x[0]); toast(`بدأت مراجعة اليوم: ${n(hzQueue.length)} ${plural(hzQueue.length, 'مقطع', 'مقاطع', 'مقطعاً')}`); hzOpen(hzQueue.shift()); } });
  load();
}

/* ================= saved */
function saved() {
  const bm = ST.bookmarks.filter(i => Q.ayat[i]);
  V(`<div class="stack"><div><div class="eyebrow">محفوظاتي</div><h1>علاماتك ومقاطع حفظك</h1><p class="lead">${cloud ? 'تُحفظ في حسابك وتتزامن بين أجهزتك.' : 'تُحفظ على هذا الجهاز. يمكنك نقلها إلى جهاز آخر من «الإعدادات».'}</p></div>
  <section class="panel"><h3>الآيات المعلَّمة (${n(bm.length)})</h3><div id="bml">${bm.length ? '' : '<p class="muted small">لم تعلّم أي آية بعد. افتح أي آية واضغط «أضف إلى العلامات».</p>'}</div></section>
  <section class="panel stack tight"><h3>جدول الحفظ (${n(Object.keys(ST.hifz).length)})</h3>${Object.entries(ST.hifz).sort((a, b) => a[1].due - b[1].due).map(([k, v]) => { const [s, r] = k.split(':'); const [a, b] = r.split('-'); return `<div class="due"><span><b>${Q.surahs[s-1].name}</b> ${n(+a)}–${n(+b)}</span><span class="muted small">المراجعة: ${new Date(v.due).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long', year: 'numeric' })}</span></div>`; }).join('') || '<p class="muted small" style="margin:0">لا مقاطع بعد.</p>'}</section></div>`);
  if (bm.length) renderOcc($('#bml'), bm, null, 50);
}

/* ================= atlas: places of the Quran on an offline map */
const PLACES = [
  { n: 'مكة المكرمة', lat: 21.42, lon: 39.83, refs: [['mudun','مكة المكرمة'],['qura','أم القرى'],['amakin','الكعبة والبيت الحرام'],['amakin','المسجد الحرام'],['amakin','الصفا والمروة'],['amakin','عرفات والمشعر الحرام'],['amakin','مقام إبراهيم'],['amakin','الغار'],['aqwam','قريش'],['aqwam','أصحاب الفيل']], p: ['إبراهيم','إسماعيل','محمد'] },
  { n: 'المدينة المنورة', lat: 24.47, lon: 39.61, refs: [['mudun','المدينة المنورة'],['amakin','مسجد قباء'],['aqwam','المهاجرون والأنصار'],['aqwam','المنافقون']], p: ['محمد'] },
  { n: 'الطائف', lat: 21.27, lon: 40.42, refs: [['qura','القريتان']], p: [], ly: -12 },
  { n: 'بدر', lat: 23.73, lon: 38.77, refs: [['amakin','بدر']], p: ['محمد'], ly: 12 },
  { n: 'حُنين', lat: 21.55, lon: 40.25, refs: [['amakin','حُنين']], p: ['محمد'], ly: 14 },
  { n: 'مصر', lat: 30.05, lon: 31.25, refs: [['mudun','مصر'],['aqwam','آل فرعون وقومه']], p: ['يوسف','موسى','هارون'] },
  { n: 'طور سيناء', lat: 28.54, lon: 33.97, refs: [['amakin','جبل الطور'],['amakin','الوادي المقدس']], p: ['موسى'], u: 1 },
  { n: 'مدين', lat: 28.48, lon: 35.0, refs: [['mudun','مدين'],['aqwam','مدين وأصحاب الأيكة']], p: ['شعيب','موسى'], u: 1 },
  { n: 'أَيْلة (حاضرة البحر)', lat: 29.53, lon: 35.0, refs: [['qura','القرية التي كانت حاضرة البحر'],['aqwam','أصحاب السبت']], p: [], u: 1, ly: 14 },
  { n: 'بيت المقدس', lat: 31.78, lon: 35.23, refs: [['amakin','المسجد الأقصى'],['amakin','الأرض المقدسة'],['amakin','الأرض التي بارك الله فيها'],['qura','القرية التي مرّ عليها']], p: ['داود','سليمان','زكريا','يحيى','عيسى','محمد'] },
  { n: 'قرى قوم لوط', lat: 31.15, lon: 35.45, refs: [['qura','قرى قوم لوط'],['aqwam','قوم لوط']], p: ['لوط'], u: 1, ly: 14 },
  { n: 'الحِجر (ديار ثمود)', lat: 26.79, lon: 37.95, refs: [['mudun','الحِجر'],['aqwam','ثمود']], p: ['صالح'] },
  { n: 'الأحقاف (ديار عاد)', lat: 17.9, lon: 49.0, refs: [['mudun','الأحقاف'],['mudun','إرم ذات العماد'],['aqwam','عاد']], p: ['هود'], u: 1 },
  { n: 'سبأ (مأرب)', lat: 15.42, lon: 45.33, refs: [['mudun','سبأ (مأرب)'],['aqwam','سبأ'],['qura','القرى المباركة']], p: ['سليمان'] },
  { n: 'نجران (الأخدود)', lat: 17.49, lon: 44.13, refs: [['aqwam','أصحاب الأخدود']], p: [], u: 1 },
  { n: 'اليمن: حِمْيَر', lat: 14.2, lon: 44.0, refs: [['aqwam','قوم تُبَّع']], p: [], u: 1, ly: 16 },
  { n: 'بابل', lat: 32.54, lon: 44.42, refs: [['mudun','بابل']], p: [] },
  { n: 'نينوى', lat: 36.36, lon: 43.15, refs: [], d: 'بلد يونس عليه السلام في قول جمهور المفسرين، وقومه هم الذين آمنوا فكُشف عنهم العذاب.', p: ['يونس'], u: 1 },
  { n: 'الجودي', lat: 37.37, lon: 42.34, refs: [['amakin','الجودي']], p: ['نوح'], u: 1, ly: -10 },
  { n: 'أنطاكية', lat: 36.2, lon: 36.16, refs: [['qura','قرية أصحاب القرية'],['aqwam','أصحاب القرية']], p: [], u: 1 },
  { n: 'بلاد الروم', lat: 38.5, lon: 30.0, refs: [['aqwam','الروم']], p: [], u: 1 },
  { n: 'الكهف والرقيم', lat: 31.95, lon: 35.98, refs: [['amakin','الكهف والرقيم'],['aqwam','أصحاب الكهف']], d: 'اختُلف في موضعه: قيل قرب عمّان بالأردن، وقيل أفسس بالأناضول.', p: [], u: 1, ly: -12 },
];
const placeEntries = p => p.refs.map(([c, nm]) => topicItem(c, nm)).filter(Boolean);
/* وحدات بيانات الأطلس والخط الزمني تُحمَّل عند الحاجة من mods/ وتُخزَّن للعمل دون إنترنت */
const QMOD = {};
function qmod(name) { return QMOD[name] || (QMOD[name] = new Promise((res, rej) => { if (window['Q_' + name]) return res(window['Q_' + name]); const el = document.createElement('script'); el.src = `mods/${name}.js`; el.onload = () => res(window['Q_' + name]); el.onerror = () => { delete QMOD[name]; rej(new Error(name)); }; document.head.appendChild(el); })); }
let PL_ALL = null, ATL = null, TLD = null;
async function atlasLoad() {
  try { [TLD, ATL] = await Promise.all([qmod('qtl'), qmod('qatlas')]); } catch (e) { TLD = null; ATL = null; }
  if (!PL_ALL) PL_ALL = PLACES.map(p => ({ ...p, k: (ATL && ATL.kind[p.n]) || 'p', w: ATL && ATL.why[p.n] && ATL.why[p.n][0] || '' })).concat(ATL ? ATL.places.map(p => ({ refs: [], p: [], ...p })) : []);
}
const KLAB = { p: 'دعوة الأنبياء', q: 'ديار الأقوام', h: 'المقدّسات', s: 'السيرة النبوية' };
const rngIdx = ([s, a, b]) => { const o = []; for (let q = a; q <= (b || a); q++) { const i = idxOf(s, q); if (i >= 0) o.push(i); } return o; };
async function atlas() {
  const mine = curRoute;
  if (!PL_ALL) { V(`<p class="muted">جارٍ تحميل الخريطة…</p>`); await atlasLoad(); if (curRoute !== mine) return; }
  const PL = PL_ALL, RT = ATL ? ATL.routes : [], LY = atlas.ly || (atlas.ly = { p: 1, q: 1, h: 1, s: 1, u: 1, r: 1 });
  const B = GEO.b, k = GEO.k, sx = GEO.sx;
  const xy = (lat, lon) => [((lon - B.x0) * k * sx), ((B.y1 - lat) * sx)];
  const rpath = r => 'M' + r.pts.map(nm => { const p = PL.find(q => q.n === nm); const [x, y] = xy(p.lat, p.lon); return x.toFixed(1) + ' ' + y.toFixed(1); }).join('L');
  V(`<div class="stack"><div><div class="eyebrow">أطلس القرآن</div><h1>الأماكن والأمم التي ذكرها القرآن على الخريطة</h1><p class="lead">${n(PL.length)} موضعاً من المدن والقرى والديار والمعالم${RT.length ? ` و${n(RT.length)} مسارات لرحلات الأنبياء والسيرة` : ''}. اضغط أي نقطة لعرض ما ورد فيها من آيات وأقوام وأنبياء. ما ثبت بنص أو إجماع نقطته ممتلئة، وما كان اجتهاداً غير جازم نقطته مفرغة وخطه متقطع، مع بيان سبب الاجتهاد. الخريطة مرسومة داخل التطبيق وتعمل دون إنترنت.</p></div>
  <div class="legend"><span><i></i>موضع معروف</span><span><i class="u"></i>موضع تقريبي أو مختلف في تعيينه (اجتهاد غير جازم)</span>${RT.length ? `<span><b class="rl"></b>مسار ثابت</span><span><b class="rl j"></b>مسار اجتهادي</span>` : ''}</div>
  <div class="mlay" id="mlay" role="group" aria-label="طبقات الخريطة">${Object.entries(KLAB).map(([c, t]) => `<button type="button" class="chip" aria-pressed="${!!LY[c]}" data-ly="${c}">${t}</button>`).join('')}<button type="button" class="chip" aria-pressed="${!!LY.u}" data-ly="u">المواضع الاجتهادية</button>${RT.length ? `<button type="button" class="chip" aria-pressed="${!!LY.r}" data-ly="r">المسارات</button>` : ''}<input class="field" id="mfind" type="search" placeholder="ابحث عن موضع أو نبي أو قوم" aria-label="بحث في المواضع"></div>
  <div class="cols split">
    <div class="mapbox"><svg id="map" viewBox="0 0 ${GEO.w} ${GEO.h}" role="img" aria-label="خريطة الأماكن القرآنية"><defs><marker id="rarr" viewBox="0 0 8 8" refX="6" refY="4" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" class="rarr"/></marker></defs><rect class="sea" width="${GEO.w}" height="${GEO.h}"/><g id="mapg"><path class="land" d="${GEO.land}"/><path class="border" d="${GEO.borders}"/>
      ${RT.map((r, i) => `<g class="rt${r.c === 'j' ? ' j' : ''}" data-rt="${i}"><path class="route" d="${rpath(r)}" marker-end="url(#rarr)"/><path class="rhit" d="${rpath(r)}"/></g>`).join('')}
      ${PL.map((p, i) => { const [x, y] = xy(p.lat, p.lon); return `<g class="pin k-${p.k}${p.u ? ' unsure' : ''}" data-pl="${i}" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="7"/><text x="10" y="${4 + (p.ly || 0)}" text-anchor="end">${esc(p.n)}</text></g>`; }).join('')}</g></svg>
      <div class="zoom"><button class="iconbtn" id="zin" aria-label="تكبير">+</button><button class="iconbtn" id="zout" aria-label="تصغير">−</button></div></div>
    <section class="panel stack tight" id="plinfo"><h3>اختر موضعاً</h3><p class="muted small" style="margin:0">اضغط أي نقطة على الخريطة. يمكنك التكبير بالأزرار أو بعجلة الفأرة، والسحب للتنقل.</p>
      <div class="list" id="pllist">${PL.map((p, i) => `<a class="row${p.u ? ' ij' : ''}" data-pl="${i}"><span class="t">${esc(p.n)}</span>${p.u ? '<span class="chip gold mp-ij">اجتهاد</span>' : ''}<span class="n">${n(placeEntries(p).reduce((s, e) => s + itemAyat(e.it).length, 0) + (p.ay || []).reduce((s, r) => s + rngIdx(r).length, 0))}</span></a>`).join('')}</div>
      ${RT.length ? `<h3>المسارات</h3><div class="list" id="rtlist">${RT.map((r, i) => `<a class="row${r.c === 'j' ? ' ij' : ''}" data-rt="${i}"><span class="t">${esc(r.n)}</span>${r.c === 'j' ? '<span class="chip gold mp-ij">اجتهاد</span>' : ''}</a>`).join('')}</div>` : ''}</section>
  </div></div>`);
  const hay = PL.map(p => norm(p.n + ' ' + (p.p || []).join(' ') + ' ' + (p.refs || []).map(r => r[1]).join(' ')));
  const layers = () => { const q = norm(($('#mfind') || {}).value || '');
    PL.forEach((p, i) => { const on = LY[p.k] && (!p.u || LY.u) && (!q || hay[i].includes(q)); $$(`[data-pl="${i}"]`).forEach(el => el.style.display = on ? '' : 'none'); });
    RT.forEach((r, i) => { const on = LY.r && (!q || norm(r.n).includes(q)); $$(`[data-rt="${i}"]`).forEach(el => el.style.display = on ? '' : 'none'); }); };
  $('#mlay').onclick = e => { const b = e.target.closest('[data-ly]'); if (!b) return; LY[b.dataset.ly] = LY[b.dataset.ly] ? 0 : 1; b.setAttribute('aria-pressed', !!LY[b.dataset.ly]); layers(); };
  $('#mfind').oninput = layers; layers();
  // pan & zoom
  const svg = $('#map'), g = $('#mapg'); let z = 1, tx = 0, ty = 0;
  const apply = () => { g.setAttribute('transform', `translate(${tx} ${ty}) scale(${z})`); svg.parentElement.classList.toggle('zoomed', z > 2); $$('#mapg .pin').forEach(p => { const t = p.getAttribute('transform').replace(/ scale\([^)]*\)/, ''); p.setAttribute('transform', t + ` scale(${base() / z})`); }); };
  const base = () => Math.max(1, GEO.w / (svg.clientWidth || GEO.w) * 0.6);
  const zoomAt = (f, cx = GEO.w / 2, cy = GEO.h / 2) => { const nz = Math.max(1, Math.min(8, z * f)); tx = cx - (cx - tx) * nz / z; ty = cy - (cy - ty) * nz / z; z = nz; if (z === 1) { tx = 0; ty = 0; } apply(); };
  $('#zin').onclick = () => zoomAt(1.5); $('#zout').onclick = () => zoomAt(1 / 1.5);
  const pt = e => { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * GEO.w, (e.clientY - r.top) / r.height * GEO.h]; };
  svg.addEventListener('wheel', e => { e.preventDefault(); const [x, y] = pt(e); zoomAt(e.deltaY < 0 ? 1.25 : 0.8, x, y); }, { passive: false });
  let drag = null, moved = false;
  svg.addEventListener('pointerdown', e => { drag = [...pt(e), tx, ty]; moved = false; });
  svg.addEventListener('pointermove', e => { if (!drag) return; const [x, y] = pt(e); if (Math.abs(x - drag[0]) + Math.abs(y - drag[1]) > 4) { moved = true; svg.setPointerCapture(e.pointerId); } if (moved) { tx = drag[2] + x - drag[0]; ty = drag[3] + y - drag[1]; apply(); } });
  svg.addEventListener('pointerup', e => { drag = null; if (!moved) { const pin = e.target.closest('.pin'), rt = e.target.closest('.rt'); if (pin) showPlace(+pin.dataset.pl); else if (rt) showRoute(+rt.dataset.rt); } });
  $('#plinfo').onclick = e => { const r = e.target.closest('[data-pl]'), t = e.target.closest('[data-rt]'); if (r) showPlace(+r.dataset.pl); else if (t) showRoute(+t.dataset.rt); };
  apply();
  if (atlas.pending != null) { const i = atlas.pending; atlas.pending = null; showPlace(i); }
}

function showPlace(i) {
  const PL = PL_ALL || PLACES, p = PL[i]; const es = placeEntries(p), RT = ATL ? ATL.routes : [];
  $$('#mapg .pin').forEach(x => x.classList.toggle('sel', +x.dataset.pl === i)); $$('#mapg .rt').forEach(x => x.classList.remove('sel'));
  const ay = [...new Set(es.flatMap(e => itemAyat(e.it)).concat((p.ay || []).flatMap(rngIdx)))].sort((a, b) => a - b);
  const rts = RT.map((r, j) => [r, j]).filter(([r]) => r.pts.includes(p.n)), evs = TLD ? TLD.ev.filter(e => (e.pl || []).includes(p.n)) : [];
  $('#plinfo').innerHTML = `<button class="btn ghost" id="plback">→ كل المواضع</button><div class="eyebrow">${p.u ? 'تعيين تقريبي (اجتهاد غير جازم)' : 'موضع معروف'}</div><div class="pill-row"><span class="chip">${KLAB[p.k] || ''}</span></div><h2>${esc(p.n)}</h2>
    ${p.d ? `<p style="margin:0">${esc(p.d)}</p>` : ''}
    ${p.u ? `<div class="note mp-why"><b>لماذا هو اجتهاد؟</b> <span>${esc(p.w || 'اختلف المفسرون والمؤرخون في تعيينه، فالنقطة تقريبية.')}</span></div>` : p.w ? `<p class="muted small" style="margin:0">${esc(p.w)}</p>` : ''}
    ${es.map(e => `<div class="stack tight" style="gap:2px"><a href="#t-${e.c.id}" data-open="${e.c.id}|${esc(e.it.n)}"><b>${esc(e.it.n)}</b></a><span class="muted small">${esc(e.c.title)}${e.it.c ? ` · ${n(e.it.c)} مرة` : ''}</span>${e.it.d ? `<span class="small">${esc(e.it.d)}</span>` : ''}</div>`).join('')}
    ${p.p.length ? `<div><b class="small">الأنبياء المرتبطون:</b><div class="pill-row" style="margin-top:4px">${p.p.map(x => `<a class="chip acc" data-prophet="${esc(x)}">${esc(x)}</a>`).join('')}</div></div>` : ''}
    ${evs.length ? `<div><b class="small">في الخط الزمني:</b><div class="pill-row" style="margin-top:4px">${evs.map(e => `<a class="chip" href="#timeline" data-tle="${e.id}">${esc(e.n)}</a>`).join('')}</div></div>` : ''}
    ${rts.length ? `<div><b class="small">تمرّ به المسارات:</b><div class="pill-row" style="margin-top:4px">${rts.map(([r, j]) => `<a class="chip" data-rt="${j}">${esc(r.n)}</a>`).join('')}</div></div>` : ''}
    <h3>من آياته (${n(ay.length)})</h3><div id="plocc"></div>`;
  $('#plback').onclick = () => atlas();
  renderOcc($('#plocc'), ay, null, 6);
  if (innerWidth < 1000) $('#plinfo').scrollIntoView({ block: 'start' });
}
function showRoute(j) {
  const r = ATL.routes[j], PL = PL_ALL;
  $$('#mapg .pin').forEach(x => x.classList.toggle('sel', r.pts.includes(PL[+x.dataset.pl].n))); $$('#mapg .rt').forEach(x => x.classList.toggle('sel', +x.dataset.rt === j));
  const ay = [...new Set(r.ay.flatMap(rngIdx))].sort((a, b) => a - b);
  $('#plinfo').innerHTML = `<button class="btn ghost" id="plback">→ كل المواضع</button><div class="eyebrow">${r.c === 'j' ? 'مسار اجتهادي غير جازم' : 'مسار ثابت'}</div><h2>${esc(r.n)}</h2><p style="margin:0">${esc(r.d)}</p>
    ${r.c === 'j' ? `<div class="note mp-why"><b>لماذا هو اجتهاد؟</b> <span>${esc(r.w || '')}</span></div>` : ''}
    <div><b class="small">المحطات بالترتيب:</b><div class="pill-row" style="margin-top:4px">${r.pts.map(nm => `<a class="chip acc" data-pl="${PL.findIndex(q => q.n === nm)}">${esc(nm)}</a>`).join('')}</div></div>
    <h3>من آياته (${n(ay.length)})</h3><div id="plocc"></div>`;
  $('#plback').onclick = () => atlas();
  renderOcc($('#plocc'), ay, null, 6);
  if (innerWidth < 1000) $('#plinfo').scrollIntoView({ block: 'start' });
}

/* ================= timeline */
const ERAS = [
  ['بداية البشرية', ['آدم','إدريس','نوح']], ['العرب البائدة', ['هود','صالح']], ['إبراهيم وذريته', ['إبراهيم','لوط','إسماعيل','إسحاق','يعقوب','يوسف']],
  ['بين يوسف وموسى', ['أيوب','شعيب']], ['عصر بني إسرائيل', ['موسى','هارون','ذو الكفل','داود','سليمان','إلياس','اليسع','يونس']], ['آخر أنبياء بني إسرائيل', ['زكريا','يحيى','عيسى']], ['الرسالة الخاتمة', ['محمد']],
];
const KIN = { 'إسماعيل': 'ابن إبراهيم', 'إسحاق': 'ابن إبراهيم', 'يعقوب': 'ابن إسحاق', 'يوسف': 'ابن يعقوب', 'لوط': 'ابن أخي إبراهيم', 'هارون': 'أخو موسى', 'سليمان': 'ابن داود', 'يحيى': 'ابن زكريا', 'عيسى': 'ابن مريم' };
const SIRA = [ ['بدء نزول الوحي','١٣ ق.هـ · ٦١٠م'],['انشقاق القمر','نحو ٥ ق.هـ'],['الجن يستمعون القرآن','١٠ من البعثة · ٦١٩م'],['الإسراء','نحو ١ ق.هـ (على المشهور)'],['المعراج','نحو ١ ق.هـ (على المشهور)'],['الهجرة والغار','١هـ · ٦٢٢م'],['تحويل القبلة','٢هـ'],['غزوة بدر','رمضان ٢هـ · ٦٢٤م'],['غزوة أُحد','شوال ٣هـ · ٦٢٥م'],['إجلاء بني النضير','٤هـ'],['زواج النبي','٥هـ'],['غزوة الأحزاب','شوال ٥هـ · ٦٢٧م'],['حادثة الإفك','٥ أو ٦هـ'],['صلح الحديبية','ذو القعدة ٦هـ · ٦٢٨م'],['فتح مكة','رمضان ٨هـ · ٦٣٠م'],['غزوة حنين','شوال ٨هـ'],['غزوة تبوك','رجب ٩هـ · ٦٣٠م'],['مسجد الضرار','٩هـ'],['التخيير والتحريم','٩هـ'],['المباهلة','٩ أو ١٠هـ'],['حجة الوداع','ذو الحجة ١٠هـ · ٦٣٢م'] ];
const prophetItem = name => { const c = T.find(x => x.id === 'anbiya'); const it = c.items.find(x => x.n.startsWith(name)); return it ? { c, it } : null; };
function timeline() {
  let tab = timeline.tab || 'qasas';
  if (tab === 'qasas') return timelineQ();
  const ak = T.find(x => x.id === 'akhbar');
  const body = tab === 'anbiya' ? ERAS.map(([era, ps]) => `<div class="ev era"><h3>${era}</h3></div>` + ps.map(nm => { const e = prophetItem(nm); if (!e) return ''; const ay = itemAyat(e.it); const ss = new Set(ay.map(i => Q.ayat[i][0]));
      return `<div class="ev"><h3><a data-open="anbiya|${esc(e.it.n)}" href="#t-anbiya">${esc(e.it.n)}</a>${e.it.c ? `<span class="chip acc">${n(e.it.c)} مرة</span>` : ''}<span class="chip">${n(ss.size)} سورة</span>${KIN[nm] ? `<span class="chip gold">${KIN[nm]}</span>` : ''}</h3><p style="margin:2px 0" class="small">${esc(e.it.d || '')}</p>${e.it.g ? `<p class="muted small" style="margin:0">${esc(e.it.g)}</p>` : ''}${ay[0] != null ? `<p class="muted small" style="margin:2px 0">أول ذكر في ترتيب المصحف: ${refLink(ay[0])}</p>` : ''}</div>`; }).join('')).join('')
    : SIRA.map(([nm, when]) => { const it = ak.items.find(x => x.n.startsWith(nm)); if (!it) return ''; return `<div class="ev"><h3><a data-open="akhbar|${esc(it.n)}" href="#t-akhbar">${esc(it.n)}</a><span class="chip gold">${when}</span><span class="chip">${esc(it.g || '')}</span></h3><p style="margin:2px 0" class="small">${esc(it.d || '')}</p><p class="muted small" style="margin:0">الآيات: ${it.r.slice(0, 3).map(([s, e]) => refLink(s) + (e > s ? '–' + n(Q.ayat[e][1]) : '')).join('، ')}</p></div>`; }).join('');
  V(`<div class="stack" style="max-width:900px"><div><div class="eyebrow">الخط الزمني</div><h1>${tab === 'anbiya' ? 'الأنبياء على ترتيب المؤرخين' : 'أحداث السيرة في القرآن'}</h1>
  <p class="lead">${tab === 'anbiya' ? 'ترتيب تقريبي على ما في «قصص الأنبياء» و«البداية والنهاية» لابن كثير. لا تُعرف تواريخ دقيقة لبعثة الأنبياء السابقين، ولذلك رُتّبوا في عصور لا في سنوات.' : 'الأحداث التي نزلت فيها آيات، بسنواتها على المشهور في كتب السيرة (سيرة ابن هشام، وزاد المعاد). وما فيه خلاف ذُكر معه.'}</p></div>
  ${tlSeg(tab)}
  <section class="panel"><div class="tl">${body}</div></section></div>`);
  $('#tlseg').onclick = e => { const b = e.target.closest('button'); if (!b) return; timeline.tab = b.dataset.t; timeline(); };
}

/* ================= الخط الزمني التفاعلي لقصص القرآن والأقوام والحضارات (#timeline)
   البيانات في mods/qtl.js، وكل مدخل موسوم «ثابت» (بنص القرآن أو إجماع) أو «اجتهاد غير جازم» مع بيان سببه. */
const TLQ = { lane: { p: 1, q: 1, v: 1 }, cert: 'all', q: '' };
const TLN = { p: ['الأنبياء', 'نبي'], q: ['الأقوام والحضارات', 'قوم أو حضارة'], v: ['أحداث وشخصيات', 'حدث أو شخصية'] };
const tlSeg = tab => `<div class="seg" id="tlseg" style="align-self:flex-start"><button aria-pressed="${tab === 'qasas'}" data-t="qasas">القصص والحضارات</button><button aria-pressed="${tab === 'anbiya'}" data-t="anbiya">الأنبياء</button><button aria-pressed="${tab === 'sira'}" data-t="sira">السيرة النبوية</button></div>`;
async function timelineQ() {
  const mine = curRoute;
  if (!TLD) { V(`<p class="muted">جارٍ تحميل الخط الزمني…</p>`); await atlasLoad(); if (curRoute !== mine) return; }
  if (!TLD) { V(`<div class="stack"><div class="note">تعذّر تحميل الخط الزمني. حاول مرة أخرى بعد قليل.</div>${tlSeg('qasas')}</div>`); $('#tlseg').onclick = e => { const b = e.target.closest('button'); if (!b) return; timeline.tab = b.dataset.t; timeline(); }; return; }
  const S = TLQ, EVs = TLD.ev, byId = Object.fromEntries(EVs.map(e => [e.id, e])), PL = PL_ALL;
  const shown = e => S.lane[e.l] && (S.cert === 'all' || S.cert === e.c) && (!S.q || norm(e.n + ' ' + e.d).includes(norm(S.q)));
  const rng = ([s, a, b]) => `<span class="tlq-r">${refLink(idxOf(s, a))}${b > a ? `<span>–${n(b)}</span>` : ''}</span>`;
  const card = e => { const pls = (e.pl || []).map(nm => PL.findIndex(p => p.n === nm)).filter(i => i >= 0);
    return `<article class="tlq-card ${e.l}${e.c === 'j' ? ' ij' : ''}" id="ev-${e.id}">
    <header><span class="tlq-k">${TLN[e.l][1]}</span><span class="tlq-c ${e.c}">${e.c === 'j' ? 'اجتهاد غير جازم' : 'ثابت'}</span></header>
    <h3><button type="button" class="tlq-t" aria-expanded="false" aria-controls="x-${e.id}">${esc(e.n)}</button></h3>
    <p class="tlq-d">${esc(e.d)}</p>
    ${e.est ? `<p class="tlq-est"><span>التاريخ التقريبي:</span> <span>${esc(e.est)}</span></p>` : ''}
    <div class="tlq-x" id="x-${e.id}" hidden>
      ${e.w ? `<p class="tlq-why"><b>لماذا هو اجتهاد؟</b> <span>${esc(e.w)}</span></p>` : ''}
      <div class="tlq-row"><b>الآيات:</b> ${e.ay.map(rng).join(' ')}</div>
      ${pls.length ? `<div class="tlq-row"><b>على الخريطة:</b> ${pls.map(i => `<a class="chip acc" href="#map" data-place="${i}">${esc(PL[i].n)}</a>`).join('')}</div>` : ''}
      ${(e.r || []).length ? `<div class="tlq-row"><b>مرتبط بـ:</b> ${e.r.map(id => `<a class="chip" data-tlq="${id}">${esc(byId[id].n)}</a>`).join('')}</div>` : ''}
      ${e.tp ? `<div class="tlq-row"><a class="btn ghost" data-open="${e.tp[0]}|${esc(e.tp[1])}" href="#t-${e.tp[0]}">افتح الموضوع في الفهرس</a></div>` : ''}
    </div></article>`; };
  const body = () => { const h = TLD.eras.map((er, i) => { const list = EVs.filter(e => e.e === i && shown(e)); if (!list.length) return '';
      return `<section class="tlq-era" id="era-${i}"><header><span class="tlq-en">${n(i + 1)}</span><div><h2>${er[0]}</h2><p class="muted small">${er[1]}</p></div></header>
      <div class="tlq-grid">${['p', 'q', 'v'].map(l => { const c = list.filter(e => e.l === l); return c.length ? `<div class="tlq-col ${l}">${c.map(card).join('')}</div>` : ''; }).join('')}</div></section>`; }).join('');
    return h || `<p class="muted">لا نتائج تطابق التصفية. جرّب إظهار كل الفئات.</p>`; };
  const nJ = EVs.filter(e => e.c === 'j').length;
  V(`<div class="stack tlq"><div><div class="eyebrow">الخط الزمني</div><h1>قصص القرآن مرتبةً على الأزمنة</h1>
    <p class="lead">${n(EVs.length)} مدخلاً من الأنبياء والأقوام والحضارات والأحداث، مرتبة في ${n(TLD.eras.length)} عصور، في ثلاثة مسارات متجاورة. اضغط اسم أي مدخل لتفتح آياته وارتباطاته بالخريطة وبغيره. ما ثبت بنص القرآن أو إجماع موسوم «ثابت»، وما كان ترتيبه أو تعيينه اجتهاداً موسوم «اجتهاد غير جازم» مع بيان سببه، وهو ${n(nJ)} مدخلاً.</p></div>
    ${tlSeg('qasas')}
    <div class="tlq-tools"><div class="mlay" id="tlf" role="group" aria-label="تصفية الخط الزمني">${Object.entries(TLN).map(([l, t]) => `<button type="button" class="chip l-${l}" aria-pressed="${!!S.lane[l]}" data-l="${l}">${t[0]}</button>`).join('')}
      <span class="tlq-sep"></span>${[['all', 'كل المداخل'], ['t', 'الثابت فقط'], ['j', 'الاجتهادي فقط']].map(([c, t]) => `<button type="button" class="chip" aria-pressed="${S.cert === c}" data-c="${c}">${t}</button>`).join('')}
      <input class="field" id="tlq" type="search" placeholder="ابحث في الخط الزمني" aria-label="بحث في الخط الزمني" value="${esc(S.q)}"></div>
      <nav class="tlq-eras" aria-label="العصور">${TLD.eras.map((er, i) => `<a class="chip" data-era="${i}">${er[0]}</a>`).join('')}</nav></div>
    <div id="tlq-body">${body()}</div>
    <p class="muted small">الأرقام والتواريخ المنسوبة إلى «مؤرخين» تقديرات من كتب التاريخ، لا من نص القرآن، وتُذكر للتوضيح وحدها. وما لم يرد فيه نص لا نجزم به.</p></div>`);
  $('#tlseg').onclick = e => { const b = e.target.closest('button'); if (!b) return; timeline.tab = b.dataset.t; timeline(); };
  const redraw = () => { $('#tlq-body').innerHTML = body(); };
  $('#tlf').onclick = e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.l) { S.lane[b.dataset.l] = S.lane[b.dataset.l] ? 0 : 1; b.setAttribute('aria-pressed', !!S.lane[b.dataset.l]); } else { S.cert = b.dataset.c; $$('#tlf [data-c]').forEach(x => x.setAttribute('aria-pressed', x.dataset.c === S.cert)); } redraw(); };
  let tm = 0; $('#tlq').oninput = e => { S.q = e.target.value; clearTimeout(tm); tm = setTimeout(redraw, 150); };
  const open = (el, on) => { const b = el.querySelector('.tlq-t'), x = el.querySelector('.tlq-x'); b.setAttribute('aria-expanded', on); x.hidden = !on; el.classList.toggle('open', on); };
  const focusEv = id => { const e = byId[id]; if (!e) return; if (!shown(e)) { S.lane = { p: 1, q: 1, v: 1 }; S.cert = 'all'; S.q = ''; $('#tlq').value = ''; $$('#tlf button').forEach(x => x.setAttribute('aria-pressed', x.dataset.l ? true : x.dataset.c === 'all')); redraw(); }
    const el = $('#ev-' + id); if (!el) return; open(el, true); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.add('hl'); setTimeout(() => el.classList.remove('hl'), 2600); };
  $('#tlq-body').onclick = e => { const t = e.target.closest('.tlq-t'); if (t) { const el = t.closest('.tlq-card'); open(el, !el.classList.contains('open')); return; } const r = e.target.closest('[data-tlq]'); if (r) focusEv(r.dataset.tlq); };
  $('.tlq-eras').onclick = e => { const a = e.target.closest('[data-era]'); if (!a) return; const el = $('#era-' + a.dataset.era); if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  if (timeline.focus) { const id = timeline.focus; timeline.focus = null; setTimeout(() => focusEv(id), 60); }
}

/* ================= knowledge graph */
const PPL = { 'نوح': ['قوم نوح'], 'هود': ['عاد'], 'صالح': ['ثمود'], 'لوط': ['قوم لوط'], 'شعيب': ['مدين وأصحاب الأيكة'], 'موسى': ['آل فرعون وقومه','بنو إسرائيل'], 'هارون': ['بنو إسرائيل'], 'يعقوب': ['بنو إسرائيل'], 'عيسى': ['بنو إسرائيل','النصارى'], 'سليمان': ['سبأ'], 'محمد': ['قريش','المهاجرون والأنصار','المنافقون','أهل الكتاب','الأعراب'], 'داود': ['بنو إسرائيل'] };
const FAM = [['إبراهيم','إسماعيل','أب'],['إبراهيم','إسحاق','أب'],['إسحاق','يعقوب','أب'],['يعقوب','يوسف','أب'],['إبراهيم','لوط','عم'],['موسى','هارون','أخ'],['داود','سليمان','أب'],['زكريا','يحيى','أب'],['يحيى','عيسى','ابن خالة']];
function buildGraph() {
  const nodes = [], edges = [], id = new Map();
  const add = (key, label, kind, info) => { if (!id.has(key)) { id.set(key, nodes.length); nodes.push({ key, label, kind, info, deg: 0 }); } return id.get(key); };
  const link = (a, b, t) => { edges.push([a, b, t]); nodes[a].deg++; nodes[b].deg++; };
  const an = T.find(x => x.id === 'anbiya');
  an.items.filter(it => it.c && !it.n.startsWith('شخصيات')).forEach(it => { const short = it.n.replace(/ عليه السلام| ﷺ/g, ''); const p = add('p:' + short, short, 'prophet', { cat: 'anbiya', name: it.n });
    const ss = new Map(); if (it.w && it.w.length) it.w.forEach(w => ss.set(surahOf[w], (ss.get(surahOf[w]) || 0) + 1)); else itemAyat(it).forEach(i => ss.set(Q.ayat[i][0], (ss.get(Q.ayat[i][0]) || 0) + 1));
    [...ss].sort((a, b) => b[1] - a[1]).slice(0, 3).forEach(([s, c]) => link(p, add('s:' + s, 'سورة ' + Q.surahs[s-1].name, 'surah', { surah: s }), `ذُكر فيها ${n(c)} مرة`));
    (PPL[short] || []).forEach(q => { const e = topicItem('aqwam', q); if (e) link(p, add('q:' + q, q, 'people', { cat: 'aqwam', name: e.it.n }), 'قومه أو أُرسل إليهم'); }); });
  FAM.forEach(([a, b, t]) => { if (id.has('p:' + a) && id.has('p:' + b)) link(id.get('p:' + a), id.get('p:' + b), t); });
  PLACES.forEach((pl, i) => { if (!pl.p.length) return; const x = add('l:' + i, pl.n, 'place', { place: i }); pl.p.forEach(pn => { if (id.has('p:' + pn)) link(id.get('p:' + pn), x, 'موضع دعوته أو خبره'); });
    pl.refs.forEach(([c, nm]) => { if (c === 'aqwam') { const e = topicItem(c, nm); if (e && id.has('q:' + nm)) link(id.get('q:' + nm), x, 'دياره'); } }); });
  return { nodes, edges };
}
let GR = null;
function graph() {
  if (!GR) { GR = buildGraph(); layout(GR); }
  const { nodes, edges } = GR;
  const KN = { prophet: 'نبي', people: 'قوم', place: 'مكان', surah: 'سورة' };
  V(`<div class="stack"><div><div class="eyebrow">شبكة المعرفة</div><h1>كيف تترابط القصص القرآنية</h1><p class="lead">${n(nodes.length)} عقدة و${n(edges.length)} علاقة: الأنبياء، وأقوامهم، وديارهم، والسور التي ذُكروا فيها أكثر من غيرها، وصلات القرابة بينهم. اضغط أي عقدة لإبراز علاقاتها وتفاصيلها.</p></div>
  <div class="legend">${Object.entries(KN).map(([k, l]) => `<span><span class="sw k-${k}"></span>${l}</span>`).join('')}</div>
  <div class="cols split">
    <div class="graphbox"><svg id="gsvg" viewBox="-520 -420 1040 840" aria-label="شبكة المعرفة"><g id="gg">
      ${edges.map(([a, b], j) => `<line data-e="${j}" x1="${nodes[a].x.toFixed(1)}" y1="${nodes[a].y.toFixed(1)}" x2="${nodes[b].x.toFixed(1)}" y2="${nodes[b].y.toFixed(1)}"/>`).join('')}
      ${nodes.map((d, i) => `<g class="nd" data-n="${i}" transform="translate(${d.x.toFixed(1)} ${d.y.toFixed(1)})"><circle r="${d.kind === 'prophet' ? 6 + Math.min(10, d.deg) : 6}" class="k-${d.kind}"/><text y="${d.kind === 'prophet' ? -12 - Math.min(10, d.deg) / 2 : -9}" text-anchor="middle">${esc(d.label)}</text></g>`).join('')}
    </g></svg></div>
    <section class="panel stack tight" id="ginfo"><h3>اضغط عقدة</h3><p class="muted small" style="margin:0">مثال: اضغط «موسى» لترى قومه وأماكنه والسور التي ورد فيها اسمه أكثر.</p>
      <div class="pill-row">${nodes.filter(d => d.kind === 'prophet').map(d => `<a class="chip acc" data-gn="${nodes.indexOf(d)}">${esc(d.label)}</a>`).join('')}</div></section>
  </div></div>`);
  const svg = $('#gsvg'), g = $('#gg'); let z = 1, tx = 0, ty = 0;
  const apply = () => g.setAttribute('transform', `translate(${tx} ${ty}) scale(${z})`);
  svg.addEventListener('wheel', e => { e.preventDefault(); z = Math.max(.6, Math.min(4, z * (e.deltaY < 0 ? 1.2 : .83))); apply(); }, { passive: false });
  let drag = null, moved = false;
  svg.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY, tx, ty]; moved = false; });
  svg.addEventListener('pointermove', e => { if (!drag) return; const r = svg.getBoundingClientRect(), f = 1040 / r.width; if (Math.abs(e.clientX - drag[0]) + Math.abs(e.clientY - drag[1]) > 4) { moved = true; svg.setPointerCapture(e.pointerId); } if (moved) { tx = drag[2] + (e.clientX - drag[0]) * f; ty = drag[3] + (e.clientY - drag[1]) * f; apply(); } });
  svg.addEventListener('pointerup', e => { drag = null; if (!moved) { const nd = e.target.closest('.nd'); if (nd) focusNode(+nd.dataset.n); } });
  $('#ginfo').onclick = e => { const c = e.target.closest('[data-gn]'); if (c) focusNode(+c.dataset.gn); };
}
function focusNode(i) {
  const { nodes, edges } = GR; const d = nodes[i]; const nb = new Set([i]); const rel = [];
  edges.forEach(([a, b, t], j) => { if (a === i || b === i) { nb.add(a); nb.add(b); rel.push([a === i ? b : a, t]); } });
  $$('#gg .nd').forEach(el => el.classList.toggle('dim', !nb.has(+el.dataset.n)));
  $$('#gg line').forEach(el => { const [a, b] = edges[+el.dataset.e]; const on = a === i || b === i; el.classList.toggle('on', on); el.classList.toggle('dim', !on); });
  const KN = { prophet: 'نبي', people: 'قوم', place: 'مكان', surah: 'سورة' };
  let open = '';
  if (d.info.cat) open = `<a class="btn pri" data-open="${d.info.cat}|${esc(d.info.name)}" href="#t-${d.info.cat}">افتح المدخل في الموسوعة</a>`;
  if (d.info.surah) open = `<a class="btn pri" href="#s${d.info.surah}">اقرأ السورة</a>`;
  if (d.info.place != null) open = `<a class="btn pri" href="#map" data-place="${d.info.place}">اعرضه على الخريطة</a>`;
  $('#ginfo').innerHTML = `<div class="eyebrow">${KN[d.kind]}</div><h2>${esc(d.label)}</h2><div class="list">${rel.map(([j, t]) => `<a class="row" data-gn="${j}"><span class="t"><span class="sw k-${nodes[j].kind}"></span>${esc(nodes[j].label)}</span><span class="muted small">${esc(t)}</span></a>`).join('')}</div><div class="toolbar">${open}<button class="btn" id="greset">إظهار الكل</button></div>`;
  $('#greset').onclick = () => { $$('#gg .nd,#gg line').forEach(el => el.classList.remove('dim', 'on')); };
}
function layout(G) { // Fruchterman-Reingold with gravity, deterministic seed
  const N = G.nodes.length, K = 55; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  G.nodes.forEach(d => { d.x = (rnd() - .5) * 600; d.y = (rnd() - .5) * 500; });
  let temp = 60;
  for (let it = 0; it < 500; it++) {
    const dx = new Float64Array(N), dy = new Float64Array(N);
    for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) { const a = G.nodes[i], b = G.nodes[j]; let x = a.x - b.x, y = a.y - b.y; const d = Math.max(1, Math.hypot(x, y)); const f = K * K / d; x = x / d * f; y = y / d * f; dx[i] += x; dy[i] += y; dx[j] -= x; dy[j] -= y; }
    for (const [i, j] of G.edges) { const a = G.nodes[i], b = G.nodes[j]; let x = a.x - b.x, y = a.y - b.y; const d = Math.max(1, Math.hypot(x, y)); const f = d * d / K; x = x / d * f; y = y / d * f; dx[i] -= x; dy[i] -= y; dx[j] += x; dy[j] += y; }
    G.nodes.forEach((d, i) => { const r = Math.hypot(d.x, d.y); dx[i] -= d.x * 0.9 * (1 + r / 300); dy[i] -= d.y * 1.1 * (1 + r / 300); const m = Math.max(1, Math.hypot(dx[i], dy[i])); d.x += dx[i] / m * Math.min(m, temp); d.y += dy[i] / m * Math.min(m, temp); });
    temp = Math.max(1, temp * 0.985);
  }
  const q = (arr, p) => { const s = [...arr].sort((a, b) => a - b); return s[Math.floor(p * (s.length - 1))]; };
  const sx = q(G.nodes.map(d => Math.abs(d.x)), .97) / 470, sy = q(G.nodes.map(d => Math.abs(d.y)), .97) / 380;
  G.nodes.forEach(d => { d.x = Math.max(-500, Math.min(500, d.x / sx)); d.y = Math.max(-400, Math.min(400, d.y / sy)); });
}

/* ================= ayah share card */
async function makeCard(i) {
  const a = Q.ayat[i]; const txt = ayahText(i);
  await document.fonts.load('48px "Amiri Quran"').catch(() => {}); await document.fonts.load('700 40px "Aref Ruqaa"').catch(() => {});
  const S = 1080, c = document.createElement('canvas'); c.width = S; c.height = S; const x = c.getContext('2d');
  x.fillStyle = '#1b2559'; x.fillRect(0, 0, S, S);
  x.strokeStyle = 'rgba(227,164,64,.55)'; x.lineWidth = 3; x.strokeRect(48, 48, S - 96, S - 96);
  x.fillStyle = '#e3a440'; [[120, 950, 14], [100, 905, 10], [88, 868, 7]].forEach(([cx, cy, r]) => { x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); });
  x.direction = 'rtl'; x.textAlign = 'center'; x.fillStyle = '#f5f2ea';
  let size = 64; const wrap = sz => { x.font = `${sz}px "Amiri Quran", "Amiri", serif`; const ws = txt.split(' '), lines = []; let cur = ''; for (const w of ws) { const t = cur ? cur + ' ' + w : w; if (x.measureText(t).width > S - 220 && cur) { lines.push(cur); cur = w; } else cur = t; } if (cur) lines.push(cur); return lines; };
  let lines = wrap(size); while (lines.length * size * 1.9 > 640 && size > 30) { size -= 4; lines = wrap(size); }
  const lh = size * 1.9, top = S / 2 - lines.length * lh / 2 + size * .6 - 30;
  lines.forEach((l, k) => x.fillText(l, S / 2, top + k * lh));
  x.font = '34px "Readex Pro", sans-serif'; x.fillStyle = '#e3a440'; x.fillText(`سورة ${Q.surahs[a[0]-1].name} · الآية ${n(a[1])}`, S / 2, S - 170);
  x.font = '700 44px "Aref Ruqaa", serif'; x.fillStyle = '#f5f2ea'; x.textAlign = 'left'; x.fillText('مشكاة', 120, 140);
  return new Promise(r => c.toBlob(r, 'image/png'));
}
async function cardDrawer(i) {
  openDrawer(`<div class="stack"><div><div class="eyebrow">${esc(ref(i))}</div><h2>بطاقة الآية</h2></div><p class="loading">جارٍ رسم البطاقة…</p></div>`);
  const blob = await makeCard(i); const url = URL.createObjectURL(blob);
  const fname = `آية-${Q.surahs[Q.ayat[i][0]-1].name}-${Q.ayat[i][1]}.png`;
  $('#sheet .loading').outerHTML = `<img class="cardprev" src="${url}" alt="بطاقة ${esc(ref(i))}"><div class="toolbar"><button class="btn pri" id="cardSave">حفظ الصورة</button>${navigator.canShare ? '<button class="btn" id="cardShare">مشاركة</button>' : ''}<button class="btn" id="cardCopy"><svg><use href="#i-copy"/></svg>نسخ نص الآية</button></div><p class="muted small" id="cardMsg" style="margin:0"></p>`;
  $('#cardCopy').onclick = () => copyText(`${ayahText(i)} ﴿${Q.surahs[Q.ayat[i][0]-1].name}: ${Q.ayat[i][1]}﴾`);
  $('#cardSave').onclick = async () => {
    if (IS_PWA) { const a = document.createElement('a'); a.href = url; a.download = fname; a.click(); return; }
    const dl = await claude?.use?.('downloads').catch(() => null);
    if (!dl) { $('#cardMsg').textContent = 'الحفظ غير متاح في هذا العرض. اضغط الصورة مطولاً واحفظها.'; return; }
    try { await dl.save({ filename: fname, data: blob }); } catch (e) { $('#cardMsg').textContent = 'لم تُحفظ الصورة.'; }
  };
  const sh = $('#cardShare'); if (sh) sh.onclick = async () => { const f = new File([blob], fname, { type: 'image/png' }); try { if (navigator.canShare({ files: [f] })) await navigator.share({ files: [f], text: ref(i) }); else throw 0; } catch (e) { $('#cardMsg').textContent = 'المشاركة غير متاحة هنا، احفظ الصورة ثم شاركها.'; } };
}

/* ================= settings */
/* ================= التثبيت بضغطة والعمل دون إنترنت */
let installEvt = null;
const APPK = LAB ? 'qlab' : 'mishkat';
const lsGet = k => { try { return localStorage.getItem(APPK + ':' + k); } catch (e) { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(APPK + ':' + k) : localStorage.setItem(APPK + ':' + k, v); } catch (e) {} };
/* زر «ثبّت التطبيق» أعلى كل صفحة وشريط بارز على الجوال: ضغطة واحدة تثبّت التطبيق أيقونةً على الجوال والكمبيوتر، ويختفيان بعد التثبيت أو عند الفتح من الأيقونة */
const isStandalone = () => { try { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: minimal-ui)').matches || matchMedia('(display-mode: window-controls-overlay)').matches || navigator.standalone === true || document.referrer.startsWith('android-app://'); } catch (e) { return false; } };
const instHidden = () => !IS_PWA || FILE_MODE || isStandalone() || (!installEvt && lsGet('installed') === '1');
function instTopShow() {
  const hide = instHidden(), b = $('#instTop'), bar = $('#instBar');
  if (b) { b.hidden = hide; b.classList.toggle('ready', !!installEvt); }
  if (bar) { const snooze = +(lsGet('barSnooze') || 0); bar.hidden = hide || Date.now() < snooze; }
}
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; lsSet('installed', null); instTopShow(); });
window.addEventListener('appinstalled', () => { installEvt = null; lsSet('installed', '1'); instTopShow(); toast(`ثُبّت ${BRAND} على جهازك، وتجده بين تطبيقاتك`); offlinePack(); });
async function installApp() {
  if (installEvt) { const e = installEvt; e.prompt(); const r = await e.userChoice.catch(() => null); if (r && r.outcome === 'accepted') { installEvt = null; lsSet('installed', '1'); instTopShow(); offlinePack(); } return; }
  const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
  const safariMac = !ios && /Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua), firefox = /Firefox|FxiOS/.test(ua), iosOther = ios && /CriOS|FxiOS|EdgiOS|GSA\//.test(ua);
  const step = (k, t) => `<li><span class="in-n">${n(k)}</span><span>${t}</span></li>`;
  const ios_ = `<h3>على آيفون وآيباد (سفاري)</h3><ol class="in-steps">${step(1, 'اضغط زر المشاركة <b>⬆︎</b> أسفل الشاشة أو أعلاها.')}${step(2, 'اختر <b>«إضافة إلى الشاشة الرئيسية»</b>.')}${step(3, `اضغط <b>«إضافة»</b>، فتظهر أيقونة ${BRAND} بين تطبيقاتك.`)}</ol>`;
  const apk = LAB ? '' : `<p class="in-apk"><a class="btn" href="android/mishkat.apk" download>تنزيل تطبيق أندرويد مباشرة (APK)</a></p>`;
  const and_ = `<h3>على أندرويد (كروم أو سامسونج)</h3><ol class="in-steps">${step(1, 'افتح قائمة المتصفح <b>⋮</b> أعلى الشاشة.')}${step(2, 'اختر <b>«تثبيت التطبيق»</b> أو <b>«إضافة إلى الشاشة الرئيسية»</b>.')}${step(3, `اضغط <b>«تثبيت»</b>، فتظهر أيقونة ${BRAND} بين تطبيقاتك.`)}</ol>${apk}`;
  const pc_ = `<h3>على الكمبيوتر (كروم أو إيدج)</h3><ol class="in-steps">${step(1, 'اضغط أيقونة التثبيت <b>⊕</b> في نهاية شريط العنوان، أو افتح القائمة <b>⋮</b>.')}${step(2, `اختر <b>«تثبيت ${BRAND}»</b>، وفي إيدج: التطبيقات ← تثبيت هذا الموقع كتطبيق.`)}${step(3, `يفتح ${BRAND} في نافذته الخاصة، وتجد أيقونته في قائمة البرامج وسطح المكتب.`)}</ol>`;
  const mac_ = `<h3>على ماك (سفاري)</h3><ol class="in-steps">${step(1, 'من قائمة <b>«ملف»</b> اختر <b>«إضافة إلى Dock»</b>.')}${step(2, `اضغط <b>«إضافة»</b>، فتظهر أيقونة ${BRAND} في شريط Dock.`)}</ol>`;
  const first = ios ? ios_ : android ? and_ : safariMac ? mac_ : pc_;
  const others = [ios_, and_, pc_, mac_].filter(x => x !== first).join('');
  openDrawer(`<div class="stack instsheet"><div class="in-head"><img src="icons/icon-192.png" alt="" width="64" height="64"><div><h2>ثبّت ${BRAND} على جهازك</h2><p class="muted small" style="margin:0">أيقونة على الشاشة تفتح التطبيق مباشرة في نافذته الخاصة، ويعمل كاملاً دون إنترنت بعد التثبيت. التثبيت مجاني ولا يحتاج إلى متجر.</p></div></div>
    ${iosOther ? '<p class="note">على آيفون يتم التثبيت من متصفح سفاري. انسخ الرابط وافتحه في سفاري، ثم اتبع الخطوات.</p>' : ''}
    ${firefox && !ios ? '<p class="note">متصفح فايرفوكس لا يدعم تثبيت التطبيقات على الكمبيوتر. افتح الموقع في كروم أو إيدج ثم اضغط زر التثبيت.</p>' : ''}
    ${first}<details class="in-more"><summary>طريقة التثبيت على الأجهزة الأخرى</summary>${others}</details></div>`);
}
/* حزمة العمل دون إنترنت: بعد التثبيت (أو عند الفتح من الأيقونة) تُنزَّل في الخلفية كل التفاسير والأحاديث والقصص ولغة الواجهة ومعاني لغتك، فيعمل التطبيق كاملاً دون اتصال */
const OFF_CACHE = APPK + '-data-v1';
/* ركن التفاسير وأسباب النزول: يُحمَّل عند أول فتحه من tafasir.js */
function tafasirOpen2(sn, an) {
  if (window.tafasirOpen) return tafasirOpen(sn, an);
  if (!tafasirOpen2.s) { V(`<p class="loading">جارٍ فتح الركن…</p>`); tafasirOpen2.s = document.createElement('script'); tafasirOpen2.s.src = 'tafasir.js'; document.head.appendChild(tafasirOpen2.s); }
  tafasirOpen2.s.addEventListener('load', () => tafasirOpen(sn, an), { once: true });
  tafasirOpen2.s.addEventListener('error', () => { tafasirOpen2.s.remove(); tafasirOpen2.s = null; V(`<p class="loading">تعذّر فتح الركن، تحقق من الاتصال ثم أعد المحاولة.</p>`); }, { once: true });
}
views.tafasir = () => tafasirOpen2(0, 0);
function offlineFiles() {
  const f = [...TF.flatMap(b => Array.from({ length: b.chunks }, (_, k) => `data/t/${b.key}/${k}.txt`)), ...Object.keys(HAD_BOOKS).map(k => `data/hadith/${k}.txt`), 'data/qasas.txt', 'tafasir.js', 'data/asbab.txt'];
  if (LANG !== 'ar') f.push(`data/i18n/${LANG}.json`, 'data/i18n/en.json');
  if (I18N.meanCode) f.push(`data/tr/${I18N.meanCode}.txt`);
  return [...new Set(f)];
}
function offlinePack(onProg) {
  if (!IS_PWA || FILE_MODE || !window.caches || !TF) return Promise.resolve(false);
  if (offlinePack.run) { if (onProg) offlinePack.cbs.push(onProg); return offlinePack.run; }
  offlinePack.cbs = onProg ? [onProg] : [];
  const files = offlineFiles(), sig = files.length + ':' + LANG, quiet = !onProg && lsGet('offline') === sig;
  const pill = $('#offPill');
  offlinePack.run = (async () => {
    try { await navigator.storage?.persist?.(); } catch (e) {}
    const cache = await caches.open(OFF_CACHE); let done = 0, failed = 0, i = 0;
    const tick = () => { done++; const p = Math.round(done / files.length * 100); offlinePack.cbs.forEach(cb => cb(done, files.length)); if (pill && !quiet) { pill.hidden = false; pill.textContent = `تجهيز ${BRAND} للعمل دون إنترنت… ${n(p)}٪`; } };
    const worker = async () => { while (i < files.length) { const f = files[i++]; try { if (!(await caches.match(f, { ignoreSearch: true }))) { const r = await fetch(f, { cache: 'no-cache' }); if (r.ok) await cache.put(f, r); else failed++; } } catch (e) { failed++; } tick(); } };
    await Promise.all((IS_IOS ? [1, 2] : [1, 2, 3, 4]).map(worker));
    if (pill) pill.hidden = true;
    if (!failed) { if (!quiet) toast(`${BRAND} جاهز الآن للعمل كاملاً دون إنترنت`); lsSet('offline', sig); }
    offlinePack.run = null; return !failed;
  })();
  return offlinePack.run;
}
/* الإصدار ٥: يبدأ تجهيز العمل دون إنترنت فور فتح الصفحة (جوالاً أو حاسوباً) دون انتظار التثبيت؛ يُستثنى من فعّل «توفير البيانات» في جهازه */
function offlineAuto() { const sd = !!(navigator.connection && navigator.connection.saveData); if (!IS_PWA || FILE_MODE || sd || navigator.onLine === false) return; if (IS_IOS) { /* آيفون: ذاكرة المتصفح محدودة؛ لا تنزيل خلفي لمئات الميغابايت أثناء التصفح داخل سفاري، بل بعد التثبيت على الشاشة الرئيسية وبعد استقرار الصفحة */ if (isStandalone()) setTimeout(() => offlinePack(), 15000); return; } setTimeout(() => offlinePack(), 600); }
/* بطاقة ترحيب عند أول فتح: المتصفحات تمنع التثبيت الصامت، فتُعرض نقرة واحدة تفتح نافذة التثبيت الأصلية (أندرويد وكروم وإيدج) أو دليل آيفون، وتُعاد بعد ١٤ يوماً إن أُجّلت */
function installWelcome() {
  if (!IS_PWA || FILE_MODE || instHidden() || Date.now() < +(lsGet('welcomeSnooze') || 0) || !$('#drawer').hidden || !/^#?(home)?$/.test(location.hash) || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '')) return;
  const snooze = () => lsSet('welcomeSnooze', String(Date.now() + 14 * 864e5));
  openDrawer(`<div class="stack instwel" style="text-align:center;width:100%;max-width:420px;margin:8vh auto 0"><img src="icons/icon-192.png" alt="" width="84" height="84" style="margin:auto;border-radius:20px;box-shadow:0 0 0 1px var(--line),0 10px 30px var(--glow)"><h2 style="margin:0">أهلاً بك في ${BRAND}</h2><p class="muted" style="margin:0">ثبّته مرة واحدة فيفتح من شاشتك مباشرة كأي تطبيق، ويعمل دون إنترنت.</p><button class="btn pri" id="welGo" type="button" style="min-height:52px;font-size:1.05rem">ثبّت ${BRAND} الآن</button><button class="btn" id="welLater" type="button">لاحقاً</button></div>`);
  $('#welGo').onclick = () => { snooze(); if (installEvt) { closeDrawer(); installApp(); } else installApp(); };
  $('#welLater').onclick = () => { snooze(); closeDrawer(); };
  $('#drawer').querySelectorAll('[data-close]').forEach(x => x.addEventListener('click', snooze, { once: true }));
}
function instBarInit() {
  setTimeout(installWelcome, 3500);
  const bar = $('#instBar'); if (!bar) return;
  $('#instBarGo').onclick = installApp;
  $('#instBarX').onclick = () => { lsSet('barSnooze', String(Date.now() + 3 * 864e5)); bar.hidden = true; };
}
function settings() {
  V(`<div class="stack" style="max-width:860px"><div><div class="eyebrow">الإعدادات</div><h1>الإعدادات والتنزيل</h1></div>
  <section class="panel stack tight"><h3>العرض</h3>
    <div class="toolbar"><span>الوضع:</span><div class="seg" id="thSeg">${[['auto','حسب الجهاز'],['light','فاتح'],['dark','داكن']].map(([k, l]) => `<button aria-pressed="${ST.prefs.theme === k}" data-t="${k}">${l}</button>`).join('')}</div></div>
    <div class="toolbar"><span>حجم خط المصحف:</span><div class="seg" id="szSeg">${[[0.9,'صغير'],[1,'متوسط'],[1.2,'كبير'],[1.45,'كبير جداً']].map(([k, l]) => `<button aria-pressed="${ST.prefs.size === k}" data-s="${k}">${l}</button>`).join('')}</div></div>
    <div class="toolbar"><span>التفسير الافتراضي:</span><select id="tfSel">${TF.map(b => `<option value="${b.key}" ${b.key === ST.prefs.tafsir ? 'selected' : ''}>${b.title}</option>`).join('')}</select></div></section>
  <section class="panel stack tight"><h3>التثبيت والعمل دون إنترنت</h3>
    ${IS_PWA ? `<p style="margin:0">بعد تثبيت التطبيق تُنزَّل التفاسير والأحاديث كلها تلقائياً في الخلفية، فيعمل كاملاً دون إنترنت. ويمكنك تنزيلها الآن من هذا الزر (نحو ٦٠ ميغابايت).</p>
      <div class="toolbar"><button class="btn pri" id="dlAll">تنزيل كل التفاسير للعمل دون إنترنت</button><span id="dlStat" class="muted small"></span></div><div class="meter"><i id="dlBar" style="width:0"></i></div>
      <div class="toolbar"><button class="btn" id="instBtn" ${instHidden() ? 'hidden' : ''}>ثبّت ${BRAND} على هذا الجهاز</button></div>
      <p class="muted small" style="margin:0">على آيفون: افتح الرابط في سفاري، ثم «مشاركة» ثم «إضافة إلى الشاشة الرئيسية». على أندرويد والكمبيوتر: زر التثبيت في المتصفح أو الزر أعلاه.</p>`
      : `<p style="margin:0">هذه هي النسخة المستضافة من التطبيق. توجد نسخة قابلة للتثبيت على الجوال والكمبيوتر تعمل دون إنترنت وتدعم التسميع بالصوت والاستماع للتلاوة.</p>`}
  </section>
  <section class="panel stack tight"><h3>بياناتك</h3><p class="muted small" style="margin:0">${cloud ? 'تقدّمك محفوظ في حسابك (خاص بك ولا يراه غيرك) ونسخة منه على هذا الجهاز.' : 'تقدّمك محفوظ على هذا الجهاز وحده.'} من «وردي وتقدّمي» تجد علامة التوقف وهدف القراءة اليومي.</p><div class="toolbar"><a class="btn" href="#wird">وردي وتقدّمي</a><a class="btn" href="#whatsnew">ما الجديد</a></div></section>
  <div id="dataMount"></div>
  <section class="panel small muted">الإصدار ${MK_VERSION} · ${IS_PWA ? 'النسخة المستقلة' : 'النسخة المستضافة'}</section></div>`);
  $('#thSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; ST.prefs.theme = b.dataset.t; applyPrefs(); save(); settings(); };
  $('#szSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; ST.prefs.size = +b.dataset.s; applyPrefs(); save(); settings(); };
  $('#tfSel').onchange = e => { ST.prefs.tafsir = e.target.value; save(); toast('حُفظ التفسير الافتراضي'); };
  progLoad('dataPanel', $('#dataMount'));
  const ib = $('#instBtn'); if (ib) ib.onclick = installApp;
  const da = $('#dlAll'); if (da) da.onclick = async () => {
    da.disabled = true; const ok = await offlinePack((d, t) => { $('#dlBar').style.width = (d / t * 100) + '%'; $('#dlStat').textContent = `${n(d)} من ${n(t)} ملفاً`; });
    $('#dlStat').textContent = ok ? 'اكتمل التنزيل. التفاسير والأحاديث كلها متاحة دون إنترنت.' : 'تعذّر تنزيل بعض الملفات. تحقق من الاتصال ثم أعد المحاولة.'; da.disabled = false;
  };
}
function applyPrefs() {
  const r = document.documentElement; if (ST.prefs.theme === 'auto') r.removeAttribute('data-theme'); else r.setAttribute('data-theme', ST.prefs.theme);
  document.documentElement.style.setProperty('--qs', ST.prefs.size);
  let st = $('#qsize'); if (!st) { st = document.createElement('style'); st.id = 'qsize'; document.head.appendChild(st); }
  st.textContent = `.ayah{font-size:calc(1.5rem * ${ST.prefs.size})}@media (max-width:640px){.ayah{font-size:calc(1.32rem * ${ST.prefs.size})}}`;
}

const CONTACT = `<section class="panel stack tight"><h2>التواصل</h2><p style="margin:0">يصدر تطبيق «مشكاة» عن <b>منجز</b>. للملاحظات والاقتراحات وتصحيح أي خطأ:</p><dl class="kv"><dt>البريد</dt><dd><span dir="ltr">munijizqa@gmail.com</span> <button class="btn ghost" data-copy="munijizqa@gmail.com">نسخ</button></dd><dt>الهاتف وواتساب</dt><dd><span dir="ltr">+974 5160 0498</span> <button class="btn ghost" data-copy="+97451600498">نسخ</button></dd></dl></section>`;
/* ================= about */
function about() {
  V(`<div class="stack" style="max-width:860px"><div><div class="eyebrow">المنهج والمصادر</div><h1>كيف بُنيت مشكاة</h1></div>
  <section class="panel stack"><h2>النص القرآني</h2><p style="margin:0">النص المعروض هو نص مصحف المدينة النبوية برواية حفص عن عاصم، من إصدار مجمع الملك فهد لطباعة المصحف الشريف (الإصدار ١٣). وقد قوبل رسم كل آية بنص مدونة القرآن العربية المبني على نسخة «تنزيل» الموثقة، فتطابقا في ${n(Q.ayat.length - 2)} آية، والفرق في الآيتين الباقيتين فرق في رسم الياء الصغيرة لا في القراءة.</p></section>
  <section class="panel stack"><h2>طريقة العدّ</h2><ul style="margin:0;padding-inline-start:1.2em">
   <li><b>الكلمة:</b> بحسب تقسيم مدونة القرآن الصرفية (${n(W.w.length)} كلمة). وتختلف كتب علوم القرآن في عدد الكلمات لاختلافها في عدّ الحروف المتصلة والمنفصلة.</li>
   <li><b>اللمّة:</b> الأصل المعجمي للكلمة. <b>الجذر:</b> الأصل الثلاثي أو الرباعي.</li>
   <li><b>الحرف:</b> حروف الرسم دون الحركات والعلامات، فبلغ المجموع ${n(Q.checks.letters)} حرفاً.</li></ul>
   <p class="note" style="margin:0">لا يُبنى على هذه الأعداد ما يُسمّى «الإعجاز العددي» دون منهج علمي منضبط، لأن نتائج العدّ تتغير بتغير طريقته.</p></section>
  <section class="panel stack"><h2>المزايا الذكية وحدودها</h2><ul style="margin:0;padding-inline-start:1.2em">
   <li><b>البحث بالمعنى:</b> يعمل على الجهاز نفسه، ويطابق كلماتك مع نص الآيات والتفسير الميسر بعد ردّها إلى أصولها، ويوسّعها بالجذور القرآنية وبقاموس مفاهيم. وهو ترتيب حسابي للقرب لا يغني عن التدبر.</li>
   <li><b>اسأل مشكاة:</b> ${IS_PWA ? 'مساعد بحث يجمع النصوص من داخل التطبيق ويرتبها، ولا يؤلف جواباً. ولا يُعتمد عليه في الفتوى.' : 'يجيب بنموذج لغوي من نصوص التطبيق فقط عبر أدوات بحث داخلية، ويذكر المواضع لتتحقق منها. ولا يُعتمد عليه في الفتوى.'}</li>
   <li><b>التسميع بالصوت:</b> يعتمد على خدمة التعرف على الكلام في المتصفح، وقد يخطئ في بعض الكلمات، فيُستعمل للمراجعة لا للإجازة.</li>
   <li><b>الأطلس والخط الزمني:</b> تعيين الأماكن غير المقطوع بها وترتيب الأنبياء تقريبيان، ونُبّه على ذلك في مواضعه.</li></ul></section>
  <section class="panel stack"><h2>كتب التفسير والمعاني</h2><div class="list">${TF.map(b => `<div class="row" style="cursor:default"><span class="t"><b>${b.title}</b> <span class="muted">· ${b.author}</span></span><span class="n">${n(b.covered)} آية</span></div>`).join('')}</div></section>
  <section class="panel stack"><h2>المصادر</h2><ul style="margin:0;padding-inline-start:1.2em">
   <li>مصحف المدينة النبوية، مجمع الملك فهد لطباعة المصحف الشريف.</li><li>Quranic Arabic Corpus (مدونة القرآن العربية)، جامعة ليدز، الإصدار ٠٫٤.</li><li>Tanzil Quran Text (النص الإملائي الموثق).</li>
   <li>التفاسير: الميسر، والميسر في غريب القرآن، والجلالين، والسعدي، والبغوي، وابن كثير، والطبري، والقرطبي.</li>
   <li>الخط الزمني: قصص الأنبياء والبداية والنهاية لابن كثير؛ سيرة ابن هشام؛ زاد المعاد لابن القيم.</li>
   <li>الخريطة: بيانات Natural Earth (ملك عام)، والتعيين على أقوال المفسرين والجغرافيين (معجم البلدان لياقوت الحموي).</li>
   ${IS_PWA ? '<li>التلاوة الصوتية: الشيخ مشاري العفاسي من موقع EveryAyah.</li>' : ''}</ul></section>${CONTACT}</div>`);
}





/* بيانات ASNAF في mods/asnaf.js: تُحمَّل عند أول فتح للقسم */
/* ================= أقسام الناس وأنواعهم في القرآن الكريم: التقسيمات الثلاثية الكبرى، والأبرار والفجار، والسعداء والأشقياء، ومن يحبهم الله ومن لا يحبهم، والمستضعفون، وأهل الكتاب، و«ومن الناس»
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الصحيحين المضمّنين (data/hadith)،
   ونقول المفسرين بلفظها من data/t؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function asnaf() {
  if (!needMod('asnaf')) return;
  if (!Q) return; // قبل اكتمال تحميل البيانات: يُعاد الرسم تلقائياً بعد التحميل
  const D = ASNAF, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah as-q"><span class="as-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num as-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const ayCard = it => `<article class="as-ay"><h3>${it.t}</h3><div class="u-ref">${refOf(it.r)}</div>
    <div class="as-ays">${ays(it.r)}</div><p class="as-note">${esc(it.n)}</p>
    <div class="as-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div></article>`;
  const hCard = h => `<article class="as-h" id="ash-${h.id}"><h3>${h.t}</h3>
    <blockquote class="as-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="as-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="as-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    ${h.gr ? `<p class="as-gr"><span>درجته</span> <em class="as-badge">${h.gr}</em></p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote as-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<p class="as-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption>
    <p class="as-note small">${esc(q.n)}</p></figure>`; };
  const body = c => { const hs = D.h.filter(h => h.ch === c.id), qs = D.q.filter(q => q.ch === c.id);
    return `<div class="as-grid">${c.ay.map(ayCard).join('')}</div>
      ${hs.length ? `<h3 class="as-sub"><svg><use href="#i-scroll"/></svg>من السنة الصحيحة</h3><div class="as-grid">${hs.map(hCard).join('')}</div>` : ''}
      ${qs.length ? `<h3 class="as-sub"><svg><use href="#i-book"/></svg>من أقوال المفسرين</h3><div class="as-grid">${qs.map(qCard).join('')}</div>` : ''}`; };
  const kinds = `<section class="panel as-kinds"><h2>التقسيمات الثلاثية الكبرى</h2>
    <div class="as-kgrid">${D.k.map((k, i) => { const ix = idxOf(k.r[0], k.r[1]); return `<div class="as-k as-k${i + 1}"><span class="as-kn">${n(i + 1)}</span><b>${k.t}</b><p>${esc(k.d)}</p>
      <span class="as-kay"><small>الشاهد</small> ${refLink(ix)}</span><span class="as-ko"><small>الأصناف</small> ${esc(k.o)}</span><a class="as-kgo" href="#asnaf" data-asj="${k.c}">اقرأ الباب</a></div>`; }).join('')}</div>
    <p class="muted small">${esc('لاحظ أن القرآن يقسّم الناس بالإيمان والعمل والمقاصد، لا بالأجناس والأنساب والأموال؛ فكل تقسيم فيه دعوة إلى الارتقاء من صنف إلى صنف أعلى.')}</p></section>`;
  V(`<div class="stack ulum as">
    <section class="u-hero as-hero"><span class="eyebrow">اكتشف وتأمّل</span><h1>أقسام الناس وأنواعهم في القرآن الكريم</h1>
      <p class="lead">كيف قسّم القرآن الناس: مؤمنين وكافرين ومنافقين، وسابقين وأصحاب يمين وأصحاب شمال، وظالماً لنفسه ومقتصداً وسابقاً بالخيرات، وأبراراً وفجاراً، وأصنافاً سمّاها بأوصافها، بالآيات والأحاديث الصحيحة وأقوال المفسرين.</p>
      <div class="as-stats"><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.h.length)}</b> <span>حديثاً</span></span><span><b class="num">${n(D.q.length)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>باباً</span></span></div></section>
    ${kinds}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#asnaf" data-asj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel as-ch" id="as-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${body(c)}</div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونصوص الأحاديث من الصحيحين المضمّنين بترقيمهما، ونقول المفسرين بلفظها من كتبهم المضمّنة مع حذف حواشي المحققين؛ أما التمهيدات والفوائد فصياغة موجزة.</p>
  </div>`);
  const go = el => { if (!el) return; const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-asj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#as-' + a.dataset.asj)); });
}
views.asnaf = asnaf;
if (!LAB) { const g = NAV.find(x => x[2] === 'p4'); if (g && !g[1].some(x => x[0] === 'asnaf')) g[1].splice(1, 0, ['asnaf', 'أقسام الناس في القرآن', 'i-asnaf', 1]); }

/* ================= أخبار الأولين والآخرين: analysis built from the topical encyclopedia (stories, nations, prophets, sira, unseen) */
const uniqAyat = items => [...new Set(items.flatMap(it => itemAyat(it)))];
const notLex = it => !it.n.startsWith('لفظ');
const barsHTML = (rows, cat) => { const mx = Math.max(...rows.map(r => r[1]), 1); return `<div class="hbars wide">${rows.map(([nm, v, label]) => `<a class="hbar" ${cat ? `data-open="${esc(cat)}|${esc(nm)}"` : ''}><span class="k">${esc(label || nm)}</span><i style="width:${(v / mx * 100).toFixed(1)}%"></i><em>${n(v)}</em></a>`).join('')}</div>`; };
const ayahQuote = (s, a, b = a) => { const i = idxOf(s, a), j = idxOf(s, b); const t = []; for (let k = i; k <= j; k++) t.push(ayahText(k)); return `<p class="ayah" data-from="${i}" data-to="${j}" style="margin:0">${esc(t.join(' ۝ '))} <a data-ayah="${i}" class="small">﴿${esc(Q.surahs[s-1].name)}: ${n(a)}${b > a ? '–' + n(b) : ''}﴾</a></p>`; };
const FATES = [
  ['قوم نوح', 'تكذيب نوح عليه السلام ألف سنة إلا خمسين عاماً', 'الطوفان والغرق', 29, 14],
  ['عاد', 'الاستكبار في الأرض والبطش', 'الريح الصرصر العاتية', 69, 6],
  ['ثمود', 'عقر الناقة وتكذيب صالح', 'الصيحة', 11, 67],
  ['قوم لوط', 'إتيان الفاحشة', 'قلب القرى والحجارة من سجيل', 11, 82],
  ['أصحاب مدين', 'التطفيف في الكيل والميزان', 'عذاب يوم الظلة', 26, 189],
  ['فرعون وجنوده', 'العلو والطغيان واستعباد بني إسرائيل', 'الغرق في اليم', 28, 40],
  ['قارون', 'البغي والاغترار بالمال', 'الخسف به وبداره', 28, 81],
  ['أصحاب الفيل', 'قصد هدم الكعبة', 'طير أبابيل ترميهم بحجارة من سجيل', 105, 4],
];
const FUT = {
  'نبوءات أخبر بها القرآن فتحققت': ['غلبة الروم بعد هزيمتهم', 'دخول المسجد الحرام آمنين', 'هزيمة جمع المشركين', 'مصير أبي لهب', 'حفظ القرآن', 'عصمة النبي ﷺ من الناس', 'ظهور الدين والاستخلاف في الأرض', 'العجز عن الإتيان بمثله'],
  'أشراط الساعة وعلاماتها': ['اقتراب الساعة', 'الدخان', 'دابة الأرض', 'يأجوج ومأجوج', 'نزول عيسى عليه السلام', 'طلوع بعض آيات الرب'],
  'مشاهد يوم القيامة': ['النفخ في الصور', 'زلزلة الساعة', 'تكوير الشمس وانفطار السماء وانشقاقها', 'القارعة', 'الحاقة', 'البعث والحشر', 'الميزان والحساب', 'تطاير الصحف', 'الشفاعة', 'الموت والبرزخ'],
  'المصير': ['صفة الجنة ونعيمها', 'صفة النار وعذابها'],
};
function fateLink(q) { const k = q.replace('أصحاب مدين', 'مدين').replace(' وجنوده', ''); for (const c of ['aqwam', 'qasas', 'anbiya']) { const r = topicItem(c, k) || (T.find(x => x.id === c).items.find(it => it.n.includes(k)) && { c: { id: c }, it: T.find(x => x.id === c).items.find(it => it.n.includes(k)) }); if (r) return `<a data-open="${c}|${esc(r.it.n)}">${q}</a>`; } return q; }
function awwalin() {
  const cat = id => T.find(c => c.id === id);
  const qs = cat('qasas').items.filter(notLex), an = cat('anbiya').items, aq = cat('aqwam').items, ak = cat('akhbar').items, mu = cat('mustaqbal').items;
  const storyAyat = uniqAyat(qs), futAyat = uniqAyat(mu.filter(notLex));
  const pct = x => (x / Q.ayat.length * 100).toLocaleString(LANG === 'ar' ? 'ar-EG' : 'en-US', { maximumFractionDigits: 1 });
  const bySurah = {}; storyAyat.forEach(i => { const s = Q.ayat[i][0]; bySurah[s] = (bySurah[s] || 0) + 1; });
  const topS = Object.entries(bySurah).sort((a, b) => b[1] - a[1]).slice(0, 10);
  const mk = storyAyat.filter(i => Q.surahs[Q.ayat[i][0]-1].type === 'مكية').length;
  const topQ = qs.map(it => [it.n, itemAyat(it).length]).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const topP = an.filter(it => it.c).map(it => [it.n, it.c, it.n.replace(' عليه السلام', '').replace(' عليهما السلام', '')]).sort((a, b) => b[1] - a[1]).slice(0, 12);
  const mi = name => mu.find(x => x.n === name);
  V(`<div class="stack" style="max-width:1000px"><div><div class="eyebrow">تحليل</div><h1>أخبار الأولين والآخرين</h1>
  <p class="lead">ما قصّه القرآن من أخبار الأمم الماضية، وما أخبر به من أحداث السيرة، وما أنبأ به من المستقبل وأخبار الغيب، محسوباً من الموسوعة الموضوعية في هذا التطبيق، وكل رقم يفتح آياته.</p></div>
  ${ayahQuote(12, 111)}
  <div class="grid tiles"><div class="tile"><b>${n(storyAyat.length)}</b><span>آية في القصص (${pct(storyAyat.length)}٪ من المصحف)</span></div><div class="tile"><b>${n(an.length)}</b><span>نبياً ورسولاً في الموسوعة</span></div><div class="tile"><b>${n(aq.length)}</b><span>قوماً وأمة</span></div><div class="tile"><b>${n(ak.length)}</b><span>حدثاً من السيرة</span></div><div class="tile"><b>${n(futAyat.length)}</b><span>آية في أخبار المستقبل والغيب</span></div></div>
  <h2 style="margin-bottom:0">الأولون</h2>
  <div class="grid split"><section class="panel stack tight"><h3>أكثر القصص حضوراً (بعدد الآيات)</h3>${barsHTML(topQ, 'qasas')}</section>
  <section class="panel stack tight"><h3>أكثر الأنبياء ذكراً (بعدد مرات ورود الاسم)</h3>${barsHTML(topP, 'anbiya')}</section></div>
  <section class="panel stack tight"><h3>أين رُويت القصص؟</h3>
    <p style="margin:0">${n(mk)} آية من آيات القصص في السور المكية (${(mk / storyAyat.length * 100).toLocaleString(LANG === 'ar' ? 'ar-EG' : 'en-US', { maximumFractionDigits: 0 })}٪)، و${n(storyAyat.length - mk)} في السور المدنية. فالقصص سمة القرآن المكي في مرحلة الدعوة والتثبيت.</p>
    <div class="meter"><i style="width:${(mk / storyAyat.length * 100).toFixed(1)}%;background:var(--saffron)"></i></div>
    <h4 style="margin:6px 0 0">السور الأكثر قصصاً</h4>${barsHTML(topS.map(([s, v]) => [s, v, 'سورة ' + Q.surahs[s-1].name]))}</section>
  <section class="panel stack tight"><h3>سنن الله في الأمم المكذّبة</h3>${ayahQuote(29, 40)}
    <div class="tablebox"><table class="wtable"><thead><tr><th>الأمة</th><th>ذنبها</th><th>عاقبتها</th><th>الآية</th></tr></thead><tbody>${FATES.map(([q, d, f, s, a]) => `<tr><td>${fateLink(q)}</td><td>${d}</td><td>${f}</td><td>${refLink(idxOf(s, a))}</td></tr>`).join('')}</tbody></table></div></section>
  <h2 style="margin-bottom:0">الآخرون</h2>
  <div class="grid split">${Object.entries(FUT).map(([h, names]) => `<section class="panel stack tight"><h3>${h}</h3><div class="list">${names.map(mi).filter(Boolean).map(it => `<a class="row" data-open="mustaqbal|${esc(it.n)}"><span class="t">${esc(it.n)}${it.d ? ` <span class="muted small">· ${esc(it.d)}</span>` : ''}</span><span class="n">${n(itemAyat(it).length)}</span></a>`).join('')}</div></section>`).join('')}</div>
  <section class="panel stack tight"><h3>أحداث السيرة التي نزل فيها القرآن</h3>${barsHTML(ak.map(it => [it.n, itemAyat(it).length]).sort((a, b) => b[1] - a[1]).slice(0, 12), 'akhbar')}</section>
  <div class="toolbar"><a class="btn" href="#timeline"><svg><use href="#i-time"/></svg>الخط الزمني</a><a class="btn" href="#map"><svg><use href="#i-map"/></svg>أطلس القرآن</a><a class="btn" href="#graph"><svg><use href="#i-graph"/></svg>شبكة المعرفة</a><a class="btn" href="#t-qasas">القصص القرآني كاملاً</a></div>
  <p class="muted small" style="margin:0">المصادر: ${esc(cat('qasas').src || '')} ${esc(cat('mustaqbal').src || '')} ${esc(cat('akhbar').src || '')}</p></div>`);
}

/* بيانات IJAZ في mods/ijaz.js: تُحمَّل عند أول فتح للقسم */
/* ================= الإعجاز العلمي في القرآن الكريم: آيات كونية وطبية وجيولوجية وفلكية، مبوّبة بمحاورها، بنص الآيات بخط المصحف (مجمع الملك فهد، الإصدار ١٨)
   وأقوال المفسرين بلفظها من كتبهم المضمّنة، ثم ما يقوله العلم اليوم (تلخيص بصياغتنا لحقائق مستقرة) مع درجة الربط وحدوده ومراجعه؛
   والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function ijaz() {
  if (!needMod('ijaz')) return;
  const D = IJAZ, enOn = LANG !== 'ar';
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const LVL = { z: ['معنى ظاهر يوافقه العلم', 'ok'], m: ['قراءة معاصرة مشهورة', 'gold'], x: ['ربط محل نقاش، لا يُجزم به', 'muted'] };
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah rs-q"><span class="rs-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num rs-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p></div>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(q.bt || (b ? b.title : q.bk))}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const hCard = h => `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="rs-en"><b>معنى النص بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <figcaption><b>${h.w}</b> · <span>نقل بلفظه من</span> <span>${esc(h.bt)}</span> · <span>حديث رقم</span> <span class="num">${AR(h.no)}</span></figcaption></figure>`;
  const tCard = (t, k) => { const [ll, lc] = LVL[t.lv];
    return `<details class="rs-p panel ij-t" id="ij-${t.id}" data-ch="${t.ch}" data-lv="${t.lv}"><summary><span class="u-n">${n(k)}</span><span class="rs-sn"><b class="u-t">${t.t}</b><span class="rs-e">${t.e}</span></span>
      <span class="rs-chips"><span class="rs-chip ${lc}">${ll}</span><span class="rs-chip muted"><span class="num">${n(t.q.length + (t.h || []).length)}</span> <span>نقلاً</span></span></span></summary>
    <div class="u-body stack tight">
      <h4 class="rs-h4">الآيات</h4>
      <div class="rs-grid">${t.ay.map(r => `<article class="rs-ay"><div class="u-ref">${refOf(r)}</div><div class="rs-ays">${ays(r)}</div></article>`).join('')}</div>
      <h4 class="rs-h4">أقوال المفسرين</h4>
      <div class="rs-grid">${t.q.map(qCard).join('')}${(t.h || []).map(hCard).join('')}</div>
      <h4 class="rs-h4">ما يقوله العلم اليوم <span class="rs-chip muted">تلخيص بصياغتنا لا نقل حرفي</span></h4>
      <p class="ij-sci">${t.sci}</p>
      <div class="rs-warn" role="note"><b>حدود الربط</b><p>${t.note}</p></div>
      <details class="ij-refs"><summary>المراجع العلمية للحقيقة العلمية</summary><ul>${t.refs.map(r => `<li class="notranslate" translate="no">${esc(r)}</li>`).join('')}</ul></details>
      <div class="rs-links"><a class="btn" href="#pa${idxOf(t.ay[0][0], t.ay[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div>
    </div></details>`; };
  let k = 0;
  const cross = [['t-ilm', 'الآيات الكونية في الموسوعة', 'كل الآيات الكونية والعلمية مفهرسة بموضوعها.'], ['ulum', 'علوم القرآن', 'إعجاز القرآن ووجوهه في علوم القرآن.'], ['hayawan', 'الحيوانات والطير في القرآن الكريم', 'النحل وسائر الكائنات في القرآن: آياتها وأقوال المفسرين.'], ['nabat', 'النبات في القرآن الكريم', 'النبات والماء والإنبات في القرآن: آياتها وأقوال المفسرين.'], ['wazifa', 'وظيفة الإنسان في القرآن', 'الوظيفة الوجودية للإنسان.']].filter(c => c[0] === 't-ilm' || typeof views[c[0]] === 'function');
  const cnt = v => D.tp.filter(t => t.lv === v).length;
  const note = `<div class="rs-warn" role="note"><b>تنبيه المنهج</b><p>القرآن كتاب هداية، وآياته الكونية دعوة إلى التفكر، وليس كتاب علوم تجريبية. فنقتصر هنا على ما استقر عليه العلم بثقة، ولا يُحمل النص على فرضية قابلة للتغير، ولا يُخرج اللفظ عن معناه في لغة العرب، ويُعرض الفهم المعاصر مع تفسير المفسرين ولا يُقدَّم عليه. وقد تحفّظ الشاطبي في «الموافقات» على حمل القرآن على علوم لم تعرفها العرب، وفصّل ابن عاشور في المقدمة الرابعة من «التحرير والتنوير»، وتوسّع آخرون؛ ولذلك بيّنّا لكل محور درجته. نصوص الآيات بلفظ مصحف المدينة وبخطه، وأقوال المفسرين والأحاديث مقتطعة بلفظها من كتبها المضمّنة في مشكاة، وتدل علامة «…» على حذف ما بين المقتطفات. أما «ما يقوله العلم اليوم» فتلخيص بصياغتنا لحقائق مثبتة في المراجع المذكورة، وليس نقلاً من عالم بعينه. هذا الباب للتدبّر والمدارسة، وليس فتوى.</p></div>`;
  V(`<div class="stack ulum rs ij">
    <section class="u-hero rs-hero"><span class="eyebrow">اكتشف وتأمّل</span><h1>الإعجاز العلمي في القرآن الكريم</h1>
      <p class="lead">آيات كونية وعلمية يذكرها الباحثون في الإعجاز العلمي. تُعرض كل آية بنصها بخط المصحف، ثم أقوال المفسرين بألفاظها في معناها، ثم ما يقوله العلم اليوم بإيجاز، ثم درجة الربط: أهو ظاهر يوافقه العلم، أم قراءة معاصرة مشهورة، أم محل نقاش لا يُجزم به.</p>
      <div class="rs-stats"><span><b class="num">${n(D.tp.length)}</b> <span>محور</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.nq)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    ${note}
    <div class="rs-chips2" role="group" aria-label="الدرجات"><button class="rs-chip ij-lv on" data-lv="">الكل: ${n(D.tp.length)}</button>${['z', 'm', 'x'].map(v => `<button class="rs-chip ${LVL[v][1]} ij-lv" data-lv="${v}">${LVL[v][0]}: ${n(cnt(v))}</button>`).join('')}</div>
    <div class="rs-links" role="group" aria-label="ينظر أيضاً"><b class="muted small">ينظر أيضاً</b> ${cross.map(c => `<a class="btn" href="#${c[0]}" title="${esc(c[2])}">${c[1]}</a>`).join('')}</div>
    <input class="field ij-find" type="search" placeholder="ابحث في المحاور" aria-label="ابحث في المحاور" autocomplete="off">
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#ijaz" data-ijj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel rs-ch ij-ch" id="ij-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="rs-plist">${D.tp.filter(t => t.ch === c.id).map(t => tCard(t, ++k)).join('')}</div></div></details>`).join('')}
    <section class="panel stack tight"><h2>مواضع شاعت في كتب الإعجاز ولم نُدرجها</h2><p class="small" style="margin:0">أعرضنا عن مواضع شاع ذكرها لضعف صلتها بالنص أو لعدم استقرار الحقيقة العلمية فيها، منها: ربط «ناصية كاذبة خاطئة» بالفص الجبهي، وربط تبديل الجلود بمستقبلات الألم، وربط «الجبال تمر مر السحاب» بدوران الأرض، وكل ما يُبنى على أعداد الحروف والكلمات. والمنهج الأسلم ألا يُقال إلا ما ثبت علمياً ودلّت عليه اللغة والتفسير.</p></section>
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، وأقوال المفسرين والأحاديث بلفظها من كتبها المضمّنة؛ أما عناوين المحاور وسطر «ما تعالجه الآيات» وفقرة «ما يقوله العلم اليوم» و«حدود الربط» فصياغتنا، ولا يُنسب إلى مفسّر قول لم يرد في كتابه.</p>
  </div>`);
  const go = el => { if (!el) return; let d = el.closest('details'); while (d) { d.open = true; d = d.parentElement && d.parentElement.closest('details'); } el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-ijj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#ij-ch-' + a.dataset.ijj)); });
  const f = $('.ij-find'); let lv = '';
  const apply = () => { const q = normAr(f.value);
    $$('.ij-t').forEach(t => { const ok = (!q || normAr(t.querySelector('summary').textContent).includes(q)) && (!lv || t.dataset.lv === lv); t.hidden = !ok; if ((q || lv) && ok) { const c = t.closest('.ij-ch'); if (c) c.open = true; } });
    $$('.ij-ch').forEach(c => { c.hidden = !!(q || lv) && ![...c.querySelectorAll('.ij-t')].some(t => !t.hidden); }); };
  if (f) f.oninput = apply;
  $$('.ij-lv').forEach(b => b.onclick = () => { lv = b.dataset.lv; $$('.ij-lv').forEach(x => x.classList.toggle('on', x === b)); apply(); });
}

/* بيانات JANNAH في mods/jannah.js: تُحمَّل عند أول فتح للقسم */
/* ================= وصف الجنة وأنواعها في القرآن الكريم: أسماؤها ومراتبها، وأنهارها وقصورها ونعيمها وأهلها، ورؤية الله ورضوانه، والطريق إليها
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الصحيحين المضمّنين (data/hadith)،
   ونقول المفسرين بلفظها من data/t؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function jannah() {
  if (!needMod('jannah')) return;
  const D = JANNAH, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah jn-q"><span class="jn-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num jn-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const ayCard = it => `<article class="jn-ay"><h3>${it.t}</h3><div class="u-ref">${refOf(it.r)}</div>
    <div class="jn-ays">${ays(it.r)}</div><p class="jn-note">${esc(it.n)}</p>
    <div class="jn-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a>${it.h ? `<a class="btn" href="#jannah" data-jnh="${it.h}">الحديث بتخريجه</a>` : ''}</div></article>`;
  const hCard = h => `<article class="jn-h" id="jnh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="jn-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="jn-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="jn-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    ${h.gr ? `<p class="jn-gr"><span>درجته</span> <em class="jn-badge">${h.gr}</em></p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote jn-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<p class="jn-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption>
    <p class="jn-note small">${esc(q.n)}</p></figure>`; };
  const body = c => { const hs = D.h.filter(h => h.ch === c.id), qs = D.q.filter(q => q.ch === c.id);
    return `<div class="jn-grid">${c.ay.map(ayCard).join('')}</div>
      ${hs.length ? `<h3 class="jn-sub"><svg><use href="#i-scroll"/></svg>من السنة الصحيحة</h3><div class="jn-grid">${hs.map(hCard).join('')}</div>` : ''}
      ${qs.length ? `<h3 class="jn-sub"><svg><use href="#i-book"/></svg>من أقوال المفسرين</h3><div class="jn-grid">${qs.map(qCard).join('')}</div>` : ''}`; };
  const names = `<section class="panel jn-names"><h2>أسماء الجنة في القرآن</h2>
    <div class="jn-ngrid">${D.k.map((k, i) => { const ix = idxOf(k.r[0], k.r[1]); return `<div class="jn-k" id="jnk-${k.id}"><span class="jn-kn">${n(i + 1)}</span><b>${k.t}</b><p>${esc(k.d)}</p>
      <div class="ayah jn-q jn-kq"><span class="jn-t">${esc(D.ay[ix] || ayahText(ix))}</span> <span class="num jn-n" data-ayah="${ix}">${AR(Q.ayat[ix][1])}</span></div>
      <span class="jn-kay"><small>الشاهد</small> ${refLink(ix)}</span></div>`; }).join('')}</div>
    <p class="muted small">${esc(D.kn)}</p></section>`;
  const tiers = `<section class="panel jn-tiers"><h2>مراتب الجنة</h2>
    <ol class="jn-tl">${D.tiers.map((t, i) => `<li class="jn-tr jn-tr${i + 1}"><span class="jn-tn">${n(i + 1)}</span><div><b>${t.t}</b><p>${esc(t.d)}</p><small><span>الدليل</span>: ${esc(t.ev)}</small></div></li>`).join('')}</ol>
    <p class="muted small">رسم تقريبي مبني على الآيات والأحاديث الصحيحة؛ والجنة أعظم من أن يحيط بها رسم.</p></section>`;
  V(`<div class="stack ulum jn">
    <section class="u-hero jn-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>وصف الجنة وأنواعها في القرآن الكريم</h1>
      <p class="lead">أسماء الجنة ومراتبها كما وردت في القرآن الكريم، وصفة أنهارها وقصورها وطعامها ولباسها وأهلها، وأعظم نعيمها رؤية الله ورضوانه، والطريق إليها، بالأحاديث الصحيحة وأقوال المفسرين.</p>
      <div class="jn-stats"><span><b class="num">${n(D.k.length)}</b> <span>اسماً</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.h.length)}</b> <span>حديثاً</span></span><span><b class="num">${n(D.q.length)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>باباً</span></span></div></section>
    ${names}
    ${tiers}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#jannah" data-jnj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel jn-ch" id="jn-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${body(c)}</div></details>`).join('')}
    <p class="jn-dua">اللهم إنا نسألك الفردوس الأعلى من الجنة.</p>
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونصوص الأحاديث من الصحيحين المضمّنين بترقيمهما، ونقول المفسرين بلفظها من كتبهم المضمّنة؛ أما التمهيدات والفوائد فصياغة موجزة. وأوصاف الجنة حق على حقيقتها، ولا يُعلم كُنهها إلا الله.</p>
  </div>`);
  const go = el => { if (!el) return; const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-jnj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#jn-' + a.dataset.jnj)); });
  $$('[data-jnh]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#jnh-' + a.dataset.jnh)); });
}
views.jannah = jannah;

/* ================= مختبر الأبحاث: gathers a topic's verses, word statistics, tafsir, sahih hadith and encyclopedia entries into a referenced, printable paper. Runs on the device only */
const HAD = {}; // name -> [{l, t, n}] with n the normalized text used for matching
const HAD_BOOKS = { bukhari: ['صحيح البخاري', 'ترقيم فتح الباري', 1], muslim: ['صحيح مسلم', 'ترقيم محمد فؤاد عبد الباقي', 1],
  abudawud: ['سنن أبي داود', 'ترقيم محمد محيي الدين عبد الحميد'], tirmidhi: ['جامع الترمذي', 'ترقيم أحمد محمد شاكر'], nasai: ['سنن النسائي (المجتبى)', 'ترقيم عبد الفتاح أبو غدة'], ibnmajah: ['سنن ابن ماجه', 'ترقيم محمد فؤاد عبد الباقي'] };
const HAD_SHORT = { bukhari: 'البخاري', muslim: 'مسلم', abudawud: 'أبو داود', tirmidhi: 'الترمذي', nasai: 'النسائي', ibnmajah: 'ابن ماجه' };
const gradeOf = (k, h) => { if (HAD_BOOKS[k][2]) return 'صحيح'; const own = k === 'tirmidhi' ? (h.t.replace(/[\u064B-\u0652]/g, '').match(/قال أبو عيسى:? ?(هذا حديث[^.]{0,60})/) || [])[1] : null;
  return [h.g ? esc(h.g) : 'لم يُذكر حكمه في المصدر', own ? `وقال الترمذي: «${esc(own.trim())}»` : ''].filter(Boolean).join('؛ '); };
const HSTOP = new Set('صلي الله عليه وسلم رسول النبي نبي قال قالت يقول فقال وقال حدثنا اخبرنا حدثني اخبرني عن ان في من ما لا علي الي ثم بن ابن ابي ابو رضي عنه عنها عنهم ذلك هذا هذه كان كانت اذا وهو هو هي الا او به له لها فيه يا انه انها انا وانا قد لقد فلما حتي ولا وما ومن وان فان قلت سمعت يعني اي'.split(' '));
const SAHIHAIN = ['bukhari', 'muslim'], SUNAN = ['abudawud', 'tirmidhi', 'nasai', 'ibnmajah'];
const ISNAD = /حدثنا|حدثني|اخبرنا|اخبرني|انبانا|سمعت فلانا/;
const SUFRX = '(?:تموه|يهما|يهم|يها|هما|كما|تما|تم|تن|يه|هم|هن|كم|نا|ها|ون|ين|ات|ان|وا|وه|ه|ي|ا|ت|ن)?';
let FORMROOT = null;
function formRoots() { // every surface stem in the mushaf -> the roots it carries, counted: resolves a typed word to its real Quranic root
  if (FORMROOT) return FORMROOT; FORMROOT = new Map();
  W.w.forEach(w => { if (w[2] < 0) return; for (const s of stems(w[0])) { let m = FORMROOT.get(s); if (!m) FORMROOT.set(s, m = new Map()); m.set(w[2], (m.get(w[2]) || 0) + 1); } });
  return FORMROOT;
}
const FRAME = new Set(['قران','القران','كريم','الكريم','بحث','دراسه','مفهوم','اثر','دور','اهميه','حكم','احكام','فضل','فضائل','ايات','ايه','موضوع','السنه','النبويه','الاسلام','منهج']);
const unitWords = u => { if (typeof u === 'number') return wordsByRoot.get(u) || []; const [, ri, ls] = u.split(':'); const L = new Set(ls.split(',').map(Number)); return (wordsByRoot.get(+ri) || []).filter(w => L.has(W.w[w][1])); };
const unitRoot = u => typeof u === 'number' ? u : +u.split(':')[1];
const unitLabel = u => typeof u === 'number' ? rootFmt(W.roots[u][0]) : [...new Set(unitWords(u).map(w => W.lemmas[W.w[w][1]][0]))].join('، ');
function topicRoots(q) {
  const FR = formRoots(); const words = norm(q).replace(/[^ء-ي ]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));
  const bare = w => w.replace(/^[وف]?(?:ال)?/, ''); const core = words.filter(w => !FRAME.has(w) && !FRAME.has(bare(w)));
  const out = [];
  for (const w of (core.length ? core : words)) { const tally = new Map();
    for (const s of stems(w)) { const m = FR.get(s); if (m) m.forEach((c, r) => tally.set(r, (tally.get(r) || 0) + c)); }
    if (!tally.size) { const ri = rootByKey.get(stem(w)); if (ri != null) tally.set(ri, 1); }
    const best = [...tally].sort((a, b) => b[1] - a[1])[0]; if (!best || out.some(u => unitRoot(u) === best[0])) continue;
    let unit = best[0];
    if (!out.length) { /* اللفظ الرئيس: إن كان جذره واسع المعاني (س م و: اسم وسماء) اقتصر البحث على صيغه هو */
      const st = new Set(stems(w)), ws = wordsByRoot.get(best[0]) || [], L = new Set(ws.filter(x => stems(W.w[x][0]).some(y => st.has(y))).map(x => W.w[x][1]));
      const cov = ws.filter(x => L.has(W.w[x][1])).length / Math.max(1, ws.length); if (L.size && cov < .3) unit = `L:${best[0]}:${[...L].join(',')}`; }
    out.push(unit); }
  return out;
}
const RX = new Map();
function rootRx(u) { // the root's real forms in the mushaf, and for a sound triliteral root also its regular derivations (تحاسدوا، محسود…)
  if (RX.has(u)) return RX.get(u); const ri = unitRoot(u);
  const r = norm(W.roots[ri][0]).replace(/[^ء-ي]/g, ''); const forms = new Set();
  unitWords(u).forEach(w => stems(W.w[w][0]).forEach(x => { if (x.length > 1) forms.add(x); }));
  const alt = [...forms].sort((a, b) => b.length - a.length);
  if (typeof u === 'number' && r.length === 3 && !/[اويءىئؤ]/.test(r) && new Set(r).size === 3) alt.push(`(?:است|مست|يست|تست|نست|ان|ت|م|ي|ن|ا)?${r[0]}[اوي]?${r[1]}[اوي]?${r[2]}`);
  const re = new RegExp(`(?:^| )(?:[وف]?[بكل]?(?:ال)?|[وف]?لل)(?:${alt.join('|')})${SUFRX}(?![ء-ي])`, 'g');
  RX.set(u, re); return re;
}
const hits = (s, re) => (s.match(re) || []).length;
async function hadithBook(k) { if (!HAD[k]) HAD[k] = gz(`data/hadith/${k}.txt`).then(rows => rows.map(([l, t, g]) => { const q = t.indexOf('"'); const clean = x => ' ' + norm(x).replace(/[^ء-ي ]/g, ' ').replace(/سوره \S+/g, ' ').replace(/\s+/g, ' ') + ' ';
    return { l, t, g: g || '', q, n: clean(t), m: q >= 0 ? clean(t.slice(q)) : clean(t) }; })).catch(e => { delete HAD[k]; throw e; }); return HAD[k]; }
function formRx(words) { const f = [...new Set(words.flatMap(stems).filter(x => x.length > 2))]; return f.length ? new RegExp(`(?:^| )(?:[وف]?[بكل]?(?:ال)?|[وف]?لل)(?:${f.join('|')})${SUFRX}(?![ء-ي])`, 'g') : null; }
const hadNum = l => String(l).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]); // أرقام الأحاديث تُكتب دون فواصل الآلاف
async function hadithSearch(rts, limit, q = '', books = SAHIHAIN, prx = null) { // a hadith counts when the topic's words occur in its text (matn), not only in its chain
  if (!rts.length && !prx) return { list: [], total: 0, rx: [] };
  const all = []; for (const k of books) for (const h of await hadithBook(k)) all.push([k, h]);
  const N = all.length, qw = norm(q).replace(/[^ء-ي ]/g, ' ').split(/\s+/).filter(w => w.length > 1 && !STOP.has(w));
  const dfOf = re => all.reduce((s, [, h]) => s + (h.m.search(re) >= 0 ? 1 : 0), 0);
  const res = rts.map(ri => { let re = rootRx(ri), d = dfOf(re);
    if (d > N * .04) { /* جذر كثير المعاني (بين = وسط وبيان): يُشترط لفظ السائل نفسه */ const own = formRx(qw.filter(w => unitRoot(topicRoots(w)[0] ?? -1) === unitRoot(ri))); if (own) { const d2 = dfOf(own); if (d2) { re = own; d = d2; } } }
    return [re, d]; });
  if (qw.some(w => /^(?:ال)?قران$/.test(w)) && rts.length) { const re = formRx(['قرآن', 'القرآن']); res.push([re, dfOf(re)]); }
  const need = Math.min(res.length, 2), out = [];
  for (const [k, h] of all) { if (h.l === 'م') continue; if (h.n.length < 320 && /بهذا الاسناد|بنحوه|بمثله|نحوه|مثله|بمعناه/.test(h.n)) continue; /* روايات الإسناد وحده لا متن لها */
    let got = 0, s = 0; res.forEach(([re, d]) => { const c = hits(h.m, re); if (!c) return; got++; s += Math.log(1 + N / (1 + d)) * (c * 2.2 / (c + 1.2 * (.3 + .7 * h.m.length / 600))); });
    const ph = prx ? hits(h.m, prx) : 0; if (ph) s += 25 + 5 * Math.min(ph, 3);
    if (/(?:^|؛ )الألباني: (?:ضعيف|منكر|موضوع|باطل|شاذ)/.test(h.g)) s *= .6;
    if (ph || got >= need) out.push([s + got * 3, k, h, ph]); }
  out.sort((a, b) => b[0] - a[0]);
  const bag = h => { if (!h.bg) { const i = h.n.search(/ (?:رسول الله|النبي|نبي الله) /), w = (i >= 0 ? h.n.slice(i) : h.n).split(' ').filter(x => x.length > 1 && !HSTOP.has(x)); h.bg = new Set(); for (let j = 0; j + 1 < w.length; j++) h.bg.add(w[j] + ' ' + w[j + 1]); } return h.bg; };
  const sim = (x, y) => { const m = Math.min(x.size, y.size); if (m < 6) return 0; let c = 0; (x.size < y.size ? x : y).forEach(w => { if ((x.size < y.size ? y : x).has(w)) c++; }); return c / m; };
  const sahabi = h => { if (h.sh === undefined) { const i = h.n.search(/ (?:رسول الله|النبي|نبي الله) /), pre = ' ' + (i >= 0 ? h.n.slice(0, i) : h.n.slice(0, 300)); const ms = [...pre.matchAll(/ (?:عن|سمع|سمعت|ان|انه|انها) ((?:ابي|ابو|ابن|عبد|ام|بنت) )?([ء-ي]{2,})/g)].filter(m => !HSTOP.has(m[2]) && !/^(?:كان|كانت|سمع|رجلا|رجل|امراه|ناسا)$/.test(m[2])); const m = ms[ms.length - 1];
      h.sh = m ? ((m[1] || '').replace('ابي', 'ابو') + m[2]).trim() : ''; } return h.sh; };
  const same = (a, b, x) => { const v = sim(a.bg || bag(a), b.bg || bag(b)); return v >= .6 || (v >= .38 && sahabi(a) && sahabi(a) === sahabi(b)); };
  const groups = []; /* روايات الحديث الواحد في الكتب المختلفة تُجمع في مدخل واحد بتخريجه */
  for (const r of out) { const b = bag(r[2]); const g = groups.find(g => g.mem.some(m => m.k === r[1] && m.h.l === r[2].l) || same(r[2], g.mem[0].h));
    if (g) { if (!g.mem.some(m => m.k === r[1] && m.h.l === r[2].l)) g.mem.push({ k: r[1], h: r[2], ph: r[3] }); g.ph = g.ph || r[3]; }
    else groups.push({ s: r[0], b, ph: r[3], mem: [{ k: r[1], h: r[2], ph: r[3] }] }); }
  const strong = groups.filter(g => g.ph).length >= 3; let use = strong ? groups.filter(g => g.ph) : groups;
  const ORD = Object.keys(HAD_BOOKS);
  for (const g of use.slice(0, limit)) for (const [k, h] of all) { if (h.l === 'م' || g.mem.some(m => m.k === k && m.h.l === h.l)) continue; if (same(g.mem[0].h, h)) g.mem.push({ k, h, ph: prx ? hits(h.m, prx) : 0 }); } /* تتمة التخريج: بقية روايات الحديث نفسه */
  for (const g of use.slice(0, limit)) for (const m of [...g.mem]) { /* رواية مختصرة تلي الحديث في كتابه («بهذا الحديث»، «بهذا الإسناد») تتبعه */
    const all2 = await hadithBook(m.k), j = all2.findIndex(h => h.l === m.h.l); for (let d = 1; d <= 3; d++) { const h = all2[j + d]; if (!h || h.n.length > 420 || (prx && hits(h.m, prx)) || !/بهذا الحديث|بهذا الاسناد|بنحوه|بمعناه|نحوه|مثله/.test(h.n)) break; if (!g.mem.some(x => x.k === m.k && x.h.l === h.l)) g.mem.push({ k: m.k, h, ph: 0 }); } }
  for (const g of use) g.mem = g.mem.filter((m, i, a) => a.findIndex(x => x.k === m.k && x.h.l === m.h.l) === i);
  const key = m => m.k + m.h.l;
  for (let i = 0; i < use.length; i++) for (let j = i + 1; j < use.length; j++) if (use[j].mem.some(m => use[i].mem.some(x => key(x) === key(m)))) { /* مدخلان يشتركان في رواية: حديث واحد */
    use[j].mem.forEach(m => { if (!use[i].mem.some(x => key(x) === key(m))) use[i].mem.push(m); }); use[i].ph = use[i].ph || use[j].ph; use.splice(j, 1); j = i; }
  for (let i = use.length - 1; i >= 0; i--) { const g = use[i]; if (g.mem.length !== 1) continue; const m = g.mem[0]; if (m.h.n.length > 420 || !/بهذا الحديث|بهذا الاسناد|بنحوه|بمعناه/.test(m.h.n)) continue;
    const host = use.find(o => o !== g && o.mem.some(x => x.k === m.k && +m.h.l - +x.h.l >= 1 && +m.h.l - +x.h.l <= 3)); if (host) { host.mem.push(m); use.splice(i, 1); } }
  const merged = use.filter(g => !(g.mem.length === 1 && g.mem[0].h.n.length < 420 && /بهذا الحديث|بهذا الاسناد/.test(g.mem[0].h.n) && use.some(o => o !== g && o.mem.some(x => x.k === g.mem[0].k && x.h.l === g.mem[0].h.l))));
  use.length = 0; use.push(...merged);
  const list = use.slice(0, limit).map(g => { const ms = g.mem.filter(m => !g.ph || m.ph); const rep = ms.reduce((a, m) => m.h.m.length > a.h.m.length ? m : a, ms[0]);
    return [g.s, rep.k, rep.h, g.ph, g.mem.sort((x, y) => ORD.indexOf(x.k) - ORD.indexOf(y.k) || x.h.l - y.h.l)]; });
  return { list, total: use.length, rx: [...res.map(([re]) => re), ...(prx ? [prx] : [])], phrase: groups.filter(g => g.ph).length, strong };
}
function topicCore(q) { // يحذف عبارة الإطار («في القرآن»، «من الكتاب والسنة») ليبقى الموضوع نفسه
  return norm(q).replace(/[^ء-ي ]/g, ' ').replace(/(?:^| )(?:في|من) (?:ال)?(?:قران|كتاب)(?: الكريم)?(?: و ?(?:ال)?سنه(?: النبويه)?)?(?= |$)/g, ' ')
    .replace(/(?:^| )(?:في|من) (?:ال)?سنه(?: النبويه)?(?= |$)/g, ' ').replace(/\s+/g, ' ').trim() || norm(q); }
function phraseRx(q) { // the topic as a phrase: its content words in order, with at most two words between (اسم الله الأعظم، باسمه الأعظم، الاسم الأعظم)
  const ws = topicCore(q).split(' ').filter(w => w.length > 1 && !STOP.has(w));
  if (ws.length < 2) return null;
  const f = w => `(?:[وف]?[بكل]?(?:ال)?|[وف]?لل)(?:${[...new Set(stems(w).filter(x => x.length > 1))].join('|')})(?:هما|هم|ها|كم|نا|ه|ي)?`;
  const pairs = []; for (let i = 0; i + 1 < ws.length; i++) pairs.push(`${f(ws[i])}(?: [ء-ي]+){0,2} ${f(ws[i + 1])}`);
  return new RegExp(`(?:^| )(?:${pairs.join('|')})(?![ء-ي])`, 'g');
}
let AYSH = null; const shText = t => norm(t).replace(/[^ء-ي ]/g, ' ').replace(/سماوات/g, 'سموات').replace(/\s+/g, ' ').trim().split(' ');
function citedAyat(texts) { // ayat quoted word for word inside hadith or commentary texts
  if (!AYSH) { AYSH = new Map(); Q.ayat.forEach((a, i) => { const w = shText(a[4]); for (let k = 0; k + 3 < w.length; k++) { const key = w.slice(k, k + 4).join(' '); (AYSH.get(key) || AYSH.set(key, []).get(key)).push(i); } }); }
  const sc = new Map(); for (const t of texts) { const w = shText(t), seen = new Set(); for (let k = 0; k + 3 < w.length; k++) { const ids = AYSH.get(w.slice(k, k + 4).join(' ')); if (!ids || ids.length > 4) continue; ids.forEach(i => { const key = i + ':' + k; if (!seen.has(key)) { seen.add(key); sc.set(i, (sc.get(i) || 0) + 1); } }); } }
  return [...sc].filter(([i, c]) => c >= Math.min(3, Math.max(1, shText(Q.ayat[i][4]).length - 3))).sort((a, b) => b[1] - a[1]).map(([i]) => i);
}
async function scholarsSay(prx, keys, st, per = 8) { // full-text search of the long commentaries for the topic phrase: what the scholars said about it, with its place
  const out = [];
  for (const key of keys) { const b = TF.find(x => x.key === key); if (!b) continue; const cand = [];
    for (let s = 1; s <= 114; s++) { if (s % 15 === 1) st(`جارٍ البحث في نص «${b.title}» كاملاً… (سورة ${n(s)} من ١١٤)`); let t; try { t = await tafsir(key, s); } catch (e) { continue; }
      for (const a of Object.keys(t)) { const tx = t[a]; if (!tx || norm(tx).replace(/[^ء-ي ]/g, ' ').search(prx) < 0) continue;
        const sents = String(tx).replace(/\[\[[^\]]*\]\]/g, '').replace(/([.؟!])\s+|\n+/g, (m, a) => (a || '') + '\u0001').split('\u0001').map(x => x.trim()).filter(Boolean);
        sents.forEach((x, j) => { const nx = ' ' + norm(x).replace(/[^ء-ي ]/g, ' ').replace(/\s+/g, ' ') + ' '; const h = hits(nx, prx); if (!h) return;
          const txt = [sents[j - 1], x, sents[j + 1]].filter(y => y && (y === x || !ISNAD.test(norm(y)))).join(' ');
          cand.push({ b, s, a: +a, t: cut(txt, 900), c: x, w: h + (ISNAD.test(nx) ? -.5 : 0) + (/قال|ذهب|اختلف|القول|الصحيح|العلماء/.test(nx) ? .5 : 0) }); }); } }
    const seen = new Map(), pick = [];
    for (const c of cand.sort((x, y) => y.w - x.w)) { const loc = c.s + ':' + c.a, k = seen.get(loc) || 0; if (k >= 2 || pick.some(p => p.t.slice(0, 80) === c.t.slice(0, 80))) continue; seen.set(loc, k + 1); pick.push(c); if (pick.length >= per) break; }
    out.push(...pick.sort((x, y) => x.s - y.s || x.a - y.a)); }
  return out;
}
function hadithShow(h, rts) { // the narrator's link to the Prophet, then the full matn, with the topic words marked
  const mark = s => { let o = esc(s); return o; };
  const chain = h.q > 0 ? h.t.slice(0, h.q) : ''; const tail = chain.length > 130 ? '… ' + chain.slice(chain.length - 130).replace(/^\S*\s/, '') : chain;
  const matn = h.q >= 0 ? h.t.slice(h.q) : h.t;
  return mark(tail) + markWords(cut(matn, 900), rts);
}
function markWords(text, rts) { // wraps words that belong to the topic's roots (or given patterns)
  const res = rts.map(x => x instanceof RegExp ? x : rootRx(x)); return text.split(/(\s+)/).map(p => { if (!p.trim()) return p; const nn = ' ' + norm(p).replace(/[^ء-ي]/g, '') + ' '; return res.some(re => nn.search(re) >= 0) ? `<mark>${esc(p)}</mark>` : esc(p); }).join('');
}
/* بيانات JAMAL في mods/jamal.js: تُحمَّل عند أول فتح للقسم */
/* ================= الصور الجمالية في القرآن الكريم: التصوير الفني (التشبيه والاستعارة والكناية والتشخيص)، والمشاهد الكونية ومشاهد القيامة وتصوير النفس، وذكر القرآن للجمال والزينة والصبر الجميل والصفح الجميل
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الكتب الستة المضمّنة (data/hadith)،
   ونقول المفسرين بلفظها من data/t؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
function jamal() {
  if (!needMod('jamal')) return;
  const D = JAMAL, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah jm-q"><span class="jm-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num jm-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const ayCard = it => `<article class="jm-ay"><h3>${it.t}</h3><div class="u-ref">${refOf(it.r)}</div>
    <div class="jm-ays">${ays(it.r)}</div><p class="jm-note"><b class="jm-lbl">وجه الصورة</b> ${esc(it.n)}</p>
    <div class="jm-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a>${it.h ? `<a class="btn" href="#jamal" data-jmh="${it.h}">الحديث بتخريجه</a>` : ''}</div></article>`;
  const hCard = h => `<article class="jm-h" id="jmh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="jm-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="jm-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="jm-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    ${h.gr || h.dg ? `<p class="jm-gr"><span>درجته</span> ${h.gr ? `<em class="jm-badge">${h.gr}</em>` : ''}${h.dg ? `<span class="jm-dg notranslate" translate="no">${esc(h.dg.replace(/[؛\s]+$/, ''))}</span>` : ''}</p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote jm-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<p class="jm-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption>
    <p class="jm-note small">${esc(q.n)}</p></figure>`; };
  const body = c => { const hs = D.h.filter(h => h.ch === c.id), qs = D.q.filter(q => q.ch === c.id);
    return `<div class="jm-grid">${c.ay.map(ayCard).join('')}</div>
      ${hs.length ? `<h3 class="jm-sub"><svg><use href="#i-scroll"/></svg>من السنة الصحيحة</h3><div class="jm-grid">${hs.map(hCard).join('')}</div>` : ''}
      ${qs.length ? `<h3 class="jm-sub"><svg><use href="#i-book"/></svg>من أقوال المفسرين</h3><div class="jm-grid">${qs.map(qCard).join('')}</div>` : ''}`; };
  const kinds = `<section class="panel jm-kinds"><h2>ألوان التصوير في القرآن</h2>
    <div class="jm-kgrid">${D.k.map((k, i) => { const ix = idxOf(k.r[0], k.r[1]); return `<div class="jm-k jm-k${i + 1}"><span class="jm-kn">${n(i + 1)}</span><b>${k.t}</b><p>${esc(k.d)}</p>
      <span class="jm-kay"><small>الشاهد</small> ${refLink(ix)}</span><span class="jm-ko">${esc(k.o)}</span><a class="jm-kgo" href="#jamal" data-jmj="${k.id}">اقرأ الباب</a></div>`; }).join('')}</div>
    <p class="muted small">${esc('أدوات بيانية درسها علماء البلاغة في القرآن، تجتمع كثيراً في الآية الواحدة؛ والمقصود منها جميعاً أن يُرى المعنى ويُحسّ، لا أن يُعلم فقط.')}</p></section>`;
  V(`<div class="stack ulum jm">
    <section class="u-hero jm-hero"><span class="eyebrow">ابحث وحقّق</span><h1>الصور الجمالية في القرآن الكريم</h1>
      <p class="lead">كيف يرسم القرآن المعنى صورةً حيّة: التشبيه والاستعارة والكناية والتشخيص، والمشاهد الكونية ومشاهد القيامة وتصوير النفس، مع ذكر القرآن للجمال والزينة والصبر الجميل والصفح الجميل، بأقوال المفسرين بلفظها.</p>
      <div class="jm-stats"><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.h.length)}</b> <span>حديثاً</span></span><span><b class="num">${n(D.q.length)}</b> <span>نقلاً</span></span><span><b class="num">${n(D.ch.length)}</b> <span>باباً</span></span></div></section>
    ${kinds}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#jamal" data-jmj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel jm-ch" id="jm-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${body(c)}</div></details>`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونصوص الأحاديث من الصحيحين المضمّنين بترقيمهما، ونقول المفسرين بلفظها من كتبهم المضمّنة في مشكاة (السعدي، والقرطبي، وابن كثير، والبغوي)؛ أما التمهيدات ووجوه الصور فصياغة موجزة. وتفسيرا الزمخشري (الكشاف) وابن عاشور (التحرير والتنوير) غير مضمّنين في مشكاة، فلم يُنقل عنهما.</p>
  </div>`);
  const go = el => { if (!el) return; const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-jmj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#jm-' + a.dataset.jmj)); });
  $$('[data-jmh]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#jmh-' + a.dataset.jmh)); });
}
views.jamal = jamal;
/* ================= أسماء الله الحسنى: كل اسم ورد لفظه في القرآن، بآيته بخط مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) ومعناه إجمالاً،
   ونقل المفسرين بلفظه من كتبهم المضمّنة؛ والأحاديث مقتطعة بلفظها من الكتب الستة المضمّنة. البيانات في mods/asma.js وتُبنى بسكربت من هذه المصادر. */
function asma() {
  if (!needMod('asma') || !needMod('asma99')) return;
  const D = ASMA, X = ASMA99, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah an-q"><span class="an-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num an-nm" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 5); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const tt = (a, e) => enOn ? `<span class="notranslate" translate="no" lang="en" dir="ltr">${esc(e)}</span>` : a;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote an-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    <figcaption><span>نقل بلفظه من</span> <b>${esc(b ? b.title : q.bk)}</b> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const ayCard = it => `<article class="an-ay"><h3>${enOn ? '' : it.t}${enOn ? `<span class="notranslate" translate="no" lang="en" dir="ltr">${esc(it.et)}</span>` : ''}</h3><div class="u-ref">${refOf(it.r)}</div>
    <div class="an-ays">${ays(it.r)}</div><p class="an-note">${enOn ? `<span class="notranslate" translate="no" lang="en" dir="ltr">${esc(it.en)}</span>` : esc(it.n)}</p>
    ${it.q ? qCard(it.q) : ''}
    <div class="an-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div></article>`;
  const hCard = h => `<article class="an-h" id="anh-${h.id}"><h3>${enOn ? '' : h.t}${enOn ? `<span class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.et)}</span>` : ''}</h3>
    <blockquote class="an-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="an-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="an-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    ${h.gr || h.dg ? `<p class="an-gr"><span>درجته</span> ${h.gr ? `<em class="an-badge${/ضعيف/.test(h.gr) ? ' warn' : ''}">${h.gr}</em>` : ''}${h.dg ? `<span class="an-dg notranslate" translate="no">${esc(h.dg.replace(/[؛\s]+$/, ''))}</span>` : ''}</p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${enOn ? `<span class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.ef)}</span>` : esc(h.f)}</p></div></article>`;
  const nCard = x => `<article class="an-n" id="an-${x.id}">
    <header><h3 class="an-ar notranslate" translate="no" lang="ar">${x.a}</h3>${enOn ? `<span class="an-e notranslate" translate="no" lang="en" dir="ltr">${esc(x.e)}</span>` : ''}</header>
    <p class="an-m"><b class="an-lbl">المعنى إجمالاً</b> ${enOn ? `<span class="notranslate" translate="no" lang="en" dir="ltr">${esc(x.em)}</span>` : esc(x.m)}</p>
    <div class="an-ays">${x.r.map(r => ays(r)).join('')}</div>
    <div class="u-ref">${x.r.map(r => refLink(idxOf(r[0], r[1]))).join(' · ')}</div>
    ${x.q ? qCard(x.q) : ''}
    <div class="an-links"><a class="btn" href="#pa${idxOf(x.r[0][0], x.r[0][1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div></article>`;
  const body = c => {
    if (NB[c.id]) return NB[c.id]();
    if (c.id === 'hadith' || c.id === 'sunna') return `<div class="an-grid">${D.h.filter(h => h.ch === c.id).map(hCard).join('')}</div>`;
    const ns = D.n.filter(x => x.c === c.id).concat((D.s || []).filter(x => x.c === c.id));
    return `${c.ay.length ? `<div class="an-grid">${c.ay.map(ayCard).join('')}</div>` : ''}${ns.length ? `<div class="an-grid">${ns.map(nCard).join('')}</div>` : ''}`; };
  /* ---- الأبواب الإضافية: القائمة التسعون، الأسماء المقترنة والمضافة، الفروق، القواعد (البيانات في mods/asma99.js) ---- */
  Object.keys(X.ay).forEach(k => { if (!D.ay[k]) D.ay[k] = X.ay[k]; });
  const CHS = D.ch.slice(0, 2).concat(X.ch, D.ch.slice(2));
  const bi = (a, e) => enOn ? `<span class="notranslate" translate="no" lang="en" dir="ltr">${esc(e)}</span>` : esc(a);
  const lbl = (a, e) => `<b class="an-lbl">${bi(a, e)}</b>`;
  const chips = rs => `<div class="an-rc">${rs.map(([s, a]) => `<a href="#pa${idxOf(s, a)}" class="num" title="${esc(ref(idxOf(s, a)))}">${num(s)}:${num(a)}</a>`).join('')}</div>`;
  const mw = c => c === 1 ? 'في موضع واحد' : c === 2 ? 'في موضعين' : c < 11 ? `في ${AR(c)} مواضع` : `في ${AR(c)} موضعاً`;
  const KIND = { Q: ['ورد لفظه في القرآن', 'Its wording is in the Quran'], V: ['ورد معناه في القرآن بالأفعال أو الإضافة', 'Its meaning is in the Quran through verbs or construct forms'], H: ['لم يرد لفظه اسماً في القرآن', 'Its wording is not a name in the Quran'] };
  const LST = { all: ['جميع مواضعه', 'All its places'], sel: ['مواضع منتقاة', 'Selected places'], ev: ['شواهد من القرآن على معناه', 'Quranic evidence for its meaning'] };
  const n99Card = x => `<article class="an-n an-n99" id="an99-${x.id}" data-fnd="${esc(x.a.replace(/[ً-ْ]/g, ''))}">
    <header><span class="an-no">${num(x.no)}</span><h3 class="an-ar notranslate" translate="no" lang="ar">${x.a}</h3>${enOn ? `<span class="an-e notranslate" translate="no" lang="en" dir="ltr">${esc(x.e)}</span>` : ''}</header>
    <p class="an-kind"><span class="an-badge${x.k === 'Q' ? '' : ' warn'}">${bi(KIND[x.k][0], KIND[x.k][1])}</span></p>
    <p class="an-m">${lbl('المعنى إجمالاً', 'The meaning in brief')} ${bi(x.m, x.em)}</p>
    ${x.f.length ? `<div class="an-ays">${x.f.map(r => ays([r[0], r[1]])).join('')}</div>` : ''}
    ${x.r.length ? `<details class="an-all"><summary>${bi(`${LST[x.ls][0]} (${AR(x.c)})`, `${LST[x.ls][1]} (${x.c})`)}</summary>${chips(x.r)}</details>`
      : `<p class="an-cnt">${bi(`ورد لفظ الجلالة ${AR(x.c)} مرة في القرآن الكريم، وبه تبدأ السور وتُختم الآيات.`, `The name Allah occurs ${x.c} times in the Quran.`)}</p>`}
    ${x.cid ? `<div class="an-links"><a class="btn" href="#asma" data-ann="${x.cid}">${bi('شرح الاسم ونقل المفسرين', 'Explanation and quotations from the commentators')}</a></div>` : ''}</article>`;
  const prCard = p => `<article class="an-n an-pr" id="anp-${p.id}"><header><h3 class="an-ar notranslate" translate="no" lang="ar">${p.a}</h3>${enOn ? `<span class="an-e notranslate" translate="no" lang="en" dir="ltr">${esc(p.e)}</span>` : ''}</header>
    <p class="an-m">${lbl('دلالة الاقتران', 'Significance of the pairing')} ${bi(p.d, p.ed)}</p>
    <p class="an-cnt">${bi(`ورد مقترناً ${mw(p.c)} من القرآن.`, `Paired in ${p.c} verses of the Quran.`)}</p>
    <div class="an-ays">${p.f.map(r => ays([r[0], r[1]])).join('')}</div>
    ${p.q ? qCard(p.q) : ''}
    ${p.c > p.f.length ? `<details class="an-all"><summary>${bi('كل مواضع الاقتران', 'All places of the pairing')}</summary>${chips(p.r)}</details>` : ''}
    <div class="an-links"><a class="btn" href="#asma" data-ann="${p.ia}">${bi('الاسم الأول', 'First name')}</a><a class="btn" href="#asma" data-ann="${p.ib}">${bi('الاسم الثاني', 'Second name')}</a></div></article>`;
  const mdCard = p => `<article class="an-n an-pr" id="anm-${p.id}"><header><h3 class="an-ar notranslate" translate="no" lang="ar">${p.a}</h3>${enOn ? `<span class="an-e notranslate" translate="no" lang="en" dir="ltr">${esc(p.e)}</span>` : ''}</header>
    <p class="an-m">${lbl('المعنى', 'Meaning')} ${bi(p.d, p.ed)}</p>
    <p class="an-cnt">${bi(`ورد ${mw(p.c)} من القرآن.`, `Found in ${p.c} ${p.c === 1 ? 'verse' : 'verses'} of the Quran.`)}</p>
    <div class="an-ays">${p.f.map(r => ays([r[0], r[1]])).join('')}</div>
    ${p.c > p.f.length ? `<details class="an-all"><summary>${bi('كل المواضع', 'All places')}</summary>${chips(p.r)}</details>` : ''}</article>`;
  const frCard = f => `<article class="an-n an-pr" id="anf-${f.id}"><header><h3 class="an-ar notranslate" translate="no" lang="ar">${f.t}</h3>${enOn ? `<span class="an-e notranslate" translate="no" lang="en" dir="ltr">${esc(f.et)}</span>` : ''}</header>
    <p class="an-m">${bi(f.d, f.ed)}</p>
    <div class="an-ays">${f.ay.map(r => ays([r[0], r[1]])).join('')}</div>
    ${f.q ? qCard(f.q) : ''}
    ${f.hd ? `<div class="an-links"><a class="btn" href="#asma" data-anh="${f.hd}">${bi('الحديث في ذلك', 'The related hadith')}</a></div>` : ''}</article>`;
  const qwCard = (q, i) => `<article class="an-n an-pr"><header><span class="an-no">${num(i + 1)}</span><h3 class="an-ar">${bi(q.t, q.et)}</h3></header>
    <p class="an-m">${bi(q.d, q.ed)}</p>
    <div class="an-ays">${q.ay.map(r => ays([r[0], r[1]])).join('')}</div>${q.q ? qCard(q.q) : ''}</article>`;
  const ihCard = x => `<article class="an-n an-pr"><header><h3 class="an-ar">${bi(x.t, x.et)}</h3></header><p class="an-m">${bi(x.d, x.ed)}</p></article>`;
  const NB = {
    ihsa: () => `<div class="an-grid">${X.ih.map(ihCard).join('')}</div><h3 class="an-sub">${bi('قواعد في الأسماء والصفات', 'Principles of names and attributes')}</h3><div class="an-grid">${X.qw.map(qwCard).join('')}</div>`,
    n99: () => `<div class="an-find-w"><input type="search" class="an-find" id="anFind" autocomplete="off" placeholder="${enOn ? 'Search a name in the list…' : 'ابحث عن اسم في القائمة…'}" aria-label="${enOn ? 'Search a name' : 'ابحث عن اسم'}"><span class="muted small" id="anFindN"></span></div>
      <p class="an-intro-n">${bi(`من القائمة ${AR(X.cq)} اسماً ورد لفظه في القرآن، و${AR(X.cv)} اسماً ورد معناه بالأفعال أو بالإضافة، و${AR(X.ch_)} أسماء لم يرد لفظها اسماً في القرآن.`, `Of the list, ${X.cq} names have their wording in the Quran, ${X.cv} have their meaning in the Quran through verbs or construct forms, and ${X.ch_} are not Quranic names by wording.`)}</p>
      <div class="an-grid" id="anList">${X.n99.map(n99Card).join('')}</div>`,
    muraj: () => `<div class="an-grid">${X.pr.map(prCard).join('')}</div>`,
    mudaf: () => `<div class="an-grid">${X.md.map(mdCard).join('')}</div>`,
    furuq: () => `<div class="an-grid">${X.fr.map(frCard).join('')}</div>`,
    hadith99: () => `<div class="an-grid">${X.h.map(hCard).join('')}</div>`,
  };
  const chT = c => enOn ? `<span class="notranslate" translate="no" lang="en" dir="ltr">${esc(c.et)}</span>` : c.t;
  const chD = c => enOn ? `<span class="notranslate" translate="no" lang="en" dir="ltr">${esc(c.ed)}</span>` : esc(c.d);
  V(`<div class="stack ulum an">
    <section class="u-hero an-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>أسماء الله الحسنى وصفاته</h1>
      <p class="lead">${bi("الأسماء الحسنى التسعة والتسعون بمعنى كل اسم ومواضعه في القرآن الكريم بآيات بخط المصحف مع التحقق من النص نفسه، والأسماء المركبة والمقترنة والمضافة، والفروق بين المتقارب منها، وفضل الإحصاء وقواعد الأسماء والصفات؛ ثم الأسماء التي ورد لفظها في القرآن وصفات الله العلى بآياتها ومعانيها وشرحها بنقل المفسرين بلفظه، بمنهج أهل السنة: إثبات بلا تكييف ولا تشبيه ولا تعطيل.", 'The ninety-nine beautiful names with the meaning of each name and its places in the Quran, with verses in the mushaf script and verification against the text itself; the paired, compound and construct names; the differences between close names; the merit of enumerating and the principles of names and attributes; then the names whose wording appears in the Quran and Allah\'s exalted attributes with their verses, meanings and commentators\' quotations, on the way of Ahl al-Sunnah: affirmation without asking how, without likening and without denial.')}</p>
      <div class="an-stats"><span><b class="num">${n(99)}</b> <span>${bi('اسماً في القائمة', 'names in the list')}</span></span><span><b class="num">${n(X.pr.length)}</b> <span>${bi('اسماً مقترناً', 'paired names')}</span></span><span><b class="num">${n(D.nn)}</b> <span>اسماً</span></span><span><b class="num">${n(D.ns)}</b> <span>صفة</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.h.length + X.h.length)}</b> <span>أحاديث</span></span><span><b class="num">${n(CHS.length)}</b> <span>أبواب</span></span></div></section>
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${CHS.map((c, i) => `<li><a href="#asma" data-anj="${c.id}"><span class="u-n">${n(i + 1)}</span>${chT(c)}</a></li>`).join('')}</ol></nav>
    <details class="panel an-chips"><summary><h2>فهرس الأسماء</h2></summary><div class="an-chipr">${D.n.map(x => `<a href="#asma" data-ann="${x.id}" class="notranslate" translate="no" lang="ar">${x.a}</a>`).join('')}</div></details>
    <details class="panel an-chips"><summary><h2>فهرس الصفات</h2></summary><div class="an-chipr">${D.s.map(x => `<a href="#asma" data-ann="${x.id}" class="notranslate" translate="no" lang="ar">${x.a}</a>`).join('')}</div></details>
    ${CHS.map((c, i) => `<details class="u-ch panel an-ch" id="an-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${chT(c)}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${chD(c)}</p>${body(c)}</div></details>`).join('')}
    <p class="muted small">الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث من الكتب المضمّنة في مشكاة بترقيمها ودرجتها كما في المصدر، ونقول المفسرين بلفظها من السعدي والبغوي وابن كثير والقرطبي. أما «المعنى إجمالاً» والتمهيدات فصياغة موجزة وليست نقلاً. وكتب ابن القيم وغيره في الأسماء الحسنى غير مضمّنة في مشكاة، فلم يُنقل عنها. والأسماء الحسنى لا تنحصر في عدد، وهذا القسم يقتصر على ما ورد لفظه في القرآن. وأبواب الصفات تثبت ما أثبته الله لنفسه في كتابه، ولا تخوض في كيفيتها ولا في مسائل الكلام المختلف فيها؛ ولم تُنقل فيها أقوال القرطبي في تأويل الصفات، لأن المنهج هنا منهج السلف. وقد نُقل في أبواب الصفات عن السعدي وابن كثير والبغوي، والأحاديث من الصحيحين.</p>
    <p class="muted small">${bi("قائمة التسعة والتسعين منقولة بلفظها وترتيبها من حديث الترمذي ٣٥٠٧ المضمّن في الموسوعة، وسردها ضعيف عند كثير من المحققين ومدرج في الحديث؛ والمعتمد أصل الحديث في الصحيحين، والأسماء الحسنى لا تنحصر في عدد. ومواضع الأسماء مرصودة من نص المصحف نفسه بلمّات الكلمات ثم روجعت الألفاظ المشتركة يدوياً لاستبعاد ما ورد منها في غير الله، كقول «رحيم» في وصف النبي ﷺ و«عليم» في غلام وساحر؛ وقد تختلف الأعداد عن إحصاءات أخرى بحسب شرط العدّ. وما وُسم بـ«شواهد» أو «مواضع منتقاة» فليس حصراً. أما المعاني والدلالات فصياغة موجزة وليست نقلاً، وما نُقل بلفظه فمعه اسم كتابه وموضعه. وكتب ابن القيم والزجاجي وأبي القاسم الأصبهاني في الأسماء الحسنى غير مضمّنة في الموسوعة فلم يُنقل عنها.", 'The list of ninety-nine is taken in its wording and order from al-Tirmidhi\'s hadith 3507 bundled in the encyclopedia; many verifiers consider its listing weak and inserted into the hadith, and the reliable basis is the core hadith in the two Sahihs; the beautiful names are not limited to a number. The places of the names are traced from the mushaf text itself by word lemmas, then shared wordings were reviewed by hand to exclude uses for other than Allah, such as "Rahim" describing the Prophet ﷺ or "Alim" for a boy and a sorcerer; counts may differ from other tallies according to the counting rule. Entries labelled "evidence" or "selected places" are not exhaustive. Meanings and significances are brief wording, not quotation, and what is quoted verbatim carries its book and place. The books of Ibn al-Qayyim, al-Zajjaji and al-Asbahani on the beautiful names are not bundled in the encyclopedia, so nothing was quoted from them.')}</p>
  </div>`);
  const go = el => { if (!el) return; const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-anj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#an-ch-' + a.dataset.anj)); });
  $$('[data-ann]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#an-' + a.dataset.ann)); });
  $$('[data-anh]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#anh-' + a.dataset.anh)); });
  const fnd = $('#anFind');
  if (fnd) fnd.oninput = () => { const q = fnd.value.replace(/[\u064B-\u0652ـ]/g, '').replace(/^ال/, '').trim(); let c = 0;
    $$('#anList .an-n99').forEach(el => { const ok = !q || el.dataset.fnd.replace(/^ال/, '').includes(q); el.hidden = !ok; if (ok) c++; });
    $('#anFindN').textContent = q ? (enOn ? c + ' results' : AR(c) + ' نتيجة') : ''; };
}
views.asma = asma;
/* ================= أمثال القرآن: الأمثال المضروبة في القرآن الكريم وشرحها وبلاغتها. الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه،
   ونقول المفسرين بلفظها من كتبهم المضمّنة، والأمثال النبوية بلفظها من الصحيحين. البيانات في mods/amthal.js وتُبنى بسكربت من هذه المصادر. */
function amthal() {
  if (!needMod('amthal')) return;
  const D = AMTHAL, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah am-q"><span class="am-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num am-nm" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 5); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const en = (cls, x) => `<span class="${cls} notranslate" translate="no" lang="en" dir="ltr">${esc(x)}</span>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote am-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    <figcaption><span>نقل بلفظه من</span> <b>${esc(b ? b.title : q.bk)}</b> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const mCard = (x, k) => `<article class="am-m" id="am-${x.id}"><header><span class="am-no">${n(k)}</span><h3>${enOn ? en('', x.et) : x.t}</h3></header><div class="u-ref">${refOf(x.r)}</div>
    <div class="am-ays">${ays(x.r)}</div>
    <p class="am-note"><b class="am-lbl">وجه التمثيل</b> ${enOn ? en('', x.en) : esc(x.n)}</p>
    ${x.q ? qCard(x.q) : ''}
    <div class="am-links"><a class="btn" href="#pa${idxOf(x.r[0], x.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div></article>`;
  const bk2 = h => h;
  const hCard = h => `<article class="am-h" id="amh-${h.id}"><h3>${enOn ? en('', h.et) : h.t}</h3>
    <blockquote class="am-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="am-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="am-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    ${h.gr ? `<p class="am-gr"><span>درجته</span> <em class="am-badge">${h.gr}</em></p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${enOn ? en('', h.ef) : esc(h.f)}</p></div></article>`;
  let k = 0;
  const body = c => c.id === 'sunna' ? `<div class="am-grid">${D.h.map(hCard).join('')}</div>` : `<div class="am-grid">${c.m.map(x => mCard(x, ++k)).join('')}</div>`;
  const chT = c => enOn ? en('', c.et) : c.t;
  V(`<div class="stack ulum am">
    <section class="u-hero am-hero"><span class="eyebrow">ابحث وحقّق</span><h1>أمثال القرآن</h1>
      <p class="lead">الأمثال المضروبة في القرآن الكريم: كل مثل بآياته بخط المصحف ووجه التمثيل فيه، وشرحه بنقل المفسرين بلفظه، وما يفسّره من الأمثال النبوية في الصحيحين.</p>
      <div class="am-stats"><span><b class="num">${n(D.nm)}</b> <span>مثلاً</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.h.length)}</b> <span>أحاديث</span></span><span><b class="num">${n(D.ch.length)}</b> <span>أبواب</span></span></div></section>
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#amthal" data-amj="${c.id}"><span class="u-n">${n(i + 1)}</span>${chT(c)}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel am-ch" id="am-ch-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${chT(c)}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${enOn ? en('', c.ed) : esc(c.d)}</p>${body(c)}</div></details>`).join('')}
    <p class="muted small">الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونقول المفسرين بلفظها من كتبهم المضمّنة في مشكاة (السعدي والبغوي وابن كثير والقرطبي)، والأحاديث من الصحيحين بترقيمهما. أما التمهيدات و«وجه التمثيل» فصياغة موجزة وليست نقلاً. وبعض الأمثال لا نقل معها لأن العبارة المناسبة لم تُوجد في كتب التفسير المضمّنة، فلم يُنقل شيء غير ثابت.</p>
  </div>`);
  const go = el => { if (!el) return; const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-amj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#am-ch-' + a.dataset.amj)); });
}
views.amthal = amthal;
/* ================= التفسير الموضوعي (#mawdui)
   فهرس موضوعات (التوحيد، الأخلاق، القصص، الأحكام) مربوطة بآياتها، وفي كل موضوع طبقتا «التعمق بالرأي» و«اللطائف والاستنباطات»؛
   النقول بلفظها من كتب التفسير المضمّنة (data/t) وموسومة بنوعها واسم الكتاب والمؤلف، وتُبنى بسكربت من هذه المصادر فلا يُكتب نص منسوب باليد.
   mawduiOf(i): المواضيع التي تحوي الآية i، لتُربط بها صفحة الآية. */
/* بيانات MAWDUI في mods/mawdui.js: تُحمَّل عند أول فتح للقسم (وبـ mawduiLoad() لصفحة الآية) */
const MW_TYPE = { 'ترجيح': 'بالرأي المحمود', 'استنباط': 'استنباط', 'نظر واستنباط': 'نظر واستنباط', 'لطيفة': 'لطيفة', 'فائدة': 'فائدة', 'لطيفة واستنباط': 'لطيفة واستنباط' };
let MW_BY = null;
const mawduiLoad = () => window.MAWDUI ? Promise.resolve(window.MAWDUI) : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'mods/mawdui.js'; s.onload = () => ok(window.MAWDUI); s.onerror = () => no(new Error('mawdui')); document.head.appendChild(s); });
function mawduiOf(i) {
  if (!window.MAWDUI) return [];
  if (!MW_BY) { MW_BY = new Map(); window.MAWDUI.forEach(th => th.tp.forEach(t => t.r.forEach(([s, a, b]) => { for (let k = a; k <= b; k++) { const ix = idxOf(s, k); if (ix >= 0) (MW_BY.get(ix) || MW_BY.set(ix, []).get(ix)).push({ th: th.id, thT: th.t, id: t.id, t: t.t }); } }))); }
  return MW_BY.get(i) || [];
}
function mawdui() {
  if (!needMod('mawdui')) return;
  const MAWDUI = window.MAWDUI;
  const nT = MAWDUI.reduce((t, h) => t + h.tp.length, 0), nQ = MAWDUI.reduce((t, h) => t + h.tp.reduce((u, p) => u + p.q.length + p.l.length, 0), 0);
  const nA = new Set(MAWDUI.flatMap(h => h.tp.flatMap(p => p.r.flatMap(([s, a, b]) => { const o = []; for (let k = a; k <= b; k++) o.push(idxOf(s, k)); return o; })))).size;
  const rng = ([s, a, b]) => { const o = [], last = Math.min(b, a + 3); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayahHTML(i, null, false)); }
    return `<div class="mw-r"><div class="u-ref">${refLink(idxOf(s, a))}${b > a ? `<span>–${n(b)}</span>` : ''}</div><div class="th-ay">${o.join('')}</div>${b > last ? `<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>` : ''}</div>`; };
  const quote = (x, kind) => { const [bk, s, a, tag, tx] = x, b = TF.find(z => z.key === bk) || { title: bk, author: '' };
    return `<figure class="qs-quote mw-q mw-${kind}"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(tx)}${/[.؟!)\]»]\s*$/.test(tx) ? '' : ' …'}</blockquote>
    <figcaption><span class="mw-tag"><span>${MW_TYPE[tag] || tag}</span> · <span>${esc(b.title)}</span></span><span class="muted">${esc(b.author)}</span><span>عند تفسير</span> ${refLink(idxOf(s, a))}</figcaption></figure>`; };
  const topicBody = t => `<p class="u-intro">${esc(t.d)}</p>
    <section class="mw-lay"><h3 class="mw-st"><span class="mw-ln">${n(9)}</span>آيات الموضوع مجموعة</h3><div class="mw-rs">${t.r.map(rng).join('')}</div></section>
    ${t.q.length ? `<section class="mw-lay"><h3 class="mw-st"><span class="mw-ln">${n(7)}</span>التعمق بالرأي</h3><p class="muted small">ترجيحات المفسرين واستنباطاتهم وتحرير أقوالهم في آيات الموضوع، منقولة بلفظها.</p>${t.q.map(x => quote(x, 'q')).join('')}</section>` : ''}
    ${t.l.length ? `<section class="mw-lay"><h3 class="mw-st"><span class="mw-ln">${n(10)}</span>اللطائف والاستنباطات</h3><p class="mw-warn small"><b>تنبيه:</b> اجتهاد من المفسر لا يُجزم به، يُستأنس به ولا يُبنى عليه حكم.</p>${t.l.map(x => quote(x, 'l')).join('')}</section>` : ''}`;
  V(`<div class="stack ulum mw">
    <section class="u-hero mw-hero"><span class="eyebrow">اقرأ وتدبّر</span><h1>التفسير الموضوعي</h1>
      <p class="lead">فهرس موضوعات القرآن في التوحيد والأخلاق والقصص والأحكام، كل موضوع بآياته مجموعةً في موضع واحد، ثم طبقة «التعمق بالرأي» وطبقة «اللطائف والاستنباطات» من أمهات التفسير بألفاظها، وكل نقل موسوم بنوعه واسم الكتاب والمؤلف.</p>
      <div class="mw-stats"><span><b class="num">${n(MAWDUI.length)}</b> <span>أبواب</span></span><span><b class="num">${n(nT)}</b> <span>موضوعاً</span></span><span><b class="num">${n(nA)}</b> <span>آية</span></span><span><b class="num">${n(nQ)}</b> <span>نقلاً</span></span></div></section>
    <div class="panel mw-find"><label for="mwq">ابحث في الموضوعات</label><input id="mwq" type="search" placeholder="مثال: الصبر، يوسف، الربا، الحج" autocomplete="off"><div id="mwn" class="muted small" aria-live="polite"></div></div>
    <nav class="panel mw-index" aria-label="فهرس الموضوعات"><h2>فهرس الموضوعات</h2><div class="mw-ix">${MAWDUI.map(h => `<div class="mw-ixc mw-${h.id}"><h3><svg><use href="#${h.ic}"/></svg>${h.t}</h3><ol>${h.tp.map(t => `<li><a href="#mawdui" data-mwj="${h.id}-${t.id}">${t.t}</a></li>`).join('')}</ol></div>`).join('')}</div></nav>
    ${MAWDUI.map(h => `<section class="mw-th mw-${h.id}" id="mwth-${h.id}"><h2 class="mw-h2"><svg><use href="#${h.ic}"/></svg>${h.t}</h2><p class="muted">${esc(h.d)}</p>
      ${h.tp.map((t, i) => `<details class="u-ch panel mw-tp" id="mw-${h.id}-${t.id}" data-s="${esc(h.t + ' ' + t.t + ' ' + t.d)}"><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${t.t}</span><span class="meta"><span class="chip">${n(t.r.reduce((c, [, a, b]) => c + b - a + 1, 0))} آية</span></span></summary><div class="u-body stack tight">${topicBody(t)}</div></details>`).join('')}</section>`).join('')}
    <p class="muted small">الآيات من المصحف المضمّن، والنقول بحروفها من كتب التفسير المضمّنة: جامع البيان للطبري، وتفسير ابن كثير، والجامع لأحكام القرآن للقرطبي، وتيسير الكريم الرحمن للسعدي، ومعالم التنزيل للبغوي؛ وتمهيد كل موضوع صياغة موجزة. ما يُنقل في «اللطائف» اجتهاد المفسر لا يُجزم به.</p>
  </div>`);
  const go = el => { if (!el) return; el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-mwj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#mw-' + a.dataset.mwj)); });
  const inp = $('#mwq'), nf = $('#mwn');
  inp.oninput = () => { const q = norm(inp.value.trim()); let c = 0;
    $$('.mw-tp').forEach(d => { const hit = !q || norm(d.dataset.s).includes(q); d.hidden = !hit; if (hit) c++; });
    $$('.mw-th').forEach(s => { s.hidden = ![...s.querySelectorAll('.mw-tp')].some(d => !d.hidden); });
    nf.textContent = q ? (c ? `${n(c)} موضوعاً مطابقاً` : 'لا موضوع مطابق، جرّب كلمة أخرى.') : ''; };
}
views.mawdui = mawdui;
/* ================= الناسخ والمنسوخ ومتشابه الآيات، والسيرة النبوية والغزوات، والأحاديث الأربعون النووية
   البيانات في mods/naskh.js و mods/sira.js و mods/arbain.js وتُحمَّل عند أول فتح للقسم (وهي ضمن التخزين المسبق للعمل دون إنترنت).
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الكتب المضمّنة (data/hadith)،
   ونقول المفسرين بلفظها من data/t؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد. */
const SX_FILES = { ARBAIN: 'mods/arbain.js', NASKH: 'mods/naskh.js', SIRA: 'mods/sira.js' }, SX_LOAD = {};
function sxReady(key) {
  if (window[key]) return true;
  if (!SX_LOAD[key]) SX_LOAD[key] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = SX_FILES[key]; s.onload = ok; s.onerror = () => { delete SX_LOAD[key]; no(); }; document.head.appendChild(s); });
  V(`<div class="stack ulum"><section class="panel"><p class="muted" role="status">جارٍ فتح القسم…</p></section></div>`);
  SX_LOAD[key].then(() => route(), () => V(`<div class="stack ulum"><section class="panel"><p class="muted" role="alert">تعذّر تحميل القسم؛ تحقق من الاتصال ثم أعد المحاولة.</p></section></div>`));
  return false;
}
function sxKit(D) {
  const enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah jm-q"><span class="jm-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num jm-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] && r[2] !== r[1] ? `<span>–${n(r[2])}</span>` : ''}`;
  const ayCard = it => `<article class="jm-ay"><h3>${esc(it.t)}</h3><div class="u-ref">${refOf(it.r)}</div>
    <div class="jm-ays">${ays(it.r)}</div><p class="jm-note"><b class="jm-lbl">وجه الدلالة</b> ${esc(it.n)}</p>
    <div class="jm-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a></div></article>`;
  const hCard = (h, id) => `<article class="jm-h" ${id ? `id="${id}"` : ''}><h3>${esc(h.t)}</h3>
    <blockquote class="jm-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn && h.en ? `<div class="jm-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="jm-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    ${h.gr || h.dg ? `<p class="jm-gr"><span>درجته</span> ${h.gr ? `<em class="jm-badge">${h.gr}</em>` : ''}${h.dg ? `<span class="jm-dg notranslate" translate="no">${esc(h.dg.replace(/[؛\s]+$/, ''))}</span>` : ''}</p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote jm-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption></figure>`; };
  const sub = (icon, t, inner) => inner ? `<h3 class="jm-sub"><svg><use href="#${icon}"/></svg>${t}</h3><div class="jm-grid">${inner}</div>` : '';
  const go = el => { if (!el) return; const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  const wire = () => { $$('[data-sxj]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#' + a.dataset.sxj)); }); };
  return { enOn, AR, num, ayLine, ays, refOf, ayCard, hCard, qCard, sub, wire, bk };
}
/* ---------- الأحاديث الأربعون النووية ---------- */
function arbain() {
  if (!sxReady('ARBAIN')) return;
  const D = window.ARBAIN; D.ay = D.ay || {}; const K = sxKit(D), by = {}; D.h.forEach(h => by[h.n] = h);
  const card = nn => { const h = by[nn];
    if (!h) { const o = D.no[nn]; return `<article class="jm-h ar-no" id="ar-${nn}"><h3><span class="ar-num">${K.num(nn)}</span> ${esc(o.t)}</h3><p class="muted">${esc(o.d)}</p></article>`; }
    return K.hCard({ ...h, t: h.t }, 'ar-' + nn).replace('<h3>', `<h3><span class="ar-num">${K.num(nn)}</span> `); };
  V(`<div class="stack ulum jm ar">
    <section class="u-hero jm-hero"><span class="eyebrow">احفظ وتعبّد</span><h1>الأحاديث الأربعون النووية</h1>
      <p class="lead">جوامع الكلم التي جمعها الإمام النووي، كل حديث بمتنه بلفظ كتب السنة المضمّنة في مشكاة وبتخريجه ودرجته، مع شرح موجز لفقهه ومعناه بالإنجليزية.</p>
      <div class="jm-stats"><span><b class="num">${n(D.h.length)}</b> <span>حديثاً بنصه</span></span><span><b class="num">${n(D.ch.length - 1)}</b> <span>أبواب</span></span><span><b class="num">${n(42)}</b> <span>حديثاً مع حديثَي ابن رجب</span></span></div></section>
    <details class="panel u-index sx-idx" open><summary><h2>الفهرس</h2></summary><div class="sx-idxg">${D.ch.map((c, i) => `<details${i === 0 ? ' open' : ''}><summary>${c.t} <em>${n(c.ids.length)}</em></summary><ol>${c.ids.map(k => `<li><a href="#arbain" data-sxj="ar-${k}"><span class="u-n">${n(k)}</span>${esc((by[k] || D.no[k]).t)}</a></li>`).join('')}</ol></details>`).join('')}</div></details>
    ${D.ch.map((c, i) => `<details class="u-ch panel jm-ch" id="arc-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p><div class="jm-grid">${c.ids.map(card).join('')}</div></div></details>`).join('')}
    <p class="muted small">متون الأحاديث مقتطعة بلفظها من صحيح البخاري وصحيح مسلم وجامع الترمذي وسنن أبي داود وسنن ابن ماجه المضمّنة في مشكاة بترقيمها، ودرجات السنن من أقوال المحققين المثبتة في الكتب نفسها. وقد رتّبنا الأحاديث في أبواب موضوعية مع إبقاء رقم كل حديث في «الأربعين النووية». أما الحديثان ٣٠ و٤١ فليسا في الكتب الستة المضمّنة، فلم يُورد نصهما. والعناوين والفوائد المختصرة صياغة موجزة لا تُنسب إلى النووي.</p>
  </div>`);
  K.wire();
}
views.arbain = arbain;
/* ---------- الناسخ والمنسوخ ومتشابه الآيات ---------- */
function naskh() {
  if (!sxReady('NASKH')) return;
  const D = window.NASKH, K = sxKit(D), pairN = D.p.length;
  const AR = K.AR;
  const cases = D.ch.find(c => c.cs).cs;
  const caseCard = (c, i) => `<article class="panel sx-case" id="nk-${c.id}"><h3><span class="u-n">${K.num(i + 1)}</span> ${esc(c.t)}</h3>
    <div class="sx-cols">${c.x.map(r => `<div class="sx-col"><div class="u-ref">${K.refOf(r)}</div><div class="jm-ays">${K.ays(r)}</div></div>`).join('')}</div>
    <p class="jm-note">${esc(c.n)}</p>
    ${K.sub('i-scroll', 'من السنة', c.h.map(h => K.hCard(h)).join(''))}${K.sub('i-book', 'من أقوال المفسرين', c.q.map(K.qCard).join(''))}</article>`;
  const diff = (s, fl) => { const w = s.split(' '); return w.map((x, i) => fl[i] ? `<mark class="sx-df">${esc(x)}</mark>` : esc(x)).join(' '); };
  const pairCard = (p, i) => { const ia = idxOf(p.a[0], p.a[1]), ib = idxOf(p.b[0], p.b[1]);
    return `<article class="panel sx-pair" id="nk-p${i}"><h3><span class="u-n">${K.num(i + 1)}</span> ${esc(ref(ia))} ⟷ ${esc(ref(ib))}</h3>
    <div class="sx-cols"><div class="sx-col"><div class="u-ref">${refLink(ia)}</div><div class="ayah jm-q"><span class="jm-t">${diff(D.ay[ia], p.fa)}</span> <span class="num jm-n">${AR(p.a[1])}</span></div></div>
    <div class="sx-col"><div class="u-ref">${refLink(ib)}</div><div class="ayah jm-q"><span class="jm-t">${diff(D.ay[ib], p.fb)}</span> <span class="num jm-n">${AR(p.b[1])}</span></div></div></div>
    <p class="jm-note"><b class="jm-lbl">تنبيه الحفظ</b> ${esc(p.n)}</p></article>`; };
  const chBody = c => {
    if (c.cs) return c.cs.map(caseCard).join('');
    return `<div class="jm-grid">${(c.ay || []).map(K.ayCard).join('')}</div>${K.sub('i-scroll', 'من السنة الصحيحة', (c.h || []).map(h => K.hCard(h)).join(''))}${K.sub('i-book', 'من أقوال المفسرين', (c.q || []).map(K.qCard).join(''))}`; };
  const nq = D.ch.reduce((a, c) => a + (c.q || []).length + (c.cs || []).reduce((b, x) => b + x.q.length, 0), 0), nh = D.ch.reduce((a, c) => a + (c.h || []).length + (c.cs || []).reduce((b, x) => b + x.h.length, 0), 0);
  const all = [...D.ch.map(c => ['nc-' + c.id, c.t]), ['nc-mutashabih', 'متشابه اللفظ: آيات تتفق وتختلف']];
  V(`<div class="stack ulum jm nk">
    <section class="u-hero jm-hero"><span class="eyebrow">ابحث وحقّق</span><h1>الناسخ والمنسوخ ومتشابه الآيات</h1>
      <p class="lead">حقيقة النسخ وأقسامه، وأمثلة الأحكام المنسوخة بناسخها وأقوال المفسرين بلفظها، وما وقع فيه الخلاف، ثم متشابه الألفاظ بين آيات القرآن مع إبراز مواضع الاختلاف لتعين على الحفظ.</p>
      <div class="jm-stats"><span><b class="num">${n(cases.length)}</b> <span>مثالاً للنسخ</span></span><span><b class="num">${n(pairN)}</b> <span>موضعاً متشابهاً</span></span><span><b class="num">${n(nh)}</b> <span>حديثاً</span></span><span><b class="num">${n(nq)}</b> <span>نقلاً</span></span></div></section>
    <section class="panel jm-kinds"><h2>أقسام النسخ</h2><div class="jm-kgrid">${D.k.map((k, i) => `<div class="jm-k jm-k${i + 1}"><span class="jm-kn">${n(i + 1)}</span><b>${k.t}</b><p>${esc(k.d)}</p></div>`).join('')}</div></section>
    <details class="panel u-index sx-idx" open><summary><h2>الفهرس</h2></summary><ol>${all.map(([id, t], i) => `<li><a href="#naskh" data-sxj="${id}"><span class="u-n">${n(i + 1)}</span>${t}</a></li>`).join('')}</ol></details>
    ${D.ch.map((c, i) => `<details class="u-ch panel jm-ch" id="nc-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${chBody(c)}</div></details>`).join('')}
    <details class="u-ch panel jm-ch" id="nc-mutashabih"><summary><span class="u-n">${n(D.ch.length + 1)}</span><span class="u-t">متشابه اللفظ: آيات تتفق وتختلف</span></summary>
      <div class="u-body stack tight"><p class="u-intro">آيات تتشابه ألفاظها وتختلف في كلمة أو حرف أو ترتيب، فيقع الاشتباه عند الحفظ والتلاوة. أُبرزت الكلمات المختلفة بين الآيتين بلون خاص من نص المصحف نفسه، ثم تنبيه موجز يعين على التفريق.</p>
      <div class="jm-grid sx-pairs">${D.p.map(pairCard).join('')}</div>
      <p class="muted small">للتوسع في أسرار هذه الفروق ينظر في كتب المتشابه اللفظي، مثل «البرهان في متشابه القرآن» للكرماني، و«ملاك التأويل» لابن الزبير الغرناطي، و«درة التنزيل وغرة التأويل» للخطيب الإسكافي؛ وهي غير مضمّنة في مشكاة، فلم يُنقل عنها، والتنبيهات هنا وصف للفروق الظاهرة في النص.</p></div></details>
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الكتب المضمّنة بترقيمها وأحكام المحققين المثبتة فيها، ونقول المفسرين بلفظها من كتبهم المضمّنة (ابن كثير والسعدي والقرطبي وغيرهما)؛ أما التمهيدات والتنبيهات فصياغة موجزة. وللعلماء خلاف معروف في عدد المنسوخ وفي كثير من الأمثلة، فاقرأ الخلاف في بابه ولا تُعمّم.</p>
  </div>`);
  K.wire();
}
views.naskh = naskh;
/* ---------- السيرة النبوية والغزوات ---------- */
function sira() {
  if (!sxReady('SIRA')) return;
  const D = window.SIRA, K = sxKit(D), nh = D.ev.reduce((a, e) => a + e.h.length, 0), nq = D.ev.reduce((a, e) => a + e.q.length, 0);
  const evCard = (e, i) => `<details class="u-ch panel jm-ch sx-ev" id="sr-${e.id}"><summary><span class="u-n">${K.num(i + 1)}</span><span class="u-t">${e.t}</span><span class="sx-dt">${e.dt}</span></summary>
    <div class="u-body stack tight"><p class="u-intro">${esc(e.s)}</p>
    ${K.sub('i-book', 'الآيات النازلة فيها', e.ay.map(K.ayCard).join(''))}${K.sub('i-scroll', 'من السنة الصحيحة', e.h.map(h => K.hCard(h)).join(''))}${K.sub('i-book', 'من أقوال المفسرين', e.q.map(K.qCard).join(''))}</div></details>`;
  let k = 0; const order = e => D.ev.indexOf(e);
  V(`<div class="stack ulum jm sr">
    <section class="u-hero jm-hero"><span class="eyebrow">اكتشف وتأمّل</span><h1>السيرة النبوية من القرآن الكريم</h1>
      <p class="lead">أحداث السيرة النبوية ومحطاتها كما ورد في القرآن الكريم، من بدء الوحي إلى وفاته ﷺ مرتبةً زمنياً، كل حدث مربوط بالآيات التي نزلت فيه، مع الأحاديث الصحيحة بألفاظها وأقوال المفسرين.</p>
      <div class="jm-stats"><span><b class="num">${n(D.ev.length)}</b> <span>حدثاً</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(nh)}</b> <span>حديثاً</span></span><span><b class="num">${n(nq)}</b> <span>نقلاً</span></span></div></section>
    <details class="panel u-index sx-idx" open><summary><h2>الفهرس</h2></summary><div class="sx-idxg">${D.ph.map((p, pi) => `<details${pi === 0 ? ' open' : ''}><summary>${p.t} <em>${n(D.ev.filter(e => e.ph === p.id).length)}</em></summary><ol>${D.ev.filter(e => e.ph === p.id).map(e => `<li><a href="#sira" data-sxj="sr-${e.id}"><span class="u-n">${n(order(e) + 1)}</span>${e.t}</a></li>`).join('')}</ol></details>`).join('')}</div></details>
    ${D.ph.map(p => `<h2 class="sx-ph">${p.t}</h2><p class="muted">${esc(p.d)}</p>${D.ev.filter(e => e.ph === p.id).map(e => evCard(e, order(e))).join('')}`).join('')}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الصحيحين المضمّنين بترقيمهما، ونقول المفسرين بلفظها من كتبهم المضمّنة. وأما التمهيدات فصياغة موجزة، والتواريخ الهجرية على المشهور عند أهل السير، وفي بعضها خلاف. وكتب السير المستقلة (كسيرة ابن هشام) غير مضمّنة في مشكاة فلم يُنقل عنها.</p>
  </div>`);
  K.wire();
}
views.sira = sira;
/* ================= الحضارات المذكورة في القرآن الكريم: قوم نوح، عاد، ثمود، قوم لوط، مدين والأيكة، أصحاب الرس، فرعون ومصر، سبأ، ذو القرنين، أصحاب الأخدود، تُبّع، الروم والفرس، بنو إسرائيل، أصحاب الفيل
   نص الآيات بلفظ مصحف المدينة (مجمع الملك فهد، الإصدار ١٨) وبخطه، والأحاديث مقتطعة بلفظها من الكتب المضمّنة (data/hadith)،
   ونقول المفسرين بلفظها من data/t؛ والبيانات تُبنى بسكربت من هذه المصادر، فلا يُكتب نص منسوب باليد.
   ما يُنسب إلى الآثار والتاريخ يُوسم اجتهاداً غير جازم. */
function hadarat(openId) {
  if (!needMod('hadarat')) return;
  const D = HADARAT, enOn = LANG !== 'ar', bk = k => (HAD_BOOKS[k] || [k])[0];
  const AR = x => String(x).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
  const num = k => LANG === 'ar' ? AR(k) : k;
  const ayLine = i => { const a = Q.ayat[i]; return `<div class="ayah hd-q"><span class="hd-t">${esc(D.ay[i] || ayahText(i))}</span> <span class="num hd-n" data-ayah="${i}" title="${esc(ref(i))}">${AR(a[1])}</span></div>`; };
  const ays = ([s, a, b]) => { const o = [], last = Math.min(b || a, a + 6); for (let q = a; q <= last; q++) { const i = idxOf(s, q); if (i >= 0) o.push(ayLine(i)); } if ((b || a) > last) o.push(`<a class="btn th-more" href="#a${s}-${last + 1}">أكمل الآيات في المصحف</a>`); return o.join(''); };
  const refOf = r => `${refLink(idxOf(r[0], r[1]))}${r[2] ? `<span>–${n(r[2])}</span>` : ''}`;
  const ayCard = it => `<article class="hd-ay"><h3>${it.t}</h3><div class="u-ref">${refOf(it.r)}</div>
    <div class="hd-ays">${ays(it.r)}</div><p class="hd-note"><b class="hd-lbl">وجه العبرة</b> ${esc(it.n)}</p>
    <div class="hd-links"><a class="btn" href="#pa${idxOf(it.r[0], it.r[1])}"><svg><use href="#i-book"/></svg>افتح في المصحف</a>${it.h ? `<a class="btn" href="#hadarat" data-hdh="${it.h}">الحديث بتخريجه</a>` : ''}</div></article>`;
  const hCard = h => `<article class="hd-h" id="hdh-${h.id}"><h3>${h.t}</h3>
    <blockquote class="hd-matn notranslate" translate="no" lang="ar" dir="rtl">${esc(h.x)}</blockquote>
    ${enOn ? `<div class="hd-en"><b>معنى الحديث بالإنجليزية</b><p class="notranslate" translate="no" lang="en" dir="ltr">${esc(h.en)}</p></div>` : ''}
    <p class="hd-tx"><span>رواه</span> ${h.src.map(([b, k]) => `<b>${bk(b)}</b> <span class="num">(${num(k)})</span>`).join(' · ')}</p>
    ${h.gr || h.dg ? `<p class="hd-gr"><span>درجته</span> ${h.gr ? `<em class="hd-badge">${h.gr}</em>` : ''}${h.dg ? `<span class="hd-dg notranslate" translate="no">${esc(h.dg.replace(/[؛\s]+$/, ''))}</span>` : ''}</p>` : ''}
    <div class="th-use"><b>فقه الحديث</b><p>${esc(h.f)}</p></div></article>`;
  const qCard = q => { const b = TF.find(x => x.key === q.bk);
    return `<figure class="qs-quote hd-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(q.x)}</blockquote>
    ${enOn ? `<p class="hd-qen notranslate" translate="no" lang="en" dir="ltr">${esc(q.en)}</p>` : ''}
    <figcaption><b>${q.w}</b> · <span>نقل بلفظه من</span> <span>${esc(b ? b.title : q.bk)}</span> · <span>عند تفسير</span> ${refLink(idxOf(q.s, q.ay))}</figcaption>
    <p class="hd-note small">${esc(q.n)}</p></figure>`; };
  const body = c => { const hs = D.h.filter(h => h.ch === c.id), qs = D.q.filter(q => q.ch === c.id);
    return `<div class="hd-grid">${c.ay.map(ayCard).join('')}</div>
      ${hs.length ? `<h3 class="hd-sub"><svg><use href="#i-scroll"/></svg>من السنة الصحيحة</h3><div class="hd-grid">${hs.map(hCard).join('')}</div>` : ''}
      ${qs.length ? `<h3 class="hd-sub"><svg><use href="#i-book"/></svg>من أقوال المفسرين</h3><div class="hd-grid">${qs.map(qCard).join('')}</div>` : ''}`; };
  const civs = `<section class="panel hd-kinds"><h2>الحضارات في لمحة</h2>
    <p class="muted small">لكل حضارة بطاقة: مكانها وزمنها بحسب ما قاله المفسرون، وعاقبتها، والآية الشاهدة. وما لم يبيّنه القرآن تركناه كما ترك.</p>
    <div class="hd-kgrid">${D.k.map((k, i) => { const ix = idxOf(k.r[0], k.r[1]); return `<div class="hd-k hd-k${i % 5 + 1}"><span class="hd-kn">${n(i + 1)}</span><b>${k.t}</b><span class="hd-kl">مكانها وزمنها</span><p class="hd-kd">${esc(k.d)}</p>
      <span class="hd-kl">العاقبة</span><span class="hd-ko">${esc(k.o)}</span><span class="hd-kay"><small>الشاهد</small> ${refLink(ix)}</span><a class="hd-kgo" href="#hadarat-${k.id}" data-hdj="${k.id}">اقرأ الباب</a></div>`; }).join('')}</div></section>`;
  const unc = `<section class="panel hd-unc"><h2>ما يُنسب إلى الآثار والتاريخ: اجتهاد غير جازم</h2>
    <p class="muted small">هذه مسائل يُعرض فيها اجتهاد المؤرخين والآثاريين، ولا يُبنى عليها قطع. المقطوع به هو ما نصّ عليه القرآن والسنة الصحيحة وما نقله المفسرون عن نصوصهما.</p>
    <div class="hd-ugrid">${D.u.map(u => `<div class="hd-u"><em class="hd-ub">اجتهاد غير جازم</em><b>${u.t}</b><p>${esc(u.n)}</p></div>`).join('')}</div></section>`;
  const relDefs = [['rusul', 'الأنبياء والمرسلون', 'i-user'], ['timeline', 'الخط الزمني', 'i-time'], ['map', 'أطلس القرآن', 'i-map'], ['awwalin', 'أخبار الأولين والآخرين', 'i-scroll'], ['topics', 'الموسوعة الموضوعية', 'i-grid'], ['tawhid', 'التوحيد في القرآن الكريم', 'i-tawhid']];
  const rels = relDefs.filter(([v]) => views[v]);
  V(`<div class="stack ulum hd">
    <section class="u-hero hd-hero"><span class="eyebrow">اكتشف وتأمّل</span><h1>الحضارات المذكورة في القرآن الكريم</h1>
      <p class="lead">كيف بنى الأقوام الأولون حضاراتهم، وكيف زالت؟ عاد وثمود وقوم نوح ولوط ومدين وفرعون وسبأ وذو القرنين وأصحاب الأخدود وتُبّع والروم والفرس وبنو إسرائيل: أماكنهم وأزمانهم بحسب المفسرين، وعمرانهم، وسبب هلاكهم أو زوالهم، ودروسهم، مع الآيات بخط المصحف وأقوال المفسرين بلفظها والأحاديث المخرّجة، وما نُسب إلى الآثار والتاريخ موسوم بأنه اجتهاد غير جازم.</p>
      <div class="hd-stats"><span><b class="num">${n(D.k.length)}</b> <span>حضارة</span></span><span><b class="num">${n(D.nay)}</b> <span>آية</span></span><span><b class="num">${n(D.h.length)}</b> <span>حديثاً</span></span><span><b class="num">${n(D.q.length)}</b> <span>نقلاً</span></span></div></section>
    ${civs}
    <nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${D.ch.map((c, i) => `<li><a href="#hadarat-${c.id}" data-hdj="${c.id}"><span class="u-n">${n(i + 1)}</span>${c.t}</a></li>`).join('')}</ol></nav>
    ${D.ch.map((c, i) => `<details class="u-ch panel hd-ch" id="hd-${c.id}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${c.t}</span></summary>
      <div class="u-body stack tight"><p class="u-intro">${esc(c.d)}</p>${body(c)}</div></details>`).join('')}
    ${unc}
    ${rels.length ? `<section class="panel"><h2>اربط بما حولك</h2><div class="hd-rel">${rels.map(([v, l, ic]) => `<a class="btn" href="#${v}"><svg><use href="#${ic}"/></svg>${l}</a>`).join('')}</div></section>` : ''}
    <p class="muted small">نصوص الآيات بلفظ مصحف المدينة النبوية (مجمع الملك فهد، الإصدار ١٨) وبخطه، ونصوص الأحاديث من الكتب المضمّنة بترقيمها وبدرجتها حيث ورد، ونقول المفسرين بلفظها من كتبهم المضمّنة في مشكاة (السعدي، وابن كثير)؛ أما التمهيدات ووجوه العبرة فصياغة موجزة. وما نُسب إلى الآثار والتاريخ موسوم بأنه اجتهاد غير جازم.</p>
  </div>`);
  const go = el => { if (!el) return; const d = el.closest('details'); if (d) d.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $$('[data-hdj]').forEach(a => a.onclick = e => { e.preventDefault(); history.replaceState(null, '', '#hadarat-' + a.dataset.hdj); go($('#hd-' + a.dataset.hdj)); });
  $$('[data-hdh]').forEach(a => a.onclick = e => { e.preventDefault(); go($('#hdh-' + a.dataset.hdh)); });
  if (openId) setTimeout(() => go($('#hd-' + openId)), 30);
}
views.hadarat = () => hadarat();
function excerpt(text, rts, ayahWords, max = 650) { // the sentences of a long commentary that speak to the topic or to this ayah; chains of narration and verse are left out
  const res = rts.map(x => x instanceof RegExp ? x : rootRx(x));
  const sents = String(text).replace(/\[\[[^\]]*\]\]/g, '').replace(/([.؟!:])\s+|\n+/g, (m, a) => (a || '') + '\u0001').split('\u0001').map(s => s.trim()).filter(s => s.length > 12);
  const sc = sents.map(s => { const nn = ' ' + norm(s).replace(/[^ء-ي ]/g, ' ').replace(/\s+/g, ' ') + ' '; let v = 0;
    res.forEach(re => v += 3 * hits(nn, re)); ayahWords.forEach(w => { if (nn.includes(' ' + w)) v += .5; });
    if (ISNAD.test(nn)) v -= 8; if (/\.\.\.|…/.test(s) && s.length < 160) v -= 4; return v; });
  const order = sc.map((v, i) => [v, i]).filter(([v]) => v >= 1).sort((a, b) => b[0] - a[0]); const pick = []; let len = 0;
  for (const [, i] of order) { const L = Math.min(sents[i].length, max); if (pick.length && len + L > max) continue; pick.push(i); len += L; if (len >= max * .8) break; }
  if (!pick.length) return null; pick.sort((a, b) => a - b);
  let out = '', prev = -9; for (const i of pick) { let s = sents[i]; if (s.length > max) { const m = res.map(re => { re.lastIndex = 0; const x = re.exec(' ' + norm(s)); return x ? x.index : -1; }).filter(x => x >= 0)[0] || 0; const st = Math.max(0, Math.round(m * s.length / Math.max(1, norm(s).length)) - 200); s = (st ? '… ' : '') + cut(s.slice(st).replace(/^\S*\s/, st ? '' : ''), max); }
    out += (out ? (i === prev + 1 ? ' ' : ' … ') : '') + s; prev = i; }
  return (pick[0] > 0 ? '… ' : '') + out + (pick[pick.length - 1] < sents.length - 1 && !out.endsWith('…') ? ' …' : '');
}
function saadiPart(t, a) { // السعدي يقسّم تفسيره بأرقام الآيات: {29} أو {28 ـ 29}
  const re = /\{(\d+)(?:\s*[ـ-]\s*(\d+))?\}/g; let m, cuts = []; while ((m = re.exec(t))) cuts.push([m.index, +m[1], +(m[2] || m[1])]);
  if (!cuts.length) return t; const k = cuts.findIndex(([, s, e]) => a >= s && a <= e); if (k < 0) return null;
  return t.slice(cuts[k][0], k + 1 < cuts.length ? cuts[k + 1][0] : undefined).trim();
}
const times = k => countOf(k, 'مرة واحدة', 'مرتين', 'مرات', 'مرة');
const mkMd = (a, b) => [a && countOf(a, 'واحدة مكية', 'اثنتان مكيتان', 'مكية', 'مكية'), b && countOf(b, 'واحدة مدنية', 'اثنتان مدنيتان', 'مدنية', 'مدنية')].filter(Boolean).join(' و');
const countOf = (k, one, two, few, many) => k === 1 ? one : k === 2 ? two : k <= 10 ? `${n(k)} ${few}` : `${n(k)} ${many}`;
const QNAMES = [ // أسماء القرآن وصفاته الواردة فيه، على ما ذكره السيوطي في «الإتقان» (النوع السابع عشر)
  ['القرآن', 2, 185], ['الكتاب', 2, 2], ['الفرقان', 25, 1], ['الذكر', 15, 9], ['التنزيل', 26, 192], ['النور', 4, 174], ['البرهان', 4, 174], ['الموعظة والشفاء والهدى والرحمة', 10, 57], ['الروح', 42, 52],
  ['الحكيم', 36, 2], ['المجيد', 50, 1], ['الكريم', 56, 77], ['العزيز', 41, 41], ['المبين', 12, 1], ['المبارك', 38, 29], ['أحسن الحديث', 39, 23], ['القول الفصل', 86, 13], ['العظيم', 15, 87], ['المهيمن', 5, 48], ['البشير والنذير', 41, 4], ['حبل الله', 3, 103],
];
const fmtDate = d => new Intl.DateTimeFormat(LANG === 'ar' ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(d);
const cut = (t, m) => t.length > m ? t.slice(0, m).replace(/\s+\S*$/, '') + '…' : t;
function saveFile(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
let pendingResearch = null;
function research(pre, mineOnly) {
  if (!pre && pendingResearch) { pre = pendingResearch; pendingResearch = null; }
  const EX = ['اسم الله الأعظم من الكتاب والسنة', 'أسماء القرآن وصفاته', 'الصبر', 'الرحمة', 'بر الوالدين', 'العلم والعلماء', 'الماء', 'التوبة والاستغفار', 'العدل'];
  const mine = ST.research || [];
  if (mineOnly) { V(`<div class="stack" style="max-width:1000px"><div><div class="eyebrow">${LAB ? BRAND : 'مختبر الأبحاث'}</div><h1>أبحاثي</h1><p class="lead">${SESSION ? `أبحاث محفوظة في حساب «${esc(SESSION.name)}» على هذا الجهاز.` : 'أبحاث محفوظة على هذا الجهاز. ادخل إلى حسابك لتُحفظ باسمك.'} افتح أي بحث لإعادة إعداده من المصادر.</p></div>
    ${mine.length ? `<section class="panel stack tight"><div class="list">${mine.map((r, k) => `<a class="row" data-rk="${k}"><span class="t">${esc(r.q)} <span class="muted small">· ${fmtDate(new Date(r.at))}</span></span><span class="n"><button class="btn" data-rdel="${k}" type="button">حذف</button></span></a>`).join('')}</div></section>` : '<p class="note">لا توجد أبحاث محفوظة بعد. أعدّ بحثاً ثم اضغط «حفظ في أبحاثي».</p>'}<div><a class="btn pri" href="#research">بحث جديد</a></div></div>`);
    $$('[data-rk]').forEach(a => a.onclick = e => { const del = e.target.closest('[data-rdel]'); const r = mine[+a.dataset.rk];
      if (del) { e.stopPropagation(); ST.research.splice(+del.dataset.rdel, 1); save(); research(null, true); return; } pendingResearch = r; if (location.hash === '#research') research(); else location.hash = 'research'; });
    return; }
  V(`<div class="stack" style="max-width:1000px"><div class="no-print"><div class="eyebrow">${LAB ? 'تأصيل علمي بالقرآن والسنة' : 'تحليل'}</div><h1>${LAB ? BRAND : 'مختبر الأبحاث'}</h1>
  <p class="lead">اكتب موضوع بحثك عن القرآن أو ألفاظه أو صفاته، أو عن مسألة من مسائل الكتاب والسنة. فيحصي المختبر ألفاظها وجذورها في المصحف كله، ويجمع الآيات، وأقوال المفسرين بنصها، والأحاديث من الكتب الستة مخرّجةً بأرقامها وأحكام العلماء عليها. ثم يُخرج ذلك بحثاً موثّقاً تطبعه أو تنزّله. كل ذلك على جهازك دون إنترنت.</p></div>
  <form class="panel stack tight no-print" id="rform">
    <label for="rq"><b>موضوع البحث</b></label><input class="field" id="rq" required placeholder="مثال: الصبر في القرآن، أو كلمة «الرحمة»، أو أسماء القرآن وصفاته" value="${esc(pre?.q || '')}">
    <div class="suggest" id="rsug">${EX.map(x => `<button type="button" data-q="${esc(x)}">${esc(x)}</button>`).join('')}</div>
    <div class="toolbar"><label>عدد الآيات <select id="rn">${[10, 20, 40].map(k => `<option ${k === (pre?.n || 20) ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label>آيات تُنقل فيها أقوال المفسرين <select id="rk">${[3, 5, 8].map(k => `<option ${k === (pre?.k || 5) ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
      <label>عدد الأحاديث <select id="rh">${[0, 5, 10, 20, 30].map(k => `<option value="${k}" ${k === (pre?.h ?? 10) ? 'selected' : ''}>${k || 'دون أحاديث'}</option>`).join('')}</select></label></div>
    <div class="toolbar"><label class="chip"><input type="checkbox" id="rsun" ${pre?.sunan === false ? '' : 'checked'}> السنن الأربعة مع أحكام العلماء</label><label class="chip"><input type="checkbox" id="rscan" ${pre?.scan === false ? '' : 'checked'}> البحث في نصوص التفاسير كاملة لجمع أقوال العلماء</label></div>
    <fieldset class="toolbar" style="border:0;padding:0;margin:0"><legend class="small muted" style="padding:0">التفاسير المعتمدة في البحث</legend>${TF.filter(b => b.key !== 'gharib').map(b => `<label class="chip"><input type="checkbox" name="rtf" value="${b.key}" ${(pre?.tf || ['muyassar', 'saadi', 'ibnkathir', 'qurtubi']).includes(b.key) ? 'checked' : ''}> ${b.title}</label>`).join('')}</fieldset>
    <div class="toolbar"><button class="btn pri" id="rgo"><svg><use href="#i-flask"/></svg>إعداد البحث</button><span class="small muted" id="rstat"></span></div></form>
  ${mine.length ? `<section class="panel stack tight no-print"><h3>أبحاثي المحفوظة</h3><div class="list">${mine.map((r, k) => `<a class="row" data-rk="${k}"><span class="t">${esc(r.q)} <span class="muted small">· ${fmtDate(new Date(r.at))}</span></span><span class="n"><button class="btn" data-rdel="${k}" type="button">حذف</button></span></a>`).join('')}</div></section>` : ''}
  <article id="rdoc" class="rdoc"></article></div>`);
  $('#rsug').onclick = e => { const b = e.target.closest('button'); if (!b) return; $('#rq').value = b.dataset.q; $('#rform').requestSubmit(); };
  const list = $$('[data-rk]'); list.forEach(a => a.onclick = e => { const del = e.target.closest('[data-rdel]'); const r = mine[+a.dataset.rk];
    if (del) { e.stopPropagation(); ST.research.splice(+del.dataset.rdel, 1); save(); research(); return; } research(r); });
  $('#rform').onsubmit = e => { e.preventDefault(); const o = { q: $('#rq').value.trim(), n: +$('#rn').value, k: +$('#rk').value, h: +$('#rh').value, tf: $$('input[name=rtf]:checked').map(x => x.value), sunan: $('#rsun').checked, scan: $('#rscan').checked }; if (o.q) buildResearch(o); };
  if (pre?.q) buildResearch(pre);
}
async function buildResearch(o) {
  const st = t => { const el = $('#rstat'); if (el) el.textContent = t; }; $('#rgo').disabled = true;
  try {
    const qn = norm(o.q), qc = topicCore(o.q), qnames = /قران|كتاب/.test(qc) && /اسم|صف|سماء/.test(qc);
    st('جارٍ تحديد ألفاظ الموضوع وجذوره…'); await buildSearchIndex();
    const core = topicCore(o.q), prx = qnames ? null : phraseRx(o.q);
    const rts = qnames ? topicRoots('قرءانا الكتاب الذكر الفرقان') : topicRoots(core);
    const r = await smartSearch(qnames ? 'القرآن الكتاب المبين الذكر الفرقان التنزيل' : core, 400);
    const top = r.ids.length ? r.score[r.ids[0]] : 1;
    /* أ: الآيات التي ورد فيها لفظ الموضوع نفسه (من جذوره)؛ ب: آيات تدل على المعنى دون اللفظ، وشاهدها من التفسير الميسر */
    const rootWords = new Set(), inAyah = new Map();
    rts.forEach(ri => unitWords(ri).forEach(w => { rootWords.add(w); const i = W.a[w]; (inAyah.get(i) || inAyah.set(i, new Set()).get(i)).add(ri); }));
    const inPh = i => prx ? (' ' + Q.ayat[i][4] + ' ').search(prx) >= 0 : false;
    const explicitAll = [...inAyah.keys()].sort((a, b) => inPh(b) - inPh(a) || inAyah.get(b).size - inAyah.get(a).size || r.score[b] - r.score[a] || a - b);
    const allRoots = rts.length > 1 ? explicitAll.filter(i => inAyah.get(i).size === rts.length).length : explicitAll.length;
    const explicit = explicitAll.slice(0, o.n);
    const meaning = r.ids.filter(i => !inAyah.has(i) && r.score[i] >= top * .35).slice(0, Math.max(5, Math.round(o.n / 2)));
    const mk = explicitAll.filter(i => Q.surahs[Q.ayat[i][0]-1].type === 'مكية').length;
    let had = null; if (o.h) { st('جارٍ البحث في متون كتب السنة…'); try { had = await hadithSearch(qnames ? topicRoots('قرءانا') : rts, o.h, qnames ? 'القرآن' : core, o.sunan === false ? SAHIHAIN : [...SAHIHAIN, ...SUNAN], prx); } catch (e) { console.error(e); had = /fetch|load|network|HTTP|Failed/i.test(e.message) ? 'err' : 'bug'; } }
    const hl = had && had.list ? had.list : [];
    const scanKeys = ['ibnkathir', 'qurtubi', 'tabari', 'baghawi', 'saadi'].filter(k => o.tf.includes(k));
    const says = prx && o.scan !== false && scanKeys.length ? await scholarsSay(prx, scanKeys, st) : [];
    const cited = citedAyat([...hl.filter(x => x[3]).map(x => x[2].t), ...says.map(x => x.c)]).filter(i => !inAyah.has(i)).slice(0, 8);
    /* المفسرون: على الآيات التي نصّت عليها الأحاديث، ثم التي فيها اللفظ */
    const tfUsed = TF.filter(b => o.tf.includes(b.key) && b.key !== 'gharib'), tq = [], seenPassage = new Set();
    for (const i of [...new Set([...cited, ...explicit, ...meaning])].slice(0, o.k)) { const a = Q.ayat[i]; st(`جارٍ استخراج أقوال المفسرين في ${ref(i)}…`);
      const aw = tokens(a[4]).filter(t => t.length > 2);
      const parts = await Promise.all(tfUsed.map(b => tafsir(b.key, a[0]).then(t => {
        let x = t[a[1]]; if (!x) return null;
        if (b.key === 'saadi') { x = saadiPart(x, a[1]); if (x) x = x.replace(/\*\s*\*\s*\*/g, ' ').replace(/\s*\n\s*/g, ' '); }
        else if (!['muyassar', 'jalalayn'].includes(b.key)) { const sig = b.key + norm(x).slice(0, 80); const again = seenPassage.has(sig); seenPassage.add(sig); x = excerpt(x, prx ? [...rts, prx] : rts, aw, again ? 450 : 650); }
        return x ? [b, cut(x.trim(), 900)] : null; }).catch(() => null)));
      tq.push([i, parts.filter(Boolean)]); }
    /* معاني الألفاظ من «الميسر في غريب القرآن» */
    const gloss = new Map();
    if (rts.length) { st('جارٍ جمع معاني الألفاظ…'); for (const i of explicitAll.slice(0, 40)) { const a = Q.ayat[i]; let g; try { g = (await tafsir('gharib', a[0]))[a[1]]; } catch (e) { break; } if (!g) continue;
      for (const m of g.matchAll(/﴿([^﴾]+)﴾\s*:\s*([^\n]+)/g)) { const w = ' ' + norm(m[1]).replace(/[^ء-ي ]/g, ' ') + ' '; if (!rts.some(ri => w.search(rootRx(ri)) >= 0)) continue; const k = norm(m[1]).replace(/[^ء-ي]/g, ''); if (!gloss.has(k)) gloss.set(k, [m[1], m[2].trim(), i]); if (gloss.size >= 12) break; } if (gloss.size >= 12) break; } }
    const qt = qn.split(/\s+/).filter(w => w.length > 2 && !STOP.has(w) && !FRAME.has(w)); const topicsHit = [];
    for (const c of T) for (const it of c.items) { const hay = norm(it.n + ' ' + (it.d || '')); const sc = qt.filter(w => hay.includes(w.replace(/^ال/, ''))).length; if (sc) topicsHit.push([sc, c, it]); }
    topicsHit.sort((a, b) => b[0] - a[0]);
    const usedTf = new Set(); tq.forEach(([, ps]) => ps.forEach(([b]) => usedTf.add(b.key))); says.forEach(x => usedTf.add(x.b.key)); if (gloss.size) usedTf.add('gharib');
    let sec = 0; const H = t => `<h2>${['المبحث الأول', 'المبحث الثاني', 'المبحث الثالث', 'المبحث الرابع', 'المبحث الخامس', 'المبحث السادس', 'المبحث السابع'][sec++]}: ${t}</h2>`;
    const rootRows = rts.map(ri => { const ws = unitWords(ri); const ay = new Set(ws.map(w => W.a[w])); const mkc = [...ay].filter(i => Q.surahs[Q.ayat[i][0]-1].type === 'مكية').length;
      const forms = new Map(); ws.forEach(w => { const l = W.lemmas[W.w[w][1]][0]; forms.set(l, (forms.get(l) || 0) + 1); });
      return { ri, n: ws.length, ay: ay.size, mkc, top: topSurahs(ws).slice(0, 3), forms: [...forms].sort((a, b) => b[1] - a[1]) }; });
    const facts = [];
    rootRows.forEach(x => facts.push(`${typeof x.ri === 'number' ? `وردت مادة الجذر «${rootFmt(W.roots[x.ri][0])}»` : `ورد لفظ «${esc(unitLabel(x.ri))}» (من جذر ${rootFmt(W.roots[unitRoot(x.ri)][0])})`} ${times(x.n)} في ${countOf(x.ay, 'آية واحدة', 'آيتين', 'آيات', 'آية')}: ${mkMd(x.mkc, x.ay - x.mkc)}، ${x.forms.length === 1 ? `وجاء بصيغة واحدة هي «${esc(x.forms[0][0])}»` : `وجاءت في ${countOf(x.forms.length, 'صيغة واحدة', 'صيغتين', 'صيغ', 'صيغة')}، أكثرها «${esc(x.forms[0][0])}» (${times(x.forms[0][1])})`}، وأكثر وروده في سور: ${x.top.join('، ')}.`));
    if (rts.length > 1) facts.push(`اجتمعت ألفاظ الموضوع كلها في ${countOf(allRoots, 'آية واحدة', 'آيتين', 'آيات', 'آية')}.`);
    if (meaning.length) facts.push(`ودلّت على المعنى دون اللفظ آيات أخرى، أقربها: ${meaning.slice(0, 3).map(ref).join('، ')}.`);
    if (cited.length) facts.push(`نصّت الأحاديث وأقوال المفسرين على ${countOf(cited.length, 'آية واحدة', 'آيتين', 'آيات', 'آية')} في الموضوع: ${cited.map(ref).join('، ')}.`);
    if (says.length) facts.push(`تناوله من المفسرين: ${[...new Set(says.map(x => x.b.author))].join('، ')}، ونُقلت أقوالهم بنصها في المبحث الخاص بها.`);
    if (hl.length) facts.push(`ووردت ${had.strong ? 'عبارة الموضوع' : 'ألفاظ الموضوع'} في ${countOf(had.total, 'حديث واحد', 'حديثين', 'أحاديث', 'حديثاً')} من كتب السنة المختارة بعد جمع رواياته، أقربها إلى الموضوع ما رواه ${hl[0][4].map(m => `${HAD_SHORT[m.k]} (${hadNum(m.h.l)})`).join(' و')}.`);
    const now = new Date(), ayLi = (i, why) => `<li><div class="ayah">${ayahHTML(i, rootWords, false).replace(/^<div class="ayah">|<\/div>$/g, '')}</div><div class="small"><a data-ayah="${i}">﴿${esc(ref(i))}﴾</a> <span class="chip">${Q.surahs[Q.ayat[i][0]-1].type}</span>${why || ''}</div></li>`;
    $('#rdoc').innerHTML = `<header class="rhead"><div class="eyebrow">بحث علمي · ${LAB ? 'مختبر الأبحاث القرآنية' : 'مشكاة: موسوعة القرآن الذكية'}</div><h1>${esc(o.q)}</h1>
      <p class="muted small" style="margin:0">إعداد: ${esc(SESSION?.name || 'زائر')} · التاريخ: ${fmtDate(now)} · كل نص منقول بلفظه من مصدره، وموضعه مذكور معه</p></header>
    <section><h2>المقدمة</h2><p>يتناول هذا البحث موضوع «${esc(core)}» في القرآن الكريم والسنة النبوية${rts.length ? `، انطلاقاً من ${rts.length > 1 ? 'ألفاظه' : 'لفظه'} في اللغة: ${rts.map(ri => '«' + unitLabel(ri) + '»' + (typeof ri === 'number' ? '' : ` (من جذر ${rootFmt(W.roots[unitRoot(ri)][0])})`)).join(' و')}` : ''}. فيحصي مواضع ورود اللفظ في المصحف كلها، ويبيّن صيغه ومعانيه، ثم يورد الآيات التي دلّت على المعنى دون اللفظ، وأقوال المفسرين والعلماء فيها، وما جاء في الموضوع من أحاديث الكتب الستة بأحكامها.</p>
      <p>ومنهجه النقل بالنص لا بالمعنى: الآيات من مصحف المدينة النبوية برواية حفص عن عاصم، والإحصاء من مدونة القرآن العربية، والتفسير من ${tfUsed.map(b => '«' + b.title + '»').join(' و')}${says.length ? '، مع البحث في نصوصها كاملة عن أقوال العلماء' : ''}${gloss.size ? '، ومعاني المفردات من «الميسر في غريب القرآن»' : ''}${hl.length ? (o.sunan === false ? '، والأحاديث من متون صحيحي البخاري ومسلم' : '، والأحاديث من متون الكتب الستة مع أحكام العلماء عليها') : ''}. ويُذكر مع كل نقل موضعه ليرجع إليه القارئ.</p></section>
    ${rootRows.length ? `<section>${H('الألفاظ والجذور')}<div class="tablebox"><table class="wtable"><thead><tr><th>الجذر</th><th>مرات الورود</th><th>عدد الآيات</th><th>مكي / مدني</th><th>أكثر السور</th><th>صيغه في القرآن</th></tr></thead><tbody>${rootRows.map(x => `<tr><td><a href="#root${unitRoot(x.ri)}"><b>${rootFmt(W.roots[unitRoot(x.ri)][0])}</b></a>${typeof x.ri === 'number' ? '' : `<div class="small muted">صيغة «${esc(unitLabel(x.ri))}» وحدها</div>`}</td><td>${n(x.n)}</td><td>${n(x.ay)}</td><td>${n(x.mkc)} / ${n(x.ay - x.mkc)}</td><td>${x.top.join('، ')}</td><td>${x.forms.slice(0, 8).map(([l, c]) => `${esc(l)} (${n(c)})`).join('، ')}${x.forms.length > 8 ? '…' : ''}</td></tr>`).join('')}</tbody></table></div>
      <p class="muted small">المصدر: إحصاء التطبيق على مدونة القرآن العربية (Quranic Arabic Corpus، جامعة ليدز)، والعدّ بحسب تقسيمها للكلمات.</p>
      ${gloss.size ? `<h3>معاني الألفاظ في سياقها</h3><div class="tablebox"><table class="wtable"><thead><tr><th>اللفظ</th><th>معناه</th><th>الموضع</th></tr></thead><tbody>${[...gloss.values()].map(([w, m, i]) => `<tr><td class="ayah" style="font-size:1.15rem">${esc(w)}</td><td>${esc(m)}</td><td>${refLink(i)}</td></tr>`).join('')}</tbody></table></div><p class="muted small">المصدر: «الميسر في غريب القرآن»، مجمع الملك فهد لطباعة المصحف الشريف.</p>` : ''}</section>` : ''}
    ${qnames ? `<section>${H('أسماء القرآن وصفاته')}<p>ذكر السيوطي في «الإتقان في علوم القرآن» (النوع السابع عشر) أن الله سمّى كتابه بخمسة وخمسين اسماً. ومن أشهرها، مع آية وروده:</p>
      <div class="tablebox"><table class="wtable"><thead><tr><th>الاسم أو الصفة</th><th>الآية</th><th>الموضع</th></tr></thead><tbody>${QNAMES.map(([nm, s, a]) => { const i = idxOf(s, a); return `<tr><td><b>${nm}</b></td><td class="ayah" style="font-size:1.15rem">${esc(ayahText(i))}</td><td>${refLink(i)}</td></tr>`; }).join('')}</tbody></table></div></section>` : ''}
    ${explicit.length || meaning.length || cited.length ? `<section>${H('الآيات القرآنية')}
      ${cited.length ? `<h3>آيات نصّت عليها الأحاديث وأقوال المفسرين في الموضوع</h3><p>وردت هذه الآيات بنصها في الأحاديث وأقوال العلماء المنقولة في هذا البحث:</p><ol class="rlist">${cited.map(i => ayLi(i)).join('')}</ol>` : ''}
      ${explicit.length ? `<h3>أولاً: مواضع ورود اللفظ ومشتقاته</h3><p>وردت ألفاظ الموضوع ومشتقاتها في ${countOf(explicitAll.length, 'آية واحدة', 'آيتين', 'آيات', 'آية')}: ${mkMd(mk, explicitAll.length - mk)}${rts.length > 1 ? `، اجتمعت الألفاظ كلها في ${countOf(allRoots, 'آية واحدة', 'آيتين', 'آيات', 'آية')} منها` : ''}. ${explicitAll.length > explicit.length ? `وهذه ${countOf(explicit.length, 'آية', 'آيتان', 'آيات', 'آية')} منها مرتبة بحسب صلتها بالموضوع، والباقي في صفحة الجذر.` : 'وهذه جميعها:'} واللفظ مظلل في كل آية.</p>
        <ol class="rlist">${explicit.map(i => ayLi(i)).join('')}</ol>` : ''}
      ${meaning.length ? `<h3>${explicit.length ? 'ثانياً: ' : ''}آيات تدل على المعنى دون اللفظ</h3><p>هذه آيات لم يرد فيها اللفظ نفسه، ودلّ عليها التفسير الميسر بمعنى الموضوع، وشاهد ذلك تحت كل آية:</p>
        <ol class="rlist">${meaning.map(i => ayLi(i, `<blockquote class="rq"><p>${snippet(cut((r.mu[Q.ayat[i][0]] || {})[Q.ayat[i][1]] || '', 320), r.terms)}</p><cite>التفسير الميسر، ${esc(ref(i))}.</cite></blockquote>`)).join('')}</ol>` : ''}</section>` : '<p class="note">لم يرد هذا اللفظ في القرآن، ولم توجد آيات تدل على معناه. جرّب كلمة مرادفة أو الصيغة المفردة من الكلمة.</p>'}
    ${tq.length ? `<section>${H('أقوال المفسرين')}<p class="muted small">نُقلت من كل تفسير الجملُ التي تتناول الآية والموضوع بلفظها، وحُذفت الأسانيد والشواهد الشعرية، وتشير علامة (…) إلى موضع الحذف.</p>${tq.map(([i, ps]) => `<h3>${esc(ref(i))}: <span class="ayah" style="font-size:1.1rem">${esc(cut(ayahText(i), 160))}</span></h3>${ps.map(([b, t]) => `<blockquote class="rq"><p>${markWords(t, prx ? [...rts, prx] : rts)}</p><cite>${b.title}، ${b.author}، تفسير ${esc(ref(i))}.</cite></blockquote>`).join('') || '<p class="muted">لم تتناول التفاسير المختارة هذا الموضوع في هذه الآية بنص صريح.</p>'}`).join('')}</section>` : ''}
    ${says.length ? `<section>${H('أقوال العلماء في المسألة')}<p>هذه المواضع التي ذُكر فيها «${esc(core)}» بلفظه أو قريب منه في نصوص التفاسير المختارة كاملة، منقولة بنصها مع موضعها:</p>${says.map(x => `<blockquote class="rq"><p>${markWords(x.t, [prx])}</p><cite>${x.b.title}، ${x.b.author}، عند تفسير ${refLink(idxOf(x.s, x.a))}.</cite></blockquote>`).join('')}</section>` : ''}
    ${had === 'bug' ? '<p class="note">تعذّر البحث في كتب السنة لهذا الموضوع بسبب خطأ داخلي. أعد المحاولة، وإن تكرر فأبلغ الإدارة.</p>' : had === 'err' ? '<p class="note">تعذّر تحميل كتب الحديث. افتح الصفحة مع الاتصال مرة واحدة، أو نزّل البيانات من «الإعدادات».</p>' : hl.length ? `<section>${H('السنة النبوية')}<p>${had.strong ? `ورد الموضوع بلفظه «${esc(core)}» أو قريب منه` : 'وردت ألفاظ الموضوع'} في ${countOf(had.total, 'حديث واحد', 'حديثين', 'أحاديث', 'حديثاً')} من ${o.sunan === false ? 'صحيحي البخاري ومسلم' : 'الكتب الستة: الصحيحين والسنن الأربعة'}، جُمعت روايات كل حديث في مدخل واحد مع تخريجه. ويُذكر مع كل حديث حكمه: أحاديث الصحيحين صحيحة عند جمهور المحدثين، وأحاديث السنن بأحكام العلماء المنقولة في مصدر البيانات. وهذه ${countOf(hl.length, 'أقربها', 'أقرب حديثين', 'أحاديث هي الأقرب', 'حديثاً هي الأقرب')}، بنص المتن، واللفظ مظلل:</p>${hl.map(([, k, h, , mem]) => `<blockquote class="rq"><p>${hadithShow(h, had.rx)}</p><cite><b>التخريج:</b> ${mem.map(m => `${HAD_SHORT[m.k]} (${hadNum(m.h.l)})`).join('، ')}.<br><b>الحكم:</b> ${mem.map(m => `${HAD_SHORT[m.k]} ${hadNum(m.h.l)}: ${gradeOf(m.k, m.h)}`).join(' | ')}.</cite></blockquote>`).join('')}
      <p class="muted small">الترقيم: ${[...new Set(hl.flatMap(x => x[4].map(m => m.k)))].map(k => `${HAD_BOOKS[k][0]} (${HAD_BOOKS[k][1]})`).join('، ')}.</p></section>` : (o.h && had ? '<p class="note">لم ترد ألفاظ هذا الموضوع في متون كتب السنة المختارة.</p>' : '')}
    ${topicsHit.length ? `<section>${H('المداخل الموضوعية')}<div class="list">${topicsHit.slice(0, 10).map(([, c, it]) => `<a class="row" data-open="${c.id}|${esc(it.n)}"><span class="t"><b>${esc(it.n)}</b> <span class="muted small">· ${esc(c.title)}${it.d ? ' · ' + esc(it.d) : ''}</span></span><span class="n">${countOf(itemAyat(it).length, 'آية واحدة', 'آيتان', 'آيات', 'آية')}</span></a>`).join('')}</div><p class="muted small">مصادر المداخل: ${[...new Set(topicsHit.slice(0, 10).map(([, c]) => c.src).filter(Boolean))].map(esc).join(' ')}</p></section>` : ''}
    <section><h2>الخلاصة</h2><ul>${facts.map(f => `<li>${f}</li>`).join('')}</ul></section>
    <section><h2>المراجع</h2><ol class="small">
      <li>القرآن الكريم، مصحف المدينة النبوية برواية حفص عن عاصم، مجمع الملك فهد لطباعة المصحف الشريف.</li>
      <li>Quranic Arabic Corpus (مدونة القرآن العربية)، جامعة ليدز، الإصدار ٠٫٤.</li>
      ${TF.filter(b => usedTf.has(b.key)).map(b => `<li>${b.title}، ${b.author}.</li>`).join('')}
      ${hl.length ? [...new Set(hl.flatMap(x => x[4].map(m => m.k)))].map(k => `<li>${HAD_BOOKS[k][0]} (${HAD_BOOKS[k][1]}).</li>`).join('') : ''}
      ${hl.some(x => x[4].some(m => !HAD_BOOKS[m.k][2])) ? '<li>أحكام الأحاديث: محمد ناصر الدين الألباني (صحيح السنن وضعيفها)، وشعيب الأرنؤوط، وأحمد شاكر، وبشار عواد معروف وغيرهم، كما نقلها مشروع Hadith API المفتوح.</li>' : ''}
      ${qnames ? '<li>جلال الدين السيوطي، «الإتقان في علوم القرآن»، النوع السابع عشر: في معرفة أسمائه وأسماء سوره.</li>' : ''}
      ${[...new Set(topicsHit.slice(0, 10).map(([, c]) => c.src).filter(Boolean))].map(s => `<li>${esc(s)}</li>`).join('')}</ol>
      <p class="note small">جُمعت مادة هذا البحث من نصوص المصادر المذكورة بلفظها، دون صياغة أو توليد. ويبقى ترتيب الأدلة والترجيح والاستنباط عمل الباحث، ويُرجع في الأحكام إلى أهل العلم.</p></section>
    <div class="toolbar no-print"><button class="btn pri" id="rprint">طباعة أو حفظ PDF</button><button class="btn" id="rdl">تنزيل البحث (HTML)</button><button class="btn" id="rcopy">نسخ النص</button><button class="btn" id="rsave">حفظ في أبحاثي</button></div>`;
    $('#rprint').onclick = () => window.print();
    $('#rcopy').onclick = () => copyText($('#rdoc').innerText.replace(/\n{3,}/g, '\n\n'));
    $('#rdl').onclick = () => { const doc = $('#rdoc').cloneNode(true); doc.querySelectorAll('.no-print').forEach(x => x.remove());
      const html = `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(o.q)} · ${LAB ? 'مختبر الأبحاث القرآنية' : 'بحث من مشكاة'}</title><style>body{font-family:"Readex Pro","Segoe UI",Tahoma,sans-serif;max-width:860px;margin:32px auto;padding:0 16px;line-height:1.9;color:#1b2340}h1,h2,h3{color:#1b2559}.ayah{font-family:"Amiri Quran","Amiri","Traditional Arabic",serif;font-size:1.35rem}table{border-collapse:collapse;width:100%}td,th{border:1px solid #d9dceb;padding:6px 8px;vertical-align:top}blockquote{border-inline-start:3px solid #b8721c;margin:10px 0;padding:4px 14px;background:#faf7f0}cite{display:block;color:#6b7290;font-style:normal;font-size:.9rem}.chip{font-size:.8rem;border:1px solid #d9dceb;border-radius:99px;padding:0 8px}.muted,.small{color:#6b7290;font-size:.9rem}.note{background:#fbefdc;padding:8px 12px;border-radius:8px}a{color:#27378a;text-decoration:none}ol{list-style:arabic-indic}</style></head><body>${doc.innerHTML}</body></html>`;
      saveFile(`${LAB ? "quran-lab" : "mishkat"}-research-${new Date().toISOString().slice(0, 10)}.html`, new Blob([html], { type: 'text/html' })); toast('نُزّل البحث'); };
    $('#rsave').onclick = () => { ST.research = (ST.research || []).filter(x => x.q !== o.q); ST.research.unshift({ ...o, at: Date.now() }); save(); toast(SESSION ? 'حُفظ في أبحاثك' : 'حُفظ على هذا الجهاز. ادخل إلى حسابك ليُحفظ باسمك'); };
    const nq = tq.reduce((s, [, p]) => s + p.length, 0); st(`اكتمل البحث: ${countOf(explicit.length + meaning.length, 'آية واحدة', 'آيتان', 'آيات', 'آية')}، و${countOf(nq, 'نقل واحد', 'نقلان', 'نقول', 'نقلاً')} من التفاسير${hl.length ? `، و${countOf(hl.length, 'حديث واحد', 'حديثان', 'أحاديث', 'حديثاً')}` : ''}.`);
    $('#rdoc').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (e) { st('تعذّر إعداد البحث: ' + e.message); } finally { const b = $('#rgo'); if (b) b.disabled = false; }
}

/* ================= guide: what the app offers, roles, requirements and roadmap (all in the one link) */
function mishkatAyah() { const i = idxOf(24, 35), a = Q.ayat[i]; const ws = []; for (let k = 0; k < a[3]; k++) ws.push(W.w[a[2]+k][0]); const k = ws.findIndex(w => norm(w).replace(/ا/g, '').includes('مشكو')); return k > 1 ? ws.slice(k - 2, k + 3).join(' ') : ''; }
function labGuide() {
  const S = [['القرآن الكريم', 'مصحف المدينة النبوية برواية حفص عن عاصم، مع إحصاء كل لفظ وجذر من مدونة القرآن العربية (جامعة ليدز).'],
    ['التفاسير', 'التفسير الميسر، وتفسير الجلالين، وتيسير الكريم الرحمن للسعدي، ومعالم التنزيل للبغوي، وتفسير ابن كثير، وجامع البيان للطبري، والجامع لأحكام القرآن للقرطبي، والميسر في غريب القرآن لمعاني المفردات.'],
    ['الحديث', 'صحيح البخاري (ترقيم فتح الباري)، وصحيح مسلم (ترقيم محمد فؤاد عبد الباقي)، وسنن أبي داود (ترقيم محيي الدين عبد الحميد)، وجامع الترمذي (ترقيم أحمد شاكر)، وسنن النسائي (ترقيم أبي غدة)، وسنن ابن ماجه (ترقيم عبد الباقي).'],
    ['أحكام الأحاديث', 'أحكام الألباني وشعيب الأرنؤوط وأحمد شاكر وبشار عواد معروف وغيرهم على أحاديث السنن، كما ينقلها مشروع Hadith API المفتوح، مع حكم الترمذي نفسه من نص جامعه.']];
  const M = [['تحديد الموضوع', 'يُحذف الإطار مثل «من الكتاب والسنة»، ويُردّ كل لفظ إلى جذره الحقيقي في المصحف. فإن كان الجذر واسع المعاني (كجذر «س م و» الذي منه «اسم» و«سماء») اقتصر البحث على صيغة اللفظ نفسه.'],
    ['الآيات', 'مواضع ورود اللفظ ومشتقاته كلها، ثم الآيات الدالة على المعنى دون اللفظ مع شاهدها من التفسير، ثم الآيات التي نصّت عليها الأحاديث وأقوال العلماء بنصها.'],
    ['أقوال المفسرين والعلماء', 'تُنقل من كل تفسير الجمل المتعلقة بالآية والموضوع بلفظها، وتُحذف الأسانيد والشواهد الشعرية. وإن كان الموضوع عبارة («اسم الله الأعظم») بُحث عنها في نصوص التفاسير كاملة.'],
    ['التخريج', 'يُبحث في متون الكتب الستة لا في أسانيدها. وتُجمع روايات الحديث الواحد في مدخل واحد بأرقامها في كل كتاب، ويُعرف الحديث الواحد باتفاق الصحابي الراوي وتقارب اللفظ، ويُذكر حكم كل رواية.'],
    ['النقل بالنص', 'لا يكتب المختبر شيئاً من عنده ولا يلخّص. كل ما في البحث نص منقول من مصدره مع موضعه، والخلاصة أرقام محسوبة من النصوص. ويبقى الترجيح والاستنباط عمل الباحث.']];
  const RL = [['زائر', 'يعدّ الأبحاث ويطبعها وينزّلها، وتُحفظ أبحاثه على جهازه.'], ['عميل', 'كل ما للزائر، مع حفظ أبحاثه في حسابه باسمه، وتغيير كلمة مروره.'], ['مدير شامل', 'كل ما للعميل، مع إدارة الحسابات (إضافة، تعيين كلمة مرور، تغيير الصلاحية، تعطيل، حذف) ونشر الإعدادات.']];
  V(`<div class="stack" style="max-width:900px"><div><div class="eyebrow">دليل المختبر</div><h1>${BRAND}</h1><p class="lead">تطبيق مستقل لإعداد البحوث العلمية حول القرآن الكريم وألفاظه وصفاته ومسائله، وتأصيلها بالقرآن والسنة وكتب التفسير المعتمدة. يعمل على الجوال والكمبيوتر، ودون إنترنت بعد أول فتح.</p></div>
  <section class="panel stack tight"><h2>المصادر</h2>${S.map(([t, d]) => `<div class="due" style="align-items:flex-start"><b style="min-width:9em">${t}</b><span class="small">${d}</span></div>`).join('')}</section>
  <section class="panel stack tight"><h2>منهج إعداد البحث</h2>${M.map(([t, d]) => `<div class="due" style="align-items:flex-start"><b style="min-width:9em">${t}</b><span class="small">${d}</span></div>`).join('')}</section>
  <section class="panel stack tight"><h2>الأدوار والصلاحيات</h2>${RL.map(([t, d]) => `<div class="due" style="align-items:flex-start"><b style="min-width:9em">${t}</b><span class="small">${d}</span></div>`).join('')}</section>
  <section class="panel stack tight"><h2>حدود المصادر الحالية</h2><p style="margin:0" class="small">لا يحوي المختبر بعدُ مسند أحمد ولا مستدرك الحاكم ولا شروح الحديث (كفتح الباري) ولا المؤلفات المفردة (كالدر المنظم للسيوطي)، فلا يخرّج منها ولا ينقل عنها. وما يذكره العلماء في التفاسير المضمّنة من عزو إليها يظهر بنصه في «أقوال العلماء».</p></section>
  ${CONTACT.replace('«مشكاة»', '«' + BRAND + '»')}</div>`);
}
function guide() {
  if (LAB) return labGuide();
  const F = [
    IS_PWA ? ['اسأل مشكاة (مساعد البحث)','تكتب سؤالك فيجمع لك من داخل التطبيق أقرب الآيات مع تفسيرها، وأقوال السعدي وابن كثير والقرطبي في أقربها، والمداخل الموضوعية، وإحصاء الألفاظ. يعمل على جهازك دون إنترنت ودون أي خدمة خارجية.'] : ['اسأل مشكاة (مساعد ذكي)','يجيب عن أسئلتك بالعربية من نصوص التطبيق نفسها: يبحث في الآيات، ويقرأ التفاسير الثمانية، ويستخرج الإحصاءات، ثم يكتب جواباً منظماً كل آية فيه رابط إلى موضعها. لا يذكر آية من حفظه، ولا يفتي.'],
    ['البحث بالمعنى','تكتب الفكرة بلغتك (مثل: بر الوالدين)، فيبحث في الآيات وفي معانيها من التفسير الميسر، ويوسّع البحث بالجذور القرآنية وقاموس مفاهيم، ويرتب النتائج بالأقرب. يعمل على الجهاز دون خادم.'],
    ['الحفظ والتسميع','خمسة أوضاع: قراءة، وأوائل الكلمات، وإخفاء كامل، وتسميع بالكتابة يصحح كلمةً كلمة، وتسميع بالصوت. وجدول مراجعة بالتكرار المتباعد يحدد موعد مراجعة كل مقطع حسب تقييمك.'],
    ['مختبر الأبحاث','تكتب موضوع البحث، فيجمع الآيات وإحصاء الألفاظ والجذور وأقوال المفسرين وأحاديث الصحيحين ومداخل الموسوعة، ويوثّق كل نقل بمرجعه، ويُخرج بحثاً منظماً بمقدمة ومباحث وخلاصة ومراجع، يُطبع أو يُحفظ PDF أو يُنزَّل. يعمل على الجهاز دون إنترنت.'],
    ['أخبار الأولين والآخرين','تحليل لما قصّه القرآن من أخبار الأمم الماضية وسنن الله فيها، وأحداث السيرة، والنبوءات التي تحققت، وأشراط الساعة ومشاهد القيامة، برسوم بيانية وكل رقم يفتح آياته.'],
    ['الإعجاز العلمي','الآيات الكونية والعلمية بنصها، مع التفسير المأثور بلمسة، والقراءة المعاصرة بدرجتها (متفق عليه، أو مشهور، أو محل نقاش) ومصدرها، وضوابط الباب.'],
    ['أطلس القرآن','خريطة تفاعلية مرسومة داخل التطبيق لاثنين وعشرين موضعاً قرآنياً، تفرّق بين الموضع المعروف والمختلف في تعيينه، ومن كل موضع إلى آياته وأقوامه وأنبيائه.'],
    ['الخط الزمني','الأنبياء في عصورهم على ترتيب ابن كثير، وواحد وعشرون حدثاً من السيرة بسنواتها على المشهور مع آياتها.'],
    ['شبكة المعرفة','خريطة علاقات تربط الأنبياء بأقوامهم وديارهم وصلات قرابتهم والسور التي ذُكروا فيها أكثر.'],
    ['بطاقة الآية','صورة مربعة جاهزة للمشاركة بخط المصحف وهوية مشكاة، تُحفظ بضغطة.'],
    IS_PWA ? ['يعمل دون إنترنت ويُثبَّت','بعد أول فتح يعمل التطبيق دون اتصال، ويُثبَّت على الجوال والكمبيوتر كأي تطبيق. ومعه التسميع بالصوت والاستماع إلى تلاوة الشيخ مشاري العفاسي.'] : ['متابعتك محفوظة في حسابك','العلامات وموضع القراءة وجدول الحفظ تُحفظ في حسابك على المنصة المستضيفة وتتزامن بين الجوال والكمبيوتر، وهي خاصة بك لا يراها غيرك.'],
    ['الحسابات ولوحة الإدارة', IS_PWA ? 'ثلاثة أدوار: زائر وعميل ومدير شامل. المدير يدير الإعلان العام والآية المختارة والحسابات كلها، ويُحفظ ذلك في ملف config.json يُرفع إلى الموقع فيعمّ كل الأجهزة. والتطبيق كله يعمل في المتصفح دون أي خدمة خارجية.' : 'لمالك الموسوعة وحده: إعلان عام يظهر لكل الزوار، وآية مختارة للصفحة الرئيسية، وتقرير سلامة البيانات.'],
  ];
  const R = IS_PWA ? [
    ['المدير الشامل', 'كل الصفحات، ولوحة الإدارة: الإعلان العام، والآية المختارة، وإدارة الحسابات (إضافة عميل أو مدير، وتعيين كلمات المرور، والتعطيل والحذف)، وتقرير سلامة البيانات. الدخول باسم مستخدم وكلمة مرور.'],
    ['العميل', 'كل الصفحات والمزايا، وحساب باسمه تُحفظ فيه العلامات والحفظ وموضع القراءة، ويغيّر كلمة مروره. لا يرى لوحة الإدارة.'],
    ['الزائر', 'كل الصفحات والمزايا دون تسجيل، ويُحفظ تقدّمه على جهازه وينقله برمز النقل من «الإعدادات».'],
  ] : [
    ['مالك الموسوعة (أنت)','كل الصفحات، ولوحة الإدارة، وتعديل الإعلان والآية المختارة. الدخول بحسابك في المنصة المستضيفة نفسها، فلا توجد كلمة مرور منفصلة تُحفظ أو تُسرَّب.'],
    ['مستخدم مسجّل ممن تشاركه الرابط','كل الصفحات والمساعد الذكي، ومتابعته محفوظة في حسابه. لا يرى لوحة الإدارة ولا يستطيع تعديل الإعلان (تمنع ذلك قاعدة صلاحيات على الخادم).'],
    ['زائر','القراءة والبحث والموسوعة والأطلس والحفظ، ومتابعته محفوظة على جهازه.'],
  ];
  const C = IS_PWA ? [
    ['الاستضافة الحالية','مجاناً','GitHub Pages على حساب منجز.'],
    ['نطاق خاص (مثل mishkat.app)','نحو ١٠ إلى ٢٠ دولاراً سنوياً','اختياري، ويُربط بالاستضافة نفسها.'],
    ['متجر Google Play','٢٥ دولاراً مرة واحدة','حساب مطوّر، ثم تحويل هذا التطبيق إلى تطبيق أندرويد بأداة PWABuilder.'],
    ['متجر Apple App Store','٩٩ دولاراً سنوياً','حساب مطوّر أبل وجهاز ماك للبناء ومراجعة أبل. ويمكن الآن تثبيته على آيفون من سفاري دون المتجر.'],
  ] : [
    ['الاستعمال الحالي في النسخة المستضافة','بلا تكلفة إضافية','يكفي اشتراكك الحالي. المساعد الذكي يعمل من رصيد كل مستخدم في المنصة المستضيفة، ويُستأذن قبل أول استعمال.'],
    ['نطاق خاص (مثل mishkat.app)','نحو ١٠ إلى ٢٠ دولاراً سنوياً','اختياري، لو أردت نسخة مستقلة على الإنترنت باسمك.'],
    ['استضافة نسخة مستقلة','مجاناً','عبر GitHub Pages أو Cloudflare Pages. منشورة الآن على موقع منجز: munjiz-qa.github.io/mishkat'],
    ['متجر Google Play','٢٥ دولاراً مرة واحدة','حساب مطوّر، ثم تحويل النسخة المستقلة إلى تطبيق أندرويد بأداة PWABuilder أو Bubblewrap.'],
    ['متجر Apple App Store','٩٩ دولاراً سنوياً','حساب مطوّر أبل، وجهاز ماك للبناء والنشر، ومراجعة أبل.'],
    ['المساعد الذكي في النسخة المستقلة','حسب الاستعمال','يحتاج مفتاح واجهة برمجية لنموذج لغوي وخادماً صغيراً يحفظ المفتاح. الكلفة تُحسب بعدد الكلمات المعالجة.'],
  ];
  const NEXT = [
    'تصحيح التلاوة والتجويد بنموذج صوتي عربي يعمل على الجهاز، يكتشف الخطأ في الحرف والمدّ والغنّة، لا في الكلمة فقط.',
    'تلوين أحكام التجويد في نص المصحف، والاستماع كلمةً كلمة مع تظليل الكلمة المتلوّة.',
    'الإعراب وشجرة التركيب لكل آية من مدونة القرآن العربية.',
    'بحث دلالي بنماذج التضمين (Embeddings) يفهم المعنى حتى مع اختلاف الألفاظ كلياً، وترجمات معاني القرآن بلغات متعددة.',
    'صور صفحات مصحف المدينة نفسها، والانتقال بين الصفحة والإحصاء.',
    'مجموعات حفظ مشتركة لحلقات التحفيظ: المعلّم يرى تقدّم طلابه ومواعيد مراجعتهم.',
  ];
  V(`<div class="stack" style="max-width:900px"><div><div class="eyebrow">دليل التطبيق</div><h1>مشكاة: ما الذي يقدّمه، ومن يستعمله، وما المطلوب لإطلاقه</h1>
  <p class="lead">«مشكاة» هي الإصدار الثاني من موسوعة إحصاء القرآن الكريم، باسم وهوية مستقلين. والاسم من قوله تعالى: <span style="font-family:var(--f-quran);font-size:1.15em">﴿${mishkatAyah()}﴾</span> [النور: ٣٥]. والمشكاة كُوّة في الجدار يوضع فيها المصباح فتجمع نوره وتردّه، وكذلك يجمع التطبيق نصوص القرآن وعلومه في موضع واحد. يضم كل ما في الإصدار الأول، وتُضاف إليه المزايا الذكية الآتية.</p></div>
  <section class="panel stack tight"><h2>ما بقي من الإصدار الأول</h2><p style="margin:0">نص مصحف المدينة النبوية المتحقَّق منه، وإحصاء ${n(W.w.length)} كلمة و${n(W.roots.length)} جذراً و${n(W.lemmas.length)} لمّة، والمعجم المفهرس، وثمانية كتب تفسير، و${n(T.length)} فهرساً موضوعياً منها الأحكام الفقهية على أبواب الفقه.</p></section>
  <section class="panel stack tight"><h2>الجديد في هذا الإصدار</h2>${F.map(([t, d]) => `<div class="due" style="align-items:flex-start"><b style="min-width:12em">${t}</b><span class="small" style="flex:1;min-width:220px">${d}</span></div>`).join('')}</section>
  <section class="panel stack tight"><h2>الأدوار والصلاحيات</h2>${R.map(([t, d]) => `<div class="due" style="align-items:flex-start"><b style="min-width:12em">${t}</b><span class="small" style="flex:1;min-width:220px">${d}</span></div>`).join('')}
    ${IS_PWA ? '' : '<p class="muted small" style="margin:0">الرابط خاص بك الآن. لمشاركته افتح قائمة المشاركة (Share) أعلى الصفحة.</p>'}</section>
  <section class="panel stack tight"><h2>المطلوب والتكاليف</h2><div class="tablebox"><table class="wtable"><thead><tr><th>البند</th><th>التكلفة التقريبية</th><th>التفاصيل</th></tr></thead><tbody>${C.map(r => `<tr><td><b>${r[0]}</b></td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join('')}</tbody></table></div>
    ${IS_PWA ? '<p class="muted small" style="margin:0">أسعار المتاجر هي المعلنة حتى تاريخ هذا الإصدار وقد تتغير.</p>' : `<p class="muted small" style="margin:0">ميزتان تحتاجان إلى النسخة المستقلة: التسميع بالصوت والاستماع إلى التلاوة، لأن النسخة المستضافة لا تسمح بالميكروفون ولا بملفات صوت من مواقع أخرى. والتسميع بالكتابة متاح هنا الآن. أسعار المتاجر هي المعلنة حتى تاريخ هذا الإصدار وقد تتغير.</p>`}</section>
  <section class="panel stack tight"><h2>مقترحات للمرحلة القادمة</h2><ul style="margin:0;padding-inline-start:1.2em">${NEXT.map(x => `<li>${x}</li>`).join('')}</ul></section>
  <section class="panel stack tight"><h2>كيف اختُبر</h2><p style="margin:0" class="small">جُرّبت تسع عشرة صفحة على الكمبيوتر والجوال، في الوضعين الفاتح والداكن، دون أي خطأ برمجي ودون خروج عن عرض الشاشة. ${IS_PWA ? 'وجُرّب دور الزائر والمستخدم (حفظ التقدم على الجهاز ونقله برمز)، ودور المدير (رفض كلمة المرور الخاطئة، وقبول الصحيحة، وتطبيق الإعلان والآية المختارة)، والعمل دون إنترنت بعد أول فتح.' : 'وجُرّبت الأدوار الثلاثة: الزائر لا يرى لوحة الإدارة، والمستخدم المسجّل تُحفظ متابعته في حسابه، والمالك يحفظ الإعلان والآية المختارة فتظهران فوراً.'} وجُرّب التسميع بالكتابة على الفاتحة فصحّح ٢٩ كلمة من ٢٩، والبحث بالمعنى عن «بر الوالدين» فجاءت في أول النتائج الأنعام ١٥١ والنساء ٣٦ والبقرة ٨٣.</p></section>${CONTACT}</div>`);
}

/* ================= admin (owner of the hosted build) */
async function sha(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
const ROLE = { client: 'عميل', admin: 'مدير شامل' };
const isAdmin = () => SESSION?.role === 'admin';
const uKey = u => String(u || '').trim().toLowerCase();
/* كلمات المرور: PBKDF2-SHA256 بملح عشوائي لكل حساب و٣١٠ آلاف دورة، فلا تُستخرج من الملف المنشور */
const PBK = 310000, b64e = u8 => btoa(String.fromCharCode(...u8)), b64d = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
async function pbkdf2(pw, salt, it) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']); return new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: it }, k, 256)); }
const ctEq = (a, b) => { if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };
async function pwMake(u, pw) { const salt = crypto.getRandomValues(new Uint8Array(16)); return `pbkdf2$${PBK}$${b64e(salt)}$${b64e(await pbkdf2(uKey(u) + ':' + pw, salt, PBK))}`; }
async function pwCheck(x, pw) {
  const h = x?.h; if (typeof h !== 'string') return false;
  if (h.startsWith('pbkdf2$')) { const [, it, sl, d] = h.split('$'); if (!(+it >= 100000)) return false; return ctEq(b64e(await pbkdf2(uKey(x.u) + ':' + pw, b64d(sl), +it)), d); }
  return x.src === 'device' && ctEq(await sha('mishkat-user-v1:' + uKey(x.u) + ':' + pw), h); // حسابات قديمة على الجهاز تُرقّى عند أول دخول
}
const pwStrong = pw => pw.length >= 10 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
const PW_RULE = 'كلمة المرور ١٠ أحرف على الأقل، فيها حروف وأرقام.';
/* قفل بعد المحاولات الفاشلة: ٥ محاولات ثم انتظار يتضاعف (١٥ دقيقة فأكثر) */
const lockInfo = u => (LS.get('authFail', {})[u] || { n: 0, until: 0 });
function lockLeft(u) { const l = lockInfo(u); return Math.max(0, l.until - Date.now()); }
function noteFail(u) { const all = LS.get('authFail', {}), l = all[u] || { n: 0, until: 0, k: 0 }; l.n++; if (l.n >= 5) { l.k = (l.k || 0) + 1; l.until = Date.now() + 15 * 60e3 * 2 ** (l.k - 1); l.n = 0; } all[u] = l; LS.set('authFail', all); }
function clearFail(u) { const all = LS.get('authFail', {}); delete all[u]; LS.set('authFail', all); }
function rawUsers() { // published accounts plus every change made on this device (what the admin publishes)
  const m = new Map(); for (const x of (siteCfg.users || [])) m.set(x.u, { ...x, src: 'site' });
  for (const x of LS.get('users', [])) m.set(x.u, { ...(m.get(x.u) || {}), ...x, src: m.has(x.u) ? 'site' : 'device' });
  return [...m.values()].filter(x => !x.del);
}
function allUsers() { // accounts that can sign in: a change on this device can never raise a role or replace an admin's published password
  const m = new Map(); for (const x of (siteCfg.users || [])) m.set(x.u, { ...x, src: 'site' });
  for (const x of LS.get('users', [])) { const p = m.get(x.u);
    if (p && p.src === 'site') { const o = { ...p }; if (x.off != null) o.off = !!x.off; if (x.del) o.del = true; if (typeof x.name === 'string' && x.name) o.name = x.name; if (x.role === 'client') o.role = 'client'; if (x.h && p.role !== 'admin') o.h = x.h; m.set(x.u, o); }
    else m.set(x.u, { ...x, role: 'client', src: 'device' }); }
  return [...m.values()].filter(x => !x.del);
}
function putUser(x) { const L = LS.get('users', []).filter(y => y.u !== x.u); L.push(x); LS.set('users', L); }
function startSession(x) {
  const guest = LS.get('state', null), mine = LS.get('state@' + x.u, null);
  if (!mine && guest && (guest.bookmarks?.length || Object.keys(guest.hifz || {}).length)) LS.set('state@' + x.u, guest); // carry the visitor's progress into the new account
  SESSION = { u: x.u, name: x.name, role: x.role, exp: Date.now() + (x.role === 'admin' ? 8 : 24 * 14) * 3600e3 }; LS.set('session', SESSION); loadState(); applyPrefs(); drawNav();
}
function endSession() { SESSION = null; LS.set('session', null); loadState(); applyPrefs(); drawNav(); }
function checkSession() { if (!SESSION) return; const x = allUsers().find(y => y.u === SESSION.u); if (!x || x.off || !(SESSION.exp > Date.now())) endSession(); else if (x.role !== SESSION.role || x.name !== SESSION.name) { SESSION = { ...SESSION, name: x.name, role: x.role }; LS.set('session', SESSION); drawNav(); } }
const PERMS = {
  visitor: ['قراءة المصحف والتفاسير الثمانية والموسوعة كاملة', 'البحث بالمعنى ومساعد البحث والأطلس والخط الزمني', 'الحفظ والتسميع، ويُحفظ تقدّمه على جهازه'],
  client: ['كل ما يتاح للزائر', 'حساب شخصي باسمه تُحفظ فيه العلامات والحفظ وموضع القراءة منفصلة عن غيره على الجهاز نفسه', 'تغيير كلمة المرور، ونقل تقدّمه إلى جهاز آخر برمز النقل'],
  admin: ['كل ما يتاح للعميل', 'لوحة الإدارة: الإعلان العام والآية المختارة', 'إدارة الحسابات: إضافة عميل أو مدير، وتعيين كلمة المرور، والتعطيل والحذف', 'تقرير سلامة البيانات، ونشر الإعدادات للزوار جميعاً'],
};
const permList = r => `<ul style="margin:0;padding-inline-start:1.2em">${PERMS[r].map(x => `<li>${x}</li>`).join('')}</ul>`;
function account(msg = '') {
  if (!IS_PWA) return settings();
  if (!SESSION) {
    V(`<div class="stack" style="max-width:900px"><div><div class="eyebrow">حسابي</div><h1>الدخول إلى ${BRAND}</h1><p class="lead">التطبيق كله متاح دون تسجيل. والحساب يحفظ تقدّمك باسمك، ويفتح لوحة الإدارة للمدير.</p></div>
    ${msg ? `<p class="note" style="margin:0">${msg}</p>` : ''}
    <div class="grid split"><form class="panel stack tight" id="uform"><h2>تسجيل الدخول</h2>
      <label for="uu">اسم المستخدم</label><input class="field" id="uu" autocomplete="username" dir="ltr" required>
      <label for="upw">كلمة المرور</label><input class="field" id="upw" type="password" autocomplete="current-password" dir="ltr" required>
      <button class="btn pri" style="align-self:flex-start">دخول</button><p class="small" id="umsg" style="margin:0"></p></form>
    <form class="panel stack tight" id="rform"><h2>حساب عميل جديد</h2>
      <label for="rn">الاسم</label><input class="field" id="rn" autocomplete="name" required>
      <label for="ru">اسم المستخدم (حروف إنجليزية وأرقام)</label><input class="field" id="ru" autocomplete="username" dir="ltr" required>
      <label for="rpw">كلمة المرور (١٠ أحرف على الأقل، حروف وأرقام)</label><input class="field" id="rpw" type="password" autocomplete="new-password" dir="ltr" required>
      <button class="btn" style="align-self:flex-start">إنشاء الحساب</button><p class="small" id="rmsg" style="margin:0"></p>
      <p class="muted small" style="margin:0">يُنشأ الحساب على هذا الجهاز. ولحساب يعمل على كل الأجهزة يضيفه المدير من لوحة الإدارة.</p></form></div>
    <section class="panel stack tight"><h2>الصلاحيات</h2><dl class="kv"><dt>الزائر</dt><dd>${permList('visitor')}</dd><dt>العميل</dt><dd>${permList('client')}</dd><dt>المدير الشامل</dt><dd>${permList('admin')}</dd></dl></section></div>`);
    $('#uform').onsubmit = async e => { e.preventDefault(); if (!crypto?.subtle) { $('#umsg').textContent = 'افتح التطبيق من رابطه الآمن (https) لتسجيل الدخول.'; return; }
      const um = t => { const el = $('#umsg'); if (el) el.textContent = t; };
      const u = uKey($('#uu').value), pw = $('#upw').value, x = allUsers().find(y => y.u === u), left = lockLeft(u);
      if (left) { um(`أُوقف الدخول إلى هذا الحساب مؤقتاً بعد محاولات خاطئة متكررة. أعد المحاولة بعد ${n(Math.ceil(left / 60e3))} دقيقة.`); return; }
      um('جارٍ التحقق…');
      if (!x || !(await pwCheck(x, pw))) { noteFail(u); await new Promise(r => setTimeout(r, 600)); um('اسم المستخدم أو كلمة المرور غير صحيحة.'); return; }
      clearFail(u); if (!x.h.startsWith('pbkdf2$')) { const { src, ...rest } = x; putUser({ ...rest, h: await pwMake(u, pw) }); }
      um('');
      if (x.off) { um(`هذا الحساب معطّل. تواصل مع إدارة ${BRAND}.`); return; }
      startSession(x); toast('أهلاً بك، ' + x.name); if (location.hash === '#admin' && isAdmin()) admin(); else account(); };
    $('#rform').onsubmit = async e => { e.preventDefault(); const nm = $('#rn').value.trim(), u = uKey($('#ru').value), pw = $('#rpw').value;
      if (!/^[a-z0-9._-]{3,24}$/.test(u)) { $('#rmsg').textContent = 'اسم المستخدم من ٣ إلى ٢٤ حرفاً إنجليزياً أو رقماً.'; return; }
      if (!pwStrong(pw)) { $('#rmsg').textContent = PW_RULE; return; }
      if (rawUsers().some(y => y.u === u)) { $('#rmsg').textContent = 'اسم المستخدم مستعمل. اختر غيره.'; return; }
      const x = { u, name: (nm || u).slice(0, 60), role: 'client', h: await pwMake(u, pw), created: Date.now() }; putUser(x); startSession({ ...x, src: 'device' }); toast('أُنشئ حسابك'); account(); };
    return;
  }
  const due = Object.values(ST.hifz).filter(h => (h.due || 0) <= Date.now()).length, last = ST.last;
  V(`<div class="stack" style="max-width:900px"><div><div class="eyebrow">حسابي · ${ROLE[SESSION.role]}</div><h1>${esc(SESSION.name)}</h1><p class="lead">اسم المستخدم: <code dir="ltr">${esc(SESSION.u)}</code></p></div>
  ${msg ? `<p class="note" style="margin:0">${msg}</p>` : ''}
  <div class="grid tiles t4"><div class="tile"><b>${n(ST.bookmarks.length)}</b><span>آية في علاماتك</span></div><div class="tile"><b>${n(Object.keys(ST.hifz).length)}</b><span>مقطع في جدول الحفظ</span></div><div class="tile"><b>${n(due)}</b><span>للمراجعة اليوم</span></div><div class="tile"><b>${last != null ? esc(ref(last)) : '—'}</b><span>آخر موضع قراءة</span></div></div>
  <div class="toolbar">${isAdmin() ? '<a class="btn pri" href="#admin"><svg><use href="#i-shield"/></svg>لوحة الإدارة</a>' : ''}<a class="btn" href="#saved">محفوظاتي</a><a class="btn" href="#hifz">الحفظ والتسميع</a><button class="btn" id="outBtn">تسجيل الخروج</button></div>
  <section class="panel stack tight"><h2>صلاحياتك</h2>${permList(SESSION.role)}</section>
  <form class="panel stack tight" id="pwform" style="max-width:520px"><h2>تغيير كلمة المرور</h2>
    <label for="opw">كلمة المرور الحالية</label><input class="field" id="opw" type="password" autocomplete="current-password" dir="ltr" required>
    <label for="npw">كلمة المرور الجديدة (١٠ أحرف على الأقل، حروف وأرقام)</label><input class="field" id="npw" type="password" autocomplete="new-password" dir="ltr" required>
    <button class="btn" style="align-self:flex-start">حفظ</button><p class="small" id="pwmsg" style="margin:0"></p></form></div>`);
  $('#outBtn').onclick = () => { endSession(); toast('سُجّل خروجك'); account(); };
  $('#pwform').onsubmit = async e => { e.preventDefault(); const x = allUsers().find(y => y.u === SESSION.u), np = $('#npw').value;
    if (lockLeft(x?.u)) { $('#pwmsg').textContent = 'أُوقفت المحاولات مؤقتاً بعد أخطاء متكررة. أعد المحاولة لاحقاً.'; return; }
    if (!x || !(await pwCheck(x, $('#opw').value))) { noteFail(SESSION.u); $('#pwmsg').textContent = 'كلمة المرور الحالية غير صحيحة.'; return; }
    if (!pwStrong(np)) { $('#pwmsg').textContent = PW_RULE; return; }
    const { src, ...rest } = x; putUser({ ...rest, h: await pwMake(x.u, np) }); $('#pwmsg').textContent = isAdmin() ? 'حُفظت كلمة المرور الجديدة للنشر. تُعتمد كلمة مرور المدير بعد «حفظ ونشر» من لوحة الإدارة ورفع الملف، وإلى ذلك الحين تبقى السابقة.' : 'تغيّرت كلمة المرور على هذا الجهاز.'; $('#pwform').reset(); };
}
async function admin() {
  if (IS_PWA && !SESSION) return account('لوحة الإدارة للمدير الشامل. سجّل الدخول بحساب المدير.');
  if (IS_PWA && !isAdmin()) { V(`<div class="stack" style="max-width:640px"><div class="eyebrow">لوحة الإدارة</div><h1>هذه الصفحة للمدير الشامل فقط</h1><p class="lead">أنت داخل بحساب ${ROLE[SESSION.role]}. صلاحياتك في <a href="#account">صفحة حسابك</a>.</p></div>`); return; }
  if (!isOwner && !IS_PWA) { V(`<div class="stack"><h1>لوحة الإدارة</h1><p class="muted">هذه الصفحة لمالك الموسوعة فقط.</p></div>`); return; }
  const tot = T.reduce((s, c) => s + c.items.length, 0);
  V(`<div class="stack" style="max-width:900px"><div><div class="eyebrow">لوحة الإدارة · ${IS_PWA ? 'مدير شامل: ' + esc(SESSION.name) : 'تظهر لك وحدك بصفتك مالك الموسوعة'}</div><h1>إدارة ${BRAND}</h1></div>
  ${IS_PWA ? `<section class="panel stack tight cms-entry"><h3>محرّر المحتوى</h3><p class="muted small" style="margin:0">أضف الأقسام والفصول والنصوص أو عدّلها أو احذفها أو أعد ترتيبها، مع معاينة قبل الحفظ وتراجع عن أي تغيير، ثم انشرها لكل الزوار.</p><div class="toolbar"><a class="btn pri" href="#cms"><svg><use href="#i-grid"/></svg>فتح محرّر المحتوى</a></div></section>` : ''}
  ${IS_PWA ? `<section class="panel stack tight cms-entry"><h3>محرّر المحتوى</h3><p class="muted small" style="margin:0">أضف الأقسام والفصول والنصوص أو عدّلها أو احذفها أو أعد ترتيبها، مع معاينة قبل الحفظ وتراجع عن أي تغيير، ثم انشرها لكل الزوار.</p><div class="toolbar"><a class="btn pri" href="#cms"><svg><use href="#i-grid"/></svg>فتح محرّر المحتوى</a></div></section>` : ''}
  ${IS_PWA ? `<section class="panel stack tight cms-entry"><h3>محرّر المحتوى</h3><p class="muted small" style="margin:0">أضف الأقسام والفصول والنصوص أو عدّلها أو احذفها أو أعد ترتيبها، مع معاينة قبل الحفظ وتراجع عن أي تغيير، ثم انشرها لكل الزوار.</p><div class="toolbar"><a class="btn pri" href="#cms"><svg><use href="#i-grid"/></svg>فتح محرّر المحتوى</a></div></section>` : ''}
  <section class="panel stack tight"><h3>الإعلان العام</h3><p class="muted small" style="margin:0">يظهر شريطاً أعلى الصفحات لكل من يفتح الموسوعة. اتركه فارغاً لإخفائه.</p>
    <input class="field" id="adBanner" type="text" value="${esc(siteCfg.banner || '')}" placeholder="مثال: تمت إضافة فهرس جديد عن الأخلاق" style="width:100%"></section>
  <section class="panel stack tight"><h3>الآية المختارة للصفحة الرئيسية</h3><p class="muted small" style="margin:0">تحل محل «آية اليوم». اتركها فارغة ليعود الاختيار اليومي التلقائي.</p>
    <div class="toolbar"><label>السورة <input class="field" id="adS" type="number" min="1" max="114" style="width:6em" value="${siteCfg.featured?.s || ''}"></label><label>الآية <input class="field" id="adA" type="number" min="1" style="width:6em" value="${siteCfg.featured?.a || ''}"></label><span id="adPrev" class="muted small"></span></div>
    <input class="field" id="adNote" type="text" value="${esc(siteCfg.featuredNote || '')}" placeholder="تعليق قصير يظهر تحت الآية (اختياري)" style="width:100%"></section>
  ${IS_PWA ? `<section class="panel stack tight"><h3>الحسابات</h3><p class="muted small" style="margin:0">الحسابات المنشورة تعمل على كل الأجهزة. وما تضيفه أو تغيّره هنا يعمل فوراً على هذا الجهاز، ويعمّ كل الأجهزة بعد «حفظ ونشر».</p>
    <div class="tablebox"><table class="wtable" id="uTable"></table></div>
    <form class="stack tight" id="uaForm"><h4 style="margin:0">إضافة حساب</h4><div class="toolbar">
      <input class="field" id="naName" placeholder="الاسم" required><input class="field" id="naU" placeholder="اسم المستخدم" dir="ltr" required>
      <input class="field" id="naPw" placeholder="كلمة المرور" dir="ltr" required><select id="naRole"><option value="client">عميل</option><option value="admin">مدير شامل</option></select>
      <button class="btn">إضافة</button></div></form>
    <form class="stack tight" id="ueForm"><h4 style="margin:0">إجراء على حساب</h4><div class="toolbar">
      <select id="ueU"></select><input class="field" id="uePw" placeholder="كلمة مرور جديدة" dir="ltr">
      <button class="btn" type="button" id="ueSetPw">تعيين كلمة المرور</button><button class="btn" type="button" id="ueRole">تبديل الدور</button><button class="btn" type="button" id="ueOff">تعطيل أو تفعيل</button><button class="btn" type="button" id="ueDel">حذف</button></div></form>
    <p class="small" id="uMsg" style="margin:0"></p></section>` : ''}
  <div class="toolbar"><button class="btn pri" id="adSave">حفظ ونشر</button><span id="adMsg" class="small"></span></div>
  <section class="panel stack tight"><h3>تقرير سلامة البيانات</h3><dl class="kv">
    <dt>النص</dt><dd>مصحف المدينة (حفص) · ${n(Q.surahs.length)} سورة · ${n(Q.ayat.length)} آية · ${n(W.w.length)} كلمة</dd>
    <dt>المطابقة</dt><dd>${n(Q.ayat.length - Q.checks.align_fallback.length)} آية مطابقة تماماً · ${n(Q.checks.align_fallback.length)} بفرق رسمي</dd>
    <dt>بصمة النص</dt><dd><code>${Q.checks.sha256_hafs}</code></dd><dt>بصمة الصرف</dt><dd><code>${Q.checks.sha256_morph}</code></dd>
    <dt>الموسوعة</dt><dd>${n(T.length)} فهرساً · ${n(tot)} مدخلاً</dd>
    <dt>التفاسير</dt><dd>${TF.map(b => `${b.title}: ${n(b.covered)}`).join(' · ')}</dd>
    <dt>أطلس القرآن</dt><dd>${n(PLACES.length)} موضعاً · ${n(PLACES.filter(p => placeEntries(p).length === p.refs.length).length)} مرتبطة بمداخلها كاملة</dd></dl></section></div>`);
  const prev = () => { const i = idxOf(+$('#adS').value, +$('#adA').value); $('#adPrev').textContent = i >= 0 ? ref(i) : ($('#adS').value ? 'مرجع غير صحيح' : ''); };
  $('#adS').oninput = prev; $('#adA').oninput = prev; prev();
  if (IS_PWA) usersPanel();
  $('#adSave').onclick = async () => {
    const db = IS_PWA ? null : await claude?.use?.('db').catch(() => null); if (!db && !IS_PWA) { $('#adMsg').textContent = 'تعذّر الاتصال بقاعدة البيانات.'; return; }
    const s = +$('#adS').value, a = +$('#adA').value; const ok = idxOf(s, a) >= 0;
    if ($('#adS').value && !ok) { $('#adMsg').textContent = 'رقم السورة أو الآية غير صحيح.'; return; }
    const cfg = { banner: $('#adBanner').value.trim(), featured: ok ? { s, a } : null, featuredNote: $('#adNote').value.trim(), updated: Date.now() };
    if (IS_PWA) { cfg.users = rawUsers().map(({ src, ...x }) => x); LS.set('users', []); }
    if (IS_PWA) { siteCfg = cfg; applyCfg(); LS.set('cfgPreview', cfg); const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'config.json'; a.click();
      $('#adMsg').innerHTML = FILE_MODE ? 'حُفظ على هذا الكمبيوتر وظهر فوراً، ونُزّلت نسخة احتياطية باسم config.json.' : 'ظهر التعديل على هذا الجهاز، ونُزّل ملف config.json. لنشره لكل الزوار ارفعه مكان الملف نفسه في مجلد mishkat على GitHub، أو أرسله إلى فريق منجز.'; return; }
    try { await db.doc('site/config').set(cfg); siteCfg = cfg; applyCfg(); $('#adMsg').textContent = 'حُفظ ونُشر لكل الزوار.'; } catch (e) { $('#adMsg').textContent = 'لم يُحفظ: ' + (e?.code || 'خطأ غير معروف'); }
  };
}
function usersPanel() {
  const L = rawUsers(), me = SESSION.u, msg = t => { $('#uMsg').textContent = t; };
  $('#uTable').innerHTML = `<thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الدور</th><th>الحالة</th><th>المصدر</th></tr></thead><tbody>${L.map(x => `<tr><td>${esc(x.name)}${x.u === me ? ' <span class="chip">أنت</span>' : ''}</td><td dir="ltr">${esc(x.u)}</td><td>${ROLE[x.role]}</td><td>${x.off ? 'معطّل' : 'فعّال'}</td><td>${x.src === 'site' ? 'منشور' : 'هذا الجهاز'}</td></tr>`).join('')}</tbody>`;
  $('#ueU').innerHTML = L.map(x => `<option value="${esc(x.u)}">${esc(x.name)} (${esc(x.u)})</option>`).join('');
  const pick = () => L.find(x => x.u === $('#ueU').value), strip = ({ src, ...x }) => x;
  const admins = () => rawUsers().filter(x => x.role === 'admin' && !x.off).length;
  $('#uaForm').onsubmit = async e => { e.preventDefault(); const u = uKey($('#naU').value), pw = $('#naPw').value;
    if (!/^[a-z0-9._-]{3,24}$/.test(u)) return msg('اسم المستخدم من ٣ إلى ٢٤ حرفاً إنجليزياً أو رقماً.');
    if (!pwStrong(pw)) return msg(PW_RULE); if (L.some(x => x.u === u)) return msg('اسم المستخدم مستعمل.');
    putUser({ u, name: ($('#naName').value.trim() || u).slice(0, 60), role: $('#naRole').value === 'admin' ? 'admin' : 'client', h: await pwMake(u, pw), created: Date.now() }); usersPanel(); msg('أُضيف الحساب على هذا الجهاز. اضغط «حفظ ونشر» لتعميمه.'); $('#uaForm').reset(); };
  $('#ueSetPw').onclick = async () => { const x = pick(), pw = $('#uePw').value; if (!pwStrong(pw)) return msg(PW_RULE); putUser({ ...strip(x), h: await pwMake(x.u, pw) }); $('#uePw').value = ''; usersPanel(); msg('عُيّنت كلمة المرور لحساب ' + x.name + '.'); };
  $('#ueRole').onclick = () => { const x = pick(); if (x.role === 'admin' && admins() < 2) return msg('لا بد من مدير شامل واحد فعّال على الأقل.'); putUser({ ...strip(x), role: x.role === 'admin' ? 'client' : 'admin' }); usersPanel(); checkSession(); msg('تغيّر دور ' + x.name + '.'); if (!isAdmin()) admin(); };
  $('#ueOff').onclick = () => { const x = pick(); if (x.u === me) return msg('لا يمكنك تعطيل حسابك وأنت داخل به.'); if (!x.off && x.role === 'admin' && admins() < 2) return msg('لا بد من مدير شامل واحد فعّال على الأقل.'); putUser({ ...strip(x), off: !x.off }); usersPanel(); msg((x.off ? 'فُعّل' : 'عُطّل') + ' حساب ' + x.name + '.'); };
  $('#ueDel').onclick = () => { const x = pick(); if (x.u === me) return msg('لا يمكنك حذف حسابك وأنت داخل به.'); if (x.role === 'admin' && admins() < 2) return msg('لا بد من مدير شامل واحد فعّال على الأقل.');
    if (x.src === 'site') { putUser({ ...strip(x), off: true, del: true }); } else LS.set('users', LS.get('users', []).filter(y => y.u !== x.u)); usersPanel(); msg('حُذف حساب ' + x.name + '.'); };
}
function applyCfg() { const b = $('#banner'); if (siteCfg.banner) { $('#bannerText').textContent = siteCfg.banner; b.hidden = false; } else b.hidden = true; }

/* ================= drawers: ayah & word */
function openDrawer(html) { $('#sheet').innerHTML = `<button class="btn close" data-close aria-label="إغلاق">إغلاق ✕</button>` + html; $('#drawer').hidden = false; $('#sheet').scrollTop = 0; }
function closeDrawer() { $('#drawer').hidden = true; }
function ayahDrawer(i) {
  const a = Q.ayat[i];
  const wt = []; for (let k = 0; k < a[3]; k++) { const wi = a[2]+k, w = W.w[wi], l = W.lemmas[w[1]];
    wt.push(`<tr class="clk" data-word="${wi}"><td style="font-family:var(--f-quran);font-size:1.2rem">${esc(w[0])}</td><td>${esc(l[0])}</td><td>${rootFmt(l[1])}</td><td>${POS[Q.pos[w[3]]]}</td></tr>`); }
  const bm = ST.bookmarks.includes(i);
  openDrawer(`<div class="stack"><div><div class="eyebrow">${esc(ref(i))} · الجزء ${n(a[5])} · الصفحة ${n(a[6])}</div><h2>سورة ${Q.surahs[a[0]-1].name}، الآية ${n(a[1])}</h2></div>
  ${ayahHTML(i)}
  <div class="toolbar"><button class="btn${bm ? ' pri' : ''}" id="bmBtn"><svg><use href="#i-bookmark"/></svg>${bm ? 'في علاماتك' : 'أضف إلى العلامات'}</button><button class="btn${ST.mark && ST.mark.i === i ? ' pri' : ''}" id="markBtn"><svg><use href="#i-time"/></svg>${ST.mark && ST.mark.i === i ? 'توقفت هنا ✓' : 'توقفت هنا'}</button><button class="btn" data-card="${i}"><svg><use href="#i-image"/></svg>بطاقة</button><button class="btn" id="cpBtn"><svg><use href="#i-copy"/></svg>نسخ</button>${IS_PWA ? `<button class="btn" id="plBtn"><svg><use href="#i-play"/></svg>استمع</button>` : ''}<a class="btn" href="#a${a[0]}-${a[1]}" data-close>في سياقها</a></div>
  <div class="pill-row"><span class="chip">${n(a[3])} كلمة</span><span class="chip">${n([...Array(a[3]).keys()].reduce((s, k) => s + W.w[a[2]+k][4], 0))} حرفاً</span>${i > 0 ? `<a class="chip" data-ayah="${i-1}">→ السابقة</a>` : ''}${i < Q.ayat.length - 1 ? `<a class="chip" data-ayah="${i+1}">التالية ←</a>` : ''}</div>
  <section class="stack tight"><h3>ملاحظتي على الآية</h3><textarea class="field" id="noteBox" rows="3" maxlength="800" placeholder="اكتب فائدة أو تدبراً أو سؤالاً. تبقى على جهازك ويمكنك نقلها بالنسخ الاحتياطي." aria-label="ملاحظتي على الآية">${esc((ST.notes[i] || {}).t || '')}</textarea><div class="toolbar"><button class="btn" id="noteSave">حفظ الملاحظة</button></div></section>
  <section><h3>التفسير والمعاني</h3><div class="toolbar" style="margin:8px 0"><select id="tsel" aria-label="اختر التفسير">${TF.map(b => `<option value="${b.key}" ${b.key === ST.prefs.tafsir ? 'selected' : ''}>${b.title} (${b.author})</option>`).join('')}</select></div><div class="tafsir panel" id="tbody">جارٍ التحميل…</div></section>
  <section><h3>تحليل الكلمات</h3><div class="tablebox"><table class="wtable"><thead><tr><th>الكلمة</th><th>اللفظ</th><th>الجذر</th><th>النوع</th></tr></thead><tbody>${wt.join('')}</tbody></table></div></section></div>`);
  $('#bmBtn').onclick = () => { const k = ST.bookmarks.indexOf(i); if (k >= 0) ST.bookmarks.splice(k, 1); else ST.bookmarks.unshift(i); save(); ayahDrawer(i); toast(k >= 0 ? 'أُزيلت من العلامات' : 'أُضيفت إلى العلامات'); };
  $('#markBtn').onclick = () => { if (ST.mark && ST.mark.i === i) { ST.mark = null; toast('أُزيلت علامة التوقف'); } else { ST.mark = { i, at: Date.now() }; toast('حُفظ موضع توقفك: ' + ref(i)); } save(); ayahDrawer(i); };
  $('#noteSave').onclick = () => { const t = $('#noteBox').value.trim().slice(0, 800); if (t) ST.notes[i] = { t, at: Date.now() }; else delete ST.notes[i]; save(); toast(t ? 'حُفظت الملاحظة' : 'حُذفت الملاحظة'); };
  $('#cpBtn').onclick = () => copyText(`${ayahText(i)} ﴿${Q.surahs[a[0]-1].name}: ${a[1]}﴾`);
  const pl = $('#plBtn'); if (pl) pl.onclick = () => recitePlay(i, 'ayah');
  const load = async () => { const key = $('#tsel').value; ST.prefs.tafsir = key; LS.set(stateKey(), ST);
    $('#tbody').textContent = 'جارٍ التحميل…';
    try { const t = await tafsir(key, a[0]); $('#tbody').textContent = t[a[1]] || (key === 'gharib' ? 'لا توجد ألفاظ غريبة مفسَّرة في هذه الآية في كتاب «الميسر في غريب القرآن».' : 'يُنظر تفسير هذه الآية ضمن الآيات السابقة لها.'); }
    catch (e) { $('#tbody').textContent = 'تعذّر تحميل التفسير. تحقق من الاتصال ثم أعد المحاولة، أو نزّل التفاسير من الإعدادات للعمل دون إنترنت.'; } };
  $('#tsel').onchange = load; load();
}
function wordDrawer(wi) {
  const w = W.w[wi], l = W.lemmas[w[1]], ri = w[2], i = W.a[wi];
  const lc = wordsByLemma.get(w[1]).length, rc = ri >= 0 ? W.roots[ri][1] : 0, fc = uniqForms.get(strip(w[0]));
  openDrawer(`<div class="stack"><div><div class="eyebrow">${esc(ref(i))}</div><h2 style="font-family:var(--f-quran);font-weight:400;font-size:2.4rem">${esc(w[0])}</h2></div>
  <div class="tablebox"><table class="wtable"><tbody>
   <tr><th>النوع</th><td>${POS[Q.pos[w[3]]]}</td></tr>
   <tr><th>اللفظ (اللمّة)</th><td><a href="#lem${w[1]}" data-close>${esc(l[0])}</a> · ورد ${n(lc)} مرة</td></tr>
   <tr><th>الجذر</th><td>${ri >= 0 ? `<a href="#root${ri}" data-close>${rootFmt(l[1])}</a> · ورد ${n(rc)} مرة` : 'لا جذر له (حرف أو اسم مبني)'}</td></tr>
   <tr><th>هذه الصيغة بعينها</th><td><a data-form="${esc(strip(w[0]))}" data-close style="cursor:pointer">${n(fc)} مرة</a></td></tr>
   <tr><th>عدد حروفها</th><td>${n(w[4])}</td></tr></tbody></table></div>
  <section><h3>معنى المفردات في الآية</h3><div class="tafsir panel" id="gbody">جارٍ التحميل…</div></section>
  <section><h3>الآية</h3>${ayahHTML(i, new Set([wi]), false)}<button class="btn" data-ayah="${i}">عرض تفسير الآية</button></section></div>`);
  tafsir('gharib', Q.ayat[i][0]).then(t => { $('#gbody').textContent = t[Q.ayat[i][1]] || 'لم يذكر كتاب «الميسر في غريب القرآن» ألفاظاً غريبة في هذه الآية. اضغط «عرض تفسير الآية» لقراءة التفسير.'; }).catch(() => { $('#gbody').textContent = 'تعذّر التحميل.'; });
}
function moreMenu() { openDrawer(`<div class="stack mm"><a class="brand" href="#${HOME}" data-close style="padding:0"><img src="icons/icon-192.png" alt="" style="width:40px;height:40px;border-radius:10px"><span><b>${LAB ? 'مختبر الأبحاث' : 'مشكاة'}</b><small>${LAB ? 'القرآنية والحديثية' : 'موسوعة القرآن الذكية'}</small></span></a>${LAB ? '' : finderHTML('sfS')}<nav class="nav${LAB ? '' : ' nav-tiles'}">${navHTML()}</nav></div>`); if (!LAB) bindFinder($('#sheet')); }

/* ================= global events */
document.addEventListener('click', e => {
  const t = e.target.closest('[data-ayah],[data-word],[data-lem],[data-root],[data-surah],[data-form],[data-card],[data-open],[data-prophet],[data-place],[data-hifz],[data-copy],[data-close],#sheet .nav a');
  if (!t) return;
  const d = t.dataset;
  if (d.ayah !== undefined) { e.preventDefault(); ayahDrawer(+d.ayah); }
  else if (d.word !== undefined) wordDrawer(+d.word);
  else if (d.lem !== undefined) { closeDrawer(); location.hash = 'lem' + d.lem; }
  else if (d.root !== undefined) { closeDrawer(); location.hash = 'root' + d.root; }
  else if (d.surah !== undefined) location.hash = 's' + d.surah;
  else if (d.form !== undefined) { closeDrawer(); formView(d.form); window.scrollTo(0, 0); }
  else if (d.card !== undefined) cardDrawer(+d.card);
  else if (d.open !== undefined) { e.preventDefault(); closeDrawer(); const [c, nm] = d.open.split('|'); history.replaceState(null, '', '#t-' + c); topic(c, nm); setCur('topics'); window.scrollTo(0, 0); }
  else if (d.prophet !== undefined) { const e2 = prophetItem(d.prophet); if (e2) { history.replaceState(null, '', '#t-anbiya'); topic('anbiya', e2.it.n); window.scrollTo(0, 0); } }
  else if (d.place !== undefined) { e.preventDefault(); atlas.pending = +d.place; if (curRoute === 'map') atlas(); else location.hash = 'map'; }
  else if (d.tle !== undefined) { e.preventDefault(); timeline.tab = 'qasas'; timeline.focus = d.tle; if (curRoute === 'timeline') timeline(); else location.hash = 'timeline'; window.scrollTo(0, 0); }
  else if (d.hifz !== undefined) { const s = +d.hifz; hzSel = { s, a: 1, b: Math.min(Q.surahs[s-1].ayas, 7) }; }
  else if (d.copy !== undefined) copyText(d.copy);
  else if (d.close !== undefined || t.matches('#sheet .nav a')) closeDrawer();
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeDrawer(); });
$('#qform').onsubmit = e => { e.preventDefault(); const q = $('#qinput').value; if (LAB) { if (!q.trim()) return; pendingResearch = { q: q.trim(), n: 20, k: 5, h: 10, tf: ['muyassar', 'saadi', 'ibnkathir', 'qurtubi'], sunan: true, scan: true }; $('#qinput').value = ''; if (location.hash === '#research') research(); else location.hash = 'research'; return; } if (location.hash !== '#search') history.replaceState(null, '', '#search'); curRoute = 'search'; setCur('search'); search(q); };
$('#moreBtn').onclick = moreMenu;
$('#themeBtn').onclick = () => { const dark = ST.prefs.theme === 'dark' || (ST.prefs.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches); ST.prefs.theme = dark ? 'light' : 'dark'; applyPrefs(); save(); };
window.addEventListener('hashchange', route);

/* ================= prayer times: computed on the device from the sun's position (no internet, no outside service) */
const PR_METHODS = [ // [key, Arabic name, English name, fajr angle, isha angle or minutes after maghrib ('90m'), maghrib angle]
  ['umm', 'أم القرى (مكة المكرمة)', 'Umm al-Qura (Makkah)', 18.5, '90m'],
  ['qatar', 'وزارة الأوقاف القطرية', 'Qatar Ministry of Awqaf', 18, '90m'],
  ['gulf', 'الهيئة العامة للشؤون الإسلامية والأوقاف (الإمارات)', 'UAE General Authority of Islamic Affairs', 18.2, 18.2],
  ['kuwait', 'وزارة الأوقاف الكويتية', 'Kuwait Ministry of Awqaf', 18, 17.5],
  ['egypt', 'الهيئة المصرية العامة للمساحة', 'Egyptian General Authority of Survey', 19.5, 17.5],
  ['mwl', 'رابطة العالم الإسلامي', 'Muslim World League', 18, 17],
  ['karachi', 'جامعة العلوم الإسلامية بكراتشي', 'University of Islamic Sciences, Karachi', 18, 18],
  ['turkey', 'رئاسة الشؤون الدينية التركية', 'Diyanet (Turkey)', 18, 17],
  ['jordan', 'وزارة الأوقاف الأردنية', 'Jordan Ministry of Awqaf', 18, 18],
  ['morocco', 'وزارة الأوقاف المغربية', 'Morocco Ministry of Habous', 19, 17],
  ['algeria', 'وزارة الشؤون الدينية الجزائرية', 'Algeria Ministry of Religious Affairs', 18, 17],
  ['tunisia', 'وزارة الشؤون الدينية التونسية', 'Tunisia Ministry of Religious Affairs', 18, 18],
  ['singapore', 'مجلس سنغافورة الإسلامي (وماليزيا وإندونيسيا)', 'MUIS Singapore (Malaysia, Indonesia)', 20, 18],
  ['isna', 'الجمعية الإسلامية لأمريكا الشمالية', 'ISNA (North America)', 15, 15],
  ['france', 'اتحاد المنظمات الإسلامية بفرنسا', 'UOIF (France)', 12, 12],
  ['russia', 'الإدارة الدينية لمسلمي روسيا', 'Spiritual Administration of Muslims of Russia', 16, 15],
  ['tehran', 'معهد الجيوفيزياء بجامعة طهران', 'Institute of Geophysics, Tehran', 17.7, 14, 4.5],
  ['jafari', 'المذهب الجعفري (مؤسسة ليفا، قم)', "Shia Ithna-Ashari (Leva, Qum)", 16, 14, 4],
];
const PR_MADHAB = [['std', 'الجمهور: المالكي والشافعي والحنبلي (ظل المثل)', 'Majority: Maliki, Shafi\'i, Hanbali (shadow ×1)', 1], ['hanafi', 'الحنفي (ظل المثلين)', 'Hanafi (shadow ×2)', 2]];
// [code, Arabic, English, default method, time zone, [[city Arabic, city English, lat, lng, zone?]]]
const PR_PLACES = [
  ['QA', 'قطر', 'Qatar', 'qatar', 'Asia/Qatar', [['الدوحة', 'Doha', 25.2854, 51.531], ['الوكرة', 'Al Wakrah', 25.1715, 51.6034], ['الخور', 'Al Khor', 25.6839, 51.5058], ['الريان', 'Al Rayyan', 25.2919, 51.4244], ['دخان', 'Dukhan', 25.4246, 50.7826]]],
  ['SA', 'السعودية', 'Saudi Arabia', 'umm', 'Asia/Riyadh', [['مكة المكرمة', 'Makkah', 21.4225, 39.8262], ['المدينة المنورة', 'Madinah', 24.4672, 39.6111], ['الرياض', 'Riyadh', 24.7136, 46.6753], ['جدة', 'Jeddah', 21.4858, 39.1925], ['الدمام', 'Dammam', 26.4207, 50.0888], ['الطائف', 'Taif', 21.2703, 40.4158], ['أبها', 'Abha', 18.2164, 42.5053], ['تبوك', 'Tabuk', 28.3838, 36.555], ['بريدة', 'Buraydah', 26.326, 43.975], ['حائل', 'Hail', 27.5114, 41.7208], ['جازان', 'Jazan', 16.8892, 42.5511], ['نجران', 'Najran', 17.4933, 44.1277]]],
  ['AE', 'الإمارات', 'United Arab Emirates', 'gulf', 'Asia/Dubai', [['أبوظبي', 'Abu Dhabi', 24.4539, 54.3773], ['دبي', 'Dubai', 25.2048, 55.2708], ['الشارقة', 'Sharjah', 25.3463, 55.4209], ['العين', 'Al Ain', 24.2075, 55.7447], ['عجمان', 'Ajman', 25.4052, 55.5136], ['رأس الخيمة', 'Ras Al Khaimah', 25.7895, 55.9432], ['الفجيرة', 'Fujairah', 25.1288, 56.3265]]],
  ['KW', 'الكويت', 'Kuwait', 'kuwait', 'Asia/Kuwait', [['مدينة الكويت', 'Kuwait City', 29.3759, 47.9774], ['الجهراء', 'Al Jahra', 29.3375, 47.6581], ['الأحمدي', 'Al Ahmadi', 29.0769, 48.0838]]],
  ['BH', 'البحرين', 'Bahrain', 'umm', 'Asia/Bahrain', [['المنامة', 'Manama', 26.2285, 50.586], ['المحرق', 'Muharraq', 26.2572, 50.6119], ['الرفاع', 'Riffa', 26.13, 50.555]]],
  ['OM', 'عُمان', 'Oman', 'mwl', 'Asia/Muscat', [['مسقط', 'Muscat', 23.588, 58.3829], ['صلالة', 'Salalah', 17.0151, 54.0924], ['صحار', 'Sohar', 24.3643, 56.7468], ['نزوى', 'Nizwa', 22.9333, 57.5333]]],
  ['YE', 'اليمن', 'Yemen', 'mwl', 'Asia/Aden', [['صنعاء', "Sana'a", 15.3694, 44.191], ['عدن', 'Aden', 12.7855, 45.0187], ['تعز', 'Taiz', 13.5795, 44.0209], ['المكلا', 'Mukalla', 14.5425, 49.1242], ['الحديدة', 'Hodeidah', 14.7978, 42.9545]]],
  ['EG', 'مصر', 'Egypt', 'egypt', 'Africa/Cairo', [['القاهرة', 'Cairo', 30.0444, 31.2357], ['الإسكندرية', 'Alexandria', 31.2001, 29.9187], ['الجيزة', 'Giza', 30.0131, 31.2089], ['المنصورة', 'Mansoura', 31.0409, 31.3785], ['طنطا', 'Tanta', 30.7865, 31.0004], ['أسيوط', 'Asyut', 27.1783, 31.1859], ['الأقصر', 'Luxor', 25.6872, 32.6396], ['أسوان', 'Aswan', 24.0889, 32.8998], ['بورسعيد', 'Port Said', 31.2653, 32.3019], ['السويس', 'Suez', 29.9668, 32.5498], ['الزقازيق', 'Zagazig', 30.5877, 31.502], ['دمياط', 'Damietta', 31.4175, 31.8144]]],
  ['JO', 'الأردن', 'Jordan', 'jordan', 'Asia/Amman', [['عمّان', 'Amman', 31.9539, 35.9106], ['إربد', 'Irbid', 32.5556, 35.85], ['الزرقاء', 'Zarqa', 32.0728, 36.088], ['العقبة', 'Aqaba', 29.532, 35.0063]]],
  ['PS', 'فلسطين', 'Palestine', 'mwl', 'Asia/Hebron', [['القدس', 'Jerusalem (Al-Quds)', 31.7767, 35.2345], ['غزة', 'Gaza', 31.5017, 34.4668], ['الخليل', 'Hebron', 31.5326, 35.0998], ['نابلس', 'Nablus', 32.2211, 35.2544], ['رام الله', 'Ramallah', 31.9038, 35.2034]]],
  ['SY', 'سوريا', 'Syria', 'mwl', 'Asia/Damascus', [['دمشق', 'Damascus', 33.5138, 36.2765], ['حلب', 'Aleppo', 36.2021, 37.1343], ['حمص', 'Homs', 34.7324, 36.7137], ['اللاذقية', 'Latakia', 35.5317, 35.7901]]],
  ['LB', 'لبنان', 'Lebanon', 'mwl', 'Asia/Beirut', [['بيروت', 'Beirut', 33.8938, 35.5018], ['طرابلس', 'Tripoli', 34.4367, 35.8497], ['صيدا', 'Sidon', 33.5571, 35.3729]]],
  ['IQ', 'العراق', 'Iraq', 'mwl', 'Asia/Baghdad', [['بغداد', 'Baghdad', 33.3152, 44.3661], ['البصرة', 'Basra', 30.5085, 47.7804], ['الموصل', 'Mosul', 36.3489, 43.1577], ['أربيل', 'Erbil', 36.1911, 44.0092], ['النجف', 'Najaf', 32.0259, 44.3462], ['كربلاء', 'Karbala', 32.616, 44.0249]]],
  ['SD', 'السودان', 'Sudan', 'egypt', 'Africa/Khartoum', [['الخرطوم', 'Khartoum', 15.5007, 32.5599], ['أم درمان', 'Omdurman', 15.6445, 32.4777], ['بورتسودان', 'Port Sudan', 19.6158, 37.2164]]],
  ['LY', 'ليبيا', 'Libya', 'egypt', 'Africa/Tripoli', [['طرابلس', 'Tripoli', 32.8872, 13.1913], ['بنغازي', 'Benghazi', 32.1167, 20.0667], ['مصراتة', 'Misrata', 32.3754, 15.0925]]],
  ['TN', 'تونس', 'Tunisia', 'tunisia', 'Africa/Tunis', [['تونس', 'Tunis', 36.8065, 10.1815], ['صفاقس', 'Sfax', 34.7406, 10.7603], ['سوسة', 'Sousse', 35.8256, 10.636], ['القيروان', 'Kairouan', 35.6781, 10.0963]]],
  ['DZ', 'الجزائر', 'Algeria', 'algeria', 'Africa/Algiers', [['الجزائر العاصمة', 'Algiers', 36.7538, 3.0588], ['وهران', 'Oran', 35.6971, -0.6308], ['قسنطينة', 'Constantine', 36.365, 6.6147], ['عنابة', 'Annaba', 36.9, 7.7667]]],
  ['MA', 'المغرب', 'Morocco', 'morocco', 'Africa/Casablanca', [['الرباط', 'Rabat', 34.0209, -6.8416], ['الدار البيضاء', 'Casablanca', 33.5731, -7.5898], ['فاس', 'Fes', 34.0181, -5.0078], ['مراكش', 'Marrakesh', 31.6295, -7.9811], ['طنجة', 'Tangier', 35.7595, -5.834], ['أكادير', 'Agadir', 30.4278, -9.5981]]],
  ['MR', 'موريتانيا', 'Mauritania', 'mwl', 'Africa/Nouakchott', [['نواكشوط', 'Nouakchott', 18.0735, -15.9582], ['نواذيبو', 'Nouadhibou', 20.9425, -17.0362]]],
  ['SO', 'الصومال', 'Somalia', 'mwl', 'Africa/Mogadishu', [['مقديشو', 'Mogadishu', 2.0469, 45.3182], ['هرجيسا', 'Hargeisa', 9.56, 44.065]]],
  ['DJ', 'جيبوتي', 'Djibouti', 'mwl', 'Africa/Djibouti', [['جيبوتي', 'Djibouti', 11.5721, 43.1456]]],
  ['KM', 'جزر القمر', 'Comoros', 'mwl', 'Indian/Comoro', [['موروني', 'Moroni', -11.7172, 43.2473]]],
  ['TR', 'تركيا', 'Türkiye', 'turkey', 'Europe/Istanbul', [['إسطنبول', 'Istanbul', 41.0082, 28.9784], ['أنقرة', 'Ankara', 39.9334, 32.8597], ['إزمير', 'Izmir', 38.4237, 27.1428], ['بورصة', 'Bursa', 40.1885, 29.061], ['قونية', 'Konya', 37.8746, 32.4932], ['غازي عنتاب', 'Gaziantep', 37.0662, 37.3833]]],
  ['IR', 'إيران', 'Iran', 'tehran', 'Asia/Tehran', [['طهران', 'Tehran', 35.6892, 51.389], ['مشهد', 'Mashhad', 36.2605, 59.6168], ['أصفهان', 'Isfahan', 32.6546, 51.668], ['تبريز', 'Tabriz', 38.08, 46.2919]]],
  ['PK', 'باكستان', 'Pakistan', 'karachi', 'Asia/Karachi', [['إسلام آباد', 'Islamabad', 33.6844, 73.0479], ['كراتشي', 'Karachi', 24.8607, 67.0011], ['لاهور', 'Lahore', 31.5204, 74.3587], ['بيشاور', 'Peshawar', 34.0151, 71.5249], ['فيصل آباد', 'Faisalabad', 31.4504, 73.135], ['كويتا', 'Quetta', 30.1798, 66.975]]],
  ['AF', 'أفغانستان', 'Afghanistan', 'karachi', 'Asia/Kabul', [['كابل', 'Kabul', 34.5553, 69.2075], ['قندهار', 'Kandahar', 31.628, 65.7372], ['هرات', 'Herat', 34.3529, 62.204]]],
  ['IN', 'الهند', 'India', 'karachi', 'Asia/Kolkata', [['نيودلهي', 'New Delhi', 28.6139, 77.209], ['مومباي', 'Mumbai', 19.076, 72.8777], ['حيدر آباد', 'Hyderabad', 17.385, 78.4867], ['كولكاتا', 'Kolkata', 22.5726, 88.3639], ['لكهنؤ', 'Lucknow', 26.8467, 80.9462], ['بنغالور', 'Bengaluru', 12.9716, 77.5946], ['سريناغار', 'Srinagar', 34.0837, 74.7973]]],
  ['BD', 'بنغلاديش', 'Bangladesh', 'karachi', 'Asia/Dhaka', [['دكا', 'Dhaka', 23.8103, 90.4125], ['شيتاغونغ', 'Chattogram', 22.3569, 91.7832], ['سيلهت', 'Sylhet', 24.8949, 91.8687]]],
  ['ID', 'إندونيسيا', 'Indonesia', 'singapore', 'Asia/Jakarta', [['جاكرتا', 'Jakarta', -6.2088, 106.8456], ['سورابايا', 'Surabaya', -7.2575, 112.7521], ['باندونغ', 'Bandung', -6.9175, 107.6191], ['ميدان', 'Medan', 3.5952, 98.6722], ['باندا آتشيه', 'Banda Aceh', 5.5483, 95.3238], ['مكاسر', 'Makassar', -5.1477, 119.4327, 'Asia/Makassar']]],
  ['MY', 'ماليزيا', 'Malaysia', 'singapore', 'Asia/Kuala_Lumpur', [['كوالالمبور', 'Kuala Lumpur', 3.139, 101.6869], ['جورج تاون', 'George Town', 5.4141, 100.3288], ['جوهور بهرو', 'Johor Bahru', 1.4927, 103.7414], ['كوتا كينابالو', 'Kota Kinabalu', 5.9804, 116.0735]]],
  ['SG', 'سنغافورة', 'Singapore', 'singapore', 'Asia/Singapore', [['سنغافورة', 'Singapore', 1.3521, 103.8198]]],
  ['BN', 'بروناي', 'Brunei', 'singapore', 'Asia/Brunei', [['بندر سري بكاوان', 'Bandar Seri Begawan', 4.9031, 114.9398]]],
  ['MV', 'المالديف', 'Maldives', 'mwl', 'Indian/Maldives', [['ماليه', 'Malé', 4.1755, 73.5093]]],
  ['UZ', 'أوزبكستان', 'Uzbekistan', 'mwl', 'Asia/Tashkent', [['طشقند', 'Tashkent', 41.2995, 69.2401], ['سمرقند', 'Samarkand', 39.6542, 66.9597], ['بخارى', 'Bukhara', 39.7681, 64.4556]]],
  ['KZ', 'كازاخستان', 'Kazakhstan', 'mwl', 'Asia/Almaty', [['أستانا', 'Astana', 51.1694, 71.4491], ['ألماتي', 'Almaty', 43.222, 76.8512]]],
  ['AZ', 'أذربيجان', 'Azerbaijan', 'mwl', 'Asia/Baku', [['باكو', 'Baku', 40.4093, 49.8671]]],
  ['NG', 'نيجيريا', 'Nigeria', 'mwl', 'Africa/Lagos', [['أبوجا', 'Abuja', 9.0765, 7.3986], ['لاغوس', 'Lagos', 6.5244, 3.3792], ['كانو', 'Kano', 12.0022, 8.592], ['سوكوتو', 'Sokoto', 13.0059, 5.2476]]],
  ['SN', 'السنغال', 'Senegal', 'mwl', 'Africa/Dakar', [['داكار', 'Dakar', 14.7167, -17.4677], ['طوبى', 'Touba', 14.85, -15.8833]]],
  ['ML', 'مالي', 'Mali', 'mwl', 'Africa/Bamako', [['باماكو', 'Bamako', 12.6392, -8.0029], ['تمبكتو', 'Timbuktu', 16.7666, -3.0026]]],
  ['NE', 'النيجر', 'Niger', 'mwl', 'Africa/Niamey', [['نيامي', 'Niamey', 13.5116, 2.1254]]],
  ['TD', 'تشاد', 'Chad', 'mwl', 'Africa/Ndjamena', [['إنجامينا', "N'Djamena", 12.1348, 15.0557]]],
  ['ET', 'إثيوبيا', 'Ethiopia', 'mwl', 'Africa/Addis_Ababa', [['أديس أبابا', 'Addis Ababa', 9.03, 38.74], ['هرر', 'Harar', 9.3126, 42.1227]]],
  ['KE', 'كينيا', 'Kenya', 'mwl', 'Africa/Nairobi', [['نيروبي', 'Nairobi', -1.2921, 36.8219], ['مومباسا', 'Mombasa', -4.0435, 39.6682]]],
  ['TZ', 'تنزانيا', 'Tanzania', 'mwl', 'Africa/Dar_es_Salaam', [['دار السلام', 'Dar es Salaam', -6.7924, 39.2083], ['زنجبار', 'Zanzibar', -6.1659, 39.2026]]],
  ['ZA', 'جنوب أفريقيا', 'South Africa', 'mwl', 'Africa/Johannesburg', [['جوهانسبرغ', 'Johannesburg', -26.2041, 28.0473], ['كيب تاون', 'Cape Town', -33.9249, 18.4241], ['ديربان', 'Durban', -29.8587, 31.0218]]],
  ['GB', 'المملكة المتحدة', 'United Kingdom', 'mwl', 'Europe/London', [['لندن', 'London', 51.5074, -0.1278], ['برمنغهام', 'Birmingham', 52.4862, -1.8904], ['مانشستر', 'Manchester', 53.4808, -2.2426], ['برادفورد', 'Bradford', 53.796, -1.7594], ['غلاسكو', 'Glasgow', 55.8642, -4.2518]]],
  ['FR', 'فرنسا', 'France', 'france', 'Europe/Paris', [['باريس', 'Paris', 48.8566, 2.3522], ['مرسيليا', 'Marseille', 43.2965, 5.3698], ['ليون', 'Lyon', 45.764, 4.8357], ['تولوز', 'Toulouse', 43.6047, 1.4442], ['ليل', 'Lille', 50.6292, 3.0573]]],
  ['DE', 'ألمانيا', 'Germany', 'mwl', 'Europe/Berlin', [['برلين', 'Berlin', 52.52, 13.405], ['هامبورغ', 'Hamburg', 53.5511, 9.9937], ['ميونخ', 'Munich', 48.1351, 11.582], ['كولونيا', 'Cologne', 50.9375, 6.9603], ['فرانكفورت', 'Frankfurt', 50.1109, 8.6821]]],
  ['NL', 'هولندا', 'Netherlands', 'mwl', 'Europe/Amsterdam', [['أمستردام', 'Amsterdam', 52.3676, 4.9041], ['روتردام', 'Rotterdam', 51.9244, 4.4777]]],
  ['BE', 'بلجيكا', 'Belgium', 'mwl', 'Europe/Brussels', [['بروكسل', 'Brussels', 50.8503, 4.3517], ['أنتويرب', 'Antwerp', 51.2194, 4.4025]]],
  ['ES', 'إسبانيا', 'Spain', 'mwl', 'Europe/Madrid', [['مدريد', 'Madrid', 40.4168, -3.7038], ['برشلونة', 'Barcelona', 41.3851, 2.1734], ['غرناطة', 'Granada', 37.1773, -3.5986], ['قرطبة', 'Córdoba', 37.8882, -4.7794]]],
  ['IT', 'إيطاليا', 'Italy', 'mwl', 'Europe/Rome', [['روما', 'Rome', 41.9028, 12.4964], ['ميلانو', 'Milan', 45.4642, 9.19]]],
  ['SE', 'السويد', 'Sweden', 'mwl', 'Europe/Stockholm', [['ستوكهولم', 'Stockholm', 59.3293, 18.0686], ['مالمو', 'Malmö', 55.605, 13.0038]]],
  ['NO', 'النرويج', 'Norway', 'mwl', 'Europe/Oslo', [['أوسلو', 'Oslo', 59.9139, 10.7522]]],
  ['DK', 'الدنمارك', 'Denmark', 'mwl', 'Europe/Copenhagen', [['كوبنهاغن', 'Copenhagen', 55.6761, 12.5683]]],
  ['AT', 'النمسا', 'Austria', 'mwl', 'Europe/Vienna', [['فيينا', 'Vienna', 48.2082, 16.3738]]],
  ['CH', 'سويسرا', 'Switzerland', 'mwl', 'Europe/Zurich', [['زيورخ', 'Zurich', 47.3769, 8.5417], ['جنيف', 'Geneva', 46.2044, 6.1432]]],
  ['BA', 'البوسنة والهرسك', 'Bosnia and Herzegovina', 'mwl', 'Europe/Sarajevo', [['سراييفو', 'Sarajevo', 43.8563, 18.4131]]],
  ['AL', 'ألبانيا', 'Albania', 'mwl', 'Europe/Tirane', [['تيرانا', 'Tirana', 41.3275, 19.8187]]],
  ['RU', 'روسيا', 'Russia', 'russia', 'Europe/Moscow', [['موسكو', 'Moscow', 55.7558, 37.6173], ['قازان', 'Kazan', 55.7963, 49.1088], ['غروزني', 'Grozny', 43.3178, 45.6982], ['محج قلعة', 'Makhachkala', 42.9849, 47.5047], ['أوفا', 'Ufa', 54.7388, 55.9721, 'Asia/Yekaterinburg']]],
  ['US', 'الولايات المتحدة', 'United States', 'isna', 'America/New_York', [['نيويورك', 'New York', 40.7128, -74.006], ['واشنطن', 'Washington, D.C.', 38.9072, -77.0369], ['ديترويت', 'Detroit', 42.3314, -83.0458], ['شيكاغو', 'Chicago', 41.8781, -87.6298, 'America/Chicago'], ['هيوستن', 'Houston', 29.7604, -95.3698, 'America/Chicago'], ['دالاس', 'Dallas', 32.7767, -96.797, 'America/Chicago'], ['لوس أنجلوس', 'Los Angeles', 34.0522, -118.2437, 'America/Los_Angeles'], ['سان فرانسيسكو', 'San Francisco', 37.7749, -122.4194, 'America/Los_Angeles']]],
  ['CA', 'كندا', 'Canada', 'isna', 'America/Toronto', [['تورونتو', 'Toronto', 43.6532, -79.3832], ['مونتريال', 'Montreal', 45.5017, -73.5673], ['أوتاوا', 'Ottawa', 45.4215, -75.6972], ['كالغاري', 'Calgary', 51.0447, -114.0719, 'America/Edmonton'], ['فانكوفر', 'Vancouver', 49.2827, -123.1207, 'America/Vancouver']]],
  ['BR', 'البرازيل', 'Brazil', 'mwl', 'America/Sao_Paulo', [['ساو باولو', 'São Paulo', -23.5505, -46.6333], ['ريو دي جانيرو', 'Rio de Janeiro', -22.9068, -43.1729]]],
  ['AR', 'الأرجنتين', 'Argentina', 'mwl', 'America/Argentina/Buenos_Aires', [['بوينس آيرس', 'Buenos Aires', -34.6037, -58.3816]]],
  ['AU', 'أستراليا', 'Australia', 'mwl', 'Australia/Sydney', [['سيدني', 'Sydney', -33.8688, 151.2093], ['ملبورن', 'Melbourne', -37.8136, 144.9631, 'Australia/Melbourne'], ['بيرث', 'Perth', -31.9505, 115.8605, 'Australia/Perth'], ['بريزبن', 'Brisbane', -27.4698, 153.0251, 'Australia/Brisbane']]],
  ['NZ', 'نيوزيلندا', 'New Zealand', 'mwl', 'Pacific/Auckland', [['أوكلاند', 'Auckland', -36.8485, 174.7633]]],
  ['CN', 'الصين', 'China', 'mwl', 'Asia/Shanghai', [['بكين', 'Beijing', 39.9042, 116.4074], ['شنغهاي', 'Shanghai', 31.2304, 121.4737], ['أورومتشي', 'Ürümqi', 43.8256, 87.6168]]],
  ['JP', 'اليابان', 'Japan', 'mwl', 'Asia/Tokyo', [['طوكيو', 'Tokyo', 35.6762, 139.6503]]],
  ['KR', 'كوريا الجنوبية', 'South Korea', 'mwl', 'Asia/Seoul', [['سيول', 'Seoul', 37.5665, 126.978]]],
  ['PH', 'الفلبين', 'Philippines', 'mwl', 'Asia/Manila', [['مانيلا', 'Manila', 14.5995, 120.9842], ['مراوي', 'Marawi', 8.0, 124.2833]]],
  ['TH', 'تايلاند', 'Thailand', 'mwl', 'Asia/Bangkok', [['بانكوك', 'Bangkok', 13.7563, 100.5018]]],
];
const PR_NAMES = [['fajr', 'الفجر', 'Fajr'], ['sunrise', 'الشروق', 'Sunrise'], ['dhuhr', 'الظهر', 'Dhuhr'], ['asr', 'العصر', 'Asr'], ['maghrib', 'المغرب', 'Maghrib'], ['isha', 'العشاء', 'Isha']];
const prName = x => LANG === 'ar' ? x[1] : x[2];
function prCfg() { const d = { c: 'QA', i: 0, m: '', h: 'std', f24: false, adj: 0 }; const v = Object.assign(d, LS.get('prayer', {}) || {}); return v; }
function prPlace(cfg) {
  if (cfg.c === 'GEO' && cfg.geo) return { country: LANG === 'ar' ? 'موقعي الحالي' : 'My location', city: (LANG === 'ar' ? cfg.geo.la : cfg.geo.le) || cfg.geo.label || '', lat: cfg.geo.lat, lng: cfg.geo.lng, tz: cfg.geo.tz, method: cfg.m || cfg.geo.mc || 'mwl' };
  const c = PR_PLACES.find(x => x[0] === cfg.c) || PR_PLACES[0], ci = c[5][cfg.i] || c[5][0];
  return { country: LANG === 'ar' ? c[1] : c[2], city: LANG === 'ar' ? ci[0] : ci[1], lat: ci[2], lng: ci[3], tz: ci[4] || c[4], method: cfg.m || c[3] };
}
function tzOffset(tz, date) { // hours east of UTC for that zone on that date (handles summer time); falls back to the device zone
  try { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(date).map(x => [x.type, x.value]));
    return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(date.getTime() / 1000) * 1000) / 36e5; }
  catch (e) { return -date.getTimezoneOffset() / 60; }
}
function prayerTimes(y, mo, d, lat, lng, tz, method, madhab) { // returns hours (local, float) for the six times
  const R = Math.PI / 180, sin = x => Math.sin(x * R), cos = x => Math.cos(x * R), tan = x => Math.tan(x * R);
  const asin = x => Math.asin(x) / R, acos = x => Math.acos(Math.max(-1, Math.min(1, x))) / R, atan2 = (a, b) => Math.atan2(a, b) / R, acot = x => Math.atan(1 / x) / R;
  const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
  if (mo <= 2) { y -= 1; mo += 12; } const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
  const jd0 = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (mo + 1)) + d + B - 1524.5 - lng / 360;
  const sun = t => { const D = jd0 + t / 24 - 2451545.0, g = fix(357.529 + 0.98560028 * D, 360), q = fix(280.459 + 0.98564736 * D, 360), L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360), e = 23.439 - 0.00000036 * D;
    const RA = fix(atan2(cos(e) * sin(L), cos(L)) / 15, 24); return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - RA }; };
  const noon = t => fix(12 - sun(t).eqt, 24);
  const T = (ang, t, ccw) => { const dc = sun(t).decl, v = acos((-sin(ang) - sin(dc) * sin(lat)) / (cos(dc) * cos(lat))) / 15; return noon(t) + (ccw ? -v : v); };
  const asrT = (f, t) => { const dc = sun(t).decl, ang = -acot(f + tan(Math.abs(lat - dc))); return T(ang, t, false); };
  const M = PR_METHODS.find(x => x[0] === method) || PR_METHODS[5], fac = (PR_MADHAB.find(x => x[0] === madhab) || PR_MADHAB[0])[3];
  let t = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
  for (let k = 0; k < 2; k++) { // refine with the sun's position at each approximate time
    const r = (h) => h / 24 * 24;
    t = { fajr: T(M[3], r(t.fajr), true), sunrise: T(0.833, r(t.sunrise), true), dhuhr: noon(r(t.dhuhr)), asr: asrT(fac, r(t.asr)),
      maghrib: T(M[5] || 0.833, r(t.maghrib), false), isha: typeof M[4] === 'string' ? null : T(M[4], r(t.isha), false) };
    const sunset = T(0.833, 18, false); if (typeof M[4] === 'string') t.isha = (M[5] ? sunset : t.maghrib) + parseFloat(M[4]) / 60;
  }
  // high latitudes: when twilight never ends or lasts too long, use the angle-based portion of the night
  const sunset = T(0.833, 18, false), night = 24 - (sunset - t.sunrise);
  const capF = t.sunrise - night * M[3] / 60, capI = sunset + night * (typeof M[4] === 'string' ? 18 : M[4]) / 60;
  if (isNaN(t.fajr) || t.fajr < capF) t.fajr = capF;
  if (typeof M[4] !== 'string' && (isNaN(t.isha) || t.isha > capI)) t.isha = capI;
  const out = {}; for (const [k, v] of Object.entries(t)) out[k] = fix(v + tz - lng / 15, 24);
  out.dhuhr += 1 / 60; // the customary minute after the zenith
  return out;
}
const prFmt = (h, f24) => { if (h == null || isNaN(h)) return '—'; let m = Math.round(h * 60) % 1440; const H = Math.floor(m / 60), Mi = m % 60;
  if (f24) return `${n(H).padStart(2, n(0))}:${n(Mi).padStart(2, n(0))}`.replace(/٬/g, '');
  const h12 = (H % 12) || 12; return `${n(h12)}:${n(Mi).padStart(2, n(0))} ${LANG === 'ar' ? (H < 12 ? 'ص' : 'م') : (H < 12 ? 'AM' : 'PM')}`; };
function prDay(date, cfg) {
  const P = prPlace(cfg), tz = tzOffset(P.tz, new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), 12)));
  const t = prayerTimes(date.getFullYear(), date.getMonth() + 1, date.getDate(), P.lat, P.lng, tz, P.method, cfg.h);
  // Umm al-Qura and Qatar: Isha is 120 minutes after Maghrib in Ramadan
  if (['umm', 'qatar'].includes(P.method)) { try { const hm = +new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { month: 'numeric' }).format(date).replace(/\D/g, ''); if (hm === 9) t.isha = t.maghrib + 2; } catch (e) {} }
  return { t, P, tz };
}
function qibla(lat, lng) { const R = Math.PI / 180, k = [21.4225 * R, 39.8262 * R], a = lat * R, dl = k[1] - lng * R;
  return (Math.atan2(Math.sin(dl), Math.cos(a) * Math.tan(k[0]) - Math.sin(a) * Math.cos(dl)) / R + 360) % 360; }
function hijri(d) { try { return new Intl.DateTimeFormat((LANG === 'ar' ? 'ar-SA' : 'en-GB') + '-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(d); } catch (e) { return ''; } }
function prNext(cfg) { // {name, at(Date)} of the next prayer, in the place's own clock
  const now = new Date(); const { t, tz } = prDay(now, cfg); const nowH = ((now.getTime() / 36e5 + tz) % 24 + 24) % 24;
  for (const x of PR_NAMES) if (x[0] !== 'sunrise' && t[x[0]] > nowH) return { x, h: t[x[0]], left: t[x[0]] - nowH };
  const tm = prDay(new Date(now.getTime() + 864e5), cfg).t; return { x: PR_NAMES[0], h: tm.fajr, left: 24 - nowH + tm.fajr };
}
const prLeft = h => { const m = Math.max(0, Math.round(h * 60)), hr = Math.floor(m / 60), mi = m % 60;
  if (LANG === 'ar') return 'بعد ' + (hr ? n(hr) + ' ساعة' + (mi ? ' و' + n(mi) + ' دقيقة' : '') : n(mi) + ' دقيقة');
  return 'in ' + (hr ? hr + ' h' + (mi ? ' ' + mi + ' min' : '') : mi + ' min'); };
let prTimer = 0;
function prayer() {
  const cfg = prCfg(), P = prPlace(cfg), now = new Date(), { t } = prDay(now, cfg), nx = prNext(cfg);
  const M = PR_METHODS.find(x => x[0] === P.method) || PR_METHODS[5];
  const ctry = PR_PLACES.find(x => x[0] === cfg.c);
  V(`<div class="stack" style="max-width:980px"><div><div class="eyebrow">مواقيت الصلاة</div><h1 class="notranslate" translate="no">${esc(P.city)}${P.country ? (LANG === 'ar' ? '، ' : ', ') + esc(P.country) : ''}</h1>
    <p class="lead" style="margin:4px 0 0">${esc(new Intl.DateTimeFormat(LANG === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(now))} · ${esc(hijri(now))}</p></div>
  <section class="prnext panel"><div><span class="eyebrow">الصلاة القادمة</span><b class="prnm">${prName(nx.x)}</b><span class="prat">${prFmt(nx.h, cfg.f24)}</span></div><span class="chip acc" id="prLeft" data-nx="${nx.x[0]}">${prLeft(nx.left)}</span></section>
  <div class="prgrid">${PR_NAMES.map(x => `<div class="prcell${x === nx.x ? ' on' : ''}${x[0] === 'sunrise' ? ' sun' : ''}"><span>${prName(x)}</span><b>${prFmt(t[x[0]], cfg.f24)}</b></div>`).join('')}</div>
  <div id="adhanBox"></div>
  <section class="panel stack tight"><h2>البلد وطريقة الحساب</h2>
    <div class="prform">
      <label class="field"><span>البلد</span><select id="prC" class="notranslate" translate="no">${PR_PLACES.map(c => `<option value="${c[0]}"${c[0] === cfg.c ? ' selected' : ''}>${esc(LANG === 'ar' ? c[1] : c[2])}</option>`).join('')}${cfg.geo ? `<option value="GEO"${cfg.c === 'GEO' ? ' selected' : ''}>${LANG === 'ar' ? 'موقعي الحالي' : 'My location'}</option>` : ''}</select></label>
      <label class="field"><span>المدينة</span><select id="prI" class="notranslate" translate="no" ${ctry ? '' : 'disabled'}>${ctry ? ctry[5].map((ci, i) => `<option value="${i}"${i === cfg.i ? ' selected' : ''}>${esc(LANG === 'ar' ? ci[0] : ci[1])}</option>`).join('') : '<option>—</option>'}</select></label>
      <label class="field"><span>طريقة الحساب</span><select id="prM" class="notranslate" translate="no"><option value="">${LANG === 'ar' ? 'المعتمدة في البلد' : 'Official for the country'} (${esc(LANG === 'ar' ? M[1] : M[2])})</option>${PR_METHODS.map(m => `<option value="${m[0]}"${m[0] === cfg.m ? ' selected' : ''}>${esc(LANG === 'ar' ? m[1] : m[2])}</option>`).join('')}</select></label>
      <label class="field"><span>المذهب في وقت العصر</span><select id="prH" class="notranslate" translate="no">${PR_MADHAB.map(m => `<option value="${m[0]}"${m[0] === cfg.h ? ' selected' : ''}>${esc(LANG === 'ar' ? m[1] : m[2])}</option>`).join('')}</select></label>
    </div>
    <div class="toolbar"><button class="btn" id="prGeo" type="button"><svg><use href="#i-map"/></svg>استعمل موقعي الحالي</button><label class="chk"><input type="checkbox" id="prF"${cfg.f24 ? ' checked' : ''}> نظام ٢٤ ساعة</label><label class="chk"><input type="checkbox" id="prAuto"${cfg.auto ? ' checked' : ''}> حدّث موقعي تلقائياً عند فتح الصفحة</label><span class="muted small" id="prMsg" aria-live="polite"></span></div>
    <p class="muted small" style="margin:0">الفجر بزاوية ${n(M[3])}°، والعشاء ${typeof M[4] === 'string' ? `بعد المغرب بـ${n(parseFloat(M[4]))} دقيقة (${n(120)} في رمضان)` : `بزاوية ${n(M[4])}°`}. المواقيت محسوبة على جهازك من موقع الشمس، وتعمل دون إنترنت، وقد تختلف دقيقة أو دقيقتين عن تقويم الجهة الرسمية؛ فالمعتمد إعلان المسجد والجهة الرسمية في بلدك.</p>
  </section>
  ${prQiblaHTML(P)}
  <section class="panel stack tight" id="prMon">${prMonthHTML(cfg)}</section></div>`);
  if (window.adhanUI) window.adhanUI();
  qStop(); qInit(P);
  $('#prMon').onclick = e => { const b = e.target.closest('[data-pm]'); if (!b) return; const k = b.dataset.pm;
    if (k === 'prev') prOff--; else if (k === 'next') prOff++; else if (k === 'now') prOff = 0;
    else if (k === 'print') { window.print(); return; } else if (k === 'csv') { prCSV(prCfg()); return; }
    $('#prMon').innerHTML = prMonthHTML(prCfg()); };
  const saveCfg = ch => { LS.set('prayer', Object.assign(prCfg(), ch)); prayer(); };
  $('#prC').onchange = e => saveCfg({ c: e.target.value, i: 0, m: '' });
  $('#prI').onchange = e => saveCfg({ i: +e.target.value });
  $('#prM').onchange = e => saveCfg({ m: e.target.value });
  $('#prH').onchange = e => saveCfg({ h: e.target.value });
  $('#prF').onchange = e => saveCfg({ f24: e.target.checked });
  $('#prAuto').onchange = e => { LS.set('prayer', Object.assign(prCfg(), { auto: e.target.checked })); if (e.target.checked) prLocate(false); };
  $('#prGeo').onclick = () => prLocate(false);
  if (prCfg().auto && Date.now() - prAutoAt > 6e5) { prAutoAt = Date.now(); prLocate(true); }
  clearInterval(prTimer); prTimer = setInterval(prTick, 20000);
}
/* العدّ التنازلي يُحسب من الساعة الحالية في كل مرة، ويُجدَّد دورياً وعند عودة التطبيق من الخلفية؛ فلا يبقى رقم قديم معروضاً */
function prTick() {
  try {
    const bar = $('#prBar'), el = $('#prLeft');
    if (!bar && !el) return;
    const x = prNext(prCfg());
    if (el) { if (el.dataset.nx !== x.x[0] && curRoute === 'prayer') return prayer(); el.textContent = prLeft(x.left); }
    if (bar) { const tmp = document.createElement('div'); tmp.innerHTML = prHomeCard(); const nb = tmp.firstElementChild; if (nb && nb.outerHTML !== bar.outerHTML) bar.replaceWith(nb); }
  } catch (e) {}
}
setInterval(prTick, 20000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') prTick(); });
window.addEventListener('focus', prTick); window.addEventListener('pageshow', prTick);
/* ---- الموقع التلقائي: أقرب مدينة معروفة تعطي الاسم وطريقة الحساب المعتمدة في بلدها ---- */
const kmBetween = (la1, lo1, la2, lo2) => { const R = Math.PI / 180, a = Math.sin((la2 - la1) * R / 2) ** 2 + Math.cos(la1 * R) * Math.cos(la2 * R) * Math.sin((lo2 - lo1) * R / 2) ** 2; return 12742 * Math.asin(Math.sqrt(a)); };
function prNearest(lat, lng) {
  let best = null; for (const c of PR_PLACES) for (const ci of c[5]) { const d = kmBetween(lat, lng, ci[2], ci[3]); if (!best || d < best.km) best = { km: d, ar: ci[0], en: ci[1], method: c[3] }; }
  return best;
}
let prAutoAt = 0;
function prSave(ch) { LS.set('prayer', Object.assign(prCfg(), ch)); if (curRoute === 'prayer') prayer(); }
function prLocate(silent) {
  const msg = t => { const e = $('#prMsg'); if (e) e.textContent = t; };
  if (!navigator.geolocation) { msg('تحديد الموقع غير متاح في هذا المتصفح.'); return; }
  msg('جارٍ تحديد موقعك…');
  navigator.geolocation.getCurrentPosition(pos => {
    const { latitude: lat, longitude: lng } = pos.coords, tz = Intl.DateTimeFormat().resolvedOptions().timeZone, nr = prNearest(lat, lng), cur = prCfg();
    const geo = { lat: +lat.toFixed(4), lng: +lng.toFixed(4), tz, label: `${lat.toFixed(3)}°, ${lng.toFixed(3)}°` };
    if (nr && nr.km <= 40) { geo.la = nr.ar; geo.le = nr.en; } if (nr && nr.km <= 1500) geo.mc = nr.method;
    if (silent && cur.c === 'GEO' && cur.geo && kmBetween(cur.geo.lat, cur.geo.lng, geo.lat, geo.lng) < 1) { msg('الموقع كما هو.'); return; }
    prSave({ c: 'GEO', geo }); setTimeout(() => msg('حُدّد موقعك' + (geo.la ? ': ' + (LANG === 'ar' ? geo.la : geo.le) : '') + '.'), 50);
  }, err => msg(err && err.code === 1 ? 'لم يُسمح بتحديد الموقع. اختر البلد والمدينة من القائمة.' : 'تعذّر تحديد الموقع الآن. اختر البلد والمدينة من القائمة.'), { timeout: 15000, maximumAge: 600000 });
}
/* ---- مواقيت شهر كامل: تنقّل بين الأشهر، وطباعة، وتنزيل ملف CSV ---- */
let prOff = 0;
function prMonthRows(cfg) {
  const now = new Date(), base = new Date(now.getFullYear(), now.getMonth() + prOff, 1), days = new Date(base.getFullYear(), base.getMonth() + 1, 0).getDate();
  return { base, rows: Array.from({ length: days }, (_, k) => { const d = new Date(base.getFullYear(), base.getMonth(), k + 1); return [d, prDay(d, cfg).t]; }) };
}
const hjParts = d => { try { const o = Object.fromEntries(new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(d).map(x => [x.type, x.value])); return [+o.day, +o.month, parseInt(o.year, 10)]; } catch (e) { return null; } };
const hjMonthName = d => { try { return new Intl.DateTimeFormat((LANG === 'ar' ? 'ar-SA' : 'en-GB') + '-u-ca-islamic-umalqura', { month: 'long' }).format(d); } catch (e) { return ''; } };
function prMonthHTML(cfg) {
  const { base, rows } = prMonthRows(cfg), P = prPlace(cfg), loc = LANG === 'ar' ? 'ar-EG' : 'en-GB', now = new Date();
  const title = new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric' }).format(base);
  const h1 = hjMonthName(rows[0][0]), h2 = hjMonthName(rows[rows.length - 1][0]), hy = hjParts(rows[0][0]);
  const dfmt = d => new Intl.DateTimeFormat(loc, { weekday: 'short', day: 'numeric' }).format(d);
  const hj = d => { const h = hjParts(d); return h ? `${n(h[0])} ${hjMonthName(d)}` : ''; };
  return `<div class="prmhead"><div><h2>${LANG === 'ar' ? 'مواقيت شهر ' + esc(title) : 'Prayer times for ' + esc(title)}</h2><p class="muted small" style="margin:0">${esc(h1)}${h2 && h2 !== h1 ? ' – ' + esc(h2) : ''}${hy ? ' ' + n(hy[2]) + (LANG === 'ar' ? ' هـ' : ' AH') : ''} · <span class="notranslate" translate="no">${esc(P.city)}</span></p></div>
    <div class="toolbar no-print"><button class="btn" data-pm="prev" type="button" aria-label="الشهر السابق">→ السابق</button><button class="btn" data-pm="now" type="button"${prOff === 0 ? ' disabled' : ''}>هذا الشهر</button><button class="btn" data-pm="next" type="button" aria-label="الشهر التالي">التالي ←</button><button class="btn" data-pm="print" type="button">طباعة</button><button class="btn" data-pm="csv" type="button">تنزيل CSV</button></div></div>
    <div class="tablebox"><table class="wtable prtable"><thead><tr><th>اليوم</th><th>الهجري</th>${PR_NAMES.map(x => `<th>${prName(x)}</th>`).join('')}</tr></thead><tbody>
    ${rows.map(([d, tt]) => `<tr${prOff === 0 && d.getDate() === now.getDate() ? ' class="today"' : ''}><td>${esc(dfmt(d))}</td><td class="muted">${esc(hj(d))}</td>${PR_NAMES.map(x => `<td>${prFmt(tt[x[0]], cfg.f24)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
function prCSV(cfg) {
  const { base, rows } = prMonthRows(cfg), P = prPlace(cfg), pad = x => String(x).padStart(2, '0');
  const hm = h => { const m = Math.round(h * 60) % 1440; return pad(Math.floor(m / 60)) + ':' + pad(m % 60); };
  const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const lines = [['Date', 'Hijri', ...PR_NAMES.map(x => x[2])].join(',')].concat(rows.map(([d, t]) => { const h = hjParts(d); return [iso(d), h ? `${h[2]}-${pad(h[1])}-${pad(h[0])}` : '', ...PR_NAMES.map(x => hm(t[x[0]]))].join(','); }));
  saveFile(`mawaqit-${base.getFullYear()}-${pad(base.getMonth() + 1)}.csv`, new Blob(['﻿' + lines.join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' }));
  toast('نُزّل ملف المواقيت');
}
/* ---- بوصلة القبلة: الزاوية من الشمال والمسافة إلى الكعبة، وتدور بحساس الجهاز إن توفّر ---- */
const kaabaKm = (lat, lng) => kmBetween(lat, lng, 21.4225, 39.8262);
const compass8 = a => ['شمال', 'شمال شرق', 'شرق', 'جنوب شرق', 'جنوب', 'جنوب غرب', 'غرب', 'شمال غرب'][Math.round(a / 45) % 8];
const compass8e = a => ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'][Math.round(a / 45) % 8];
function prQiblaHTML(P) {
  const q = qibla(P.lat, P.lng), km = Math.round(kaabaKm(P.lat, P.lng));
  const ticks = Array.from({ length: 36 }, (_, k) => `<line x1="0" y1="-118" x2="0" y2="${k % 9 === 0 ? -104 : k % 3 === 0 ? -109 : -112}" transform="rotate(${k * 10})"/>`).join('');
  const card = [['N', 0, LANG === 'ar' ? 'ش' : 'N'], ['E', 90, LANG === 'ar' ? 'شر' : 'E'], ['S', 180, LANG === 'ar' ? 'ج' : 'S'], ['W', 270, LANG === 'ar' ? 'غ' : 'W']].map(([k, a, t]) => `<text class="qcard${k === 'N' ? ' qn' : ''}" x="${(88 * Math.sin(a * Math.PI / 180)).toFixed(1)}" y="${(-88 * Math.cos(a * Math.PI / 180) + 5).toFixed(1)}" text-anchor="middle">${t}</text>`).join('');
  return `<section class="panel stack tight" id="prQibla"><h2>اتجاه القبلة</h2>
    <div class="qwrap"><svg class="qsvg notranslate" viewBox="-130 -130 260 260" role="img" aria-label="بوصلة القبلة" id="qSvg">
      <circle r="124" class="qring"/><g id="qDial" class="qdial"><circle r="118" class="qface"/>${ticks}${card}
        <g transform="rotate(${q.toFixed(2)})" id="qKaaba"><line x1="0" y1="0" x2="0" y2="-96" class="qray"/><rect x="-9" y="-130" width="18" height="18" rx="2" class="qk"/><rect x="-9" y="-124" width="18" height="3.4" class="qkb"/></g></g>
      <path d="M0 -66 L9 -44 L0 -50 L-9 -44 Z" class="qneedle"/><circle r="4" class="qpin"/></svg>
      <div class="qinfo stack tight"><div class="qdeg"><b id="qDeg">${n(Math.round(q))}°</b><span class="muted">من الشمال باتجاه عقارب الساعة <span class="notranslate" translate="no">(${LANG === 'ar' ? compass8(q) : compass8e(q)})</span></span></div>
        <div class="muted">المسافة إلى الكعبة المشرفة: <b>${n(km)}</b> كم</div>
        <div class="qstat" id="qStat" aria-live="polite">الدرجة محسوبة لموقعك بدقة، وتعمل دون إنترنت.</div>
        <div class="toolbar"><button class="btn pri" id="qOn" type="button"><svg><use href="#i-map"/></svg>شغّل بوصلة الجهاز</button></div>
        <p class="muted small" style="margin:0">ضع الجهاز أفقياً وبعيداً عن المعادن والمغناطيس، وحرّكه على شكل ٨ لمعايرته. عند التطابق يظهر وجه الكعبة في أعلى البوصلة. إن لم يتوفر الحساس فالقبلة في الاتجاه المبيّن بالدرجات من الشمال.</p></div></div></section>`;
}
let qSm = null, qHandler = null, qQ = 0;
function qStop() { if (qHandler) { window.removeEventListener('deviceorientationabsolute', qHandler, true); window.removeEventListener('deviceorientation', qHandler, true); qHandler = null; } qSm = null; }
function prQiblaSet(hd) { // hd: اتجاه الجهاز بالدرجات من الشمال
  const dial = $('#qDial'); if (!dial) return qStop();
  qSm = qSm == null ? hd : qSm + (((hd - qSm + 540) % 360) - 180) * 0.3; qSm = (qSm + 360) % 360;
  dial.setAttribute('transform', `rotate(${(-qSm).toFixed(1)})`);
  const d = ((qQ - qSm + 540) % 360) - 180, ad = Math.round(Math.abs(d)), ok = ad <= 4;
  $('#qSvg').classList.toggle('qok', ok);
  $('#qStat').textContent = ok ? 'أنت متجه نحو القبلة الآن.' : `أدِر جهازك ${n(ad)}° نحو ${d > 0 ? 'اليمين' : 'اليسار'}.`;
}
function qInit(P) {
  qQ = qibla(P.lat, P.lng);
  const on = $('#qOn'); if (!on) return;
  const start = () => {
    qStop();
    qHandler = e => { let hd = null;
      if (e.webkitCompassHeading != null) hd = e.webkitCompassHeading;
      else if ((e.absolute || e.type === 'deviceorientationabsolute') && e.alpha != null) {
        const R = Math.PI / 180, x = (e.beta || 0) * R, y = (e.gamma || 0) * R, z = e.alpha * R, cY = Math.cos(y), sY = Math.sin(y), cZ = Math.cos(z), sZ = Math.sin(z), sX = Math.sin(x), cX = Math.cos(x);
        hd = Math.abs(e.beta || 0) < 50 && Math.abs(e.gamma || 0) < 50 ? 360 - e.alpha // جهاز شبه أفقي: اتجاه رأس الجهاز
          : Math.atan2(-cZ * sY - sZ * sX * cY, -sZ * sY + cZ * sX * cY) / R; // جهاز قائم: اتجاه خلفية الجهاز
        hd = (hd % 360 + 360) % 360; }
      if (hd != null && !isNaN(hd)) prQiblaSet(hd); };
    window.addEventListener('deviceorientationabsolute', qHandler, true); window.addEventListener('deviceorientation', qHandler, true);
    $('#qStat').textContent = 'جارٍ قراءة حساس الاتجاه… حرّك الجهاز قليلاً.'; on.textContent = 'أوقف البوصلة';
    on.onclick = () => { qStop(); $('#qDial').setAttribute('transform', 'rotate(0)'); $('#qSvg').classList.remove('qok'); on.textContent = 'شغّل بوصلة الجهاز'; $('#qStat').textContent = 'أُوقفت البوصلة. الاتجاه المبيّن بالدرجات من الشمال.'; on.onclick = ask; };
  };
  const ask = () => {
    if (typeof DeviceOrientationEvent === 'undefined' && !('ondeviceorientationabsolute' in window)) { $('#qStat').textContent = 'جهازك أو متصفحك لا يوفّر حساس الاتجاه. استعمل الدرجة المبيّنة من الشمال.'; return; }
    if (typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function')
      DeviceOrientationEvent.requestPermission().then(r => r === 'granted' ? start() : ($('#qStat').textContent = 'لم يُسمح بالوصول إلى حساس الاتجاه.')).catch(() => ($('#qStat').textContent = 'تعذّر تشغيل حساس الاتجاه.'));
    else start();
  };
  on.onclick = ask;
}
function prHomeCard() {
  try { const cfg = prCfg(), P = prPlace(cfg), nx = prNext(cfg), { t } = prDay(new Date(), cfg);
    return `<a class="prbar panel" id="prBar" data-nx="${nx.x[0]}" href="#prayer"><span class="prwho"><svg><use href="#i-time"/></svg><span><span class="eyebrow">مواقيت الصلاة · <span class="notranslate" translate="no">${esc(P.city)}</span></span><b>${prName(nx.x)} ${prFmt(nx.h, cfg.f24)}</b> <span class="muted small">${prLeft(nx.left)}</span></span></span><span class="prmini">${PR_NAMES.filter(x => x[0] !== 'sunrise').map(x => `<span${x === nx.x ? ' class="on"' : ''}><small>${prName(x)}</small>${prFmt(t[x[0]], cfg.f24)}</span>`).join('')}</span></a>`; }
  catch (e) { return ''; }
}

/* ================= أذكار الصباح والمساء: نصوص «حصن المسلم» بتخريجها ودرجتها، ويُعرض كل ورد في وقته حسب مواقيت مدينة المستخدم (دون إنترنت) */
const ADHKAR = [{"id":"kursi","k":"b","c":1,"g":0,"q":[[2,255,255]],"pre":"أَعُوذُ بِاللَّهِ مِنَ الشَّيْطَانِ الرَّجِيمِ","v":"من قالها حين يصبح أُجير من الجن حتى يمسي، ومن قالها حين يمسي أُجير منهم حتى يصبح.","s":"الحاكم (1/562)، وصححه الألباني في صحيح الترغيب والترهيب (1/273)"},{"id":"baqara","k":"e","c":1,"g":0,"q":[[2,285,286]],"v":"من قرأ بالآيتين من آخر سورة البقرة في ليلة كفتاه.","s":"البخاري (5009)، ومسلم (807)"},{"id":"quls","k":"b","c":3,"g":1,"q":[[112,1,4],[113,1,5],[114,1,6]],"v":"من قالها حين يصبح وحين يمسي ثلاث مرات كفته من كل شيء.","s":"أبو داود (5082)، والترمذي (3575)، وانظر صحيح الترمذي (3/182)"},{"id":"mulk","k":"b","c":1,"g":0,"tm":"أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَٰذَا الْيَوْمِ وَخَيْرَ مَا بَعْدَهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَٰذَا الْيَوْمِ وَشَرِّ مَا بَعْدَهُ، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ","te":"أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ، وَالْحَمْدُ لِلَّهِ، لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ، رَبِّ أَسْأَلُكَ خَيْرَ مَا فِي هَٰذِهِ اللَّيْلَةِ وَخَيْرَ مَا بَعْدَهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِي هَٰذِهِ اللَّيْلَةِ وَشَرِّ مَا بَعْدَهَا، رَبِّ أَعُوذُ بِكَ مِنَ الْكَسَلِ وَسُوءِ الْكِبَرِ، رَبِّ أَعُوذُ بِكَ مِنْ عَذَابٍ فِي النَّارِ وَعَذَابٍ فِي الْقَبْرِ","v":"كان النبي ﷺ يقوله إذا أصبح وإذا أمسى.","s":"مسلم (2723)"},{"id":"bika","k":"b","c":1,"g":0,"tm":"اللَّهُمَّ بِكَ أَصْبَحْنَا، وَبِكَ أَمْسَيْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ النُّشُورُ","te":"اللَّهُمَّ بِكَ أَمْسَيْنَا، وَبِكَ أَصْبَحْنَا، وَبِكَ نَحْيَا، وَبِكَ نَمُوتُ، وَإِلَيْكَ الْمَصِيرُ","v":"كان النبي ﷺ يعلّمه أصحابه.","s":"الترمذي (3391)، وأبو داود (5068)، وانظر صحيح الترمذي (3/142)"},{"id":"sayyid","k":"b","c":1,"g":0,"t":"اللَّهُمَّ أَنْتَ رَبِّي لَا إِلَٰهَ إِلَّا أَنْتَ، خَلَقْتَنِي وَأَنَا عَبْدُكَ، وَأَنَا عَلَىٰ عَهْدِكَ وَوَعْدِكَ مَا اسْتَطَعْتُ، أَعُوذُ بِكَ مِنْ شَرِّ مَا صَنَعْتُ، أَبُوءُ لَكَ بِنِعْمَتِكَ عَلَيَّ، وَأَبُوءُ بِذَنْبِي فَاغْفِرْ لِي، فَإِنَّهُ لَا يَغْفِرُ الذُّنُوبَ إِلَّا أَنْتَ","v":"سيد الاستغفار: من قاله موقناً به حين يمسي فمات من ليلته دخل الجنة، وكذلك إذا أصبح.","s":"البخاري (6306)"},{"id":"ushhid","k":"b","c":4,"g":2,"tm":"اللَّهُمَّ إِنِّي أَصْبَحْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَٰهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّداً عَبْدُكَ وَرَسُولُكَ","te":"اللَّهُمَّ إِنِّي أَمْسَيْتُ أُشْهِدُكَ، وَأُشْهِدُ حَمَلَةَ عَرْشِكَ، وَمَلَائِكَتَكَ، وَجَمِيعَ خَلْقِكَ، أَنَّكَ أَنْتَ اللَّهُ لَا إِلَٰهَ إِلَّا أَنْتَ وَحْدَكَ لَا شَرِيكَ لَكَ، وَأَنَّ مُحَمَّداً عَبْدُكَ وَرَسُولُكَ","v":"من قالها أربع مرات أعتقه الله من النار.","s":"أبو داود (5069)، وحسّن إسناده ابن باز في تحفة الأخيار","n":"وضعّفه الألباني."},{"id":"nima","k":"b","c":1,"g":2,"tm":"اللَّهُمَّ مَا أَصْبَحَ بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ","te":"اللَّهُمَّ مَا أَمْسَى بِي مِنْ نِعْمَةٍ أَوْ بِأَحَدٍ مِنْ خَلْقِكَ فَمِنْكَ وَحْدَكَ لَا شَرِيكَ لَكَ، فَلَكَ الْحَمْدُ وَلَكَ الشُّكْرُ","v":"من قالها حين يصبح فقد أدى شكر يومه، ومن قالها حين يمسي فقد أدى شكر ليلته.","s":"أبو داود (5073)، وحسّن إسناده ابن باز في تحفة الأخيار","n":"وضعّفه الألباني."},{"id":"afini","k":"b","c":3,"g":1,"t":"اللَّهُمَّ عَافِنِي فِي بَدَنِي، اللَّهُمَّ عَافِنِي فِي سَمْعِي، اللَّهُمَّ عَافِنِي فِي بَصَرِي، لَا إِلَٰهَ إِلَّا أَنْتَ. اللَّهُمَّ إِنِّي أَعُوذُ بِكَ مِنَ الْكُفْرِ وَالْفَقْرِ، وَأَعُوذُ بِكَ مِنْ عَذَابِ الْقَبْرِ، لَا إِلَٰهَ إِلَّا أَنْتَ","v":"كان النبي ﷺ يدعو بها كل غداة وعشية ثلاثاً.","s":"أبو داود (5090)، وأحمد (5/42)، وحسّن إسناده ابن باز في تحفة الأخيار"},{"id":"hasbi","k":"b","c":7,"g":2,"t":"حَسْبِيَ اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ عَلَيْهِ تَوَكَّلْتُ وَهُوَ رَبُّ الْعَرْشِ الْعَظِيمِ","v":"من قالها حين يصبح وحين يمسي سبع مرات كفاه الله ما أهمّه من أمر الدنيا والآخرة.","s":"أبو داود (5081) موقوفاً على أبي الدرداء، وصحّح إسناده شعيب وعبد القادر الأرناؤوط في تحقيق زاد المعاد (2/376)","n":"والصحيح أنه موقوف، ولفظه ثابت في القرآن (التوبة 129)."},{"id":"afw","k":"b","c":1,"g":0,"t":"اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي الدُّنْيَا وَالْآخِرَةِ، اللَّهُمَّ إِنِّي أَسْأَلُكَ الْعَفْوَ وَالْعَافِيَةَ فِي دِينِي وَدُنْيَايَ وَأَهْلِي وَمَالِي، اللَّهُمَّ اسْتُرْ عَوْرَاتِي، وَآمِنْ رَوْعَاتِي، اللَّهُمَّ احْفَظْنِي مِنْ بَيْنِ يَدَيَّ، وَمِنْ خَلْفِي، وَعَنْ يَمِينِي، وَعَنْ شِمَالِي، وَمِنْ فَوْقِي، وَأَعُوذُ بِعَظَمَتِكَ أَنْ أُغْتَالَ مِنْ تَحْتِي","v":"لم يكن النبي ﷺ يدع هؤلاء الدعوات حين يمسي وحين يصبح.","s":"أبو داود (5074)، وابن ماجه (3871)، وصححه الألباني في صحيح ابن ماجه (2/332)"},{"id":"alim","k":"b","c":1,"g":0,"t":"اللَّهُمَّ عَالِمَ الْغَيْبِ وَالشَّهَادَةِ فَاطِرَ السَّمَاوَاتِ وَالْأَرْضِ، رَبَّ كُلِّ شَيْءٍ وَمَلِيكَهُ، أَشْهَدُ أَنْ لَا إِلَٰهَ إِلَّا أَنْتَ، أَعُوذُ بِكَ مِنْ شَرِّ نَفْسِي، وَمِنْ شَرِّ الشَّيْطَانِ وَشِرْكِهِ، وَأَنْ أَقْتَرِفَ عَلَىٰ نَفْسِي سُوءاً، أَوْ أَجُرَّهُ إِلَىٰ مُسْلِمٍ","v":"علّمه النبي ﷺ أبا بكر رضي الله عنه يقوله إذا أصبح وإذا أمسى وإذا أخذ مضجعه.","s":"الترمذي (3392)، وأبو داود (5067)، وانظر صحيح الترمذي (3/142)"},{"id":"bismillah","k":"b","c":3,"g":0,"t":"بِسْمِ اللَّهِ الَّذِي لَا يَضُرُّ مَعَ اسْمِهِ شَيْءٌ فِي الْأَرْضِ وَلَا فِي السَّمَاءِ وَهُوَ السَّمِيعُ الْعَلِيمُ","v":"من قالها ثلاثاً إذا أصبح وثلاثاً إذا أمسى لم يضره شيء.","s":"أبو داود (5088)، والترمذي (3388)، وابن ماجه (3869)، وحسّن إسناده ابن باز في تحفة الأخيار","n":"وصححه الألباني."},{"id":"radit","k":"b","c":3,"g":2,"t":"رَضِيتُ بِاللَّهِ رَبّاً، وَبِالْإِسْلَامِ دِيناً، وَبِمُحَمَّدٍ ﷺ نَبِيّاً","v":"من قالها حين يصبح وحين يمسي ثلاثاً كان حقاً على الله أن يرضيه يوم القيامة.","s":"أبو داود (5072)، والترمذي (3389)، وأحمد (4/337)، وحسّنه ابن باز في تحفة الأخيار","n":"وأصل الذكر صحيح في مسلم (386) عند سماع الأذان."},{"id":"hayy","k":"b","c":1,"g":1,"t":"يَا حَيُّ يَا قَيُّومُ بِرَحْمَتِكَ أَسْتَغِيثُ، أَصْلِحْ لِي شَأْنِي كُلَّهُ، وَلَا تَكِلْنِي إِلَىٰ نَفْسِي طَرْفَةَ عَيْنٍ","v":"أوصى به النبي ﷺ فاطمة رضي الله عنها أن تقوله إذا أصبحت وإذا أمست.","s":"الحاكم (1/545) وصححه ووافقه الذهبي، وحسّنه الألباني في صحيح الترغيب والترهيب (1/273)"},{"id":"fath","k":"b","c":1,"g":2,"tm":"أَصْبَحْنَا وَأَصْبَحَ الْمُلْكُ لِلَّهِ رَبِّ الْعَالَمِينَ، اللَّهُمَّ إِنِّي أَسْأَلُكَ خَيْرَ هَٰذَا الْيَوْمِ: فَتْحَهُ، وَنَصْرَهُ، وَنُورَهُ، وَبَرَكَتَهُ، وَهُدَاهُ، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِيهِ وَشَرِّ مَا بَعْدَهُ","te":"أَمْسَيْنَا وَأَمْسَى الْمُلْكُ لِلَّهِ رَبِّ الْعَالَمِينَ، اللَّهُمَّ إِنِّي أَسْأَلُكَ خَيْرَ هَٰذِهِ اللَّيْلَةِ: فَتْحَهَا، وَنَصْرَهَا، وَنُورَهَا، وَبَرَكَتَهَا، وَهُدَاهَا، وَأَعُوذُ بِكَ مِنْ شَرِّ مَا فِيهَا وَشَرِّ مَا بَعْدَهَا","s":"أبو داود (5084)، وحسّن إسناده شعيب وعبد القادر الأرناؤوط في تحقيق زاد المعاد (2/273)","n":"وضعّفه الألباني."},{"id":"fitra","k":"b","c":1,"g":0,"tm":"أَصْبَحْنَا عَلَىٰ فِطْرَةِ الْإِسْلَامِ، وَعَلَىٰ كَلِمَةِ الْإِخْلَاصِ، وَعَلَىٰ دِينِ نَبِيِّنَا مُحَمَّدٍ ﷺ، وَعَلَىٰ مِلَّةِ أَبِينَا إِبْرَاهِيمَ، حَنِيفاً مُسْلِماً وَمَا كَانَ مِنَ الْمُشْرِكِينَ","te":"أَمْسَيْنَا عَلَىٰ فِطْرَةِ الْإِسْلَامِ، وَعَلَىٰ كَلِمَةِ الْإِخْلَاصِ، وَعَلَىٰ دِينِ نَبِيِّنَا مُحَمَّدٍ ﷺ، وَعَلَىٰ مِلَّةِ أَبِينَا إِبْرَاهِيمَ، حَنِيفاً مُسْلِماً وَمَا كَانَ مِنَ الْمُشْرِكِينَ","s":"أحمد (3/406، 407)، وابن السني في عمل اليوم والليلة (34)، وانظر صحيح الجامع (4/209)"},{"id":"subhan","k":"b","c":100,"g":0,"t":"سُبْحَانَ اللَّهِ وَبِحَمْدِهِ","v":"من قالها حين يصبح وحين يمسي مائة مرة لم يأت أحد يوم القيامة بأفضل مما جاء به، إلا أحد قال مثل ما قال أو زاد عليه.","s":"مسلم (2692)"},{"id":"tahlil10","k":"b","c":10,"g":0,"t":"لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ","v":"عشر مرات، أو مرة واحدة عند الكسل؛ ومن قالها عشراً كان كمن أعتق أربعة أنفس من ولد إسماعيل.","s":"مسلم (2693)، وانظر صحيح الترغيب والترهيب (1/272)"},{"id":"tahlil100","k":"m","c":100,"g":0,"t":"لَا إِلَٰهَ إِلَّا اللَّهُ وَحْدَهُ لَا شَرِيكَ لَهُ، لَهُ الْمُلْكُ وَلَهُ الْحَمْدُ، وَهُوَ عَلَىٰ كُلِّ شَيْءٍ قَدِيرٌ","v":"مائة مرة إذا أصبح: كانت له عدل عشر رقاب، وكتبت له مائة حسنة، ومحيت عنه مائة سيئة، وكانت له حرزاً من الشيطان يومه ذلك حتى يمسي.","s":"البخاري (3293)، ومسلم (2691)"},{"id":"adad","k":"m","c":3,"g":0,"t":"سُبْحَانَ اللَّهِ وَبِحَمْدِهِ: عَدَدَ خَلْقِهِ، وَرِضَا نَفْسِهِ، وَزِنَةَ عَرْشِهِ، وَمِدَادَ كَلِمَاتِهِ","v":"قالها النبي ﷺ لجويرية رضي الله عنها بعد صلاة الصبح، وأخبر أنها لو وُزنت بما قالت منذ اليوم لوزنتهن.","s":"مسلم (2726)"},{"id":"ilm","k":"m","c":1,"g":0,"t":"اللَّهُمَّ إِنِّي أَسْأَلُكَ عِلْماً نَافِعاً، وَرِزْقاً طَيِّباً، وَعَمَلاً مُتَقَبَّلاً","v":"كان النبي ﷺ يقوله إذا صلى الصبح حين يسلم.","s":"ابن ماجه (925)، وابن السني (54)، وصححه الألباني في صحيح ابن ماجه"},{"id":"istighfar","k":"m","c":100,"g":0,"t":"أَسْتَغْفِرُ اللَّهَ وَأَتُوبُ إِلَيْهِ","v":"كان النبي ﷺ يستغفر الله ويتوب إليه في اليوم مائة مرة.","s":"البخاري (6307)، ومسلم (2702)"},{"id":"kalimat","k":"e","c":3,"g":0,"t":"أَعُوذُ بِكَلِمَاتِ اللَّهِ التَّامَّاتِ مِنْ شَرِّ مَا خَلَقَ","v":"من قالها حين يمسي لم يضره لدغ تلك الليلة.","s":"مسلم (2709)، وأحمد (2/290)، والنسائي في عمل اليوم والليلة (590)"},{"id":"salat","k":"b","c":10,"g":2,"t":"اللَّهُمَّ صَلِّ وَسَلِّمْ عَلَىٰ نَبِيِّنَا مُحَمَّدٍ","v":"من صلى عليّ حين يصبح عشراً وحين يمسي عشراً أدركته شفاعتي يوم القيامة.","s":"الطبراني، وانظر مجمع الزوائد (10/120)، وصحيح الترغيب والترهيب (1/273)","n":"وفي إسناده كلام، وفضل الصلاة على النبي ﷺ ثابت في مسلم (408)."}];
const ADH_ORDER = {"m":["kursi","quls","mulk","bika","sayyid","ushhid","nima","afini","hasbi","afw","alim","bismillah","radit","hayy","fath","fitra","subhan","tahlil10","tahlil100","adad","ilm","istighfar","salat"],"e":["kursi","baqara","quls","mulk","bika","sayyid","ushhid","nima","afini","hasbi","afw","alim","bismillah","radit","hayy","fath","fitra","subhan","tahlil10","kalimat","salat"]};
const ADH_GRADE = [['صحيح', 'g0'], ['حسن', 'g1'], ['مختلف فيه', 'g2']];
const ADH_BASMALA = 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ';
let adhSel = null; // الورد المفتوح يدوياً في هذه الجلسة
const adhTx = (id, f) => LANG === 'ar' || !I18N.dict ? null : (I18N.dict['§a.' + id + '.' + f] ?? null);
const adhList = kind => ADH_ORDER[kind].map(id => ADHKAR.find(x => x.id === id)).filter(Boolean);
const adhText = (x, kind) => x.t || (kind === 'm' ? x.tm : x.te) || '';
function adhNow(cfg) { // أيّ الوردين وقته الآن، بمواقيت مدينة المستخدم وساعتها
  const now = new Date(), { t, tz, P } = prDay(now, cfg), h = ((now.getTime() / 36e5 + tz) % 24 + 24) % 24;
  const local = ms => new Date(ms + tz * 36e5).toISOString().slice(0, 10);
  if (h >= t.fajr && h < t.asr) return { kind: 'm', ph: h < t.sunrise ? 0 : h < t.dhuhr ? 1 : 2, day: local(now.getTime()), t, P };
  return { kind: 'e', ph: h >= t.asr && h < t.maghrib ? 3 : h >= t.maghrib && h < t.isha ? 4 : 5, day: h < t.fajr ? local(now.getTime() - 864e5) : local(now.getTime()), t, P };
}
const ADH_MSG = ['أفضل وقتها الآن: من الفجر إلى طلوع الشمس.', 'وقتها الآن، وأفضله ما كان بعد الفجر.', 'يمتد وقتها عند بعض العلماء إلى العصر، فإن فاتتك فاقرأها الآن.',
  'أفضل وقتها الآن: من العصر إلى غروب الشمس.', 'وقتها الآن، ويمتد عند كثير من العلماء إلى أول الليل.', 'يمتد وقتها عند كثير من العلماء في الليل، وتبدأ أذكار الصباح مع الفجر.'];
const ADH_NEXT = [['sunrise', 'الشروق'], ['dhuhr', 'الظهر'], ['asr', 'العصر'], ['maghrib', 'المغرب'], ['isha', 'العشاء'], ['fajr', 'الفجر']];
function adhProg(kind, day) { // عدّاد كل ذكر لليوم الحالي، ويبدأ من جديد مع كل ورد
  const all = LS.get('adhkar', {}) || {}, p = all[kind];
  return p && p.day === day ? p : { day, c: {} };
}
function adhSave(kind, p) { const all = LS.get('adhkar', {}) || {}; all[kind] = p; LS.set('adhkar', all); }
const adhDone = (kind, p) => adhList(kind).filter(x => (p.c[x.id] || 0) >= x.c).length;
function adhItem(x, kind, i, p) {
  const cnt = Math.min(p.c[x.id] || 0, x.c), done = cnt >= x.c, [gl, gc] = ADH_GRADE[x.g];
  let body;
  if (x.q) body = (x.pre ? `<p class="adh-pre notranslate" translate="no">${esc(x.pre)}</p>` : '') + x.q.map(([s, a1, a2]) => {
    const i1 = idxOf(s, a1), i2 = idxOf(s, a2); let h = ''; for (let k = i1; k <= i2; k++) h += esc(ayahText(k)) + ` <span class="num" data-ayah="${k}">﴿${n(Q.ayat[k][1])}﴾</span> `;
    return `${x.q.length > 1 ? `<p class="adh-pre notranslate" translate="no">${ADH_BASMALA}</p>` : ''}<div class="ayah adh-q" data-from="${i1}" data-to="${i2}">${h}<span class="adh-ref">${esc(LANG !== 'ar' && I18N.sur?.[Q.surahs[s - 1].name] || Q.surahs[s - 1].name)}</span></div>`; }).join('');
  else body = `<p class="adh-txt notranslate" translate="no">${esc(adhText(x, kind))}</p>`;
  const mean = !x.q && LANG !== 'ar' ? adhTx(x.id, x.t ? 'm' : kind) : null;
  const v = adhTx(x.id, 'v') ?? x.v, s = adhTx(x.id, 's') ?? x.s, note = x.n ? (adhTx(x.id, 'n') ?? x.n) : '';
  const nt = t => LANG !== 'ar' && !ARX.test(t) ? ' class="notranslate" translate="no"' : '';
  const copy = x.q ? [x.pre || '', ...x.q.map(([s1, a1, a2]) => { const o = []; for (let k = idxOf(s1, a1); k <= idxOf(s1, a2); k++) o.push(ayahText(k)); return (x.q.length > 1 ? ADH_BASMALA + ' ' : '') + o.join(' '); })].filter(Boolean).join('\n') : adhText(x, kind);
  return `<li class="adh-card${done ? ' done' : ''}" id="adh-${x.id}">
    <div class="adh-top"><span class="adh-n">${n(i + 1)}</span><span class="chip ${gc}">${gl}</span>${x.c > 1 ? `<span class="adh-rep">× ${n(x.c)}</span>` : ''}</div>
    ${body}
    ${mean ? `<p class="adh-mean notranslate" translate="no">${esc(mean)}</p>` : ''}
    ${v ? `<p class="adh-v"><span${nt(v)}>${esc(v)}</span></p>` : ''}
    <p class="adh-src"><b>التخريج</b>: <span${nt(s)}>${esc(s)}</span>${note ? ` <span${nt(note)}>${esc(note)}</span>` : ''}</p>
    <div class="adh-act"><button type="button" class="adh-count" data-adhc="${x.id}" aria-label="اضغط للعدّ"><b>${n(cnt)}</b><span>/ ${n(x.c)}</span></button><span class="muted small adh-tap">${done ? 'تمّت بحمد الله' : 'اضغط للعدّ'}</span><button type="button" class="btn ghost adh-copy" data-copy="${esc(copy)}" title="نسخ"><svg><use href="#i-copy"/></svg>نسخ</button></div>
  </li>`;
}
function adhkar() {
  const cfg = prCfg(), A = adhNow(cfg), kind = adhSel || A.kind, list = adhList(kind), p = adhProg(kind, A.day);
  const done = adhDone(kind, p), pct = Math.round(done / list.length * 100);
  const nx = A.kind === 'm' ? ADH_NEXT[[0, 1, 2][A.ph]] : ADH_NEXT[[3, 4, 5][A.ph - 3]];
  const tab = k => `<button type="button" role="tab" class="adh-tab ${k}" data-adhk="${k}" aria-selected="${k === kind}"><svg><use href="#${k === 'm' ? 'i-sun' : 'i-moon'}"/></svg><span>${k === 'm' ? 'أذكار الصباح' : 'أذكار المساء'}</span>${k === A.kind ? '<em class="chip ok">وقتها الآن</em>' : ''}</button>`;
  V(`<div class="stack adh ${kind}" style="max-width:920px">
    <div class="adh-head"><div><div class="eyebrow">أذكار الصباح والمساء · <span class="notranslate" translate="no">${esc(A.P.city)}</span></div><h1>${kind === 'm' ? 'أذكار الصباح' : 'أذكار المساء'}</h1>
      <p class="lead" style="margin:4px 0 0">${kind === A.kind ? `<span>${ADH_MSG[A.ph]}</span> <span class="chip"><span>${nx[1]}</span> <b class="notranslate" translate="no">${prFmt(A.t[nx[0]], cfg.f24)}</b></span>` : 'ورد الصباح والمساء من حصن المسلم بتخريجه، يظهر لك في وقته حسب مدينتك.'}</p></div>
      <a class="btn" href="#prayer"><svg><use href="#i-map"/></svg>غيّر المدينة</a></div>
    <div class="adh-tabs" role="tablist">${tab('m')}${tab('e')}</div>
    <section class="adh-prog panel"><div class="adh-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${list.length}" aria-valuenow="${done}"><i style="width:${pct}%"></i></div><span id="adhDoneTxt">${done === list.length ? 'تمّت بحمد الله' : `أتممت ${n(done)} من ${n(list.length)}`}</span><button class="btn ghost" id="adhReset" type="button">ابدأ من جديد</button></section>
    <ol class="adh-list">${list.map((x, i) => adhItem(x, kind, i, p)).join('')}</ol>
    <section class="panel stack tight adh-about"><h2>وقت الأذكار ومصادرها</h2>
      <p>قال الله تعالى: ﴿فَسُبْحَانَ اللَّهِ حِينَ تُمْسُونَ وَحِينَ تُصْبِحُونَ﴾ [الروم: 17]، وقال: ﴿وَسَبِّحْ بِحَمْدِ رَبِّكَ قَبْلَ طُلُوعِ الشَّمْسِ وَقَبْلَ الْغُرُوبِ﴾ [ق: 39].</p>
      <p>تظهر أذكار الصباح من الفجر حتى العصر، وأذكار المساء من العصر حتى الفجر، محسوبة من مواقيت الصلاة لمدينتك وتعمل دون إنترنت. وأفضل وقت الصباح ما بين الفجر وطلوع الشمس، وأفضل وقت المساء ما بين العصر والغروب، ويمكنك فتح الورد الآخر في أي وقت.</p>
      <p class="muted small" style="margin:0">النصوص من كتاب «حصن المسلم من أذكار الكتاب والسنة» للدكتور سعيد بن علي بن وهف القحطاني، وآيات القرآن من المصحف المضمّن برواية حفص. ويُذكر مع كل ذكر تخريجه ودرجته بأمانة، فما اختلف المحدثون في تصحيحه وُسم بأنه «مختلف فيه».</p>
    </section></div>`);
  $$('[data-adhk]').forEach(b => b.onclick = () => { adhSel = b.dataset.adhk; adhkar(); });
  $('#adhReset').onclick = () => { adhSave(kind, { day: p.day, c: {} }); adhkar(); };
  $$('[data-adhc]').forEach(b => b.onclick = () => {
    const x = ADHKAR.find(y => y.id === b.dataset.adhc), c = Math.min((p.c[x.id] || 0) + 1, x.c); if ((p.c[x.id] || 0) >= x.c) return;
    p.c[x.id] = c; adhSave(kind, p); b.querySelector('b').textContent = n(c);
    try { navigator.vibrate?.(c >= x.c ? [30, 40, 30] : 12); } catch (e) {}
    if (c >= x.c) { const li = b.closest('.adh-card'); li.classList.add('done'); li.querySelector('.adh-tap').textContent = 'تمّت بحمد الله';
      const d = adhDone(kind, p), bar = $('.adh-bar'); bar.setAttribute('aria-valuenow', d); bar.firstElementChild.style.width = Math.round(d / list.length * 100) + '%';
      $('#adhDoneTxt').textContent = d === list.length ? 'تمّت بحمد الله' : `أتممت ${n(d)} من ${n(list.length)}`;
      const nxt = li.parentElement.querySelector('.adh-card:not(.done)'); if (nxt) setTimeout(() => nxt.scrollIntoView({ behavior: 'smooth', block: 'center' }), 250); }
  });
}
function adhHomeCard() {
  try { const cfg = prCfg(), A = adhNow(cfg), list = adhList(A.kind), d = adhDone(A.kind, adhProg(A.kind, A.day)), m = A.kind === 'm';
    return `<a class="adhbar panel ${A.kind}" href="#adhkar"><span class="adh-ic"><svg><use href="#${m ? 'i-sun' : 'i-moon'}"/></svg></span><span class="adh-hb"><span class="eyebrow">وقتها الآن</span><b>${m ? 'أذكار الصباح' : 'أذكار المساء'}</b><span class="adh-bar sm"><i style="width:${Math.round(d / list.length * 100)}%"></i></span><span class="muted small">${d === list.length ? 'تمّت بحمد الله' : `أتممت ${n(d)} من ${n(list.length)}`}</span></span><span class="btn primary">${d ? 'أكمل الورد' : 'ابدأ الورد'}</span></a>`; }
  catch (e) { return ''; }
}
function adhChip() {
  try { const A = adhNow(prCfg()), m = A.kind === 'm';
    return `<a class="adh-chip ${A.kind}" href="#adhkar"><svg><use href="#${m ? 'i-sun' : 'i-moon'}"/></svg><span>${m ? 'أذكار الصباح' : 'أذكار المساء'}</span><em>وقتها الآن</em></a>`; }
  catch (e) { return ''; }
}

/* ================= languages: picker, English UI dictionary, Google Translate for other languages, approved meaning translations */
const I18N = { dict: null, sur: null, idx: [], mean: null, meanCode: '', miss: new Map(), outs: new Set(), mtOn: false, dictCode: '' };
const ARX = /[؀-ۿ]/, DIGRX = /[0-9٠-٩][0-9٠-٩٬,.٫]*/g;
const toLat = s => s.replace(/[٠-٩]/g, d => d.charCodeAt(0) - 1632).replace(/٬/g, ',').replace(/٫/g, '.');
const GT_CODE = { he: 'iw', jv: 'jw', prs: 'fa-AF', kmr: 'ku', ku: 'ckb', 'zh-CN': 'zh-CN', 'zh-TW': 'zh-TW', tl: 'tl', ber: 'ber' };
const I18N_SKIP = '.ayah,.num,.mean,.notranslate,[translate="no"],script,style,textarea,code,.langlist';
const langRow = c => I18N.idx.find(r => r[0] === c);
const isRTL = c => c === 'ar' || !!(langRow(c) || [])[4];
let surRx = null;
// صيغ العدد العربية تُردّ إلى رقم + مفرد قبل البحث في القاموس
const CNT0 = [[/آية واحدة/g, '1 آية'], [/آيتين|آيتان/g, '2 آية'], [/([0-9٠-٩][0-9٠-٩٬,.٫]* )آيات/g, '$1آية'], [/مرة واحدة/g, '1 مرة'], [/مرتين|مرتان/g, '2 مرة'], [/([0-9٠-٩][0-9٠-٩٬,.٫]* )مرات/g, '$1مرة'],
  [/حديث واحد/g, '1 حديث'], [/حديثين|حديثان/g, '2 حديث'], [/([0-9٠-٩][0-9٠-٩٬,.٫]* )(?:أحاديث|حديثاً)/g, '$1حديث'], [/صيغة واحدة/g, '1 صيغة'], [/صيغتين/g, '2 صيغة'], [/([0-9٠-٩][0-9٠-٩٬,.٫]* )صيغ(?!ة)/g, '$1صيغة'],
  [/واحدة مكية/g, '1 مكية'], [/اثنتان مكيتان/g, '2 مكية'], [/واحدة مدنية/g, '1 مدنية'], [/اثنتان مدنيتان/g, '2 مدنية']];
const CNT = CNT0.map(([re, r]) => LB_OK ? [new RegExp('(?<![\\u0600-\\u06FF])' + re.source, 'g'), r] : [new RegExp('(^|[^\\u0600-\\u06FF])(?:' + re.source + ')', 'g'), (m, p) => p + m.slice(p.length).replace(new RegExp('^(?:' + re.source + ')$'), r)]);
function trRx(c) {
  if (I18N.rx) for (const [re, out] of I18N.rx) { const g = c.match(re); if (!g) continue; let bad = false;
    const r = out.replace(/\$(\d)/g, (_, i) => g[i] ?? '').replace(/%(\d)/g, (_, i) => { if (g[i] == null || g[i] === '') return ''; const t = ARX.test(g[i]) ? trKey(g[i]) : g[i]; if (t == null) bad = true; return t ?? ''; });
    if (!bad) return r; }
  return null;
}
function trLookup(k) {
  const d = I18N.dict; if (d[k] != null) return d[k];
  const m = k.match(/^([·•→←(«﴿\s-]*)(.*?)([·•→←)»﴾:.،؛\s-]*)$/); if (!m || !m[2]) return trRx(k);
  const [, pre, core, suf] = m;
  // the suffix may hold a closing bracket that belongs to the text: try the text with it first
  const s2 = suf.match(/^[)»﴾]*/)[0], core2 = core + s2, suf2 = suf.slice(s2.length), pre2 = pre.endsWith('(') && s2 ? pre : pre;
  for (const [c, sf] of (s2 ? [[core2, suf2], [core, suf]] : [[core, suf]])) {
    const v = d[c] ?? trRx(c);
    if (v != null) return pre2 + v + sf.replace(/،/g, ',').replace(/؛/g, ';');
  }
  return null;
}
function trKey(k) {
  let v = trLookup(k); if (v != null) return v;
  if (surRx) { const names = []; const k3 = k.replace(surRx, (m, a, b) => { names.push(I18N.sur[LB_OK ? a : b]); return LB_OK ? '@' : a + '@'; }); if (names.length) { v = trLookup(k3); if (v != null) { let q = 0; return v.replace(/@(\d+)?/g, (m, i) => (i ? names[i - 1] : names[q++]) ?? ''); } } }
  for (const sep of [' | ', ' · ', ' — ', '؛ ', '، ', ': ', ' و']) if (k.includes(sep)) { const parts = k.split(sep).map(p => ARX.test(p) ? trKey(p) : p); if (parts.every(p => p != null)) return parts.join(sep === '، ' ? ', ' : sep === '؛ ' ? '; ' : sep === ' و' ? ' and ' : sep); }
  return null;
}
function trStr(s) {
  if (!ARX.test(s) || !I18N.dict) return null;
  let k = s.replace(/\s+/g, ' ').trim(); for (const [re, r] of CNT) k = k.replace(re, r);
  const nums = []; k = k.replace(DIGRX, m => { nums.push(toLat(m)); return '#'; });
  if (!k) return null;
  let v = trKey(k);
  if (v == null) { if (!I18N.quiet && k.length < 400 && k.replace(/[\s#]/g, "").length > 2 && !/^[A-Za-z(«]/.test(k) && !/[\u064B-\u0652\u06E1]/.test(k) && !/^(\S )+\S$/.test(k)) I18N.miss.set(k, (I18N.miss.get(k) || 0) + 1); return null; }
  let j = 0; v = v.replace(/#(\d+)?/g, (m, i) => (i ? nums[i - 1] : nums[j++]) ?? '').replace(/\b1 (verse|time|hadith|form|surah|word|letter|root|passage|result|place|entr|index|node|link)(?:e?s|ies)\b/g, (m, w) => '1 ' + (w === 'entr' ? 'entry' : w === 'index' ? 'index' : w));
  if (document.documentElement.dir === 'ltr') v = v.replace(/[→←]/g, c => c === '→' ? '←' : '→');
  return (/^\s/.test(s) ? ' ' : '') + v + (/\s$/.test(s) ? ' ' : '');
}
function trText(t) {
  const o = t.nodeValue; if (!o || I18N.outs.has(o) || !ARX.test(o)) return;
  const v = trStr(o); if (v != null) { I18N.outs.add(v); t.nodeValue = v; return; }
  mtQueue(t);
}
/* ترجمة النصوص الطويلة غير الموجودة في القاموس (التفاسير والأحاديث والأخبار) عند الاتصال، مع حفظها على الجهاز */
const MT = { q: new Map(), t: 0, st: 0, cache: null };
function mtCache() { if (!MT.cache) { try { MT.cache = JSON.parse(localStorage.getItem('quran-mt-' + LANG) || '{}'); } catch (e) { MT.cache = {}; } } return MT.cache; }
function mtSave() { clearTimeout(MT.st); MT.st = setTimeout(() => { try { let s = JSON.stringify(MT.cache); if (s.length > 3e6) { MT.cache = {}; s = '{}'; } localStorage.setItem('quran-mt-' + LANG, s); } catch (e) {} }, 1500); }
function mtApply(nd, src, v) { if (!nd.isConnected || nd.nodeValue !== src) return; const out = (/^\s/.test(src) ? ' ' : '') + v + (/\s$/.test(src) ? ' ' : ''); I18N.outs.add(out); nd.nodeValue = out; }
function mtQueue(nd) {
  const src = nd.nodeValue, k = src.replace(/\s+/g, ' ').trim(), bare = k.replace(/[\s\d٠-٩#.,:;()«»﴿﴾،؛-]/g, '');
  if (bare.length < 3 || /^(\S )+\S$/.test(k) || (k.length < 40 && /[ً-ْٰۡ]/.test(k))) return; // الحروف والجذور وألفاظ المصحف تبقى بالعربية
  const c = mtCache()[k]; if (c != null) return mtApply(nd, src, c);
  if (!I18N.mtOn) return;
  let e = MT.q.get(k); if (!e) MT.q.set(k, e = []); e.push([nd, src]);
  clearTimeout(MT.t); MT.t = setTimeout(mtFlush, 200);
}
function mtSplit(k) { if (k.length <= 4000) return [k]; const out = []; let cur = ''; for (const s of splitAfter(k, '.!؟?،:')) { if (cur && cur.length + s.length > 3800) { out.push(cur); cur = ''; } cur += (cur ? ' ' : '') + s; } if (cur) out.push(cur); return out.flatMap(x => x.length > 4000 ? x.match(/[\s\S]{1,3800}/g) : [x]); }
async function mtFlush() {
  const entries = [...MT.q.entries()].map(([k, nodes]) => ({ k, nodes, parts: mtSplit(k), res: [] })); MT.q.clear();
  const flat = entries.flatMap(e => e.parts.map((p, i) => [e, i, p]));
  const tl = GT_CODE[LANG] || LANG;
  for (let i = 0; i < flat.length;) {
    const b = []; let n = 0; while (i < flat.length && b.length < 60 && (!b.length || n + flat[i][2].length < 4500)) { n += flat[i][2].length; b.push(flat[i++]); }
    try {
      const body = new URLSearchParams(); b.forEach(x => body.append('q', x[2]));
      const r = await fetch(`https://translate.googleapis.com/translate_a/t?client=gtx&sl=ar&tl=${encodeURIComponent(tl)}`, { method: 'POST', body });
      if (!r.ok) throw new Error(r.status);
      let j = await r.json(); if (!Array.isArray(j)) j = [j]; if (b.length === 1 && j.length !== 1) j = [j];
      j = j.map(x => Array.isArray(x) ? x[0] : x);
      b.forEach(([e, pi], z) => { e.res[pi] = j[z]; });
    } catch (err) { if (!navigator.onLine) I18N.mtOn = false; }
  }
  for (const e of entries) { if (e.res.length !== e.parts.length || e.res.some(x => !x)) continue; const v = e.res.join(' '); MT.cache[e.k] = v; e.nodes.forEach(([nd, src]) => mtApply(nd, src, v)); }
  mtSave();
}
function trNode(root) {
  if (!I18N.dict || !root) return;
  if (root.nodeType === 3) { const p = root.parentElement; if (p && !p.closest(I18N_SKIP)) trText(root); return; }
  if (root.nodeType !== 1 || root.closest(I18N_SKIP)) return;
  const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: x => x.nodeType === 1 ? (x.matches(I18N_SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP) : NodeFilter.FILTER_ACCEPT });
  let x; const list = []; while (x = tw.nextNode()) list.push(x);
  for (const t of list) { I18N.quiet = !!t.parentElement?.closest('blockquote,.snip,.tafsir,#tbody,#gbody,.rq,.wtable td:nth-child(2)'); trText(t); }
  I18N.quiet = false;
  for (const el of [root, ...root.querySelectorAll('[placeholder],[title],[aria-label],input[type=button],input[type=submit]')]) {
    if (el.closest(I18N_SKIP)) continue;
    for (const a of ['placeholder', 'title', 'aria-label']) { const o = el.getAttribute && el.getAttribute(a); if (o && ARX.test(o) && !I18N.outs.has(o)) { const v = trStr(o); if (v != null) { I18N.outs.add(v.trim()); el.setAttribute(a, v.trim()); } } }
    if (el.type === 'button' || el.type === 'submit') { const v = el.value && trStr(el.value); if (v) el.value = v.trim(); }
  }
}
/* معنى الآية بلغة الزائر تحت النص العربي، من ترجمة معتمدة مضمّنة (لا ترجمة آلية للقرآن) */
function addMeanings(root) {
  if (!I18N.mean || !root || root.nodeType !== 1) return;
  const els = root.matches?.('.ayah') ? [root] : [...root.querySelectorAll('.ayah')];
  for (const el of els) {
    if (el.dataset.mean || el.id === 'hzText' || el.classList.contains('basmala')) continue;
    let ids = [];
    if (el.dataset.from) { for (let k = +el.dataset.from; k <= +el.dataset.to; k++) ids.push(k); }
    else { const nm = el.querySelector('.num[data-ayah]'); if (nm) ids = [+nm.dataset.ayah]; }
    if (!ids.length) continue;
    el.dataset.mean = '1';
    const r = langRow(I18N.meanCode) || [];
    const box = document.createElement('div'); box.className = 'mean notranslate'; box.translate = false; box.setAttribute('translate', 'no');
    box.dir = r[4] ? 'rtl' : 'ltr'; box.lang = I18N.meanCode;
    box.innerHTML = ids.map(i => esc(I18N.mean[i] || '')).join(' ') + `<span class="mean-src">${esc(r[1] || '')} · ${esc(r[2] || '')}</span>`;
    el.after(box);
  }
}
function setLang(c) { if (!FILE_MODE) { const dir = location.pathname.replace(/[^/]*$/, ''); document.cookie = `googtrans=;path=${dir};expires=Thu, 01 Jan 1970 00:00:00 GMT`; } try { if (c === 'ar') localStorage.removeItem('quran-lang'); else localStorage.setItem('quran-lang', c); } catch (e) {} location.reload(); }
function langMenu() {
  const opt = (c, nm, sub, rtl, cls = '') => `<button class="langopt${cls}${c === LANG ? ' on' : ''}" data-lang="${c}" lang="${c}" aria-pressed="${c === LANG}"><span class="lang-code" dir="ltr">${esc(c.split('-')[0].toUpperCase())}</span><span class="lang-txt"><b dir="${rtl ? 'rtl' : 'ltr'}">${esc(nm)}</b><small dir="ltr">${esc(sub)}</small></span>${c === LANG ? '<svg class="lang-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>' : ''}</button>`;
  const rest = I18N.idx.filter(r => r[0] !== 'en');
  openDrawer(`<div class="stack langlist notranslate" translate="no">
  <div class="lang-head"><svg class="lang-globe"><use href="#i-globe"/></svg><div><h2>اللغة <span class="lang-sep">·</span> <span dir="ltr">Language</span></h2><p class="muted small">اختر لغة المنصة <span class="lang-sep">·</span> <span dir="ltr">Choose your language</span></p></div></div>
  <div class="lang-main">${opt('en', 'English', 'Main language', 0, ' big')}${opt('ar', 'العربية', 'اللغة الأساسية', 1, ' big')}</div>
  <div class="lang-sec"><span>لغات أخرى</span><span dir="ltr">Other languages · ${rest.length}</span></div>
  <input type="search" id="langQ" placeholder="ابحث عن لغة · Search" aria-label="ابحث عن لغة">
  <div class="langgrid" id="langGrid">${rest.map(r => opt(r[0], r[1], r[5], r[4])).join('')}</div>
  <p class="muted small lang-note">النص القرآني يبقى بالعربية دائماً، وتُعرض تحته ترجمة معتمدة لمعانيه بكل لغة. <span dir="ltr">The Arabic Quran text is never machine-translated; an approved translation of its meanings appears below it.</span></p></div>`);
  $('.langlist').onclick = e => { const b = e.target.closest('[data-lang]'); if (b) setLang(b.dataset.lang); };
  $('#langQ').oninput = e => { const q = e.target.value.trim().toLowerCase(); $$('#langGrid .langopt').forEach(b => { b.hidden = q && !b.textContent.toLowerCase().includes(q) && !b.dataset.lang.startsWith(q); }); };
}
async function i18nInit() {
  const btn = $('#langBtn'); if (btn) { btn.onclick = langMenu; const lb = $('#langCode'); if (lb) lb.textContent = LANG === 'ar' ? 'ع' : LANG.split('-')[0].toUpperCase(); }
  try { I18N.idx = await getJSON('data/tr/index.json'); } catch (e) { I18N.idx = []; }
  if (LANG === 'ar') return;
  const html = document.documentElement, rtl = isRTL(LANG);
  html.lang = LANG; html.dir = rtl ? 'rtl' : 'ltr'; html.classList.add('i18n', rtl ? 'i18n-rtl' : 'i18n-ltr');
  const loadDict = async code => { if (I18N.dict) return true; try { const d = await getJSON(`data/i18n/${code}.json`); I18N.sur = d.__surahs; I18N.rx = (d.__rx || []).map(([a, b]) => [new RegExp('^' + a + '$'), b]); delete d.__surahs; delete d.__rx; I18N.dict = d; I18N.dictCode = code; if (window.CMS) CMS.mergeTr(); if (window.CMS) CMS.mergeTr(); if (window.CMS) CMS.mergeTr();
    const names = Object.keys(I18N.sur).sort((a, b) => b.length - a.length).map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    surRx = new RegExp(LB_OK ? `(?<![\\u0600-\\u06FF])(${names.join('|')})(?=:? #|$|[،؛)﴾]| ←| →)` : `(^|[^\\u0600-\\u06FF])(${names.join('|')})(?=:? #|$|[،؛)﴾]| ←| →)`, 'g'); return true; } catch (e) { return false; } };
  // المعاني: لغة الزائر إن وُجدت لها ترجمة معتمدة، وإلا الإنجليزية
  I18N.meanCode = langRow(LANG) ? LANG : 'en';
  const meanP = gz(`data/tr/${I18N.meanCode}.txt`).then(m => { I18N.mean = m; addMeanings(document.body); }).catch(() => {});
  // واجهة مترجمة مضمّنة لكل لغة (تعمل دون إنترنت)، والإنجليزية بديلاً إن لم تتوفر
  if (!(await loadDict(LANG)) && LANG !== 'en') { await loadDict('en'); html.dir = 'ltr'; html.classList.replace('i18n-rtl', 'i18n-ltr'); }
  I18N.mtOn = navigator.onLine;
  addEventListener('online', () => { I18N.mtOn = true; trNode(document.body); });
  new MutationObserver(ms => { for (const m of ms) for (const x of m.addedNodes) if (x.nodeType === 1 && !x.closest?.('.mean')) addMeanings(x); }).observe(document.body, { childList: true, subtree: true });
  const obs = new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') { trNode(m.target); continue; } for (const x of m.addedNodes) trNode(x); } });
  trNode(document.body); document.title = trStr(document.title)?.trim() || document.title; obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  return meanP;
}

/* ================= boot */
async function connectCloud() {
  if (IS_PWA || !window.claude?.use) return;
  try {
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (user) { isOwner = await user.isOwner().catch(() => false); if (isOwner) drawNav(); }
    if (!db) return;
    db.doc('site/config').get().then(s => { const v = s?.data?.() ?? s?.data ?? null; if (v) { siteCfg = v; applyCfg(); if (!LAB && (location.hash || '#home') === '#home') home(); } }).catch(() => {});
    const uid = user && await user.id().catch(() => null); if (!uid) return;
    cloud = { db, uid };
    const snap = await db.doc(`data/users/${uid}/state/main`).get().catch(() => null);
    const remote = snap ? (typeof snap.data === 'function' ? snap.data() : snap.data) : null;
    if (remote && remote.updated > (ST.updated || 0)) { Object.assign(ST, cleanState({ ...remote })); LS.set(stateKey(), ST); applyPrefs(); }
    else if (ST.updated) save();
    const h = (location.hash || '#' + HOME).slice(1); if (['home', 'saved', 'settings', 'hifz', 'research', 'mine'].includes(h)) route();
  } catch (e) {}
}
/* ================= سجل الأقسام الموحّد: ست فئات، والقائمة والرئيسية تُبنيان من مصدر واحد.
   لإضافة قسم جديد: views.x = fn؛ ثم أضفه إلى PATHS بأي فئة، ثم registerSection('x', 'p3') أو أضف معرّفه إلى SEC_ORDER.
   كل قسم غير مسجّل يقع تلقائياً في «الأدوات والاستكشاف» فلا يضيع من القائمة ولا من الرئيسية. */
const SEC_CATS = [
  ['p1', 'النص والتلاوة', 'اقرأ القرآن الكريم متصلاً، واستمع إليه، وابحث فيه بالمعنى.', ['mushaf', 'recite', 'search']],
  ['p4', 'التفسير والعلوم', 'التفاسير وأسباب النزول وعلوم القرآن والبلاغة والإعجاز والمعجم.', ['ask', 'topics', 'tafasir', 'mawdui', 'ulum', 'naskh', 'amthal', 'jamal', 'ijaz', 'arbain', 'hadithq', 'words', 'stats']],
  ['p3', 'موضوعات في القرآن', 'دراسات موثّقة بالآيات والأحاديث الصحيحة وأقوال المفسرين.', ['tawhid', 'asma', 'jannah', 'wazifa', 'tawsiyat', 'maal', 'asnaf', 'taam', 'maadin', 'awwalin', 'hadarat', 'rusul', 'nabat', 'qasasx', 'fiqhq', 'amal', 'bir', 'jud', 'taqwa', 'firasa', 'mumin', 'taamul', 'sabr', 'nsira', 'hayawan', 'nikah', 'tifl', 'sira', 'kfl', 'hwj', 'waqf', 'itam', 'ttw', 'krb', 'zkq']],
  ['p2', 'العبادات والأذكار', 'رفيقك اليومي: أذكار ومواقيت وأدعية وتداوٍ بالقرآن.', ['hifz', 'saved', 'adhkar', 'tasbih', 'prayer', 'wird', 'khatma', 'duaa', 'duaq', 'adiya', 'ibadat', 'hajj', 'hijri', 'ruqya', 'shifa', 'tibb', 'giveplan']],
  ['p5', 'الأسرة والأطفال', 'قصص مصوّرة للأطفال، والمرأة والرجل في القرآن.', ['kids', 'usra', 'nisaa', 'nsira', 'rijal', 'rsifat']],
  ['p6', 'الأدوات والاستكشاف', 'بحث موثّق، وخرائط وخطوط زمنية وشبكة معرفة.', ['research', 'map', 'timeline', 'graph', 'zakat', 'mawarith', 'lafz']],
];
const SEC_PIN = {};
function registerSection(id, pc) { SEC_PIN[id] = pc; mkRegroup(); }
function mkRegroup() {
  if (LAB) return;
  const items = {}, navOf = {};
  PATHS.forEach(g => g[3].forEach(x => { items[x[0]] = x; }));
  NAV.forEach(g => g[1].forEach(x => { navOf[x[0]] = x; }));
  const home = {}; SEC_CATS.forEach(c => c[3].forEach(id => { home[id] = c[0]; }));
  const buckets = SEC_CATS.map(c => [c[0], c[1], c[2], []]);
  const at = pc => buckets.find(b => b[0] === pc) || buckets[buckets.length - 1];
  SEC_CATS.forEach(c => c[3].forEach(id => { if (items[id]) at(c[0])[3].push(items[id]); }));
  Object.keys(items).forEach(id => { if (!home[id]) at(SEC_PIN[id] || 'p6')[3].push(items[id]); });
  PATHS.length = 0; buckets.forEach(b => PATHS.push(b));
  const first = NAV[0], last = NAV[NAV.length - 1];
  NAV.length = 0; NAV.push(first);
  buckets.forEach(b => NAV.push([b[1], b[3].map(x => { const o = navOf[x[0]]; return [x[0], o ? o[1] : x[2], o ? o[2] : x[1], o ? o[3] : 1]; }), b[0]]));
  NAV.push(last);
  Object.keys(PATH_OF).forEach(k => delete PATH_OF[k]);
  PATHS.forEach((p, gi) => p[3].forEach((x, i) => { PATH_OF[x[0]] = [gi, i]; }));
}
mkRegroup();
/* ================= إدارة المحتوى: طبقة تعديلات منشورة (content/overrides.json) تُطبَّق فوق الأصل ولا تمسّه.
   تُحمَّل لكل الزوار؛ أما محرّر التعديل (cms.js) فللمدير الشامل وحده. لا يُنفَّذ أي كود قادم من الملف: نصوص وأرقام وقوائم فقط. */
const CMS = window.CMS = { ov: null, pub: null, orig: {}, stale: [], applied: {}, hidden: new Set(), custom: {}, preview: false, file: 'content/overrides.json', draftKey: 'cmsDraft', base: null };
CMS.empty = () => ({ v: 1, updated: 0, log: [], structure: { cats: null, cards: {}, hide: [] }, pages: {}, mods: {}, tr: { en: {} } });
CMS.clone = o => o == null ? o : JSON.parse(JSON.stringify(o));
CMS.hash = v => { const s = JSON.stringify(v) ?? 'u'; let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; } return h.toString(36); };
/* تنظيف: لا وسوم ولا شيفرة، فكل نص يُعرض كنص مجرّد */
CMS.clean = v => typeof v === 'string' ? v.replace(/[<>]/g, '').slice(0, 20000) : Array.isArray(v) ? v.map(CMS.clean) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== '__proto__' && k !== 'constructor').map(([k, x]) => [k, CMS.clean(x)])) : (typeof v === 'number' || typeof v === 'boolean' || v === null ? v : undefined);
CMS.norm = o => {
  const e = CMS.empty(); if (!o || typeof o !== 'object' || o.v !== 1) return e;
  const c = CMS.clean(o), st = c.structure || {};
  e.updated = +c.updated || 0; e.note = typeof c.note === 'string' ? c.note : ''; e.log = Array.isArray(c.log) ? c.log.filter(x => x && typeof x === 'object').slice(-200) : [];
  e.structure = { cats: Array.isArray(st.cats) ? st.cats.filter(x => x && typeof x.id === 'string' && Array.isArray(x.ids)).slice(0, 9) : null, cards: st.cards && typeof st.cards === 'object' ? st.cards : {}, hide: Array.isArray(st.hide) ? st.hide.filter(x => typeof x === 'string') : [] };
  const S = x => typeof x === 'string' ? x : '';
  if (c.pages && typeof c.pages === 'object') for (const [id, p] of Object.entries(c.pages)) {
    if (!/^cx-[a-z0-9]{3,24}$/.test(id) || !p || typeof p.t !== 'string' || !Array.isArray(p.ch)) continue;
    e.pages[id] = { t: p.t, et: S(p.et), d: S(p.d), ed: S(p.ed), ic: /^i-[a-z]+$/.test(p.ic || '') ? p.ic : 'i-book',
      ch: p.ch.filter(x => x && typeof x === 'object' && typeof x.id === 'string').map(x => ({ id: x.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'c', t: S(x.t), et: S(x.et), blocks: (Array.isArray(x.blocks) ? x.blocks : []).filter(b => b && typeof b === 'object').map(b => ({ k: ['p', 'h', 'ay', 'q', 'list', 'note'].includes(b.k) ? b.k : 'p', x: S(b.x), s: S(b.s), en: S(b.en), es: S(b.es) })) })) };
  }
  if (c.mods && typeof c.mods === 'object') for (const [k, ops] of Object.entries(c.mods)) if (/^[a-z0-9_]{1,24}$/.test(k) && Array.isArray(ops)) e.mods[k] = ops.filter(o => o && typeof o === 'object' && Array.isArray(o.p) && o.p.every(x => typeof x === 'string' || typeof x === 'number') && ['set', 'del', 'arr'].includes(o.t));
  const tr = c.tr && c.tr.en && typeof c.tr.en === 'object' ? c.tr.en : {}; Object.entries(tr).forEach(([a, b]) => { if (typeof b === 'string') e.tr.en[a] = b; });
  Object.entries(e.structure.cards).forEach(([k, v]) => { if (!v || typeof v !== 'object') delete e.structure.cards[k]; });
  return e;
};
/* مسارات التعديل: مفتاح نصي، أو «@المعرّف» لعنصر في قائمة عناصرها لها id، فلا تنكسر التعديلات إذا أُضيف أصلٌ جديد قبلها */
CMS.walk = (d, path) => { let c = d; for (const s of path) { if (c == null || typeof c !== 'object') return undefined; c = s[0] === '@' && Array.isArray(c) ? c.find(x => x && x.id === s.slice(1)) : c[s]; } return c; };
CMS.idArr = a => Array.isArray(a) && a.length > 0 && a.every(x => x && typeof x === 'object' && !Array.isArray(x) && typeof x.id === 'string') && new Set(a.map(x => x.id)).size === a.length;
CMS.diff = (a, b, path, out) => {
  if (JSON.stringify(a) === JSON.stringify(b)) return;
  const ob = x => x && typeof x === 'object' && !Array.isArray(x);
  if (CMS.idArr(a) && CMS.idArr(b)) {
    const aid = a.map(x => x.id), bid = b.map(x => x.id), add = {}; b.forEach(x => { if (!aid.includes(x.id)) add[x.id] = x; });
    const del = aid.filter(i => !bid.includes(i));
    if (del.length || Object.keys(add).length || aid.filter(i => bid.includes(i)).join('\u0001') !== bid.filter(i => aid.includes(i)).join('\u0001')) out.push({ t: 'arr', p: path, order: bid, add, del });
    b.forEach(x => { const o = a.find(y => y.id === x.id); if (o) CMS.diff(o, x, path.concat('@' + x.id), out); });
    return;
  }
  if (ob(a) && ob(b)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (!(k in b)) out.push({ t: 'del', p: path.concat(k) }); else if (!(k in a)) out.push({ t: 'set', p: path.concat(k), v: b[k] }); else CMS.diff(a[k], b[k], path.concat(k), out); } return; }
  out.push({ t: 'set', p: path, v: b, was: CMS.hash(a) });
};
CMS.apply = (data, ops, stale) => {
  for (const op of ops || []) {
    if (!op || !Array.isArray(op.p)) continue;
    try { CMS.applyOne(data, op, stale); } catch (e) { stale && stale.push(op); }
  }
};
CMS.applyOne = (data, op, stale) => {
  {
    const path = op.p; if (path.some(x => x === '__proto__' || x === 'constructor' || x === 'prototype')) return;
    if (op.t === 'arr') {
      const arr = CMS.walk(data, path); if (!Array.isArray(arr)) { stale && stale.push(op); return; }
      const by = new Map(arr.map(x => [x && x.id, x])); (op.del || []).forEach(i => by.delete(i)); Object.entries(op.add || {}).forEach(([i, v]) => by.set(i, v));
      const out = []; (op.order || []).forEach(i => { if (by.has(i)) { out.push(by.get(i)); by.delete(i); } }); by.forEach(v => out.push(v));
      arr.splice(0, arr.length, ...out); return;
    }
    const last = path[path.length - 1], par = CMS.walk(data, path.slice(0, -1));
    if (par == null || typeof par !== 'object' || last == null) { stale && stale.push(op); return; }
    if (op.t === 'del') delete par[last];
    else if (op.t === 'set') { if (op.was != null && CMS.hash(par[last]) !== op.was) { stale && stale.push(op); return; } par[last] = CMS.clone(op.v); }
  }
};
CMS.global = key => [key.toUpperCase(), 'Q_' + key].find(g => window[g] != null);
CMS.patchMod = key => {
  const g = CMS.global(key); if (!g || !CMS.ov) return; const ops = CMS.ov.mods[key] || [];
  if (!CMS.orig[key] && (ops.length || (IS_PWA && isAdmin()))) CMS.orig[key] = CMS.clone(window[g]);
  if (ops.length && CMS.applied[key] !== window[g]) { CMS.apply(window[g], ops, CMS.stale); CMS.applied[key] = window[g]; }
};
document.addEventListener('load', e => { const s = e.target; if (!s || s.tagName !== 'SCRIPT') return; const m = /(?:^|\/)mods\/([a-z0-9_]+)\.js(?:\?|$)/.exec(s.getAttribute('src') || ''); if (m) CMS.patchMod(m[1]); }, true);
/* ترجمة النصوص المضافة أو المعدّلة: القاموس يبحث بنص عربي موحَّد الأرقام، فنوحّد مفاتيحنا مثله */
CMS.trKey = s => String(s).replace(/\s+/g, ' ').trim().replace(DIGRX, '#');
CMS.trVal = (ar, en) => { const g = String(ar).match(DIGRX) || []; if (!g.length) return en; let i = 0; return String(en).replace(/[0-9]+/g, m => (i++ < g.length ? '#' : m)); };
CMS.trPairs = ov => {
  const o = { ...ov.tr.en }, add = (a, e) => { if (a && e && ARX.test(a)) o[a] = e; };
  Object.values(ov.pages).forEach(p => { add(p.t, p.et); add(p.d, p.ed); (p.ch || []).forEach(c => { add(c.t, c.et); (c.blocks || []).forEach(b => { add(b.x, b.en); add(b.s, b.es); }); }); });
  Object.values(ov.structure.cards).forEach(c => { add(c.t, c.et); add(c.d, c.ed); });
  (ov.structure.cats || []).forEach(c => { add(c.t, c.et); add(c.d, c.ed); });
  return o;
};
CMS.mergeTr = () => { if (!CMS.ov || !I18N.dict || I18N.dictCode !== 'en') return; for (const [a, e] of Object.entries(CMS.trPairs(CMS.ov))) I18N.dict[CMS.trKey(a)] = CMS.trVal(a, e); };
/* الأقسام المضافة: صفحة بفصول وكتل (فقرة، عنوان، آية، نقل موثّق، قائمة، تنبيه) */
CMS.blockHTML = b => {
  const x = String(b.x || ''), s = String(b.s || '');
  switch (b.k) {
    case 'h': return `<h3>${esc(x)}</h3>`;
    case 'list': return `<ul class="cms-list">${x.split('\n').map(t => t.trim()).filter(Boolean).map(t => `<li>${esc(t)}</li>`).join('')}</ul>`;
    case 'note': return `<div class="rs-warn" role="note"><b>${esc(s || 'تنبيه')}</b><p>${esc(x)}</p></div>`;
    case 'q': return `<figure class="qs-quote rs-qt"><blockquote class="notranslate" translate="no" lang="ar" dir="rtl">${esc(x)}</blockquote>${s ? `<figcaption>${esc(s)}</figcaption>` : ''}</figure>`;
    case 'ay': {
      const m = x.replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).match(/^\s*(\d{1,3})\s*[:：]\s*(\d{1,3})\s*(?:[-–]\s*(\d{1,3}))?\s*$/); if (!m) return `<div class="rs-warn"><p>مرجع الآية غير صحيح: ${esc(x)}</p></div>`;
      const sn = +m[1], a1 = +m[2], a2 = Math.min(+(m[3] || m[2]), a1 + 11), o = [];
      for (let q = a1; q <= a2; q++) { const i = idxOf(sn, q); if (i >= 0) o.push(ayahHTML(i)); }
      return o.length ? `<div class="cms-ay">${o.join('')}</div>` : `<div class="rs-warn"><p>مرجع الآية غير موجود: ${esc(x)}</p></div>`;
    }
    default: return `<p>${esc(x)}</p>`;
  }
};
CMS.pageHTML = pg => `<div class="stack ulum rs cms-page"><section class="u-hero rs-hero"><span class="eyebrow">قسم مضاف</span><h1>${esc(pg.t || '')}</h1>${pg.d ? `<p class="lead">${esc(pg.d)}</p>` : ''}</section>
  ${(pg.ch || []).length > 1 ? `<nav class="panel u-index" aria-label="الفهرس"><h2>الفهرس</h2><ol>${pg.ch.map((c, i) => `<li><a href="#" data-cmsj="${esc(c.id)}"><span class="u-n">${n(i + 1)}</span>${esc(c.t)}</a></li>`).join('')}</ol></nav>` : ''}
  ${(pg.ch || []).map((c, i) => `<details class="u-ch panel rs-ch" id="cms-${esc(c.id)}"${i === 0 ? ' open' : ''}><summary><span class="u-n">${n(i + 1)}</span><span class="u-t">${esc(c.t)}</span></summary><div class="u-body stack tight">${(c.blocks || []).map(CMS.blockHTML).join('')}</div></details>`).join('')}</div>`;
CMS.page = id => {
  const pg = CMS.custom[id]; if (!pg) { V(`<div class="stack"><h1>القسم غير متاح</h1><p class="muted">لم يعد هذا القسم موجوداً.</p></div>`); return; }
  V(CMS.pageHTML(pg));
  $$('[data-cmsj]').forEach(a => a.onclick = e => { e.preventDefault(); const el = document.getElementById('cms-' + a.dataset.cmsj); if (el) { el.open = true; el.scrollIntoView({ behavior: 'smooth', block: 'start' }); } });
};
CMS.snapshot = () => { if (CMS.base) return; CMS.base = { cats: CMS.clone(SEC_CATS), cards: {}, nav: {} }; PATHS.forEach(g => g[3].forEach(x => { CMS.base.cards[x[0]] = [x[1], x[2], x[3]]; })); };
CMS.applyStructure = ov => {
  CMS.snapshot(); const st = ov.structure; CMS.hidden = new Set(st.hide); CMS.custom = {};
  const last = PATHS[PATHS.length - 1][3];
  for (const [id, pg] of Object.entries(ov.pages)) {
    if (!/^cx-[a-z0-9]{3,24}$/.test(id) || !pg || typeof pg.t !== 'string') continue;
    CMS.custom[id] = pg; const ic = /^i-[a-z]+$/.test(pg.ic || '') ? pg.ic : 'i-book';
    if (!PATH_OF[id]) { last.push([id, ic, pg.t, pg.d || '', () => '']); NAV[1][1].push([id, pg.t, ic, 0]); }
    views[id] = () => CMS.page(id);
  }
  for (const [id, c] of Object.entries(st.cards)) {
    const at = PATH_OF[id]; if (!at || !c) continue; const x = PATHS[at[0]][3][at[1]];
    if (typeof c.t === 'string' && c.t) { x[2] = c.t; NAV.forEach(g => g[1].forEach(it => { if (it[0] === id) it[1] = c.t; })); }
    if (typeof c.d === 'string') x[3] = c.d;
  }
  if (st.cats) { SEC_CATS.length = 0; st.cats.forEach(c => SEC_CATS.push([c.id, String(c.t || ''), String(c.d || ''), c.ids.filter(i => typeof i === 'string' && !CMS.hidden.has(i))])); }
  else SEC_CATS.forEach(c => { c[3] = c[3].filter(i => !CMS.hidden.has(i)); });
  PATHS.forEach(g => { g[3] = g[3].filter(x => !CMS.hidden.has(x[0])); });
  CMS.hidden.forEach(id => { if (views[id]) views[id] = () => V(`<div class="stack"><h1>هذا القسم غير متاح حالياً</h1><p class="muted">أخفاه مدير الموسوعة من الموقع.</p><p><a class="btn" href="#home">الرئيسية</a></p></div>`); });
  mkRegroup();
  JOURNEYS.forEach(j => { j[2] = j[2].filter(id => PATH_OF[id] || id === 'guide'); });
  if (!CMS.navDone) { NAV[NAV.length - 1][1].push(['cms', 'محرّر المحتوى', 'i-grid']); CMS.navDone = 1; }
};
CMS.banner = () => {
  if (!CMS.preview || document.getElementById('cmsPrev')) return;
  const b = document.createElement('div'); b.id = 'cmsPrev'; b.className = 'cms-prev no-print';
  b.innerHTML = `<b>وضع المعاينة</b><span>ترى الآن التعديلات غير المنشورة، ولا يراها الزوار.</span><a class="btn" href="#cms">العودة إلى المحرّر</a><button class="btn" type="button" id="cmsPrevOff">الخروج من المعاينة</button>`;
  document.body.prepend(b); document.getElementById('cmsPrevOff').onclick = () => { try { sessionStorage.removeItem('cmsPreview'); } catch (e) {} location.reload(); };
};
CMS.boot = async () => {
  let pub = null;
  if (!FILE_MODE) { try { const r = await fetch(CMS.file, { cache: 'no-cache' }); if (r.ok) pub = await r.json(); } catch (e) {} }
  CMS.pub = CMS.norm(pub); let ov = CMS.pub;
  try { if (IS_PWA && isAdmin() && sessionStorage.getItem('cmsPreview') === '1') { const d = LS.get(CMS.draftKey, null); if (d) { ov = CMS.norm(d); CMS.preview = true; } } } catch (e) {}
  CMS.ov = ov; CMS.applyStructure(ov); drawNav(); CMS.mergeTr(); CMS.banner(); Object.keys(MODS).forEach(k => MODS[k] && CMS.patchMod(k));
};
views.cms = () => {
  if (!IS_PWA || !isAdmin()) { V(`<div class="stack" style="max-width:640px"><div class="eyebrow">محرّر المحتوى</div><h1>هذه الصفحة للمدير الشامل فقط</h1><p class="lead">سجّل الدخول بحساب المدير من <a href="#account">صفحة حسابي</a>.</p></div>`); return; }
  V(`<p class="loading">جارٍ فتح المحرّر…</p>`);
  const go = () => { if (curRoute === 'cms') window.CMSUI.open(); };
  if (window.CMSUI) return go();
  if (!CMS.s) { CMS.s = document.createElement('script'); CMS.s.src = 'cms.js'; document.head.appendChild(CMS.s); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'cms.css'; document.head.appendChild(l); }
  CMS.s.addEventListener('load', go, { once: true });
  CMS.s.addEventListener('error', () => { CMS.s.remove(); CMS.s = null; V(`<p class="loading">تعذّر فتح المحرّر، تحقق من الاتصال ثم أعد المحاولة.</p>`); }, { once: true });
};
/* أحدث ما زرته: آخر ٤ أقسام فُتحت، تُحفظ على الجهاز */
const RECENT_KEY = 'recentSecs';
function noteRecent(v) {
  if (LAB || !PATH_OF[v] || v === 'home') return;
  let r = []; try { r = JSON.parse(localStorage.getItem('mk_' + RECENT_KEY) || '[]'); } catch (e) {}
  r = [v, ...r.filter(x => x !== v)].slice(0, 4);
  try { localStorage.setItem('mk_' + RECENT_KEY, JSON.stringify(r)); } catch (e) {}
}
function recentHTML() {
  let r = []; try { r = JSON.parse(localStorage.getItem('mk_' + RECENT_KEY) || '[]'); } catch (e) {}
  const rows = r.map(v => { const at = PATH_OF[v]; if (!at) return ''; const g = PATHS[at[0]], x = g[3][at[1]]; return `<a class="chip rc ${g[0]}" href="#${v}"><svg><use href="#${x[1]}"/></svg>${x[2]}</a>`; }).join('');
  return rows ? `<div class="recent"><b>أحدث ما زرته</b><div>${rows}</div></div>` : '';
}
applyPrefs(); drawNav(); if (IS_PWA) $('#acctBtn').hidden = false; { const b = $('#instTop'); if (b) b.onclick = installApp; instBarInit(); instTopShow(); }
const i18nReady = i18nInit().catch(() => {});
(async () => {
  try {
    if (LANG !== 'ar') await Promise.race([i18nReady, new Promise(r => setTimeout(r, 3000))]);
    [Q, W, T, TF, GEO] = await Promise.all([gz('data/quran.txt'), gz('data/words.txt'), gz('data/topics.txt'), getJSON('data/tafsir.json'), getJSON('data/geo.json')]);
    prep();
    if (IS_PWA) { try { const base = await getJSON('config.json').catch(() => ({})), pv = LS.get('cfgPreview', null); siteCfg = pv && (pv.updated || 0) > (base.updated || 0) ? pv : base; applyCfg(); } catch (e) {} checkSession(); }
    if (IS_PWA) { try { await CMS.boot(); } catch (e) { console.warn('cms', e); } }
    if (IS_PWA) { try { await CMS.boot(); } catch (e) { console.warn('cms', e); } }
    if (IS_PWA) { try { await CMS.boot(); } catch (e) { console.warn('cms', e); } }
    route(); connectCloud(); i18nReady.then(offlineAuto); try { if (localStorage.getItem('mishkat:fastremind')) setTimeout(() => toolsLoad(() => MTOOLS.remind()), 2500); } catch (e) {}
  } catch (err) { V(`<p class="loading">تعذّر تحميل البيانات. يتطلب التطبيق متصفحاً حديثاً (كروم أو سفاري أو فايرفوكس أو إيدج). ${esc(err.message)}</p>`); }
})();
/* التحديث التلقائي: عند نشر نسخة جديدة يثبّتها عامل الخدمة ثم تُعاد الصفحة مرة واحدة، فيرى الزائر الجديد دون إعادة تحميل يدوية */
if (IS_PWA && 'serviceWorker' in navigator && !FILE_MODE) {
  const hadSW = !!navigator.serviceWorker.controller; let swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!hadSW || swReloaded) return; swReloaded = true; location.reload(); });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => { const up = () => reg.update().catch(() => {}); document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') up(); }); setInterval(up, 30 * 60 * 1000); }).catch(() => {});
}
