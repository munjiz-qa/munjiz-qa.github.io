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
  'hurriyetdailynews.com':'حريت ديلي نيوز','cairolive24.com':'القاهرة 24','qna.org.qa':'وكالة الأنباء القطرية (قنا)',
  // جهات يلتقطها الرصد الآلي بعنوان صفحتها الرئيسية كاملاً («قناة ومنصة المشهد - أخبار العالم اليوم») فيُعرض اسمها وحده
  'abcnews.com':'إيه بي سي نيوز','almashhad.com':'المشهد','alquds.co.uk':'القدس العربي','attaqa.net':'الطاقة','france24.com':'فرانس 24',
  'manassa.news':'المنصة','almanassa.com':'المنصة','al-mirbad.com':'المربد','shfanews.net':'شبكة فلسطين للأنباء (شفا)','pnn.ps':'شبكة فلسطين الإخبارية',
  'safa.ps':'وكالة الصحافة الفلسطينية (صفا)','sarayanews.com':'وكالة أنباء سرايا','ultraalgeria.ultrasawt.com':'الترا جزائر',
  'mena.org.eg':'وكالة أنباء الشرق الأوسط','economy-news.net':'إيكونومي نيوز','arabic.anf-news.com':'وكالة فرات للأنباء'
};
// تهجئات أخرى للجهة نفسها: إن جاءت بين القوسين فهي تكرار للاسم وتُحذف
const ALIAS=new Set(['ذا بينينسولا','بنينسولا','ذا بننسولا','ذا بنينسولا','جلف تايمز','الخليج تايمز','الخليج تايمز القطرية','جلف نيوز','ذا ناشونال','قطر تربيون','عمان أوبزرفر','جريدة الراية','جريدة البورصة','البورصة','جريدة البيان','سعودي غازيت','تايمز أوف عمان']);
// الرسم الإنجليزي الواحد للجهة (للواجهة الإنجليزية)
const BY_HOST_EN={
  'aljazeera.com':'Al Jazeera English','cairo24.com':'Cairo 24','elbalad.news':'Sada El Balad','alborsaanews.com':'Alborsa News',
  'vetogate.com':'Vetogate','ua.news':'UA.News','aldawlanews.com':'Al Dawla News','rte.ie':'RTÉ','tribuneindia.com':'The Tribune',
  'almalnews.com':'Al Mal News','hurriyetdailynews.com':'Hürriyet Daily News','thenews.com.pk':'The News International','en.royanews.tv':'Roya News',
  'abcnews.com':'ABC News','oilprice.com':'OilPrice.com','live.euronext.com':'Euronext','clickondetroit.com':'ClickOnDetroit','thediplomat.com':'The Diplomat',
  'voanews.com':'Voice of America','abc.net.au':'ABC News (Australia)','france24.com':'France 24','memri.org':'MEMRI','channel4news.substack.com':'Channel 4 News',
  'en.politis.com.cy':'Politis','racer.com':'RACER','savageminds.co':'Savage Minds','ncr-iran.org':'NCRI','fiia.fi':'FIIA','economy-news.net':'Economy News',
  'arabic.anf-news.com':'ANF'
};
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(e){return ''}};
function canon(name,url,en){
  const c=(en?BY_HOST_EN:BY_HOST)[host(url)];if(!c||typeof name!=='string')return name;
  if(c.includes('('))return c; // اسم كامل ثابت مثل «وكالة الأنباء القطرية (قنا)»
  const m=name.match(/^(.*?)\s*(\([^)]*\))?\s*$/),suf=m&&m[2]?m[2]:'';
  // لاحقة تكرر اسم الجهة نفسها لا معنى لها
  const inner=suf?suf.slice(1,-1).trim():'';return inner&&inner!==c&&!ALIAS.has(inner)?c+' '+suf:c;
}
// يمرّ على أي كائن فيه رابط واسم (ar أو en أو name) ويوحّد الاسم بلغته
function walk(o,d){
  if(!o||typeof o!=='object'||(d|0)>12)return o;
  if(Array.isArray(o)){for(const x of o)walk(x,(d|0)+1);return o}
  if(typeof o.url==='string'){if(typeof o.ar==='string')o.ar=canon(o.ar,o.url);if(typeof o.en==='string')o.en=canon(o.en,o.url,1);if(typeof o.name==='string')o.name=canon(o.name,o.url,!/[\u0600-\u06FF]/.test(o.name))}
  for(const k in o){const v=o[k];if(v&&typeof v==='object')walk(v,(d|0)+1)}
  return o;
}
window.KH_SRC={canon,walk};
})();
