const app=document.getElementById('app'),KEY='munjiz-diabetes-v1';
let S={ok:{},bad:{},known:{},best:null,ar:true};
try{Object.assign(S,JSON.parse(localStorage.getItem(KEY)||'{}'))}catch(e){}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){}};
const mix=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const esc=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;');
const N=x=>`<span class="n">${x}</span>`,L='ABCD';
// تثبيت اتجاه النطاقات الرقمية داخل النص العربي
const A=s=>s.replace(/\d[\d.]*(–[\d.]+)?%|\d[\d.]*–[\d.]+/g,N);
let timer=null;
function paint(h,focus=true){clearInterval(timer);document.body.classList.toggle('noar',!S.ar);app.innerHTML=h;scrollTo(0,0);
  const t=app.querySelector('[data-f]');if(focus&&t){t.tabIndex=-1;t.focus({preventScroll:true})}}
const on=(sel,f)=>app.querySelectorAll(sel).forEach(b=>b.onclick=()=>f(b));
const head=(label,i,n)=>`<div class="row sp"><button data-home>الرئيسية</button><span class="mute" data-f>${label} ${N(`${i+1} / ${n}`)}</span><button data-ar aria-pressed="${S.ar}">${S.ar?'إخفاء الترجمة':'إظهار الترجمة'}</button></div>
<div class="bar" style="margin-top:14px"><i style="width:${(i+1)/n*100}%"></i></div>`;
function common(){on('[data-home]',()=>home());on('[data-ar]',b=>{S.ar=!S.ar;save();document.body.classList.toggle('noar',!S.ar);b.textContent=S.ar?'إخفاء الترجمة':'إظهار الترجمة';b.setAttribute('aria-pressed',S.ar)})}
const deck=ids=>mix(ids).map(id=>({id,q:MCQ[id],ord:mix([0,1,2,3]),pick:null}));
const optHTML=(d,k,x)=>{const o=d.q.o[k];return `<button class="opt" data-k="${k}" aria-pressed="${d.pick===k}"><i>${L[x]}</i><span>${esc(o[0])}${o[1]?`<span class="oa">${A(o[1])}</span>`:''}</span></button>`};

function home(){
  const all=MCQ.map((_,i)=>i),bad=all.filter(i=>S.bad[i]),done=all.filter(i=>S.ok[i]).length,kn=CARDS.filter((_,i)=>S.known[i]).length;
  paint(`<h1 data-f>تدريب محاضرة داء السكري</h1><p class="mute">الأسئلة بالإنجليزية كما في الامتحان، والترجمة العربية تحتها.</p>
<div class="scale" role="img" aria-label="حدود التشخيص: الصائم 100 و126، بعد ساعتين 140 و200، التراكمي 5.7 و6.5">
<div class="cap"><span></span><span>Normal</span><span>Prediabetes</span><span>Diabetes</span></div>
<div><span>FPG</span><span class="a">&lt; 100</span><span class="b">100–125</span><span class="c">≥ 126</span></div>
<div><span>OGTT</span><span class="a">&lt; 140</span><span class="b">140–199</span><span class="c">≥ 200</span></div>
<div><span>A1C %</span><span class="a">&lt; 5.7</span><span class="b">5.7–6.4</span><span class="c">≥ 6.5</span></div></div>
<h2>ابدأ</h2><div class="modes">
<button class="main" data-m="p"><b>تدريب بشرح فوري</b><small>تظهر الإجابة والسبب بعد كل سؤال</small><em>${MCQ.length}</em></button>
<button data-m="x"><b>امتحان تجريبي</b><small>20 سؤالاً في 20 دقيقة، والنتيجة في النهاية${S.best!=null?`. أفضل نتيجة: ${N(S.best+' / 20')}`:''}</small><em>20</em></button>
<button data-m="e"><b>أسئلة مقالية وتعداد</b><small>أجب أولاً ثم قارن بالإجابة النموذجية</small><em>${ESSAY.length}</em></button>
<button data-m="c"><b>بطاقات الأرقام والمصطلحات</b><small>حفظت ${N(kn+' / '+CARDS.length)}</small><em>${CARDS.length}</em></button>
${bad.length?`<button data-m="b"><b>أسئلة أخطأت فيها</b><small>يخرج السؤال من هنا عند إجابته صحيحاً</small><em>${bad.length}</em></button>`:''}</div>
<h2>تقدمك</h2><p class="mute">أجبت صحيحاً عن ${N(done+' / '+MCQ.length)} من أسئلة التدريب.</p>
${Object.entries(TOPICS).map(([k,v])=>{const ids=all.filter(i=>MCQ[i].t===k),g=ids.filter(i=>S.ok[i]).length;return `<div class="top"><span>${v[1]}</span><div class="bar"><i style="width:${g/ids.length*100}%"></i></div>${N(g+' / '+ids.length)}</div>`}).join('')}
<h2>خريطة المحاضرة</h2><p>صفحتان بالإنجليزية والعربية: الخريطة، ثم الملاحظات والأسئلة المتوقعة بإجاباتها.</p>
<a class="btn" href="lecture-map.pdf" target="_blank" rel="noopener">فتح ملف PDF</a>
<section id="win" ${/Windows/.test(navigator.userAgent)&&location.protocol!=='app:'?'':'hidden'}><h2>البرنامج على الكمبيوتر</h2><p>نسخة ويندوز بأيقونة على سطح المكتب، وتعمل دون إنترنت.</p><a class="btn" href="https://github.com/munjiz-qa/munjiz-qa.github.io/releases/download/diabetes-trainer/Munjiz-Diabetes-Setup.exe">تنزيل برنامج ويندوز</a></section>
<footer class="row sp"><span class="mute">منجز. للمراجعة الدراسية، ولا يغني عن استشارة الطبيب.</span>${done||bad.length||kn||S.best!=null?'<button data-reset>مسح التقدم</button>':''}</footer>`);
  on('[data-m]',b=>({p:()=>practice(all),b:()=>practice(bad),x:exam,e:()=>essay(0),c:()=>cards(CARDS.map((_,i)=>i))})[b.dataset.m]());
  on('[data-reset]',b=>{if(b.dataset.sure){S={ok:{},bad:{},known:{},best:null,ar:S.ar};save();home()}else{b.dataset.sure=1;b.textContent='اضغط مرة أخرى للتأكيد'}});
}
function mark(d){const g=d.pick===0;if(g){S.ok[d.id]=1;delete S.bad[d.id]}else{S.bad[d.id]=1;delete S.ok[d.id]}save();return g}
function practice(ids){
  const D=deck(ids);let i=0;
  (function show(){const d=D[i];
    paint(`${head('السؤال',i,D.length)}<p class="stem en">${esc(d.q.q)}</p><p class="tr">${A(d.q.a)}</p><div class="opts">${d.ord.map((k,x)=>optHTML(d,k,x)).join('')}</div><div id="fb" aria-live="polite"></div>`);
    common();
    on('.opt',b=>{if(d.pick!=null)return;d.pick=+b.dataset.k;const g=mark(d);
      app.querySelectorAll('.opt').forEach(o=>{const k=+o.dataset.k;o.disabled=true;if(k===0)o.classList.add('g');else if(k===d.pick)o.classList.add('r')});
      document.getElementById('fb').innerHTML=`<div class="fb"><b class="${g?'g1':'r1'}">${g?'إجابة صحيحة':'إجابة غير صحيحة'}</b><p class="en">${esc(d.q.e)}</p><p class="tr">${A(d.q.ea)}</p></div><button class="main" id="nx">${i+1<D.length?'السؤال التالي':'عرض النتيجة'}</button>`;
      const nx=document.getElementById('nx');nx.onclick=()=>{i++;i<D.length?show():result(D,()=>practice(ids))};nx.focus({preventScroll:true});nx.scrollIntoView({block:'nearest'})});
  })();
}
function exam(){
  const D=deck(mix(MCQ.map((_,i)=>i)).slice(0,20)),end=Date.now()+20*60000;let i=0;
  const finish=()=>{const s=D.filter(d=>d.pick!=null&&mark(d)).length;D.filter(d=>d.pick==null).forEach(d=>{S.bad[d.id]=1;delete S.ok[d.id]});S.best=Math.max(S.best||0,s);save();result(D,exam)};
  (function show(){const d=D[i],left=D.filter(x=>x.pick==null).length;
    paint(`${head('السؤال',i,20)}<p class="mute" style="margin-top:12px">الوقت المتبقي <b class="n" id="clk"></b></p><p class="stem en">${esc(d.q.q)}</p><p class="tr">${A(d.q.a)}</p><div class="opts">${d.ord.map((k,x)=>optHTML(d,k,x)).join('')}</div>
<div class="row nav" style="margin-top:18px"><button id="pv" ${i?'':'disabled'}>السابق</button>${i<19?'<button class="main" id="nx">التالي</button>':'<button class="main" id="fin">إنهاء الامتحان</button>'}</div><p class="mute" id="warn" aria-live="polite" style="margin-top:12px"></p>`);
    common();
    const tick=()=>{const s=Math.max(0,Math.round((end-Date.now())/1000));document.getElementById('clk').textContent=`${String(s/60|0).padStart(2,0)}:${String(s%60).padStart(2,0)}`;if(!s){clearInterval(timer);finish()}};
    timer=setInterval(tick,1000);tick();
    on('.opt',b=>{d.pick=+b.dataset.k;app.querySelectorAll('.opt').forEach(o=>o.setAttribute('aria-pressed',o===b))});
    on('#pv',()=>{i--;show()});on('#nx',()=>{i++;show()});
    on('#fin',b=>{const l=D.filter(x=>x.pick==null).length;if(l&&!b.dataset.sure){b.dataset.sure=1;document.getElementById('warn').textContent=`بقيت أسئلة بلا إجابة: ${l}. اضغط «إنهاء الامتحان» مرة أخرى للتسليم.`}else finish()});
  })();
}
function result(D,again){
  const g=D.filter(d=>d.pick===0).length,w=D.filter(d=>d.pick!==0);
  paint(`<h2 data-f>النتيجة</h2><div class="score">${g} / ${D.length}</div><p>${N(Math.round(g/D.length*100)+'%')} إجابات صحيحة.</p><div class="row"><button class="main" id="ag">إعادة</button><button data-home>الرئيسية</button></div>
${w.length?`<h2>راجع هذه الأسئلة</h2>`+w.map(d=>`<div class="rev"><p class="stem en">${esc(d.q.q)}</p><p class="tr">${A(d.q.a)}</p>${d.pick!=null?`<p class="en r1">✗ ${esc(d.q.o[d.pick][0])}</p>`:'<p class="r1">بلا إجابة</p>'}<p class="en g1">✓ ${esc(d.q.o[0][0])}</p><p class="en">${esc(d.q.e)}</p><p class="tr">${A(d.q.ea)}</p></div>`).join(''):''}`);
  common();document.getElementById('ag').onclick=again;
}
function essay(i){const q=ESSAY[i];
  paint(`${head('السؤال',i,ESSAY.length)}<p class="stem en">${esc(q.q)}</p><p class="tr">${A(q.a)}</p><button class="main" id="sh">عرض الإجابة النموذجية</button><div class="model" hidden><ol class="en">${q.m.map((m,k)=>`<li>${esc(m)}<p class="tr">${A(q.ma[k])}</p></li>`).join('')}</ol></div>
<div class="row nav" style="margin-top:18px"><button id="pv" ${i?'':'disabled'}>السابق</button><button id="nx" ${i+1<ESSAY.length?'':'disabled'}>التالي</button></div>`);
  common();const m=app.querySelector('.model');on('#sh',b=>{m.hidden=!m.hidden;b.textContent=m.hidden?'عرض الإجابة النموذجية':'إخفاء الإجابة'});
  on('#pv',()=>essay(i-1));on('#nx',()=>essay(i+1));
}
function cards(ids){let Q=mix(ids),i=0,again=[];
  (function show(){
    if(i>=Q.length){paint(`<h2 data-f>انتهت البطاقات</h2><p>حفظت ${N(CARDS.filter((_,k)=>S.known[k]).length+' / '+CARDS.length)}.</p><div class="row">${again.length?`<button class="main" id="ag">مراجعة ما لم تحفظه (${again.length})</button>`:''}<button data-home>الرئيسية</button></div>`);common();on('#ag',()=>cards(again));return}
    const k=Q[i],c=CARDS[k];let back=false;
    paint(`${head('البطاقة',i,Q.length)}<button class="flip" id="fl"></button><div class="row nav" id="ac" hidden><button class="main" id="y">حفظتها</button><button id="no">أراجعها لاحقاً</button></div>`);
    common();const fl=document.getElementById('fl'),draw=()=>{fl.innerHTML=back?`<span class="big">${esc(c[1])}</span><small dir="ltr">${esc(c[0])}</small>`:`<span dir="ltr">${esc(c[0])}</span><small class="tr" style="margin:0">${c[2]}</small><small>اضغط لعرض الإجابة</small>`};draw();
    fl.onclick=()=>{back=!back;draw();document.getElementById('ac').hidden=false};
    on('#y',()=>{S.known[k]=1;save();i++;show()});on('#no',()=>{delete S.known[k];again.push(k);save();i++;show()});
  })();
}
home();
if('serviceWorker'in navigator&&location.protocol==='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
