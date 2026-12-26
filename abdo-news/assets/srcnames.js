// توحيد أسماء المصادر عند العرض (قاعدة دائمة: توحيد شكل الأسماء في كل مكان).
// تصل الجهة الواحدة أحياناً بأكثر من تهجئة («ذا بينينسولا» و«بنينسولا» و«ذا بننسولا»)، فيُعرض لها اسم واحد
// بحسب نطاق رابطها، مع إبقاء ما بين القوسين (الوكالة الناقلة) كما هو. لا يغيّر الروابط ولا التواريخ ولا البيانات المحفوظة.
(function(){
const BY_HOST={
  'oic-oci.org':'منظمة التعاون الإسلامي','manassa.news':'المنصة','egypt-today.com':'إيجيبت توداي',
  'masrawy.com':'مصراوي','aa.com.tr':'وكالة الأناضول','reuters.com':'رويترز','arabic.cnn.com':'سي إن إن بالعربية',
  'news.un.org':'أخبار الأمم المتحدة','elaph.com':'إيلاف','ar.libyaobserver.ly':'ليبيا أوبزرفر','alyaum.com':'اليوم','dabangasudan.org':'دبنقا',
  'al-akhbar.com':'الأخبار','sharjah24.ae':'الشارقة 24','tasnimnews.ir':'تسنيم','swissinfo.ch':'سويس إنفو','radiotamazuj.org':'راديو تمازج',
  'azertag.az':'أذرتاج','facebook.com':'فيسبوك','hawarnews.com':'وكالة أنباء هاوار',
  'aawsat.com':'الشرق الأوسط','rtarabic.com':'آر تي عربي','skynewsarabia.com':'سكاي نيوز عربية','aljazeera.net':'الجزيرة نت',
  'bbc.com':'بي بي سي','bbc.co.uk':'بي بي سي','dw.com':'دويتشه فيله','enabbaladi.net':'عنب بلدي','arabic.euronews.com':'يورونيوز عربي',
  'sabanew.net':'وكالة سبأ','alayam.com':'الأيام البحرينية','annahar.com':'النهار','yemenmonitor.com':'يمن مونيتور','alghad.tv':'قناة الغد',
  'wam.ae':'وكالة أنباء الإمارات (وام)','theguardian.com':'الغارديان','lemonde.fr':'لوموند','haaretz.com':'هآرتس',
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
  'morningstaronline.co.uk':'Morning Star','egypt-today.com':'Egypt Today','apanews.net':'APA News','cruxnow.com':'Crux',
  'oic-oci.org':'Organisation of Islamic Cooperation','en.hespress.com':'Hespress English','libyaupdate.com':'Libya Update','manassa.news':'Al Manassa',
  'masrawy.com':'Masrawy','aa.com.tr':'Anadolu Agency','reuters.com':'Reuters','sana.sy':'SANA','spa.gov.sa':'Saudi Press Agency',
  'saba.ye':'Saba News Agency','lana.gov.ly':'Libyan News Agency (LANA)','south24.net':'South24 Center','arabic.cnn.com':'CNN Arabic',
  'news.un.org':'UN News','azertag.az':'AZERTAC',
  'aawsat.com':'Asharq Al-Awsat','rtarabic.com':'RT Arabic','skynewsarabia.com':'Sky News Arabia','aljazeera.net':'Al Jazeera Net',
  'bbc.com':'BBC','bbc.co.uk':'BBC','theguardian.com':'The Guardian','alquds.co.uk':'Al-Quds Al-Arabi','lemonde.fr':'Le Monde',
  'ukrinform.net':'Ukrinform','kyivindependent.com':'The Kyiv Independent','haaretz.com':'Haaretz','dw.com':'DW','enabbaladi.net':'Enab Baladi',
  'english.enabbaladi.net':'Enab Baladi','libyaherald.com':'Libya Herald','libyareview.com':'Libya Review','arabic.euronews.com':'Euronews Arabic',
  'euronews.com':'Euronews','sabanew.net':'Saba News Agency','npr.org':'NPR','alayam.com':'Al Ayam','iranintl.com':'Iran International',
  'annahar.com':'Annahar','thenationalnews.com':'The National','thecradle.co':'The Cradle','news.sky.com':'Sky News','yemenmonitor.com':'Yemen Monitor',
  'dabangasudan.org':'Dabanga','space.com':'Space.com','bleepingcomputer.com':'BleepingComputer','bloomberg.com':'Bloomberg','gov.uk':'GOV.UK',
  'marketscreener.com':'MarketScreener','thehackernews.com':'The Hacker News','techcrunch.com':'TechCrunch','theverge.com':'The Verge',
  'ukdefencejournal.org.uk':'UK Defence Journal','afp.com':'AFP','qz.com':'Quartz','simpleflying.com':'Simple Flying','wam.ae':'WAM',
  'alghad.tv':'Alghad TV','ap.org':'Associated Press',
  'aljazeera.com':'Al Jazeera English','cairo24.com':'Cairo 24','elbalad.news':'Sada El Balad','alborsaanews.com':'Alborsa News',
  'vetogate.com':'Vetogate','ua.news':'UA.News','aldawlanews.com':'Al Dawla News','rte.ie':'RTÉ','tribuneindia.com':'The Tribune',
  'almalnews.com':'Al Mal News','hurriyetdailynews.com':'Hürriyet Daily News','thenews.com.pk':'The News International','en.royanews.tv':'Roya News',
  'abcnews.com':'ABC News','oilprice.com':'OilPrice.com','live.euronext.com':'Euronext','clickondetroit.com':'ClickOnDetroit','thediplomat.com':'The Diplomat',
  'voanews.com':'Voice of America','abc.net.au':'ABC News (Australia)','france24.com':'France 24','memri.org':'MEMRI','channel4news.substack.com':'Channel 4 News',
  'en.politis.com.cy':'Politis','racer.com':'RACER','savageminds.co':'Savage Minds','ncr-iran.org':'NCRI','fiia.fi':'FIIA','economy-news.net':'Economy News',
  'arabic.anf-news.com':'ANF'
};
const host=u=>{try{return new URL(u).hostname.replace(/^www\./,'')}catch(e){return ''}};
// اسم آلي لا يصلح للعرض: نطاق أو رابط أو مسار («feeds.bbci.co.uk» و«taxonomy/term/2») أو عنوان صفحة ينتهي بشرطة
const JUNK=/^(https?:\/\/)?[\w-]+(\.[\w-]+)+\/?$|^[\w-]+(\/[\w-]+)+\/?$|\s[-–|]$/i;
const junk=n=>typeof n==='string'&&JUNK.test(n.trim());
function clean(n,url){
  const t=n.trim().replace(/\s*[-–|]$/,'').replace(/^https?:\/\//i,'').replace(/^(www|feeds?|rss)\./i,'').replace(/\/$/,'');
  return t.includes('/')?host(url).replace(/^(feeds?|rss)\./,'')||t:t;
}
function canon(name,url,en){
  if(junk(name)){const h=host(url),a=BY_HOST[h],e=BY_HOST_EN[h],c=en?(e||a):(a||e);return c||clean(name,url)}
  const c=(en?BY_HOST_EN:BY_HOST)[host(url)];if(!c||typeof name!=='string')return name;
  if(c.includes('('))return c; // اسم كامل ثابت مثل «وكالة الأنباء القطرية (قنا)»
  const m=name.match(/^(.*?)\s*(\([^)]*\))?\s*$/),suf=m&&m[2]?m[2]:'';
  // لاحقة تكرر اسم الجهة نفسها لا معنى لها
  const inner=suf?suf.slice(1,-1).trim():'';return inner&&inner!==c&&!ALIAS.has(inner)?c+' '+suf:c;
}
// يمرّ على أي كائن فيه رابط واسم (ar أو en أو name) ويوحّد الاسم بلغته
// لغة اسم المصدر تتبع لغة الخبر (نصه أو الخبر الحاوي لقائمة المصادر): «رويترز» تحت خبر عربي و«Reuters» تحت خبر إنجليزي.
// إن لم يكن للجهة اسم بتلك اللغة بقي اسمها كما ورد؛ وعند التباس اللغة يُعامل الاسم بحسب رسمه، والآلي منه بالعربية
const AR=/[\u0600-\u06FF]/;
const DIG=/[\u0660-\u0669\u06F0-\u06F9]/,DIG_G=/[\u0660-\u0669\u06F0-\u06F9]/g,DIG_KEYS=['title','name','text','headline','ar','summary','h'];
function lang(o,h){
  const t=o.title||o.ar||o.text||o.headline||o.h||'';
  if(typeof t==='string'&&t){return AR.test(t)?0:(o.ar?0:1)}
  if(typeof o.en==='string'&&o.en&&!o.ar&&!o.url)return 1;
  return h;
}
function walk(o,d,h){
  if(!o||typeof o!=='object'||(d|0)>12)return o;
  if(Array.isArray(o)){for(const x of o)walk(x,(d|0)+1,h);return o}
  const l=lang(o,h);
  // الأرقام في الأخبار والمصادر بالرسم الواحد المعتمد في الموقع (0–9)، ولو وردت هندية أو فارسية في عنوان مرصود آلياً
  if(typeof o.url==='string'||Array.isArray(o.sources))for(const k of DIG_KEYS){const v=o[k];if(typeof v==='string'&&DIG.test(v))o[k]=v.replace(DIG_G,c=>String((c.charCodeAt(0)&15)%10))}
  if(typeof o.url==='string'){if(typeof o.ar==='string')o.ar=canon(o.ar,o.url);if(typeof o.en==='string')o.en=canon(o.en,o.url,1);if(typeof o.name==='string')o.name=canon(o.name,o.url,l!==undefined?l:junk(o.name)?0:!AR.test(o.name))}
  for(const k in o){const v=o[k];if(v&&typeof v==='object')walk(v,(d|0)+1,k==='en'?1:k==='ar'?0:l)}
  return o;
}
window.KH_SRC={canon,walk};
})();
