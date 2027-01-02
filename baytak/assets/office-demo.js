// «بيتك وعزبتك» · وضع العرض: الإدارة المكتبية (المالية والحسابات والموارد البشرية والمخزون والإعدادات)
// امتداد لخادم العرض في demo.js، يعمل داخل المتصفح بالبيانات نفسها.
(() => {
  'use strict';
  if (!window.BTK_DEMO) return;
  const r2 = (n) => Math.round((+n || 0) * 100) / 100;
  const pad = (n, w) => String(n).padStart(w, '0');
  const TZ = 'Asia/Qatar';
  const qd = (iso) => iso ? new Date(iso).toLocaleDateString('en-CA', { timeZone: TZ }) : null;
  const today = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  const dayDiff = (a, b) => Math.round((new Date(b + 'T12:00:00Z') - new Date(a + 'T12:00:00Z')) / 86400000);
  const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const monthEnd = (ym) => { const [y, m] = ym.split('-').map(Number); return ym + '-' + pad(new Date(Date.UTC(y, m, 0)).getUTCDate(), 2); };
  const nextYm = (ym) => { const [y, m] = ym.split('-').map(Number); return m === 12 ? (y + 1) + '-01' : y + '-' + pad(m + 1, 2); };

  // ---------- دليل الحسابات ----------
  const ACC = [
    ['1100', 'الصندوق (النقدية)', 'asset'], ['1110', 'البنك', 'asset'], ['1200', 'ذمم العملاء', 'asset'], ['1300', 'مخزون قطع الغيار والمواد', 'asset'], ['1500', 'المركبات والمعدات', 'asset'],
    ['2100', 'الموردون', 'liability'], ['2200', 'رواتب مستحقة', 'liability'],
    ['3100', 'رأس المال', 'equity'], ['3200', 'الأرباح المحتجزة', 'equity'],
    ['4100', 'إيرادات خدمات الصيانة', 'revenue'], ['4200', 'رسوم الطوارئ والمسافة', 'revenue'], ['4300', 'إيرادات العقود والباقات', 'revenue'],
    ['5100', 'الرواتب والأجور', 'expense'], ['5110', 'عمولات الفنيين', 'expense'], ['5200', 'قطع الغيار والمواد المستهلكة', 'expense'], ['5300', 'الإيجار', 'expense'],
    ['5400', 'الوقود والمواصلات', 'expense'], ['5500', 'الكهرباء والماء والاتصالات', 'expense'], ['5600', 'التسويق والإعلان', 'expense'], ['5700', 'الرسوم الحكومية', 'expense'],
    ['5800', 'صيانة المركبات والمعدات', 'expense'], ['5900', 'مصروفات أخرى', 'expense']
  ].map(([code, name, type]) => ({ code, name, type }));
  const accName = (c) => (ACC.find(a => a.code === c) || {}).name || c;
  const EXP_ACCS = ['5200', '5300', '5400', '5500', '5600', '5700', '5800', '5900'];
  const TYPES = { asset: 'الأصول', liability: 'الخصوم', equity: 'حقوق الملكية', revenue: 'الإيرادات', expense: 'المصروفات' };
  const METHOD = { cash: 'نقداً', card: 'بطاقة', bank: 'تحويل بنكي' };
  const cashAcc = (m) => m === 'cash' ? '1100' : '1110';
  const MODULES = ['الطلبات والجدول', 'المستخدمون والعملاء', 'المالية والتحصيل', 'الحسابات والتقارير', 'الموارد البشرية', 'الرواتب', 'المخزون', 'الإعدادات'];
  const LEAVE_T = { annual: 'سنوية', sick: 'مرضية', emergency: 'طارئة', unpaid: 'بدون راتب' };

  // ---------- بيانات العرض المكتبية ----------
  function seed(D, h) {
    const { ago, rnd, pick, qaDate, addDays } = h;
    const t = qaDate();
    const open = qd(ago(190)).slice(0, 8) + '01';
    const O = D.office = { opening_date: open, seq: { emp: 0, exp: 0, rv: 0, jv: 0, lv: 0, ev: 0, item: 0, mv: 0, att: 0 }, closed_until: null, flog: [] };
    const sq = (k) => ++O.seq[k];
    O.company = { name: 'بيتك وعزبتك لخدمات الصيانة', legal: 'منجز لخدمات الأعمال', cr: '', tax_no: '', address: 'الدوحة، دولة قطر', phone: '+97451600498', email: 'care@baytak.qa', iban: '', invoice_note: 'شكراً لثقتكم. الضمان على العمل المنجز 90 يوماً وفق الشروط والأحكام.' };
    O.theme = { primary: '#16326f', accent: '#d9a83a' };
    O.roles = [['مدير عام', [1, 1, 1, 1, 1, 1, 1, 1]], ['محاسب', [0, 1, 1, 1, 0, 1, 0, 0]], ['مشرف عمليات', [1, 1, 0, 0, 1, 0, 1, 0]], ['خدمة العملاء', [1, 1, 0, 0, 0, 0, 0, 0]], ['فني', [1, 0, 0, 0, 0, 0, 0, 0]]]
      .map(([name, p]) => ({ name, perms: MODULES.reduce((a, m, i) => (a[m] = !!p[i], a), {}) }));
    const U = (ph) => D.users.find(u => u.phone === ph);
    const E = (user, name, job, dept, nat, basic, housing, transport, comm, hire, docs, extra = {}) => {
      const e = { id: sq('emp'), user_id: user ? user.id : null, name: user ? user.full_name : name, job, dept, nationality: nat, phone: user ? user.phone : extra.phone, basic, housing, transport, commission_pct: comm,
        hire_date: hire, contract: extra.contract || 'محدد المدة (سنتان)', qid: extra.qid || ('2' + pad(Math.floor(rnd() * 1e10), 10)), qid_exp: docs[0], passport_exp: docs[1], health_exp: docs[2], iban: 'QA' + pad(Math.floor(rnd() * 1e9), 9) + 'QNBA000000000', active: true };
      O.employees = O.employees || []; O.employees.push(e); return e;
    };
    const emps = [
      E(U('+97450000001'), null, 'مدير العمليات', 'الإدارة', 'قطر', 7000, 2800, 800, 0, '2025-09-01', [addDays(t, 900), addDays(t, 1500), addDays(t, 200)], { contract: 'غير محدد المدة' }),
      E(null, 'سارة محمود الأنصاري', 'محاسبة', 'المالية', 'الأردن', 4600, 1500, 400, 0, '2025-10-15', [addDays(t, 24), addDays(t, 700), addDays(t, 150)], { phone: '+97455012345' }),
      E(null, 'ريم عادل الخاطر', 'موظفة خدمة العملاء', 'خدمة العملاء', 'قطر', 3800, 1200, 400, 0, '2026-01-04', [addDays(t, 1000), addDays(t, 1300), addDays(t, 12)], { phone: '+97433445566' }),
      E(U('+97450000002'), null, 'فني تكييف وكهرباء', 'الفنيون', 'مصر', 2600, 700, 300, 5, '2025-09-15', [addDays(t, 410), addDays(t, 820), addDays(t, 260)]),
      E(U('+97450000003'), null, 'فني سباكة وتشطيبات', 'الفنيون', 'السودان', 2500, 700, 300, 5, '2025-10-01', [addDays(t, 18), addDays(t, 540), addDays(t, 90)]),
      E(U('+97450000004'), null, 'فني تكييف وعزب', 'الفنيون', 'الهند', 2400, 700, 300, 5, '2025-11-20', [addDays(t, 300), addDays(t, -5), addDays(t, 330)]),
      E(U('+97450000005'), null, 'فني كهرباء وسباكة', 'الفنيون', 'باكستان', 2400, 700, 300, 5, '2026-02-01', [addDays(t, 620), addDays(t, 980), addDays(t, 45)]),
      E(null, 'راجو كومار', 'سائق ومساعد فني', 'العمليات', 'الهند', 1500, 500, 0, 0, '2026-03-10', [addDays(t, 210), addDays(t, 1100), addDays(t, 75)], { phone: '+97470112233' })
    ];
    // الحضور: آخر ثلاثة أسابيع، الجمعة عطلة
    O.attendance = []; O.leaves = [];
    const khalid = emps[6];
    O.leaves.push({ id: sq('lv'), emp_id: khalid.id, type: 'annual', from: addDays(t, -3), to: addDays(t, 10), days: 14, reason: 'إجازة سنوية لزيارة الأهل', status: 'approved', created_at: ago(20), decided_at: ago(19) },
      { id: sq('lv'), emp_id: emps[4].id, type: 'emergency', from: addDays(t, 4), to: addDays(t, 6), days: 3, reason: 'ظرف عائلي طارئ', status: 'pending', created_at: ago(1), decided_at: null },
      { id: sq('lv'), emp_id: emps[2].id, type: 'sick', from: addDays(t, -40), to: addDays(t, -39), days: 2, reason: 'إجازة مرضية بتقرير طبي من مؤسسة حمد الطبية', status: 'approved', created_at: ago(41), decided_at: ago(40) },
      { id: sq('lv'), emp_id: emps[1].id, type: 'annual', from: addDays(t, 20), to: addDays(t, 29), days: 10, reason: 'إجازة نهاية العام', status: 'pending', created_at: ago(2), decided_at: null },
      { id: sq('lv'), emp_id: emps[7].id, type: 'unpaid', from: addDays(t, -70), to: addDays(t, -66), days: 5, reason: 'سفر خاص', status: 'approved', created_at: ago(80), decided_at: ago(79) });
    const onLeave = (e, d) => O.leaves.some(l => l.emp_id === e.id && l.status === 'approved' && d >= l.from && d <= l.to);
    for (let k = 21; k >= 0; k--) {
      const d = addDays(t, -k); if (new Date(d + 'T12:00:00Z').getUTCDay() === 5) continue;
      emps.forEach(e => {
        if (onLeave(e, d)) return;
        if (k > 0 && rnd() < 0.04) return; // غياب نادر
        const inM = 6 * 60 + 45 + Math.floor(rnd() * 40), outM = 15 * 60 + Math.floor(rnd() * (rnd() < 0.25 ? 150 : 40));
        const tm = (m) => pad(Math.floor(m / 60), 2) + ':' + pad(m % 60, 2);
        if (k === 0) { if (rnd() < 0.8) O.attendance.push({ id: sq('att'), emp_id: e.id, date: d, in: tm(inM), out: null }); return; }
        O.attendance.push({ id: sq('att'), emp_id: e.id, date: d, in: tm(inM), out: tm(outM) });
      });
    }
    // التقييمات
    O.evals = [];
    const q = (() => { const [y, m] = qd(ago(60)).split('-').map(Number); return y + '-Q' + Math.ceil(m / 3); })();
    emps.forEach(e => O.evals.push({ id: sq('ev'), emp_id: e.id, period: q, scores: { quality: 4 + (rnd() < 0.5 ? 1 : 0), punctuality: 3 + Math.floor(rnd() * 3), customers: 4 + (rnd() < 0.4 ? 1 : 0), teamwork: 4 + (rnd() < 0.3 ? 1 : 0), safety: 4 + (rnd() < 0.6 ? 1 : 0) }, note: pick(['أداء متميز والتزام واضح بمعايير الجودة', 'يُنصح بتحسين الالتزام بمواعيد الحضور', 'تعامل راقٍ مع العملاء ومبادرة في حل المشكلات', 'أداء جيد ويحتاج إلى دورة في السلامة المهنية']), at: ago(45) }));
    // المصروفات وسندات العقود
    O.expenses = []; O.receipts = []; O.petty = [];
    const EX = (date, acc, desc, amount, method, vendor) => { if (date > t) return; O.expenses.push({ id: sq('exp'), no: 'EX-' + date.slice(0, 4) + '-' + pad(O.seq.exp, 4), date, acc, desc, amount, method, vendor, created_at: date + 'T08:00:00.000Z' }); };
    const RV = (date, payer, desc, amount, method) => { if (date > t) return; O.receipts.push({ id: sq('rv'), no: 'RV-' + date.slice(0, 4) + '-' + (5000 + O.seq.rv), date, payer, desc, amount, method, acc: '4300', created_at: date + 'T09:00:00.000Z' }); };
    let ym = open.slice(0, 7);
    while (ym <= t.slice(0, 7)) {
      EX(ym + '-01', '5300', 'إيجار الورشة والمستودع في المنطقة الصناعية', 6500, 'bank', 'شركة المستودعات الحديثة');
      EX(ym + '-05', '5600', 'حملة إعلانية على منصات التواصل', 1800 + Math.round(rnd() * 12) * 100, 'card', 'وكالة الأثر للتسويق');
      EX(ym + '-09', '5400', 'وقود المركبات الخدمية', 2200 + Math.round(rnd() * 10) * 100, 'cash', 'محطة وقود');
      EX(ym + '-12', '5500', 'فواتير الكهرباء والماء والاتصالات', 1150 + Math.round(rnd() * 5) * 50, 'bank', 'كهرماء وأوريدو');
      EX(ym + '-16', '5200', 'مواد ومستهلكات للمواقع', 1400 + Math.round(rnd() * 12) * 100, 'cash', 'مؤسسة الخليج للعدد');
      if (rnd() < 0.5) EX(ym + '-20', '5800', 'صيانة دورية للمركبات', 600 + Math.round(rnd() * 6) * 100, 'card', 'مركز الصيانة المعتمد');
      if (rnd() < 0.35) EX(ym + '-22', '5700', 'تجديد بطاقات شخصية ورسوم حكومية', 900 + Math.round(rnd() * 4) * 100, 'bank', 'وزارة الداخلية');
      if (ym + '-02' <= t) O.petty.push(ym + '-02');
      RV(ym + '-03', 'شركة الريان للعقارات', 'عقد صيانة شهري: برج الريان السكني ومجمع أم صلال', 26000, 'bank');
      RV(ym + '-04', 'مجمع الواحة السكني', 'عقد صيانة شهري للمرافق والتكييف', 17000, 'bank');
      RV(ym + '-06', 'مدارس النخبة الخاصة', 'عقد صيانة شهري للمباني والمكيفات', 13500, 'bank');
      if (rnd() < 0.6) RV(ym + '-15', pick(['ناصر حمد العطية', 'عبدالله سعد المهندي', 'مريم خليفة السويدي']), 'اشتراك في باقة الصيانة السنوية', pick([1800, 2400, 3600]), pick(['card', 'bank']));
      ym = nextYm(ym);
    }
    // المخزون
    O.items = []; O.moves = [];
    const IT = (sku, name, unit, qty, min, cost, outs) => {
      const it = { id: sq('item'), sku, name, unit, min, cost, active: true }; O.items.push(it);
      const totalOut = outs.reduce((a, x) => a + x, 0);
      O.moves.push({ id: sq('mv'), item_id: it.id, date: addDays(open, 2), type: 'in', qty: qty + totalOut, cost, ref: 'شراء افتتاحي', note: 'رصيد المخزون عند بدء التشغيل' });
      const done = D.orders.filter(o => o.status === 'completed');
      outs.forEach((x, i) => { const o = done[(i * 7 + it.id) % done.length]; O.moves.push({ id: sq('mv'), item_id: it.id, date: qd(o.completed_at), type: 'out', qty: x, cost, ref: o.code, note: 'صرف لموقع العميل' }); });
    };
    IT('AC-R410', 'غاز تبريد R410A (أسطوانة 11.3 كجم)', 'أسطوانة', 6, 4, 420, [2, 1, 2]);
    IT('AC-R22', 'غاز تبريد R22 (أسطوانة 13.6 كجم)', 'أسطوانة', 2, 3, 380, [1, 1]);
    IT('AC-CAP35', 'مكثف تشغيل 35 مايكروفاراد', 'قطعة', 24, 10, 18, [3, 2, 4, 1]);
    IT('AC-FLT', 'فلتر مكيف سبليت', 'قطعة', 40, 20, 12, [6, 8, 4]);
    IT('AC-PMP', 'مضخة تصريف مكيف', 'قطعة', 3, 4, 95, [1, 1]);
    IT('EL-BRK32', 'قاطع كهربائي 32 أمبير', 'قطعة', 15, 8, 35, [2, 3]);
    IT('EL-CBL4', 'كابل كهرباء 4 مم (لفة 100 متر)', 'لفة', 5, 3, 260, [1]);
    IT('PL-MIX', 'خلاط مغسلة', 'قطعة', 7, 5, 140, [2, 1]);
    IT('PL-HTR80', 'سخان مياه 80 لتر', 'قطعة', 2, 2, 650, [1]);
    IT('PL-FLT', 'عوامة خزان مياه', 'قطعة', 9, 5, 45, [2]);
    IT('FN-PNT', 'دهان داخلي أبيض (جالون)', 'جالون', 18, 10, 75, [6, 4]);
    IT('IZ-CHL', 'كلور المسابح (دلو 45 كجم)', 'دلو', 1, 3, 310, [1, 1]);
    IT('IZ-OIL', 'زيت مولد 15W-40 (جالون)', 'جالون', 6, 4, 85, [2]);
    // الرواتب: الأشهر المنقضية مدفوعة
    O.payroll = {};
    ym = open.slice(0, 7);
    while (ym < t.slice(0, 7)) {
      const lines = emps.filter(e => e.hire_date <= monthEnd(ym)).map(e => calcLine(D, e, ym));
      O.payroll[ym] = { status: 'paid', lines, prepared_at: monthEnd(ym) + 'T08:00:00.000Z', paid_date: monthEnd(ym) };
      ym = nextYm(ym);
    }
    O.budget = { '4100': 70000, '4200': 6000, '4300': 690000, '5100': 300000, '5110': 4000, '5200': 30000, '5300': 78000, '5400': 32000, '5500': 15000, '5600': 30000, '5700': 6000, '5800': 6000, '5900': 4000 };
    O.journal = [{ id: sq('jv'), date: addDays(open, 0), memo: 'قيد افتتاحي: رأس المال والأصول عند بدء التشغيل', lines: [{ acc: '1110', dr: 160000, cr: 0 }, { acc: '1500', dr: 95000, cr: 0 }, { acc: '3100', dr: 0, cr: 255000 }], by: 'مدير المنصة', at: open + 'T07:00:00.000Z' }];
    O.petty.forEach(d => O.journal.push({ id: sq('jv'), date: d, memo: 'تغذية العهدة النقدية من البنك للمصروفات الميدانية', lines: [{ acc: '1100', dr: 5000, cr: 0 }, { acc: '1110', dr: 0, cr: 5000 }], by: 'مدير المنصة', at: d + 'T07:30:00.000Z' })); delete O.petty;
    O.flog.push({ at: ago(3), by: 'مدير المنصة', action: 'إعداد الموازنة السنوية', detail: 'اعتماد موازنة السنة المالية الأولى' });
  }

  // ---------- الرواتب ----------
  function calcLine(D, e, ym, keep) {
    const O = D.office;
    const comm = e.commission_pct && e.user_id ? r2(D.orders.filter(o => o.technician_id === e.user_id && o.status === 'completed' && qd(o.completed_at).slice(0, 7) === ym).reduce((a, o) => a + +o.total, 0) * e.commission_pct / 100) : 0;
    const hours = O.attendance.filter(a => a.emp_id === e.id && a.date.slice(0, 7) === ym && a.out).reduce((s, a) => { const [h1, m1] = a.in.split(':').map(Number), [h2, m2] = a.out.split(':').map(Number); return s + Math.max(0, (h2 * 60 + m2 - h1 * 60 - m1) / 60 - 8); }, 0);
    const ot = Math.round(hours * e.basic / 30 / 8 * 1.25);
    const unpaid = O.leaves.filter(l => l.emp_id === e.id && l.status === 'approved' && l.type === 'unpaid').reduce((s, l) => { let n = 0; for (let d = l.from; d <= l.to; d = addD(d, 1)) if (d.slice(0, 7) === ym) n++; return s + n; }, 0);
    const autoDed = Math.round(unpaid * e.basic / 30);
    const bonus = keep ? keep.bonus : 0, other = keep ? keep.other_ded : 0;
    const ded = autoDed + other;
    return { emp_id: e.id, name: e.name, job: e.job, basic: e.basic, housing: e.housing, transport: e.transport, commission: comm, ot_hours: Math.round(hours * 10) / 10, overtime: ot, bonus, unpaid_days: unpaid, other_ded: other, deductions: ded,
      gross: r2(e.basic + e.housing + e.transport + comm + ot + bonus), net: r2(e.basic + e.housing + e.transport + comm + ot + bonus - ded) };
  }
  const addD = (iso, n) => { const x = new Date(iso + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

  // ---------- القيود المحاسبية ----------
  function entries(D) {
    const O = D.office, out = [];
    const E = (date, memo, src, ref, lines) => out.push({ date, memo, src, ref, lines: lines.filter(l => l.dr || l.cr).map(l => ({ acc: l.acc, name: accName(l.acc), dr: r2(l.dr), cr: r2(l.cr) })) });
    O.journal.forEach(j => E(j.date, j.memo, 'manual', 'JV-' + pad(j.id, 4), j.lines.map(l => ({ acc: l.acc, dr: +l.dr || 0, cr: +l.cr || 0 }))));
    D.orders.filter(o => o.status === 'completed').forEach(o => {
      const svc = o.visit_fee + (o.quote_status === 'approved' ? +o.quote_amount : 0), extra = o.urgent_fee + o.distance_fee;
      E(qd(o.completed_at), 'إثبات إيراد الطلب ' + o.code, 'auto', o.code, [{ acc: '1200', dr: o.total, cr: 0 }, { acc: '4100', dr: 0, cr: svc }, { acc: '4200', dr: 0, cr: extra }]);
      if (o.paid) E(qd(o.paid_at || o.completed_at), 'تحصيل قيمة الطلب ' + o.code + ' (' + METHOD[o.payment_method] + ')', 'auto', rvNo(o), [{ acc: cashAcc(o.payment_method), dr: o.total, cr: 0 }, { acc: '1200', dr: 0, cr: o.total }]);
    });
    O.receipts.forEach(r => E(r.date, 'سند قبض ' + r.no + ': ' + r.payer, 'auto', r.no, [{ acc: cashAcc(r.method), dr: r.amount, cr: 0 }, { acc: r.acc || '4300', dr: 0, cr: r.amount }]));
    O.expenses.forEach(x => E(x.date, 'مصروف ' + x.no + ': ' + x.desc, 'auto', x.no, [{ acc: x.acc, dr: x.amount, cr: 0 }, { acc: cashAcc(x.method), dr: 0, cr: x.amount }]));
    Object.entries(O.payroll).forEach(([ym, run]) => { if (run.status !== 'paid') return;
      const comm = run.lines.reduce((a, l) => a + l.commission, 0), net = run.lines.reduce((a, l) => a + l.net, 0);
      E(run.paid_date, 'صرف رواتب شهر ' + ym.slice(5) + '/' + ym.slice(0, 4) + ' عبر نظام حماية الأجور', 'auto', 'PR-' + ym, [{ acc: '5100', dr: net - comm, cr: 0 }, { acc: '5110', dr: comm, cr: 0 }, { acc: '1110', dr: 0, cr: net }]); });
    O.moves.forEach(m => { const v = m.qty * m.cost, it = O.items.find(i => i.id === m.item_id);
      if (m.type === 'in') E(m.date, 'شراء مخزون: ' + it.name, 'auto', 'ST-' + pad(m.id, 4), [{ acc: '1300', dr: v, cr: 0 }, { acc: '1110', dr: 0, cr: v }]);
      else E(m.date, 'صرف مخزون: ' + it.name + ' · ' + m.ref, 'auto', 'ST-' + pad(m.id, 4), [{ acc: '5200', dr: v, cr: 0 }, { acc: '1300', dr: 0, cr: v }]); });
    return out.sort((a, b) => a.date.localeCompare(b.date) || (a.src === 'manual' ? -1 : 1));
  }
  const rvNo = (o) => 'RV-' + qd(o.paid_at || o.completed_at).slice(0, 4) + '-' + pad(o.id, 4);
  const balances = (ents, from, to) => { const b = {}; ACC.forEach(a => b[a.code] = { dr: 0, cr: 0 });
    ents.forEach(e => { if ((from && e.date < from) || (to && e.date > to)) return; e.lines.forEach(l => { b[l.acc].dr += l.dr; b[l.acc].cr += l.cr; }); }); return b; };
  const net = (a, x) => ['asset', 'expense'].includes(a.type) ? r2(x.dr - x.cr) : r2(x.cr - x.dr);

  function income(D, from, to) {
    const b = balances(entries(D), from, to);
    const rev = ACC.filter(a => a.type === 'revenue').map(a => ({ code: a.code, name: a.name, amount: net(a, b[a.code]) }));
    const exp = ACC.filter(a => a.type === 'expense').map(a => ({ code: a.code, name: a.name, amount: net(a, b[a.code]) })).filter(x => x.amount);
    const done = D.orders.filter(o => o.status === 'completed' && (!from || qd(o.completed_at) >= from) && (!to || qd(o.completed_at) <= to));
    const by_cat = D.categories.map(c => ({ name: c.name, amount: r2(done.filter(o => o.cat === c.code).reduce((s, o) => s + +o.total, 0)) })).filter(x => x.amount);
    const tr = r2(rev.reduce((s, x) => s + x.amount, 0)), te = r2(exp.reduce((s, x) => s + x.amount, 0));
    return { from, to, revenue: rev, expenses: exp, total_revenue: tr, total_expenses: te, net: r2(tr - te), margin: tr ? Math.round((tr - te) / tr * 1000) / 10 : 0, by_cat };
  }

  // ---------- حماية الفترات المقفلة ----------
  const guardDate = (D, date) => { const c = D.office && D.office.closed_until; if (c && date <= c) throw new Error('الفترة حتى ' + c.split('-').reverse().join('/') + ' مقفلة، ولا يمكن الإضافة أو التعديل فيها'); };
  const flog = (D, me, action, detail) => D.office.flog.push({ at: new Date().toISOString(), by: me.full_name, action, detail: detail || null });

  function handle(action, p, X) {
    const { D, me, err, clean } = X, O = D.office;
    // ---- إجراءات عامة ----
    if (action === 'reviews_public') return D.orders.filter(o => o.review && o.review_published && o.review_consent).sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at))).slice(0, 9)
      .map(o => { const c = X.userById(o.customer_id), n = c.full_name.split(' '); return { name: n[0] === 'شركة' ? c.full_name : n[0] + ' ' + (n[n.length - 1] || '').charAt(0) + '.', rating: o.rating, review: o.review, cat: D.categories.find(x => x.code === o.cat).name, at: o.completed_at, muni: D.properties.find(x => x.id === o.property_id).municipality }; });
    if (!me || !me.active) return undefined;
    const emp = O.employees.find(e => e.user_id === me.id);
    // ---- العميل: فواتيري ----
    if (action === 'invoices') {
      const list = D.orders.filter(o => o.status === 'completed' && (me.role === 'admin' || o.customer_id === me.id)).sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at)));
      return list.map(o => ({ ...X.orderJson(o), inv_no: 'INV-' + o.code.slice(3), rv_no: o.paid ? rvNo(o) : null }));
    }
    if (action === 'invoice_get') {
      const o = D.orders.find(x => x.id === +p.id && x.status === 'completed'); if (!o || (me.role !== 'admin' && o.customer_id !== me.id)) err('الفاتورة غير موجودة');
      const parts = O.moves.filter(m => m.type === 'out' && m.ref === o.code).map(m => ({ name: O.items.find(i => i.id === m.item_id).name, qty: m.qty }));
      return { ...X.orderJson(o), inv_no: 'INV-' + o.code.slice(3), rv_no: o.paid ? rvNo(o) : null, company: O.company, parts };
    }
    // ---- الموظف والفني: دوامي وإجازاتي وراتبي ----
    if (action === 'my_office') {
      if (!emp) return { employee: null };
      const t = today(), ym = t.slice(0, 7);
      return { employee: empJson(D, emp), today: O.attendance.find(a => a.emp_id === emp.id && a.date === t) || null,
        month: O.attendance.filter(a => a.emp_id === emp.id && a.date.slice(0, 7) === ym).sort((a, b) => b.date.localeCompare(a.date)),
        leaves: O.leaves.filter(l => l.emp_id === emp.id).sort((a, b) => b.from.localeCompare(a.from)),
        payslips: Object.entries(O.payroll).filter(([, r]) => r.status === 'paid').map(([m, r]) => ({ ym: m, paid_date: r.paid_date, ...(r.lines.find(l => l.emp_id === emp.id) || {}) })).filter(x => x.emp_id).sort((a, b) => b.ym.localeCompare(a.ym)),
        evals: O.evals.filter(v => v.emp_id === emp.id), company: O.company };
    }
    if (action === 'att_punch') {
      if (!emp) err('حسابك غير مرتبط بملف موظف');
      const t = today(), now = new Date().toLocaleTimeString('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
      let a = O.attendance.find(x => x.emp_id === emp.id && x.date === t);
      if (p.kind === 'in') { if (a) err('سجّلت حضورك اليوم من قبل'); a = { id: ++O.seq.att, emp_id: emp.id, date: t, in: now, out: null }; O.attendance.push(a); }
      else { if (!a) err('سجّل الحضور أولاً'); if (a.out) err('سجّلت انصرافك اليوم من قبل'); a.out = now; }
      return a;
    }
    if (action === 'leave_request') {
      if (!emp) err('حسابك غير مرتبط بملف موظف');
      return addLeave(D, emp, p, err, clean, 'pending', me);
    }
    // ---- الإدارة ----
    const ADMIN = ['office_overview', 'fin_overview', 'receivables', 'receipts', 'receipt_add', 'expenses', 'expense_save', 'expense_delete', 'coa', 'journal', 'journal_add', 'fin_report', 'aging', 'budget', 'budget_save', 'period_close', 'fin_log',
      'employees', 'employee_save', 'attendance', 'leaves', 'leave_decide', 'leave_add', 'payroll', 'payroll_prepare', 'payroll_line', 'payroll_pay', 'evals', 'eval_save', 'workload',
      'inventory', 'item_save', 'stock_move', 'company_save', 'theme_save', 'roles', 'roles_save', 'backup', 'restore', 'reviews_all', 'review_publish'];
    if (!ADMIN.includes(action)) return undefined;
    if (me.role !== 'admin') err('هذا الإجراء متاح للإدارة فقط');
    const t = today();
    const range = () => ({ from: isDate(p.from) ? p.from : null, to: isDate(p.to) ? p.to : t });

    if (action === 'office_overview') {
      const ents = entries(D), b = balances(ents, null, t), ym = t.slice(0, 7);
      const inc = income(D, ym + '-01', t);
      const soon = (d) => d && dayDiff(t, d) <= 30;
      const docs = []; O.employees.filter(e => e.active).forEach(e => [['qid_exp', 'البطاقة الشخصية'], ['passport_exp', 'جواز السفر'], ['health_exp', 'البطاقة الصحية']].forEach(([k, n]) => { if (soon(e[k])) docs.push({ emp: e.name, doc: n, date: e[k], days: dayDiff(t, e[k]) }); }));
      return { cash: r2(b['1100'].dr - b['1100'].cr), bank: r2(b['1110'].dr - b['1110'].cr), receivables: r2(b['1200'].dr - b['1200'].cr), revenue_month: inc.total_revenue, expenses_month: inc.total_expenses, net_month: inc.net,
        pending_leaves: O.leaves.filter(l => l.status === 'pending').length, docs: docs.sort((a, b2) => a.days - b2.days), low_stock: O.items.filter(i => i.active && stockQty(O, i.id) <= i.min).map(i => ({ name: i.name, qty: stockQty(O, i.id), min: i.min, unit: i.unit })),
        present: O.attendance.filter(a => a.date === t).length, staff: O.employees.filter(e => e.active).length, payroll_due: !O.payroll[ym] || O.payroll[ym].status !== 'paid', ym, closed_until: O.closed_until };
    }
    if (action === 'fin_overview') {
      const { from, to } = range(), inc = income(D, from, to);
      const paidOrders = D.orders.filter(o => o.paid && (!from || qd(o.paid_at || o.completed_at) >= from) && qd(o.paid_at || o.completed_at) <= to);
      const recs = O.receipts.filter(r => (!from || r.date >= from) && r.date <= to);
      const by_method = {}; paidOrders.forEach(o => by_method[o.payment_method] = (by_method[o.payment_method] || 0) + +o.total); recs.forEach(r => by_method[r.method] = (by_method[r.method] || 0) + r.amount);
      const exps = O.expenses.filter(x => (!from || x.date >= from) && x.date <= to);
      const sal = Object.entries(O.payroll).filter(([, r]) => r.status === 'paid' && (!from || r.paid_date >= from) && r.paid_date <= to).reduce((s, [, r]) => s + r.lines.reduce((a, l) => a + l.net, 0), 0);
      const months = {}; entries(D).forEach(e => { const m = e.date.slice(0, 7); months[m] = months[m] || { month: m, revenue: 0, expenses: 0 }; e.lines.forEach(l => { const a = ACC.find(x => x.code === l.acc); if (a.type === 'revenue') months[m].revenue += l.cr - l.dr; if (a.type === 'expense') months[m].expenses += l.dr - l.cr; }); });
      const recv = D.orders.filter(o => o.status === 'completed' && !o.paid);
      return { from, to, income: inc, collected: r2(paidOrders.reduce((s, o) => s + +o.total, 0) + recs.reduce((s, r) => s + r.amount, 0)), by_method: Object.entries(by_method).map(([k, v]) => ({ name: METHOD[k], amount: r2(v) })),
        expenses: r2(exps.reduce((s, x) => s + x.amount, 0)), salaries: r2(sal), receivables: r2(recv.reduce((s, o) => s + +o.total, 0)), receivables_count: recv.length,
        months: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)).slice(-7).map(m => ({ month: m.month, revenue: r2(m.revenue), expenses: r2(m.expenses), net: r2(m.revenue - m.expenses) })) };
    }
    if (action === 'receivables' || action === 'aging') {
      const list = D.orders.filter(o => o.status === 'completed' && !o.paid).map(o => ({ ...X.orderJson(o), age: dayDiff(qd(o.completed_at), t), inv_no: 'INV-' + o.code.slice(3) })).sort((a, b) => b.age - a.age);
      if (action === 'receivables') return list;
      const B = [['0-30', 0, 30], ['31-60', 31, 60], ['61-90', 61, 90], ['أكثر من 90', 91, 1e9]];
      const custs = {}; list.forEach(o => { const c = custs[o.customer.id] = custs[o.customer.id] || { name: o.customer.name, phone: o.customer.phone, b: [0, 0, 0, 0], total: 0 }; const i = B.findIndex(x => o.age >= x[1] && o.age <= x[2]); c.b[i] += +o.total; c.total += +o.total; });
      return { buckets: B.map((x, i) => ({ name: x[0] + (i < 3 ? ' يوماً' : ' يوماً'), amount: r2(list.filter(o => o.age >= x[1] && o.age <= x[2]).reduce((s, o) => s + +o.total, 0)) })), customers: Object.values(custs).sort((a, b) => b.total - a.total), total: r2(list.reduce((s, o) => s + +o.total, 0)) };
    }
    if (action === 'receipts') {
      const { from, to } = range();
      const a = D.orders.filter(o => o.paid).map(o => ({ no: rvNo(o), date: qd(o.paid_at || o.completed_at), payer: X.userById(o.customer_id).full_name, desc: 'قيمة الطلب ' + o.code, amount: +o.total, method: o.payment_method, src: 'order', order_id: o.id }));
      const b = O.receipts.map(r => ({ no: r.no, date: r.date, payer: r.payer, desc: r.desc, amount: r.amount, method: r.method, src: 'manual' }));
      return a.concat(b).filter(r => (!from || r.date >= from) && r.date <= to).sort((x, y) => y.date.localeCompare(x.date) || y.no.localeCompare(x.no)).map(r => ({ ...r, method_name: METHOD[r.method] }));
    }
    if (action === 'receipt_add') {
      const date = isDate(p.date) ? p.date : t; guardDate(D, date);
      const amount = +p.amount; if (!(amount > 0)) err('اكتب مبلغاً صحيحاً'); const payer = clean(p.payer, 120); if (!payer) err('اكتب اسم الدافع');
      const r = { id: ++O.seq.rv, no: 'RV-' + date.slice(0, 4) + '-' + (5000 + O.seq.rv), date, payer, desc: clean(p.desc, 200) || 'دفعة', amount: r2(amount), method: METHOD[p.method] ? p.method : 'bank', acc: ['4300', '4100', '1200'].includes(p.acc) ? p.acc : '4300', created_at: new Date().toISOString() };
      O.receipts.push(r); flog(D, me, 'تسجيل سند قبض', r.no + ' · ' + r.amount + ' ر.ق'); return r;
    }
    if (action === 'expenses') { const { from, to } = range(); return O.expenses.filter(x => (!from || x.date >= from) && x.date <= to).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).map(x => ({ ...x, acc_name: accName(x.acc), method_name: METHOD[x.method] })); }
    if (action === 'expense_save') {
      const date = isDate(p.date) ? p.date : t; guardDate(D, date);
      if (!EXP_ACCS.includes(p.acc)) err('اختر بند المصروف'); const amount = +p.amount; if (!(amount > 0)) err('اكتب مبلغاً صحيحاً'); const desc = clean(p.desc, 200); if (!desc) err('اكتب وصف المصروف');
      let x = p.id ? O.expenses.find(e => e.id === +p.id) : null;
      if (x) { guardDate(D, x.date); Object.assign(x, { date, acc: p.acc, desc, amount: r2(amount), method: METHOD[p.method] ? p.method : 'cash', vendor: clean(p.vendor, 120) }); flog(D, me, 'تعديل مصروف', x.no); }
      else { x = { id: ++O.seq.exp, no: 'EX-' + date.slice(0, 4) + '-' + pad(O.seq.exp, 4), date, acc: p.acc, desc, amount: r2(amount), method: METHOD[p.method] ? p.method : 'cash', vendor: clean(p.vendor, 120), created_at: new Date().toISOString() }; O.expenses.push(x); flog(D, me, 'إضافة مصروف', x.no + ' · ' + x.amount + ' ر.ق'); }
      return x;
    }
    if (action === 'expense_delete') { const x = O.expenses.find(e => e.id === +p.id); if (!x) err('المصروف غير موجود'); guardDate(D, x.date); O.expenses = O.expenses.filter(e => e !== x); flog(D, me, 'حذف مصروف', x.no + ' · ' + x.amount + ' ر.ق'); return {}; }
    if (action === 'coa') { const b = balances(entries(D), null, t); return ACC.map(a => ({ ...a, type_name: TYPES[a.type], debit: r2(b[a.code].dr), credit: r2(b[a.code].cr), balance: net(a, b[a.code]) })); }
    if (action === 'journal') { const { from, to } = range(); return entries(D).filter(e => (!from || e.date >= from) && e.date <= to && (!p.src || e.src === p.src)).reverse().slice(0, +p.limit || 400); }
    if (action === 'journal_add') {
      const date = isDate(p.date) ? p.date : t; guardDate(D, date);
      const memo = clean(p.memo, 200); if (!memo) err('اكتب بيان القيد');
      const lines = (p.lines || []).map(l => ({ acc: String(l.acc), dr: r2(l.dr), cr: r2(l.cr) })).filter(l => ACC.some(a => a.code === l.acc) && (l.dr > 0 || l.cr > 0));
      if (lines.length < 2) err('القيد يحتاج إلى سطرين على الأقل');
      if (lines.some(l => l.dr > 0 && l.cr > 0)) err('كل سطر إما مدين أو دائن');
      const dr = r2(lines.reduce((s, l) => s + l.dr, 0)), cr = r2(lines.reduce((s, l) => s + l.cr, 0)); if (dr !== cr) err('القيد غير متوازن: المدين ' + dr + ' والدائن ' + cr);
      const j = { id: ++O.seq.jv, date, memo, lines, by: me.full_name, at: new Date().toISOString() }; O.journal.push(j); flog(D, me, 'قيد يدوي', 'JV-' + pad(j.id, 4) + ' · ' + dr + ' ر.ق'); return j;
    }
    if (action === 'fin_report') {
      const { from, to } = range();
      if (p.kind === 'pl') return income(D, from, to);
      const ents = entries(D);
      if (p.kind === 'tb') { const b = balances(ents, null, to); const rows = ACC.map(a => { const n = r2(b[a.code].dr - b[a.code].cr); return { code: a.code, name: a.name, type_name: TYPES[a.type], debit: n > 0 ? n : 0, credit: n < 0 ? -n : 0 }; }).filter(r => r.debit || r.credit);
        return { to, rows, total_debit: r2(rows.reduce((s, r) => s + r.debit, 0)), total_credit: r2(rows.reduce((s, r) => s + r.credit, 0)) }; }
      if (p.kind === 'bs') { const b = balances(ents, null, to); const sec = (ty) => ACC.filter(a => a.type === ty).map(a => ({ code: a.code, name: a.name, amount: net(a, b[a.code]) })).filter(x => x.amount);
        const earn = r2(ACC.filter(a => a.type === 'revenue').reduce((s, a) => s + net(a, b[a.code]), 0) - ACC.filter(a => a.type === 'expense').reduce((s, a) => s + net(a, b[a.code]), 0));
        const assets = sec('asset'), liab = sec('liability'), eq = sec('equity'); eq.push({ code: '', name: 'صافي الربح حتى تاريخه', amount: earn });
        const ta = r2(assets.reduce((s, x) => s + x.amount, 0)), tl = r2(liab.reduce((s, x) => s + x.amount, 0)), te = r2(eq.reduce((s, x) => s + x.amount, 0));
        return { to, assets, liabilities: liab, equity: eq, total_assets: ta, total_liabilities: tl, total_equity: te, balanced: Math.abs(ta - tl - te) < 0.01 }; }
      if (p.kind === 'cf') {
        const cash = ['1100', '1110'], cls = (acc) => /^(1200|4)/.test(acc) ? ['op', 'تحصيلات من العملاء والعقود'] : /^51/.test(acc) ? ['op', 'الرواتب والأجور'] : acc === '1300' ? ['op', 'مشتريات المخزون'] : /^5/.test(acc) ? ['op', 'المصروفات التشغيلية'] : acc === '1500' ? ['inv', 'شراء مركبات ومعدات'] : /^3/.test(acc) ? ['fin', 'رأس المال والتمويل'] : ['op', 'أخرى'];
        const bal = (d) => { const b = balances(ents, null, d); return r2(cash.reduce((s, c) => s + b[c].dr - b[c].cr, 0)); };
        const openB = from ? bal(addD(from, -1)) : 0; const lines = {};
        ents.filter(e => (!from || e.date >= from) && e.date <= to).forEach(e => { const c = e.lines.filter(l => cash.includes(l.acc)).reduce((s, l) => s + l.dr - l.cr, 0); if (!c) return; const other = e.lines.find(l => !cash.includes(l.acc)); if (!other) return; const [g, n] = cls(other.acc); const k = g + '|' + n; lines[k] = (lines[k] || 0) + c; });
        const grp = (g) => Object.entries(lines).filter(([k]) => k.startsWith(g + '|')).map(([k, v]) => ({ name: k.split('|')[1], amount: r2(v) })).sort((a, b) => b.amount - a.amount);
        const op = grp('op'), inv = grp('inv'), fin = grp('fin'), tot = (a) => r2(a.reduce((s, x) => s + x.amount, 0));
        return { from, to, opening: openB, operating: op, investing: inv, financing: fin, total_operating: tot(op), total_investing: tot(inv), total_financing: tot(fin), closing: bal(to) };
      }
      err('نوع التقرير غير معروف');
    }
    if (action === 'budget') {
      const start = O.opening_date, end = addD(addD(start, 0).slice(0, 4) * 1 + 1 + start.slice(4), -1);
      const frac = Math.min(1, Math.max(0, (dayDiff(start, t) + 1) / (dayDiff(start, end) + 1)));
      const inc = income(D, start, t), act = {}; inc.revenue.concat(inc.expenses).forEach(x => act[x.code] = x.amount);
      const rows = ACC.filter(a => ['revenue', 'expense'].includes(a.type)).map(a => { const bud = +(O.budget[a.code] || 0), exp = r2(bud * frac), ac = act[a.code] || 0; return { code: a.code, name: a.name, type: a.type, budget: bud, expected: exp, actual: ac, variance: r2(a.type === 'revenue' ? ac - exp : exp - ac), pct: exp ? Math.round(ac / exp * 100) : null }; });
      return { start, end, frac: Math.round(frac * 1000) / 10, rows };
    }
    if (action === 'budget_save') { Object.entries(p.budget || {}).forEach(([k, v]) => { if (ACC.some(a => a.code === k) && +v >= 0) O.budget[k] = +v; }); flog(D, me, 'تحديث الموازنة'); return {}; }
    if (action === 'period_close') {
      if (p.until === null || p.until === '') { const old = O.closed_until; O.closed_until = null; flog(D, me, 'إعادة فتح الفترات', 'كانت مقفلة حتى ' + old); return { closed_until: null }; }
      if (!isDate(p.until) || p.until >= t) err('اختر تاريخاً سابقاً لليوم');
      O.closed_until = p.until; flog(D, me, 'إقفال فترة', 'حتى ' + p.until.split('-').reverse().join('/')); return { closed_until: O.closed_until };
    }
    if (action === 'fin_log') return { closed_until: O.closed_until, log: O.flog.slice().reverse().slice(0, 100) };
    // ---- الموارد البشرية ----
    if (action === 'employees') return O.employees.map(e => empJson(D, e));
    if (action === 'employee_save') {
      const name = X.normName(p.name), basic = +p.basic; if (!(basic >= 1000)) err('الراتب الأساسي لا يقل عن الحد الأدنى للأجور (1,000 ر.ق)');
      const f = { name, job: clean(p.job, 80) || 'موظف', dept: clean(p.dept, 60) || 'العمليات', nationality: clean(p.nationality, 40) || '', phone: p.phone ? X.normPhone(p.phone) : null, basic, housing: +p.housing || 0, transport: +p.transport || 0,
        commission_pct: Math.min(30, Math.max(0, +p.commission_pct || 0)), hire_date: isDate(p.hire_date) ? p.hire_date : t, contract: clean(p.contract, 60) || 'محدد المدة (سنتان)', qid: clean(p.qid, 11) || '', qid_exp: isDate(p.qid_exp) ? p.qid_exp : null,
        passport_exp: isDate(p.passport_exp) ? p.passport_exp : null, health_exp: isDate(p.health_exp) ? p.health_exp : null, iban: (clean(p.iban, 34) || '').toUpperCase().replace(/\s/g, ''), active: p.active !== false };
      if (f.qid && !/^\d{11}$/.test(f.qid)) err('رقم البطاقة الشخصية القطرية من 11 رقماً');
      let e = p.id ? O.employees.find(x => x.id === +p.id) : null;
      if (e) { if (e.user_id) delete f.name; Object.assign(e, f); flog(D, me, 'تحديث ملف موظف', e.name); }
      else { e = { id: ++O.seq.emp, user_id: null, ...f }; O.employees.push(e); flog(D, me, 'إضافة موظف', e.name); }
      return empJson(D, e);
    }
    if (action === 'attendance') {
      if (p.ym) { const ym = p.ym; return O.employees.filter(e => e.active).map(e => { const rows = O.attendance.filter(a => a.emp_id === e.id && a.date.slice(0, 7) === ym);
        const hrs = rows.filter(a => a.out).reduce((s, a) => s + hoursOf(a), 0); return { emp_id: e.id, name: e.name, days: rows.length, late: rows.filter(a => a.in > '07:15').length, hours: Math.round(hrs * 10) / 10, overtime: Math.round(rows.filter(a => a.out).reduce((s, a) => s + Math.max(0, hoursOf(a) - 8), 0) * 10) / 10 }; }); }
      const d = isDate(p.date) ? p.date : t;
      return O.employees.filter(e => e.active).map(e => { const a = O.attendance.find(x => x.emp_id === e.id && x.date === d); const lv = O.leaves.find(l => l.emp_id === e.id && l.status === 'approved' && d >= l.from && d <= l.to);
        return { emp_id: e.id, name: e.name, job: e.job, in: a ? a.in : null, out: a ? a.out : null, hours: a && a.out ? Math.round(hoursOf(a) * 10) / 10 : null, status: lv ? 'leave' : a ? (a.in > '07:15' ? 'late' : 'present') : (new Date(d + 'T12:00:00Z').getUTCDay() === 5 ? 'off' : 'absent'), leave: lv ? LEAVE_T[lv.type] : null }; });
    }
    if (action === 'leaves') return O.leaves.filter(l => !p.status || l.status === p.status).sort((a, b) => (a.status !== 'pending') - (b.status !== 'pending') || b.from.localeCompare(a.from)).map(l => ({ ...l, type_name: LEAVE_T[l.type], name: (O.employees.find(e => e.id === l.emp_id) || {}).name }));
    if (action === 'leave_decide') { const l = O.leaves.find(x => x.id === +p.id); if (!l || l.status !== 'pending') err('الطلب غير متاح'); l.status = p.approve ? 'approved' : 'rejected'; l.decided_at = new Date().toISOString();
      const e = O.employees.find(x => x.id === l.emp_id); if (e && e.user_id) X.notify(e.user_id, p.approve ? 'تمت الموافقة على إجازتك' : 'تعذّرت الموافقة على طلب إجازتك', LEAVE_T[l.type] + ' · ' + l.from.split('-').reverse().join('/') + ' إلى ' + l.to.split('-').reverse().join('/'));
      if (e && e.user_id && p.approve && l.from <= t && l.to >= t) { const u = X.userById(e.user_id); if (u.role === 'technician') u.available = false; }
      flog(D, me, p.approve ? 'اعتماد إجازة' : 'رفض إجازة', e ? e.name : ''); return l; }
    if (action === 'leave_add') { const e = O.employees.find(x => x.id === +p.emp_id); if (!e) err('اختر الموظف'); return addLeave(D, e, p, err, clean, 'approved', me); }
    if (action === 'payroll') {
      const ym = /^\d{4}-\d{2}$/.test(p.ym || '') ? p.ym : t.slice(0, 7), run = O.payroll[ym];
      const lines = run ? run.lines : O.employees.filter(e => e.active && e.hire_date <= monthEnd(ym)).map(e => calcLine(D, e, ym));
      return { ym, status: run ? run.status : 'none', paid_date: run ? run.paid_date : null, lines, months: Object.keys(O.payroll).sort().reverse(), total_net: r2(lines.reduce((s, l) => s + l.net, 0)), total_gross: r2(lines.reduce((s, l) => s + l.gross, 0)) };
    }
    if (action === 'payroll_prepare') { const ym = p.ym; if (!/^\d{4}-\d{2}$/.test(ym)) err('اختر الشهر'); const run = O.payroll[ym]; if (run && run.status === 'paid') err('رواتب هذا الشهر مصروفة ومقفلة');
      O.payroll[ym] = { status: 'draft', lines: O.employees.filter(e => e.active && e.hire_date <= monthEnd(ym)).map(e => calcLine(D, e, ym, run && run.lines.find(l => l.emp_id === e.id))), prepared_at: new Date().toISOString(), paid_date: null };
      flog(D, me, 'إعداد مسير الرواتب', ym); return {}; }
    if (action === 'payroll_line') { const run = O.payroll[p.ym]; if (!run || run.status !== 'draft') err('أعدّ مسير الشهر أولاً'); const i = run.lines.findIndex(l => l.emp_id === +p.emp_id); if (i < 0) err('الموظف غير موجود في المسير');
      const e = O.employees.find(x => x.id === +p.emp_id); run.lines[i] = calcLine(D, e, p.ym, { bonus: Math.max(0, +p.bonus || 0), other_ded: Math.max(0, +p.other_ded || 0) }); return run.lines[i]; }
    if (action === 'payroll_pay') { const run = O.payroll[p.ym]; if (!run || run.status !== 'draft') err('أعدّ مسير الشهر أولاً'); guardDate(D, t);
      run.status = 'paid'; run.paid_date = t; O.employees.forEach(e => { const l = run.lines.find(x => x.emp_id === e.id); if (l && e.user_id) X.notify(e.user_id, 'صُرف راتب شهر ' + p.ym.slice(5) + '/' + p.ym.slice(0, 4), 'صافي الراتب ' + l.net.toLocaleString('en-US') + ' ر.ق · تفاصيل القسيمة في «دوامي وراتبي»'); });
      flog(D, me, 'صرف الرواتب', p.ym + ' · ' + r2(run.lines.reduce((s, l) => s + l.net, 0)) + ' ر.ق'); return {}; }
    if (action === 'evals') return O.evals.slice().sort((a, b) => b.at.localeCompare(a.at)).map(v => ({ ...v, name: (O.employees.find(e => e.id === v.emp_id) || {}).name, avg: Math.round(Object.values(v.scores).reduce((s, x) => s + x, 0) / 5 * 10) / 10 }));
    if (action === 'eval_save') { const e = O.employees.find(x => x.id === +p.emp_id); if (!e) err('اختر الموظف'); const sc = {}; ['quality', 'punctuality', 'customers', 'teamwork', 'safety'].forEach(k => { const v = +((p.scores || {})[k]); if (!(v >= 1 && v <= 5)) err('أكمل درجات التقييم من 1 إلى 5'); sc[k] = v; });
      const v = { id: ++O.seq.ev, emp_id: e.id, period: clean(p.period, 20) || t.slice(0, 7), scores: sc, note: clean(p.note, 500), at: new Date().toISOString() }; O.evals.push(v); flog(D, me, 'تقييم أداء', e.name); if (e.user_id) X.notify(e.user_id, 'أُضيف تقييم أداء جديد لك', 'الفترة ' + v.period); return v; }
    if (action === 'workload') { const wk = addD(t, 7), ym = t.slice(0, 7);
      return D.users.filter(u => u.role === 'technician' && u.active).map(u => { const mine = D.orders.filter(o => o.technician_id === u.id), done = mine.filter(o => o.status === 'completed' && qd(o.completed_at).slice(0, 7) === ym);
        return { id: u.id, name: u.full_name, available: u.available, specialties: u.specialties.map(c => D.categories.find(x => x.code === c).name), open: mine.filter(o => ['assigned', 'on_way', 'in_progress'].includes(o.status)).length,
          week: mine.filter(o => ['assigned', 'on_way', 'in_progress'].includes(o.status) && o.pref_date <= wk).length, done_month: done.length, revenue_month: r2(done.reduce((s, o) => s + +o.total, 0)), rating: X.techRating(u.id) }; }); }
    // ---- المخزون ----
    if (action === 'inventory') return { items: O.items.map(i => ({ ...i, qty: stockQty(O, i.id), value: r2(stockQty(O, i.id) * i.cost), low: stockQty(O, i.id) <= i.min })), moves: O.moves.slice().sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id).slice(0, 80).map(m => ({ ...m, item: (O.items.find(i => i.id === m.item_id) || {}).name })) };
    if (action === 'item_save') { const name = clean(p.name, 120); if (!name) err('اكتب اسم الصنف'); const f = { name, sku: (clean(p.sku, 20) || '').toUpperCase(), unit: clean(p.unit, 20) || 'قطعة', min: Math.max(0, +p.min || 0), cost: Math.max(0, +p.cost || 0), active: p.active !== false };
      let i = p.id ? O.items.find(x => x.id === +p.id) : null; if (i) Object.assign(i, f); else { i = { id: ++O.seq.item, ...f }; O.items.push(i); } flog(D, me, 'حفظ صنف مخزون', i.name); return i; }
    if (action === 'stock_move') { const i = O.items.find(x => x.id === +p.item_id); if (!i) err('اختر الصنف'); const q = +p.qty; if (!(q > 0)) err('اكتب الكمية'); const date = isDate(p.date) ? p.date : t; guardDate(D, date);
      if (p.type === 'out' && q > stockQty(O, i.id)) err('الكمية المطلوبة أكبر من الرصيد المتاح (' + stockQty(O, i.id) + ')');
      if (p.type === 'in' && +p.cost > 0) i.cost = +p.cost;
      const m = { id: ++O.seq.mv, item_id: i.id, date, type: p.type === 'out' ? 'out' : 'in', qty: q, cost: i.cost, ref: clean(p.ref, 40) || (p.type === 'out' ? 'صرف' : 'شراء'), note: clean(p.note, 200) }; O.moves.push(m);
      flog(D, me, m.type === 'in' ? 'إضافة مخزون' : 'صرف مخزون', i.name + ' · ' + q + ' ' + i.unit); return m; }
    // ---- الإعدادات ----
    if (action === 'company_save') { const c = O.company; c.name = clean(p.name, 120) || c.name; c.legal = clean(p.legal, 120) || ''; c.cr = (clean(p.cr, 20) || '').replace(/\D/g, ''); c.tax_no = (clean(p.tax_no, 20) || '').replace(/\D/g, ''); c.address = clean(p.address, 200) || c.address;
      c.phone = p.phone ? X.normPhone(p.phone) : c.phone; c.email = (clean(p.email, 120) || c.email).toLowerCase(); c.iban = (clean(p.iban, 34) || '').toUpperCase().replace(/\s/g, ''); c.invoice_note = clean(p.invoice_note, 300) || ''; flog(D, me, 'تحديث بيانات المنشأة'); return c; }
    if (action === 'theme_save') { const ok = (v) => /^#[0-9a-f]{6}$/i.test(v || ''); if (p.reset) O.theme = { primary: '#16326f', accent: '#d9a83a' }; else { if (!ok(p.primary) || !ok(p.accent)) err('اختر لوناً صحيحاً'); O.theme = { primary: p.primary.toLowerCase(), accent: p.accent.toLowerCase() }; } flog(D, me, 'تغيير ألوان التطبيق'); return O.theme; }
    if (action === 'roles') return { modules: MODULES, roles: O.roles };
    if (action === 'roles_save') { (p.roles || []).forEach(r => { const x = O.roles.find(y => y.name === r.name); if (x && x.name !== 'مدير عام') MODULES.forEach(m => x.perms[m] = !!(r.perms || {})[m]); }); flog(D, me, 'تحديث الأدوار والصلاحيات'); return { modules: MODULES, roles: O.roles }; }
    if (action === 'backup') { const c = JSON.parse(JSON.stringify(D)); c.sessions = {}; return { app: 'baytak', version: 3, at: new Date().toISOString(), data: c }; }
    if (action === 'restore') { const d = p.data && p.data.data; if (!p.data || p.data.app !== 'baytak' || !d || !Array.isArray(d.users) || !d.office) err('الملف ليس نسخة احتياطية صالحة من بيتك وعزبتك'); d.sessions = D.sessions; X.replace(d); return { ok: true }; }
    if (action === 'reviews_all') return D.orders.filter(o => o.rating).sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at))).map(o => ({ id: o.id, code: o.code, customer: X.userById(o.customer_id).full_name, rating: o.rating, review: o.review, consent: !!o.review_consent, published: !!o.review_published, at: o.completed_at, cat: D.categories.find(x => x.code === o.cat).name, tech: o.technician_id ? X.userById(o.technician_id).full_name : null }));
    if (action === 'review_publish') { const o = D.orders.find(x => x.id === +p.id); if (!o || !o.review) err('لا يوجد تعليق لنشره'); if (p.published && !o.review_consent) err('لا يُنشر التقييم إلا بموافقة العميل'); o.review_published = !!p.published; flog(D, me, p.published ? 'نشر تقييم في التطبيق' : 'إخفاء تقييم', o.code); return {}; }
    return undefined;
  }
  const hoursOf = (a) => { const [h1, m1] = a.in.split(':').map(Number), [h2, m2] = a.out.split(':').map(Number); return Math.max(0, (h2 * 60 + m2 - h1 * 60 - m1) / 60); };
  const stockQty = (O, id) => O.moves.filter(m => m.item_id === id).reduce((s, m) => s + (m.type === 'in' ? m.qty : -m.qty), 0);
  function addLeave(D, e, p, err, clean, status, me) {
    const O = D.office; if (!LEAVE_T[p.type]) err('اختر نوع الإجازة'); if (!isDate(p.from) || !isDate(p.to) || p.to < p.from) err('حدّد تاريخ البداية والنهاية بشكل صحيح');
    const days = dayDiff(p.from, p.to) + 1; if (days > 60) err('مدة الإجازة طويلة، راجع التواريخ');
    if (p.type === 'annual' && days > leaveBal(D, e)) err('رصيد الإجازة السنوية غير كافٍ (المتاح ' + leaveBal(D, e) + ' يوماً)');
    if (O.leaves.some(l => l.emp_id === e.id && l.status !== 'rejected' && !(p.to < l.from || p.from > l.to))) err('يوجد طلب إجازة آخر في الفترة نفسها');
    const l = { id: ++O.seq.lv, emp_id: e.id, type: p.type, from: p.from, to: p.to, days, reason: clean(p.reason, 300), status, created_at: new Date().toISOString(), decided_at: status === 'approved' ? new Date().toISOString() : null }; O.leaves.push(l);
    if (status === 'pending') D.users.filter(u => u.role === 'admin' && u.active).forEach(u => D.notifications.push({ id: ++D.seq.notif, user_id: u.id, title: 'طلب إجازة جديد من ' + e.name, body: LEAVE_T[l.type] + ' · ' + days + ' أيام', order_id: null, read: false, at: new Date().toISOString() }));
    else flog(D, me, 'تسجيل إجازة', e.name + ' · ' + days + ' أيام');
    return l;
  }
  // قانون العمل القطري: 3 أسابيع سنوياً لمن خدمته أقل من 5 سنوات، و4 أسابيع بعدها
  const leaveEnt = (e) => dayDiff(e.hire_date, today()) >= 5 * 365 ? 28 : 21;
  const leaveBal = (D, e) => { const y = today().slice(0, 4); return leaveEnt(e) - D.office.leaves.filter(l => l.emp_id === e.id && l.type === 'annual' && l.status !== 'rejected' && l.from.slice(0, 4) === y).reduce((s, l) => s + l.days, 0); };
  function empJson(D, e) {
    const t = today(), yrs = dayDiff(e.hire_date, t) / 365;
    // مكافأة نهاية الخدمة: لا تقل عن 3 أسابيع من الأجر الأساسي عن كل سنة خدمة بعد إتمام سنة
    const eos = yrs >= 1 ? Math.round(e.basic / 30 * 21 * yrs) : 0;
    const alerts = [['qid_exp', 'البطاقة الشخصية'], ['passport_exp', 'جواز السفر'], ['health_exp', 'البطاقة الصحية']].filter(([k]) => e[k] && dayDiff(t, e[k]) <= 30).map(([k, n]) => ({ doc: n, date: e[k], days: dayDiff(t, e[k]) }));
    return { ...e, total: e.basic + e.housing + e.transport, service_years: Math.round(yrs * 10) / 10, eos, leave_entitlement: leaveEnt(e), leave_balance: leaveBal(D, e), alerts, linked: !!e.user_id };
  }

  window.BTK_DEMO.ext = {
    seed,
    meta: (D) => D.office ? { theme: D.office.theme, company: { name: D.office.company.name, phone: D.office.company.phone, email: D.office.company.email }, office: true } : {},
    handle: (a, p, X) => handle(a, p, X),
    guardDate
  };
})();
