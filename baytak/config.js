// إعدادات خادم «بيتك وعزبتك» (Supabase). المفتاح عام بطبيعته؛ الحماية كلها في دالة الخادم (server/schema.sql).
// عند التشغيل على خادم التطوير المحلي (المنفذ 8790) يُستخدم خادمه تلقائياً.
window.BTK_CONFIG = {
  url: location.port === '8790' ? location.origin : 'https://qxfadkkzkduiubswffkx.supabase.co',
  key: 'sb_publishable_nTF6eQydZiWSdCKDel0zmQ_XOZh7ius',
  version: '2.0.0',
  // نسخة العرض للشركاء: كل شيء مفتوح دون كلمات مرور، والبيانات تجريبية داخل المتصفح (assets/demo.js).
  // عند تفعيل حسابات العملاء والإدارة الفعلية اجعلها false فيعمل التطبيق على الخادم بتسجيل الدخول المعتاد.
  demo: true
};
