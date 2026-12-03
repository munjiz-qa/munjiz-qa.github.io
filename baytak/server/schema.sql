-- «بيتك وعزبتك» · أحد منتجات منجز
-- الخادم: مخطط خاص baytak غير مكشوف للواجهة، والوصول كله عبر الدالة الموحدة public.btk(action, token, payload)
-- المعرّفة بصلاحية المالك. كل إجراء يتحقق من الجلسة والدور قبل التنفيذ.

create schema if not exists baytak;
revoke all on schema baytak from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'revoke all on schema baytak from anon, authenticated'; end if;
end $$;

-- ===================== الجداول =====================
create table if not exists baytak.settings (
  id int primary key default 1 check (id = 1),
  brand text not null default 'بيتك وعزبتك',
  support_phone text not null default '+97451600498',
  support_whatsapp text not null default '+97451600498',
  support_email text not null default 'munijizqa@gmail.com',
  urgent_fee numeric(10,2) not null default 100,
  distance_fee numeric(10,2) not null default 50,
  far_municipalities text[] not null default array['الشمال','الشحانية','الخور والذخيرة'],
  cancel_window_note text not null default 'يمكن إلغاء الطلب مجاناً قبل تحرك الفني إلى موقعك.',
  working_hours text not null default 'يومياً من 7:00 صباحاً حتى 11:00 مساءً، والطوارئ على مدار الساعة',
  updated_at timestamptz not null default now()
);
insert into baytak.settings (id) values (1) on conflict do nothing;

create table if not exists baytak.categories (
  code text primary key,
  name text not null,
  short text not null,
  visit_fee numeric(10,2) not null,
  sort int not null default 0,
  active boolean not null default true
);

create table if not exists baytak.services (
  id serial primary key,
  cat text not null references baytak.categories(code) on update cascade,
  name text not null,
  price_from numeric(10,2) not null default 0,
  sort int not null default 0,
  active boolean not null default true
);

create table if not exists baytak.users (
  id bigserial primary key,
  role text not null check (role in ('customer','technician','admin')),
  full_name text not null,
  phone text not null unique,
  email text,
  pass_hash text not null,
  specialties text[] not null default '{}',
  available boolean not null default true,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  last_login timestamptz
);

create table if not exists baytak.sessions (
  token_hash text primary key,
  user_id bigint not null references baytak.users(id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists baytak.attempts (
  id bigserial primary key,
  k text not null,
  at timestamptz not null default now()
);
create index if not exists btk_attempts_k on baytak.attempts (k, at);

create table if not exists baytak.properties (
  id bigserial primary key,
  owner_id bigint not null references baytak.users(id) on delete cascade,
  kind text not null check (kind in ('villa','house','apartment','izba','istiraha','building','other')),
  name text not null,
  municipality text not null,
  zone text, street text, building text,
  area_name text,
  ac_units int,
  notes text,
  lat double precision, lng double precision,
  deleted boolean not null default false,
  created_at timestamptz not null default now()
);

create sequence if not exists baytak.order_seq;

create table if not exists baytak.orders (
  id bigserial primary key,
  code text not null unique,
  customer_id bigint not null references baytak.users(id),
  property_id bigint not null references baytak.properties(id),
  cat text not null references baytak.categories(code) on update cascade,
  service_id int references baytak.services(id),
  description text not null,
  urgent boolean not null default false,
  pref_date date not null,
  pref_slot text not null,
  status text not null default 'new' check (status in ('new','assigned','on_way','in_progress','completed','cancelled')),
  technician_id bigint references baytak.users(id),
  visit_fee numeric(10,2) not null default 0,
  urgent_fee numeric(10,2) not null default 0,
  distance_fee numeric(10,2) not null default 0,
  quote_amount numeric(10,2),
  quote_note text,
  quote_status text not null default 'none' check (quote_status in ('none','pending','approved','rejected')),
  total numeric(10,2),
  payment_method text not null default 'cash' check (payment_method in ('cash','card')),
  paid boolean not null default false,
  work_summary text,
  rating int check (rating between 1 and 5),
  review text,
  cancel_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create index if not exists btk_orders_customer on baytak.orders (customer_id, created_at desc);
create index if not exists btk_orders_tech on baytak.orders (technician_id, created_at desc);
create index if not exists btk_orders_status on baytak.orders (status);

create table if not exists baytak.order_events (
  id bigserial primary key,
  order_id bigint not null references baytak.orders(id) on delete cascade,
  at timestamptz not null default now(),
  actor_id bigint references baytak.users(id),
  kind text not null,
  note text
);
create index if not exists btk_events_order on baytak.order_events (order_id, at);

create table if not exists baytak.messages (
  id bigserial primary key,
  order_id bigint not null references baytak.orders(id) on delete cascade,
  sender_id bigint not null references baytak.users(id),
  body text not null,
  at timestamptz not null default now()
);
create index if not exists btk_messages_order on baytak.messages (order_id, at);

create table if not exists baytak.notifications (
  id bigserial primary key,
  user_id bigint not null references baytak.users(id) on delete cascade,
  title text not null,
  body text not null,
  order_id bigint,
  read boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists btk_notif_user on baytak.notifications (user_id, at desc);

create table if not exists baytak.tickets (
  id bigserial primary key,
  user_id bigint references baytak.users(id) on delete set null,
  name text, phone text,
  topic text not null,
  message text not null,
  order_code text,
  status text not null default 'open' check (status in ('open','answered','closed')),
  reply text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists baytak.audit (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor_id bigint,
  action text not null,
  detail jsonb
);

do $$ declare t text; begin
  foreach t in array array['settings','categories','services','users','sessions','attempts','properties','orders','order_events','messages','notifications','tickets','audit'] loop
    execute format('alter table baytak.%I enable row level security', t);
  end loop;
end $$;

-- ===================== البيانات الأساسية =====================
insert into baytak.categories (code, name, short, visit_fee, sort) values
 ('home',   'صيانة المنازل',              'فحص شامل وإصلاحات المنزل', 150, 1),
 ('ac',     'التكييف والتبريد',            'تركيب وصيانة وتنظيف المكيفات', 150, 2),
 ('finish', 'التشطيبات والصيانة العامة',   'دهانات وجبس وبلاط ونجارة', 200, 3),
 ('elec',   'الكهرباء',                    'أعطال وتمديدات وإنارة', 120, 4),
 ('plumb',  'السباكة',                     'تسربات وسخانات وخزانات', 120, 5),
 ('izba',   'صيانة العزب والاستراحات',     'مسابح وحدائق ومولدات وخيام', 250, 6)
on conflict (code) do nothing;

insert into baytak.services (cat, name, price_from, sort)
select * from (values
 ('home','فحص شامل للمنزل',250,1),('home','إصلاح الأبواب والأقفال',120,2),('home','تركيب الستائر والإكسسوارات',100,3),('home','مكافحة الحشرات',300,4),
 ('ac','تنظيف وتعقيم مكيف سبليت',120,1),('ac','تعبئة غاز مكيف',200,2),('ac','إصلاح عطل مكيف',150,3),('ac','تركيب مكيف جديد',350,4),('ac','صيانة مكيف مركزي',500,5),
 ('finish','دهانات داخلية وخارجية',800,1),('finish','أعمال الجبس والأسقف',600,2),('finish','تركيب وإصلاح البلاط',400,3),('finish','نجارة وتركيب أثاث',200,4),('finish','عزل الأسطح',1500,5),
 ('elec','إصلاح الأعطال الكهربائية',120,1),('elec','تركيب الإنارة والثريات',100,2),('elec','تمديدات ومقابس جديدة',150,3),('elec','فحص لوحة الكهرباء',200,4),
 ('plumb','كشف وإصلاح التسربات',150,1),('plumb','تركيب وصيانة السخانات',180,2),('plumb','تنظيف وتعقيم الخزانات',350,3),('plumb','تسليك المجاري',200,4),('plumb','تركيب الأدوات الصحية',150,5),
 ('izba','صيانة المسابح وتنظيفها',400,1),('izba','تنسيق وري الحدائق',350,2),('izba','صيانة المولدات',300,3),('izba','تجهيز الخيام والمجالس',600,4),('izba','تجهيز العزبة قبل الموسم',1200,5)
) v(cat,name,price_from,sort)
where not exists (select 1 from baytak.services);

-- ===================== أدوات التوحيد =====================
create or replace function baytak.err(msg text) returns void language plpgsql as $$
begin raise exception '%', msg using errcode = 'P0001'; end $$;

create or replace function baytak.digits(t text) returns text language sql immutable as $$
  select translate(coalesce(t, ''), '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789')
$$;

-- يعيد الجوال القطري بصيغة موحدة +974XXXXXXXX
create or replace function baytak.norm_phone(t text) returns text language plpgsql immutable as $$
declare s text;
begin
  s := regexp_replace(baytak.digits(t), '[^0-9]', '', 'g');
  if left(s, 5) = '00974' then s := substr(s, 6); elsif left(s, 3) = '974' and length(s) = 11 then s := substr(s, 4); end if;
  if s !~ '^[34567][0-9]{7}$' then perform baytak.err('رقم الجوال غير صحيح، اكتبه بثمانية أرقام مثل 5512 3456'); end if;
  return '+974' || s;
end $$;

create or replace function baytak.clean(t text, maxlen int default 500) returns text language sql immutable as $$
  select nullif(left(btrim(regexp_replace(coalesce(t, ''), '[\r\t ]+', ' ', 'g')), maxlen), '')
$$;

create or replace function baytak.norm_name(t text) returns text language plpgsql immutable as $$
declare s text;
begin
  s := baytak.clean(replace(coalesce(t,''), 'ـ', ''), 80);
  if s is null or length(s) < 3 then perform baytak.err('اكتب الاسم كاملاً'); end if;
  if s ~ '[0-9٠-٩<>{}@#$%^*=_|\\/]' then perform baytak.err('الاسم يجب أن يحتوي على حروف فقط'); end if;
  return s;
end $$;

create or replace function baytak.check_pass(p text) returns void language plpgsql as $$
begin
  if p is null or length(p) < 6 then perform baytak.err('كلمة المرور يجب ألا تقل عن 6 خانات'); end if;
end $$;

create or replace function baytak.hash(p text) returns text language sql as $$
  select extensions.crypt(p, extensions.gen_salt('bf', 8))
$$;

create or replace function baytak.notify(uid bigint, ttl text, bdy text, oid bigint default null) returns void language sql as $$
  insert into baytak.notifications (user_id, title, body, order_id) values (uid, ttl, bdy, oid)
$$;

create or replace function baytak.notify_admins(ttl text, bdy text, oid bigint default null) returns void language sql as $$
  insert into baytak.notifications (user_id, title, body, order_id)
  select id, ttl, bdy, oid from baytak.users where role = 'admin' and active
$$;

create or replace function baytak.event(oid bigint, actor bigint, k text, n text default null) returns void language sql as $$
  insert into baytak.order_events (order_id, actor_id, kind, note) values (oid, actor, k, n)
$$;

create or replace function baytak.status_label(s text) returns text language sql immutable as $$
  select case s when 'new' then 'جديد' when 'assigned' then 'تم تعيين فني' when 'on_way' then 'الفني في الطريق'
    when 'in_progress' then 'جارٍ التنفيذ' when 'completed' then 'مكتمل' when 'cancelled' then 'ملغى' else s end
$$;

create or replace function baytak.user_json(u baytak.users) returns jsonb language sql stable as $$
  select jsonb_build_object('id', u.id, 'role', u.role, 'name', u.full_name, 'phone', u.phone, 'email', u.email,
    'specialties', to_jsonb(u.specialties), 'available', u.available, 'active', u.active, 'created_at', u.created_at, 'last_login', u.last_login)
$$;

create or replace function baytak.order_json(o baytak.orders) returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', o.id, 'code', o.code, 'cat', o.cat, 'cat_name', c.name, 'service_id', o.service_id, 'service', s.name,
    'description', o.description, 'urgent', o.urgent, 'pref_date', o.pref_date, 'pref_slot', o.pref_slot,
    'status', o.status, 'status_label', baytak.status_label(o.status),
    'visit_fee', o.visit_fee, 'urgent_fee', o.urgent_fee, 'distance_fee', o.distance_fee,
    'quote_amount', o.quote_amount, 'quote_note', o.quote_note, 'quote_status', o.quote_status,
    'estimate', o.visit_fee + o.urgent_fee + o.distance_fee,
    'total', o.total, 'payment_method', o.payment_method, 'paid', o.paid, 'work_summary', o.work_summary,
    'rating', o.rating, 'review', o.review, 'cancel_reason', o.cancel_reason,
    'created_at', o.created_at, 'updated_at', o.updated_at, 'completed_at', o.completed_at,
    'property', jsonb_build_object('id', p.id, 'name', p.name, 'kind', p.kind, 'municipality', p.municipality, 'zone', p.zone, 'street', p.street, 'building', p.building, 'area_name', p.area_name, 'lat', p.lat, 'lng', p.lng),
    'customer', jsonb_build_object('id', cu.id, 'name', cu.full_name, 'phone', cu.phone),
    'technician', case when t.id is null then null else jsonb_build_object('id', t.id, 'name', t.full_name, 'phone', t.phone,
       'rating', (select round(avg(rating)::numeric, 1) from baytak.orders where technician_id = t.id and rating is not null)) end)
  from baytak.categories c, baytak.properties p, baytak.users cu
  left join baytak.users t on t.id = o.technician_id
  left join baytak.services s on s.id = o.service_id
  where c.code = o.cat and p.id = o.property_id and cu.id = o.customer_id
$$;

-- ===================== الدالة الموحدة =====================
create or replace function public.btk(action text, token text default null, p jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = baytak, public, extensions as $fn$
declare
  me baytak.users; o baytak.orders; u baytak.users; pr baytak.properties;
  r jsonb; v_id bigint; v_txt text; v_num numeric; st baytak.settings; tk text; n int;
begin
  p := coalesce(p, '{}'::jsonb);
  select * into st from baytak.settings where id = 1;
  -- الجلسة
  if token is not null and token <> '' then
    select us.* into me from baytak.sessions se join baytak.users us on us.id = se.user_id
     where se.token_hash = encode(extensions.digest(token, 'sha256'), 'hex') and se.expires_at > now() and us.active;
  end if;

  -- ========== إجراءات عامة ==========
  if action = 'meta' then
    return jsonb_build_object(
      'categories', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'short', short, 'visit_fee', visit_fee) order by sort), '[]') from baytak.categories where active),
      'services', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'cat', cat, 'name', name, 'price_from', price_from) order by cat, sort, id), '[]') from baytak.services where active),
      'settings', jsonb_build_object('support_phone', st.support_phone, 'support_whatsapp', st.support_whatsapp, 'support_email', st.support_email,
          'urgent_fee', st.urgent_fee, 'distance_fee', st.distance_fee, 'far_municipalities', to_jsonb(st.far_municipalities),
          'cancel_note', st.cancel_window_note, 'working_hours', st.working_hours),
      'stats', jsonb_build_object('completed', (select count(*) from baytak.orders where status = 'completed'),
          'technicians', (select count(*) from baytak.users where role = 'technician' and active),
          'rating', (select round(avg(rating)::numeric, 1) from baytak.orders where rating is not null)),
      'me', case when me.id is null then null else baytak.user_json(me) end);
  end if;

  if action = 'register' then
    v_txt := baytak.norm_phone(p->>'phone');
    perform baytak.check_pass(p->>'password');
    if exists (select 1 from baytak.users where phone = v_txt) then perform baytak.err('هذا الرقم مسجّل من قبل، يمكنك تسجيل الدخول مباشرة'); end if;
    if coalesce((p->>'agree')::boolean, false) is not true then perform baytak.err('يلزم الموافقة على الشروط وسياسة الخصوصية'); end if;
    insert into baytak.users (role, full_name, phone, email, pass_hash)
      values ('customer', baytak.norm_name(p->>'name'), v_txt, lower(baytak.clean(p->>'email', 120)), baytak.hash(p->>'password')) returning * into u;
    perform baytak.notify(u.id, 'مرحباً بك في بيتك وعزبتك', 'أضف عقارك الأول من «مدير عقاراتي» ثم اطلب خدمتك بخطوات قليلة.');
    action := 'login'; p := p || jsonb_build_object('phone', v_txt);
  end if;

  if action = 'login' then
    v_txt := baytak.norm_phone(p->>'phone');
    select count(*) into n from baytak.attempts where k = v_txt and at > now() - interval '15 minutes';
    if n >= 8 then perform baytak.err('محاولات كثيرة، حاول بعد ربع ساعة'); end if;
    select * into u from baytak.users where phone = v_txt;
    if u.id is null or u.pass_hash <> extensions.crypt(coalesce(p->>'password',''), u.pass_hash) then
      insert into baytak.attempts (k) values (v_txt);  -- يُحفظ لأننا نعيد الخطأ دون إلغاء العملية
      return jsonb_build_object('error', 'رقم الجوال أو كلمة المرور غير صحيحة');
    end if;
    if not u.active then perform baytak.err('الحساب موقوف، تواصل مع الدعم'); end if;
    tk := encode(extensions.gen_random_bytes(32), 'hex');
    insert into baytak.sessions values (encode(extensions.digest(tk, 'sha256'), 'hex'), u.id, now() + interval '60 days');
    update baytak.users set last_login = now() where id = u.id;
    delete from baytak.attempts where k = v_txt;
    delete from baytak.sessions where expires_at < now();
    return jsonb_build_object('token', tk, 'user', baytak.user_json(u));
  end if;

  if action in ('ticket_public','ticket_create') and baytak.clean(p->>'message', 2000) is null then perform baytak.err('اكتب رسالتك'); end if;

  if action = 'ticket_public' then
    insert into baytak.tickets (user_id, name, phone, topic, message)
      values (me.id, coalesce(me.full_name, baytak.norm_name(p->>'name')), coalesce(me.phone, baytak.norm_phone(p->>'phone')),
              coalesce(baytak.clean(p->>'topic', 80), 'استفسار عام'), baytak.clean(p->>'message', 2000))
      returning id into v_id;
    perform baytak.notify_admins('رسالة دعم جديدة', 'رسالة رقم ' || v_id || ' بحاجة إلى رد.');
    return jsonb_build_object('id', v_id);
  end if;

  -- ========== ما يلي يتطلب تسجيل الدخول ==========
  if me.id is null then perform baytak.err('انتهت الجلسة، سجّل الدخول من جديد'); end if;

  if action = 'me' then return baytak.user_json(me); end if;

  if action = 'logout' then
    delete from baytak.sessions where token_hash = encode(extensions.digest(token, 'sha256'), 'hex');
    return '{}'::jsonb;
  end if;

  if action = 'profile_save' then
    update baytak.users set full_name = baytak.norm_name(p->>'name'), email = lower(baytak.clean(p->>'email', 120)) where id = me.id returning * into me;
    return baytak.user_json(me);
  end if;

  if action = 'password_change' then
    if me.pass_hash <> extensions.crypt(coalesce(p->>'old',''), me.pass_hash) then perform baytak.err('كلمة المرور الحالية غير صحيحة'); end if;
    perform baytak.check_pass(p->>'new');
    update baytak.users set pass_hash = baytak.hash(p->>'new') where id = me.id;
    delete from baytak.sessions where user_id = me.id and token_hash <> encode(extensions.digest(token, 'sha256'), 'hex');
    return '{}'::jsonb;
  end if;

  if action = 'notifications' then
    return jsonb_build_object(
      'unread', (select count(*) from baytak.notifications where user_id = me.id and not read),
      'items', (select coalesce(jsonb_agg(x order by x.at desc), '[]') from (
         select id, title, body, order_id, read, at from baytak.notifications where user_id = me.id order by at desc limit 60) x));
  end if;

  if action = 'notifications_read' then
    update baytak.notifications set read = true where user_id = me.id and not read;
    return '{}'::jsonb;
  end if;

  if action = 'order_get' then
    select * into o from baytak.orders where id = (p->>'id')::bigint;
    if o.id is null or not (me.role = 'admin' or o.customer_id = me.id or o.technician_id = me.id) then perform baytak.err('الطلب غير موجود'); end if;
    return baytak.order_json(o) || jsonb_build_object(
      'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e.at, 'kind', e.kind, 'note', e.note, 'by', x.full_name, 'by_role', x.role) order by e.at, e.id), '[]')
                 from baytak.order_events e left join baytak.users x on x.id = e.actor_id where e.order_id = o.id),
      'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'at', m.at, 'body', m.body, 'mine', m.sender_id = me.id, 'by', x.full_name, 'by_role', x.role) order by m.at, m.id), '[]')
                 from baytak.messages m join baytak.users x on x.id = m.sender_id where m.order_id = o.id));
  end if;

  if action = 'message_send' then
    select * into o from baytak.orders where id = (p->>'id')::bigint;
    if o.id is null or not (me.role = 'admin' or o.customer_id = me.id or o.technician_id = me.id) then perform baytak.err('الطلب غير موجود'); end if;
    v_txt := baytak.clean(p->>'body', 1000);
    if v_txt is null then perform baytak.err('اكتب الرسالة'); end if;
    insert into baytak.messages (order_id, sender_id, body) values (o.id, me.id, v_txt);
    if me.id <> o.customer_id then perform baytak.notify(o.customer_id, 'رسالة جديدة على طلبك ' || o.code, left(v_txt, 120), o.id); end if;
    if o.technician_id is not null and me.id <> o.technician_id then perform baytak.notify(o.technician_id, 'رسالة جديدة على المهمة ' || o.code, left(v_txt, 120), o.id); end if;
    if me.role <> 'admin' and o.technician_id is null then perform baytak.notify_admins('رسالة على الطلب ' || o.code, left(v_txt, 120), o.id); end if;
    return '{}'::jsonb;
  end if;

  if action = 'tickets_mine' then
    return (select coalesce(jsonb_agg(to_jsonb(t) order by t.created_at desc), '[]') from baytak.tickets t where t.user_id = me.id);
  end if;

  -- ========== العميل ==========
  if action = 'properties' then
    return (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at), '[]') from (
      select pp.*, (select count(*) from baytak.orders where property_id = pp.id) orders_count,
             (select coalesce(sum(total), 0) from baytak.orders where property_id = pp.id and status = 'completed') spent,
             (select max(created_at) from baytak.orders where property_id = pp.id) last_order
      from baytak.properties pp where pp.owner_id = me.id and not pp.deleted) x);
  end if;

  if action = 'property_save' then
    if me.role <> 'customer' then perform baytak.err('هذه الخدمة للعملاء'); end if;
    v_txt := baytak.clean(p->>'municipality', 40);
    if v_txt is null or v_txt not in ('الدوحة','الريان','الوكرة','أم صلال','الخور والذخيرة','الشمال','الظعاين','الشحانية') then perform baytak.err('اختر البلدية'); end if;
    if baytak.clean(p->>'name', 60) is null then perform baytak.err('اكتب اسماً للعقار مثل: فيلا الدفنة'); end if;
    if coalesce(p->>'zone','') <> '' and baytak.digits(p->>'zone') !~ '^[0-9]{1,3}$' then perform baytak.err('رقم المنطقة من 1 إلى 3 أرقام'); end if;
    if coalesce(p->>'street','') <> '' and baytak.digits(p->>'street') !~ '^[0-9]{1,4}$' then perform baytak.err('رقم الشارع من 1 إلى 4 أرقام'); end if;
    if coalesce(p->>'building','') <> '' and baytak.digits(p->>'building') !~ '^[0-9]{1,4}$' then perform baytak.err('رقم المبنى من 1 إلى 4 أرقام'); end if;
    if (p->>'id') is null then
      insert into baytak.properties (owner_id, kind, name, municipality, zone, street, building, area_name, ac_units, notes, lat, lng)
      values (me.id, coalesce(p->>'kind','villa'), baytak.clean(p->>'name', 60), v_txt, nullif(baytak.digits(p->>'zone'),''), nullif(baytak.digits(p->>'street'),''), nullif(baytak.digits(p->>'building'),''),
              baytak.clean(p->>'area_name', 60), nullif(p->>'ac_units','')::int, baytak.clean(p->>'notes', 500), nullif(p->>'lat','')::float8, nullif(p->>'lng','')::float8)
      returning * into pr;
    else
      update baytak.properties set kind = coalesce(p->>'kind', kind), name = baytak.clean(p->>'name', 60), municipality = v_txt,
        zone = nullif(baytak.digits(p->>'zone'),''), street = nullif(baytak.digits(p->>'street'),''), building = nullif(baytak.digits(p->>'building'),''),
        area_name = baytak.clean(p->>'area_name', 60), ac_units = nullif(p->>'ac_units','')::int, notes = baytak.clean(p->>'notes', 500),
        lat = nullif(p->>'lat','')::float8, lng = nullif(p->>'lng','')::float8
      where id = (p->>'id')::bigint and owner_id = me.id and not deleted returning * into pr;
      if pr.id is null then perform baytak.err('العقار غير موجود'); end if;
    end if;
    return to_jsonb(pr);
  end if;

  if action = 'property_delete' then
    if exists (select 1 from baytak.orders where property_id = (p->>'id')::bigint and status not in ('completed','cancelled')) then
      perform baytak.err('لا يمكن حذف عقار عليه طلب مفتوح'); end if;
    update baytak.properties set deleted = true where id = (p->>'id')::bigint and owner_id = me.id;
    return '{}'::jsonb;
  end if;

  if action = 'order_create' then
    if me.role <> 'customer' then perform baytak.err('إنشاء الطلبات متاح لحسابات العملاء'); end if;
    select * into pr from baytak.properties where id = (p->>'property_id')::bigint and owner_id = me.id and not deleted;
    if pr.id is null then perform baytak.err('اختر العقار'); end if;
    if not exists (select 1 from baytak.categories where code = p->>'cat' and active) then perform baytak.err('اختر نوع الخدمة'); end if;
    if (p->>'service_id') is not null and not exists (select 1 from baytak.services where id = (p->>'service_id')::int and cat = p->>'cat') then perform baytak.err('الخدمة غير متاحة'); end if;
    v_txt := baytak.clean(p->>'description', 1500);
    if v_txt is null or length(v_txt) < 5 then perform baytak.err('صف المشكلة باختصار حتى يستعد الفني'); end if;
    if (p->>'pref_date')::date < (now() at time zone 'Asia/Qatar')::date or (p->>'pref_date')::date > (now() at time zone 'Asia/Qatar')::date + 60 then perform baytak.err('اختر موعداً خلال الستين يوماً القادمة'); end if;
    if coalesce(p->>'pref_slot','') not in ('8:00 - 11:00 صباحاً','11:00 صباحاً - 2:00 ظهراً','2:00 - 5:00 عصراً','5:00 - 8:00 مساءً','8:00 - 11:00 مساءً','في أقرب وقت') then perform baytak.err('اختر الفترة المناسبة'); end if;
    insert into baytak.orders (code, customer_id, property_id, cat, service_id, description, urgent, pref_date, pref_slot, visit_fee, urgent_fee, distance_fee, payment_method)
    values ('BW-' || to_char(now() at time zone 'Asia/Qatar', 'YYYY') || '-' || lpad(nextval('baytak.order_seq')::text, 5, '0'),
            me.id, pr.id, p->>'cat', nullif(p->>'service_id','')::int, v_txt, coalesce((p->>'urgent')::boolean, false), (p->>'pref_date')::date, p->>'pref_slot',
            (select visit_fee from baytak.categories where code = p->>'cat'),
            case when coalesce((p->>'urgent')::boolean, false) then st.urgent_fee else 0 end,
            case when pr.municipality = any(st.far_municipalities) then st.distance_fee else 0 end,
            case when p->>'payment_method' = 'card' then 'card' else 'cash' end)
    returning * into o;
    perform baytak.event(o.id, me.id, 'created', 'تم استلام الطلب');
    perform baytak.notify(me.id, 'تم استلام طلبك ' || o.code, 'سنعيّن لك فنياً مختصاً ونبلغك فور ذلك.', o.id);
    perform baytak.notify_admins(case when o.urgent then 'طلب طارئ جديد ' else 'طلب جديد ' end || o.code,
       (select name from baytak.categories where code = o.cat) || ' · ' || pr.municipality, o.id);
    return baytak.order_json(o);
  end if;

  if action = 'orders_mine' then
    return (select coalesce(jsonb_agg(baytak.order_json(x) order by x.created_at desc), '[]') from baytak.orders x where x.customer_id = me.id);
  end if;

  if action = 'order_cancel' then
    select * into o from baytak.orders where id = (p->>'id')::bigint and (customer_id = me.id or me.role = 'admin');
    if o.id is null then perform baytak.err('الطلب غير موجود'); end if;
    if o.status not in ('new','assigned') and me.role <> 'admin' then perform baytak.err('لا يمكن الإلغاء بعد تحرك الفني، تواصل مع الدعم'); end if;
    if o.status in ('completed','cancelled') then perform baytak.err('الطلب مغلق'); end if;
    update baytak.orders set status = 'cancelled', cancel_reason = baytak.clean(p->>'reason', 300), updated_at = now() where id = o.id;
    perform baytak.event(o.id, me.id, 'cancelled', coalesce(baytak.clean(p->>'reason', 300), 'أُلغي الطلب'));
    if o.technician_id is not null then perform baytak.notify(o.technician_id, 'أُلغيت المهمة ' || o.code, 'لم تعد هذه المهمة مطلوبة.', o.id); end if;
    if me.role = 'admin' then perform baytak.notify(o.customer_id, 'أُلغي طلبك ' || o.code, coalesce(baytak.clean(p->>'reason', 300), 'تواصل معنا لأي استفسار.'), o.id);
    else perform baytak.notify_admins('ألغى العميل الطلب ' || o.code, coalesce(baytak.clean(p->>'reason', 300), 'دون ذكر سبب'), o.id); end if;
    return '{}'::jsonb;
  end if;

  if action = 'quote_respond' then
    select * into o from baytak.orders where id = (p->>'id')::bigint and customer_id = me.id;
    if o.id is null or o.quote_status <> 'pending' then perform baytak.err('لا يوجد عرض سعر بانتظار موافقتك'); end if;
    update baytak.orders set quote_status = case when (p->>'approve')::boolean then 'approved' else 'rejected' end, updated_at = now() where id = o.id returning * into o;
    perform baytak.event(o.id, me.id, 'quote_' || o.quote_status, case when o.quote_status = 'approved' then 'وافق العميل على عرض السعر ' || o.quote_amount || ' ر.ق' else 'اعتذر العميل عن عرض السعر' end);
    perform baytak.notify(o.technician_id, case when o.quote_status = 'approved' then 'تمت الموافقة على عرض السعر ' else 'رُفض عرض السعر ' end || o.code, 'المبلغ ' || o.quote_amount || ' ر.ق', o.id);
    return baytak.order_json(o);
  end if;

  if action = 'order_rate' then
    select * into o from baytak.orders where id = (p->>'id')::bigint and customer_id = me.id;
    if o.id is null or o.status <> 'completed' then perform baytak.err('التقييم متاح بعد اكتمال الطلب'); end if;
    if (p->>'rating')::int not between 1 and 5 then perform baytak.err('اختر عدد النجوم'); end if;
    update baytak.orders set rating = (p->>'rating')::int, review = baytak.clean(p->>'review', 500), updated_at = now() where id = o.id returning * into o;
    perform baytak.event(o.id, me.id, 'rated', 'التقييم ' || o.rating || ' من 5');
    perform baytak.notify(o.technician_id, 'تقييم جديد للمهمة ' || o.code, o.rating || ' من 5' || coalesce(' · ' || o.review, ''), o.id);
    if o.rating <= 2 then perform baytak.notify_admins('تقييم منخفض على الطلب ' || o.code, 'يحتاج متابعة جودة: ' || o.rating || ' من 5', o.id); end if;
    return baytak.order_json(o);
  end if;

  if action = 'ticket_create' then
    insert into baytak.tickets (user_id, name, phone, topic, message, order_code)
    values (me.id, me.full_name, me.phone, coalesce(baytak.clean(p->>'topic', 80), 'استفسار عام'), baytak.clean(p->>'message', 2000), baytak.clean(p->>'order_code', 20))
    returning id into v_id;
    perform baytak.notify_admins('رسالة دعم جديدة من ' || me.full_name, baytak.clean(p->>'topic', 80), null);
    return jsonb_build_object('id', v_id);
  end if;

  -- ========== الفني ==========
  if action = 'jobs' then
    if me.role <> 'technician' then perform baytak.err('هذه الصفحة للفنيين'); end if;
    return (select coalesce(jsonb_agg(baytak.order_json(x) order by (x.status in ('completed','cancelled')), x.pref_date, x.created_at), '[]') from baytak.orders x where x.technician_id = me.id);
  end if;

  if action = 'availability' then
    update baytak.users set available = coalesce((p->>'available')::boolean, not available) where id = me.id and role = 'technician' returning * into me;
    return baytak.user_json(me);
  end if;

  if action = 'job_status' then
    select * into o from baytak.orders where id = (p->>'id')::bigint and technician_id = me.id;
    if o.id is null then perform baytak.err('المهمة غير موجودة'); end if;
    v_txt := p->>'status';
    if not ((o.status = 'assigned' and v_txt = 'on_way') or (o.status in ('assigned','on_way') and v_txt = 'in_progress')) then
      perform baytak.err('لا يمكن الانتقال إلى هذه المرحلة الآن'); end if;
    update baytak.orders set status = v_txt, updated_at = now() where id = o.id returning * into o;
    perform baytak.event(o.id, me.id, v_txt, baytak.clean(p->>'note', 300));
    perform baytak.notify(o.customer_id, case v_txt when 'on_way' then 'الفني في الطريق إليك' else 'بدأ الفني العمل' end,
       'الطلب ' || o.code || ' · ' || me.full_name, o.id);
    return baytak.order_json(o);
  end if;

  if action = 'job_quote' then
    select * into o from baytak.orders where id = (p->>'id')::bigint and technician_id = me.id;
    if o.id is null or o.status not in ('on_way','in_progress') then perform baytak.err('عرض السعر يُرسل أثناء تنفيذ المهمة'); end if;
    if o.quote_status = 'pending' then perform baytak.err('يوجد عرض سعر بانتظار رد العميل'); end if;
    v_num := nullif(baytak.digits(p->>'amount'), '')::numeric;
    if v_num is null or v_num <= 0 or v_num > 100000 then perform baytak.err('اكتب مبلغ العرض بالريال القطري'); end if;
    if baytak.clean(p->>'note', 500) is null then perform baytak.err('اذكر ما يشمله العرض من أعمال وقطع'); end if;
    update baytak.orders set quote_amount = v_num, quote_note = baytak.clean(p->>'note', 500), quote_status = 'pending', status = 'in_progress', updated_at = now() where id = o.id returning * into o;
    perform baytak.event(o.id, me.id, 'quote', 'عرض سعر إضافي ' || v_num || ' ر.ق: ' || o.quote_note);
    perform baytak.notify(o.customer_id, 'عرض سعر بانتظار موافقتك', 'الطلب ' || o.code || ' · ' || v_num || ' ر.ق', o.id);
    return baytak.order_json(o);
  end if;

  if action = 'job_complete' then
    select * into o from baytak.orders where id = (p->>'id')::bigint and technician_id = me.id;
    if o.id is null or o.status not in ('on_way','in_progress') then perform baytak.err('أكمل المراحل السابقة أولاً'); end if;
    if o.quote_status = 'pending' then perform baytak.err('بانتظار رد العميل على عرض السعر'); end if;
    if baytak.clean(p->>'summary', 800) is null then perform baytak.err('اكتب ملخص العمل المنجز'); end if;
    update baytak.orders set status = 'completed', completed_at = now(), updated_at = now(), work_summary = baytak.clean(p->>'summary', 800),
      paid = coalesce((p->>'paid')::boolean, false),
      total = visit_fee + urgent_fee + distance_fee + case when quote_status = 'approved' then coalesce(quote_amount, 0) else 0 end
      where id = o.id returning * into o;
    perform baytak.event(o.id, me.id, 'completed', o.work_summary);
    perform baytak.notify(o.customer_id, 'اكتمل طلبك ' || o.code, 'الإجمالي ' || o.total || ' ر.ق · يسعدنا تقييمك للخدمة', o.id);
    perform baytak.notify_admins('اكتمل الطلب ' || o.code, me.full_name || ' · ' || o.total || ' ر.ق', o.id);
    return baytak.order_json(o);
  end if;

  -- ========== الإدارة ==========
  if me.role <> 'admin' then perform baytak.err('هذا الإجراء متاح للإدارة فقط'); end if;

  if action = 'dash' then
    return jsonb_build_object(
      'by_status', (select coalesce(jsonb_object_agg(status, c), '{}') from (select status, count(*) c from baytak.orders group by status) x),
      'today', (select count(*) from baytak.orders where (created_at at time zone 'Asia/Qatar')::date = (now() at time zone 'Asia/Qatar')::date),
      'urgent_open', (select count(*) from baytak.orders where urgent and status not in ('completed','cancelled')),
      'revenue_month', (select coalesce(sum(total),0) from baytak.orders where status = 'completed' and date_trunc('month', completed_at at time zone 'Asia/Qatar') = date_trunc('month', now() at time zone 'Asia/Qatar')),
      'revenue_total', (select coalesce(sum(total),0) from baytak.orders where status = 'completed'),
      'avg_order', (select coalesce(round(avg(total),0),0) from baytak.orders where status = 'completed'),
      'rating', (select round(avg(rating)::numeric,1) from baytak.orders where rating is not null),
      'customers', (select count(*) from baytak.users where role = 'customer'),
      'technicians', (select count(*) from baytak.users where role = 'technician' and active),
      'properties', (select count(*) from baytak.properties where not deleted),
      'open_tickets', (select count(*) from baytak.tickets where status = 'open'),
      'by_cat', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'code', c.code, 'orders', (select count(*) from baytak.orders where cat = c.code),
                 'revenue', (select coalesce(sum(total),0) from baytak.orders where cat = c.code and status = 'completed')) order by c.sort), '[]') from baytak.categories c),
      'by_muni', (select coalesce(jsonb_agg(jsonb_build_object('name', m, 'orders', c) order by c desc), '[]') from (
                 select pp.municipality m, count(*) c from baytak.orders oo join baytak.properties pp on pp.id = oo.property_id group by 1) x),
      'by_month', (select coalesce(jsonb_agg(jsonb_build_object('month', mo, 'orders', c, 'revenue', rv) order by mo), '[]') from (
                 select to_char(created_at at time zone 'Asia/Qatar', 'YYYY-MM') mo, count(*) c, coalesce(sum(total) filter (where status = 'completed'),0) rv
                 from baytak.orders where created_at > now() - interval '12 months' group by 1) x),
      'techs', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.full_name, 'available', t.available,
                 'open', (select count(*) from baytak.orders where technician_id = t.id and status in ('assigned','on_way','in_progress')),
                 'done', (select count(*) from baytak.orders where technician_id = t.id and status = 'completed'),
                 'rating', (select round(avg(rating)::numeric,1) from baytak.orders where technician_id = t.id and rating is not null)) order by t.full_name), '[]')
                from baytak.users t where t.role = 'technician' and t.active));
  end if;

  if action = 'orders_all' then
    return (select coalesce(jsonb_agg(baytak.order_json(x) order by x.created_at desc), '[]') from (
      select * from baytak.orders oo
      where (coalesce(p->>'status','') = '' or oo.status = p->>'status')
        and (coalesce(p->>'cat','') = '' or oo.cat = p->>'cat')
        and (coalesce(p->>'q','') = '' or oo.code ilike '%' || (p->>'q') || '%' or exists (select 1 from baytak.users cu where cu.id = oo.customer_id and (cu.full_name ilike '%' || (p->>'q') || '%' or cu.phone like '%' || regexp_replace(baytak.digits(p->>'q'), '[^0-9]', '', 'g') || '%')))
      order by oo.created_at desc limit 500) x);
  end if;

  if action = 'order_assign' then
    select * into o from baytak.orders where id = (p->>'id')::bigint;
    select * into u from baytak.users where id = (p->>'tech_id')::bigint and role = 'technician' and active;
    if o.id is null or u.id is null then perform baytak.err('اختر الطلب والفني'); end if;
    if o.status not in ('new','assigned') then perform baytak.err('يمكن الإسناد قبل تحرك الفني فقط'); end if;
    if o.technician_id is not null and o.technician_id <> u.id then perform baytak.notify(o.technician_id, 'أُعيد إسناد المهمة ' || o.code, 'أُسندت المهمة إلى زميل آخر.', o.id); end if;
    update baytak.orders set technician_id = u.id, status = 'assigned', updated_at = now() where id = o.id returning * into o;
    perform baytak.event(o.id, me.id, 'assigned', 'أُسند الطلب إلى الفني ' || u.full_name);
    perform baytak.notify(u.id, 'مهمة جديدة ' || o.code, (select name from baytak.categories where code = o.cat) || ' · ' || to_char(o.pref_date, 'DD/MM/YYYY') || ' · ' || o.pref_slot, o.id);
    perform baytak.notify(o.customer_id, 'تم تعيين فني لطلبك ' || o.code, 'الفني ' || u.full_name || ' سيتواصل معك قبل الزيارة.', o.id);
    return baytak.order_json(o);
  end if;

  if action = 'order_mark_paid' then
    update baytak.orders set paid = true, updated_at = now() where id = (p->>'id')::bigint and status = 'completed' returning * into o;
    if o.id is null then perform baytak.err('التحصيل للطلبات المكتملة'); end if;
    perform baytak.event(o.id, me.id, 'paid', 'تم تحصيل المبلغ ' || o.total || ' ر.ق');
    return baytak.order_json(o);
  end if;

  if action = 'users' then
    return (select coalesce(jsonb_agg(baytak.user_json(x) || jsonb_build_object(
      'orders', (select count(*) from baytak.orders where customer_id = x.id or technician_id = x.id),
      'properties', (select count(*) from baytak.properties where owner_id = x.id and not deleted)) order by x.created_at desc), '[]')
      from baytak.users x where coalesce(p->>'role','') = '' or x.role = p->>'role');
  end if;

  if action = 'user_save' then
    if coalesce(p->>'role','') not in ('customer','technician','admin') then perform baytak.err('اختر نوع الحساب'); end if;
    if (p->>'id') is null then
      perform baytak.check_pass(p->>'password');
      v_txt := baytak.norm_phone(p->>'phone');
      if exists (select 1 from baytak.users where phone = v_txt) then perform baytak.err('الرقم مسجّل لحساب آخر'); end if;
      insert into baytak.users (role, full_name, phone, email, pass_hash, specialties)
      values (p->>'role', baytak.norm_name(p->>'name'), v_txt, lower(baytak.clean(p->>'email', 120)), baytak.hash(p->>'password'),
              coalesce((select array_agg(x) from jsonb_array_elements_text(p->'specialties') x), '{}')) returning * into u;
    else
      update baytak.users set role = p->>'role', full_name = baytak.norm_name(p->>'name'), email = lower(baytak.clean(p->>'email', 120)),
        specialties = coalesce((select array_agg(x) from jsonb_array_elements_text(p->'specialties') x), '{}'),
        pass_hash = case when coalesce(p->>'password','') <> '' then baytak.hash(p->>'password') else pass_hash end
      where id = (p->>'id')::bigint returning * into u;
      if u.id = me.id and u.role <> 'admin' then perform baytak.err('لا يمكنك تغيير دور حسابك'); end if;
      if coalesce(p->>'password','') <> '' then perform baytak.check_pass(p->>'password'); delete from baytak.sessions where user_id = u.id; end if;
    end if;
    insert into baytak.audit (actor_id, action, detail) values (me.id, 'user_save', jsonb_build_object('user', u.id, 'role', u.role));
    return baytak.user_json(u);
  end if;

  if action = 'user_toggle' then
    if (p->>'id')::bigint = me.id then perform baytak.err('لا يمكنك إيقاف حسابك'); end if;
    update baytak.users set active = not active where id = (p->>'id')::bigint returning * into u;
    delete from baytak.sessions where user_id = u.id and not u.active;
    insert into baytak.audit (actor_id, action, detail) values (me.id, 'user_toggle', jsonb_build_object('user', u.id, 'active', u.active));
    return baytak.user_json(u);
  end if;

  if action = 'pricing_save' then
    update baytak.categories c set visit_fee = (x->>'visit_fee')::numeric from jsonb_array_elements(p->'categories') x where c.code = x->>'code' and (x->>'visit_fee')::numeric >= 0;
    update baytak.services s set price_from = (x->>'price_from')::numeric, name = coalesce(baytak.clean(x->>'name', 80), s.name), active = coalesce((x->>'active')::boolean, true)
      from jsonb_array_elements(p->'services') x where s.id = (x->>'id')::int and (x->>'price_from')::numeric >= 0;
    insert into baytak.services (cat, name, price_from, sort)
      select x->>'cat', baytak.clean(x->>'name', 80), (x->>'price_from')::numeric, 99 from jsonb_array_elements(p->'new_services') x where baytak.clean(x->>'name', 80) is not null;
    if p ? 'urgent_fee' then update baytak.settings set urgent_fee = (p->>'urgent_fee')::numeric, distance_fee = (p->>'distance_fee')::numeric, updated_at = now(); end if;
    insert into baytak.audit (actor_id, action) values (me.id, 'pricing_save');
    return '{}'::jsonb;
  end if;

  if action = 'settings_save' then
    update baytak.settings set support_phone = baytak.norm_phone(p->>'support_phone'), support_whatsapp = baytak.norm_phone(p->>'support_whatsapp'),
      support_email = coalesce(lower(baytak.clean(p->>'support_email', 120)), support_email),
      working_hours = coalesce(baytak.clean(p->>'working_hours', 200), working_hours),
      cancel_window_note = coalesce(baytak.clean(p->>'cancel_note', 300), cancel_window_note), updated_at = now();
    insert into baytak.audit (actor_id, action) values (me.id, 'settings_save');
    return '{}'::jsonb;
  end if;

  if action = 'tickets_all' then
    return (select coalesce(jsonb_agg(to_jsonb(t) order by (t.status <> 'open'), t.created_at desc), '[]') from baytak.tickets t);
  end if;

  if action = 'ticket_reply' then
    update baytak.tickets set reply = baytak.clean(p->>'reply', 2000), status = case when coalesce((p->>'close')::boolean, false) then 'closed' else 'answered' end, updated_at = now()
     where id = (p->>'id')::bigint returning user_id into v_id;
    if v_id is not null then perform baytak.notify(v_id, 'رد فريق الدعم على رسالتك', left(coalesce(p->>'reply',''), 140)); end if;
    return '{}'::jsonb;
  end if;

  -- حذف بيانات الاختبار الآلي اليومي (حسابات «عميل الاختبار» وطلباتها ورسائل «زائر الاختبار») حتى لا تؤثر على التقارير
  if action = 'cleanup_tests' then
    delete from baytak.orders where customer_id in (select id from baytak.users where role = 'customer' and full_name like 'عميل الاختبار%');
    delete from baytak.users where role = 'customer' and full_name like 'عميل الاختبار%';
    delete from baytak.tickets where name = 'زائر الاختبار';
    delete from baytak.notifications where order_id is not null and not exists (select 1 from baytak.orders where id = notifications.order_id);
    return jsonb_build_object('ok', true);
  end if;

  if action = 'audit' then
    return (select coalesce(jsonb_agg(jsonb_build_object('at', a.at, 'action', a.action, 'by', x.full_name, 'detail', a.detail) order by a.at desc), '[]')
      from (select * from baytak.audit order by at desc limit 100) a left join baytak.users x on x.id = a.actor_id);
  end if;

  perform baytak.err('إجراء غير معروف');
  return null;
end $fn$;

revoke all on function public.btk(text, text, jsonb) from public;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'anon') then execute 'grant execute on function public.btk(text, text, jsonb) to anon, authenticated'; end if;
end $$;
