// «بيتك وعزبتك» · وضع العرض: خادم كامل داخل المتصفح يطابق دالة الخادم public.btk إجراءً بإجراء،
// ببيانات عرض واقعية، ودخول مباشر لكل دور دون كلمات مرور. البيانات تُحفظ في هذا المتصفح فقط ويمكن إعادة ضبطها.
(() => {
  'use strict';
  const KEY = 'btk_demo_db_v3';
  const TZ = 'Asia/Qatar';
  const MUNIS = ['الدوحة', 'الريان', 'الوكرة', 'أم صلال', 'الخور والذخيرة', 'الشمال', 'الظعاين', 'الشحانية'];
  const SLOTS = ['8:00 - 11:00 صباحاً', '11:00 صباحاً - 2:00 ظهراً', '2:00 - 5:00 عصراً', '5:00 - 8:00 مساءً', '8:00 - 11:00 مساءً', 'في أقرب وقت'];
  const STATUS_L = { new: 'جديد', assigned: 'تم تعيين فني', on_way: 'الفني في الطريق', in_progress: 'جارٍ التنفيذ', completed: 'مكتمل', cancelled: 'ملغى' };
  const nowIso = () => new Date().toISOString();
  const qaDate = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: TZ });
  const addDays = (iso, n) => { const x = new Date(iso + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const err = (m) => { throw new Error(m); };
  const clean = (t, max = 500) => { const s = String(t ?? '').replace(/[\r\t ]+/g, ' ').trim().slice(0, max); return s || null; };
  const digits = (t) => String(t ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
  const normPhone = (t) => { let s = digits(t).replace(/\D/g, ''); if (s.startsWith('00974')) s = s.slice(5); else if (s.startsWith('974') && s.length === 11) s = s.slice(3); if (!/^[34567]\d{7}$/.test(s)) err('رقم الجوال غير صحيح، اكتبه بثمانية أرقام مثل 5512 3456'); return '+974' + s; };
  const normName = (t) => { const s = clean(String(t ?? '').replace(/ـ/g, ''), 80); if (!s || s.length < 3) err('اكتب الاسم كاملاً'); if (/[0-9٠-٩<>{}@#$%^*=_|\\/]/.test(s)) err('الاسم يجب أن يحتوي على حروف فقط'); return s; };
  const round1 = (a) => a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : null;

  // ---------- بيانات العرض ----------
  function seed() {
    let rs = 20261214; const rnd = () => (rs = (rs * 1103515245 + 12345) % 2147483648) / 2147483648;
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const D = { seq: { users: 0, props: 0, orders: 0, events: 0, msgs: 0, notif: 0, tickets: 0, audit: 0, services: 0 }, order_seq: 0 };
    const id = (k) => ++D.seq[k];
    D.settings = { support_phone: '+97451600498', support_whatsapp: '+97451600498', support_email: 'care@baytak.qa', urgent_fee: 100, distance_fee: 50,
      far_municipalities: ['الشمال', 'الشحانية', 'الخور والذخيرة'], cancel_window_note: 'يمكن إلغاء الطلب مجاناً قبل تحرك الفني إلى موقعك.',
      working_hours: 'يومياً من 7:00 صباحاً حتى 11:00 مساءً، والطوارئ على مدار الساعة' };
    D.categories = [
      ['home', 'صيانة المنازل', 'فحص شامل وإصلاحات المنزل', 150], ['ac', 'التكييف والتبريد', 'تركيب وصيانة وتنظيف المكيفات', 150],
      ['finish', 'التشطيبات والصيانة العامة', 'دهانات وجبس وبلاط ونجارة', 200], ['elec', 'الكهرباء', 'أعطال وتمديدات وإنارة', 120],
      ['plumb', 'السباكة', 'تسربات وسخانات وخزانات', 120], ['izba', 'صيانة العزب والاستراحات', 'مسابح وحدائق ومولدات وخيام', 250]
    ].map(([code, name, short, visit_fee], i) => ({ code, name, short, visit_fee, sort: i + 1, active: true }));
    D.services = [
      ['home', 'فحص شامل للمنزل', 250], ['home', 'إصلاح الأبواب والأقفال', 120], ['home', 'تركيب الستائر والإكسسوارات', 100], ['home', 'مكافحة الحشرات', 300],
      ['ac', 'تنظيف وتعقيم مكيف سبليت', 120], ['ac', 'تعبئة غاز مكيف', 200], ['ac', 'إصلاح عطل مكيف', 150], ['ac', 'تركيب مكيف جديد', 350], ['ac', 'صيانة مكيف مركزي', 500],
      ['finish', 'دهانات داخلية وخارجية', 800], ['finish', 'أعمال الجبس والأسقف', 600], ['finish', 'تركيب وإصلاح البلاط', 400], ['finish', 'نجارة وتركيب أثاث', 200], ['finish', 'عزل الأسطح', 1500],
      ['elec', 'إصلاح الأعطال الكهربائية', 120], ['elec', 'تركيب الإنارة والثريات', 100], ['elec', 'تمديدات ومقابس جديدة', 150], ['elec', 'فحص لوحة الكهرباء', 200],
      ['plumb', 'كشف وإصلاح التسربات', 150], ['plumb', 'تركيب وصيانة السخانات', 180], ['plumb', 'تنظيف وتعقيم الخزانات', 350], ['plumb', 'تسليك المجاري', 200], ['plumb', 'تركيب الأدوات الصحية', 150],
      ['izba', 'صيانة المسابح وتنظيفها', 400], ['izba', 'تنسيق وري الحدائق', 350], ['izba', 'صيانة المولدات', 300], ['izba', 'تجهيز الخيام والمجالس', 600], ['izba', 'تجهيز العزبة قبل الموسم', 1200]
    ].map(([cat, name, price_from], i) => ({ id: id('services'), cat, name, price_from, sort: i, active: true }));
    const ago = (days, h = 10) => { const d = new Date(Date.now() - days * 86400000); d.setUTCHours(h - 3, Math.floor(rnd() * 59), 0, 0); return d.toISOString(); };
    const U = (role, name, phone, extra = {}) => { const u = { id: id('users'), role, full_name: name, phone, email: null, specialties: [], available: true, active: true, created_at: ago(170 - D.seq.users * 6), last_login: ago(Math.floor(rnd() * 5)), ...extra }; D.users.push(u); return u; };
    D.users = [];
    const admin = U('admin', 'مدير المنصة', '+97450000001', { email: 'admin@baytak.qa' });
    const techs = [U('technician', 'محمد سالم الكعبي', '+97450000002', { specialties: ['ac', 'elec', 'home'] }),
      U('technician', 'يوسف عبدالله النعيمي', '+97450000003', { specialties: ['plumb', 'finish', 'izba'] }),
      U('technician', 'أحمد راشد المري', '+97450000004', { specialties: ['ac', 'izba'] }),
      U('technician', 'خالد ناصر السليطي', '+97450000005', { specialties: ['elec', 'plumb', 'home'], available: false })];
    const custs = [U('customer', 'حمد علي الهاجري', '+97450000010', { email: 'hamad@example.qa' }), U('customer', 'فاطمة جاسم الكواري', '+97455123456'),
      U('customer', 'عبدالله سعد المهندي', '+97433214567'), U('customer', 'مريم خليفة السويدي', '+97466789012'), U('customer', 'ناصر حمد العطية', '+97477012345'),
      U('customer', 'شركة الريان للعقارات', '+97444556677', { email: 'fm@alrayyan-re.qa' })];
    D.properties = [];
    const P = (owner, kind, name, municipality, area_name, zone, street, building, ac_units, notes) => { const p = { id: id('props'), owner_id: owner.id, kind, name, municipality, area_name, zone, street, building, ac_units, notes: notes || null, lat: null, lng: null, deleted: false, created_at: owner.created_at }; D.properties.push(p); return p; };
    const props = [P(custs[0], 'villa', 'فيلا العائلة', 'الدوحة', 'الدفنة', '66', '850', '12', 8), P(custs[0], 'izba', 'عزبة الشمال', 'الشمال', 'الرويس', null, null, null, 4, 'المدخل من الجهة الشرقية بجوار المزرعة'),
      P(custs[1], 'apartment', 'شقة اللؤلؤة', 'الدوحة', 'اللؤلؤة', '66', '901', '24', 3), P(custs[2], 'villa', 'فيلا معيذر', 'الريان', 'معيذر', '55', '340', '18', 7),
      P(custs[2], 'istiraha', 'استراحة الشحانية', 'الشحانية', 'الشحانية', null, null, null, 2, 'يوجد حارس عند البوابة'), P(custs[3], 'house', 'منزل الوكرة', 'الوكرة', 'الوكرة الجديدة', '90', '215', '7', 5),
      P(custs[4], 'villa', 'فيلا الخور', 'الخور والذخيرة', 'الخور', '74', '120', '33', 9), P(custs[4], 'izba', 'عزبة الخور', 'الخور والذخيرة', 'سميسمة', null, null, null, 3),
      P(custs[5], 'building', 'برج الريان السكني', 'الريان', 'عين خالد', '56', '1010', '45', 48), P(custs[5], 'building', 'مجمع أم صلال', 'أم صلال', 'أم صلال علي', '71', '605', '9', 32)];
    D.orders = []; D.events = []; D.messages = []; D.notifications = []; D.tickets = []; D.audit = [];
    const descs = { home: ['فحص شامل قبل استلام الفيلا من المقاول', 'باب المجلس لا يُغلق بإحكام والقفل متعطل'], ac: ['المكيف في المجلس لا يبرد جيداً ويصدر صوتاً', 'تنظيف وتعقيم مكيفات الغرف قبل الصيف', 'تسرب ماء من وحدة المكيف في غرفة النوم'],
      finish: ['دهان الواجهة الخارجية بعد موسم الغبار', 'تشققات في سقف الجبس بالصالة'], elec: ['انقطاع متكرر في قاطع المطبخ', 'تركيب إنارة خارجية للحديقة'],
      plumb: ['تسرب ماء تحت مغسلة المطبخ', 'السخان لا يعمل والماء بارد', 'تنظيف وتعقيم خزان المياه العلوي'], izba: ['تنظيف المسبح وفحص المضخة قبل الموسم', 'المولد لا يعمل ونحتاجه للمخيم الشتوي', 'تجهيز الخيمة والمجلس لموسم البر'] };
    const ev = (o, at, actor, kind, note) => D.events.push({ id: id('events'), order_id: o.id, at, actor_id: actor ? actor.id : null, kind, note });
    const reviews = ['خدمة ممتازة وفني محترف', 'وصل في الموعد وأنجز العمل بإتقان', 'تعامل راقٍ وأسعار واضحة', 'سريع ومنظم، أنصح به', null];
    for (let i = 0; i < 46; i++) {
      const pr = props[Math.floor(rnd() * props.length)], owner = D.users.find(u => u.id === pr.owner_id);
      const cat = pr.kind === 'izba' || pr.kind === 'istiraha' ? pick(['izba', 'izba', 'ac', 'elec', 'plumb']) : pick(['ac', 'ac', 'ac', 'plumb', 'elec', 'home', 'finish']);
      const svs = D.services.filter(s => s.cat === cat), sv = pick(svs);
      const daysAgo = i < 6 ? Math.floor(rnd() * 2) : Math.floor(rnd() * 175) + 1;
      const created = ago(daysAgo, 8 + Math.floor(rnd() * 12));
      let status = daysAgo > 3 ? (rnd() < 0.9 ? 'completed' : 'cancelled') : pick(['new', 'assigned', 'on_way', 'in_progress', 'completed']);
      if (i === 0) status = 'new'; if (i === 1) status = 'assigned'; if (i === 2) status = 'in_progress';
      const urgent = rnd() < 0.15, catO = D.categories.find(c => c.code === cat);
      const capable = techs.filter(t => t.specialties.includes(cat));
      const tech = status === 'new' ? null : pick(capable.length ? capable : techs);
      const prefDate = status === 'completed' || status === 'cancelled' ? qaDate(new Date(new Date(created).getTime() + 86400000)) : addDays(qaDate(), Math.floor(rnd() * 4));
      const o = { id: id('orders'), code: 'BW-' + new Date(created).getUTCFullYear() + '-' + String(++D.order_seq).padStart(5, '0'), customer_id: owner.id, property_id: pr.id, cat, service_id: sv.id,
        description: pick(descs[cat]), urgent, pref_date: prefDate, pref_slot: urgent ? 'في أقرب وقت' : pick(SLOTS.slice(0, 5)), status, technician_id: tech ? tech.id : null,
        visit_fee: catO.visit_fee, urgent_fee: urgent ? 100 : 0, distance_fee: D.settings.far_municipalities.includes(pr.municipality) ? 50 : 0,
        quote_amount: null, quote_note: null, quote_status: 'none', total: null, payment_method: rnd() < 0.55 ? 'card' : 'cash', paid: false, work_summary: null,
        rating: null, review: null, cancel_reason: null, created_at: created, updated_at: created, completed_at: null };
      ev(o, created, owner, 'created', 'تم استلام الطلب');
      if (tech) ev(o, new Date(new Date(created).getTime() + 3600000).toISOString(), admin, 'assigned', 'أُسند الطلب إلى الفني ' + tech.full_name);
      if (['in_progress', 'completed'].includes(status) && rnd() < 0.55) { o.quote_amount = Math.round((sv.price_from * (0.8 + rnd() * 1.6)) / 10) * 10; o.quote_note = sv.name + ' مع القطع والضمان'; o.quote_status = status === 'completed' ? (rnd() < 0.85 ? 'approved' : 'rejected') : 'pending'; }
      if (status === 'completed') {
        const done = new Date(Math.min(new Date(created).getTime() + 86400000 + 5 * 3600000, Date.now() - 2 * 3600000)).toISOString();
        o.completed_at = done; o.updated_at = done; o.work_summary = 'تم ' + sv.name + ' واختبار التشغيل وتسليم الموقع نظيفاً';
        o.total = o.visit_fee + o.urgent_fee + o.distance_fee + (o.quote_status === 'approved' ? o.quote_amount : 0);
        o.paid = rnd() < 0.88; if (o.paid) o.paid_at = new Date(Math.min(new Date(done).getTime() + (rnd() < 0.7 ? 0 : 86400000 * 3), Date.now() - 3600000)).toISOString(); if (rnd() < 0.8) { o.rating = rnd() < 0.75 ? 5 : 4; o.review = pick(reviews); o.review_consent = !!o.review; o.review_published = !!o.review && rnd() < 0.6; }
        ev(o, done, tech, 'completed', o.work_summary);
      }
      if (status === 'cancelled') { o.cancel_reason = pick(['حُلّت المشكلة', 'الموعد غير مناسب', 'لم أعد بحاجة إلى الخدمة']); ev(o, created, owner, 'cancelled', o.cancel_reason); }
      if (status === 'on_way') ev(o, nowIso(), tech, 'on_way', null);
      if (status === 'in_progress') { ev(o, nowIso(), tech, 'in_progress', null); if (o.quote_status === 'pending') ev(o, nowIso(), tech, 'quote', 'عرض سعر إضافي ' + o.quote_amount + ' ر.ق: ' + o.quote_note); }
      D.orders.push(o);
    }
    // طلب جارٍ واضح لعميل العرض مع محادثة
    const mine = D.orders.find(o => o.customer_id === custs[0].id && ['assigned', 'on_way', 'in_progress'].includes(o.status)) || D.orders[1];
    if (mine.customer_id !== custs[0].id) { mine.customer_id = custs[0].id; mine.property_id = props[0].id; }
    const mt = D.users.find(u => u.id === mine.technician_id) || techs[0]; mine.technician_id = mt.id; if (mine.status === 'new') mine.status = 'assigned';
    D.messages.push({ id: id('msgs'), order_id: mine.id, sender_id: custs[0].id, body: 'السلام عليكم، البوابة الرئيسية مفتوحة من الساعة 10 صباحاً', at: ago(0, 9) },
      { id: id('msgs'), order_id: mine.id, sender_id: mt.id, body: 'وعليكم السلام، أصل إن شاء الله في الموعد ومعي القطع اللازمة', at: ago(0, 9) });
    const N = (u, title, body, oid, read = true, at = ago(Math.floor(rnd() * 3))) => D.notifications.push({ id: id('notif'), user_id: u.id, title, body, order_id: oid || null, read, at });
    N(custs[0], 'مرحباً بك في بيتك وعزبتك', 'أضف عقارك الأول من «مدير عقاراتي» ثم اطلب خدمتك بخطوات قليلة.', null, true, custs[0].created_at);
    N(custs[0], 'تم تعيين فني لطلبك ' + mine.code, 'الفني ' + mt.full_name + ' سيتواصل معك قبل الزيارة.', mine.id, false);
    N(mt, 'مهمة جديدة ' + mine.code, 'التكييف والتبريد · ' + mine.pref_slot, mine.id, false);
    D.orders.filter(o => o.status === 'new').forEach(o => N(admin, (o.urgent ? 'طلب طارئ جديد ' : 'طلب جديد ') + o.code, D.categories.find(c => c.code === o.cat).name, o.id, false));
    D.tickets.push({ id: id('tickets'), user_id: custs[3].id, name: custs[3].full_name, phone: custs[3].phone, topic: 'اشتراك في باقة صيانة', message: 'أرغب في الاشتراك في باقة الفيلا لمنزلي في الوكرة، أرجو التواصل لتحديد موعد المعاينة.', order_code: null, status: 'open', reply: null, created_at: ago(1), updated_at: ago(1) },
      { id: id('tickets'), user_id: null, name: 'سلمان المنصوري', phone: '+97455667788', topic: 'الانضمام كفني', message: 'فني تكييف بخبرة 8 سنوات وأرغب في الانضمام إلى فريقكم.', order_code: null, status: 'open', reply: null, created_at: ago(2), updated_at: ago(2) },
      { id: id('tickets'), user_id: custs[1].id, name: custs[1].full_name, phone: custs[1].phone, topic: 'استفسار عام', message: 'هل تقدمون خدمة تنظيف خزانات المياه للعمارات؟', order_code: null, status: 'answered', reply: 'نعم، نقدمها بعقود دورية للمباني. يسعدنا تحديد موعد معاينة مجانية.', created_at: ago(9), updated_at: ago(8) });
    D.audit.push({ id: id('audit'), at: ago(20), actor_id: admin.id, action: 'pricing_save', detail: null }, { id: id('audit'), at: ago(12), actor_id: admin.id, action: 'user_save', detail: { user: techs[2].id, role: 'technician' } });
    D.sessions = {};
    if (window.BTK_DEMO && window.BTK_DEMO.ext) window.BTK_DEMO.ext.seed(D, { ago, rnd, pick, qaDate, addDays });
    return D;
  }

  let D;
  const load = () => { try { D = JSON.parse(localStorage.getItem(KEY)); } catch (e) { D = null; } if (!D || !D.users) { D = seed(); save(); } if (!D.office && window.BTK_DEMO.ext) { D = seed(); save(); } };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(D)); } catch (e) {} };

  const userById = (i) => D.users.find(u => u.id === +i);
  const userJson = (u) => ({ id: u.id, role: u.role, name: u.full_name, phone: u.phone, email: u.email, specialties: u.specialties.slice(), available: u.available, active: u.active, created_at: u.created_at, last_login: u.last_login });
  const techRating = (tid) => round1(D.orders.filter(o => o.technician_id === tid && o.rating).map(o => o.rating));
  const orderJson = (o) => {
    const c = D.categories.find(x => x.code === o.cat), p = D.properties.find(x => x.id === o.property_id), cu = userById(o.customer_id), t = o.technician_id ? userById(o.technician_id) : null, s = D.services.find(x => x.id === o.service_id);
    return { id: o.id, code: o.code, cat: o.cat, cat_name: c.name, service_id: o.service_id, service: s ? s.name : null, description: o.description, urgent: o.urgent, pref_date: o.pref_date, pref_slot: o.pref_slot,
      status: o.status, status_label: STATUS_L[o.status], visit_fee: o.visit_fee, urgent_fee: o.urgent_fee, distance_fee: o.distance_fee, quote_amount: o.quote_amount, quote_note: o.quote_note, quote_status: o.quote_status,
      estimate: o.visit_fee + o.urgent_fee + o.distance_fee, total: o.total, payment_method: o.payment_method, paid: o.paid, work_summary: o.work_summary, rating: o.rating, review: o.review, cancel_reason: o.cancel_reason,
      created_at: o.created_at, updated_at: o.updated_at, completed_at: o.completed_at, paid_at: o.paid_at || null, review_published: !!o.review_published, review_consent: !!o.review_consent,
      property: { id: p.id, name: p.name, kind: p.kind, municipality: p.municipality, zone: p.zone, street: p.street, building: p.building, area_name: p.area_name, lat: p.lat, lng: p.lng },
      customer: { id: cu.id, name: cu.full_name, phone: cu.phone },
      technician: t ? { id: t.id, name: t.full_name, phone: t.phone, rating: techRating(t.id) } : null };
  };
  const notify = (uid, title, body, oid) => { if (uid) D.notifications.push({ id: ++D.seq.notif, user_id: uid, title, body, order_id: oid || null, read: false, at: nowIso() }); };
  const notifyAdmins = (title, body, oid) => D.users.filter(u => u.role === 'admin' && u.active).forEach(u => notify(u.id, title, body, oid));
  const event = (o, actor, kind, note) => D.events.push({ id: ++D.seq.events, order_id: o.id, at: nowIso(), actor_id: actor ? actor.id : null, kind, note: note || null });
  const byDesc = (k) => (a, b) => String(b[k]).localeCompare(String(a[k]));
  const sum = (a) => a.reduce((x, y) => x + (+y || 0), 0);
  const settingsJson = () => { const s = D.settings; return { support_phone: s.support_phone, support_whatsapp: s.support_whatsapp, support_email: s.support_email, urgent_fee: s.urgent_fee, distance_fee: s.distance_fee, far_municipalities: s.far_municipalities.slice(), cancel_note: s.cancel_window_note, working_hours: s.working_hours }; };
  const session = (u) => { const tk = 'demo-' + u.id + '-' + Math.random().toString(36).slice(2); D.sessions[tk] = u.id; u.last_login = nowIso(); return { token: tk, user: userJson(u) }; };

  function handle(action, token, p) {
    p = p || {};
    const me = token && D.sessions[token] ? userById(D.sessions[token]) : null;
    const meA = me && me.active ? me : null;
    let o, u, pr;

    if (action === 'meta') return { categories: D.categories.filter(c => c.active).sort((a, b) => a.sort - b.sort).map(c => ({ code: c.code, name: c.name, short: c.short, visit_fee: c.visit_fee })),
      services: D.services.filter(s => s.active).sort((a, b) => a.cat.localeCompare(b.cat) || a.sort - b.sort || a.id - b.id).map(s => ({ id: s.id, cat: s.cat, name: s.name, price_from: s.price_from })),
      settings: settingsJson(), stats: { completed: D.orders.filter(o => o.status === 'completed').length, technicians: D.users.filter(u => u.role === 'technician' && u.active).length, rating: round1(D.orders.filter(o => o.rating).map(o => o.rating)) },
      me: meA ? userJson(meA) : null, demo: true, ...(window.BTK_DEMO.ext ? window.BTK_DEMO.ext.meta(D) : {}) };

    // دخول العرض المباشر بالدور، دون كلمة مرور
    if (action === 'demo_login') {
      const role = p.role || 'customer';
      u = role === 'customer' ? userById(D.users.find(x => x.phone === '+97450000010').id) : D.users.find(x => x.role === role && x.active);
      if (!u) err('لا يوجد حساب عرض لهذا الدور'); u.active = true; return session(u);
    }
    if (action === 'demo_reset') { D = seed(); save(); return { ok: true }; }

    if (action === 'register') {
      const ph = normPhone(p.phone);
      if (D.users.some(x => x.phone === ph)) err('هذا الرقم مسجّل من قبل، يمكنك تسجيل الدخول مباشرة');
      if (p.agree !== true && p.agree !== 'true') err('يلزم الموافقة على الشروط وسياسة الخصوصية');
      u = { id: ++D.seq.users, role: 'customer', full_name: normName(p.name), phone: ph, email: (clean(p.email, 120) || '').toLowerCase() || null, specialties: [], available: true, active: true, created_at: nowIso(), last_login: null };
      D.users.push(u); notify(u.id, 'مرحباً بك في بيتك وعزبتك', 'أضف عقارك الأول من «مدير عقاراتي» ثم اطلب خدمتك بخطوات قليلة.');
      return session(u);
    }
    if (action === 'login') {
      // في وضع العرض يكفي رقم الجوال، ولا تُطلب كلمة مرور
      const ph = normPhone(p.phone); u = D.users.find(x => x.phone === ph);
      if (!u) return { error: 'لا يوجد حساب بهذا الرقم في نسخة العرض، اختر أحد الأدوار بالأعلى أو أنشئ حساباً' };
      if (!u.active) err('الحساب موقوف، تواصل مع الدعم');
      return session(u);
    }
    if ((action === 'ticket_public' || action === 'ticket_create') && !clean(p.message, 2000)) err('اكتب رسالتك');
    if (action === 'ticket_public') {
      const t = { id: ++D.seq.tickets, user_id: meA ? meA.id : null, name: meA ? meA.full_name : normName(p.name), phone: meA ? meA.phone : normPhone(p.phone), topic: clean(p.topic, 80) || 'استفسار عام', message: clean(p.message, 2000), order_code: null, status: 'open', reply: null, created_at: nowIso(), updated_at: nowIso() };
      D.tickets.push(t); notifyAdmins('رسالة دعم جديدة', 'رسالة رقم ' + t.id + ' بحاجة إلى رد.'); return { id: t.id };
    }
    const X = window.BTK_DEMO.ext, ctx = { D, me: meA, err, clean, digits, normPhone, normName, nowIso, qaDate, addDays, userById, userJson, orderJson, notify, notifyAdmins, event, sum, round1, byDesc, techRating, STATUS_L, reseed: () => { D = seed(); return D; }, replace: (nd) => { D = nd; } };
    if (X) { const r = X.handle(action, p, ctx); if (r !== undefined) return r; }
    if (!meA) err('انتهت الجلسة، سجّل الدخول من جديد');
    const ME = meA;
    if (action === 'me') return userJson(ME);
    if (action === 'logout') { delete D.sessions[token]; return {}; }
    if (action === 'profile_save') { ME.full_name = normName(p.name); ME.email = (clean(p.email, 120) || '').toLowerCase() || null; return userJson(ME); }
    if (action === 'password_change') { if (!p.new || String(p.new).length < 6) err('كلمة المرور يجب ألا تقل عن 6 خانات'); return {}; }
    if (action === 'notifications') { const mine = D.notifications.filter(n => n.user_id === ME.id).sort(byDesc('at')); return { unread: mine.filter(n => !n.read).length, items: mine.slice(0, 60).map(n => ({ id: n.id, title: n.title, body: n.body, order_id: n.order_id, read: n.read, at: n.at })) }; }
    if (action === 'notifications_read') { D.notifications.forEach(n => { if (n.user_id === ME.id) n.read = true; }); return {}; }
    const canSee = (x) => x && (ME.role === 'admin' || x.customer_id === ME.id || x.technician_id === ME.id);
    if (action === 'order_get') {
      o = D.orders.find(x => x.id === +p.id); if (!canSee(o)) err('الطلب غير موجود');
      return { ...orderJson(o), events: D.events.filter(e => e.order_id === o.id).sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id).map(e => { const x = e.actor_id ? userById(e.actor_id) : null; return { at: e.at, kind: e.kind, note: e.note, by: x ? x.full_name : null, by_role: x ? x.role : null }; }),
        messages: D.messages.filter(m => m.order_id === o.id).sort((a, b) => a.at.localeCompare(b.at) || a.id - b.id).map(m => { const x = userById(m.sender_id); return { id: m.id, at: m.at, body: m.body, mine: m.sender_id === ME.id, by: x.full_name, by_role: x.role }; }) };
    }
    if (action === 'message_send') {
      o = D.orders.find(x => x.id === +p.id); if (!canSee(o)) err('الطلب غير موجود');
      const b = clean(p.body, 1000); if (!b) err('اكتب الرسالة');
      D.messages.push({ id: ++D.seq.msgs, order_id: o.id, sender_id: ME.id, body: b, at: nowIso() });
      if (ME.id !== o.customer_id) notify(o.customer_id, 'رسالة جديدة على طلبك ' + o.code, b.slice(0, 120), o.id);
      if (o.technician_id && ME.id !== o.technician_id) notify(o.technician_id, 'رسالة جديدة على المهمة ' + o.code, b.slice(0, 120), o.id);
      if (ME.role !== 'admin' && !o.technician_id) notifyAdmins('رسالة على الطلب ' + o.code, b.slice(0, 120), o.id);
      return {};
    }
    if (action === 'tickets_mine') return D.tickets.filter(t => t.user_id === ME.id).sort(byDesc('created_at'));
    if (action === 'properties') return D.properties.filter(x => x.owner_id === ME.id && !x.deleted).sort((a, b) => a.created_at.localeCompare(b.created_at)).map(x => {
      const os = D.orders.filter(y => y.property_id === x.id); return { ...x, orders_count: os.length, spent: sum(os.filter(y => y.status === 'completed').map(y => y.total)), last_order: os.length ? os.map(y => y.created_at).sort().pop() : null }; });
    if (action === 'property_save') {
      if (ME.role !== 'customer') err('هذه الخدمة للعملاء');
      const m = clean(p.municipality, 40); if (!m || !MUNIS.includes(m)) err('اختر البلدية');
      if (!clean(p.name, 60)) err('اكتب اسماً للعقار مثل: فيلا الدفنة');
      const z = digits(p.zone || ''), s = digits(p.street || ''), bd = digits(p.building || '');
      if (z && !/^\d{1,3}$/.test(z)) err('رقم المنطقة من 1 إلى 3 أرقام'); if (s && !/^\d{1,4}$/.test(s)) err('رقم الشارع من 1 إلى 4 أرقام'); if (bd && !/^\d{1,4}$/.test(bd)) err('رقم المبنى من 1 إلى 4 أرقام');
      const vals = { kind: p.kind || 'villa', name: clean(p.name, 60), municipality: m, zone: z || null, street: s || null, building: bd || null, area_name: clean(p.area_name, 60), ac_units: p.ac_units !== '' && p.ac_units != null ? +p.ac_units : null, notes: clean(p.notes, 500), lat: p.lat ? +p.lat : null, lng: p.lng ? +p.lng : null };
      if (!p.id) { pr = { id: ++D.seq.props, owner_id: ME.id, deleted: false, created_at: nowIso(), ...vals }; D.properties.push(pr); }
      else { pr = D.properties.find(x => x.id === +p.id && x.owner_id === ME.id && !x.deleted); if (!pr) err('العقار غير موجود'); Object.assign(pr, vals); }
      return { ...pr };
    }
    if (action === 'property_delete') {
      if (D.orders.some(x => x.property_id === +p.id && !['completed', 'cancelled'].includes(x.status))) err('لا يمكن حذف عقار عليه طلب مفتوح');
      pr = D.properties.find(x => x.id === +p.id && x.owner_id === ME.id); if (pr) pr.deleted = true; return {};
    }
    if (action === 'order_create') {
      if (ME.role !== 'customer') err('إنشاء الطلبات متاح لحسابات العملاء');
      pr = D.properties.find(x => x.id === +p.property_id && x.owner_id === ME.id && !x.deleted); if (!pr) err('اختر العقار');
      const c = D.categories.find(x => x.code === p.cat && x.active); if (!c) err('اختر نوع الخدمة');
      if (p.service_id != null && !D.services.some(s => s.id === +p.service_id && s.cat === p.cat)) err('الخدمة غير متاحة');
      const d = clean(p.description, 1500); if (!d || d.length < 5) err('صف المشكلة باختصار حتى يستعد الفني');
      const t = qaDate(); if (!p.pref_date || p.pref_date < t || p.pref_date > addDays(t, 60)) err('اختر موعداً خلال الستين يوماً القادمة');
      if (!SLOTS.includes(p.pref_slot)) err('اختر الفترة المناسبة');
      const urgent = p.urgent === true || p.urgent === 'true';
      o = { id: ++D.seq.orders, code: 'BW-' + t.slice(0, 4) + '-' + String(++D.order_seq).padStart(5, '0'), customer_id: ME.id, property_id: pr.id, cat: c.code, service_id: p.service_id != null ? +p.service_id : null,
        description: d, urgent, pref_date: p.pref_date, pref_slot: p.pref_slot, status: 'new', technician_id: null, visit_fee: c.visit_fee, urgent_fee: urgent ? D.settings.urgent_fee : 0,
        distance_fee: D.settings.far_municipalities.includes(pr.municipality) ? D.settings.distance_fee : 0, quote_amount: null, quote_note: null, quote_status: 'none', total: null,
        payment_method: p.payment_method === 'card' ? 'card' : 'cash', paid: false, work_summary: null, rating: null, review: null, cancel_reason: null, created_at: nowIso(), updated_at: nowIso(), completed_at: null };
      D.orders.push(o); event(o, ME, 'created', 'تم استلام الطلب');
      notify(ME.id, 'تم استلام طلبك ' + o.code, 'سنعيّن لك فنياً مختصاً ونبلغك فور ذلك.', o.id);
      notifyAdmins((urgent ? 'طلب طارئ جديد ' : 'طلب جديد ') + o.code, c.name + ' · ' + pr.municipality, o.id);
      return orderJson(o);
    }
    if (action === 'orders_mine') return D.orders.filter(x => x.customer_id === ME.id).sort(byDesc('created_at')).map(orderJson);
    if (action === 'order_cancel') {
      o = D.orders.find(x => x.id === +p.id && (x.customer_id === ME.id || ME.role === 'admin')); if (!o) err('الطلب غير موجود');
      if (!['new', 'assigned'].includes(o.status) && ME.role !== 'admin') err('لا يمكن الإلغاء بعد تحرك الفني، تواصل مع الدعم');
      if (['completed', 'cancelled'].includes(o.status)) err('الطلب مغلق');
      const why = clean(p.reason, 300); o.status = 'cancelled'; o.cancel_reason = why; o.updated_at = nowIso(); event(o, ME, 'cancelled', why || 'أُلغي الطلب');
      if (o.technician_id) notify(o.technician_id, 'أُلغيت المهمة ' + o.code, 'لم تعد هذه المهمة مطلوبة.', o.id);
      if (ME.role === 'admin') notify(o.customer_id, 'أُلغي طلبك ' + o.code, why || 'تواصل معنا لأي استفسار.', o.id); else notifyAdmins('ألغى العميل الطلب ' + o.code, why || 'دون ذكر سبب', o.id);
      return {};
    }
    if (action === 'quote_respond') {
      o = D.orders.find(x => x.id === +p.id && x.customer_id === ME.id); if (!o || o.quote_status !== 'pending') err('لا يوجد عرض سعر بانتظار موافقتك');
      o.quote_status = (p.approve === true || p.approve === 'true') ? 'approved' : 'rejected'; o.updated_at = nowIso();
      event(o, ME, 'quote_' + o.quote_status, o.quote_status === 'approved' ? 'وافق العميل على عرض السعر ' + o.quote_amount + ' ر.ق' : 'اعتذر العميل عن عرض السعر');
      notify(o.technician_id, (o.quote_status === 'approved' ? 'تمت الموافقة على عرض السعر ' : 'رُفض عرض السعر ') + o.code, 'المبلغ ' + o.quote_amount + ' ر.ق', o.id);
      return orderJson(o);
    }
    if (action === 'order_rate') {
      o = D.orders.find(x => x.id === +p.id && x.customer_id === ME.id); if (!o || o.status !== 'completed') err('التقييم متاح بعد اكتمال الطلب');
      const r = +p.rating; if (!(r >= 1 && r <= 5)) err('اختر عدد النجوم');
      o.rating = r; o.review = clean(p.review, 500); o.review_consent = !!p.consent && !!o.review; o.review_published = false; o.updated_at = nowIso(); event(o, ME, 'rated', 'التقييم ' + r + ' من 5');
      notify(o.technician_id, 'تقييم جديد للمهمة ' + o.code, r + ' من 5' + (o.review ? ' · ' + o.review : ''), o.id);
      if (r <= 2) notifyAdmins('تقييم منخفض على الطلب ' + o.code, 'يحتاج متابعة جودة: ' + r + ' من 5', o.id);
      return orderJson(o);
    }
    if (action === 'ticket_create') {
      const t = { id: ++D.seq.tickets, user_id: ME.id, name: ME.full_name, phone: ME.phone, topic: clean(p.topic, 80) || 'استفسار عام', message: clean(p.message, 2000), order_code: clean(p.order_code, 20), status: 'open', reply: null, created_at: nowIso(), updated_at: nowIso() };
      D.tickets.push(t); notifyAdmins('رسالة دعم جديدة من ' + ME.full_name, clean(p.topic, 80)); return { id: t.id };
    }
    // ---- الفني ----
    if (action === 'jobs') { if (ME.role !== 'technician') err('هذه الصفحة للفنيين'); return D.orders.filter(x => x.technician_id === ME.id).sort((a, b) => (['completed', 'cancelled'].includes(a.status) - ['completed', 'cancelled'].includes(b.status)) || a.pref_date.localeCompare(b.pref_date) || a.created_at.localeCompare(b.created_at)).map(orderJson); }
    if (action === 'availability') { if (ME.role === 'technician') ME.available = p.available != null ? !!p.available : !ME.available; return userJson(ME); }
    if (action === 'job_status') {
      o = D.orders.find(x => x.id === +p.id && x.technician_id === ME.id); if (!o) err('المهمة غير موجودة');
      const s = p.status; if (!((o.status === 'assigned' && s === 'on_way') || (['assigned', 'on_way'].includes(o.status) && s === 'in_progress'))) err('لا يمكن الانتقال إلى هذه المرحلة الآن');
      o.status = s; o.updated_at = nowIso(); event(o, ME, s, clean(p.note, 300));
      notify(o.customer_id, s === 'on_way' ? 'الفني في الطريق إليك' : 'بدأ الفني العمل', 'الطلب ' + o.code + ' · ' + ME.full_name, o.id); return orderJson(o);
    }
    if (action === 'job_quote') {
      o = D.orders.find(x => x.id === +p.id && x.technician_id === ME.id); if (!o || !['on_way', 'in_progress'].includes(o.status)) err('عرض السعر يُرسل أثناء تنفيذ المهمة');
      if (o.quote_status === 'pending') err('يوجد عرض سعر بانتظار رد العميل');
      const a = +digits(p.amount); if (!(a > 0 && a <= 100000)) err('اكتب مبلغ العرض بالريال القطري');
      const n = clean(p.note, 500); if (!n) err('اذكر ما يشمله العرض من أعمال وقطع');
      Object.assign(o, { quote_amount: a, quote_note: n, quote_status: 'pending', status: 'in_progress', updated_at: nowIso() });
      event(o, ME, 'quote', 'عرض سعر إضافي ' + a + ' ر.ق: ' + n); notify(o.customer_id, 'عرض سعر بانتظار موافقتك', 'الطلب ' + o.code + ' · ' + a + ' ر.ق', o.id); return orderJson(o);
    }
    if (action === 'job_complete') {
      o = D.orders.find(x => x.id === +p.id && x.technician_id === ME.id); if (!o || !['on_way', 'in_progress'].includes(o.status)) err('أكمل المراحل السابقة أولاً');
      if (o.quote_status === 'pending') err('بانتظار رد العميل على عرض السعر');
      const s = clean(p.summary, 800); if (!s) err('اكتب ملخص العمل المنجز');
      Object.assign(o, { status: 'completed', completed_at: nowIso(), updated_at: nowIso(), work_summary: s, paid: !!p.paid, paid_at: p.paid ? nowIso() : null, total: o.visit_fee + o.urgent_fee + o.distance_fee + (o.quote_status === 'approved' ? +o.quote_amount : 0) });
      event(o, ME, 'completed', s); notify(o.customer_id, 'اكتمل طلبك ' + o.code, 'الإجمالي ' + o.total + ' ر.ق · يسعدنا تقييمك للخدمة', o.id);
      notifyAdmins('اكتمل الطلب ' + o.code, ME.full_name + ' · ' + o.total + ' ر.ق', o.id); return orderJson(o);
    }
    // ---- الإدارة ----
    if (ME.role !== 'admin') err('هذا الإجراء متاح للإدارة فقط');
    const audit = (a, detail) => D.audit.push({ id: ++D.seq.audit, at: nowIso(), actor_id: ME.id, action: a, detail: detail || null });
    if (action === 'dash') {
      const done = D.orders.filter(x => x.status === 'completed'), ym = qaDate().slice(0, 7), t = qaDate();
      const by_status = {}; D.orders.forEach(x => { by_status[x.status] = (by_status[x.status] || 0) + 1; });
      const muni = {}; D.orders.forEach(x => { const m = D.properties.find(y => y.id === x.property_id).municipality; muni[m] = (muni[m] || 0) + 1; });
      const months = {}; const lim = new Date(Date.now() - 365 * 86400000).toISOString();
      D.orders.filter(x => x.created_at > lim).forEach(x => { const m = qaDate(new Date(x.created_at)).slice(0, 7); months[m] = months[m] || { month: m, orders: 0, revenue: 0 }; months[m].orders++; if (x.status === 'completed') months[m].revenue += +x.total; });
      return { by_status, today: D.orders.filter(x => qaDate(new Date(x.created_at)) === t).length, urgent_open: D.orders.filter(x => x.urgent && !['completed', 'cancelled'].includes(x.status)).length,
        revenue_month: sum(done.filter(x => qaDate(new Date(x.completed_at)).slice(0, 7) === ym).map(x => x.total)), revenue_total: sum(done.map(x => x.total)),
        avg_order: done.length ? Math.round(sum(done.map(x => x.total)) / done.length) : 0, rating: round1(D.orders.filter(x => x.rating).map(x => x.rating)),
        customers: D.users.filter(x => x.role === 'customer').length, technicians: D.users.filter(x => x.role === 'technician' && x.active).length, properties: D.properties.filter(x => !x.deleted).length,
        open_tickets: D.tickets.filter(x => x.status === 'open').length,
        by_cat: D.categories.slice().sort((a, b) => a.sort - b.sort).map(c => ({ name: c.name, code: c.code, orders: D.orders.filter(x => x.cat === c.code).length, revenue: sum(done.filter(x => x.cat === c.code).map(x => x.total)) })),
        by_muni: Object.entries(muni).map(([name, orders]) => ({ name, orders })).sort((a, b) => b.orders - a.orders),
        by_month: Object.values(months).sort((a, b) => a.month.localeCompare(b.month)),
        techs: D.users.filter(x => x.role === 'technician' && x.active).sort((a, b) => a.full_name.localeCompare(b.full_name, 'ar')).map(x => ({ id: x.id, name: x.full_name, available: x.available,
          open: D.orders.filter(y => y.technician_id === x.id && ['assigned', 'on_way', 'in_progress'].includes(y.status)).length, done: D.orders.filter(y => y.technician_id === x.id && y.status === 'completed').length, rating: techRating(x.id) })) };
    }
    if (action === 'orders_all') {
      const q = String(p.q || '').trim(), qd = digits(q).replace(/\D/g, '');
      return D.orders.filter(x => (!p.status || x.status === p.status) && (!p.cat || x.cat === p.cat) && (!q || x.code.toLowerCase().includes(q.toLowerCase()) || (() => { const c = userById(x.customer_id); return c.full_name.includes(q) || (qd && c.phone.includes(qd)); })()))
        .sort(byDesc('created_at')).slice(0, 500).map(orderJson);
    }
    if (action === 'order_assign') {
      o = D.orders.find(x => x.id === +p.id); u = D.users.find(x => x.id === +p.tech_id && x.role === 'technician' && x.active); if (!o || !u) err('اختر الطلب والفني');
      if (!['new', 'assigned'].includes(o.status)) err('يمكن الإسناد قبل تحرك الفني فقط');
      if (o.technician_id && o.technician_id !== u.id) notify(o.technician_id, 'أُعيد إسناد المهمة ' + o.code, 'أُسندت المهمة إلى زميل آخر.', o.id);
      o.technician_id = u.id; o.status = 'assigned'; o.updated_at = nowIso(); event(o, ME, 'assigned', 'أُسند الطلب إلى الفني ' + u.full_name);
      const [y, m, d] = o.pref_date.split('-');
      notify(u.id, 'مهمة جديدة ' + o.code, D.categories.find(c => c.code === o.cat).name + ' · ' + d + '/' + m + '/' + y + ' · ' + o.pref_slot, o.id);
      notify(o.customer_id, 'تم تعيين فني لطلبك ' + o.code, 'الفني ' + u.full_name + ' سيتواصل معك قبل الزيارة.', o.id); return orderJson(o);
    }
    if (action === 'order_mark_paid') { o = D.orders.find(x => x.id === +p.id && x.status === 'completed'); if (!o) err('التحصيل للطلبات المكتملة'); if (o.paid) err('هذا الطلب محصَّل من قبل'); if (window.BTK_DEMO.ext) window.BTK_DEMO.ext.guardDate(D, qaDate()); if (['cash', 'card', 'bank'].includes(p.method)) o.payment_method = p.method; o.paid = true; o.paid_at = nowIso(); o.updated_at = nowIso(); event(o, ME, 'paid', 'تم تحصيل المبلغ ' + o.total + ' ر.ق'); return orderJson(o); }
    if (action === 'users') return D.users.filter(x => !p.role || x.role === p.role).sort(byDesc('created_at')).map(x => ({ ...userJson(x), orders: D.orders.filter(y => y.customer_id === x.id || y.technician_id === x.id).length, properties: D.properties.filter(y => y.owner_id === x.id && !y.deleted).length }));
    if (action === 'user_save') {
      if (!['customer', 'technician', 'admin'].includes(p.role)) err('اختر نوع الحساب');
      const sp = Array.isArray(p.specialties) ? p.specialties.slice() : [];
      if (!p.id) {
        const ph = normPhone(p.phone); if (D.users.some(x => x.phone === ph)) err('الرقم مسجّل لحساب آخر');
        u = { id: ++D.seq.users, role: p.role, full_name: normName(p.name), phone: ph, email: (clean(p.email, 120) || '').toLowerCase() || null, specialties: sp, available: true, active: true, created_at: nowIso(), last_login: null }; D.users.push(u);
      } else {
        u = userById(p.id); if (!u) err('الحساب غير موجود'); if (u.id === ME.id && p.role !== 'admin') err('لا يمكنك تغيير دور حسابك');
        Object.assign(u, { role: p.role, full_name: normName(p.name), email: (clean(p.email, 120) || '').toLowerCase() || null, specialties: sp });
      }
      audit('user_save', { user: u.id, role: u.role }); return userJson(u);
    }
    if (action === 'user_toggle') { if (+p.id === ME.id) err('لا يمكنك إيقاف حسابك'); u = userById(p.id); u.active = !u.active; audit('user_toggle', { user: u.id, active: u.active }); return userJson(u); }
    if (action === 'pricing_save') {
      (p.categories || []).forEach(x => { const c = D.categories.find(y => y.code === x.code); if (c && +x.visit_fee >= 0) c.visit_fee = +x.visit_fee; });
      (p.services || []).forEach(x => { const s = D.services.find(y => y.id === +x.id); if (s && +x.price_from >= 0) { s.price_from = +x.price_from; s.name = clean(x.name, 80) || s.name; s.active = x.active !== false; } });
      (p.new_services || []).forEach(x => { if (clean(x.name, 80)) D.services.push({ id: ++D.seq.services, cat: x.cat, name: clean(x.name, 80), price_from: +x.price_from || 0, sort: 99, active: true }); });
      if (p.urgent_fee != null) { D.settings.urgent_fee = +p.urgent_fee; D.settings.distance_fee = +p.distance_fee; }
      audit('pricing_save'); return {};
    }
    if (action === 'settings_save') {
      Object.assign(D.settings, { support_phone: normPhone(p.support_phone), support_whatsapp: normPhone(p.support_whatsapp), support_email: (clean(p.support_email, 120) || D.settings.support_email).toLowerCase(),
        working_hours: clean(p.working_hours, 200) || D.settings.working_hours, cancel_window_note: clean(p.cancel_note, 300) || D.settings.cancel_window_note });
      audit('settings_save'); return {};
    }
    if (action === 'tickets_all') return D.tickets.slice().sort((a, b) => ((a.status !== 'open') - (b.status !== 'open')) || b.created_at.localeCompare(a.created_at));
    if (action === 'ticket_reply') { const t = D.tickets.find(x => x.id === +p.id); if (t) { t.reply = clean(p.reply, 2000); t.status = p.close ? 'closed' : 'answered'; t.updated_at = nowIso(); if (t.user_id) notify(t.user_id, 'رد فريق الدعم على رسالتك', String(p.reply || '').slice(0, 140)); } return {}; }
    if (action === 'cleanup_tests') return { ok: true };
    if (action === 'audit') return D.audit.slice().sort(byDesc('at')).slice(0, 100).map(a => ({ at: a.at, action: a.action, by: (userById(a.actor_id) || {}).full_name || null, detail: a.detail }));
    err('إجراء غير معروف');
  }

  window.BTK_DEMO = {
    call(action, token, p) {
      load();
      // نسخة عميقة تمنع تعديل البيانات المخزنة من الواجهة مباشرة
      const out = handle(action, token, JSON.parse(JSON.stringify(p || {})));
      save();
      return JSON.parse(JSON.stringify(out));
    },
    reset() { D = seed(); save(); }
  };
})();
