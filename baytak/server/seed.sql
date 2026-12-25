-- الحسابات الافتتاحية لـ«بيتك وعزبتك». تُغيَّر كلمات المرور من لوحة الإدارة بعد التسليم.
insert into baytak.users (role, full_name, phone, email, pass_hash, specialties) values
 ('admin',      'مدير المنصة',      '+97450000001', 'admin@baytak.qa', baytak.hash('Baytak@2026'), '{}'),
 ('technician', 'محمد سالم الكعبي', '+97450000002', null, baytak.hash('Fanni@2026'), array['ac','elec','home']),
 ('technician', 'يوسف عبدالله النعيمي', '+97450000003', null, baytak.hash('Fanni@2026'), array['plumb','finish','izba']),
 ('customer',   'عميل تجريبي',      '+97450000010', null, baytak.hash('Ameel@2026'), '{}')
on conflict (phone) do nothing;

insert into baytak.properties (owner_id, kind, name, municipality, zone, street, building, area_name, ac_units)
select id, 'villa', 'فيلا العائلة', 'الدوحة', '66', '850', '12', 'الدفنة', 8 from baytak.users
where phone = '+97450000010' and not exists (select 1 from baytak.properties p join baytak.users u on u.id = p.owner_id where u.phone = '+97450000010');

insert into baytak.properties (owner_id, kind, name, municipality, area_name, notes)
select id, 'izba', 'عزبة الشمال', 'الشمال', 'الرويس', 'المدخل من الجهة الشرقية بجوار المزرعة' from baytak.users
where phone = '+97450000010' and (select count(*) from baytak.properties p join baytak.users u on u.id = p.owner_id where u.phone = '+97450000010') = 1;
