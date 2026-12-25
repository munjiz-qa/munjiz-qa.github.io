#!/usr/bin/env python3
"""«عبدو نيوز»: ينسخ khabar/ (مصدر العمل والبيانات) إلى abdo-news/ (العنوان الرسمي للجمهور منذ 18 نوفمبر 2026).
كل الأدوات والسكربتات والإدارة تكتب في khabar/ كما هي، وهذا السكربت يجعل abdo-news/ نسخة مطابقة منها،
فيبقى الموقع الكامل على https://munjiz-qa.github.io/abdo-news/ ، وصفحات khabar/ تحوّل الزائر إليه."""
import os, shutil, sys
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC, DST = os.path.join(ROOT, 'khabar'), os.path.join(ROOT, 'abdo-news')
SKIP_TOP = {'agent', 'scripts', 'README.md'}
TEXT = ('.html', '.js', '.json', '.xml', '.webmanifest', '.css', '.txt', '.svg')
def want(rel):
    return rel.split(os.sep)[0] not in SKIP_TOP
seen = set(); changed = 0
for d, dirs, files in os.walk(SRC):
    for f in files:
        s = os.path.join(d, f); rel = os.path.relpath(s, SRC)
        if not want(rel): continue
        t = os.path.join(DST, rel); seen.add(rel)
        data = open(s, 'rb').read()
        if f.endswith(TEXT):
            data = data.replace(b'munjiz-qa.github.io/khabar/', b'munjiz-qa.github.io/abdo-news/')
        if os.path.exists(t) and open(t, 'rb').read() == data: continue
        os.makedirs(os.path.dirname(t), exist_ok=True); open(t, 'wb').write(data); changed += 1
# ملخص ملفات الحروب للصفحة الرئيسية (data/wars-home.json): تعرض الرئيسية من ملفات الحروب شريط المستويات
# وتنبيه المتابعة فقط، فيُشتق لها من data/wars.json في الدفعة نفسها ملخص صغير منسوخ حرفياً (الاسم والمستوى
# وأحدث تطور موثّق)، وتبقى صفحات الحروب والقسم العسكري على الملف الكامل. يُكتب هنا ليبقى مطابقاً للملف الكامل دائماً.
def wars_home():
    import json
    src = os.path.join(SRC, 'data', 'wars.json')
    if not os.path.exists(src): return None
    try: w = json.load(open(src, encoding='utf-8'))
    except Exception: return None
    keep = ('id', 'name', 'level', 'incidents_3d', 'last')
    lite = {'updated': w.get('updated'), 'edition': w.get('edition'), 'lite': True,
            'wars': [dict({k: x[k] for k in keep if k in x}, timeline=(x.get('timeline') or [])[:1]) for x in w.get('wars', [])]}
    return json.dumps(lite, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
# ملخص الأقسام الموضوعية للصفحة الرئيسية (data/desks-home.json): تعرض الرئيسية من الأقسام «خبر اليوم في رقم»
# وبطاقة «لك» (أول خبر مؤكد من كل قسم يختاره القارئ) فقط، فيُنسخ لها حرفياً أول 4 أخبار مؤكدة من جهتين
# بكل لغة في كل قسم، بالترتيب نفسه، مع قائمة الأقسام والرقم. وتبقى صفحات الأقسام والأدوات على الملف الكامل.
def desks_home():
    import json
    src = os.path.join(SRC, 'data', 'desks.json')
    if not os.path.exists(src): return None
    try: d = json.load(open(src, encoding='utf-8'))
    except Exception: return None
    def first(items):
        out, n = [], {}
        for i in items:
            if len(i.get('sources') or []) < 2: continue
            lg = i.get('lang')
            if n.get(lg, 0) >= 4: continue
            n[lg] = n.get(lg, 0) + 1; out.append(i)
        return out
    lite = {k: d[k] for k in ('updated', 'rule', 'meta', 'number', 'stats') if k in d}
    lite['lite'] = True
    lite['desks'] = {k: dict(v, items=first(v.get('items') or [])) for k, v in (d.get('desks') or {}).items()}
    return json.dumps(lite, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
# الخلاصة للصفحة الرئيسية (data/brief-home.json): لا تعرض الرئيسية خريطة الطريق (وتعرض سجل المصادر كاملاً)،
# فيُشتق لها من النسخة المنشورة من data/brief.json نسخة حرفية بلا خريطة الطريق وحدها. وتحمّل صفحة خريطة الطريق
# وبقية الصفحات والأدوات الملف الكامل. يُكتب في الدفعة نفسها مع الملف الكامل، فيبقى مطابقاً له دائماً.
def brief_home():
    import json
    src = os.path.join(DST, 'data', 'brief.json')
    if not os.path.exists(src): return None
    try: b = json.load(open(src, encoding='utf-8'))
    except Exception: return None
    if not isinstance(b.get('zones'), list): return None
    lite = dict({k: v for k, v in b.items() if k != 'roadmap'}, lite=True)
    return json.dumps(lite, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
for name, fn in (('wars-home.json', wars_home), ('desks-home.json', desks_home), ('brief-home.json', brief_home)):
    lite = fn()
    if lite is None: continue
    rel = os.path.join('data', name); t = os.path.join(DST, rel); seen.add(rel)
    if not (os.path.exists(t) and open(t, 'rb').read() == lite):
        os.makedirs(os.path.dirname(t), exist_ok=True); open(t, 'wb').write(lite); changed += 1
for d, dirs, files in os.walk(DST):
    for f in files:
        t = os.path.join(d, f); rel = os.path.relpath(t, DST)
        if rel not in seen: os.remove(t); changed += 1
print(f'abdo-news mirror: {len(seen)} files, {changed} changed')
