// «بيتك وعزبتك» · الإدارة المكتبية: المالية والحسابات والموارد البشرية والمخزون والإعدادات،
// وواجهات «فواتيري» للعميل و«دوامي وإجازاتي وراتبي» للفريق.
(() => {
  'use strict';
  const B = window.BTK; if (!B) return;
  const { V, S, CFG, api, layout, sheet, toast, F, esc, go, render, admNav, needAdmin, csvDownload, formData, submitting, phoneField, loadMeta, applyTheme, errBox, todayQA, addDays, stars, bars, ABORT, $, $$ } = B;
  const IC = window.ICON;
  const M = (n) => F.money(n);
  const num = (n) => Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
  const ymLabel = (ym) => ym ? ym.slice(5) + '/' + ym.slice(0, 4) : '—';
  const METHOD = { cash: 'نقداً', card: 'بطاقة', bank: 'تحويل بنكي' };
  const EXP = [['5200', 'قطع الغيار والمواد المستهلكة'], ['5300', 'الإيجار'], ['5400', 'الوقود والمواصلات'], ['5500', 'الكهرباء والماء والاتصالات'], ['5600', 'التسويق والإعلان'], ['5700', 'الرسوم الحكومية'], ['5800', 'صيانة المركبات والمعدات'], ['5900', 'مصروفات أخرى']];
  const LEAVE_T = { annual: 'سنوية', sick: 'مرضية', emergency: 'طارئة', unpaid: 'بدون راتب' };
  const LST = { pending: ['بانتظار الاعتماد', 'new'], approved: ['معتمدة', 'completed'], rejected: ['مرفوضة', 'cancelled'] };
  const SCORES = [['quality', 'جودة العمل'], ['punctuality', 'الالتزام بالمواعيد'], ['customers', 'رضا العملاء'], ['teamwork', 'التعاون'], ['safety', 'السلامة المهنية']];
  const empty = (t, i = 'orders') => `<div class="empty">${IC(i)}<p>${t}</p></div>`;
  const printHead = (t) => `<div class="print-only print-head"><b>${esc((S.meta.company || {}).name || 'بيتك وعزبتك')}</b><span>${t}</span><span>${F.dt(new Date().toISOString())}</span></div>`;

  // فترات التقارير كما في بصيرة
  const PERIODS = [['m', 'هذا الشهر'], ['pm', 'الشهر الماضي'], ['q', 'آخر 3 أشهر'], ['y', 'هذه السنة'], ['all', 'كل الفترات']];
  const periodRange = (k) => { const t = todayQA(), ym = t.slice(0, 7);
    if (k === 'pm') { const d = new Date(ym + '-01T12:00:00Z'); d.setUTCDate(0); const e = d.toISOString().slice(0, 10); return { from: e.slice(0, 8) + '01', to: e }; }
    if (k === 'q') { const d = new Date(ym + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - 2); return { from: d.toISOString().slice(0, 10), to: t }; }
    if (k === 'y') return { from: t.slice(0, 4) + '-01-01', to: t };
    if (k === 'all') return { from: '', to: t };
    return { from: ym + '-01', to: t }; };
  const periodSel = (k) => `<select id="per" aria-label="الفترة">${PERIODS.map(([v, t]) => `<option value="${v}" ${k === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  const bindPeriod = (base) => { const s = $('#per'); if (s) s.onchange = () => go(base + '?p=' + s.value); };

  // صفحة إدارة موحدة
  async function page(cur, title, load, draw) {
    if (!needAdmin()) return;
    layout(admNav(cur) + '<div class="loader"><i></i></div>', { title });
    let d; try { d = await load(); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = admNav(cur) + errBox(e); return; }
    $('#main').innerHTML = admNav(cur) + printHead(title) + draw(d);
    return d;
  }
  const reload = () => render();

  // =============== لوحة التحكم: ملخص مكتبي ===============
  const baseHome = V.admin_home;
  V.admin_home = async (r) => {
    await baseHome(r);
    if (!S.meta.office || !location.hash.match(/^#\/admin\/?$/)) return;
    let o; try { o = await api('office_overview', {}, { quiet: true }); } catch (e) { return; }
    const main = $('#main'); if (!main || $('.office-sum')) return;
    const al = [];
    if (o.pending_leaves) al.push(['#/admin/leave', `${o.pending_leaves} طلب إجازة بانتظار الاعتماد`, 'warn']);
    o.docs.forEach(d => al.push(['#/admin/hrf', `${d.doc} للموظف ${d.emp} ${d.days < 0 ? 'منتهية منذ ' + -d.days + ' يوماً' : 'تنتهي خلال ' + d.days + ' يوماً'}`, d.days < 0 ? 'danger' : 'warn']));
    o.low_stock.forEach(i => al.push(['#/admin/inv', `مخزون منخفض: ${i.name} (${i.qty} ${i.unit})`, 'warn']));
    if (o.payroll_due) al.push(['#/admin/sal', `رواتب شهر ${ymLabel(o.ym)} لم تُصرف بعد`, 'warn']);
    const html = `<div class="card office-sum"><div class="row"><h3 class="grow" style="margin:0">${IC('chart')} الملخص المالي والإداري</h3><a class="btn sm ghost no-print" href="#/admin/frep">التقارير المالية</a></div>
      <div class="kpis" style="margin:12px 0 0"><div class="kpi gold"><span>إيرادات الشهر</span><b>${M(o.revenue_month)}</b></div><div class="kpi"><span>مصروفات الشهر</span><b>${M(o.expenses_month)}</b></div>
      <div class="kpi"><span>صافي ربح الشهر</span><b style="color:${o.net_month >= 0 ? 'var(--ok)' : 'var(--danger)'}">${M(o.net_month)}</b></div><div class="kpi"><span>مستحقات على العملاء</span><b>${M(o.receivables)}</b></div>
      <div class="kpi"><span>رصيد البنك</span><b>${M(o.bank)}</b></div><div class="kpi"><span>الصندوق</span><b>${M(o.cash)}</b></div><div class="kpi"><span>الحضور اليوم</span><b>${o.present} / ${o.staff}</b></div><div class="kpi"><span>الفترات المقفلة</span><b class="small">${o.closed_until ? 'حتى ' + F.date(o.closed_until) : 'لا يوجد'}</b></div></div>
      ${al.length ? `<div class="list" style="margin-top:10px">${al.map(([h, t, k]) => `<a class="item al-${k}" href="${h}">${IC(k === 'danger' ? 'shield' : 'bell', 'big')}<div class="body"><div class="t">${esc(t)}</div></div>${IC('chevron')}</a>`).join('')}</div>` : ''}</div>`;
    const anchor = $('.alerts', main); if (anchor) anchor.insertAdjacentHTML('afterend', html); else main.insertAdjacentHTML('beforeend', html);
  };

  // =============== تقييمات العملاء ===============
  V.adm_reviews = async () => {
    let list = await page('#/admin/reviews', 'تقييمات العملاء', () => api('reviews_all'), (l) => `<div class="notice blue">لا يُنشر التعليق في التطبيق إلا بعد موافقة العميل عند التقييم، ثم اعتماد الإدارة بزر «انشر في التطبيق».</div>
      <div class="kpis"><div class="kpi gold"><span>متوسط التقييم</span><b>${l.length ? (l.reduce((a, x) => a + x.rating, 0) / l.length).toFixed(1) : '—'}</b></div><div class="kpi"><span>التقييمات</span><b>${l.length}</b></div><div class="kpi"><span>منشورة</span><b>${l.filter(x => x.published).length}</b></div><div class="kpi"><span>منخفضة (2 فأقل)</span><b>${l.filter(x => x.rating <= 2).length}</b></div></div>
      ${l.length ? `<div class="list">${l.map(x => `<div class="card"><div class="row"><b class="grow">${esc(x.customer)} · ${esc(x.cat)}</b>${stars(x.rating)}</div><div class="small muted">${esc(x.code)} · ${F.date(x.at)}${x.tech ? ' · الفني ' + esc(x.tech) : ''}</div>
        ${x.review ? `<p style="margin:8px 0">«${esc(x.review)}»</p>` : '<p class="muted small" style="margin:8px 0">تقييم بالنجوم دون تعليق.</p>'}
        <div class="row">${x.review ? (x.published ? `<span class="pill completed">منشور في التطبيق</span><button class="btn sm ghost" data-pub="${x.id}" data-v="0">إخفاء</button>` : x.consent ? `<button class="btn sm gold" data-pub="${x.id}" data-v="1">انشر في التطبيق</button>` : '<span class="pill cancelled">لم يوافق العميل على النشر</span>') : ''}
        <a class="btn sm ghost" href="#/order/${x.id}">الطلب</a></div></div>`).join('')}</div>` : empty('لا توجد تقييمات بعد.', 'star')}`);
    if (!list) return;
    $('#main').onclick = async (e) => { const b = e.target.closest('[data-pub]'); if (!b) return; try { await api('review_publish', { id: +b.dataset.pub, published: b.dataset.v === '1' }); toast(b.dataset.v === '1' ? 'نُشر التقييم في الصفحة الرئيسية' : 'أُخفي التقييم'); reload(); } catch (er) { toast(er.message, true); } };
  };

  // =============== المالية ===============
  V.adm_fin = async (r) => {
    const k = r.q.get('p') || 'm', pr = periodRange(k);
    const d = await page('#/admin/fin', 'المستحقات والتحصيل', () => Promise.all([api('fin_overview', pr), api('receivables')]), ([o, rv]) => `
      <div class="toolbar no-print">${periodSel(k)}<button class="btn gold" data-rcpt>${IC('plus')} تسجيل دفعة</button><button class="btn ghost" data-exp>${IC('plus')} إضافة مصروف</button></div>
      <div class="kpis"><div class="kpi gold"><span>الإيرادات</span><b>${M(o.income.total_revenue)}</b></div><div class="kpi"><span>المحصَّل</span><b>${M(o.collected)}</b></div><div class="kpi"><span>المصروفات</span><b>${M(o.expenses)}</b></div><div class="kpi"><span>الرواتب المصروفة</span><b>${M(o.salaries)}</b></div>
        <div class="kpi"><span>صافي الربح</span><b style="color:${o.income.net >= 0 ? 'var(--ok)' : 'var(--danger)'}">${M(o.income.net)}</b></div><div class="kpi"><span>هامش الربح</span><b>${o.income.margin}%</b></div><div class="kpi"><span>مستحقات قائمة</span><b style="color:${o.receivables ? 'var(--warn)' : ''}">${M(o.receivables)}</b></div><div class="kpi"><span>فواتير غير محصلة</span><b>${o.receivables_count}</b></div></div>
      <div class="grid2"><div class="card"><h3>التحصيل حسب طريقة الدفع</h3>${o.by_method.length ? bars(o.by_method, 'amount', M, true) : '<p class="muted">لا يوجد تحصيل في الفترة.</p>'}</div>
        <div class="card"><h3>الإيراد والمصروف شهرياً</h3>${bars(o.months.map(m => ({ name: ymLabel(m.month), v: m.revenue })), 'v', M, true)}<hr class="sep">${bars(o.months.map(m => ({ name: ymLabel(m.month), v: m.expenses })), 'v', M)}</div></div>
      <div class="card"><div class="row"><h3 class="grow">المستحقات على العملاء</h3><a class="btn sm ghost" href="#/admin/aging">أعمار الديون</a></div>
        ${rv.length ? `<div class="tbl-wrap flat"><table class="tbl"><thead><tr><th>الفاتورة</th><th>العميل</th><th>الخدمة</th><th>تاريخ الإنجاز</th><th>العمر</th><th>المبلغ</th><th></th></tr></thead><tbody>${rv.map(o2 => `<tr><td><b>${esc(o2.inv_no)}</b><div class="small muted">${esc(o2.code)}</div></td><td>${esc(o2.customer.name)}<div class="small">${F.phoneHtml(o2.customer.phone)}</div></td><td>${esc(o2.cat_name)}</td><td>${F.date(o2.completed_at)}</td><td><span class="pill ${o2.age > 60 ? 'cancelled' : o2.age > 30 ? 'gold' : 'new'}">${o2.age} يوماً</span></td><td class="money">${M(o2.total)}</td>
          <td class="row" style="flex-wrap:nowrap"><button class="btn sm ok" data-collect="${o2.id}">تحصيل</button><a class="btn sm ghost" href="https://wa.me/${o2.customer.phone.replace(/\D/g, '')}?text=${encodeURIComponent('السلام عليكم ' + o2.customer.name + '، نذكّركم بفاتورة ' + o2.inv_no + ' بمبلغ ' + o2.total + ' ر.ق لخدمة ' + o2.cat_name + '. شكراً لثقتكم ببيتك وعزبتك.')}" target="_blank" rel="noopener">تذكير</a></td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">لا توجد مستحقات، جميع الفواتير محصّلة.</p>'}</div>`);
    if (!d) return; bindPeriod('#/admin/fin'); const rv = d[1];
    $('#main').onclick = (e) => { const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-rcpt')) receiptForm(); if (b.hasAttribute('data-exp')) expenseForm();
      if (b.dataset.collect) { const o = rv.find(x => x.id === +b.dataset.collect);
        sheet('تحصيل ' + esc(o.inv_no), `<form id="cf"><p>العميل: <b>${esc(o.customer.name)}</b> · المبلغ <b>${M(o.total)}</b></p><div class="field"><label for="cf-m">طريقة الدفع</label><select id="cf-m" name="method">${Object.entries(METHOD).map(([k2, v]) => `<option value="${k2}" ${o.payment_method === k2 ? 'selected' : ''}>${v}</option>`).join('')}</select></div><button class="btn ok block">تأكيد التحصيل وإصدار سند القبض</button></form>`,
          (bg, close) => { const f = $('#cf', bg); f.onsubmit = (ev) => { ev.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api('order_mark_paid', { id: o.id, method: f.method.value }); close(); toast('تم التحصيل وإصدار سند القبض وقيده آلياً'); reload(); }); }; }); } };
  };
  function receiptForm() {
    sheet('تسجيل دفعة (سند قبض)', `<form id="rf"><div class="field"><label for="rf-p">الدافع</label><input id="rf-p" name="payer" type="text" maxlength="120" required placeholder="اسم العميل أو الجهة"></div>
      <div class="grid2"><div class="field"><label for="rf-a">المبلغ (ر.ق)</label><input id="rf-a" name="amount" type="number" min="1" step="0.01" inputmode="decimal" required></div><div class="field"><label for="rf-d">التاريخ</label><input id="rf-d" name="date" type="date" value="${todayQA()}" required></div></div>
      <div class="grid2"><div class="field"><label for="rf-m">طريقة الدفع</label><select id="rf-m" name="method">${Object.entries(METHOD).map(([k, v]) => `<option value="${k}" ${k === 'bank' ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div class="field"><label for="rf-c">الحساب</label><select id="rf-c" name="acc"><option value="4300">إيرادات العقود والباقات</option><option value="4100">إيرادات خدمات الصيانة</option></select></div></div>
      <div class="field"><label for="rf-s">البيان</label><input id="rf-s" name="desc" type="text" maxlength="200" placeholder="مثال: عقد صيانة شهري"></div><button class="btn gold block">حفظ وإصدار السند</button></form>`,
      (bg, close) => { const f = $('#rf', bg); f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => { const x = await api('receipt_add', formData(f)); close(); toast('صدر سند القبض ' + x.no); reload(); }); }; });
  }
  function expenseForm(x) {
    sheet(x ? 'تعديل مصروف ' + esc(x.no) : 'إضافة مصروف', `<form id="xf"><div class="field"><label for="xf-c">البند</label><select id="xf-c" name="acc">${EXP.map(([k, v]) => `<option value="${k}" ${x && x.acc === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
      <div class="field"><label for="xf-s">الوصف</label><input id="xf-s" name="desc" type="text" maxlength="200" value="${esc(x?.desc)}" required></div>
      <div class="grid2"><div class="field"><label for="xf-a">المبلغ (ر.ق)</label><input id="xf-a" name="amount" type="number" min="1" step="0.01" inputmode="decimal" value="${x ? x.amount : ''}" required></div><div class="field"><label for="xf-d">التاريخ</label><input id="xf-d" name="date" type="date" value="${x ? x.date : todayQA()}" required></div></div>
      <div class="grid2"><div class="field"><label for="xf-m">طريقة الدفع</label><select id="xf-m" name="method">${Object.entries(METHOD).map(([k, v]) => `<option value="${k}" ${(x ? x.method : 'cash') === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div class="field"><label for="xf-v">المورد (اختياري)</label><input id="xf-v" name="vendor" type="text" maxlength="120" value="${esc(x?.vendor)}"></div></div>
      <button class="btn gold block">حفظ المصروف</button></form>`,
      (bg, close) => { const f = $('#xf', bg); f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => { const d = formData(f); if (x) d.id = x.id; await api('expense_save', d); close(); toast('تم حفظ المصروف وقيده آلياً'); reload(); }); }; });
  }

  V.adm_pays = async (r) => {
    const k = r.q.get('p') || 'm';
    const l = await page('#/admin/pays', 'سندات القبض', () => api('receipts', periodRange(k)), (l) => `<div class="toolbar no-print">${periodSel(k)}<button class="btn gold" data-rcpt>${IC('plus')} تسجيل دفعة</button><button class="btn ghost" data-csv>${IC('download')} تصدير Excel</button></div>
      <div class="kpis"><div class="kpi gold"><span>إجمالي المقبوضات</span><b>${M(l.reduce((a, x) => a + x.amount, 0))}</b></div>${Object.entries(METHOD).map(([k2, v]) => `<div class="kpi"><span>${v}</span><b>${M(l.filter(x => x.method === k2).reduce((a, x) => a + x.amount, 0))}</b></div>`).join('')}</div>
      ${l.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>رقم السند</th><th>التاريخ</th><th>الدافع</th><th>البيان</th><th>الطريقة</th><th>المبلغ</th></tr></thead><tbody>${l.map(x => `<tr><td><b>${esc(x.no)}</b></td><td>${F.date(x.date)}</td><td>${esc(x.payer)}</td><td>${x.order_id ? `<a href="#/order/${x.order_id}">${esc(x.desc)}</a>` : esc(x.desc)}</td><td>${esc(x.method_name)}</td><td class="money">${M(x.amount)}</td></tr>`).join('')}</tbody></table></div>` : empty('لا توجد سندات قبض في هذه الفترة.')}`);
    if (!l) return; bindPeriod('#/admin/pays');
    $('#main').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-rcpt')) receiptForm();
      if (b.hasAttribute('data-csv')) csvDownload(`baytak-receipts-${todayQA()}.csv`, ['رقم السند', 'التاريخ', 'الدافع', 'البيان', 'طريقة الدفع', 'المبلغ'], l.map(x => [x.no, F.date(x.date), x.payer, x.desc, x.method_name, x.amount])); };
  };

  V.adm_exps = async (r) => {
    const k = r.q.get('p') || 'm';
    const l = await page('#/admin/exps', 'المصروفات', () => api('expenses', periodRange(k)), (l) => { const by = EXP.map(([c, n]) => ({ name: n, v: l.filter(x => x.acc === c).reduce((a, x) => a + x.amount, 0) })).filter(x => x.v);
      return `<div class="toolbar no-print">${periodSel(k)}<button class="btn gold" data-exp>${IC('plus')} إضافة مصروف</button><button class="btn ghost" data-csv>${IC('download')} تصدير Excel</button><button class="btn ghost" data-print>${IC('print')} طباعة</button></div>
      <div class="grid2"><div class="card"><h3>المصروفات حسب البند</h3>${by.length ? bars(by, 'v', M) : '<p class="muted">لا توجد مصروفات.</p>'}<p class="small muted" style="margin-top:10px">الإجمالي ${M(l.reduce((a, x) => a + x.amount, 0))} · ${l.length} مصروف · الرواتب تُقيد آلياً من مسير الرواتب.</p></div>
      <div class="card"><h3>حسب طريقة الدفع</h3>${bars(Object.entries(METHOD).map(([c, n]) => ({ name: n, v: l.filter(x => x.method === c).reduce((a, x) => a + x.amount, 0) })), 'v', M)}</div></div>
      ${l.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الرقم</th><th>التاريخ</th><th>البند</th><th>الوصف</th><th>المورد</th><th>الطريقة</th><th>المبلغ</th><th class="no-print"></th></tr></thead><tbody>${l.map(x => `<tr><td><b>${esc(x.no)}</b></td><td>${F.date(x.date)}</td><td>${esc(x.acc_name)}</td><td>${esc(x.desc)}</td><td>${esc(x.vendor || '—')}</td><td>${esc(x.method_name)}</td><td class="money">${M(x.amount)}</td><td class="row no-print" style="flex-wrap:nowrap"><button class="btn sm ghost" data-edit="${x.id}">تعديل</button><button class="btn sm danger" data-del="${x.id}">حذف</button></td></tr>`).join('')}</tbody></table></div>` : empty('لا توجد مصروفات في هذه الفترة.')}`; });
    if (!l) return; bindPeriod('#/admin/exps');
    $('#main').onclick = async (e) => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-exp')) expenseForm(); if (b.hasAttribute('data-print')) window.print();
      if (b.dataset.edit) expenseForm(l.find(x => x.id === +b.dataset.edit));
      if (b.dataset.del && confirm('حذف هذا المصروف وقيده؟')) { try { await api('expense_delete', { id: +b.dataset.del }); toast('حُذف المصروف'); reload(); } catch (er) { toast(er.message, true); } }
      if (b.hasAttribute('data-csv')) csvDownload(`baytak-expenses-${todayQA()}.csv`, ['الرقم', 'التاريخ', 'البند', 'الوصف', 'المورد', 'طريقة الدفع', 'المبلغ'], l.map(x => [x.no, F.date(x.date), x.acc_name, x.desc, x.vendor || '', x.method_name, x.amount])); };
  };

  V.adm_frep = async (r) => {
    const k = r.q.get('p') || 'm';
    const o = await page('#/admin/frep', 'التقارير المالية', () => api('fin_overview', periodRange(k)), (o) => `<div class="toolbar no-print">${periodSel(k)}<button class="btn ghost" data-print>${IC('print')} طباعة</button><button class="btn ghost" data-csv>${IC('download')} تصدير Excel</button></div>
      <div class="card"><h3>الملخص الشهري</h3><div class="tbl-wrap flat"><table class="tbl" style="min-width:520px"><thead><tr><th>الشهر</th><th>الإيرادات</th><th>المصروفات (شاملة الرواتب)</th><th>صافي الربح</th><th>الهامش</th></tr></thead><tbody>
        ${o.months.map(m => `<tr><td>${ymLabel(m.month)}</td><td class="money">${M(m.revenue)}</td><td class="money">${M(m.expenses)}</td><td class="money" style="color:${m.net >= 0 ? 'var(--ok)' : 'var(--danger)'}">${M(m.net)}</td><td>${m.revenue ? Math.round(m.net / m.revenue * 100) : 0}%</td></tr>`).join('')}</tbody></table></div></div>
      <div class="grid2"><div class="card"><h3>الإيراد حسب الخدمة</h3>${o.income.by_cat.length ? bars(o.income.by_cat, 'amount', M, true) : '<p class="muted">لا توجد طلبات مكتملة في الفترة.</p>'}<p class="small muted">إيرادات العقود والباقات: ${M((o.income.revenue.find(x => x.code === '4300') || {}).amount)}</p></div>
        <div class="card"><h3>التحصيل حسب طريقة الدفع</h3>${o.by_method.length ? bars(o.by_method, 'amount', M) : '<p class="muted">لا يوجد تحصيل.</p>'}<p class="small muted">إجمالي المحصَّل ${M(o.collected)}</p></div></div>
      <div class="card"><h3>تقارير الحسابات</h3><div class="links">${[['#/admin/pl', 'قائمة الدخل'], ['#/admin/tb', 'ميزان المراجعة'], ['#/admin/bs', 'المركز المالي'], ['#/admin/cf', 'التدفقات النقدية'], ['#/admin/aging', 'أعمار الديون'], ['#/admin/bud', 'الموازنة مقابل الفعلي']].map(([h, t]) => `<a class="btn ghost" href="${h}">${t}</a>`).join('')}</div></div>`);
    if (!o) return; bindPeriod('#/admin/frep');
    $('#main').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (b.hasAttribute('data-print')) window.print();
      if (b.hasAttribute('data-csv')) csvDownload(`baytak-monthly-${todayQA()}.csv`, ['الشهر', 'الإيرادات', 'المصروفات', 'صافي الربح'], o.months.map(m => [ymLabel(m.month), m.revenue, m.expenses, m.net])); };
  };

  // =============== الحسابات ===============
  V.adm_coa = async () => {
    const l = await page('#/admin/coa', 'دليل الحسابات', () => api('coa'), (l) => `<div class="notice blue">تُرحَّل الطلبات المكتملة والتحصيلات وسندات القبض والمصروفات والرواتب وحركات المخزون آلياً إلى هذه الحسابات، وتظهر أرصدتها حتى اليوم.</div>
      ${['الأصول', 'الخصوم', 'حقوق الملكية', 'الإيرادات', 'المصروفات'].map(g => `<div class="card"><h3>${g}</h3><div class="tbl-wrap flat"><table class="tbl" style="min-width:520px"><thead><tr><th>الرمز</th><th>الحساب</th><th>مدين</th><th>دائن</th><th>الرصيد</th></tr></thead><tbody>
        ${l.filter(a => a.type_name === g).map(a => `<tr><td><b>${a.code}</b></td><td><a href="#/admin/jrnl?acc=${a.code}">${esc(a.name)}</a></td><td class="money">${num(a.debit)}</td><td class="money">${num(a.credit)}</td><td class="money"><b>${M(a.balance)}</b></td></tr>`).join('')}</tbody></table></div></div>`).join('')}`);
  };
  V.adm_jrnl = async (r) => {
    const k = r.q.get('p') || 'm', src = r.q.get('src') || '', acc = r.q.get('acc') || '';
    const l = await page('#/admin/jrnl', 'القيود اليومية', () => Promise.all([api('journal', { ...periodRange(k), src }), api('coa')]), ([l, coa]) => { const rows = acc ? l.filter(e => e.lines.some(x => x.acc === acc)) : l;
      return `<div class="toolbar no-print">${periodSel(k)}<select id="src"><option value="">كل القيود</option><option value="auto" ${src === 'auto' ? 'selected' : ''}>القيود الآلية</option><option value="manual" ${src === 'manual' ? 'selected' : ''}>القيود اليدوية</option></select>
        <select id="acc"><option value="">كل الحسابات</option>${coa.map(a => `<option value="${a.code}" ${acc === a.code ? 'selected' : ''}>${a.code} ${esc(a.name)}</option>`).join('')}</select><button class="btn gold" data-add>${IC('plus')} قيد يدوي</button></div>
      <p class="muted small">${rows.length} قيد${rows.length >= 400 ? ' (أحدث 400)' : ''}</p>
      ${rows.length ? `<div class="list">${rows.slice(0, 150).map(e => `<div class="card je"><div class="row"><b class="grow">${esc(e.memo)}</b><span class="pill ${e.src === 'manual' ? 'gold' : ''}">${e.src === 'manual' ? 'يدوي' : 'آلي'}</span></div><div class="small muted">${F.date(e.date)} · المرجع ${esc(e.ref)}</div>
        <table class="tbl je-t"><thead><tr><th>الحساب</th><th>مدين</th><th>دائن</th></tr></thead><tbody>${e.lines.map(x => `<tr><td>${x.acc} ${esc(x.name)}</td><td class="money">${x.dr ? num(x.dr) : ''}</td><td class="money">${x.cr ? num(x.cr) : ''}</td></tr>`).join('')}</tbody></table></div>`).join('')}</div>` : empty('لا توجد قيود مطابقة.')}`; });
    if (!l) return; const coa = l[1];
    const nav = () => { const q = new URLSearchParams({ p: $('#per').value }); if ($('#src').value) q.set('src', $('#src').value); if ($('#acc').value) q.set('acc', $('#acc').value); go('#/admin/jrnl?' + q); };
    $('#per').onchange = nav; $('#src').onchange = nav; $('#acc').onchange = nav;
    $('[data-add]').onclick = () => { const line = () => `<div class="row jl"><select name="acc" style="flex:2;min-width:150px">${coa.map(a => `<option value="${a.code}">${a.code} ${esc(a.name)}</option>`).join('')}</select><input name="dr" type="number" min="0" step="0.01" placeholder="مدين" style="flex:1;min-width:80px"><input name="cr" type="number" min="0" step="0.01" placeholder="دائن" style="flex:1;min-width:80px"></div>`;
      sheet('قيد يدوي', `<form id="jf"><div class="grid2"><div class="field"><label for="jf-d">التاريخ</label><input id="jf-d" name="date" type="date" value="${todayQA()}" required></div><div class="field"><label for="jf-m">البيان</label><input id="jf-m" name="memo" type="text" maxlength="200" required></div></div>
        <div id="jl">${line()}${line()}</div><button type="button" class="btn sm ghost" data-l>${IC('plus')} سطر</button><p class="small" id="jt" style="margin:10px 0">المدين 0 · الدائن 0</p><button class="btn gold block">ترحيل القيد</button></form>`,
        (bg, close) => { const f = $('#jf', bg); const tot = () => { const ls = $$('.jl', bg); const dr = ls.reduce((a, x) => a + (+x.querySelector('[name=dr]').value || 0), 0), cr = ls.reduce((a, x) => a + (+x.querySelector('[name=cr]').value || 0), 0); $('#jt', bg).innerHTML = `المدين ${num(dr)} · الدائن ${num(cr)} ${dr && dr === cr ? '<span class="pill completed">متوازن</span>' : '<span class="pill cancelled">غير متوازن</span>'}`; };
          f.oninput = tot; $('[data-l]', bg).onclick = () => { $('#jl', bg).insertAdjacentHTML('beforeend', line()); };
          f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn.gold'), async () => { await api('journal_add', { date: f.date.value, memo: f.memo.value, lines: $$('.jl', bg).map(x => ({ acc: x.querySelector('[name=acc]').value, dr: +x.querySelector('[name=dr]').value || 0, cr: +x.querySelector('[name=cr]').value || 0 })) }); close(); toast('رُحّل القيد'); go('#/admin/jrnl?src=manual'); }); }; }); };
  };
  const repTable = (rows, total, label = 'الإجمالي') => `<table class="tbl" style="min-width:0">${rows.map(x => `<tr><td>${x.code ? `<span class="muted small">${x.code}</span> ` : ''}${esc(x.name)}</td><td class="money">${M(x.amount)}</td></tr>`).join('')}<tr class="tot"><td>${label}</td><td class="money">${M(total)}</td></tr></table>`;
  V.adm_pl = async (r) => {
    const k = r.q.get('p') || 'm';
    const d = await page('#/admin/pl', 'قائمة الدخل', () => api('fin_report', { kind: 'pl', ...periodRange(k) }), (d) => `<div class="toolbar no-print">${periodSel(k)}<button class="btn ghost" data-print>${IC('print')} طباعة</button></div>
      <div class="card report-card"><p class="muted small">الفترة: ${d.from ? F.date(d.from) : 'منذ البداية'} إلى ${F.date(d.to)}</p><h3>الإيرادات</h3>${repTable(d.revenue, d.total_revenue, 'إجمالي الإيرادات')}<h3 style="margin-top:14px">المصروفات</h3>${repTable(d.expenses, d.total_expenses, 'إجمالي المصروفات')}
      <div class="net ${d.net >= 0 ? 'pos' : 'neg'}"><span>${d.net >= 0 ? 'صافي الربح' : 'صافي الخسارة'}</span><b>${M(Math.abs(d.net))}</b><small>هامش ${d.margin}%</small></div></div>`);
    if (d) { bindPeriod('#/admin/pl'); $('[data-print]').onclick = () => window.print(); }
  };
  const asOf = (r) => r.q.get('to') || todayQA();
  const asOfBar = (to) => `<div class="toolbar no-print"><label class="row" style="flex:1"><span class="small">حتى تاريخ</span><input type="date" id="to" value="${to}" style="flex:1"></label><button class="btn ghost" data-print>${IC('print')} طباعة</button></div>`;
  const bindAsOf = (base) => { $('#to').onchange = () => go(base + '?to=' + $('#to').value); $('[data-print]').onclick = () => window.print(); };
  V.adm_tb = async (r) => {
    const to = asOf(r);
    const d = await page('#/admin/tb', 'ميزان المراجعة', () => api('fin_report', { kind: 'tb', to }), (d) => `${asOfBar(to)}<div class="tbl-wrap"><table class="tbl" style="min-width:560px"><thead><tr><th>الرمز</th><th>الحساب</th><th>التصنيف</th><th>مدين</th><th>دائن</th></tr></thead><tbody>
      ${d.rows.map(x => `<tr><td>${x.code}</td><td>${esc(x.name)}</td><td class="small muted">${x.type_name}</td><td class="money">${x.debit ? num(x.debit) : ''}</td><td class="money">${x.credit ? num(x.credit) : ''}</td></tr>`).join('')}
      <tr class="tot"><td colspan="3">الإجمالي ${d.total_debit === d.total_credit ? '<span class="pill completed">متوازن</span>' : '<span class="pill cancelled">غير متوازن</span>'}</td><td class="money">${num(d.total_debit)}</td><td class="money">${num(d.total_credit)}</td></tr></tbody></table></div>`);
    if (d) bindAsOf('#/admin/tb');
  };
  V.adm_bs = async (r) => {
    const to = asOf(r);
    const d = await page('#/admin/bs', 'المركز المالي', () => api('fin_report', { kind: 'bs', to }), (d) => `${asOfBar(to)}<div class="grid2"><div class="card report-card"><h3>الأصول</h3>${repTable(d.assets, d.total_assets, 'إجمالي الأصول')}</div>
      <div class="card report-card"><h3>الخصوم</h3>${d.liabilities.length ? repTable(d.liabilities, d.total_liabilities, 'إجمالي الخصوم') : '<p class="muted small">لا توجد خصوم قائمة.</p>'}<h3 style="margin-top:14px">حقوق الملكية</h3>${repTable(d.equity, d.total_equity, 'إجمالي حقوق الملكية')}
      <div class="net ${d.balanced ? 'pos' : 'neg'}"><span>الخصوم وحقوق الملكية</span><b>${M(d.total_liabilities + d.total_equity)}</b><small>${d.balanced ? 'المعادلة المحاسبية متوازنة' : 'يوجد فرق يحتاج مراجعة'}</small></div></div></div>`);
    if (d) bindAsOf('#/admin/bs');
  };
  V.adm_cf = async (r) => {
    const k = r.q.get('p') || 'm';
    const d = await page('#/admin/cf', 'التدفقات النقدية', () => api('fin_report', { kind: 'cf', ...periodRange(k) }), (d) => { const sec = (t, rows, tot) => `<h3 style="margin-top:12px">${t}</h3>${rows.length ? repTable(rows, tot, 'صافي ' + t) : '<p class="muted small">لا توجد حركة.</p>'}`;
      return `<div class="toolbar no-print">${periodSel(k)}<button class="btn ghost" data-print>${IC('print')} طباعة</button></div><div class="card report-card"><p>رصيد النقدية أول الفترة: <b>${M(d.opening)}</b></p>
      ${sec('الأنشطة التشغيلية', d.operating, d.total_operating)}${sec('الأنشطة الاستثمارية', d.investing, d.total_investing)}${sec('الأنشطة التمويلية', d.financing, d.total_financing)}
      <div class="net pos"><span>رصيد النقدية آخر الفترة (الصندوق والبنك)</span><b>${M(d.closing)}</b></div></div>`; });
    if (d) { bindPeriod('#/admin/cf'); $('[data-print]').onclick = () => window.print(); }
  };
  V.adm_aging = async () => {
    const d = await page('#/admin/aging', 'أعمار الديون', () => api('aging'), (d) => `<div class="kpis">${d.buckets.map((b, i) => `<div class="kpi ${i === 3 && b.amount ? 'gold' : ''}"><span>${b.name}</span><b>${M(b.amount)}</b></div>`).join('')}</div>
      <div class="card"><div class="row"><h3 class="grow">حسب العميل</h3><button class="btn sm ghost no-print" data-print>${IC('print')} طباعة</button></div>${d.customers.length ? `<div class="tbl-wrap flat"><table class="tbl" style="min-width:620px"><thead><tr><th>العميل</th>${d.buckets.map(b => `<th>${b.name}</th>`).join('')}<th>الإجمالي</th></tr></thead><tbody>
      ${d.customers.map(c => `<tr><td>${esc(c.name)}<div class="small">${F.phoneHtml(c.phone)}</div></td>${c.b.map(v => `<td class="money">${v ? num(v) : '—'}</td>`).join('')}<td class="money"><b>${M(c.total)}</b></td></tr>`).join('')}<tr class="tot"><td>الإجمالي</td>${d.buckets.map(b => `<td class="money">${num(b.amount)}</td>`).join('')}<td class="money">${M(d.total)}</td></tr></tbody></table></div>` : '<p class="muted">لا توجد ديون قائمة.</p>'}</div>`);
    if (d) $('[data-print]').onclick = () => window.print();
  };
  V.adm_bud = async () => {
    const d = await page('#/admin/bud', 'الموازنة مقابل الفعلي', () => api('budget'), (d) => `<div class="notice blue">السنة المالية من ${F.date(d.start)} إلى ${F.date(d.end)}، والمنقضي منها ${d.frac}%. «المتوقع حتى تاريخه» هو الموازنة السنوية مضروبة في نسبة المنقضي.</div>
      <form id="bf"><div class="tbl-wrap"><table class="tbl"><thead><tr><th>الحساب</th><th>الموازنة السنوية</th><th>المتوقع حتى تاريخه</th><th>الفعلي</th><th>نسبة التحقق</th><th>الانحراف</th></tr></thead><tbody>
      ${d.rows.map(x => `<tr><td>${x.code} ${esc(x.name)}<div class="small muted">${x.type === 'revenue' ? 'إيراد' : 'مصروف'}</div></td><td><input type="number" min="0" step="100" data-b="${x.code}" value="${x.budget}" style="max-width:130px" aria-label="موازنة ${esc(x.name)}"></td><td class="money">${num(x.expected)}</td><td class="money">${num(x.actual)}</td>
        <td>${x.pct == null ? '—' : `<div class="track-bar"><i style="width:${Math.min(100, x.pct)}%;background:${(x.type === 'revenue') === (x.pct >= 100) ? 'var(--ok)' : 'var(--warn)'}"></i></div><span class="small">${x.pct}%</span>`}</td><td class="money" style="color:${x.variance >= 0 ? 'var(--ok)' : 'var(--danger)'}">${x.variance >= 0 ? '+' : ''}${num(x.variance)}</td></tr>`).join('')}</tbody></table></div>
      <button class="btn gold block" style="margin-top:12px">حفظ الموازنة</button></form>`);
    if (!d) return; const f = $('#bf'); f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => { const b = {}; $$('[data-b]', f).forEach(i => b[i.dataset.b] = +i.value); await api('budget_save', { budget: b }); toast('حُفظت الموازنة'); reload(); }); };
  };
  V.adm_close = async () => {
    const d = await page('#/admin/close', 'إقفال الفترات', () => api('fin_log'), (d) => `<div class="card"><h3>${IC('shield')} إقفال الفترات المالية</h3><p class="muted small">بعد الإقفال لا يمكن إضافة أو تعديل أو حذف أي مصروف أو سند قبض أو قيد أو حركة مخزون أو صرف رواتب بتاريخ يقع في الفترة المقفلة. الإقفال من صلاحية المدير العام فقط.</p>
      <p>الحالة الحالية: <b>${d.closed_until ? 'مقفلة حتى ' + F.date(d.closed_until) : 'لا توجد فترات مقفلة'}</b></p>
      <form id="clf" class="row"><input type="date" name="until" max="${addDays(todayQA(), -1)}" value="${d.closed_until || addDays(todayQA().slice(0, 8) + '01', -1)}" style="flex:1" aria-label="تاريخ الإقفال"><button class="btn gold">إقفال حتى هذا التاريخ</button>${d.closed_until ? '<button type="button" class="btn ghost" data-open>إعادة الفتح</button>' : ''}</form></div>
      <div class="card"><h3>سجل التدقيق المالي</h3>${d.log.length ? `<ul class="track">${d.log.map(a => `<li class="done"><span class="dot"></span><b>${esc(a.action)}</b>${a.detail ? ' · ' + esc(a.detail) : ''}<small>${F.dt(a.at)} · ${esc(a.by)}</small></li>`).join('')}</ul>` : '<p class="muted">لا توجد عمليات.</p>'}</div>`);
    if (!d) return; const f = $('#clf');
    f.onsubmit = (e) => { e.preventDefault(); if (!confirm('تأكيد إقفال الفترة حتى ' + F.date(f.until.value) + '؟')) return; submitting(f.querySelector('.btn'), async () => { await api('period_close', { until: f.until.value }); toast('أُقفلت الفترة'); reload(); }); };
    const o = $('[data-open]'); if (o) o.onclick = async () => { try { await api('period_close', { until: '' }); toast('أُعيد فتح الفترات'); reload(); } catch (er) { toast(er.message, true); } };
  };

  // =============== الموارد البشرية ===============
  const docCell = (d) => { if (!d) return '—'; const n = Math.round((new Date(d + 'T12:00:00Z') - new Date(todayQA() + 'T12:00:00Z')) / 86400000); return `${F.date(d)}${n <= 30 ? ` <span class="pill ${n < 0 ? 'cancelled' : 'gold'}">${n < 0 ? 'منتهية' : 'خلال ' + n + ' يوماً'}</span>` : ''}`; };
  V.adm_hrf = async (r) => {
    const dep = r.q.get('d') || '';
    const l = await page('#/admin/hrf', 'ملفات الموظفين', () => api('employees'), (l) => { const deps = [...new Set(l.map(e => e.dept))], rows = l.filter(e => !dep || e.dept === dep), al = l.flatMap(e => e.alerts.map(a => ({ ...a, name: e.name })));
      return `<div class="toolbar no-print"><select id="dep"><option value="">كل الأقسام</option>${deps.map(x => `<option ${dep === x ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select><button class="btn gold" data-add>${IC('plus')} إضافة موظف</button><button class="btn ghost" data-csv>${IC('download')} تصدير Excel</button></div>
      <div class="kpis"><div class="kpi gold"><span>الموظفون</span><b>${l.filter(e => e.active).length}</b></div><div class="kpi"><span>إجمالي الرواتب الشهرية</span><b>${M(l.filter(e => e.active).reduce((a, e) => a + e.total, 0))}</b></div><div class="kpi"><span>مخصص نهاية الخدمة</span><b>${M(l.reduce((a, e) => a + e.eos, 0))}</b></div><div class="kpi"><span>وثائق تحتاج تجديداً</span><b style="color:${al.length ? 'var(--danger)' : ''}">${al.length}</b></div></div>
      ${al.length ? `<div class="notice">${IC('bell')} ${al.map(a => `<div><b>${esc(a.name)}</b>: ${a.doc} ${a.days < 0 ? 'منتهية منذ ' + -a.days + ' يوماً' : 'تنتهي خلال ' + a.days + ' يوماً'} (${F.date(a.date)})</div>`).join('')}</div>` : ''}
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الموظف</th><th>القسم</th><th>الراتب الشامل</th><th>البطاقة الشخصية</th><th>جواز السفر</th><th>البطاقة الصحية</th><th>الإجازة</th><th></th></tr></thead><tbody>
      ${rows.map(e => `<tr><td><b>${esc(e.name)}</b>${e.linked ? ' <span class="pill">له حساب</span>' : ''}<div class="small muted">${esc(e.job)} · ${esc(e.nationality)} · منذ ${F.date(e.hire_date)}</div></td><td>${esc(e.dept)}</td><td class="money">${M(e.total)}${e.commission_pct ? `<div class="small muted">+ عمولة ${e.commission_pct}%</div>` : ''}</td><td>${docCell(e.qid_exp)}</td><td>${docCell(e.passport_exp)}</td><td>${docCell(e.health_exp)}</td><td>${e.leave_balance} / ${e.leave_entitlement} يوماً</td><td><button class="btn sm ghost" data-view="${e.id}">الملف</button></td></tr>`).join('')}</tbody></table></div>`; });
    if (!l) return;
    $('#dep').onchange = () => go('#/admin/hrf' + ($('#dep').value ? '?d=' + encodeURIComponent($('#dep').value) : ''));
    $('#main').onclick = (e) => { const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-add')) empForm(null);
      if (b.dataset.view) { const x = l.find(y => y.id === +b.dataset.view);
        sheet(esc(x.name), `<dl class="dl"><dt>المسمى</dt><dd>${esc(x.job)} · ${esc(x.dept)}</dd><dt>الجنسية</dt><dd>${esc(x.nationality)}</dd><dt>الجوال</dt><dd>${x.phone ? F.phoneHtml(x.phone) : '—'}</dd><dt>تاريخ التعيين</dt><dd>${F.date(x.hire_date)} · ${x.service_years} سنة خدمة</dd><dt>العقد</dt><dd>${esc(x.contract)}</dd>
          <dt>الراتب</dt><dd>أساسي ${M(x.basic)} · سكن ${M(x.housing)} · مواصلات ${M(x.transport)}${x.commission_pct ? ' · عمولة ' + x.commission_pct + '%' : ''}</dd><dt>البطاقة الشخصية</dt><dd><span class="ltr">${esc(x.qid)}</span> · ${docCell(x.qid_exp)}</dd><dt>جواز السفر</dt><dd>${docCell(x.passport_exp)}</dd><dt>البطاقة الصحية</dt><dd>${docCell(x.health_exp)}</dd>
          <dt>الآيبان</dt><dd><span class="ltr">${esc(x.iban || '—')}</span></dd><dt>رصيد الإجازة السنوية</dt><dd>${x.leave_balance} من ${x.leave_entitlement} يوماً</dd><dt>مكافأة نهاية الخدمة المستحقة</dt><dd>${M(x.eos)} <span class="small muted">(3 أسابيع من الأساسي عن كل سنة)</span></dd></dl><button class="btn block" data-edit>تعديل الملف</button>`,
          (bg, close) => { $('[data-edit]', bg).onclick = () => { close(); empForm(x); }; }); }
      if (b.hasAttribute('data-csv')) csvDownload(`baytak-employees-${todayQA()}.csv`, ['الاسم', 'المسمى', 'القسم', 'الجنسية', 'الجوال', 'تاريخ التعيين', 'الأساسي', 'السكن', 'المواصلات', 'الإجمالي', 'العمولة %', 'رقم البطاقة', 'انتهاء البطاقة', 'انتهاء الجواز', 'انتهاء البطاقة الصحية', 'الآيبان', 'رصيد الإجازة', 'نهاية الخدمة'],
        l.map(e => [e.name, e.job, e.dept, e.nationality, F.phone(e.phone), F.date(e.hire_date), e.basic, e.housing, e.transport, e.total, e.commission_pct, e.qid, F.date(e.qid_exp), F.date(e.passport_exp), F.date(e.health_exp), e.iban, e.leave_balance, e.eos])); };
  };
  function empForm(x) {
    const fld = (n, l, v, t = 'text', ex = '') => `<div class="field"><label for="ef-${n}">${l}</label><input id="ef-${n}" name="${n}" type="${t}" value="${esc(v ?? '')}" ${ex}></div>`;
    sheet(x ? 'تعديل ملف الموظف' : 'موظف جديد', `<form id="ef">${x && x.linked ? `<p class="small muted">الاسم مرتبط بحساب المستخدم: <b>${esc(x.name)}</b></p><input type="hidden" name="name" value="${esc(x.name)}">` : fld('name', 'الاسم الكامل', x?.name, 'text', 'required maxlength="80"')}
      <div class="grid2">${fld('job', 'المسمى الوظيفي', x?.job, 'text', 'maxlength="80"')}${fld('dept', 'القسم', x?.dept || 'الفنيون', 'text', 'maxlength="60"')}</div>
      <div class="grid2">${fld('nationality', 'الجنسية', x?.nationality)}${x && x.linked ? '' : phoneField('phone', x?.phone || '', 'الجوال').replace('required', '')}</div>
      <div class="grid2">${fld('basic', 'الراتب الأساسي (ر.ق)', x?.basic, 'number', 'min="1000" required')}${fld('housing', 'بدل السكن', x?.housing ?? 0, 'number', 'min="0"')}${fld('transport', 'بدل المواصلات', x?.transport ?? 0, 'number', 'min="0"')}${fld('commission_pct', 'عمولة الفني %', x?.commission_pct ?? 0, 'number', 'min="0" max="30"')}</div>
      <div class="grid2">${fld('hire_date', 'تاريخ التعيين', x?.hire_date || todayQA(), 'date')}${fld('contract', 'نوع العقد', x?.contract || 'محدد المدة (سنتان)')}</div>
      <div class="grid2">${fld('qid', 'رقم البطاقة الشخصية (11 رقماً)', x?.qid, 'text', 'inputmode="numeric" maxlength="11" dir="ltr"')}${fld('qid_exp', 'انتهاء البطاقة الشخصية', x?.qid_exp, 'date')}${fld('passport_exp', 'انتهاء جواز السفر', x?.passport_exp, 'date')}${fld('health_exp', 'انتهاء البطاقة الصحية', x?.health_exp, 'date')}</div>
      ${fld('iban', 'الآيبان (لنظام حماية الأجور)', x?.iban, 'text', 'dir="ltr" maxlength="34"')}<button class="btn gold block">حفظ</button></form>`,
      (bg, close) => { const f = $('#ef', bg); f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => { const d = formData(f); if (x) d.id = x.id; await api('employee_save', d); close(); toast('حُفظ ملف الموظف'); reload(); }); }; });
  }
  V.adm_att = async (r) => {
    const d0 = r.q.get('d') || todayQA(), ym = r.q.get('m');
    const ST = { present: ['حاضر', 'completed'], late: ['متأخر', 'gold'], absent: ['غائب', 'cancelled'], leave: ['في إجازة', 'new'], off: ['عطلة', ''] };
    const l = await page('#/admin/att', 'الحضور والانصراف', () => api('attendance', ym ? { ym } : { date: d0 }), (l) => `<div class="tabs no-print"><button class="${ym ? '' : 'on'}" data-t="d">اليومي</button><button class="${ym ? 'on' : ''}" data-t="m">ملخص الشهر</button></div>
      ${ym ? `<div class="toolbar no-print"><input type="month" id="am" value="${ym}"><button class="btn ghost" data-print>${IC('print')} طباعة</button></div><div class="tbl-wrap"><table class="tbl" style="min-width:560px"><thead><tr><th>الموظف</th><th>أيام الحضور</th><th>مرات التأخير</th><th>ساعات العمل</th><th>العمل الإضافي</th></tr></thead><tbody>${l.map(x => `<tr><td>${esc(x.name)}</td><td>${x.days}</td><td>${x.late ? `<span class="pill gold">${x.late}</span>` : 0}</td><td>${x.hours}</td><td>${x.overtime} ساعة</td></tr>`).join('')}</tbody></table></div><p class="small muted">يبدأ الدوام 7:00 صباحاً، ويُحتسب التأخير بعد 7:15، والعمل الإضافي بعد 8 ساعات يومياً بأجر 125% وفق قانون العمل القطري.</p>`
      : `<div class="toolbar no-print"><input type="date" id="ad" value="${d0}" max="${todayQA()}"><button class="btn ghost" data-print>${IC('print')} طباعة</button></div>
      <div class="kpis">${Object.entries(ST).filter(([k]) => k !== 'off').map(([k, v]) => `<div class="kpi"><span>${v[0]}</span><b>${l.filter(x => x.status === k).length}</b></div>`).join('')}</div>
      <div class="tbl-wrap"><table class="tbl" style="min-width:560px"><thead><tr><th>الموظف</th><th>الحضور</th><th>الانصراف</th><th>الساعات</th><th>الحالة</th></tr></thead><tbody>${l.map(x => `<tr><td><b>${esc(x.name)}</b><div class="small muted">${esc(x.job)}</div></td><td>${x.in || '—'}</td><td>${x.out || (x.in ? '<span class="muted small">على رأس العمل</span>' : '—')}</td><td>${x.hours ?? '—'}</td><td><span class="pill ${ST[x.status][1]}">${ST[x.status][0]}${x.leave ? ' (' + x.leave + ')' : ''}</span></td></tr>`).join('')}</tbody></table></div><p class="small muted">يسجّل الموظفون والفنيون حضورهم وانصرافهم من صفحة «دوامي وراتبي» في التطبيق.</p>`}`);
    if (!l) return;
    $$('[data-t]').forEach(b => b.onclick = () => go(b.dataset.t === 'm' ? '#/admin/att?m=' + todayQA().slice(0, 7) : '#/admin/att'));
    const ad = $('#ad'); if (ad) ad.onchange = () => go('#/admin/att?d=' + ad.value); const am = $('#am'); if (am) am.onchange = () => go('#/admin/att?m=' + am.value);
    $('[data-print]').onclick = () => window.print();
  };
  V.adm_leave = async (r) => {
    const st = r.q.get('s') ?? 'pending';
    const d = await page('#/admin/leave', 'الإجازات', () => Promise.all([api('leaves', { status: st }), api('employees')]), ([l, emps]) => `<div class="tabs">${[['pending', 'بانتظار الاعتماد'], ['', 'الكل'], ['approved', 'المعتمدة'], ['rejected', 'المرفوضة']].map(([k, t]) => `<button class="${st === k ? 'on' : ''}" data-s="${k}">${t}</button>`).join('')}</div>
      <div class="row" style="margin-bottom:12px"><button class="btn gold" data-add>${IC('plus')} تسجيل إجازة لموظف</button></div>
      ${l.length ? `<div class="list">${l.map(x => `<div class="card"><div class="row"><b class="grow">${esc(x.name)} · إجازة ${x.type_name}</b><span class="pill ${LST[x.status][1]}">${LST[x.status][0]}</span></div><div class="small">${F.date(x.from)} إلى ${F.date(x.to)} · ${x.days} أيام</div>${x.reason ? `<p class="small muted" style="margin:6px 0">${esc(x.reason)}</p>` : ''}
        ${x.status === 'pending' ? `<div class="row"><button class="btn sm ok" data-ok="${x.id}">اعتماد</button><button class="btn sm danger" data-no="${x.id}">رفض</button></div>` : ''}</div>`).join('')}</div>` : empty('لا توجد طلبات في هذا القسم.', 'calendar')}
      <div class="card"><h3>أرصدة الإجازات السنوية</h3><div class="tbl-wrap flat"><table class="tbl" style="min-width:420px"><thead><tr><th>الموظف</th><th>الاستحقاق السنوي</th><th>المتبقي</th></tr></thead><tbody>${emps.map(e => `<tr><td>${esc(e.name)}</td><td>${e.leave_entitlement} يوماً</td><td><b>${e.leave_balance}</b> يوماً</td></tr>`).join('')}</tbody></table></div><p class="small muted">وفق قانون العمل القطري: ثلاثة أسابيع لمن تقل خدمته عن خمس سنوات، وأربعة أسابيع بعدها.</p></div>`);
    if (!d) return; const emps = d[1];
    $('#main').onclick = async (e) => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.s !== undefined) go('#/admin/leave?s=' + b.dataset.s);
      if (b.dataset.ok || b.dataset.no) { try { await api('leave_decide', { id: +(b.dataset.ok || b.dataset.no), approve: !!b.dataset.ok }); toast(b.dataset.ok ? 'اعتُمدت الإجازة وأُبلغ الموظف' : 'رُفض الطلب وأُبلغ الموظف'); reload(); } catch (er) { toast(er.message, true); } }
      if (b.hasAttribute('data-add')) leaveForm(emps); };
  };
  function leaveForm(emps) {
    sheet(emps ? 'تسجيل إجازة' : 'طلب إجازة', `<form id="lf2">${emps ? `<div class="field"><label for="lf-e">الموظف</label><select id="lf-e" name="emp_id">${emps.map(e => `<option value="${e.id}">${esc(e.name)} (رصيد ${e.leave_balance})</option>`).join('')}</select></div>` : ''}
      <div class="field"><label for="lf-t">نوع الإجازة</label><select id="lf-t" name="type">${Object.entries(LEAVE_T).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select></div>
      <div class="grid2"><div class="field"><label for="lf-f">من</label><input id="lf-f" name="from" type="date" value="${addDays(todayQA(), 1)}" required></div><div class="field"><label for="lf-to">إلى</label><input id="lf-to" name="to" type="date" value="${addDays(todayQA(), 2)}" required></div></div>
      <div class="field"><label for="lf-r">السبب</label><input id="lf-r" name="reason" type="text" maxlength="300"></div><button class="btn gold block">${emps ? 'تسجيل الإجازة' : 'إرسال الطلب'}</button></form>`,
      (bg, close) => { const f = $('#lf2', bg); f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api(emps ? 'leave_add' : 'leave_request', formData(f)); close(); toast(emps ? 'سُجّلت الإجازة' : 'أُرسل طلب الإجازة إلى الإدارة'); reload(); }); }; });
  }
  V.adm_sal = async (r) => {
    const ym = r.q.get('m') || todayQA().slice(0, 7);
    const d = await page('#/admin/sal', 'الرواتب', () => api('payroll', { ym }), (d) => `<div class="toolbar no-print"><input type="month" id="sm" value="${ym}" max="${todayQA().slice(0, 7)}">
      ${d.status === 'paid' ? '' : `<button class="btn ${d.status === 'none' ? 'gold' : 'ghost'}" data-prep>${d.status === 'none' ? 'إعداد مسير الشهر' : 'إعادة الاحتساب'}</button>`}${d.status === 'draft' ? `<button class="btn ok" data-pay>صرف الرواتب</button>` : ''}
      <button class="btn ghost" data-wps>${IC('download')} ملف حماية الأجور</button><button class="btn ghost" data-print>${IC('print')} طباعة</button></div>
      <div class="kpis"><div class="kpi gold"><span>صافي الرواتب</span><b>${M(d.total_net)}</b></div><div class="kpi"><span>الإجمالي قبل الخصم</span><b>${M(d.total_gross)}</b></div><div class="kpi"><span>الموظفون</span><b>${d.lines.length}</b></div><div class="kpi"><span>الحالة</span><b class="small">${{ none: 'معاينة (لم يُعدّ)', draft: 'مسودة قابلة للتعديل', paid: 'مصروفة ومقفلة · ' + F.date(d.paid_date) }[d.status]}</b></div></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الموظف</th><th>الأساسي</th><th>البدلات</th><th>العمولة</th><th>إضافي</th><th>مكافأة</th><th>الخصومات</th><th>الصافي</th><th class="no-print"></th></tr></thead><tbody>
      ${d.lines.map(l => `<tr><td><b>${esc(l.name)}</b><div class="small muted">${esc(l.job)}</div></td><td class="money">${num(l.basic)}</td><td class="money">${num(l.housing + l.transport)}</td><td class="money">${num(l.commission)}</td><td class="money">${num(l.overtime)}<div class="small muted">${l.ot_hours} س</div></td><td class="money">${num(l.bonus)}</td><td class="money">${num(l.deductions)}${l.unpaid_days ? `<div class="small muted">${l.unpaid_days} يوم بدون راتب</div>` : ''}</td><td class="money"><b>${M(l.net)}</b></td>
        <td class="no-print">${d.status === 'draft' ? `<button class="btn sm ghost" data-line="${l.emp_id}">تعديل</button>` : d.status === 'paid' ? `<button class="btn sm ghost" data-slip="${l.emp_id}">القسيمة</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
      <p class="small muted">تُحتسب العمولة من إيراد الطلبات المكتملة للفني، والعمل الإضافي بأجر 125% من الساعة، ويُخصم الغياب بدون راتب تلقائياً. عند الصرف يُقيد المسير آلياً ويُقفل، ويُبلَّغ كل موظف لديه حساب.</p>
      ${d.months.length ? `<div class="card"><h3>المسيرات السابقة</h3><div class="links">${d.months.map(m => `<a class="btn sm ${m === ym ? '' : 'ghost'}" href="#/admin/sal?m=${m}">${ymLabel(m)}</a>`).join('')}</div></div>` : ''}`);
    if (!d) return;
    $('#sm').onchange = () => go('#/admin/sal?m=' + $('#sm').value);
    $('#main').onclick = async (e) => { const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-print')) window.print();
      if (b.hasAttribute('data-prep')) { try { await api('payroll_prepare', { ym }); toast('أُعدّ مسير الرواتب'); reload(); } catch (er) { toast(er.message, true); } }
      if (b.hasAttribute('data-pay') && confirm(`صرف رواتب ${ymLabel(ym)} بإجمالي ${M(d.total_net)}؟ بعد الصرف يُقفل المسير.`)) { try { await api('payroll_pay', { ym }); toast('صُرفت الرواتب وقُيّدت آلياً'); reload(); } catch (er) { toast(er.message, true); } }
      if (b.hasAttribute('data-wps')) csvDownload(`baytak-wps-${ym}.csv`, ['اسم الموظف', 'رقم البطاقة الشخصية', 'الآيبان', 'الراتب الأساسي', 'البدلات', 'الإضافي والعمولة', 'الخصومات', 'صافي الراتب', 'الشهر'], await api('employees').then(es => d.lines.map(l => { const e2 = es.find(x => x.id === l.emp_id) || {}; return [l.name, e2.qid || '', e2.iban || '', l.basic, l.housing + l.transport, l.commission + l.overtime + l.bonus, l.deductions, l.net, ymLabel(ym)]; })));
      if (b.dataset.line) { const l = d.lines.find(x => x.emp_id === +b.dataset.line);
        sheet('تعديل راتب ' + esc(l.name), `<form id="plf"><div class="grid2"><div class="field"><label for="pl-b">مكافأة (ر.ق)</label><input id="pl-b" name="bonus" type="number" min="0" value="${l.bonus}"></div><div class="field"><label for="pl-d">خصومات أخرى (ر.ق)</label><input id="pl-d" name="other_ded" type="number" min="0" value="${l.other_ded}"><div class="hint">سلف أو جزاءات</div></div></div><button class="btn gold block">حفظ</button></form>`,
          (bg, close) => { const f = $('#plf', bg); f.onsubmit = (ev) => { ev.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api('payroll_line', { ym, emp_id: l.emp_id, bonus: +f.bonus.value, other_ded: +f.other_ded.value }); close(); toast('حُدّث الراتب'); reload(); }); }; }); }
      if (b.dataset.slip) slip({ ...d.lines.find(x => x.emp_id === +b.dataset.slip), ym, paid_date: d.paid_date }); };
  };
  function slip(l) {
    const c = S.meta.company || {};
    sheet('قسيمة راتب ' + ymLabel(l.ym), `<div class="slip" id="slip"><div class="row"><b class="grow">${esc(c.name || 'بيتك وعزبتك')}</b><span class="small muted">قسيمة راتب شهر ${ymLabel(l.ym)}</span></div><p><b>${esc(l.name)}</b> · ${esc(l.job)}</p>
      <table class="tbl" style="min-width:0">${[['الراتب الأساسي', l.basic], ['بدل السكن', l.housing], ['بدل المواصلات', l.transport], ['عمولة الطلبات المنجزة', l.commission], [`عمل إضافي (${l.ot_hours} ساعة)`, l.overtime], ['مكافأة', l.bonus]].filter(x => x[1]).map(([t, v]) => `<tr><td>${t}</td><td class="money">${M(v)}</td></tr>`).join('')}
      <tr><td>الخصومات</td><td class="money" style="color:var(--danger)">− ${M(l.deductions)}</td></tr><tr class="tot"><td>صافي الراتب</td><td class="money">${M(l.net)}</td></tr></table><p class="small muted">صُرف بتاريخ ${F.date(l.paid_date)} عبر نظام حماية الأجور.</p></div><button class="btn block no-print" data-p>${IC('print')} طباعة القسيمة</button>`,
      (bg) => { $('[data-p]', bg).onclick = () => { document.body.classList.add('print-sheet'); window.print(); setTimeout(() => document.body.classList.remove('print-sheet'), 500); }; });
  }
  V.adm_eval = async () => {
    const d = await page('#/admin/eval', 'تقييم الأداء', () => Promise.all([api('evals'), api('employees')]), ([l, emps]) => `<div class="row" style="margin-bottom:12px"><button class="btn gold" data-add>${IC('plus')} تقييم جديد</button></div>
      ${l.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الموظف</th><th>الفترة</th>${SCORES.map(s => `<th>${s[1]}</th>`).join('')}<th>المتوسط</th><th>الملاحظات</th></tr></thead><tbody>${l.map(v => `<tr><td><b>${esc(v.name)}</b><div class="small muted">${F.date(v.at)}</div></td><td>${esc(v.period)}</td>${SCORES.map(s => `<td>${v.scores[s[0]]}</td>`).join('')}<td><span class="pill ${v.avg >= 4.5 ? 'completed' : v.avg >= 3.5 ? 'gold' : 'cancelled'}">${v.avg}</span></td><td class="small">${esc(v.note || '')}</td></tr>`).join('')}</tbody></table></div>` : empty('لا توجد تقييمات.', 'star')}`);
    if (!d) return; const emps = d[1];
    $('[data-add]').onclick = () => sheet('تقييم أداء', `<form id="vf"><div class="grid2"><div class="field"><label for="vf-e">الموظف</label><select id="vf-e" name="emp_id">${emps.map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join('')}</select></div><div class="field"><label for="vf-p">الفترة</label><input id="vf-p" name="period" value="${todayQA().slice(0, 4)}-Q${Math.ceil(+todayQA().slice(5, 7) / 3)}"></div></div>
      ${SCORES.map(([k, t]) => `<div class="field"><label>${t}</label><div class="seg">${[1, 2, 3, 4, 5].map(n => `<label><input type="radio" name="${k}" value="${n}" ${n === 4 ? 'checked' : ''}><span>${n}</span></label>`).join('')}</div></div>`).join('')}
      <div class="field"><label for="vf-n">ملاحظات وخطة التطوير</label><textarea id="vf-n" name="note" maxlength="500"></textarea></div><button class="btn gold block">حفظ التقييم</button></form>`,
      (bg, close) => { const f = $('#vf', bg); f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => { const x = formData(f); await api('eval_save', { emp_id: +x.emp_id, period: x.period, note: x.note, scores: Object.fromEntries(SCORES.map(([k]) => [k, +x[k]])) }); close(); toast('حُفظ التقييم وأُبلغ الموظف'); reload(); }); }; });
  };
  V.adm_work = async () => {
    await page('#/admin/work', 'توزيع العمل', () => api('workload'), (l) => { const mx = Math.max(1, ...l.map(t => t.open));
      return `<div class="grid2">${l.map(t => `<div class="card"><div class="row"><b class="grow">${esc(t.name)}</b><span class="pill ${t.available ? 'in_progress' : 'cancelled'}">${t.available ? 'متاح' : 'غير متاح'}</span></div><div class="small muted">${t.specialties.map(esc).join('، ')}</div>
        <div class="load"><span>عبء العمل الحالي</span><div class="track-bar"><i style="width:${t.open / mx * 100}%;background:${t.open >= 4 ? 'var(--danger)' : t.open >= 2 ? 'var(--warn)' : 'var(--ok)'}"></i></div><b>${t.open} مهام</b></div>
        <div class="kpis mini"><div class="kpi"><span>هذا الأسبوع</span><b>${t.week}</b></div><div class="kpi"><span>منجزة هذا الشهر</span><b>${t.done_month}</b></div><div class="kpi"><span>إيراد الشهر</span><b>${M(t.revenue_month)}</b></div><div class="kpi"><span>التقييم</span><b>${t.rating ?? '—'}</b></div></div></div>`).join('')}</div>
      <p class="small muted">لإعادة توزيع المهام افتح <a href="#/admin/schedule">جدول الزيارات</a> أو <a href="#/admin/orders?status=new">الطلبات غير المسندة</a>.</p>`; });
  };

  // =============== المخزون ===============
  V.adm_inv = async () => {
    const d = await page('#/admin/inv', 'قطع الغيار والمواد', () => api('inventory'), (d) => `<div class="toolbar no-print"><button class="btn gold" data-mv="in">${IC('plus')} إضافة مخزون (شراء)</button><button class="btn ghost" data-mv="out">صرف لطلب</button><button class="btn ghost" data-item>صنف جديد</button><button class="btn ghost" data-csv>${IC('download')} تصدير Excel</button></div>
      <div class="kpis"><div class="kpi gold"><span>قيمة المخزون</span><b>${M(d.items.reduce((a, i) => a + i.value, 0))}</b></div><div class="kpi"><span>الأصناف</span><b>${d.items.length}</b></div><div class="kpi"><span>تحت حد الطلب</span><b style="color:${d.items.some(i => i.low) ? 'var(--danger)' : ''}">${d.items.filter(i => i.low).length}</b></div><div class="kpi"><span>حركات مسجلة</span><b>${d.moves.length}</b></div></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>الرمز</th><th>الصنف</th><th>الرصيد</th><th>حد الطلب</th><th>التكلفة</th><th>القيمة</th><th></th></tr></thead><tbody>${d.items.map(i => `<tr class="${i.low ? 'low' : ''}"><td class="ltr">${esc(i.sku)}</td><td><b>${esc(i.name)}</b>${i.low ? ' <span class="pill cancelled">أعد الطلب</span>' : ''}</td><td><b>${i.qty}</b> ${esc(i.unit)}</td><td>${i.min}</td><td class="money">${num(i.cost)}</td><td class="money">${M(i.value)}</td><td><button class="btn sm ghost" data-edit="${i.id}">تعديل</button></td></tr>`).join('')}</tbody></table></div>
      <div class="card"><h3>آخر الحركات</h3><div class="tbl-wrap flat"><table class="tbl" style="min-width:520px"><thead><tr><th>التاريخ</th><th>الصنف</th><th>النوع</th><th>الكمية</th><th>المرجع</th></tr></thead><tbody>${d.moves.slice(0, 25).map(m => `<tr><td>${F.date(m.date)}</td><td>${esc(m.item)}</td><td><span class="pill ${m.type === 'in' ? 'completed' : 'gold'}">${m.type === 'in' ? 'وارد' : 'منصرف'}</span></td><td>${m.qty}</td><td>${esc(m.ref)}</td></tr>`).join('')}</tbody></table></div></div>`);
    if (!d) return;
    $('#main').onclick = (e) => { const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.mv) sheet(b.dataset.mv === 'in' ? 'إضافة مخزون' : 'صرف مخزون', `<form id="mf"><div class="field"><label for="mf-i">الصنف</label><select id="mf-i" name="item_id">${d.items.map(i => `<option value="${i.id}">${esc(i.name)} (الرصيد ${i.qty})</option>`).join('')}</select></div>
        <div class="grid2"><div class="field"><label for="mf-q">الكمية</label><input id="mf-q" name="qty" type="number" min="1" step="1" required></div>${b.dataset.mv === 'in' ? '<div class="field"><label for="mf-c">تكلفة الوحدة (اختياري)</label><input id="mf-c" name="cost" type="number" min="0" step="0.01"></div>' : '<div class="field"><label for="mf-r">رقم الطلب</label><input id="mf-r" name="ref" type="text" placeholder="BW-2026-00001" dir="ltr"></div>'}</div>
        <div class="field"><label for="mf-n">ملاحظة</label><input id="mf-n" name="note" type="text" maxlength="200"></div><input type="hidden" name="type" value="${b.dataset.mv}"><button class="btn gold block">حفظ الحركة</button></form>`,
        (bg, close) => { const f = $('#mf', bg); f.onsubmit = (ev) => { ev.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api('stock_move', formData(f)); close(); toast('سُجّلت الحركة وقُيّدت آلياً'); reload(); }); }; });
      if (b.hasAttribute('data-item') || b.dataset.edit) { const i = b.dataset.edit ? d.items.find(x => x.id === +b.dataset.edit) : null;
        sheet(i ? 'تعديل صنف' : 'صنف جديد', `<form id="if"><div class="field"><label for="if-n">اسم الصنف</label><input id="if-n" name="name" value="${esc(i?.name)}" required maxlength="120"></div><div class="grid2"><div class="field"><label for="if-s">الرمز</label><input id="if-s" name="sku" value="${esc(i?.sku)}" dir="ltr" maxlength="20"></div><div class="field"><label for="if-u">الوحدة</label><input id="if-u" name="unit" value="${esc(i?.unit || 'قطعة')}"></div>
          <div class="field"><label for="if-m">حد إعادة الطلب</label><input id="if-m" name="min" type="number" min="0" value="${i ? i.min : 5}"></div><div class="field"><label for="if-c">تكلفة الوحدة</label><input id="if-c" name="cost" type="number" min="0" step="0.01" value="${i ? i.cost : ''}"></div></div><button class="btn gold block">حفظ</button></form>`,
          (bg, close) => { const f = $('#if', bg); f.onsubmit = (ev) => { ev.preventDefault(); submitting(f.querySelector('.btn'), async () => { const x = formData(f); if (i) x.id = i.id; await api('item_save', x); close(); toast('حُفظ الصنف'); reload(); }); }; }); }
      if (b.hasAttribute('data-csv')) csvDownload(`baytak-inventory-${todayQA()}.csv`, ['الرمز', 'الصنف', 'الوحدة', 'الرصيد', 'حد الطلب', 'التكلفة', 'القيمة'], d.items.map(i => [i.sku, i.name, i.unit, i.qty, i.min, i.cost, i.value])); };
  };

  // =============== الإعدادات ===============
  V.adm_company = async () => {
    const c = await page('#/admin/company', 'بيانات المنشأة', () => api('backup').then(b => b.data.office.company), (c) => `<form id="cpf" class="card"><h3>بيانات المنشأة (تظهر في الفواتير والسندات والقسائم)</h3>
      <div class="grid2"><div class="field"><label for="c-n">الاسم التجاري</label><input id="c-n" name="name" value="${esc(c.name)}" required maxlength="120"></div><div class="field"><label for="c-l">الكيان القانوني</label><input id="c-l" name="legal" value="${esc(c.legal)}" maxlength="120"></div>
      <div class="field"><label for="c-cr">رقم السجل التجاري</label><input id="c-cr" name="cr" value="${esc(c.cr)}" inputmode="numeric" dir="ltr" placeholder="يُضاف عند استكمال التسجيل"></div><div class="field"><label for="c-t">الرقم الضريبي</label><input id="c-t" name="tax_no" value="${esc(c.tax_no)}" inputmode="numeric" dir="ltr" placeholder="للاستعداد لضريبة القيمة المضافة"></div></div>
      <div class="field"><label for="c-a">العنوان</label><input id="c-a" name="address" value="${esc(c.address)}" maxlength="200"></div><div class="grid2">${phoneField('phone', c.phone, 'الهاتف')}<div class="field"><label for="c-e">البريد</label><input id="c-e" name="email" type="email" dir="ltr" value="${esc(c.email)}"></div></div>
      <div class="field"><label for="c-i">الآيبان</label><input id="c-i" name="iban" dir="ltr" value="${esc(c.iban)}" maxlength="34" placeholder="QA00 XXXX 0000 0000 0000 0000 0000 0"></div><div class="field"><label for="c-in">ملاحظة أسفل الفاتورة</label><input id="c-in" name="invoice_note" value="${esc(c.invoice_note)}" maxlength="300"></div><button class="btn gold block">حفظ بيانات المنشأة</button></form>`);
    if (!c) return; const f = $('#cpf'); f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api('company_save', formData(f)); await loadMeta(); toast('حُفظت بيانات المنشأة'); }); };
  };
  const PRESETS = [['الكحلي والذهبي (الأصلي)', '#16326f', '#d9a83a'], ['الأخضر الملكي', '#14553f', '#c9a23f'], ['العنابي القطري', '#6b1d3a', '#d4a64a'], ['الأزرق البحري', '#0f4c75', '#f0a500'], ['الرمادي الفاخر', '#2f3542', '#e1b12c'], ['الفيروزي', '#0b6e6e', '#f2a541']];
  V.adm_theme = async () => {
    const t = S.meta.theme || { primary: '#16326f', accent: '#d9a83a' };
    await page('#/admin/theme', 'ألوان التطبيق', async () => t, () => `<div class="card"><h3>ألوان جاهزة</h3><div class="presets">${PRESETS.map(([n, p, a]) => `<button type="button" class="preset ${t.primary === p ? 'on' : ''}" data-p="${p}" data-a="${a}"><i style="background:${p}"></i><i style="background:${a}"></i><span>${n}</span></button>`).join('')}</div></div>
      <form id="thf" class="card"><h3>ألوان مخصصة</h3><div class="grid2"><div class="field"><label for="t-p">اللون الأساسي</label><input id="t-p" name="primary" type="color" value="${t.primary}"></div><div class="field"><label for="t-a">لون التمييز</label><input id="t-a" name="accent" type="color" value="${t.accent}"></div></div>
      <div class="preview" id="pv"><div class="pv-bar">بيتك وعزبتك</div><div class="pv-body"><span class="pv-btn">زر أساسي</span><span class="pv-gold">زر مميز</span></div></div>
      <div class="row"><button class="btn gold grow">حفظ وتطبيق</button><button type="button" class="btn ghost grow" data-reset>استعادة الألوان الأصلية</button></div></form>`);
    const f = $('#thf'); if (!f) return;
    const pv = () => { const p = f.primary.value, a = f.accent.value; $('#pv .pv-bar').style.background = p; $('#pv .pv-btn').style.background = p; $('#pv .pv-gold').style.background = a; applyTheme({ primary: p, accent: a }); };
    f.oninput = pv; pv();
    $('.presets').onclick = (e) => { const b = e.target.closest('[data-p]'); if (!b) return; f.primary.value = b.dataset.p; f.accent.value = b.dataset.a; pv(); };
    f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn.gold'), async () => { await api('theme_save', { primary: f.primary.value, accent: f.accent.value }); await loadMeta(); toast('طُبّقت الألوان على التطبيق لكل المستخدمين'); }); };
    $('[data-reset]').onclick = async () => { await api('theme_save', { reset: true }); await loadMeta(); toast('استُعيدت الألوان الأصلية'); reload(); };
  };
  V.adm_roles = async () => {
    const d = await page('#/admin/roles', 'الأدوار والصلاحيات', () => api('roles'), (d) => `<div class="notice blue">تحدد هذه المصفوفة ما يراه كل دور في لوحة الإدارة. تعمل نسخة العرض الحالية بدور «مدير عام» مفتوح للشركاء، وتُطبَّق الصلاحيات تلقائياً عند تفعيل الحسابات الحقيقية.</div>
      <form id="rlf"><div class="tbl-wrap"><table class="tbl perm"><thead><tr><th>القسم</th>${d.roles.map(r => `<th>${esc(r.name)}</th>`).join('')}</tr></thead><tbody>${d.modules.map(m => `<tr><td>${esc(m)}</td>${d.roles.map((r, i) => `<td><input type="checkbox" data-r="${i}" data-m="${esc(m)}" ${r.perms[m] ? 'checked' : ''} ${r.name === 'مدير عام' ? 'disabled' : ''} aria-label="${esc(r.name)}: ${esc(m)}"></td>`).join('')}</tr>`).join('')}</tbody></table></div><button class="btn gold block" style="margin-top:12px">حفظ الصلاحيات</button></form>`);
    if (!d) return; const f = $('#rlf');
    f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api('roles_save', { roles: d.roles.map((r, i) => ({ name: r.name, perms: Object.fromEntries(d.modules.map(m => [m, !!$(`[data-r="${i}"][data-m="${m}"]`, f).checked])) })) }); toast('حُفظت الصلاحيات'); }); };
  };
  V.adm_backup = async () => {
    await page('#/admin/backup', 'النسخ الاحتياطي', async () => 1, () => `<div class="card"><h3>${IC('download')} تنزيل نسخة احتياطية</h3><p class="muted small">ملف JSON يضم كل البيانات: الخدمات والأسعار، المستخدمين، الطلبات، المالية، الموظفين، المخزون، والإعدادات.</p><button class="btn gold" data-dl>تنزيل النسخة الاحتياطية</button></div>
      <div class="card"><h3>استعادة نسخة</h3><p class="muted small">تستبدل البيانات الحالية بالكامل بمحتوى الملف.</p><input type="file" id="rs" accept="application/json,.json"></div>
      ${CFG.demo ? `<div class="card"><h3>إعادة الضبط إلى البيانات الأصلية</h3><p class="muted small">تعيد بيانات نسخة العرض إلى حالتها الأولى.</p><button class="btn danger" data-demo-reset>إعادة الضبط</button></div>` : ''}`);
    const dl = $('[data-dl]'); if (!dl) return;
    dl.onclick = async () => { const b = await api('backup'); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' })); a.download = `baytak-backup-${todayQA()}.json`; a.click(); toast('نُزّلت النسخة الاحتياطية'); };
    $('#rs').onchange = async (e) => { const fl = e.target.files[0]; if (!fl || !confirm('استبدال كل البيانات الحالية بمحتوى هذا الملف؟')) return; try { await api('restore', { data: JSON.parse(await fl.text()) }); await loadMeta(); toast('استُعيدت النسخة الاحتياطية'); go('#/admin'); } catch (er) { toast(er.message || 'الملف غير صالح', true); } };
  };

  // =============== العميل: فواتيري ===============
  V.invoices = async () => {
    if (!S.user) return go('#/login?next=%23%2Finvoices');
    layout('<div class="loader"><i></i></div>', { title: 'فواتيري', back: true });
    let l; try { l = await api('invoices'); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    const paid = l.filter(o => o.paid), due = l.filter(o => !o.paid);
    $('#main').innerHTML = `<div class="kpis"><div class="kpi gold"><span>إجمالي الفواتير</span><b>${M(l.reduce((a, o) => a + +o.total, 0))}</b></div><div class="kpi"><span>مدفوعة</span><b>${paid.length}</b></div><div class="kpi"><span>مستحقة</span><b style="color:${due.length ? 'var(--warn)' : ''}">${M(due.reduce((a, o) => a + +o.total, 0))}</b></div><div class="kpi"><span>عدد الفواتير</span><b>${l.length}</b></div></div>
      ${l.length ? `<div class="list">${l.map(o => `<a class="item" href="#/invoice/${o.id}">${IC(o.cat, 'big')}<div class="body"><div class="t">${esc(o.inv_no)} · ${esc(o.cat_name)}</div><div class="s">${F.date(o.completed_at)} · ${esc(o.property.name)}</div></div><div class="end"><b class="money">${M(o.total)}</b><span class="pill ${o.paid ? 'completed' : 'gold'}">${o.paid ? 'مدفوعة' : 'مستحقة'}</span></div></a>`).join('')}</div>` : empty('لا توجد فواتير بعد، تظهر هنا فور اكتمال أول طلب.')}`;
  };
  V.invoice = async (r) => {
    if (!S.user) return go('#/login');
    layout('<div class="loader"><i></i></div>', { title: 'الفاتورة', back: true });
    let o; try { o = await api('invoice_get', { id: +r.parts[1] }); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    const c = o.company, rows = [['رسوم الزيارة والفحص · ' + o.cat_name + (o.service ? ' (' + o.service + ')' : ''), o.visit_fee]];
    if (o.quote_status === 'approved') rows.push(['أعمال إضافية معتمدة · ' + (o.quote_note || ''), o.quote_amount]);
    if (o.urgent_fee) rows.push(['رسوم الطلب الطارئ', o.urgent_fee]); if (o.distance_fee) rows.push(['رسوم المسافة', o.distance_fee]);
    $('#main').innerHTML = `<div class="invoice card"><div class="inv-h"><div>${window.ICON('logo')}<b>${esc(c.name)}</b><div class="small muted">${esc(c.legal || '')}${c.cr ? ' · س.ت ' + esc(c.cr) : ''}${c.tax_no ? ' · الرقم الضريبي ' + esc(c.tax_no) : ''}</div><div class="small muted">${esc(c.address)} · ${F.phoneHtml(c.phone)} · <span class="ltr">${esc(c.email)}</span></div></div>
      <div class="inv-no"><b>فاتورة</b><span class="ltr">${esc(o.inv_no)}</span><span class="small">${F.date(o.completed_at)}</span><span class="pill ${o.paid ? 'completed' : 'gold'}">${o.paid ? 'مدفوعة' : 'مستحقة الدفع'}</span></div></div>
      <div class="grid2 inv-parties"><div><span class="muted small">العميل</span><b>${esc(o.customer.name)}</b><div class="small">${F.phoneHtml(o.customer.phone)}</div></div><div><span class="muted small">موقع الخدمة</span><b>${esc(o.property.name)}</b><div class="small">${esc([o.property.area_name, o.property.municipality].filter(Boolean).join('، '))}</div></div></div>
      <table class="tbl" style="min-width:0"><thead><tr><th>البيان</th><th>المبلغ</th></tr></thead><tbody>${rows.map(([t, v]) => `<tr><td>${esc(t)}</td><td class="money">${M(v)}</td></tr>`).join('')}<tr class="tot"><td>الإجمالي</td><td class="money">${M(o.total)}</td></tr></tbody></table>
      ${o.parts.length ? `<p class="small muted" style="margin-top:8px">القطع المستخدمة: ${o.parts.map(p => esc(p.name) + ' × ' + p.qty).join('، ')}</p>` : ''}
      <p class="small">رقم الطلب ${esc(o.code)} · الفني ${esc(o.technician?.name || '—')} · طريقة الدفع ${METHOD[o.payment_method] || '—'}${o.rv_no ? ' · سند القبض ' + esc(o.rv_no) + ' بتاريخ ' + F.date(o.paid_at || o.completed_at) : ''}</p>
      ${c.invoice_note ? `<p class="small muted">${esc(c.invoice_note)}</p>` : ''}<p class="small muted">الأسعار بالريال القطري، ولا تخضع حالياً لضريبة القيمة المضافة.</p></div>
      <div class="row no-print"><button class="btn grow" data-print>${IC('print')} طباعة أو حفظ PDF</button><a class="btn ghost grow" href="#/order/${o.id}">تفاصيل الطلب</a></div>`;
    $('[data-print]').onclick = () => window.print();
  };

  // =============== الفريق: دوامي وإجازاتي وراتبي ===============
  V.mine = async () => {
    if (!S.user || S.user.role === 'customer') return go(S.user ? '#/' : '#/login');
    layout('<div class="loader"><i></i></div>', { title: 'دوامي وإجازاتي وراتبي' });
    let d; try { d = await api('my_office'); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    if (!d.employee) { $('#main').innerHTML = empty('حسابك غير مرتبط بملف موظف بعد، تواصل مع الإدارة.', 'user'); return; }
    const e = d.employee, t = d.today;
    $('#main').innerHTML = `<div class="card punch"><div><span class="muted small">${F.day(todayQA())}</span><b>${t ? (t.out ? 'انتهى دوامك اليوم' : 'أنت على رأس العمل منذ ' + t.in) : 'لم تسجّل حضورك اليوم'}</b>${t ? `<span class="small">الحضور ${t.in}${t.out ? ' · الانصراف ' + t.out : ''}</span>` : ''}</div>
      ${!t ? `<button class="btn gold" data-punch="in">${IC('check')} تسجيل الحضور</button>` : !t.out ? `<button class="btn ok" data-punch="out">تسجيل الانصراف</button>` : `<span class="pill completed">مكتمل</span>`}</div>
      <div class="kpis"><div class="kpi gold"><span>رصيد الإجازة السنوية</span><b>${e.leave_balance} يوماً</b></div><div class="kpi"><span>أيام الحضور هذا الشهر</span><b>${d.month.length}</b></div><div class="kpi"><span>الراتب الشامل</span><b>${M(e.total)}</b></div><div class="kpi"><span>مكافأة نهاية الخدمة</span><b>${M(e.eos)}</b></div></div>
      ${e.alerts.length ? `<div class="notice">${e.alerts.map(a => `${a.doc} ${a.days < 0 ? 'منتهية' : 'تنتهي خلال ' + a.days + ' يوماً'} (${F.date(a.date)}). يُرجى مراجعة الإدارة للتجديد.`).join('<br>')}</div>` : ''}
      <div class="grid2"><div class="card"><div class="row"><h3 class="grow">إجازاتي</h3><button class="btn sm gold" data-leave>طلب إجازة</button></div>${d.leaves.length ? `<div class="list">${d.leaves.map(l => `<div class="item"><div class="body"><div class="t">إجازة ${LEAVE_T[l.type]} · ${l.days} أيام</div><div class="s">${F.date(l.from)} إلى ${F.date(l.to)}</div></div><span class="pill ${LST[l.status][1]}">${LST[l.status][0]}</span></div>`).join('')}</div>` : '<p class="muted small">لا توجد إجازات.</p>'}</div>
        <div class="card"><h3>قسائم الراتب</h3>${d.payslips.length ? `<div class="list">${d.payslips.map(p => `<button class="item" data-slip="${p.ym}" style="width:100%;text-align:start"><div class="body"><div class="t">راتب ${ymLabel(p.ym)}</div><div class="s">صُرف ${F.date(p.paid_date)}</div></div><b class="money">${M(p.net)}</b></button>`).join('')}</div>` : '<p class="muted small">لا توجد قسائم بعد.</p>'}</div></div>
      <div class="card"><h3>سجل الحضور هذا الشهر</h3>${d.month.length ? `<div class="tbl-wrap flat"><table class="tbl" style="min-width:360px"><thead><tr><th>اليوم</th><th>الحضور</th><th>الانصراف</th></tr></thead><tbody>${d.month.map(a => `<tr><td>${F.day(a.date)}</td><td>${a.in}${a.in > '07:15' ? ' <span class="pill gold">متأخر</span>' : ''}</td><td>${a.out || '—'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">لا يوجد سجل.</p>'}</div>
      ${d.evals.length ? `<div class="card"><h3>تقييمات أدائي</h3>${d.evals.map(v => `<p><b>${esc(v.period)}</b>: ${SCORES.map(([k, n]) => n + ' ' + v.scores[k]).join(' · ')}${v.note ? `<br><span class="small muted">${esc(v.note)}</span>` : ''}</p>`).join('')}</div>` : ''}`;
    $('#main').onclick = async (ev) => { const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.punch) { try { await api('att_punch', { kind: b.dataset.punch }); toast(b.dataset.punch === 'in' ? 'سُجّل حضورك، يوماً موفقاً' : 'سُجّل انصرافك، شكراً لجهودك'); render(); } catch (er) { toast(er.message, true); } }
      if (b.hasAttribute('data-leave')) leaveForm(null);
      if (b.dataset.slip) slip({ ...d.payslips.find(p => p.ym === b.dataset.slip) }); };
  };
})();
