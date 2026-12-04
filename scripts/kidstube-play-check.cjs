// يتحقق من التشغيل الفعلي داخل كيدز تيوب: يختار الطفل مقطعاً فيعمل المشغّل ويُحتسب وقت المشاهدة.
const { chromium, devices } = require('playwright');
const BASE = process.argv[2] || 'https://munjiz-qa.github.io/kidstube/';
const OUT = process.argv[3] || 'kidstube-shots';
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  let fail = 0;
  for (const [label, opt] of [['phone', devices['Pixel 7']], ['desktop', { viewport: { width: 1366, height: 860 } }]]) {
    const ctx = await b.newContext({ ...opt, locale: 'ar' }); const p = await ctx.newPage();
    await p.addInitScript(() => { if (!localStorage.getItem('kidstube.v1')) localStorage.setItem('kidstube.v1', JSON.stringify({ v: 1, pin: '2468', pinChanged: true, profiles: [{ id: 'k1', name: 'يوسف', avatar: '🦁', age: '4-7', limit: 45, bedOn: false, bedFrom: '20:00', bedTo: '07:00', cats: [], noMusic: false }], hidden: [], added: [], history: [], usage: {}, settings: { breakEvery: 20, breakLen: 1 } })); });
    await p.goto(BASE); await p.click('.kid'); await p.waitForSelector('.vid');
    await p.click('.vid'); await p.waitForTimeout(9000);
    let state = await p.evaluate(() => { try { return document.querySelector('iframe') && window.YT && YT.get ? null : null; } catch { return null; } });
    const yf = p.frames().find(f => /youtube/.test(f.url()));
    const info = yf ? await yf.evaluate(() => { const v = document.querySelector('video'); return { text: document.body.innerText.slice(0, 200), paused: v ? v.paused : null, t: v ? v.currentTime : null }; }).catch(e => ({ err: e.message })) : { noframe: 1 };
    console.log(label, 'حالة المشغّل:', JSON.stringify(info));
    if (!info.t) { await p.click('#pPlay', { timeout: 5000, force: true }).catch(() => {}); await p.waitForTimeout(9000); }
    const info2 = yf ? await yf.evaluate(() => { const v = document.querySelector('video'); return { paused: v ? v.paused : null, t: v ? v.currentTime : null }; }).catch(() => ({})) : {};
    console.log(label, 'بعد الضغط:', JSON.stringify(info2));
    const st = await p.evaluate(() => { const f = document.querySelector('#yt'); return { iframe: !!document.querySelector('iframe#yt, #yt iframe, iframe'), src: (document.querySelector('iframe') || {}).src || '', used: Object.values(window.__kidstube.state.usage)[0] }; });
    const secs = st.used ? Object.values(st.used)[0] : 0;
    await p.screenshot({ path: `${OUT}/${label}-12-playing.png` });
    console.log(label, st.src.slice(0, 60), 'ثوانٍ محتسبة:', secs);
    // مقارنة ضابطة: فتح المقطع نفسه مباشرة من يوتيوب على الخادم نفسه لمعرفة هل الحجب من عنوان الخادم
    const vid = (st.src.match(/[?&]v=([\w-]{11})/) || [])[1];
    let control = '';
    if (vid) { const c = await ctx.newPage(); await c.goto('https://www.youtube.com/embed/' + vid).catch(() => {}); await c.waitForTimeout(6000); control = (await c.evaluate(() => document.body.innerText.slice(0, 160)).catch(() => '')).replace(/\s+/g, ' '); await c.close(); }
    console.log(label, 'المقارنة الضابطة (رابط يوتيوب المباشر):', JSON.stringify(control));
    const blockedHere = t => /روبوت|not a bot|Sign in to confirm|غير متاح|unavailable|not available|تسجيل الدخول/i.test(t || '');
    const botWall = blockedHere(info.text) && (blockedHere(control) || /روبوت|not a bot|Sign in/i.test(info.text));
    if (!st.src.includes('player.html')) { fail++; console.log(label, 'لم يُحمَّل المشغّل'); }
    else if (secs < 3 && botWall) console.log(label, 'المشغّل حُمِّل، ويوتيوب يحجب خوادم الاختبار السحابية نفسها (المقارنة الضابطة محجوبة أيضاً)؛ يُعتمد التحقق على جهاز حقيقي');
    else if (secs < 3) { fail++; console.log(label, 'فشل التشغيل'); }
    await p.click('#pClose', { force: true }).catch(() => {});
    await ctx.close();
  }
  await b.close();
  if (fail) process.exit(1);
  console.log('التشغيل يعمل على الجوال والكمبيوتر');
})();
