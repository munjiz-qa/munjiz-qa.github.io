/* 18/12/2026 · زر واتساب العائم يرسل رسالة جاهزة بسياق الزائر: القسم الذي يقرؤه، والسيارة إن اختارها في المخطط. */
(function(){
  if(window.__bqWa)return;window.__bqWa=1;
  var fab=document.querySelector("a.wa-fab");if(!fab)return;
  var base=fab.getAttribute("href").split("?")[0],picked=false;
  ["cvBrand","cvModel","cvYear"].forEach(function(i){var e=document.getElementById(i);if(e)e.addEventListener("change",function(){picked=true})});
  var links=[].slice.call(document.querySelectorAll("header .nav a[href^='#']")),secs=[],seen={};
  links.forEach(function(a){var id=a.getAttribute("href").slice(1);if(seen[id])return;seen[id]=1;var el=document.getElementById(id);if(el)secs.push({el:el,t:a.textContent.trim()})});
  function txt(id){var e=document.getElementById(id);return e&&e.selectedOptions&&e.selectedOptions[0]?e.selectedOptions[0].text.trim():""}
  function build(){
    var m="السلام عليكم، أرغب في الاستفسار عن مشروع براق";
    if(picked){var car=[txt("cvBrand"),txt("cvModel"),txt("cvYear")].filter(Boolean).join(" ");if(car)m+="، وسيارتي: "+car}
    var cur=null;for(var i=0;i<secs.length;i++){if(secs[i].el.getBoundingClientRect().top<=innerHeight*0.4)cur=secs[i]}
    if(cur&&scrollY>500)m+="، وأقرأ الآن قسم «"+cur.t+"»";
    return m+".";
  }
  function set(){fab.setAttribute("href",base+"?text="+encodeURIComponent(build()))}
  ["pointerdown","touchstart","focus","mouseover","keydown"].forEach(function(ev){fab.addEventListener(ev,set,{passive:true})});
  fab.addEventListener("click",set,true);
})();
