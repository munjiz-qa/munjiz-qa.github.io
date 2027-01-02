// «بيتك وعزبتك» · أحد منتجات منجز — تطبيق العميل والفني ولوحة الإدارة في واجهة واحدة
(() => {
  'use strict';
  const CFG = window.BTK_CONFIG;
  const APP = document.getElementById('app');
  const S = { token: null, user: null, meta: null, unread: 0, lastUnread: -1, cache: {}, wizard: null, installEvt: null };
  const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
  S.token = LS.get('btk_token');

  // ---------- أدوات ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TZ = 'Asia/Qatar', LOC = 'ar-QA-u-nu-latn';
  const F = {
    phone: p => { const d = String(p || '').replace(/\D/g, '').replace(/^974/, ''); return d.length === 8 ? `+974 ${d.slice(0, 4)} ${d.slice(4)}` : (p || ''); },
    phoneHtml: p => `<span class="ltr">${esc(F.phone(p))}</span>`,
    money: n => n == null ? '—' : `${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })} ر.ق`,
    day: d => { if (!d) return '—'; const x = new Date(String(d).length === 10 ? d + 'T12:00:00+03:00' : d); return x.toLocaleDateString(LOC, { timeZone: TZ, weekday: 'long' }) + ' ' + x.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }); },
    date: d => d ? new Date(String(d).length === 10 ? d + 'T12:00:00+03:00' : d).toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric' }) : '—',
    time: d => new Date(d).toLocaleTimeString(LOC, { timeZone: TZ, hour: 'numeric', minute: '2-digit' }),
    dt: d => d ? F.date(d) + ' · ' + F.time(d) : '—',
    rel: d => { const m = Math.round((Date.now() - new Date(d)) / 60000); if (m < 1) return 'الآن'; if (m < 60) return `قبل ${m} دقيقة`; const h = Math.round(m / 60); if (h < 24) return `قبل ${h} ساعة`; return F.date(d); },
    initials: n => String(n || '؟').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join(' ')
  };
  const todayQA = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  const addDays = (d, n) => { const x = new Date(d + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const MUNIS = ['الدوحة', 'الريان', 'الوكرة', 'أم صلال', 'الخور والذخيرة', 'الشمال', 'الظعاين', 'الشحانية'];
  const KINDS = { villa: 'فيلا', house: 'منزل', apartment: 'شقة', izba: 'عزبة', istiraha: 'استراحة', building: 'مبنى', other: 'أخرى' };
  const SLOTS = ['8:00 - 11:00 صباحاً', '11:00 صباحاً - 2:00 ظهراً', '2:00 - 5:00 عصراً', '5:00 - 8:00 مساءً', '8:00 - 11:00 مساءً'];
  const STATUS = { new: 'جديد', assigned: 'تم تعيين فني', on_way: 'الفني في الطريق', in_progress: 'جارٍ التنفيذ', completed: 'مكتمل', cancelled: 'ملغى' };
  const FLOW = ['new', 'assigned', 'on_way', 'in_progress', 'completed'];
  const ROLE = { customer: 'عميل', technician: 'فني', admin: 'مدير' };
  const TOPICS = ['استفسار عام', 'مشكلة في طلب', 'اشتراك في باقة صيانة', 'اقتراح', 'شكوى', 'الانضمام كفني'];
  // تقويم الصيانة الموسمي في قطر: ما يُنصح به في كل شهر، والخدمات المرتبطة به
  const SEASON = [
    ['يناير', 'ذروة موسم البر والعزب', 'فحص المولدات والخيام والمجالس، وصيانة سخانات المياه في أبرد أشهر السنة.', ['izba', 'plumb']],
    ['فبراير', 'السخانات والكهرباء الخارجية', 'فحص السخانات وتمديدات الإنارة الخارجية، ومكافحة الحشرات قبل الربيع.', ['plumb', 'elec', 'home']],
    ['مارس', 'الوقت الأمثل لتنظيف المكيفات', 'نظّف المكيفات وعقّمها قبل ارتفاع الحرارة وازدحام المواعيد، وافحص العزل.', ['ac', 'finish']],
    ['أبريل', 'الاستعداد للصيف', 'صيانة المكيفات المركزية وتعبئة الغاز، وعزل الأسطح قبل موجات الحر.', ['ac', 'finish']],
    ['مايو', 'خزانات المياه والمسابح', 'تنظيف خزانات المياه العلوية وتعقيمها، وصيانة المسابح ومضخاتها.', ['plumb', 'izba']],
    ['يونيو', 'ذروة الحر', 'متابعة أداء المكيفات وفحص لوحة الكهرباء من الأحمال الزائدة.', ['ac', 'elec']],
    ['يوليو', 'متابعة العقار أثناء السفر', 'فحص التسربات والمكيفات بانتظام أثناء غياب الأسرة، وصيانة المسابح.', ['ac', 'plumb', 'home']],
    ['أغسطس', 'الرطوبة والعودة من السفر', 'تنظيف مصارف المكيفات ومعالجة العفن، وتجهيز المنزل لبداية العام الدراسي.', ['ac', 'home']],
    ['سبتمبر', 'الدهانات والتشطيبات', 'تجديد الدهانات وإصلاح الجبس والبلاط بعد الصيف، وتنظيف الخزانات.', ['finish', 'plumb']],
    ['أكتوبر', 'تجهيز العزب قبل الموسم', 'صيانة المسابح والحدائق وأنظمة الري، وفحص المولدات قبل افتتاح الموسم.', ['izba', 'elec']],
    ['نوفمبر', 'بداية موسم البر والأمطار', 'تجهيز الخيام والمجالس، وعزل الأسطح وتصريف مياه الأمطار.', ['izba', 'finish']],
    ['ديسمبر', 'الأمطار والشتاء', 'فحص تسربات الأسطح والنوافذ، وصيانة السخانات والإنارة الخارجية.', ['finish', 'plumb', 'elec']]
  ];
  const monthQA = () => +new Date().toLocaleDateString('en-US', { timeZone: TZ, month: 'numeric' });
  const csvDownload = (name, head, rows) => {
    const csv = '\ufeff' + [head, ...rows].map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  };
  const pill = (st) => `<span class="pill ${st}">${STATUS[st] || st}</span>`;
  const catName = (c) => (S.meta?.categories.find(x => x.code === c) || {}).name || c;
  const stars = (n) => n ? `<span class="rate-show" title="${n} من 5">${Array.from({ length: 5 }, (_, i) => i < n ? ICON('star') : '').join('')}</span>` : '';
  const addr = (p) => [p.area_name, p.municipality].filter(Boolean).join('، ') + (p.zone ? ` · منطقة ${p.zone}` : '') + (p.street ? ` · شارع ${p.street}` : '') + (p.building ? ` · مبنى ${p.building}` : '');
  const mapUrl = (p) => p.lat ? `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}` : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((p.area_name || '') + ' ' + p.municipality + ' قطر')}`;
  const wa = (p, t = '') => `https://wa.me/${String(p).replace(/\D/g, '')}${t ? '?text=' + encodeURIComponent(t) : ''}`;

  function toast(msg, err) {
    $$('.toast').forEach(t => t.remove());
    const t = document.createElement('div'); t.className = 'toast' + (err ? ' err' : ''); t.textContent = msg; t.setAttribute('role', 'status');
    document.body.appendChild(t); setTimeout(() => t.remove(), err ? 4200 : 2800);
  }

  // ---------- الخادم ----------
  const ABORT = new Error('abort'); S.gen = 0;
  async function api(action, p = {}, opts = {}) {
    let res; const g = S.gen;
    if (CFG.demo && window.BTK_DEMO) {
      await new Promise(r => setTimeout(r, 120));
      let data;
      try { data = window.BTK_DEMO.call(action, S.token || null, p); }
      catch (e) { if (/انتهت الجلسة/.test(e.message) && !opts.quiet) { setSession(null, null); go('#/login'); } throw e; }
      if (!opts.any && g !== S.gen) throw ABORT;
      if (data && data.error) throw new Error(data.error);
      return data;
    }
    try {
      res = await fetch(CFG.url + '/rest/v1/rpc/btk', {
        method: 'POST',
        headers: { 'content-type': 'application/json', apikey: CFG.key, Authorization: 'Bearer ' + CFG.key },
        body: JSON.stringify({ action, token: S.token || null, p })
      });
    } catch (e) { throw new Error('تعذّر الاتصال بالخادم، تحقق من الإنترنت ثم أعد المحاولة'); }
    const data = await res.json().catch(() => null);
    if (!opts.any && g !== S.gen) throw ABORT; // انتقل المستخدم إلى صفحة أخرى أثناء التحميل
    if (res.ok && data && data.error) throw new Error(data.error);
    if (!res.ok) {
      const m = (data && data.message) || 'حدث خطأ غير متوقع، أعد المحاولة';
      if (/انتهت الجلسة/.test(m) && !opts.quiet) { setSession(null, null); go('#/login'); }
      throw new Error(m);
    }
    return data;
  }
  function setSession(token, user) {
    S.token = token; S.user = user; LS.set('btk_token', token);
    S.unread = 0; S.lastUnread = -1; S.cache = {};
  }

  // ---------- التوجيه ----------
  const go = (h) => { if (location.hash === h) render(); else location.hash = h; };
  function parseHash() {
    const h = location.hash.replace(/^#/, '') || '/';
    const [path, qs] = h.split('?');
    return { path, parts: path.split('/').filter(Boolean), q: new URLSearchParams(qs || '') };
  }
  const homeOf = (u) => !u ? '#/' : u.role === 'admin' ? '#/admin' : u.role === 'technician' ? '#/tech' : '#/';

  function tabsFor(u) {
    if (u && u.role === 'admin') return [['#/admin', 'gauge', 'لوحة التحكم'], ['#/admin/orders', 'orders', 'الطلبات'], ['#/admin/fin', 'chart', 'المالية'], ['#/admin/hrf', 'team', 'الموظفون'], ['#/account', 'user', 'حسابي']];
    if (u && u.role === 'technician') return [['#/tech', 'orders', 'مهامي'], ['#/mine', 'calendar', 'دوامي وراتبي'], ['#/notifications', 'bell', 'الإشعارات'], ['#/support', 'support', 'الدعم الفني'], ['#/account', 'user', 'حسابي']];
    return [['#/', 'house', 'الرئيسية'], ['#/account', 'user', 'حسابي'], ['#/appointments', 'calendar', 'مواعيد الصيانة'], ['#/orders', 'orders', 'سجل الطلبات'], ['#/support', 'support', 'الدعم الفني']];
  }

  function layout(body, o = {}) {
    const r = parseHash(); const cur = '#' + r.path;
    const tabs = tabsFor(S.user);
    const isOn = (h) => h === cur || (h !== '#/' && h !== '#/admin' && cur.startsWith(h + '/'));
    const dr = S.user ? S.user.role : 'visitor';
    const demoBar = CFG.demo ? `<div class="demo-bar no-print" role="region" aria-label="نسخة العرض"><b>${ICON('gift')} نسخة العرض</b><span class="dl">تنقّل بين الأدوار مباشرة دون كلمات مرور:</span>
        <div class="dr">${[['visitor', 'زائر'], ['customer', 'عميل'], ['technician', 'فني'], ['admin', 'مدير']].map(([k, t]) => `<button type="button" data-demo="${k}" class="${dr === k ? 'on' : ''}" aria-pressed="${dr === k}">${t}</button>`).join('')}</div>
        <button type="button" class="dreset" data-demo-reset title="إعادة بيانات العرض إلى حالتها الأولى" aria-label="إعادة ضبط بيانات العرض">↺<span class="dl"> إعادة الضبط</span></button></div>` : '';
    APP.innerHTML = `${demoBar}
      <header class="topbar">
        <a class="brand" href="${homeOf(S.user)}" aria-label="بيتك وعزبتك، الرئيسية">${ICON('logo')}<span>بيتك وعزبتك<small>أحد منتجات منجز</small></span></a>
        <nav class="desknav" aria-label="التنقل الرئيسي">${tabs.map(([h, , t]) => `<a href="${h}" class="${isOn(h) ? 'on' : ''}">${t}</a>`).join('')}</nav>
        <span class="sp"></span>
        ${S.user ? `<a class="iconbtn" href="#/notifications" aria-label="الإشعارات">${ICON('bell')}<span class="badge ${S.unread ? '' : 'hidden'}" id="nbadge">${S.unread}</span></a>`
                 : `<a class="btn sm" href="#/login">تسجيل الدخول</a>`}
      </header>
      ${o.title ? `<div class="page-title">${o.back ? `<button class="back" data-back aria-label="رجوع">${ICON('back')}</button>` : ''}<h1>${o.title}</h1></div>` : ''}
      <main id="main">${body}</main>
      <footer class="foot">
        <div class="mz">بيتك وعزبتك · أحد منتجات منجز</div>
        <div><a href="privacy.html">سياسة الخصوصية</a> · <a href="terms.html">الشروط والأحكام</a> · <a href="install.html">تثبيت التطبيق</a></div>
        <div>© ${new Date().getFullYear()} منجز لخدمات الأعمال · الدوحة، قطر</div>
      </footer>
      <nav class="tabbar" aria-label="التنقل السفلي">${tabs.map(([h, i, t]) => `<a href="${h}" class="${isOn(h) ? 'on' : ''}">${ICON(i)}<span>${t}</span></a>`).join('')}</nav>`;
    const bk = $('[data-back]'); if (bk) bk.onclick = () => (history.length > 1 ? history.back() : go(homeOf(S.user)));
    window.scrollTo(0, 0);
  }
  const loading = (title, back) => layout('<div class="loader"><i></i></div>', { title, back });
  const errBox = (e) => `<div class="card center"><p>${esc(e.message || e)}</p><button class="btn" onclick="location.reload()">إعادة المحاولة</button></div>`;

  // ---------- نوافذ منبثقة ----------
  function sheet(title, html, onMount) {
    const bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><h2>${title}<button class="back" data-x aria-label="إغلاق">${ICON('x')}</button></h2><div class="sheet-body">${html}</div></div>`;
    document.body.appendChild(bg);
    const close = () => { bg.remove(); document.removeEventListener('keydown', onKey); };
    const onKey = (e) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    bg.addEventListener('click', e => { if (e.target === bg || e.target.closest('[data-x]')) close(); });
    onMount && onMount(bg, close);
    const f = bg.querySelector('input,select,textarea'); if (f && window.innerWidth > 700) f.focus();
    return close;
  }
  function formData(form) {
    const o = {}; new FormData(form).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; }); return o;
  }
  async function submitting(btn, fn) {
    const t = btn.innerHTML; btn.disabled = true; btn.innerHTML = 'جارٍ الحفظ…';
    try { await fn(); } catch (e) { if (e !== ABORT) toast(e.message, true); } finally { btn.disabled = false; btn.innerHTML = t; }
  }
  const phoneField = (name = 'phone', val = '', label = 'رقم الجوال') => `<div class="field"><label for="f-${name}">${label}</label>
      <div class="phone-in"><span>+974</span><input id="f-${name}" name="${name}" type="tel" inputmode="numeric" autocomplete="tel-national" placeholder="5512 3456" maxlength="11" value="${esc(String(val || '').replace(/^\+974/, '').replace(/(\d{4})(\d{4})/, '$1 $2'))}" required></div></div>`;

  // ---------- البيانات الأساسية ----------
  async function loadMeta() {
    S.meta = await api('meta', {}, { quiet: true });
    if (S.token && !S.meta.me) setSession(null, null);
    S.user = S.meta.me || null;
    applyTheme(S.meta.theme);
  }
  function applyTheme(t) {
    const R = document.documentElement.style;
    if (!t || !t.primary) { ['--navy', '--navy-2', '--navy-3', '--gold', '--gold-2'].forEach(k => R.removeProperty(k)); return; }
    const mix = (hex, w, to) => '#' + [1, 3, 5].map(i => Math.round(parseInt(hex.substr(i, 2), 16) * (1 - w) + to * w).toString(16).padStart(2, '0')).join('');
    R.setProperty('--navy', t.primary); R.setProperty('--navy-2', mix(t.primary, .3, 0)); R.setProperty('--navy-3', mix(t.primary, .18, 255));
    R.setProperty('--gold', t.accent); R.setProperty('--gold-2', mix(t.accent, .3, 255));
    const m = document.querySelector('meta[name=theme-color]'); if (m) m.content = t.primary;
  }

  // =============== الواجهات ===============
  const V = {};

  // ---- الرئيسية ----
  V.home = async () => {
    if (S.user && S.user.role === 'admin') return go('#/admin');
    if (S.user && S.user.role === 'technician') return go('#/tech');
    let current = '';
    if (S.user) {
      try {
        const mine = await api('orders_mine');
        S.cache.orders = mine;
        const open = mine.filter(o => !['completed', 'cancelled'].includes(o.status));
        if (open.length) {
          const o = open[0];
          current = `<a class="item" href="#/order/${o.id}" style="border:2px solid var(--gold)">${ICON(o.cat, 'big')}<div class="body"><div class="t">طلبك الحالي · ${esc(o.cat_name)}</div>
            <div class="s">${esc(o.code)} · ${F.day(o.pref_date)}</div></div><div class="end">${pill(o.status)}${o.quote_status === 'pending' ? '<span class="pill gold">عرض سعر بانتظارك</span>' : ''}</div></a>`;
        }
      } catch (e) {}
    }
    const st = S.meta.stats;
    const name = S.user ? S.user.name.split(' ')[0] : '';
    layout(`
      <div class="home-grid">
        <section class="hero" aria-label="بيتك وعزبتك">
          <img class="bg" src="assets/hero.svg" alt="" width="800" height="420">
          <div class="logo-block">${ICON('logo')}<b>بيتك وعزبتك</b><small>راحتك علينا.. وصيانة عقارك مسؤوليتنا</small></div>
          <div class="welcome"><h2>أهلاً بك${name ? ' ' + esc(name) : ''} 👋</h2><p>ما الخدمة التي تحتاجها اليوم؟</p></div>
        </section>
        <div>
          ${current ? `<div style="margin-top:14px">${current}</div>` : ''}
          <div class="search-box"><input type="search" id="hs" placeholder="ابحث عن خدمة: مكيف، تسرب، مسبح، دهان…" aria-label="البحث عن خدمة" autocomplete="off"><div id="hsr" class="list"></div></div>
          <div class="cats">${S.meta.categories.map(c => `<a class="cat" href="#/cat/${c.code}">${ICON(c.code)}<span>${esc(c.name)}</span></a>`).join('')}</div>
          <a class="sos" href="#/new?urgent=1&reset=1">${ICON('timer')}<div class="txt"><b>طوارئ الصيانة</b><span>تسرب، انقطاع كهرباء، مكيف متوقف · فني خلال ساعتين تقريباً</span></div>${ICON('chevron')}</a>
          <div class="cta">${ICON('timer')}<div class="txt"><b>طلب صيانة جديد</b><span>اطلب فنياً الآن وحدد موقعك وموعدك</span></div><a class="btn" href="#/new">ابدأ الآن ${ICON('chevron')}</a></div>
          <a class="banner" href="#/properties">${ICON('building')}<div class="txt"><b>مدير عقاراتي</b><span>إدارة جميع منازلك وعزبك ومتابعة الصيانة</span></div><span class="btn gold sm">عرض التفاصيل ${ICON('chevron')}</span></a>
        </div>
      </div>
      <div class="tools">
        <a class="tool" href="#/estimate">${ICON('chart', 'big')}<b>حاسبة التكلفة</b><span>اعرف التكلفة التقديرية قبل الطلب</span></a>
        <a class="tool" href="#/season">${ICON('calendar', 'big')}<b>تقويم الصيانة القطري</b><span>ماذا يحتاج عقارك هذا الشهر؟</span></a>
        <a class="tool" href="#/packages">${ICON('gift', 'big')}<b>عقود الصيانة الدورية</b><span>زيارات منتظمة وأولوية في الطوارئ</span></a>
      </div>
      ${(() => { const m = SEASON[monthQA() - 1]; return `<a class="card season-now" href="#/season">${ICON('calendar', 'big')}<div><div class="muted small">نصيحة شهر ${m[0]}</div><b>${m[1]}</b><p class="small" style="margin:2px 0 0">${m[2]}</p></div></a>`; })()}
      <div class="section-h"><h2>باقات الصيانة الدورية</h2><a href="#/packages">كل الباقات</a></div>
      <div class="grid2">
        <a class="card pkg" href="#/packages" style="display:block;color:inherit"><h3>باقة العزبة</h3><p class="muted small">زيارات شهرية للمسبح والحديقة والري والمولد، وتجهيز قبل الموسم الشتوي.</p></a>
        <a class="card pkg" href="#/packages" style="display:block;color:inherit"><h3>باقة الفيلا</h3><p class="muted small">ست زيارات وقائية سنوياً، وتنظيف المكيفات ثلاث مرات، وأولوية في الطوارئ.</p></a>
      </div>
      <div class="kpis" style="margin-top:6px">
        <div class="kpi"><span>فنيون معتمدون</span><b>${st.technicians}</b></div>
        <div class="kpi"><span>طلبات منجزة</span><b>${st.completed}</b></div>
        <div class="kpi"><span>تقييم العملاء</span><b>${st.rating ? st.rating + ' / 5' : 'جديد'}</b></div>
        <div class="kpi gold"><span>تغطية</span><b>8 بلديات</b></div>
      </div>
      <div id="home-reviews"></div>
      ${installTip()}
    `);
    bindInstall();
    if (S.meta.office) api('reviews_public', {}, { quiet: true }).then(rv => { const el = $('#home-reviews'); if (!el || !rv.length) return;
      el.innerHTML = `<div class="section-h"><h2>آراء عملائنا</h2></div><div class="reviews">${rv.slice(0, 6).map(x => `<figure class="card review">${stars(x.rating)}<blockquote>«${esc(x.review)}»</blockquote><figcaption><b>${esc(x.name)}</b> · ${esc(x.cat)} · ${esc(x.muni)}</figcaption></figure>`).join('')}</div>`; }).catch(() => {});
    const hs = $('#hs'), hr = $('#hsr');
    if (hs) hs.oninput = () => {
      const q = hs.value.trim(); if (q.length < 2) { hr.innerHTML = ''; return; }
      const hit = S.meta.services.filter(sv => sv.name.includes(q) || catName(sv.cat).includes(q)).slice(0, 6);
      hr.innerHTML = hit.length ? hit.map(sv => `<a class="item" href="#/new?cat=${sv.cat}&s=${sv.id}">${ICON(sv.cat, 'big')}<div class="body"><div class="t">${esc(sv.name)}</div><div class="s">${esc(catName(sv.cat))} · يبدأ من ${F.money(sv.price_from)}</div></div><span class="btn sm">اطلب</span></a>`).join('')
        : `<div class="notice">لم نجد خدمة بهذا الاسم. <a href="#/support?msg=${encodeURIComponent('أحتاج خدمة: ' + q)}">أرسل لنا طلبك</a> وسنتواصل معك.</div>`;
    };
  };

  function installTip() {
    const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
    if (standalone) return '';
    return `<div class="notice blue install-tip no-print">${ICON('download')}<div class="grow" style="flex:1">ثبّت «بيتك وعزبتك» على جوالك أو جهازك لتصلك التنبيهات وتفتحه بلمسة واحدة.</div>
      <button class="btn sm ${S.installEvt ? '' : 'hidden'}" data-install>تثبيت</button><a class="btn sm ghost ${S.installEvt ? 'hidden' : ''}" href="install.html">الطريقة</a></div>`;
  }
  function bindInstall() {
    $$('[data-install]').forEach(b => b.onclick = async () => { if (!S.installEvt) return go('install.html'); S.installEvt.prompt(); await S.installEvt.userChoice.catch(() => {}); S.installEvt = null; render(); });
  }

  // ---- صفحة الفئة ----
  V.cat = async (r) => {
    const c = S.meta.categories.find(x => x.code === r.parts[1]);
    if (!c) return go('#/');
    const sv = S.meta.services.filter(x => x.cat === c.code);
    layout(`
      <div class="card" style="display:flex;gap:14px;align-items:center">${ICON(c.code, 'big')}<div><h2 style="margin:0">${esc(c.name)}</h2><p class="muted" style="margin:0">${esc(c.short)}</p></div></div>
      <div class="notice">رسوم الزيارة والفحص <b>${F.money(c.visit_fee)}</b> تُخصم من قيمة العمل عند التنفيذ، والأسعار التالية تقديرية تبدأ منها الخدمة ويؤكدها الفني بعد المعاينة.</div>
      <div class="list">${sv.map(s => `<a class="item" href="#/new?cat=${c.code}&s=${s.id}"><div class="body"><div class="t">${esc(s.name)}</div><div class="s">يبدأ من ${F.money(s.price_from)}</div></div><span class="btn sm">اطلب</span></a>`).join('')}</div>
      <div style="margin-top:14px"><a class="btn block gold" href="#/new?cat=${c.code}">طلب خدمة أخرى في ${esc(c.name)}</a></div>
    `, { title: esc(c.name), back: true });
    $('.item .ic.big, .card .ic.big') && ($('.card .ic').style.cssText = 'width:64px;height:64px');
  };

  // ---- معالج الطلب الجديد ----
  V.new = async (r) => {
    if (!S.user) return go('#/login?next=' + encodeURIComponent('#/new' + (r.q.toString() ? '?' + r.q : '')));
    if (S.user.role !== 'customer') { layout(`<div class="card">إنشاء الطلبات متاح لحسابات العملاء. يمكن للإدارة متابعة كل الطلبات من لوحة التحكم.</div>`, { title: 'طلب صيانة جديد', back: true }); return; }
    if (!S.wizard || r.q.get('reset') || r.q.get('cat') || r.q.get('prop') || r.q.get('urgent')) {
      S.wizard = { step: 1, cat: r.q.get('cat') || '', service_id: r.q.get('s') ? +r.q.get('s') : null, description: '', urgent: r.q.get('urgent') === '1', property_id: r.q.get('prop') ? +r.q.get('prop') : null, pref_date: addDays(todayQA(), 1), pref_slot: '', payment_method: 'cash' };
      if (S.wizard.cat) S.wizard.step = 2;
      if (r.q.toString()) history.replaceState(null, '', '#/new');
    }
    loading('طلب صيانة جديد', true);
    let props;
    try { props = await api('properties'); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    S.cache.props = props;
    wizardRender();
  };
  function wizardRender() {
    const W = S.wizard; const props = S.cache.props || [];
    const steps = ['الخدمة', 'الوصف', 'العقار', 'الموعد', 'المراجعة'];
    const head = `<div class="steps" aria-label="الخطوة ${W.step} من 5">${steps.map((s, i) => `<i class="${i < W.step ? 'on' : ''}" title="${s}"></i>`).join('')}</div><p class="muted small">الخطوة ${W.step} من 5 · ${steps[W.step - 1]}</p>`;
    let body = '';
    const cat = S.meta.categories.find(c => c.code === W.cat);
    if (W.step === 1) {
      body = `${W.urgent ? `<div class="notice urgent-note">${ICON('timer')} طلب طارئ: نرسل أقرب فني متاح خلال ساعتين تقريباً، برسوم إضافية ${F.money(S.meta.settings.urgent_fee)}.</div>` : ''}<h2>ما نوع الخدمة؟</h2><div class="choices">${S.meta.categories.map(c => `<button type="button" class="choice ${W.cat === c.code ? 'on' : ''}" data-cat="${c.code}">${ICON(c.code)}<b>${esc(c.name)}</b><span>زيارة ${F.money(c.visit_fee)}</span></button>`).join('')}</div>`;
    } else if (W.step === 2) {
      const sv = S.meta.services.filter(s => s.cat === W.cat);
      body = `<h2>${esc(cat.name)}</h2>
        <div class="field"><label>الخدمة المطلوبة</label><div class="choices">${sv.map(s => `<button type="button" class="choice ${W.service_id === s.id ? 'on' : ''}" data-sv="${s.id}"><b>${esc(s.name)}</b><span>يبدأ من ${F.money(s.price_from)}</span></button>`).join('')}
          <button type="button" class="choice ${W.service_id === null ? 'on' : ''}" data-sv=""><b>خدمة أخرى</b><span>أوضحها في الوصف</span></button></div></div>
        <div class="field"><label for="w-desc">صف المشكلة أو العمل المطلوب</label><textarea id="w-desc" maxlength="1500" placeholder="مثال: المكيف في غرفة النوم لا يبرد ويصدر صوتاً عالياً منذ يومين">${esc(W.description)}</textarea>
          <div class="hint">كلما كان الوصف أوضح استعد الفني بالقطع والأدوات المناسبة.</div></div>
        <label class="check"><input type="checkbox" id="w-urgent" ${W.urgent ? 'checked' : ''}><span><b>طلب طارئ</b> خلال ساعتين تقريباً (رسوم إضافية ${F.money(S.meta.settings.urgent_fee)})</span></label>`;
    } else if (W.step === 3) {
      body = `<h2>أين نقدم الخدمة؟</h2>
        ${props.length ? `<div class="choices">${props.map(p => `<button type="button" class="choice ${W.property_id === p.id ? 'on' : ''}" data-prop="${p.id}"><b>${esc(p.name)}</b><span>${KINDS[p.kind]} · ${esc(p.municipality)}</span></button>`).join('')}</div>` : '<div class="notice blue">أضف عقارك الأول، ويُحفظ في «مدير عقاراتي» لطلباتك القادمة.</div>'}
        <button type="button" class="btn ghost block" style="margin-top:12px" data-addprop>${ICON('plus')} إضافة عقار جديد</button>`;
    } else if (W.step === 4) {
      const t = todayQA();
      body = `<h2>متى يناسبك؟</h2>
        <div class="field"><label for="w-date">التاريخ</label><input type="date" id="w-date" min="${t}" max="${addDays(t, 60)}" value="${W.pref_date}"></div>
        <div class="field"><label>الفترة</label><div class="choices">${(W.urgent ? ['في أقرب وقت', ...SLOTS] : SLOTS).map(s => `<button type="button" class="choice ${W.pref_slot === s ? 'on' : ''}" data-slot="${esc(s)}"><b>${esc(s)}</b></button>`).join('')}</div></div>
        <p class="muted small">${esc(S.meta.settings.working_hours)}</p>`;
    } else {
      const p = props.find(x => x.id === W.property_id) || {};
      const sv = S.meta.services.find(s => s.id === W.service_id);
      const far = S.meta.settings.far_municipalities.includes(p.municipality);
      const urgentFee = W.urgent ? +S.meta.settings.urgent_fee : 0, distFee = far ? +S.meta.settings.distance_fee : 0;
      body = `<h2>راجع طلبك</h2>
        <div class="card"><dl class="kv"><dt>الخدمة</dt><dd>${esc(cat.name)}${sv ? ' · ' + esc(sv.name) : ''}</dd><dt>العقار</dt><dd>${esc(p.name)} · ${esc(addr(p))}</dd>
          <dt>الموعد</dt><dd>${F.day(W.pref_date)} · ${esc(W.pref_slot)}</dd><dt>الوصف</dt><dd>${esc(W.description)}</dd>${W.urgent ? '<dt>الأولوية</dt><dd><span class="pill urgent">طارئ</span></dd>' : ''}</dl></div>
        <div class="card"><h3>التكلفة التقديرية</h3><table class="inv"><tr><td>رسوم الزيارة والفحص</td><td>${F.money(cat.visit_fee)}</td></tr>
          ${urgentFee ? `<tr><td>رسوم الطلب الطارئ</td><td>${F.money(urgentFee)}</td></tr>` : ''}${distFee ? `<tr><td>رسوم المسافة (${esc(p.municipality)})</td><td>${F.money(distFee)}</td></tr>` : ''}
          <tr class="total"><td>المستحق عند الزيارة</td><td>${F.money(+cat.visit_fee + urgentFee + distFee)}</td></tr></table>
          <p class="muted small" style="margin:8px 0 0">${sv ? `قيمة «${esc(sv.name)}» تبدأ من ${F.money(sv.price_from)}، ` : ''}وأي أعمال أو قطع إضافية يرسلها الفني عرضَ سعر لا يُنفَّذ إلا بموافقتك.</p></div>
        <div class="field"><label>طريقة الدفع</label><div class="choices">
          <button type="button" class="choice ${W.payment_method === 'cash' ? 'on' : ''}" data-pay="cash"><b>نقداً عند الزيارة</b></button>
          <button type="button" class="choice ${W.payment_method === 'card' ? 'on' : ''}" data-pay="card"><b>بطاقة عند الزيارة</b><span>NAPS أو فيزا أو ماستركارد</span></button></div></div>
        <p class="muted small">${esc(S.meta.settings.cancel_note)}</p>`;
    }
    const next = W.step < 5 ? `<button class="btn grow" data-next>التالي</button>` : `<button class="btn gold grow" data-submit>${ICON('check')} تأكيد الطلب</button>`;
    $('#main').innerHTML = `${head}<div id="wbody">${body}</div><div class="row" style="margin-top:18px">${W.step > 1 ? '<button class="btn ghost" data-prev>السابق</button>' : ''}${next}</div>`;
    const m = $('#main');
    m.onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.cat !== undefined) { W.cat = b.dataset.cat; W.service_id = null; W.step = 2; return wizardRender(); }
      if (b.dataset.sv !== undefined) { W.service_id = b.dataset.sv ? +b.dataset.sv : null; $$('[data-sv]').forEach(x => x.classList.toggle('on', x === b)); return; }
      if (b.dataset.prop) { W.property_id = +b.dataset.prop; $$('[data-prop]').forEach(x => x.classList.toggle('on', x === b)); return; }
      if (b.dataset.slot) { W.pref_slot = b.dataset.slot; $$('[data-slot]').forEach(x => x.classList.toggle('on', x === b)); return; }
      if (b.dataset.pay) { W.payment_method = b.dataset.pay; $$('[data-pay]').forEach(x => x.classList.toggle('on', x === b)); return; }
      if (b.hasAttribute('data-addprop')) return propertyForm(null, async (p) => { S.cache.props = await api('properties'); W.property_id = p.id; wizardRender(); });
      if (b.hasAttribute('data-prev')) { collect(); W.step--; return wizardRender(); }
      if (b.hasAttribute('data-next')) {
        collect();
        const err = W.step === 1 && !W.cat ? 'اختر نوع الخدمة' : W.step === 2 && W.description.length < 5 ? 'صف المشكلة باختصار حتى يستعد الفني' : W.step === 3 && !W.property_id ? 'اختر العقار أو أضف عقاراً جديداً' : W.step === 4 && (!W.pref_date || !W.pref_slot) ? 'اختر التاريخ والفترة المناسبة' : '';
        if (err) return toast(err, true);
        W.step++; return wizardRender();
      }
      if (b.hasAttribute('data-submit')) {
        await submitting(b, async () => {
          const o = await api('order_create', { cat: W.cat, service_id: W.service_id, description: W.description, urgent: W.urgent, property_id: W.property_id, pref_date: W.pref_date, pref_slot: W.pref_slot, payment_method: W.payment_method });
          S.wizard = null; toast('تم إرسال طلبك ' + o.code); go('#/order/' + o.id);
        });
      }
    };
    function collect() {
      if ($('#w-desc')) W.description = $('#w-desc').value.trim();
      if ($('#w-urgent')) { W.urgent = $('#w-urgent').checked; if (!W.urgent && W.pref_slot === 'في أقرب وقت') W.pref_slot = ''; }
      if ($('#w-date')) W.pref_date = $('#w-date').value;
    }
    window.scrollTo(0, 0);
  }

  // ---- العقارات ----
  function propertyForm(p, onSaved) {
    p = p || { kind: 'villa', municipality: 'الدوحة' };
    sheet(p.id ? 'تعديل العقار' : 'إضافة عقار', `
      <form id="pf" novalidate>
        <div class="field"><label>نوع العقار</label><div class="choices" style="grid-template-columns:repeat(auto-fill,minmax(96px,1fr))">${Object.entries(KINDS).map(([k, v]) => `<button type="button" class="choice ${p.kind === k ? 'on' : ''}" data-kind="${k}"><b>${v}</b></button>`).join('')}</div><input type="hidden" name="kind" value="${p.kind}"></div>
        <div class="field"><label for="p-name">اسم العقار</label><input id="p-name" name="name" type="text" maxlength="60" placeholder="مثال: فيلا الدفنة أو عزبة الشمال" value="${esc(p.name)}" required></div>
        <div class="grid2"><div class="field"><label for="p-muni">البلدية</label><select id="p-muni" name="municipality">${MUNIS.map(m => `<option ${p.municipality === m ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
          <div class="field"><label for="p-area">المنطقة</label><input id="p-area" name="area_name" type="text" maxlength="60" placeholder="مثال: الدفنة، الوكير، الرويس" value="${esc(p.area_name)}"></div></div>
        <div class="field"><label>العنوان الوطني (اللوحة الزرقاء)</label><div class="row">
          <input name="zone" type="text" inputmode="numeric" maxlength="3" placeholder="المنطقة" value="${esc(p.zone)}" style="flex:1;min-width:0" aria-label="رقم المنطقة">
          <input name="street" type="text" inputmode="numeric" maxlength="4" placeholder="الشارع" value="${esc(p.street)}" style="flex:1;min-width:0" aria-label="رقم الشارع">
          <input name="building" type="text" inputmode="numeric" maxlength="4" placeholder="المبنى" value="${esc(p.building)}" style="flex:1;min-width:0" aria-label="رقم المبنى"></div>
          <div class="hint">اختياري للعزب والاستراحات خارج المدن؛ يكفي تحديد الموقع.</div></div>
        <div class="field"><button type="button" class="btn ghost block" data-geo>${ICON('pin')} <span>${p.lat ? 'تم حفظ الموقع · تحديث' : 'تحديد موقعي الحالي على الخريطة'}</span></button>
          <input type="hidden" name="lat" value="${p.lat ?? ''}"><input type="hidden" name="lng" value="${p.lng ?? ''}"></div>
        <div class="grid2"><div class="field"><label for="p-ac">عدد المكيفات</label><input id="p-ac" name="ac_units" type="number" min="0" max="200" value="${p.ac_units ?? ''}"></div>
          <div class="field"><label for="p-notes">ملاحظات للفني</label><input id="p-notes" name="notes" type="text" maxlength="500" placeholder="مثال: البوابة الخلفية، يوجد حارس" value="${esc(p.notes)}"></div></div>
        <button class="btn block" type="submit">${p.id ? 'حفظ التعديلات' : 'إضافة العقار'}</button>
      </form>`, (bg, close) => {
      const f = $('#pf', bg);
      f.onclick = (e) => {
        const k = e.target.closest('[data-kind]'); if (k) { f.kind.value = k.dataset.kind; $$('[data-kind]', f).forEach(x => x.classList.toggle('on', x === k)); }
        const g = e.target.closest('[data-geo]');
        if (g) {
          if (!navigator.geolocation) return toast('المتصفح لا يدعم تحديد الموقع', true);
          g.querySelector('span:last-child').textContent = 'جارٍ تحديد الموقع…';
          navigator.geolocation.getCurrentPosition(pos => { f.lat.value = pos.coords.latitude.toFixed(6); f.lng.value = pos.coords.longitude.toFixed(6); g.querySelector('span:last-child').textContent = 'تم تحديد الموقع ✓'; },
            () => { g.querySelector('span:last-child').textContent = 'تعذّر تحديد الموقع، اسمح بالوصول ثم أعد المحاولة'; }, { enableHighAccuracy: true, timeout: 15000 });
        }
      };
      f.onsubmit = (e) => { e.preventDefault(); const b = f.querySelector('[type=submit]'); submitting(b, async () => { const d = formData(f); if (p.id) d.id = p.id; const saved = await api('property_save', d); close(); toast('تم حفظ العقار'); onSaved && onSaved(saved); }); };
    });
  }
  V.properties = async () => {
    if (!S.user) return go('#/login?next=%23%2Fproperties');
    loading('مدير عقاراتي', true);
    let props; try { props = await api('properties'); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    S.cache.props = props;
    const spent = props.reduce((a, p) => a + +p.spent, 0), orders = props.reduce((a, p) => a + +p.orders_count, 0);
    $('#main').innerHTML = `
      <div class="kpis"><div class="kpi"><span>العقارات</span><b>${props.length}</b></div><div class="kpi"><span>طلبات الصيانة</span><b>${orders}</b></div><div class="kpi gold" style="grid-column:span 2"><span>إجمالي تكلفة الصيانة</span><b>${F.money(spent)}</b></div></div>
      <button class="btn gold block" data-add style="margin-bottom:14px">${ICON('plus')} إضافة عقار</button>
      ${props.length ? `<div class="list">${props.map(p => `<div class="card"><div class="row"><div class="grow"><h3 style="margin:0">${esc(p.name)} <span class="pill">${KINDS[p.kind]}</span></h3><div class="muted small">${ICON('pin')} ${esc(addr(p))}</div></div></div>
        <dl class="kv small" style="margin:10px 0"><dt>الطلبات</dt><dd>${p.orders_count}</dd><dt>تكلفة الصيانة</dt><dd>${F.money(p.spent)}</dd><dt>آخر طلب</dt><dd>${p.last_order ? F.date(p.last_order) : 'لا يوجد'}</dd>${p.ac_units ? `<dt>المكيفات</dt><dd>${p.ac_units}</dd>` : ''}</dl>
        <div class="row"><a class="btn sm" href="#/new?prop=${p.id}">طلب صيانة</a><a class="btn sm ghost" href="#/report/${p.id}">${ICON('chart')} تقرير الصيانة</a><button class="btn sm ghost" data-edit="${p.id}">تعديل</button><a class="btn sm ghost" href="${mapUrl(p)}" target="_blank" rel="noopener">الخريطة</a><button class="btn sm danger" data-del="${p.id}">حذف</button></div></div>`).join('')}</div>`
        : `<div class="empty">${ICON('house')}<p>لم تُضف أي عقار بعد. أضف منزلك أو عزبتك لتطلب الصيانة بسرعة وتتابع تكاليفها.</p></div>`}`;
    $('#main').onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-add')) propertyForm(null, () => render());
      if (b.dataset.edit) propertyForm(props.find(p => p.id === +b.dataset.edit), () => render());
      if (b.dataset.del && confirm('حذف هذا العقار من قائمتك؟')) { try { await api('property_delete', { id: +b.dataset.del }); toast('تم حذف العقار'); render(); } catch (er) { toast(er.message, true); } }
    };
  };

  // ---- الطلبات والمواعيد ----
  const orderItem = (o, who) => `<a class="item" href="#/order/${o.id}">${ICON(o.cat, 'big')}<div class="body"><div class="t">${esc(o.cat_name)}${o.service ? ' · ' + esc(o.service) : ''}</div>
      <div class="s">${esc(o.code)} · ${esc(o.property.name)} · ${esc(o.property.municipality)}</div>
      <div class="s">${F.day(o.pref_date)} · ${esc(o.pref_slot)}</div>${who === 'admin' ? `<div class="s">${esc(o.customer.name)} · ${F.phoneHtml(o.customer.phone)}</div>` : ''}</div>
      <div class="end">${pill(o.status)}${o.urgent ? '<span class="pill urgent">طارئ</span>' : ''}${o.quote_status === 'pending' ? '<span class="pill gold">عرض سعر</span>' : ''}${o.total != null ? `<span class="money">${F.money(o.total)}</span>` : ''}</div></a>`;

  V.orders = async (r) => {
    if (!S.user) return go('#/login?next=%23%2Forders');
    loading('سجل الطلبات');
    let list; try { list = await api('orders_mine'); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    const tab = r.q.get('t') || 'open';
    const groups = { open: list.filter(o => !['completed', 'cancelled'].includes(o.status)), completed: list.filter(o => o.status === 'completed'), cancelled: list.filter(o => o.status === 'cancelled') };
    $('#main').innerHTML = `<div class="tabs" role="tablist">${[['open', 'الجارية'], ['completed', 'المكتملة'], ['cancelled', 'الملغاة']].map(([k, t]) => `<button role="tab" class="${tab === k ? 'on' : ''}" data-t="${k}">${t} (${groups[k].length})</button>`).join('')}</div>
      ${groups[tab].length ? `<div class="list">${groups[tab].map(o => orderItem(o)).join('')}</div>` : `<div class="empty">${ICON('orders')}<p>لا توجد طلبات هنا.</p><a class="btn" href="#/new?reset=1">طلب صيانة جديد</a></div>`}`;
    $$('[data-t]').forEach(b => b.onclick = () => go('#/orders?t=' + b.dataset.t));
  };

  V.appointments = async () => {
    if (!S.user) return go('#/login?next=%23%2Fappointments');
    loading('مواعيد الصيانة');
    let list; try { list = await api('orders_mine'); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    const up = list.filter(o => !['completed', 'cancelled'].includes(o.status)).sort((a, b) => a.pref_date.localeCompare(b.pref_date));
    $('#main').innerHTML = up.length ? `<div class="list">${up.map(o => {
      const d = new Date(o.pref_date + 'T12:00:00+03:00');
      return `<a class="item" href="#/order/${o.id}"><div style="min-width:64px;text-align:center;background:var(--navy);color:#fff;border-radius:14px;padding:8px 6px">
        <div style="font-size:1.6rem;font-weight:700;line-height:1">${d.toLocaleDateString('en-GB', { timeZone: TZ, day: '2-digit' })}</div><div class="small">${d.toLocaleDateString(LOC, { timeZone: TZ, month: 'long' })}</div></div>
        <div class="body"><div class="t">${esc(o.cat_name)}</div><div class="s">${d.toLocaleDateString(LOC, { timeZone: TZ, weekday: 'long' })} · ${esc(o.pref_slot)}</div><div class="s">${esc(o.property.name)} · ${esc(o.code)}</div>
        ${o.technician ? `<div class="s">الفني: ${esc(o.technician.name)}</div>` : ''}</div><div class="end">${pill(o.status)}</div></a>`; }).join('')}</div>
      <div class="notice blue" style="margin-top:14px">لتأجيل موعد تواصل معنا من صفحة الطلب أو من «الدعم الفني»، ونرسل لك تذكيراً قبل كل زيارة.</div>`
      : `<div class="empty">${ICON('calendar')}<p>لا توجد مواعيد صيانة قادمة.</p><a class="btn" href="#/new?reset=1">احجز موعد صيانة</a></div>`;
  };

  // ---- تفاصيل الطلب (للعميل والفني والإدارة) ----
  V.order = async (r) => {
    if (!S.user) return go('#/login?next=' + encodeURIComponent('#/order/' + r.parts[1]));
    loading('تفاصيل الطلب', true);
    let o; try { o = await api('order_get', { id: +r.parts[1] }); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    S.cache.order = o;
    const role = S.user.role, isCust = role === 'customer', isTech = role === 'technician', isAdm = role === 'admin';
    const idx = FLOW.indexOf(o.status);
    const stepper = o.status === 'cancelled' ? `<div class="notice">أُلغي هذا الطلب${o.cancel_reason ? ': ' + esc(o.cancel_reason) : ''}.</div>`
      : `<div class="stepper">${FLOW.map((s, i) => `<div class="${i < idx || o.status === 'completed' ? 'done' : i === idx ? 'now' : ''}"><i>${i < idx || o.status === 'completed' ? '✓' : i + 1}</i>${STATUS[s]}</div>`).join('')}</div>`;
    const p = o.property;
    const quoteBox = o.quote_status === 'pending' ? `<div class="card quote"><h3>عرض سعر إضافي ${F.money(o.quote_amount)}</h3><p>${esc(o.quote_note)}</p>
        ${isCust ? `<div class="row"><button class="btn ok grow" data-q="1">${ICON('check')} موافقة</button><button class="btn danger grow" data-q="0">اعتذار</button></div>` : '<p class="muted small">بانتظار موافقة العميل.</p>'}</div>`
      : o.quote_status !== 'none' ? `<div class="notice ${o.quote_status === 'approved' ? 'blue' : ''}">عرض السعر الإضافي ${F.money(o.quote_amount)}: ${o.quote_status === 'approved' ? 'تمت الموافقة' : 'اعتذر العميل'} · ${esc(o.quote_note)}</div>` : '';
    const person = (x, label) => x ? `<div class="card tech-card"><div class="avatar">${esc(F.initials(x.name))}</div><div class="grow" style="flex:1"><div class="muted small">${label}</div><b>${esc(x.name)}</b> ${x.rating ? stars(Math.round(x.rating)) + ` <span class="small muted">${x.rating}</span>` : ''}<div class="small">${F.phoneHtml(x.phone)}</div></div>
        <a class="iconbtn" href="tel:${esc(x.phone)}" aria-label="اتصال">${ICON('phone')}</a><a class="iconbtn" style="color:#1faa53" href="${wa(x.phone, 'بخصوص الطلب ' + o.code)}" target="_blank" rel="noopener" aria-label="واتساب">${ICON('whatsapp')}</a></div>` : '';
    const total = o.total ?? (+o.estimate + (o.quote_status === 'approved' ? +o.quote_amount : 0));
    const invoice = `<div class="card" id="invoice"><div class="row"><h3 class="grow" style="margin:0">${o.status === 'completed' ? 'الفاتورة' : 'التكلفة'}</h3>${o.status === 'completed' ? `<button class="btn sm ghost no-print" data-print>${ICON('print')} طباعة</button>` : ''}</div>
      <p class="muted small" style="margin:4px 0 8px">${esc(o.code)} · ${F.dt(o.completed_at || o.created_at)}</p>
      <table class="inv"><tr><td>رسوم الزيارة والفحص · ${esc(o.cat_name)}</td><td>${F.money(o.visit_fee)}</td></tr>
      ${+o.urgent_fee ? `<tr><td>رسوم الطلب الطارئ</td><td>${F.money(o.urgent_fee)}</td></tr>` : ''}${+o.distance_fee ? `<tr><td>رسوم المسافة</td><td>${F.money(o.distance_fee)}</td></tr>` : ''}
      ${o.quote_status === 'approved' ? `<tr><td>أعمال إضافية معتمدة</td><td>${F.money(o.quote_amount)}</td></tr>` : ''}
      <tr class="total"><td>${o.status === 'completed' ? 'الإجمالي' : 'الإجمالي التقديري'}</td><td>${F.money(total)}</td></tr></table>
      <p class="small muted" style="margin:8px 0 0">الدفع: ${o.payment_method === 'card' ? 'بطاقة عند الزيارة' : 'نقداً عند الزيارة'}${o.status === 'completed' ? ' · ' + (o.paid ? '<b style="color:var(--ok)">مدفوع</b>' : '<b style="color:var(--warn)">بانتظار التحصيل</b>') : ''}</p></div>`;
    let actions = '';
    if (isCust && ['new', 'assigned'].includes(o.status)) actions += `<button class="btn danger" data-cancel>إلغاء الطلب</button>`;
    if (isCust && o.status === 'completed' && !o.rating) actions += `<button class="btn gold" data-rate>${ICON('star')} قيّم الخدمة</button>`;
    if (isCust && ['completed', 'cancelled'].includes(o.status)) actions += `<a class="btn ghost" href="#/new?cat=${o.cat}${o.service_id ? '&s=' + o.service_id : ''}&prop=${p.id}">إعادة الطلب</a>`;
    if (isTech && o.status === 'assigned') actions += `<button class="btn" data-st="on_way">أنا في الطريق</button>`;
    if (isTech && ['assigned', 'on_way'].includes(o.status)) actions += `<button class="btn ${o.status === 'on_way' ? '' : 'ghost'}" data-st="in_progress">بدء العمل</button>`;
    if (isTech && ['on_way', 'in_progress'].includes(o.status) && o.quote_status !== 'pending') actions += `<button class="btn ghost" data-quote>إرسال عرض سعر إضافي</button><button class="btn ok" data-done>${ICON('check')} إنهاء المهمة</button>`;
    if ((isTech || isAdm) && !['completed', 'cancelled'].includes(o.status)) actions += `<a class="btn ghost" href="${mapUrl(p)}" target="_blank" rel="noopener">${ICON('pin')} الملاحة إلى الموقع</a>`;
    if (isAdm && ['new', 'assigned'].includes(o.status)) actions += `<button class="btn" data-assign>${o.technician ? 'إعادة الإسناد' : 'إسناد إلى فني'}</button>`;
    if (isAdm && !['completed', 'cancelled'].includes(o.status)) actions += `<button class="btn danger" data-cancel>إلغاء الطلب</button>`;
    if (isAdm && o.status === 'completed' && !o.paid) actions += `<button class="btn ok" data-paid>تأكيد التحصيل</button>`;

    $('#main').innerHTML = `
      <div class="card"><div class="row"><div class="grow"><div class="muted small">${esc(o.code)} · ${F.dt(o.created_at)}</div><h2 style="margin:2px 0">${esc(o.cat_name)}${o.service ? ' · ' + esc(o.service) : ''}</h2></div><div>${pill(o.status)} ${o.urgent ? '<span class="pill urgent">طارئ</span>' : ''}</div></div>${stepper}</div>
      ${quoteBox}
      ${actions ? `<div class="row no-print" style="margin-bottom:12px">${actions}</div>` : ''}
      <div class="grid2"><div>
        ${isCust ? (o.technician ? person(o.technician, 'الفني المسؤول') : '<div class="notice blue">نعمل على تعيين أنسب فني لطلبك، وستصلك رسالة فور التعيين.</div>') : person(o.customer, 'العميل')}
        ${isAdm && o.technician ? person(o.technician, 'الفني المسؤول') : ''}
        <div class="card"><h3>تفاصيل الطلب</h3><dl class="kv"><dt>الموعد</dt><dd>${F.day(o.pref_date)} · ${esc(o.pref_slot)}</dd><dt>العقار</dt><dd>${esc(p.name)} (${KINDS[p.kind]})</dd><dt>العنوان</dt><dd>${esc(addr(p))}</dd><dt>الوصف</dt><dd>${esc(o.description)}</dd>
          ${o.work_summary ? `<dt>العمل المنجز</dt><dd>${esc(o.work_summary)}</dd>` : ''}${o.rating ? `<dt>التقييم</dt><dd>${stars(o.rating)} ${o.review ? '· ' + esc(o.review) : ''}</dd>` : ''}</dl></div>
        ${invoice}
      </div><div>
        <div class="card"><h3>${ICON('chat')} المحادثة</h3><div class="chat" id="chat">${o.messages.length ? o.messages.map(m => `<div class="msg ${m.mine ? 'mine' : ''}">${esc(m.body)}<small>${m.mine ? 'أنت' : esc(m.by) + ' · ' + ROLE[m.by_role]} · ${F.time(m.at)}</small></div>`).join('') : '<p class="muted small">ابدأ المحادثة حول هذا الطلب، وتصل رسائلك للطرف الآخر فوراً.</p>'}</div>
          ${o.status !== 'cancelled' ? `<form class="chat-in" id="chatf"><input name="body" type="text" maxlength="1000" placeholder="اكتب رسالتك…" aria-label="الرسالة" autocomplete="off"><button class="btn" aria-label="إرسال">${ICON('send')}</button></form>` : ''}</div>
        <div class="card"><h3>سجل الطلب</h3><ul class="track">${o.events.map((e, i) => `<li class="${i === o.events.length - 1 ? 'now' : 'done'}"><span class="dot"></span><b>${esc(e.note || e.kind)}</b><small>${F.dt(e.at)}${e.by ? ' · ' + esc(e.by) : ''}</small></li>`).join('')}</ul></div>
      </div></div>`;
    const ch = $('#chat'); if (ch) ch.scrollTop = ch.scrollHeight;
    const reload = () => V.order(r);
    const cf = $('#chatf'); if (cf) cf.onsubmit = async (e) => { e.preventDefault(); const v = cf.body.value.trim(); if (!v) return; cf.body.value = ''; try { await api('message_send', { id: o.id, body: v }); reload(); } catch (er) { toast(er.message, true); } };
    $('#main').onclick = async (e) => {
      const b = e.target.closest('button'); if (!b || b.form) return;
      const run = (fn, msg) => submitting(b, async () => { await fn(); msg && toast(msg); reload(); });
      if (b.dataset.q !== undefined) run(() => api('quote_respond', { id: o.id, approve: b.dataset.q === '1' }), b.dataset.q === '1' ? 'تمت الموافقة على العرض' : 'تم إبلاغ الفني باعتذارك');
      if (b.hasAttribute('data-print')) window.print();
      if (b.dataset.st) run(() => api('job_status', { id: o.id, status: b.dataset.st }), 'تم تحديث حالة المهمة وإبلاغ العميل');
      if (b.hasAttribute('data-paid')) run(() => api('order_mark_paid', { id: o.id }), 'تم تأكيد التحصيل');
      if (b.hasAttribute('data-cancel')) sheet('إلغاء الطلب', `<form id="cx"><div class="field"><label for="cx-r">سبب الإلغاء</label><select id="cx-r" name="reason"><option>لم أعد بحاجة إلى الخدمة</option><option>حُلّت المشكلة</option><option>الموعد غير مناسب</option><option>طلبت بالخطأ</option><option>سبب آخر</option></select></div><button class="btn danger block">تأكيد الإلغاء</button></form>`,
        (bg, close) => { $('#cx', bg).onsubmit = (ev) => { ev.preventDefault(); submitting(ev.submitter || $('#cx button', bg), async () => { await api('order_cancel', { id: o.id, reason: $('#cx-r', bg).value }); close(); toast('أُلغي الطلب'); reload(); }); }; });
      if (b.hasAttribute('data-rate')) sheet('قيّم الخدمة', `<form id="rt"><p class="center">كيف كانت تجربتك مع ${esc(o.technician?.name || 'الفني')}؟</p><div class="stars" id="stars">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-n="${n}" aria-label="${n} من 5">${ICON('star')}</button>`).join('')}</div><input type="hidden" name="rating">
          <div class="field" style="margin-top:12px"><label for="rt-c">تعليقك (اختياري)</label><textarea id="rt-c" name="review" maxlength="500" style="min-height:80px"></textarea></div><label class="check" style="margin-bottom:12px"><input type="checkbox" name="consent" checked> أوافق على نشر تعليقي في التطبيق باسمي المختصر</label><button class="btn gold block">إرسال التقييم</button></form>`,
        (bg, close) => { const f = $('#rt', bg); $('#stars', bg).onclick = (ev) => { const s = ev.target.closest('[data-n]'); if (!s) return; f.rating.value = s.dataset.n; $$('#stars button', bg).forEach(x => x.classList.toggle('on', +x.dataset.n <= +s.dataset.n)); };
          f.onsubmit = (ev) => { ev.preventDefault(); if (!f.rating.value) return toast('اختر عدد النجوم', true); submitting(f.querySelector('.btn.gold'), async () => { await api('order_rate', { id: o.id, rating: +f.rating.value, review: f.review.value, consent: f.consent.checked }); close(); toast('شكراً لتقييمك'); reload(); }); }; });
      if (b.hasAttribute('data-quote')) sheet('عرض سعر إضافي', `<form id="qf"><div class="field"><label for="q-a">المبلغ (ر.ق)</label><input id="q-a" name="amount" type="number" inputmode="decimal" min="1" step="1" required></div>
          <div class="field"><label for="q-n">ما يشمله العرض</label><textarea id="q-n" name="note" maxlength="500" placeholder="مثال: تغيير كمبروسر المكيف مع الضمان سنة" required></textarea></div><button class="btn block">إرسال للعميل</button></form>`,
        (bg, close) => { const f = $('#qf', bg); f.onsubmit = (ev) => { ev.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api('job_quote', { id: o.id, ...formData(f) }); close(); toast('أُرسل العرض للعميل'); reload(); }); }; });
      if (b.hasAttribute('data-done')) sheet('إنهاء المهمة', `<form id="df"><div class="field"><label for="d-s">ملخص العمل المنجز</label><textarea id="d-s" name="summary" maxlength="800" required placeholder="مثال: تنظيف المكيفات الثلاثة وتعبئة الغاز للمكيف الرئيسي"></textarea></div>
          <p class="small">الإجمالي المستحق: <b>${F.money(+o.estimate + (o.quote_status === 'approved' ? +o.quote_amount : 0))}</b></p>
          <label class="check" style="margin-bottom:14px"><input type="checkbox" name="paid" value="1"><span>تم تحصيل المبلغ من العميل</span></label><button class="btn ok block">تأكيد الإنهاء</button></form>`,
        (bg, close) => { const f = $('#df', bg); f.onsubmit = (ev) => { ev.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api('job_complete', { id: o.id, summary: f.summary.value, paid: f.paid.checked }); close(); toast('أُنجزت المهمة، شكراً لك'); reload(); }); }; });
      if (b.hasAttribute('data-assign')) {
        let techs; try { techs = (await api('users', { role: 'technician' })).filter(t => t.active); } catch (er) { return toast(er.message, true); }
        techs.sort((a, b2) => (b2.specialties.includes(o.cat) - a.specialties.includes(o.cat)) || (b2.available - a.available));
        sheet('إسناد الطلب إلى فني', `<div class="list">${techs.map(t => `<button class="item" data-tech="${t.id}" style="text-align:start;width:100%"><div class="avatar">${esc(F.initials(t.name))}</div><div class="body"><div class="t">${esc(t.name)}</div>
            <div class="s">${t.specialties.map(catName).join('، ') || 'كل التخصصات'}</div></div><div class="end">${t.specialties.includes(o.cat) ? '<span class="pill completed">مختص</span>' : ''}<span class="pill ${t.available ? 'in_progress' : 'cancelled'}">${t.available ? 'متاح' : 'غير متاح'}</span></div></button>`).join('') || '<p>لا يوجد فنيون نشطون. أضف فنياً من صفحة المستخدمين.</p>'}</div>`,
          (bg, close) => { bg.onclick = async (ev) => { const t = ev.target.closest('[data-tech]'); if (t) { try { await api('order_assign', { id: o.id, tech_id: +t.dataset.tech }); close(); toast('أُسند الطلب وأُبلغ الفني والعميل'); reload(); } catch (er) { toast(er.message, true); } } else if (ev.target === bg || ev.target.closest('[data-x]')) close(); }; });
      }
    };
  };

  // ---- الفني ----
  V.tech = async (r) => {
    if (!S.user || S.user.role !== 'technician') return go(homeOf(S.user));
    loading('مهامي');
    let jobs; try { jobs = await api('jobs'); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    const t = todayQA(); const tab = r.q.get('t') || 'open';
    const open = jobs.filter(j => !['completed', 'cancelled'].includes(j.status)), done = jobs.filter(j => j.status === 'completed');
    const rated = done.filter(j => j.rating); const avg = rated.length ? (rated.reduce((a, j) => a + j.rating, 0) / rated.length).toFixed(1) : '—';
    const ym = t.slice(0, 7), monthDone = done.filter(j => j.completed_at && new Date(j.completed_at).toLocaleDateString('en-CA', { timeZone: TZ }).slice(0, 7) === ym);
    const monthValue = monthDone.reduce((a, j) => a + +j.total, 0), unpaid = done.filter(j => !j.paid).reduce((a, j) => a + +j.total, 0);
    const route = open.filter(j => j.pref_date <= t).sort((a, b) => a.pref_date.localeCompare(b.pref_date) || SLOTS.indexOf(a.pref_slot) - SLOTS.indexOf(b.pref_slot));
    $('#main').innerHTML = `
      <div class="card row"><div class="grow"><b>${esc(S.user.name)}</b><div class="muted small">${S.user.specialties.map(catName).join('، ')}</div></div>
        <span class="small">${S.user.available ? 'متاح لاستقبال المهام' : 'غير متاح'}</span><label class="switch"><input type="checkbox" id="avail" ${S.user.available ? 'checked' : ''} aria-label="حالة التوفر"><span></span></label></div>
      <div class="kpis"><div class="kpi gold"><span>مهام اليوم</span><b>${open.filter(j => j.pref_date === t).length}</b></div><div class="kpi"><span>مهام مفتوحة</span><b>${open.length}</b></div><div class="kpi"><span>مهام منجزة</span><b>${done.length}</b></div><div class="kpi"><span>تقييمي</span><b>${avg}</b></div></div>
      <div class="grid2">
        <div class="card"><h3>${ICON('pin')} مسار اليوم</h3>${route.length ? `<ol class="route">${route.map(j => `<li><a href="#/order/${j.id}"><b>${esc(j.pref_slot)}</b> · ${esc(j.cat_name)} · ${esc(j.property.area_name || j.property.municipality)}</a><a class="btn sm ghost" href="${mapUrl(j.property)}" target="_blank" rel="noopener">${ICON('pin')} الملاحة</a></li>`).join('')}</ol>` : '<p class="muted small">لا توجد زيارات مجدولة اليوم.</p>'}</div>
        <div class="card"><h3>${ICON('chart')} إنجازي هذا الشهر</h3><dl class="kv"><dt>مهام منجزة</dt><dd>${monthDone.length}</dd><dt>قيمة الأعمال المنجزة</dt><dd><b>${F.money(monthValue)}</b></dd><dt>بانتظار التحصيل</dt><dd>${F.money(unpaid)}</dd></dl></div>
      </div>
      <div class="tabs"><button class="${tab === 'open' ? 'on' : ''}" data-t="open">الحالية (${open.length})</button><button class="${tab === 'done' ? 'on' : ''}" data-t="done">المنجزة (${done.length})</button></div>
      ${(tab === 'open' ? open : done).length ? `<div class="list">${(tab === 'open' ? open : done).map(o => orderItem(o, 'admin')).join('')}</div>` : `<div class="empty">${ICON('orders')}<p>${tab === 'open' ? 'لا توجد مهام حالية. ستصلك المهام الجديدة فور إسنادها إليك.' : 'لا توجد مهام منجزة بعد.'}</p></div>`}`;
    $$('[data-t]').forEach(b => b.onclick = () => go('#/tech?t=' + b.dataset.t));
    $('#avail').onchange = async (e) => { try { S.user = await api('availability', { available: e.target.checked }); toast(S.user.available ? 'أنت متاح الآن' : 'تم إيقاف استقبال المهام'); render(); } catch (er) { toast(er.message, true); } };
  };

  // ---- الإشعارات ----
  V.notifications = async () => {
    if (!S.user) return go('#/login');
    loading('الإشعارات', true);
    let n; try { n = await api('notifications'); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    $('#main').innerHTML = `${'Notification' in window && Notification.permission === 'default' ? `<div class="notice blue row"><span class="grow">فعّل التنبيهات لتصلك تحديثات طلباتك فوراً.</span><button class="btn sm" data-perm>تفعيل</button></div>` : ''}
      ${n.items.length ? `<div class="list">${n.items.map(x => `<a class="item" href="${x.order_id ? '#/order/' + x.order_id : '#/notifications'}" style="${x.read ? '' : 'border-inline-start:4px solid var(--gold)'}">${ICON('bell', 'big')}<div class="body"><div class="t">${esc(x.title)}</div><div class="s">${esc(x.body)}</div></div><div class="end">${F.rel(x.at)}</div></a>`).join('')}</div>`
        : `<div class="empty">${ICON('bell')}<p>لا توجد إشعارات بعد.</p></div>`}`;
    const pb = $('[data-perm]'); if (pb) pb.onclick = async () => { await Notification.requestPermission(); render(); };
    if (n.unread) { api('notifications_read').then(() => { S.unread = 0; S.lastUnread = 0; const bd = $('#nbadge'); bd && bd.classList.add('hidden'); }).catch(() => {}); }
  };

  // ---- الدعم الفني ----
  V.support = async (r) => {
    const st = S.meta.settings;
    let mine = [];
    if (S.user) { try { mine = await api('tickets_mine'); } catch (e) {} }
    const topic = r.q.get('topic') || '';
    layout(`
      <div class="grid2">
        <a class="card row" href="tel:${esc(st.support_phone)}" style="color:inherit">${ICON('phone', 'big')}<div class="grow"><b>اتصل بنا</b><div>${F.phoneHtml(st.support_phone)}</div></div></a>
        <a class="card row" href="${wa(st.support_whatsapp, 'مرحباً، أحتاج مساعدة في بيتك وعزبتك')}" target="_blank" rel="noopener" style="color:inherit"><span class="ic big" style="color:#1faa53;width:44px;height:44px">${ICONS.whatsapp}</span><div class="grow"><b>واتساب</b><div>${F.phoneHtml(st.support_whatsapp)}</div></div></a>
      </div>
      <p class="muted small">${esc(st.working_hours)} · البريد: <a href="mailto:${esc(st.support_email)}">${esc(st.support_email)}</a></p>
      <div class="card"><h3>راسلنا</h3>
        <form id="tf">${S.user ? '' : `<div class="grid2"><div class="field"><label for="t-n">الاسم</label><input id="t-n" name="name" type="text" maxlength="80" required></div>${phoneField('phone')}</div>`}
          <div class="field"><label for="t-t">الموضوع</label><select id="t-t" name="topic">${TOPICS.map(t => `<option ${t === topic ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
          ${S.user ? `<div class="field"><label for="t-o">رقم الطلب (اختياري)</label><input id="t-o" name="order_code" type="text" maxlength="20" placeholder="BW-2026-00001" dir="ltr" value="${esc(r.q.get('order') || '')}"></div>` : ''}
          <div class="field"><label for="t-m">رسالتك</label><textarea id="t-m" name="message" maxlength="2000" required>${esc(r.q.get('msg') || '')}</textarea></div>
          <button class="btn block">إرسال</button></form></div>
      ${mine.length ? `<h2>رسائلي</h2><div class="list">${mine.map(t => `<div class="card"><div class="row"><b class="grow">${esc(t.topic)}</b><span class="pill ${t.status === 'open' ? 'new' : 'completed'}">${t.status === 'open' ? 'قيد المراجعة' : t.status === 'answered' ? 'تم الرد' : 'مغلقة'}</span></div><p class="small">${esc(t.message)}</p>${t.reply ? `<div class="notice blue"><b>رد فريق الدعم:</b> ${esc(t.reply)}</div>` : ''}<div class="muted small">${F.dt(t.created_at)}</div></div>`).join('')}</div>` : ''}
      <h2 style="margin-top:18px">أسئلة شائعة</h2>
      ${[['كيف أطلب خدمة صيانة؟', 'اختر الخدمة من الرئيسية أو اضغط «ابدأ الآن»، ثم صف المشكلة واختر العقار والموعد وأكّد الطلب. يصلك إشعار عند تعيين الفني وعند كل مرحلة.'],
         ['كم رسوم الزيارة؟', 'تختلف حسب الخدمة وتظهر قبل التأكيد، وتُخصم من قيمة العمل عند التنفيذ. للطلب الطارئ وللمواقع البعيدة رسوم إضافية معلنة.'],
         ['هل ينفذ الفني أعمالاً إضافية دون موافقتي؟', 'لا. أي أعمال أو قطع إضافية يرسلها الفني عرضَ سعر يظهر لك في التطبيق، ولا تُنفَّذ إلا بعد موافقتك.'],
         ['كيف ألغي طلباً؟', 'من صفحة الطلب قبل تحرك الفني إلى موقعك، والإلغاء في هذه المرحلة مجاني.'],
         ['هل تخدمون العزب خارج الدوحة؟', 'نعم، نغطي البلديات الثماني بما فيها الشمال والشحانية والخور، مع رسوم مسافة معلنة للمواقع البعيدة.']]
        .map(([q, a]) => `<details class="card"><summary><b>${q}</b></summary><p style="margin-top:8px">${a}</p></details>`).join('')}
    `, { title: 'الدعم الفني' });
    const f = $('#tf'); f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => { const d = formData(f); await api(S.user ? 'ticket_create' : 'ticket_public', d); toast('وصلتنا رسالتك، وسنرد عليك قريباً'); f.reset(); if (S.user) render(); }); };
  };

  // ---- الباقات ----
  V.packages = () => {
    const P = [['باقة البيت', 'شقة أو منزل صغير', ['4 زيارات وقائية سنوياً', 'تنظيف المكيفات مرتين', 'خصم على الأعمال الإضافية']],
      ['باقة الفيلا', 'فيلا أو منزل كبير', ['6 زيارات وقائية سنوياً', 'تنظيف المكيفات 3 مرات', 'أولوية في الطوارئ', 'فني ثابت يعرف عقارك']],
      ['باقة العزبة', 'عزبة أو استراحة', ['زيارات شهرية', 'المسبح والحديقة والري', 'المولد ومكافحة الحشرات', 'تجهيز قبل الموسم الشتوي']],
      ['باقة المحفظة', 'مالك عدة عقارات أو شركة', ['سعر خاص لكل عقار', 'مدير حساب مخصص', 'تقرير شهري لكل العقارات', 'فاتورة موحدة']]];
    layout(`<p class="muted">عقود صيانة دورية بالريال القطري، سنوية أو نصف سنوية، يُحدد سعرها حسب نوع العقار ومساحته بعد معاينة مجانية.</p>
      <div class="grid2">${P.map(([n, w, l]) => `<div class="card pkg"><h3>${n}</h3><div class="muted small">${w}</div><ul>${l.map(x => `<li>${x}</li>`).join('')}</ul>
        <a class="btn block" href="#/support?topic=${encodeURIComponent('اشتراك في باقة صيانة')}&msg=${encodeURIComponent('أرغب في الاشتراك في ' + n + '، أرجو التواصل معي لتحديد موعد المعاينة.')}">اطلب عرض سعر</a></div>`).join('')}</div>
      <div class="card"><h3>مقارنة الباقات</h3><div class="tbl-wrap" style="box-shadow:none"><table class="tbl cmp"><thead><tr><th>الميزة</th>${P.map(x => `<th>${x[0]}</th>`).join('')}</tr></thead><tbody>
        ${[['الزيارات الوقائية سنوياً', ['4', '6', '12', 'حسب العقار']], ['تنظيف المكيفات', ['مرتان', '3 مرات', 'قبل الصيف', 'حسب الجدول']], ['أولوية الطوارئ', ['—', '✓', '✓', '✓']],
           ['خصم على الأعمال الإضافية', ['✓', '✓', '✓', 'سعر خاص']], ['المسبح والحديقة والمولد', ['—', '—', '✓', 'حسب العقار']], ['تقرير دوري', ['سنوي', 'نصف سنوي', 'شهري', 'شهري لكل عقار']], ['مدير حساب مخصص', ['—', '—', '—', '✓']]]
          .map(([f, v]) => `<tr><td><b>${f}</b></td>${v.map(x => `<td class="center">${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
        <p class="small muted" style="margin:8px 0 0">المعاينة مجانية، ويُحدد سعر العقد بالريال القطري بعد المعاينة حسب نوع العقار ومساحته وعدد المكيفات.</p></div>`, { title: 'باقات الصيانة الدورية', back: true });
  };

  // ---- حاسبة التكلفة (متاحة للجميع) ----
  V.estimate = (r) => {
    const st = S.meta.settings;
    const cat0 = r.q.get('cat') || S.meta.categories[0].code;
    layout(`<p class="muted">تقدير مبدئي شفاف بالريال القطري قبل أن تطلب. السعر النهائي يؤكده الفني بعد المعاينة، ولا يُنفَّذ أي عمل إضافي دون موافقتك.</p>
      <div class="grid2"><form id="ef" class="card" novalidate>
        <div class="field"><label for="e-c">نوع الخدمة</label><select id="e-c" name="cat">${S.meta.categories.map(c => `<option value="${c.code}" ${c.code === cat0 ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="e-s">الخدمة المطلوبة</label><select id="e-s" name="sv"></select></div>
        <div class="grid2"><div class="field"><label for="e-q">العدد</label><input id="e-q" name="qty" type="number" min="1" max="50" value="1" inputmode="numeric"><div class="hint">مثل عدد المكيفات أو الغرف</div></div>
          <div class="field"><label for="e-m">البلدية</label><select id="e-m" name="muni">${MUNIS.map(m => `<option>${m}</option>`).join('')}</select></div></div>
        <label class="check"><input type="checkbox" id="e-u" name="urgent"><span><b>طلب طارئ</b> خلال ساعتين تقريباً</span></label>
      </form>
      <div class="card" id="eout" aria-live="polite"></div></div>`, { title: 'حاسبة التكلفة', back: true });
    const f = $('#ef');
    const fill = () => { const sv = S.meta.services.filter(x => x.cat === f.cat.value); f.sv.innerHTML = sv.map(x => `<option value="${x.id}">${esc(x.name)} · يبدأ من ${F.money(x.price_from)}</option>`).join(''); };
    const calc = () => {
      const c = S.meta.categories.find(x => x.code === f.cat.value), sv = S.meta.services.find(x => x.id === +f.sv.value);
      const qty = Math.min(50, Math.max(1, +f.qty.value || 1)), work = sv ? +sv.price_from * qty : 0;
      const urgent = f.urgent.checked ? +st.urgent_fee : 0, dist = st.far_municipalities.includes(f.muni.value) ? +st.distance_fee : 0;
      const base = Math.max(+c.visit_fee, work), total = base + urgent + dist;
      $('#eout').innerHTML = `<h3>التكلفة التقديرية</h3><table class="inv">
        <tr><td>قيمة العمل${sv ? ' · ' + esc(sv.name) : ''}${qty > 1 ? ' × ' + qty : ''}</td><td>${F.money(work)}</td></tr>
        <tr><td>رسوم الزيارة والفحص <span class="small muted">(تُخصم من قيمة العمل)</span></td><td>${F.money(c.visit_fee)}</td></tr>
        ${urgent ? `<tr><td>رسوم الطلب الطارئ</td><td>${F.money(urgent)}</td></tr>` : ''}${dist ? `<tr><td>رسوم المسافة (${esc(f.muni.value)})</td><td>${F.money(dist)}</td></tr>` : ''}
        <tr class="total"><td>الإجمالي التقديري يبدأ من</td><td id="etot">${F.money(total)}</td></tr></table>
        <p class="small muted" style="margin:8px 0 12px">الأسعار تبدأ منها الخدمة وتختلف حسب الحالة والقطع المطلوبة. الضريبة غير مطبقة حالياً.</p>
        <a class="btn gold block" href="#/new?cat=${c.code}${sv ? '&s=' + sv.id : ''}${urgent ? '&urgent=1' : ''}">${ICON('check')} اطلب بهذا التقدير</a>`;
    };
    fill(); calc();
    f.oninput = (e) => { if (e.target.name === 'cat') fill(); calc(); };
    f.onchange = f.oninput; f.onsubmit = (e) => e.preventDefault();
  };

  // ---- تقويم الصيانة القطري ----
  V.season = () => {
    const cur = monthQA();
    layout(`<p class="muted">مناخ قطر يفرض على كل عقار احتياجات مختلفة على مدار العام. هذا التقويم يساعدك على الصيانة الوقائية في وقتها، قبل أن تتحول إلى أعطال مكلفة.</p>
      <div class="season">${SEASON.map(([m, t, d, cats], i) => `<div class="card sm-card ${i + 1 === cur ? 'now' : ''}" ${i + 1 === cur ? 'aria-current="date"' : ''}>
        <div class="row"><span class="mon">${m}</span>${i + 1 === cur ? '<span class="pill gold">الشهر الحالي</span>' : ''}</div><h3>${t}</h3><p class="small">${d}</p>
        <div class="row">${cats.map(c => `<a class="btn sm ghost" href="#/new?cat=${c}">${ICON(c)} ${esc(catName(c))}</a>`).join('')}</div></div>`).join('')}</div>
      <div class="notice blue" style="margin-top:14px">اشترك في <a href="#/packages"><b>عقد صيانة دورية</b></a> لنتولى هذا التقويم عنك بزيارات مجدولة وتذكير قبل كل زيارة.</div>`, { title: 'تقويم الصيانة القطري', back: true });
  };

  // ---- تقرير صيانة العقار (للعميل، قابل للطباعة) ----
  V.report = async (r) => {
    if (!S.user) return go('#/login?next=' + encodeURIComponent('#/report/' + r.parts[1]));
    loading('تقرير صيانة العقار', true);
    let props, orders; try { [props, orders] = await Promise.all([api('properties'), api('orders_mine')]); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = errBox(e); return; }
    const p = props.find(x => x.id === +r.parts[1]); if (!p) return go('#/properties');
    const os = orders.filter(o => o.property.id === p.id), done = os.filter(o => o.status === 'completed');
    const spent = done.reduce((a, o) => a + +o.total, 0), rated = done.filter(o => o.rating);
    const byCat = S.meta.categories.map(c => ({ name: c.name, n: done.filter(o => o.cat === c.code).length, v: done.filter(o => o.cat === c.code).reduce((a, o) => a + +o.total, 0) })).filter(x => x.n);
    const max = Math.max(1, ...byCat.map(x => x.v));
    $('#main').innerHTML = `<div class="card report-head"><div class="row"><div class="grow"><div class="muted small">تقرير صيانة · ${F.date(todayQA())}</div><h2 style="margin:2px 0">${esc(p.name)} <span class="pill">${KINDS[p.kind]}</span></h2><div class="small">${ICON('pin')} ${esc(addr(p))}</div></div>
        <button class="btn sm ghost no-print" data-print>${ICON('print')} طباعة أو حفظ PDF</button></div></div>
      <div class="kpis"><div class="kpi"><span>إجمالي الطلبات</span><b>${os.length}</b></div><div class="kpi"><span>المكتملة</span><b>${done.length}</b></div>
        <div class="kpi gold"><span>تكلفة الصيانة</span><b>${F.money(spent)}</b></div><div class="kpi"><span>متوسط التقييم</span><b>${rated.length ? (rated.reduce((a, o) => a + o.rating, 0) / rated.length).toFixed(1) : '—'}</b></div></div>
      ${byCat.length ? `<div class="card"><h3>التكلفة حسب نوع الخدمة</h3><div class="bars">${byCat.map(x => `<div class="bar"><span>${esc(x.name)}</span><span class="tr"><i class="g" style="width:${(x.v / max * 100).toFixed(1)}%"></i></span><b>${F.money(x.v)}</b></div>`).join('')}</div></div>` : ''}
      <div class="card"><h3>سجل الصيانة</h3>${os.length ? `<div class="tbl-wrap" style="box-shadow:none"><table class="tbl"><thead><tr><th>التاريخ</th><th>رقم الطلب</th><th>الخدمة</th><th>الفني</th><th>الحالة</th><th>المبلغ</th></tr></thead><tbody>
        ${os.map(o => `<tr><td>${F.date(o.pref_date)}</td><td><a href="#/order/${o.id}">${esc(o.code)}</a></td><td>${esc(o.cat_name)}${o.service ? `<div class="small muted">${esc(o.service)}</div>` : ''}</td><td>${o.technician ? esc(o.technician.name) : '—'}</td><td>${pill(o.status)}</td><td class="money">${o.total != null ? F.money(o.total) : '—'}</td></tr>`).join('')}</tbody></table></div>`
        : '<p class="muted">لا توجد طلبات صيانة لهذا العقار بعد.</p>'}</div>
      <div class="row no-print"><a class="btn" href="#/new?prop=${p.id}">طلب صيانة لهذا العقار</a><a class="btn ghost" href="#/properties">العودة إلى عقاراتي</a></div>`;
    $('[data-print]').onclick = () => window.print();
  };

  // ---- جدول الزيارات للإدارة ----
  V.adm_schedule = async (r) => {
    layout(admNav('#/admin/schedule') + '<div class="loader"><i></i></div>', { title: 'جدول الزيارات' });
    let list, techs; try { [list, techs] = await Promise.all([api('orders_all', {}), api('users', { role: 'technician' })]); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = admNav('#/admin/schedule') + errBox(e); return; }
    const tf = r.q.get('tech') || '', t0 = todayQA();
    const days = Array.from({ length: 7 }, (_, i) => addDays(t0, i));
    const open = list.filter(o => o.status !== 'cancelled' && (o.status !== 'completed' || o.pref_date >= t0) && (!tf || String(o.technician?.id || '') === tf || (tf === 'none' && !o.technician)));
    const late = open.filter(o => o.pref_date < t0 && o.status !== 'completed');
    const slotIdx = (s) => { const i = SLOTS.indexOf(s); return i < 0 ? -1 : i; };
    const card = (o) => `<a class="sch ${o.technician ? '' : 'unassigned'} ${o.urgent ? 'urg' : ''}" href="#/order/${o.id}"><b>${esc(o.pref_slot)}</b><span>${esc(o.code)} · ${esc(o.cat_name)}</span><span>${esc(o.property.municipality)} · ${esc(o.customer.name)}</span><span class="who">${o.technician ? ICON('user') + ' ' + esc(o.technician.name) : 'غير مسند'}</span>${pill(o.status)}</a>`;
    $('#main').innerHTML = admNav('#/admin/schedule') + `<div class="toolbar no-print"><select id="stf" aria-label="تصفية حسب الفني"><option value="">كل الفنيين</option><option value="none" ${tf === 'none' ? 'selected' : ''}>غير مسندة</option>${techs.filter(t => t.active).map(t => `<option value="${t.id}" ${String(t.id) === tf ? 'selected' : ''}>${esc(t.name)}</option>`).join('')}</select>
        <button class="btn ghost" data-print>${ICON('print')} طباعة الجدول</button></div>
      ${late.length ? `<div class="notice">${ICON('timer')} <b>${late.length} زيارة متأخرة عن موعدها</b> ولم تكتمل بعد: ${late.map(o => `<a href="#/order/${o.id}">${esc(o.code)}</a>`).join('، ')}</div>` : ''}
      <div class="week">${days.map((d, i) => { const items = open.filter(o => o.pref_date === d).sort((a, b) => slotIdx(a.pref_slot) - slotIdx(b.pref_slot));
        return `<section class="day ${i === 0 ? 'today' : ''}"><h3>${i === 0 ? 'اليوم · ' : i === 1 ? 'غداً · ' : ''}${F.day(d)}</h3><div class="muted small">${items.length ? items.length + ' زيارة' : 'لا زيارات'}${items.filter(o => !o.technician).length ? ` · <b style="color:var(--danger)">${items.filter(o => !o.technician).length} غير مسندة</b>` : ''}</div>${items.map(card).join('')}</section>`; }).join('')}</div>`;
    $('#stf').onchange = (e) => go('#/admin/schedule' + (e.target.value ? '?tech=' + e.target.value : ''));
    $('[data-print]').onclick = () => window.print();
  };

  // ---- الحساب ----
  V.account = () => {
    if (!S.user) {
      layout(`<div class="card center">${ICON('user', 'big')}<h2>مرحباً بك في بيتك وعزبتك</h2><p class="muted">سجّل دخولك لتطلب الصيانة وتتابع طلباتك وتدير عقاراتك.</p>
        <div class="row"><a class="btn grow" href="#/login">تسجيل الدخول</a><a class="btn ghost grow" href="#/register">حساب جديد</a></div></div>
        <div class="list"><a class="item" href="#/packages">${ICON('gift', 'big')}<div class="body"><div class="t">باقات الصيانة الدورية</div></div></a><a class="item" href="install.html">${ICON('download', 'big')}<div class="body"><div class="t">تثبيت التطبيق</div><div class="s">آيفون، أندرويد، كمبيوتر</div></div></a>
        <a class="item" href="privacy.html">${ICON('shield', 'big')}<div class="body"><div class="t">سياسة الخصوصية</div></div></a><a class="item" href="terms.html">${ICON('orders', 'big')}<div class="body"><div class="t">الشروط والأحكام</div></div></a></div>`, { title: 'حسابي' });
      return;
    }
    const u = S.user;
    layout(`
      <div class="card tech-card"><div class="avatar">${esc(F.initials(u.name))}</div><div style="flex:1"><b>${esc(u.name)}</b><div class="small">${F.phoneHtml(u.phone)}</div><span class="pill">${ROLE[u.role]}</span></div></div>
      <div class="list">
        ${u.role === 'customer' ? `<a class="item" href="#/properties">${ICON('building', 'big')}<div class="body"><div class="t">مدير عقاراتي</div><div class="s">منازلك وعزبك وتكاليف صيانتها</div></div></a>
          <a class="item" href="#/invoices">${ICON('orders', 'big')}<div class="body"><div class="t">فواتيري</div><div class="s">فواتير الطلبات المكتملة وسندات القبض</div></div></a>
          <a class="item" href="#/packages">${ICON('gift', 'big')}<div class="body"><div class="t">باقات الصيانة الدورية</div></div></a>` : ''}
        ${u.role !== 'customer' && S.meta.office ? `<a class="item" href="#/mine">${ICON('calendar', 'big')}<div class="body"><div class="t">دوامي وإجازاتي وراتبي</div><div class="s">الحضور والانصراف، طلب إجازة، قسائم الراتب</div></div></a>` : ''}
        ${u.role === 'admin' ? `<a class="item" href="#/admin">${ICON('gauge', 'big')}<div class="body"><div class="t">لوحة التحكم</div></div></a>` : ''}
        <a class="item" href="#/notifications">${ICON('bell', 'big')}<div class="body"><div class="t">الإشعارات</div></div>${S.unread ? `<span class="pill urgent">${S.unread}</span>` : ''}</a>
        <button class="item" data-profile style="width:100%;text-align:start">${ICON('user', 'big')}<div class="body"><div class="t">تعديل بياناتي</div></div></button>
        ${CFG.demo ? '' : `<button class="item" data-pass style="width:100%;text-align:start">${ICON('shield', 'big')}<div class="body"><div class="t">تغيير كلمة المرور</div></div></button>`}
        <a class="item" href="install.html">${ICON('download', 'big')}<div class="body"><div class="t">تثبيت التطبيق</div><div class="s">آيفون، أندرويد، كمبيوتر</div></div></a>
        <a class="item" href="privacy.html">${ICON('shield', 'big')}<div class="body"><div class="t">سياسة الخصوصية</div></div></a>
        <a class="item" href="terms.html">${ICON('orders', 'big')}<div class="body"><div class="t">الشروط والأحكام</div></div></a>
        <button class="item" data-out style="width:100%;text-align:start;color:var(--danger)">${ICON('logout', 'big')}<div class="body"><div class="t" style="color:var(--danger)">تسجيل الخروج</div></div></button>
      </div>${installTip()}`, { title: 'حسابي' });
    bindInstall();
    $('#main').onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.hasAttribute('data-out')) { try { await api('logout', {}, { quiet: true }); } catch (er) {} setSession(null, null); toast('تم تسجيل الخروج'); go('#/'); }
      if (b.hasAttribute('data-profile')) sheet('تعديل بياناتي', `<form id="pf2"><div class="field"><label for="u-n">الاسم</label><input id="u-n" name="name" type="text" maxlength="80" value="${esc(u.name)}" required></div>
          <div class="field"><label for="u-e">البريد الإلكتروني (اختياري)</label><input id="u-e" name="email" type="email" maxlength="120" dir="ltr" value="${esc(u.email)}"></div><p class="small muted">رقم الجوال ${F.phoneHtml(u.phone)} هو معرّف حسابك، ولتغييره تواصل مع الدعم.</p><button class="btn block">حفظ</button></form>`,
        (bg, close) => { const f = $('#pf2', bg); f.onsubmit = (ev) => { ev.preventDefault(); submitting(f.querySelector('.btn'), async () => { S.user = await api('profile_save', formData(f)); close(); toast('تم حفظ بياناتك'); render(); }); }; });
      if (b.hasAttribute('data-pass')) sheet('تغيير كلمة المرور', `<form id="pw"><div class="field"><label for="pw-o">كلمة المرور الحالية</label><input id="pw-o" name="old" type="password" autocomplete="current-password" required></div>
          <div class="field"><label for="pw-n">كلمة المرور الجديدة</label><input id="pw-n" name="new" type="password" autocomplete="new-password" minlength="6" required><div class="hint">6 خانات على الأقل</div></div><button class="btn block">تغيير</button></form>`,
        (bg, close) => { const f = $('#pw', bg); f.onsubmit = (ev) => { ev.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api('password_change', formData(f)); close(); toast('تم تغيير كلمة المرور'); }); }; });
    };
  };

  // ---- الدخول والتسجيل ----
  V.login = (r) => {
    if (S.user) return go(homeOf(S.user));
    const demoPick = CFG.demo ? `<div class="demo-pick"><h2 class="center">ادخل مباشرة دون كلمة مرور</h2><p class="center muted small">نسخة عرض للشركاء ببيانات تجريبية واقعية، اختر الدور الذي تريد استعراضه.</p>
        <div class="choices">${[['customer', 'user', 'عميل', 'حمد علي الهاجري · فيلا وعزبة'], ['technician', 'gear', 'فني', 'محمد سالم الكعبي · تكييف وكهرباء'], ['admin', 'gauge', 'مدير المنصة', 'لوحة التحكم الكاملة']]
          .map(([k, i, t, d]) => `<button type="button" class="choice" data-demo="${k}">${ICON(i)}<b>الدخول كـ${t}</b><span>${d}</span></button>`).join('')}</div>
        <p class="center muted small" style="margin-top:12px">أو ادخل برقم جوال أي حساب مسجّل:</p></div>` : '';
    layout(`<div class="card" style="max-width:560px;margin:0 auto"><div class="center">${ICON('logo')}</div>${demoPick}
      <form id="lf" novalidate>${phoneField('phone')}
        ${CFG.demo ? '' : `<div class="field"><label for="l-p">كلمة المرور</label><input id="l-p" name="password" type="password" autocomplete="current-password" required></div>`}
        <div id="lerr"></div><button class="btn block" type="submit">دخول</button></form>
      <p class="center" style="margin-top:14px">ليس لديك حساب؟ <a href="#/register${r.q.get('next') ? '?next=' + encodeURIComponent(r.q.get('next')) : ''}"><b>أنشئ حساباً جديداً</b></a></p>
      ${CFG.demo ? '' : '<p class="center small muted">نسيت كلمة المرور؟ <a href="#/support">تواصل مع الدعم</a></p>'}</div>`, { title: 'تسجيل الدخول' });
    $('.card .ic').style.cssText = 'width:110px;height:88px';
    const f = $('#lf');
    f.onsubmit = (e) => { e.preventDefault(); $('#lerr').innerHTML = ''; submitting(f.querySelector('.btn'), async () => {
      try { const d = await api('login', formData(f)); setSession(d.token, d.user); toast('أهلاً ' + d.user.name.split(' ')[0]); startPolling(); go(r.q.get('next') || homeOf(d.user)); }
      catch (er) { $('#lerr').innerHTML = `<div class="form-err">${esc(er.message)}</div>`; }
    }); };
  };
  V.register = (r) => {
    if (S.user) return go(homeOf(S.user));
    layout(`<div class="card" style="max-width:520px;margin:0 auto">
      <form id="rf" novalidate>
        <div class="field"><label for="r-n">الاسم الكامل</label><input id="r-n" name="name" type="text" maxlength="80" autocomplete="name" required></div>
        ${phoneField('phone')}
        <div class="field"><label for="r-e">البريد الإلكتروني (اختياري)</label><input id="r-e" name="email" type="email" maxlength="120" dir="ltr" autocomplete="email"></div>
        ${CFG.demo ? '' : `<div class="field"><label for="r-p">كلمة المرور</label><input id="r-p" name="password" type="password" minlength="6" autocomplete="new-password" required><div class="hint">6 خانات على الأقل</div></div>`}
        <label class="check" style="margin-bottom:14px"><input type="checkbox" name="agree" value="true"><span>أوافق على <a href="terms.html" target="_blank">الشروط والأحكام</a> و<a href="privacy.html" target="_blank">سياسة الخصوصية</a></span></label>
        <div id="rerr"></div><button class="btn gold block" type="submit">إنشاء الحساب</button></form>
      <p class="center" style="margin-top:14px">لديك حساب؟ <a href="#/login${r.q.get('next') ? '?next=' + encodeURIComponent(r.q.get('next')) : ''}"><b>سجّل الدخول</b></a></p></div>`, { title: 'حساب جديد', back: true });
    const f = $('#rf');
    f.onsubmit = (e) => { e.preventDefault(); $('#rerr').innerHTML = ''; submitting(f.querySelector('.btn'), async () => {
      try { const d = await api('register', { ...formData(f), agree: f.agree.checked }); setSession(d.token, d.user); toast('أهلاً بك ' + d.user.name.split(' ')[0] + '، تم إنشاء حسابك'); startPolling(); go(r.q.get('next') || '#/properties'); }
      catch (er) { $('#rerr').innerHTML = `<div class="form-err">${esc(er.message)}</div>`; }
    }); };
  };

  // =============== لوحة الإدارة ===============
  const ADM = [
    ['اليوم', 'gauge', [['#/admin', 'نظرة عامة'], ['#/admin/orders', 'الطلبات'], ['#/admin/schedule', 'جدول الزيارات'], ['#/admin/tickets', 'رسائل الدعم'], ['#/admin/reviews', 'تقييمات العملاء']]],
    ['المالية', 'chart', [['#/admin/fin', 'المستحقات والتحصيل'], ['#/admin/pays', 'سندات القبض'], ['#/admin/exps', 'المصروفات'], ['#/admin/frep', 'التقارير المالية']]],
    ['الحسابات', 'orders', [['#/admin/coa', 'دليل الحسابات'], ['#/admin/jrnl', 'القيود اليومية'], ['#/admin/pl', 'قائمة الدخل'], ['#/admin/tb', 'ميزان المراجعة'], ['#/admin/bs', 'المركز المالي'], ['#/admin/cf', 'التدفقات النقدية'], ['#/admin/aging', 'أعمار الديون'], ['#/admin/bud', 'الموازنة'], ['#/admin/close', 'إقفال الفترات']]],
    ['الموارد البشرية', 'team', [['#/admin/hrf', 'ملفات الموظفين'], ['#/admin/att', 'الحضور والانصراف'], ['#/admin/leave', 'الإجازات'], ['#/admin/sal', 'الرواتب'], ['#/admin/eval', 'تقييم الأداء'], ['#/admin/work', 'توزيع العمل']]],
    ['المخزون', 'building', [['#/admin/inv', 'قطع الغيار والمواد']]],
    ['العملاء والحسابات', 'user', [['#/admin/users', 'المستخدمون']]],
    ['الإعدادات', 'gear', [['#/admin/company', 'بيانات المنشأة'], ['#/admin/pricing', 'الخدمات والأسعار'], ['#/admin/settings', 'إعدادات التشغيل'], ['#/admin/theme', 'ألوان التطبيق'], ['#/admin/roles', 'الأدوار والصلاحيات'], ['#/admin/backup', 'النسخ الاحتياطي']]]
  ];
  const admNav = (cur) => {
    const office = !!(S.meta && S.meta.office);
    const groups = office ? ADM : ADM.filter(g => ['اليوم', 'العملاء والحسابات', 'الإعدادات'].includes(g[0])).map(g => [g[0], g[1], g[2].filter(t => !/reviews|company|theme|roles|backup/.test(t[0]))]);
    const gi = Math.max(0, groups.findIndex(g => g[2].some(t => t[0] === cur)));
    return `<nav class="adm-groups no-print" aria-label="أقسام الإدارة">${groups.map((g, i) => `<a href="${g[2][0][0]}" class="${i === gi ? 'on' : ''}">${ICON(g[1])}${g[0]}</a>`).join('')}</nav>
      <nav class="adm-nav no-print" aria-label="${groups[gi][0]}">${groups[gi][2].map(([h, t]) => `<a href="${h}" class="${cur === h ? 'on' : ''}">${t}</a>`).join('')}</nav>`;
  };
  const needAdmin = () => { if (!S.user || S.user.role !== 'admin') { go(S.user ? homeOf(S.user) : '#/login?next=%23%2Fadmin'); return false; } return true; };
  const bars = (rows, key, label, gold) => { const max = Math.max(1, ...rows.map(r => +r[key])); return `<div class="bars">${rows.map(r => `<div class="bar"><span>${esc(r.name || r.month)}</span><span class="tr"><i class="${gold ? 'g' : ''}" style="width:${(+r[key] / max * 100).toFixed(1)}%"></i></span><b>${label(r[key])}</b></div>`).join('')}</div>`; };

  V.admin = async (r) => {
    if (!needAdmin()) return;
    const sub = r.parts[1] || '';
    if (sub) return (V['adm_' + sub] || V.admin_home)(r);
    return V.admin_home(r);
  };
  V.admin_home = async () => {
    layout(admNav('#/admin') + '<div class="loader"><i></i></div>', { title: 'لوحة التحكم' });
    let d, all; try { [d, all] = await Promise.all([api('dash'), api('orders_all', {})]); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = admNav('#/admin') + errBox(e); return; }
    const al = [
      [all.filter(o => o.status === 'new'), 'طلب بانتظار الإسناد إلى فني', '#/admin/orders?status=new', 'danger'],
      [all.filter(o => o.urgent && !['completed', 'cancelled'].includes(o.status)), 'طلب طارئ مفتوح', '#/admin/schedule', 'danger'],
      [all.filter(o => o.quote_status === 'pending'), 'عرض سعر بانتظار موافقة العميل', '#/admin/orders?status=in_progress', 'warn'],
      [all.filter(o => o.status === 'completed' && !o.paid), 'طلب مكتمل لم يُحصَّل مبلغه', '#/admin/orders?status=completed', 'warn'],
      [all.filter(o => o.rating && o.rating <= 2), 'تقييم منخفض يحتاج متابعة جودة', '#/admin/orders?status=completed', 'warn']
    ].filter(x => x[0].length);
    const alerts = `<div class="card alerts"><div class="row"><h3 class="grow" style="margin:0">${ICON('bell')} تنبيهات تشغيلية</h3><button class="btn sm ghost no-print" data-print>${ICON('print')} طباعة التقرير</button></div>
      ${al.length ? `<div class="list" style="margin-top:10px">${al.map(([xs, t, h, k]) => `<a class="item al-${k}" href="${h}"><b class="al-n">${xs.length}</b><div class="body"><div class="t">${t}</div><div class="s">${xs.slice(0, 4).map(o => esc(o.code)).join('، ')}${xs.length > 4 ? '…' : ''}</div></div>${ICON('chevron')}</a>`).join('')}</div>` : '<p class="muted" style="margin:8px 0 0">لا توجد تنبيهات، كل الطلبات تسير وفق الخطة.</p>'}</div>`;
    const bs = d.by_status, open = (bs.new || 0) + (bs.assigned || 0) + (bs.on_way || 0) + (bs.in_progress || 0);
    $('#main').innerHTML = admNav('#/admin') + `
      <p class="muted small print-only">تقرير لوحة التحكم · ${F.dt(new Date().toISOString())}</p>
      <div class="kpis">
        <div class="kpi gold"><span>إيراد الشهر</span><b>${F.money(d.revenue_month)}</b></div><div class="kpi"><span>طلبات اليوم</span><b>${d.today}</b></div>
        <div class="kpi"><span>طلبات مفتوحة</span><b>${open}</b></div><div class="kpi"><span>بانتظار الإسناد</span><b style="color:${bs.new ? 'var(--danger)' : ''}">${bs.new || 0}</b></div>
        <div class="kpi"><span>طوارئ مفتوحة</span><b>${d.urgent_open}</b></div><div class="kpi"><span>متوسط التقييم</span><b>${d.rating ?? '—'}</b></div>
        <div class="kpi"><span>العملاء</span><b>${d.customers}</b></div><div class="kpi"><span>رسائل دعم مفتوحة</span><b>${d.open_tickets}</b></div>
      </div>${alerts}
      <div class="grid2">
        <div class="card"><h3>الطلبات حسب الحالة</h3>${bars(FLOW.concat('cancelled').map(s => ({ name: STATUS[s], c: bs[s] || 0 })), 'c', v => v)}</div>
        <div class="card"><h3>الطلبات والإيراد حسب الخدمة</h3>${bars(d.by_cat, 'orders', v => v)}<hr style="border:0;border-top:1px solid var(--line);margin:12px 0">${bars(d.by_cat, 'revenue', F.money, true)}</div>
        <div class="card"><h3>الطلبات حسب البلدية</h3>${d.by_muni.length ? bars(d.by_muni, 'orders', v => v) : '<p class="muted">لا توجد بيانات بعد.</p>'}</div>
        <div class="card"><h3>الأداء الشهري</h3>${d.by_month.length ? bars(d.by_month.map(m => ({ ...m, month: m.month.slice(5) + '/' + m.month.slice(0, 4) })), 'revenue', F.money, true) : '<p class="muted">لا توجد بيانات بعد.</p>'}
          <p class="small muted" style="margin-top:10px">إجمالي الإيراد ${F.money(d.revenue_total)} · متوسط قيمة الطلب ${F.money(d.avg_order)} · العقارات المسجلة ${d.properties}</p></div>
      </div>
      <div class="card"><div class="row"><h3 class="grow">الفنيون</h3><a class="btn sm ghost" href="#/admin/users?role=technician">إدارة الفنيين</a></div>
        <div class="tbl-wrap" style="box-shadow:none"><table class="tbl" style="min-width:480px"><thead><tr><th>الفني</th><th>الحالة</th><th>مهام مفتوحة</th><th>منجزة</th><th>التقييم</th></tr></thead><tbody>
        ${d.techs.map(t => `<tr><td>${esc(t.name)}</td><td><span class="pill ${t.available ? 'in_progress' : 'cancelled'}">${t.available ? 'متاح' : 'غير متاح'}</span></td><td>${t.open}</td><td>${t.done}</td><td>${t.rating ?? '—'}</td></tr>`).join('')}</tbody></table></div></div>`;
    $('[data-print]').onclick = () => window.print();
  };

  V.adm_orders = async (r) => {
    const q = r.q;
    layout(admNav('#/admin/orders') + `<div class="toolbar no-print">
      <input type="search" id="fq" placeholder="بحث برقم الطلب أو اسم العميل أو جواله" value="${esc(q.get('q') || '')}">
      <select id="fs"><option value="">كل الحالات</option>${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${q.get('status') === k ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <select id="fc"><option value="">كل الخدمات</option>${S.meta.categories.map(c => `<option value="${c.code}" ${q.get('cat') === c.code ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
      <button class="btn ghost" id="csv">${ICON('download')} تصدير Excel (CSV)</button></div><div id="ol"><div class="loader"><i></i></div></div>`, { title: 'الطلبات' });
    const apply = () => { const p = new URLSearchParams(); if ($('#fq').value.trim()) p.set('q', $('#fq').value.trim()); if ($('#fs').value) p.set('status', $('#fs').value); if ($('#fc').value) p.set('cat', $('#fc').value); go('#/admin/orders' + (p.toString() ? '?' + p : '')); };
    $('#fs').onchange = apply; $('#fc').onchange = apply; let tmr; $('#fq').oninput = () => { clearTimeout(tmr); tmr = setTimeout(apply, 600); };
    let list; try { list = await api('orders_all', { q: q.get('q') || '', status: q.get('status') || '', cat: q.get('cat') || '' }); } catch (e) { if (e === ABORT) return; $('#ol').innerHTML = errBox(e); return; }
    $('#ol').innerHTML = list.length ? `<p class="muted small">${list.length} طلب</p><div class="tbl-wrap"><table class="tbl"><thead><tr><th>رقم الطلب</th><th>العميل</th><th>الخدمة</th><th>البلدية</th><th>الموعد</th><th>الحالة</th><th>الفني</th><th>المبلغ</th></tr></thead><tbody>
      ${list.map(o => `<tr style="cursor:pointer" data-go="${o.id}"><td><b>${esc(o.code)}</b>${o.urgent ? ' <span class="pill urgent">طارئ</span>' : ''}<div class="small muted">${F.dt(o.created_at)}</div></td><td>${esc(o.customer.name)}<div class="small">${F.phoneHtml(o.customer.phone)}</div></td>
        <td>${esc(o.cat_name)}${o.service ? `<div class="small muted">${esc(o.service)}</div>` : ''}</td><td>${esc(o.property.municipality)}</td><td>${F.date(o.pref_date)}<div class="small muted">${esc(o.pref_slot)}</div></td>
        <td>${pill(o.status)}${o.quote_status === 'pending' ? ' <span class="pill gold">عرض سعر</span>' : ''}</td><td>${o.technician ? esc(o.technician.name) : '<span class="muted">غير مسند</span>'}</td><td class="money">${F.money(o.total ?? o.estimate)}${o.status === 'completed' ? `<div class="small" style="color:${o.paid ? 'var(--ok)' : 'var(--warn)'}">${o.paid ? 'مدفوع' : 'غير محصّل'}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>`
      : `<div class="empty">${ICON('orders')}<p>لا توجد طلبات مطابقة.</p></div>`;
    $('#ol').onclick = (e) => { const tr = e.target.closest('[data-go]'); if (tr) go('#/order/' + tr.dataset.go); };
    $('#csv').onclick = () => {
      const head = ['رقم الطلب', 'تاريخ الإنشاء', 'العميل', 'جوال العميل', 'الخدمة', 'الخدمة الفرعية', 'العقار', 'البلدية', 'تاريخ الموعد', 'الفترة', 'طارئ', 'الحالة', 'الفني', 'رسوم الزيارة', 'عرض السعر', 'حالة العرض', 'الإجمالي', 'طريقة الدفع', 'مدفوع', 'التقييم'];
      const rows = list.map(o => [o.code, F.dt(o.created_at), o.customer.name, F.phone(o.customer.phone), o.cat_name, o.service || '', o.property.name, o.property.municipality, F.date(o.pref_date), o.pref_slot, o.urgent ? 'نعم' : 'لا', STATUS[o.status], o.technician?.name || '', o.visit_fee, o.quote_amount ?? '', o.quote_status, o.total ?? '', o.payment_method === 'card' ? 'بطاقة' : 'نقداً', o.paid ? 'نعم' : 'لا', o.rating ?? '']);
      const csv = '﻿' + [head, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })); a.download = `baytak-orders-${todayQA()}.csv`; a.click();
    };
  };

  V.adm_users = async (r) => {
    const role = r.q.get('role') || 'customer';
    layout(admNav('#/admin/users') + `<div class="tabs">${[['customer', 'العملاء'], ['technician', 'الفنيون'], ['admin', 'الإدارة']].map(([k, t]) => `<button class="${role === k ? 'on' : ''}" data-role="${k}">${t}</button>`).join('')}</div>
      <div class="row" style="margin-bottom:12px"><button class="btn gold" data-add>${ICON('plus')} إضافة ${role === 'technician' ? 'فني' : role === 'admin' ? 'مدير' : 'عميل'}</button><button class="btn ghost" data-ucsv>${ICON('download')} تصدير Excel (CSV)</button></div><div id="ul"><div class="loader"><i></i></div></div>`, { title: 'المستخدمون' });
    let list; try { list = await api('users', { role }); } catch (e) { if (e === ABORT) return; $('#ul').innerHTML = errBox(e); return; }
    $('#ul').innerHTML = list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>الاسم</th><th>الجوال</th><th>${role === 'technician' ? 'التخصصات' : role === 'customer' ? 'العقارات' : 'البريد'}</th><th>الطلبات</th><th>آخر دخول</th><th>الحالة</th><th></th></tr></thead><tbody>
      ${list.map(u => `<tr><td><b>${esc(u.name)}</b><div class="small muted">منذ ${F.date(u.created_at)}</div></td><td>${F.phoneHtml(u.phone)}</td><td>${role === 'technician' ? u.specialties.map(catName).join('، ') : role === 'customer' ? u.properties : esc(u.email || '')}</td><td>${u.orders}</td><td>${u.last_login ? F.dt(u.last_login) : '—'}</td>
        <td><span class="pill ${u.active ? 'completed' : 'cancelled'}">${u.active ? 'نشط' : 'موقوف'}</span></td><td class="row" style="flex-wrap:nowrap"><button class="btn sm ghost" data-edit="${u.id}">تعديل</button><button class="btn sm ${u.active ? 'danger' : 'ok'}" data-tog="${u.id}">${u.active ? 'إيقاف' : 'تفعيل'}</button></td></tr>`).join('')}</tbody></table></div>`
      : `<div class="empty">${ICON('team')}<p>لا يوجد مستخدمون في هذه الفئة.</p></div>`;
    const form = (u) => sheet(u ? 'تعديل الحساب' : 'حساب جديد', `<form id="uf" novalidate>
        <div class="field"><label for="uf-r">نوع الحساب</label><select id="uf-r" name="role">${Object.entries(ROLE).map(([k, v]) => `<option value="${k}" ${(u ? u.role : role) === k ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
        <div class="field"><label for="uf-n">الاسم الكامل</label><input id="uf-n" name="name" type="text" maxlength="80" value="${esc(u?.name)}" required></div>
        ${u ? `<p class="small">الجوال: ${F.phoneHtml(u.phone)}</p>` : phoneField('phone')}
        <div class="field"><label for="uf-e">البريد (اختياري)</label><input id="uf-e" name="email" type="email" dir="ltr" maxlength="120" value="${esc(u?.email)}"></div>
        <div class="field" id="uf-sp"><label>التخصصات (للفنيين)</label><div class="choices">${S.meta.categories.map(c => `<label class="choice ${u?.specialties.includes(c.code) ? 'on' : ''}" style="flex-direction:row;align-items:center;gap:8px"><input type="checkbox" name="sp" value="${c.code}" ${u?.specialties.includes(c.code) ? 'checked' : ''}><b>${esc(c.name)}</b></label>`).join('')}</div></div>
        <div class="field ${CFG.demo ? 'hidden' : ''}"><label for="uf-p">${u ? 'كلمة مرور جديدة (اتركها فارغة للإبقاء على الحالية)' : 'كلمة المرور'}</label><input id="uf-p" name="password" type="text" minlength="6" autocomplete="off" dir="ltr"></div>
        <button class="btn block">حفظ</button></form>`, (bg, close) => {
      const f = $('#uf', bg); const sp = () => $('#uf-sp', bg).classList.toggle('hidden', f.role.value !== 'technician'); sp(); f.role.onchange = sp;
      f.onchange = (e) => { if (e.target.name === 'sp') e.target.closest('.choice').classList.toggle('on', e.target.checked); };
      f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => {
        const d = { role: f.role.value, name: f.name.value, email: f.email.value, password: f.password.value, specialties: $$('[name=sp]:checked', f).map(x => x.value) };
        if (u) d.id = u.id; else d.phone = f.phone.value;
        await api('user_save', d); close(); toast('تم حفظ الحساب'); go('#/admin/users?role=' + d.role);
      }); };
    });
    $('#main').onclick = async (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.role) go('#/admin/users?role=' + b.dataset.role);
      if (b.hasAttribute('data-add')) form(null);
      if (b.hasAttribute('data-ucsv')) csvDownload(`baytak-${role}-${todayQA()}.csv`, ['الاسم', 'الجوال', 'البريد', 'الدور', 'التخصصات', 'العقارات', 'الطلبات', 'تاريخ التسجيل', 'آخر دخول', 'الحالة'],
        list.map(u => [u.name, F.phone(u.phone), u.email || '', ROLE[u.role], u.specialties.map(catName).join('، '), u.properties, u.orders, F.date(u.created_at), u.last_login ? F.dt(u.last_login) : '', u.active ? 'نشط' : 'موقوف']));
      if (b.dataset.edit) form(list.find(u => u.id === +b.dataset.edit));
      if (b.dataset.tog) { try { await api('user_toggle', { id: +b.dataset.tog }); toast('تم تحديث حالة الحساب'); render(); } catch (er) { toast(er.message, true); } }
    };
  };

  V.adm_pricing = async () => {
    layout(admNav('#/admin/pricing') + '<div class="loader"><i></i></div>', { title: 'الخدمات والأسعار' });
    await loadMeta();
    const st = S.meta.settings;
    $('#main').innerHTML = admNav('#/admin/pricing') + `<form id="prf">
      <div class="card"><h3>رسوم الزيارة لكل خدمة</h3><div class="grid2">${S.meta.categories.map(c => `<div class="field"><label>${esc(c.name)} (ر.ق)</label><input type="number" min="0" step="1" data-vf="${c.code}" value="${+c.visit_fee}"></div>`).join('')}</div>
        <div class="grid2"><div class="field"><label>رسوم الطلب الطارئ (ر.ق)</label><input type="number" min="0" name="urgent_fee" value="${+st.urgent_fee}"></div><div class="field"><label>رسوم المسافة للمواقع البعيدة (ر.ق)</label><input type="number" min="0" name="distance_fee" value="${+st.distance_fee}"><div class="hint">تُطبَّق على: ${st.far_municipalities.join('، ')}</div></div></div></div>
      ${S.meta.categories.map(c => `<div class="card"><h3>${esc(c.name)}</h3>${S.meta.services.filter(s => s.cat === c.code).map(s => `<div class="row" style="margin-bottom:8px"><input type="text" class="grow" data-sn="${s.id}" value="${esc(s.name)}" style="flex:2;min-width:160px" aria-label="اسم الخدمة"><input type="number" min="0" data-sp="${s.id}" value="${+s.price_from}" style="flex:1;min-width:90px" aria-label="السعر"><label class="check"><input type="checkbox" data-sa="${s.id}" checked> مفعّلة</label></div>`).join('')}
        <div class="row"><input type="text" data-newn="${c.code}" placeholder="خدمة جديدة" style="flex:2;min-width:160px"><input type="number" min="0" data-newp="${c.code}" placeholder="يبدأ من" style="flex:1;min-width:90px"></div></div>`).join('')}
      <button class="btn gold block">حفظ الأسعار</button></form>`;
    const f = $('#prf');
    f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn.gold'), async () => {
      await api('pricing_save', {
        categories: $$('[data-vf]', f).map(i => ({ code: i.dataset.vf, visit_fee: +i.value })),
        services: $$('[data-sp]', f).map(i => ({ id: +i.dataset.sp, price_from: +i.value, name: $(`[data-sn="${i.dataset.sp}"]`, f).value, active: $(`[data-sa="${i.dataset.sp}"]`, f).checked })),
        new_services: $$('[data-newn]', f).filter(i => i.value.trim()).map(i => ({ cat: i.dataset.newn, name: i.value, price_from: +($(`[data-newp="${i.dataset.newn}"]`, f).value || 0) })),
        urgent_fee: +f.urgent_fee.value, distance_fee: +f.distance_fee.value });
      toast('تم حفظ الأسعار وتظهر للعملاء فوراً'); V.adm_pricing();
    }); };
  };

  V.adm_tickets = async () => {
    layout(admNav('#/admin/tickets') + '<div class="loader"><i></i></div>', { title: 'رسائل الدعم' });
    let list; try { list = await api('tickets_all'); } catch (e) { if (e === ABORT) return; $('#main').innerHTML = admNav('#/admin/tickets') + errBox(e); return; }
    $('#main').innerHTML = admNav('#/admin/tickets') + (list.length ? `<div class="list">${list.map(t => `<div class="card"><div class="row"><b class="grow">${esc(t.topic)} · ${esc(t.name)}</b><span class="pill ${t.status === 'open' ? 'new' : t.status === 'answered' ? 'completed' : ''}">${t.status === 'open' ? 'جديدة' : t.status === 'answered' ? 'تم الرد' : 'مغلقة'}</span></div>
      <div class="small">${F.phoneHtml(t.phone)} · ${F.dt(t.created_at)}${t.order_code ? ' · الطلب ' + esc(t.order_code) : ''}</div><p style="margin-top:8px">${esc(t.message)}</p>${t.reply ? `<div class="notice blue"><b>الرد:</b> ${esc(t.reply)}</div>` : ''}
      <div class="row"><button class="btn sm" data-reply="${t.id}">${t.reply ? 'تعديل الرد' : 'رد'}</button><a class="btn sm ghost" href="${wa(t.phone)}" target="_blank" rel="noopener">واتساب</a><a class="btn sm ghost" href="tel:${esc(t.phone)}">اتصال</a></div></div>`).join('')}</div>`
      : `<div class="empty">${ICON('support')}<p>لا توجد رسائل دعم.</p></div>`);
    $('#main').onclick = (e) => { const b = e.target.closest('[data-reply]'); if (!b) return; const t = list.find(x => x.id === +b.dataset.reply);
      sheet('الرد على ' + esc(t.name), `<form id="rp"><p class="small muted">${esc(t.message)}</p><div class="field"><label for="rp-t">الرد</label><textarea id="rp-t" name="reply" maxlength="2000" required>${esc(t.reply)}</textarea></div><label class="check" style="margin-bottom:12px"><input type="checkbox" name="close"> إغلاق الرسالة بعد الرد</label><button class="btn block">إرسال الرد</button></form>`,
        (bg, close) => { const f = $('#rp', bg); f.onsubmit = (ev) => { ev.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api('ticket_reply', { id: t.id, reply: f.reply.value, close: f.close.checked }); close(); toast('تم إرسال الرد'); V.adm_tickets(); }); }; }); };
  };

  V.adm_settings = async () => {
    layout(admNav('#/admin/settings') + '<div class="loader"><i></i></div>', { title: 'الإعدادات' });
    await loadMeta(); const st = S.meta.settings;
    let audit = []; try { audit = await api('audit'); } catch (e) {}
    $('#main').innerHTML = admNav('#/admin/settings') + `<form id="sf" class="card"><h3>بيانات التواصل والتشغيل</h3><div class="grid2">${phoneField('support_phone', st.support_phone, 'هاتف الدعم')}${phoneField('support_whatsapp', st.support_whatsapp, 'واتساب الدعم')}</div>
      <div class="field"><label for="s-e">بريد الدعم</label><input id="s-e" name="support_email" type="email" dir="ltr" value="${esc(st.support_email)}"></div>
      <div class="field"><label for="s-h">ساعات العمل</label><input id="s-h" name="working_hours" type="text" maxlength="200" value="${esc(st.working_hours)}"></div>
      <div class="field"><label for="s-c">سياسة الإلغاء (تظهر للعميل)</label><input id="s-c" name="cancel_note" type="text" maxlength="300" value="${esc(st.cancel_note)}"></div><button class="btn block">حفظ الإعدادات</button></form>
      <div class="card"><h3>سجل عمليات الإدارة</h3>${audit.length ? `<ul class="track">${audit.slice(0, 30).map(a => `<li class="done"><span class="dot"></span><b>${{ user_save: 'حفظ حساب', user_toggle: 'تغيير حالة حساب', pricing_save: 'تحديث الأسعار', settings_save: 'تحديث الإعدادات' }[a.action] || esc(a.action)}</b><small>${F.dt(a.at)} · ${esc(a.by || '')}</small></li>`).join('')}</ul>` : '<p class="muted">لا توجد عمليات بعد.</p>'}</div>`;
    const f = $('#sf'); f.onsubmit = (e) => { e.preventDefault(); submitting(f.querySelector('.btn'), async () => { await api('settings_save', formData(f)); toast('تم حفظ الإعدادات'); }); };
  };

  // ---------- الإشعارات الدورية ----------
  let pollT = null;
  async function poll() {
    if (!S.token) return;
    try {
      const n = await api('notifications', {}, { quiet: true, any: true });
      S.unread = n.unread;
      const bd = $('#nbadge'); if (bd) { bd.textContent = n.unread; bd.classList.toggle('hidden', !n.unread); }
      if (S.lastUnread >= 0 && n.unread > S.lastUnread) {
        const x = n.items.find(i => !i.read);
        if (x) {
          toast(x.title);
          if ('Notification' in window && Notification.permission === 'granted' && document.hidden && navigator.serviceWorker) {
            navigator.serviceWorker.ready.then(reg => reg.showNotification(x.title, { body: x.body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', lang: 'ar', dir: 'rtl', tag: 'btk-' + x.id, data: { url: x.order_id ? '#/order/' + x.order_id : '#/notifications' } })).catch(() => {});
          }
          const r = parseHash(); if (r.parts[0] === 'order' && x.order_id === +r.parts[1] && !document.querySelector('.sheet-bg')) render();
        }
      }
      S.lastUnread = n.unread;
    } catch (e) {}
  }
  function startPolling() { clearInterval(pollT); poll(); pollT = setInterval(() => { if (!document.hidden) poll(); }, 25000); }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) poll(); });

  // ---------- وضع العرض: التنقل بين الأدوار ----------
  async function demoSwitch(role) {
    if (role === 'visitor') {
      if (S.token) { try { await api('logout', {}, { quiet: true, any: true }); } catch (e) {} }
      setSession(null, null); clearInterval(pollT); toast('تتصفح الآن بصفتك زائراً'); return go('#/');
    }
    const d = await api('demo_login', { role }, { any: true });
    setSession(d.token, d.user); S.wizard = null; startPolling();
    toast('دخلت بدور ' + ROLE[d.user.role] + ': ' + d.user.name); go(homeOf(d.user));
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-demo]');
    if (b && CFG.demo) { e.preventDefault(); demoSwitch(b.dataset.demo).catch(er => toast(er.message, true)); return; }
    const r = e.target.closest('[data-demo-reset]');
    if (r && CFG.demo && confirm('إعادة بيانات العرض إلى حالتها الأولى؟')) { window.BTK_DEMO.reset(); setSession(null, null); clearInterval(pollT); S.wizard = null; toast('أُعيدت بيانات العرض إلى حالتها الأولى'); go('#/'); }
  });

  // ---------- العرض ----------
  async function render() {
    const r = parseHash();
    const k = r.parts[0] || 'home';
    const fn = V[k]; const g = ++S.gen;
    document.querySelectorAll('.sheet-bg').forEach(x => x.parentNode.removeChild(x));
    try {
      if (!fn) return go(homeOf(S.user));
      await fn(r);
    } catch (e) { if (e === ABORT || g !== S.gen) return; console.error(e); layout(errBox(e)); }
  }
  window.addEventListener('hashchange', render);
  window.addEventListener('scroll', () => { const t = $('.topbar'); t && t.classList.toggle('scrolled', scrollY > 4); }, { passive: true });
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); S.installEvt = e; $$('[data-install]').forEach(b => b.classList.remove('hidden')); });

  // واجهة داخلية تستخدمها وحدات الإدارة المكتبية (office.js)
  window.BTK = { V, S, CFG, api, layout, sheet, toast, F, esc, go, render, admNav, needAdmin, csvDownload, formData, submitting, phoneField, loadMeta, applyTheme, errBox, todayQA, addDays, catName, stars, pill, ROLE, STATUS, ABORT, bars, $, $$, homeOf, setSession };

  (async function boot() {
    try { await loadMeta(); }
    catch (e) { if (e === ABORT) return; APP.innerHTML = `<div style="padding:40px 16px">${errBox(e)}</div>`; return; }
    if (S.user) startPolling();
    render();
    if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  })();
})();
