/* شريط الأقسام: تدرّج خفيف عند الحافة التي تخفي أقساماً أخرى، ليعرف القارئ أن الشريط يُمرَّر.
   fs = أقسام مخفية قبل البداية، fe = أقسام مخفية بعد النهاية (البداية يمين في العربية ويسار في الإنجليزية). */
(function(){
  function watch(row){
    var raf=0;
    function upd(){raf=0;var max=row.scrollWidth-row.clientWidth,pos=Math.abs(row.scrollLeft);
      row.classList.toggle('fs',max>2&&pos>2);row.classList.toggle('fe',max>2&&pos<max-2);}
    function q(){if(!raf)raf=requestAnimationFrame(upd)}
    row.addEventListener('scroll',q,{passive:true});addEventListener('resize',q);
    if(window.MutationObserver)new MutationObserver(q).observe(row,{childList:true,subtree:true});
    new MutationObserver(q).observe(document.documentElement,{attributes:true,attributeFilter:['dir']});
    q();
  }
  function init(){var r=document.querySelectorAll('.tabs-row');for(var i=0;i<r.length;i++)watch(r[i])}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
