// إعدادات خادم «بيتك وعزبتك» (Supabase). المفتاح عام بطبيعته؛ الحماية كلها في دالة الخادم (server/schema.sql).
// عند التشغيل على خادم التطوير المحلي (المنفذ 8790) يُستخدم خادمه تلقائياً.
window.BTK_CONFIG = {
  url: location.port === '8790' ? location.origin : 'https://qxfadkkzkduiubswffkx.supabase.co',
  key: 'sb_publishable_nTF6eQydZiWSdCKDel0zmQ_XOZh7ius',
  version: '1.0.0'
};
