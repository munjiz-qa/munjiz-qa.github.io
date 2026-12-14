// اختبار شامل لنسخة العرض من «بيتك وعزبتك» (الإصدار 2.0) بكل الأدوار دون كلمات مرور: زائر، عميل، فني، مدير — على الجوال والكمبيوتر.
// الاستخدام: BTK_URL=https://munjiz-qa.github.io/baytak node scripts/baytak-demo-e2e.cjs shots
const { chromium, devices } = require('playwright');
const BASE = (process.env.BTK_URL || 'http://localhost:8791/baytak').replace(/\/$/, '');
const OUT = process.argv[2] || 'shots';
require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };

(async () => {
  const browser = await chromium.launch();
  for (const [label, opts] of [['mobile', devices['iPhone 13']], ['desktop', { viewport: { width: 1366, height: 900 } }]]) {
    console.log('\n== ' + label + ' ==');
    const ctx = await browser.newContext({ ...opts, locale: 'ar-QA', timezoneId: 'Asia/Qatar' });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    page.on('dialog', d => d.accept());
    const shot = (n, full) => page.screenshot({ path: `${OUT}/${label}-${n}.png`, fullPage: !!full });
    const role = async (r) => { await page.click(`.demo-bar [data-demo=${r}]`); await page.waitForSelector(`.demo-bar [data-demo=${r}].on`); await page.waitForTimeout(300); };
    const txt = () => page.textContent('main');

    // ---------- الزائر ----------
    await page.goto(BASE + '/'); await page.waitForSelector('.cats .cat');
    ok(await page.isVisible('.demo-bar'), 'شريط نسخة العرض ظاهر');
    ok((await page.locator('.cats .cat').count()) === 6, 'الزائر: الفئات الست ظاهرة');
    ok(await page.isVisible('.sos'), 'الزائر: زر الطوارئ ظاهر');
    await shot('01-home', true);
    await page.fill('#hs', 'مكيف'); await page.waitForSelector('#hsr .item');
    ok((await page.locator('#hsr .item').count()) >= 3, 'الزائر: البحث عن «مكيف» يعرض الخدمات');
    await page.goto(BASE + '/#/estimate'); await page.waitForSelector('#etot');
    await page.selectOption('#e-c', 'ac'); await page.fill('#e-q', '3'); await page.selectOption('#e-m', 'الشمال'); await page.check('#e-u');
    await page.waitForTimeout(200);
    const tot = await page.textContent('#etot');
    ok(tot.includes('510 ر.ق'), 'الزائر: حاسبة التكلفة (3 مكيفات × 120 + طوارئ 100 + مسافة 50 = 510 ر.ق) → ' + tot);
    await shot('02-estimate');
    await page.goto(BASE + '/#/season'); await page.waitForSelector('.season .now');
    ok((await page.locator('.season .card').count()) === 12, 'الزائر: تقويم الصيانة القطري بالأشهر الاثني عشر والشهر الحالي مميز');
    await shot('03-season');
    await page.goto(BASE + '/#/packages'); await page.waitForSelector('.cmp');
    ok(true, 'الزائر: جدول مقارنة الباقات');
    await page.goto(BASE + '/#/support'); await page.waitForSelector('#tf');
    await page.fill('#t-n', 'زائر العرض'); await page.fill('#f-phone', '33445566'); await page.fill('#t-m', 'استفسار عن باقة العزبة');
    await page.click('#tf .btn'); await page.waitForSelector('.toast');
    ok((await page.textContent('.toast')).includes('وصلتنا'), 'الزائر: إرسال رسالة للدعم');
    await page.goto(BASE + '/#/login'); await page.waitForSelector('.demo-pick');
    ok(!(await page.isVisible('input[type=password]')), 'الدخول: لا توجد كلمات مرور في نسخة العرض');
    await shot('04-login');

    // ---------- العميل ----------
    await page.click('.demo-pick [data-demo=customer]'); await page.waitForSelector('.demo-bar [data-demo=customer].on');
    ok(page.url().endsWith('#/'), 'العميل: الدخول المباشر من صفحة الدخول');
    await page.waitForSelector('.cats');
    await page.goto(BASE + '/#/properties'); await page.waitForSelector('text=فيلا العائلة');
    ok(true, 'العميل: «مدير عقاراتي» يعرض فيلا العائلة وعزبة الشمال');
    await page.click('a[href^="#/report/"] >> nth=0'); await page.waitForSelector('.report-head');
    ok((await txt()).includes('سجل الصيانة'), 'العميل: تقرير صيانة العقار');
    await shot('05-report', true);
    await page.goto(BASE + '/#/new?urgent=1&reset=1'); await page.waitForSelector('.urgent-note');
    ok(true, 'العميل: زر الطوارئ يفتح طلباً طارئاً');
    await page.click('[data-cat=plumb]'); await page.waitForSelector('[data-sv]');
    await page.click('[data-sv] >> nth=0'); await page.fill('#w-desc', 'تسرب ماء تحت مغسلة المطبخ'); await page.click('[data-next]');
    await page.waitForSelector('[data-prop]'); await page.click('[data-prop] >> nth=0'); await page.click('[data-next]');
    await page.waitForSelector('[data-slot]'); await page.click('[data-slot] >> nth=0'); await page.click('[data-next]');
    await page.waitForSelector('[data-submit]');
    ok((await page.textContent('#wbody')).includes('220 ر.ق'), 'العميل: المراجعة (زيارة 120 + طوارئ 100 = 220 ر.ق)');
    await shot('06-review');
    await page.click('[data-submit]'); await page.waitForSelector('.stepper');
    const code = (await page.textContent('main .card .muted')).match(/BW-\d{4}-\d{5}/)[0];
    ok(!!code, 'العميل: إنشاء الطلب ' + code);
    await page.fill('#chatf input', 'البوابة مفتوحة'); await page.click('#chatf .btn'); await page.waitForSelector('.msg.mine');
    ok(true, 'العميل: محادثة الطلب');
    await shot('07-order');
    await page.goto(BASE + '/#/admin'); await page.waitForFunction(() => !location.hash.startsWith('#/admin'));
    ok(true, 'العميل: لا يصل إلى لوحة الإدارة');

    // ---------- المدير ----------
    await role('admin');
    ok(page.url().includes('#/admin'), 'المدير: التنقل المباشر إلى لوحة التحكم');
    await page.waitForSelector('.alerts'); await page.waitForSelector('.kpis .kpi');
    ok(!(await page.textContent('.kpi.gold b')).startsWith('0 '), 'المدير: إيراد الشهر (' + (await page.textContent('.kpi.gold b')) + ')');
    ok((await page.textContent('.alerts')).includes('بانتظار الإسناد'), 'المدير: التنبيهات التشغيلية');
    await shot('08-admin-dash', true);
    await page.goto(BASE + '/#/admin/schedule'); await page.waitForSelector('.week .day');
    ok((await page.locator('.week .day').count()) === 7, 'المدير: جدول الزيارات لسبعة أيام');
    await shot('09-schedule', true);
    await page.goto(BASE + '/#/admin/orders?q=' + code); await page.waitForSelector('[data-go]');
    ok((await page.locator('[data-go]').count()) === 1, 'المدير: البحث برقم الطلب');
    await page.click('[data-go]'); await page.waitForSelector('[data-assign]'); await page.click('[data-assign]');
    await page.waitForSelector('[data-tech]'); await page.click('[data-tech] >> nth=0');
    await page.waitForSelector('text=أُسند الطلب إلى الفني');
    const techName = (await page.textContent('text=أُسند الطلب إلى الفني')).replace('أُسند الطلب إلى الفني', '').trim();
    ok(true, 'المدير: إسناد الطلب إلى ' + techName);
    for (const s of ['users?role=technician', 'pricing', 'tickets', 'settings']) { await page.goto(BASE + '/#/admin/' + s); await page.waitForSelector('.adm-nav a.on'); await page.waitForTimeout(250); }
    ok((await txt()).includes('سجل عمليات الإدارة'), 'المدير: المستخدمون والأسعار والدعم والإعدادات');
    await page.goto(BASE + '/#/admin/users?role=customer'); await page.waitForSelector('#ul table');
    const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-ucsv]')]);
    ok(/baytak-customer-.*\.csv/.test(dl.suggestedFilename()), 'المدير: تصدير العملاء CSV');

    // ---------- الفني ----------
    // يُسند الطلب للفني الأول في القائمة؛ ندخل بحسابه عبر رقم الجوال لضمان أنه صاحب المهمة
    await role('visitor');
    const tphone = techName.includes('الكعبي') ? '50000002' : techName.includes('النعيمي') ? '50000003' : techName.includes('المري') ? '50000004' : '50000005';
    await page.goto(BASE + '/#/login'); await page.waitForSelector('#lf'); await page.fill('#f-phone', tphone); await page.click('#lf button[type=submit]');
    await page.waitForFunction(() => location.hash.startsWith('#/tech'));
    ok(true, 'الفني: الدخول برقم الجوال فقط');
    await page.waitForSelector('.route, .card'); ok((await txt()).includes('مسار اليوم') && (await txt()).includes('إنجازي هذا الشهر'), 'الفني: مسار اليوم وإنجاز الشهر');
    await page.waitForSelector(`text=${code}`); await shot('10-tech', true);
    await page.click(`text=${code}`); await page.waitForSelector('[data-st=on_way]');
    await page.click('[data-st=on_way]'); await page.waitForSelector('[data-quote]');
    await page.click('[data-quote]'); await page.fill('#q-a', '180'); await page.fill('#q-n', 'تغيير محبس المغسلة والوصلات'); await page.click('#qf .btn');
    await page.waitForSelector('.quote'); ok(true, 'الفني: في الطريق، ثم عرض سعر 180 ر.ق');

    // ---------- العميل يوافق ----------
    await role('customer');
    await page.goto(BASE + '/#/orders'); await page.click(`text=${code}`); await page.waitForSelector('[data-q="1"]');
    await page.click('[data-q="1"]'); await page.waitForSelector('text=تمت الموافقة'); ok(true, 'العميل: الموافقة على عرض السعر');

    // ---------- الفني ينهي ----------
    await role('visitor');
    await page.goto(BASE + '/#/login'); await page.fill('#f-phone', tphone); await page.click('#lf button[type=submit]'); await page.waitForFunction(() => location.hash.startsWith('#/tech'));
    await page.click(`text=${code}`); await page.waitForSelector('[data-done]'); await page.click('[data-done]');
    await page.fill('#d-s', 'تم تغيير المحبس وإيقاف التسرب'); await page.check('#df [name=paid]'); await page.click('#df .btn');
    await page.waitForSelector('.pill.completed'); ok(true, 'الفني: إنهاء المهمة');

    // ---------- العميل يقيّم ----------
    await role('customer');
    await page.goto(BASE + '/#/orders?t=completed'); await page.click(`text=${code}`); await page.waitForSelector('[data-rate]');
    ok((await page.textContent('#invoice')).includes('400 ر.ق'), 'العميل: الفاتورة 400 ر.ق (120 + 100 + 180)');
    await page.click('[data-rate]'); await page.click('#stars [data-n="5"]'); await page.click('#rt .btn.gold'); await page.waitForSelector('.rate-show');
    ok(true, 'العميل: التقييم 5 من 5'); await shot('11-invoice');

    // ---------- إعادة الضبط ----------
    await page.click('[data-demo-reset]'); await page.waitForSelector('.demo-bar [data-demo=visitor].on');
    ok(true, 'إعادة ضبط بيانات العرض');
    ok(errs.length === 0, 'لا أخطاء في الصفحة' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await ctx.close();
  }
  await browser.close();
  console.log(fails ? `\n${fails} اختبار فشل` : '\nنجحت كل الاختبارات');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
