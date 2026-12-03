// اختبار شامل لتطبيق «بيتك وعزبتك» بكل الأدوار: زائر، عميل جديد، مدير، فني — على الجوال والكمبيوتر.
// الاستخدام: BTK_URL=https://munjiz-qa.github.io/baytak BTK_ADMIN_PHONE=50000001 BTK_ADMIN_PASS=... node scripts/baytak-e2e.cjs shots
const { chromium, devices } = require('playwright');
const BASE = (process.env.BTK_URL || 'http://localhost:8790/baytak').replace(/\/$/, '');
const OUT = process.argv[2] || 'shots';
const ADMIN = [process.env.BTK_ADMIN_PHONE || '50000001', process.env.BTK_ADMIN_PASS || 'Baytak@2026'];
const TECH = [process.env.BTK_TECH_PHONE || '50000002', process.env.BTK_TECH_PASS || 'Fanni@2026'];
require('fs').mkdirSync(OUT, { recursive: true });
let fails = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fails++; };
const rnd = () => String(Date.now()).slice(-7);

async function login(page, phone, pass) {
  await page.goto(BASE + '/#/login'); await page.waitForSelector('#lf');
  await page.fill('#f-phone', phone); await page.fill('#l-p', pass); await page.click('#lf button[type=submit]');
  await page.waitForFunction(() => !location.hash.startsWith('#/login'), null, { timeout: 15000 });
}
async function logout(page) {
  await page.goto(BASE + '/#/account'); await page.waitForSelector('[data-out]'); await page.click('[data-out]');
  await page.waitForSelector('a[href="#/login"]');
}

(async () => {
  const browser = await chromium.launch();
  for (const [label, opts] of [['mobile', devices['iPhone 13']], ['desktop', { viewport: { width: 1366, height: 900 } }]]) {
    console.log('\n== ' + label + ' ==');
    const ctx = await browser.newContext({ ...opts, locale: 'ar-QA', timezoneId: 'Asia/Qatar' });
    const page = await ctx.newPage(); const errs = []; page.on('pageerror', e => errs.push(e.message));
    const shot = (n) => page.screenshot({ path: `${OUT}/${label}-${n}.png` });
    page.on('dialog', d => d.accept());

    // ---------- الزائر ----------
    await page.goto(BASE + '/'); await page.waitForSelector('.cats .cat');
    ok((await page.locator('.cats .cat').count()) === 6, 'الزائر: الفئات الست ظاهرة في الرئيسية');
    ok(await page.isVisible('text=أحد منتجات منجز'), 'الزائر: سطر «أحد منتجات منجز» ظاهر');
    await shot('01-home');
    await page.click('.cats .cat >> nth=1'); await page.waitForSelector('.list .item');
    ok((await page.textContent('main')).includes('ر.ق'), 'الزائر: صفحة الخدمة تعرض الأسعار بالريال القطري');
    await shot('02-category');
    await page.click('.list .item >> nth=0'); await page.waitForSelector('#lf');
    ok(page.url().includes('#/login'), 'الزائر: طلب الخدمة يحوّل إلى تسجيل الدخول');
    await page.goto(BASE + '/#/support'); await page.waitForSelector('#tf');
    await page.fill('#t-n', 'زائر الاختبار'); await page.fill('#f-phone', '3' + rnd().slice(-7)); await page.fill('#t-m', 'استفسار تجريبي عن باقة العزبة');
    await page.click('#tf .btn'); await page.waitForSelector('.toast');
    ok((await page.textContent('.toast')).includes('وصلتنا'), 'الزائر: إرسال رسالة للدعم دون حساب');
    for (const f of ['privacy.html', 'terms.html', 'install.html']) { const r = await page.goto(BASE + '/' + f); ok(r.status() === 200 && (await page.textContent('h1')).length > 3, 'الزائر: صفحة ' + f); }

    // ---------- عميل جديد ----------
    const phone = '7' + rnd();
    await page.goto(BASE + '/#/register'); await page.waitForSelector('#rf');
    await page.fill('#r-n', 'عميل الاختبار ' + (label === 'mobile' ? 'جوال' : 'كمبيوتر')); await page.fill('#f-phone', phone); await page.fill('#r-p', 'Test@2026');
    await page.click('#rf button[type=submit]'); await page.waitForSelector('#rerr .form-err');
    ok(true, 'العميل: التسجيل يرفض دون الموافقة على الشروط');
    await page.check('#rf [name=agree]'); await page.click('#rf button[type=submit]');
    await page.waitForSelector('[data-add]');
    ok(page.url().includes('#/properties'), 'العميل: إنشاء الحساب والانتقال إلى «مدير عقاراتي»');
    await page.click('[data-add]'); await page.waitForSelector('#pf');
    await page.click('#pf [data-kind=villa]'); await page.fill('#p-name', 'فيلا الاختبار'); await page.selectOption('#p-muni', 'الريان'); await page.fill('#p-area', 'معيذر');
    await page.fill('#pf [name=zone]', '55'); await page.fill('#pf [name=street]', '340'); await page.fill('#pf [name=building]', '18'); await page.fill('#p-ac', '6');
    await page.click('#pf button[type=submit]'); await page.waitForSelector('text=فيلا الاختبار');
    ok(true, 'العميل: إضافة عقار بالعنوان الوطني');
    await shot('03-properties');
    // معالج الطلب
    await page.goto(BASE + '/#/new?reset=1'); await page.waitForSelector('[data-cat]');
    await page.click('[data-cat=ac]'); await page.waitForSelector('[data-sv]');
    await page.click('[data-sv] >> nth=0'); await page.fill('#w-desc', 'المكيف في المجلس لا يبرد جيداً ويصدر صوتاً');
    await shot('04-wizard'); await page.click('[data-next]');
    await page.waitForSelector('[data-prop]'); await page.click('[data-prop] >> nth=0'); await page.click('[data-next]');
    await page.waitForSelector('[data-slot]'); await page.click('[data-slot] >> nth=1'); await page.click('[data-next]');
    await page.waitForSelector('[data-submit]');
    ok((await page.textContent('#wbody')).includes('150 ر.ق'), 'العميل: المراجعة تعرض رسوم الزيارة 150 ر.ق');
    await shot('05-review');
    await page.click('[data-submit]'); await page.waitForSelector('.stepper');
    const code = (await page.textContent('main .card .muted')).match(/BW-\d{4}-\d{5}/)[0];
    ok(!!code, 'العميل: إنشاء الطلب ' + code);
    await page.fill('#chatf input', 'البوابة الرئيسية مفتوحة من الساعة 11'); await page.click('#chatf .btn');
    await page.waitForSelector('.msg.mine'); ok(true, 'العميل: إرسال رسالة في محادثة الطلب');
    await shot('06-order');
    await page.goto(BASE + '/#/appointments'); await page.waitForSelector('.item');
    ok((await page.textContent('main')).includes('التكييف'), 'العميل: الموعد يظهر في «مواعيد الصيانة»');
    await page.goto(BASE + '/#/admin'); await page.waitForFunction(() => !location.hash.startsWith('#/admin'));
    ok(true, 'العميل: لا يصل إلى لوحة الإدارة');
    await logout(page);

    // ---------- المدير ----------
    await login(page, ...ADMIN);
    ok(page.url().includes('#/admin'), 'المدير: الدخول إلى لوحة التحكم');
    await page.waitForSelector('.kpis .kpi'); await shot('07-admin-dash');
    await page.goto(BASE + '/#/admin/orders?q=' + code); await page.waitForSelector('[data-go]');
    ok((await page.locator('[data-go]').count()) === 1, 'المدير: البحث برقم الطلب');
    await shot('08-admin-orders');
    await page.click('[data-go]'); await page.waitForSelector('[data-assign]'); await page.click('[data-assign]');
    await page.waitForSelector('[data-tech]'); await page.click('[data-tech] >> nth=0');
    await page.waitForSelector('text=أُسند الطلب إلى الفني');
    ok(true, 'المدير: إسناد الطلب إلى فني');
    for (const s of ['users?role=technician', 'pricing', 'tickets', 'settings']) { await page.goto(BASE + '/#/admin/' + s); await page.waitForSelector('.adm-nav a.on'); await page.waitForTimeout(400); }
    ok((await page.textContent('main')).includes('سجل عمليات الإدارة'), 'المدير: صفحات المستخدمين والأسعار والدعم والإعدادات');
    await logout(page);

    // ---------- الفني ----------
    await login(page, ...TECH);
    ok(page.url().includes('#/tech'), 'الفني: الدخول إلى «مهامي»');
    await page.waitForSelector(`text=${code}`); await shot('09-tech-jobs');
    await page.click(`text=${code}`); await page.waitForSelector('[data-st=on_way]');
    await page.click('[data-st=on_way]'); await page.waitForSelector('[data-quote]');
    await page.click('[data-quote]'); await page.fill('#q-a', '300'); await page.fill('#q-n', 'تعبئة غاز وتغيير مكثف المروحة'); await page.click('#qf .btn');
    await page.waitForSelector('.quote'); ok(true, 'الفني: في الطريق، ثم إرسال عرض سعر إضافي 300 ر.ق');
    await shot('10-tech-order');
    await logout(page);

    // ---------- العميل يوافق ----------
    await login(page, phone, 'Test@2026');
    await page.goto(BASE + '/#/notifications'); await page.waitForSelector('.item');
    ok((await page.textContent('main')).includes('عرض سعر'), 'العميل: إشعار عرض السعر وصل');
    await page.goto(BASE + '/#/orders'); await page.click(`text=${code}`); await page.waitForSelector('[data-q="1"]');
    await page.click('[data-q="1"]'); await page.waitForSelector('text=تمت الموافقة');
    ok(true, 'العميل: الموافقة على عرض السعر');
    await logout(page);

    // ---------- الفني ينهي ----------
    await login(page, ...TECH);
    await page.click(`text=${code}`); await page.waitForSelector('[data-done]'); await page.click('[data-done]');
    await page.fill('#d-s', 'تمت تعبئة الغاز وتغيير المكثف واختبار التبريد'); await page.check('#df [name=paid]'); await page.click('#df .btn');
    await page.waitForSelector('.pill.completed'); ok(true, 'الفني: إنهاء المهمة وتسجيل التحصيل');
    await logout(page);

    // ---------- العميل يقيّم ----------
    await login(page, phone, 'Test@2026');
    await page.goto(BASE + '/#/orders?t=completed'); await page.click(`text=${code}`); await page.waitForSelector('[data-rate]');
    ok((await page.textContent('#invoice')).includes('450 ر.ق'), 'العميل: الفاتورة 450 ر.ق (زيارة 150 + عرض 300)');
    await page.click('[data-rate]'); await page.click('#stars [data-n="5"]'); await page.fill('#rt-c', 'خدمة ممتازة وفني محترف'); await page.click('#rt .btn.gold');
    await page.waitForSelector('.rate-show'); ok(true, 'العميل: تقييم الخدمة 5 من 5');
    await shot('11-invoice');
    await logout(page);

    // ---------- المدير يراجع ----------
    await login(page, ...ADMIN); await page.waitForSelector('.kpis .kpi');
    ok(!(await page.textContent('.kpi.gold b')).startsWith('0 '), 'المدير: إيراد الشهر محدّث (' + (await page.textContent('.kpi.gold b')) + ')');
    await logout(page);

    ok(errs.length === 0, 'لا أخطاء في الصفحة' + (errs.length ? ': ' + errs.join(' | ') : ''));
    await ctx.close();
  }
  await browser.close();
  // تنظيف بيانات الاختبار من الخادم حتى لا تظهر في تقارير الإدارة
  try {
    const live = !/localhost|127\.0\.0\.1/.test(BASE);
    const API = (live ? 'https://qxfadkkzkduiubswffkx.supabase.co' : new URL(BASE).origin) + '/rest/v1/rpc/btk', KEY = 'sb_publishable_nTF6eQydZiWSdCKDel0zmQ_XOZh7ius';
    const call = (action, token, p) => fetch(API, { method: 'POST', headers: { 'content-type': 'application/json', apikey: KEY, Authorization: 'Bearer ' + KEY }, body: JSON.stringify({ action, token, p }) }).then(r => r.json());
    const s = await call('login', null, { phone: ADMIN[0], password: ADMIN[1] });
    const r = await call('cleanup_tests', s.token, {}); await call('logout', s.token, {});
    ok(r && r.ok, 'تنظيف بيانات الاختبار من الخادم');
  } catch (e) { ok(false, 'تنظيف بيانات الاختبار: ' + e.message); }
  console.log(fails ? `\n${fails} اختبار فشل` : '\nنجحت كل الاختبارات');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
