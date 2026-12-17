// توحيد أسماء المصادر عند العرض (قاعدة دائمة: توحيد شكل الأسماء في كل مكان).
// تصل الجهة الواحدة أحياناً بأكثر من تهجئة («ذا بينينسولا» و«بنينسولا» و«ذا بننسولا»)، فيُعرض لها اسم واحد
// بحسب نطاق رابطها، مع إبقاء ما بين القوسين (الوكالة الناقلة) كما هو. لا يغيّر الروابط ولا التواريخ ولا البيانات المحفوظة.
(function(){
const BY_HOST={
  'thepeninsulaqatar.com':'ذا بنينسولا','gulfnews.com':'غلف نيوز','qatar-tribune.com':'قطر تريبيون','finance.yahoo.com':'ياهو فاينانس',
  'thenationalnews.com':'ذا ناشيونال','aljazeera.com':'الجزيرة الإنجليزية','gulf-times.com':'غلف تايمز','alborsaanews.com':'البورصة نيوز',
  'raya.com':'الراية','omanobserver.om':'عُمان أوبزرفر','albayan.ae':'البيان','saudigazette.com.sa':'سعودي جازيت','timesofoman.com':'تايمز أوف عُمان',
  'newsofbahrain.com':'نيوز أوف البحرين','aldawlanews.com':'بوابة الدولة الإخبارية','banker.news':'بنكر نيوز','investinglive.com':'إنفستنغ لايف',
  'telanganatoday.com':'تيلانغانا توداي','independentarabia.com':'إندبندنت عربية','timeskuwait.com':'تايمز كويت','alanba.com.kw':'الأنباء الكويتية',
  'moneycontrol.com':'موني كنترول','gulftoday.ae':'غلف توداي','gdnonline.com':'غلف ديلي نيوز','iranintl.com':'إيران إنترناشيونال',
  'hurriyetdailynews.com':'حريت ديلي نيوز','cairolive24.com':'القاهرة 24','qna.org.qa':'وكالة الأنباء القطرية (قنا)'
};
// تهجئات أخرى للجهة نفسها: إن جاءت بين القوسين فهي تكرار للاسم وتُحذف
const ALIAS=new Set(['ذا بينينسولا','بنينسولا','ذا بننسولا','ذا بنينسولا','جلف تايمز','الخليج تايمز','الخليج تايمز القطرية','جلف نيوز','ذا ناشونال','قطر تربيون','عمان أوبزرفر','جريدة الراية','جريدة البورصة','البورصة','جريدة البيان','سعودي غازيت','تايمز أوف عمان']);
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(e){return ''}};
function canon(name,url){
  const c=BY_HOST[host(url)];if(!c||typeof name!=='string')return name;
  if(c.includes('('))return c; // اسم كامل ثابت مثل «وكالة الأنباء القطرية (قنا)»
  const m=name.match(/^(.*?)\s*(\([^)]*\))?\s*$/),suf=m&&m[2]?m[2]:'';
  // لاحقة تكرر اسم الجهة نفسها لا معنى لها
  const inner=suf?suf.slice(1,-1).trim():'';return inner&&inner!==c&&!ALIAS.has(inner)?c+' '+suf:c;
}
// يمرّ على أي كائن فيه رابط واسم بالعربية (ar أو name) ويوحّد الاسم
function walk(o,d){
  if(!o||typeof o!=='object'||(d|0)>12)return o;
  if(Array.isArray(o)){for(const x of o)walk(x,(d|0)+1);return o}
  if(typeof o.url==='string'){if(typeof o.ar==='string')o.ar=canon(o.ar,o.url);if(typeof o.name==='string'&&/[\u0600-\u06FF]/.test(o.name))o.name=canon(o.name,o.url)}
  for(const k in o){const v=o[k];if(v&&typeof v==='object')walk(v,(d|0)+1)}
  return o;
}
window.KH_SRC={canon,walk};
})();
