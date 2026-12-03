// أيقونات «بيتك وعزبتك» (SVG أصلية) — الكحلي والذهبي
(function () {
  const N = 'var(--navy)', G = 'var(--gold)', B = 'var(--sky)', GR = 'var(--green)';
  const s = (body, vb = '0 0 64 64') => `<svg viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;
  const I = {
    // شعار: بيت بنافذة رباعية ومفتاح ربط وقوس ذهبي
    logo: s(`<defs><mask id="wm"><rect x="-20" y="-20" width="120" height="120" fill="#fff"/><rect x="58" y="-3" width="14" height="6" fill="#000" transform="rotate(-45 66 0) translate(0 0)"/></mask></defs>
      <path d="M8 38 L36 14 L54 29" fill="none" stroke="${N}" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M15 33 V52" stroke="${N}" stroke-width="6.5" stroke-linecap="round"/>
      <rect x="29" y="26" width="13" height="13" rx="2" fill="${N}"/><path d="M35.5 26v13M29 32.5h13" stroke="#fff" stroke-width="1.8"/>
      <g transform="translate(44 40) rotate(-45)"><rect x="0" y="-3.6" width="30" height="7.2" rx="3.6" fill="${N}"/>
        <circle cx="34" cy="0" r="9" fill="${N}"/><rect x="33" y="-3.4" width="12" height="6.8" fill="#fff"/></g>
      <path d="M6 58 Q38 42 74 54" fill="none" stroke="${G}" stroke-width="4.5" stroke-linecap="round"/>`, '0 0 80 64'),
    home: s(`<path d="M6 32 L28 13 L50 32" fill="none" stroke="${N}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M12 28 V52 H44 V28" fill="${N}"/><rect x="23" y="36" width="10" height="16" rx="1.5" fill="#fff"/>
      <circle cx="53" cy="38" r="7" fill="${GR}"/><path d="M53 44 V54 M46 54 H60" stroke="${N}" stroke-width="3" stroke-linecap="round"/>`),
    ac: s(`<rect x="6" y="12" width="52" height="20" rx="4" fill="${N}"/><rect x="11" y="24" width="42" height="3" rx="1.5" fill="#fff"/>
      <circle cx="49" cy="18" r="2" fill="#fff"/>
      <path d="M16 38 q-3 5 0 10 M26 38 q-3 5 0 10 M36 38 q-3 5 0 10 M46 38 q-3 5 0 10" fill="none" stroke="${B}" stroke-width="3" stroke-linecap="round"/>`),
    finish: s(`<rect x="10" y="8" width="38" height="13" rx="4" fill="${N}"/><rect x="40" y="10" width="7" height="9" rx="2" fill="${B}" opacity=".6"/>
      <path d="M48 14 h6 v13 H31 v8" fill="none" stroke="${N}" stroke-width="4" stroke-linejoin="round"/>
      <rect x="26" y="34" width="10" height="24" rx="4" fill="${N}"/>`),
    elec: s(`<path d="M36 4 L14 36 H30 L24 60 L50 24 H33 Z" fill="${N}"/>`),
    plumb: s(`<path d="M10 22 H34 V14 H26 M30 14 V8 M22 8 H38" fill="none" stroke="${N}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M8 22 H40 a8 8 0 0 1 8 8 V36 H38 V32 H8 Z" fill="${N}"/>
      <path d="M43 44 q-5 7 0 10 q5 -3 0 -10 z" fill="${B}"/>`),
    izba: s(`<path d="M14 6 L4 24 H9 L2 36 H26 L19 24 H24 Z" fill="${GR}"/><rect x="12" y="34" width="4" height="10" fill="${N}"/>
      <path d="M38 22 L48 13 L58 22" fill="${N}"/><rect x="40" y="21" width="16" height="10" fill="${N}"/>
      <path d="M26 34 v22 M33 34 v22 M40 34 v22 M47 34 v22 M54 34 v22 M61 34 v22" stroke="${N}" stroke-width="4" stroke-linecap="round"/>
      <path d="M24 40 H62 M24 50 H62" stroke="${N}" stroke-width="3"/>`),
    timer: s(`<circle cx="32" cy="36" r="21" fill="none" stroke="${N}" stroke-width="5" stroke-dasharray="100 12"/>
      <path d="M26 6 h12 M32 6 v8" stroke="${N}" stroke-width="5" stroke-linecap="round"/>
      <path d="M35 22 L25 39 H32 L29 50 L40 33 H33 Z" fill="${N}"/>`),
    building: s(`<path d="M8 30 L32 12 L56 30" fill="none" stroke="${G}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <rect x="14" y="28" width="36" height="26" rx="2" fill="none" stroke="${G}" stroke-width="4"/>
      <rect x="22" y="36" width="8" height="8" fill="none" stroke="${G}" stroke-width="3"/><path d="M36 54 V38 h8 v16" fill="none" stroke="${G}" stroke-width="3"/>`),
    user: s(`<circle cx="32" cy="20" r="11" fill="currentColor"/><path d="M10 56 c2-14 12-20 22-20 s20 6 22 20 z" fill="currentColor"/>`),
    calendar: s(`<rect x="8" y="12" width="48" height="44" rx="6" fill="none" stroke="currentColor" stroke-width="5"/><path d="M8 24 H56" stroke="currentColor" stroke-width="5"/>
      <path d="M20 6 v10 M44 6 v10" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>
      <g fill="currentColor"><rect x="16" y="31" width="6" height="6" rx="1"/><rect x="29" y="31" width="6" height="6" rx="1"/><rect x="42" y="31" width="6" height="6" rx="1"/><rect x="16" y="43" width="6" height="6" rx="1"/><rect x="29" y="43" width="6" height="6" rx="1"/></g>`),
    orders: s(`<path d="M12 6 H40 L50 16 V58 H12 Z" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>
      <path d="M20 22 H36 M20 32 H40 M20 42 H30" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>
      <circle cx="46" cy="48" r="11" fill="currentColor"/><path d="M41 48 l4 4 l7 -7" fill="none" stroke="#fff" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>`),
    support: s(`<path d="M12 36 V30 a20 20 0 0 1 40 0 V36" fill="none" stroke="currentColor" stroke-width="5"/>
      <rect x="8" y="32" width="11" height="18" rx="4" fill="currentColor"/><rect x="45" y="32" width="11" height="18" rx="4" fill="currentColor"/>
      <path d="M50 50 q0 8 -12 8 H32" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>`),
    house: s(`<path d="M8 30 L32 10 L56 30" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M14 26 V54 H50 V26" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><path d="M27 54 V40 h10 v14" fill="none" stroke="currentColor" stroke-width="4"/>`),
    bell: s(`<path d="M32 8 a16 16 0 0 1 16 16 v12 l6 8 H10 l6 -8 V24 A16 16 0 0 1 32 8 z" fill="currentColor"/><path d="M26 50 a6 6 0 0 0 12 0" fill="currentColor"/>`),
    chevron: s(`<path d="M40 14 L22 32 L40 50" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`),
    back: s(`<path d="M24 14 L42 32 L24 50" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`),
    plus: s(`<path d="M32 12 V52 M12 32 H52" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>`),
    phone: s(`<path d="M18 8 l9 2 4 12 -6 4 a32 32 0 0 0 13 13 l4 -6 12 4 2 9 c-1 6 -6 9 -12 9 C26 55 9 38 9 20 9 14 12 9 18 8z" fill="currentColor"/>`),
    whatsapp: s(`<path d="M32 6 a26 26 0 0 0 -22.5 39 L6 58 l13.4 -3.4 A26 26 0 1 0 32 6z" fill="currentColor"/><path d="M24 19 c-2 0-4 3-4 6 0 8 10 19 19 20 3 0 6-2 6-4 l-1-3-6-3-3 3c-4-2-7-5-9-9l3-3-3-6z" fill="#fff"/>`),
    pin: s(`<path d="M32 6 a18 18 0 0 1 18 18 c0 14 -18 34 -18 34 S14 38 14 24 A18 18 0 0 1 32 6z" fill="currentColor"/><circle cx="32" cy="24" r="7" fill="#fff"/>`),
    star: s(`<path d="M32 6 l7.6 16.4 17.9 2 -13.3 12.2 3.7 17.7 L32 45.4 16.1 54.3 19.8 36.6 6.5 24.4 24.4 22.4z" fill="currentColor"/>`),
    check: s(`<path d="M14 33 l12 12 L50 20" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>`),
    x: s(`<path d="M16 16 L48 48 M48 16 L16 48" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>`),
    chat: s(`<path d="M8 12 H56 V44 H26 L14 54 V44 H8 Z" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><path d="M18 24 H46 M18 33 H38" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>`),
    send: s(`<path d="M56 8 L6 28 L26 34 L32 56 Z" fill="currentColor"/><path d="M26 34 L56 8" stroke="#fff" stroke-width="3"/>`),
    gauge: s(`<path d="M8 44 a24 24 0 0 1 48 0" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="M32 44 L44 26" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><circle cx="32" cy="44" r="5" fill="currentColor"/>`),
    team: s(`<circle cx="22" cy="20" r="8" fill="currentColor"/><circle cx="44" cy="22" r="7" fill="currentColor" opacity=".7"/><path d="M6 52 c1-11 8-16 16-16 s15 5 16 16z" fill="currentColor"/><path d="M36 52 c0-6 -2-10 -4-12 c3-3 7-4 12-4 7 0 13 5 14 16z" fill="currentColor" opacity=".7"/>`),
    tag: s(`<path d="M8 8 H30 L56 34 L34 56 L8 30 Z" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><circle cx="20" cy="20" r="4" fill="currentColor"/>`),
    gear: s(`<circle cx="32" cy="32" r="9" fill="none" stroke="currentColor" stroke-width="5"/><path d="M32 6v8M32 50v8M6 32h8M50 32h8M13.6 13.6l5.7 5.7M44.7 44.7l5.7 5.7M13.6 50.4l5.7-5.7M44.7 19.3l5.7-5.7" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>`),
    chart: s(`<path d="M8 56 H58" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><rect x="12" y="34" width="9" height="18" rx="2" fill="currentColor"/><rect x="27" y="22" width="9" height="30" rx="2" fill="currentColor"/><rect x="42" y="12" width="9" height="40" rx="2" fill="currentColor"/>`),
    logout: s(`<path d="M26 10 H10 V54 H26" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><path d="M24 32 H54 M44 22 L54 32 L44 42" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`),
    download: s(`<path d="M32 8 V40 M20 28 L32 40 L44 28" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 44 V54 H54 V44" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/>`),
    print: s(`<rect x="16" y="8" width="32" height="14" fill="none" stroke="currentColor" stroke-width="5"/><rect x="8" y="22" width="48" height="22" rx="4" fill="currentColor"/><rect x="18" y="36" width="28" height="20" fill="#fff" stroke="currentColor" stroke-width="4"/>`),
    gift: s(`<rect x="8" y="22" width="48" height="12" rx="2" fill="currentColor"/><rect x="12" y="34" width="40" height="22" rx="2" fill="none" stroke="currentColor" stroke-width="5"/><path d="M32 22 V56" stroke="currentColor" stroke-width="5"/><path d="M32 22 c-4-10-16-12-16-4 0 4 8 4 16 4 c8 0 16 0 16-4 0-8-12-6-16 4" fill="none" stroke="currentColor" stroke-width="4"/>`),
    shield: s(`<path d="M32 6 L54 14 V30 c0 14-10 24-22 28 C20 54 10 44 10 30 V14 Z" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round"/><path d="M22 31 l7 7 13-14" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>`)
  };
  window.ICON = (name, cls) => `<span class="ic${cls ? ' ' + cls : ''}">${I[name] || ''}</span>`;
  window.ICONS = I;
})();
