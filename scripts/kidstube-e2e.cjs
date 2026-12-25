// اختبار كيدز تيوب الشامل بكل الأدوار: ولي الأمر (الإعداد الأول واللوحة)، الطفل، والمدير.
// الاستخدام: node scripts/kidstube-e2e.cjs [رابط الأساس] [مجلد الصور]
const { chromium, devices } = require('playwright');
const BASE = process.argv[2] || 'https://munjiz-qa.github.io/kidstube/';
const OUT = process.argv[3] || 'kidstube-shots';
require('fs').mkdirSync(OUT, { recursive: true });
const ok = [], bad = [];
const check = (c, m) => (c ? ok : bad).push(m);
(async () => {
  const b = await chromium.launch();
  for (const [label, ctxOpt] of [['phone', { ...devices['Pixel 7'] }], ['desktop', { viewport: { width: 1366, height: 860 } }]]) {
    const ctx = await b.newContext({ ...ctxOpt, locale: 'ar' });
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + (BASE.includes('?') ? '' : '?r=' + Date.now()), { waitUntil: 'domcontentloaded' });
    // ولي الأمر: أول تشغيل
    await p.waitForSelector('#p1');
    await p.screenshot({ path: `${OUT}/${label}-01-welcome.png` });
    await p.fill('#p1', '12'); await p.fill('#p2', '12'); await p.click('#go');
    check((await p.textContent('#er')).includes('أربعة'), `${label}: رفض رمز قصير`);
    await p.fill('#p1', '2468'); await p.fill('#p2', '2468'); await p.click('#go');
    await p.waitForSelector('#kn');
    await p.fill('#kn', 'يوسف'); await p.click('#kg button[data-k="4-7"]'); await p.uncheck('#kb'); await p.click('#ks');
    await p.waitForSelector('.kid');
    await p.screenshot({ path: `${OUT}/${label}-02-pick.png` });
    // الطفل
    await p.click('.kid');
    await p.waitForSelector('.vid', { timeout: 15000 });
    const n = await p.$$eval('.vid', x => x.length);
    check(n >= 10, `${label}: واجهة الطفل تعرض ${n} مقطعاً`);
    await p.screenshot({ path: `${OUT}/${label}-03-kid-home.png` });
    const catBtns = await p.$$eval('.cat', x => x.map(b => b.textContent.trim()));
    check(catBtns.length >= 3, `${label}: الأقسام ${catBtns.join('، ')}`);
    const titles = await p.$$eval('.vid .tt', x => x.map(e => e.textContent));
    const leak = await p.evaluate(t => t.filter(x => window.__kidstube.isBlocked(x)), titles);
    check(leak.length === 0, `${label}: لا عناوين محظورة في واجهة الطفل`);
    const links = await p.$$eval('#app a[href^="http"]', x => x.length);
    check(links === 0, `${label}: لا روابط خارجية في واجهة الطفل`);
    // المشغّل وأدوات التحكم
    await p.click('.vid'); await p.waitForSelector('#player:not([hidden])');
    const fsrc = await p.$eval('#yt iframe', f => f.src).catch(() => '');
    check(fsrc.includes('player.html?v='), `${label}: المشغّل يعمل عبر صفحة المشغّل الآمنة`);
    const ctl = await p.$$eval('#player .pctl .pbtn', x => x.filter(b => !b.hidden && b.offsetWidth >= 40).map(b => b.getAttribute('aria-label')));
    check(ctl.length >= 9, `${label}: أدوات التحكم الظاهرة (${ctl.length}): ${ctl.join('، ')}`);
    const shieldOff = await p.$eval('#shield', e => getComputedStyle(e).pointerEvents === 'none');
    check(shieldOff, `${label}: لمسة التشغيل الأولى تصل إلى الفيديو`);
    await p.waitForTimeout(5000);
    await p.screenshot({ path: `${OUT}/${label}-03b-player.png` });
    await p.evaluate(() => { document.querySelector('#pOver').hidden = true; document.querySelector('#player').classList.remove('idle'); });
    await p.click('#pZoom'); await p.waitForTimeout(400);
    check(await p.$eval('#player', e => e.classList.contains('fill')), `${label}: زر تكبير الصورة يعمل`);
    await p.click('#pZoom');
    await p.click('#pClose'); await p.waitForSelector('#player[hidden]', { state: 'attached' });
    check(true, `${label}: زر الرجوع يغلق المشغّل`);
    await p.click('.cat:nth-child(2)'); await p.waitForTimeout(300);
    await p.screenshot({ path: `${OUT}/${label}-04-kid-category.png` });
    // بوابة الوالدين برمز خاطئ ثم صحيح
    await p.click('#lock'); await p.waitForSelector('.pad');
    for (const k of '1111') await p.click(`.pad button[data-k="${k}"]`);
    check((await p.textContent('#er')).includes('غير صحيح'), `${label}: رفض رمز خاطئ`);
    await p.screenshot({ path: `${OUT}/${label}-05-gate.png` });
    for (const k of '2468') await p.click(`.pad button[data-k="${k}"]`);
    await p.waitForSelector('.tabs');
    check(true, `${label}: دخول لوحة الوالدين`);
    await p.screenshot({ path: `${OUT}/${label}-06-parent.png`, fullPage: true });
    // إضافة طفل صغير بوضع بدون موسيقى
    await p.click('#add'); await p.fill('#kn', 'مريم'); await p.click('#kg button[data-k="1-3"]'); await p.uncheck('#kb'); await p.click('#ks');
    await p.waitForSelector('[data-nm]');
    const ids = await p.$$eval('[data-nm]', x => x.map(e => e.dataset.nm));
    await p.check(`[data-nm="${ids[1]}"]`);
    for (const t of ['report', 'history', 'library', 'settings']) { await p.click(`.tabs [data-t="${t}"]`); await p.waitForTimeout(250); await p.screenshot({ path: `${OUT}/${label}-07-${t}.png`, fullPage: t !== 'library' }); }
    await p.click('.tabs [data-t="library"]');
    await p.fill('#au', 'https://www.youtube.com/watch?v=abcdefghijk'); await p.fill('#at', 'سورة الفاتحة للأطفال'); await p.click('#ab');
    check(await p.$('[data-del="abcdefghijk"]') !== null, `${label}: إضافة مقطع من ولي الأمر`);
    const firstHide = await p.$eval('[data-h]', e => e.dataset.h);
    await p.click(`[data-h="${firstHide}"]`);
    check(await p.evaluate(id => window.__kidstube.state.hidden.includes(id), firstHide), `${label}: إخفاء مقطع`);
    await p.click('#exit'); await p.waitForSelector('.kid');
    // الطفلة الصغيرة: وضع بدون موسيقى
    await p.click('.kid:nth-child(2)'); await p.waitForTimeout(500);
    const small = await p.evaluate(() => document.getElementById('app').className);
    check(small.includes('small-kid'), `${label}: واجهة مبسطة لعمر 1 إلى 3`);
    await p.screenshot({ path: `${OUT}/${label}-08-small-kid.png` });
    const hiddenShown = await p.$(`.vid[data-id="${firstHide}"]`);
    check(!hiddenShown, `${label}: المقطع المخفي لا يظهر للطفل`);
    // انتهاء الوقت
    await p.evaluate(() => { const s = window.__kidstube.state; const d = new Date(); const k = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`; s.usage[k] = {}; s.profiles.forEach(p => s.usage[k][p.id] = p.limit * 60); localStorage.setItem('kidstube.v1', JSON.stringify(s)); });
    await p.reload(); await p.waitForSelector('.kid'); await p.click('.kid');
    await p.waitForTimeout(300);
    check((await p.textContent('#app')).includes('انتهى وقت المشاهدة'), `${label}: إيقاف عند انتهاء الوقت`);
    await p.screenshot({ path: `${OUT}/${label}-09-timeup.png` });
    // المدير
    await p.goto(BASE + 'admin.html'); await p.fill('#e', 'admin@kidstube.qa'); await p.fill('#p', 'wrong'); await p.click('button.btn');
    await p.waitForTimeout(300);
    check((await p.textContent('#er')).includes('غير صحيحة'), `${label}: رفض دخول مدير خاطئ`);
    await p.fill('#p', 'KidsTube@2026'); await p.click('button.btn'); await p.waitForSelector('.stat');
    await p.screenshot({ path: `${OUT}/${label}-10-admin.png`, fullPage: true });
    await p.click('.tabs [data-t="channels"]'); await p.waitForSelector('[data-c]');
    const ch1 = await p.$eval('[data-c]', e => e.dataset.c); await p.$eval(`[data-c="${ch1}"]`, e => e.click());
    await p.screenshot({ path: `${OUT}/${label}-11-admin-channels.png`, fullPage: true });
    await p.click('.tabs [data-t="words"]'); await p.fill('#w', 'ديناصور'); await p.click('#wa');
    await p.click('.tabs [data-t="device"]'); await p.fill('#np', '1357'); await p.click('#nb');
    await p.click('.tabs [data-t="publish"]'); await p.waitForSelector('pre');
    check((await p.textContent('pre')).includes('ديناصور'), `${label}: ملف النشر يتضمن تعديلات المدير`);
    await p.goto(BASE); await p.waitForSelector('.kid');
    const libIds = await p.evaluate(() => window.__kidstube.lib.map(v => v.ch));
    check(!libIds.includes(ch1), `${label}: إيقاف القناة يسري في التطبيق`);
    check(await p.evaluate(() => window.__kidstube.state.pin === '1357'), `${label}: المدير يعيّن رمزاً جديداً للوالدين`);
    check(errs.length === 0, `${label}: لا أخطاء في الصفحة ${errs.join(' | ')}`);
    await ctx.close();
  }
  // المحاكي التفاعلي (أسرة تجريبية مستقلة)
  { const ctx = await b.newContext({ viewport: { width: 1440, height: 940 }, locale: 'ar' }); const p = await ctx.newPage();
    await p.goto(BASE + 'simulator.html'); const f = p.frameLocator('#frame');
    await f.locator('.kid').first().waitFor({ timeout: 20000 });
    check(await f.locator('.kid').count() === 2, 'المحاكي: أسرة تجريبية بطفلين');
    await p.screenshot({ path: `${OUT}/sim-01-pick.png` });
    await f.locator('.kid').first().click(); await f.locator('.vid').first().waitFor(); await p.waitForTimeout(2500);
    await p.screenshot({ path: `${OUT}/sim-02-kid.png` });
    await f.locator('#lock').click(); for (const k of '1234') await f.locator(`.pad button[data-k="${k}"]`).click();
    await f.locator('.tabs [data-t="report"]').click(); await p.click('#role [data-r="parent"]'); await p.waitForTimeout(800);
    check(await f.locator('.tabs').count() === 1, 'المحاكي: دخول ولي الأمر بالرمز 1234');
    await p.screenshot({ path: `${OUT}/sim-03-parent.png` });
    await p.click('#dev [data-d="tablet"]'); await p.click('#role [data-r="admin"]'); await p.waitForTimeout(2500);
    await p.screenshot({ path: `${OUT}/sim-04-admin-tablet.png` });
    await ctx.close(); }
  await b.close();
  console.log('نجح:\n✓ ' + ok.join('\n✓ '));
  if (bad.length) { console.log('فشل:\n✗ ' + bad.join('\n✗ ')); process.exit(1); }
  console.log(`\nالنتيجة: ${ok.length} فحصاً ناجحاً`);
})();
