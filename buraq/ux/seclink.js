/* 17/12/2026 · زر «نسخ رابط القسم» بجانب كل عنوان قسم: يشارك القسم مباشرة (واتساب/نسخ) بدل الصفحة كلها. مستقل وآمن عند غياب الحافظة. */
(function(){
  if(window.__bqSl)return;window.__bqSl=1;
  var base=location.href.split("#")[0],t;
  function toast(m){var n=document.getElementById("bqSlT");if(!n){n=document.createElement("div");n.id="bqSlT";n.setAttribute("role","status");n.setAttribute("aria-live","polite");document.body.appendChild(n)}
    n.textContent=m;n.className="on";clearTimeout(t);t=setTimeout(function(){n.className=""},2200)}
  function copy(u){
    if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(u);
    return new Promise(function(ok,no){try{var a=document.createElement("textarea");a.value=u;a.style.cssText="position:fixed;opacity:0";document.body.appendChild(a);a.select();var r=document.execCommand("copy");a.remove();r?ok():no()}catch(e){no(e)}});
  }
  [].forEach.call(document.querySelectorAll("section[id] h2"),function(h){
    var s=h.closest("section[id]");if(!s||h.querySelector(".sl-btn"))return;
    var b=document.createElement("button");b.type="button";b.className="sl-btn";
    b.setAttribute("aria-label","نسخ رابط هذا القسم");b.title="نسخ رابط هذا القسم";b.textContent="🔗";
    b.addEventListener("click",function(){var u=base+"#"+s.id;
      copy(u).then(function(){toast("تم نسخ رابط القسم")},function(){toast("انسخ الرابط من شريط العنوان")});
      try{history.replaceState(null,"","#"+s.id)}catch(e){}});
    h.appendChild(b);
  });
})();
