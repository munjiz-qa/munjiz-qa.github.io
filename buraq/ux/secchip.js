/* 17/12/2026 · شريحة «أنت في» للجوال: تعرض القسم الحالي ونسبة التقدم في الصفحة الطويلة، وتفتح قائمة الأقسام بلمسة. مستقلة ولا تكتب إلا عند تغيّر النص. */
(function(){
  if(window.__bqChip)return;window.__bqChip=1;
  var mq=window.matchMedia("(max-width:760px)");
  var links=[].slice.call(document.querySelectorAll("header .nav a[href^='#']"));
  var secs=[],seen={};
  links.forEach(function(a){var id=a.getAttribute("href").slice(1);if(seen[id])return;seen[id]=1;var el=document.getElementById(id);if(el)secs.push({id:id,el:el,t:a.textContent.trim()})});
  if(secs.length<4)return;
  var c=document.createElement("button");c.type="button";c.id="bqChip";c.hidden=true;
  c.setAttribute("aria-label","أنت الآن في قسم، افتح قائمة الأقسام");
  c.innerHTML='<span class="cp-bar"><i></i></span><span class="cp-t"></span><span class="cp-p"></span><span class="cp-ic" aria-hidden="true">☰</span>';
  document.body.appendChild(c);
  var bar=c.querySelector("i"),tt=c.querySelector(".cp-t"),pp=c.querySelector(".cp-p"),last="",tick=0;
  function upd(){
    tick=0;
    var y=window.scrollY,h=document.documentElement.scrollHeight-window.innerHeight;
    var show=mq.matches&&y>500;
    if(c.hidden===show)c.hidden=!show;
    if(!show)return;
    var cur=secs[0];
    for(var i=0;i<secs.length;i++){if(secs[i].el.getBoundingClientRect().top<=window.innerHeight*0.4)cur=secs[i];}
    var p=Math.max(0,Math.min(100,Math.round(h>0?y/h*100:0)));
    var key=cur.t+"|"+p;
    if(key===last)return;last=key;
    tt.textContent=cur.t;pp.textContent=p+"٪".replace("٪","%");
    bar.style.width=p+"%";
  }
  function req(){if(!tick)tick=requestAnimationFrame(upd)}
  addEventListener("scroll",req,{passive:true});addEventListener("resize",req);
  c.addEventListener("click",function(){var b=document.querySelector(".menu-btn");if(b)b.click()});
  upd();
})();
