#!/usr/bin/env python3
"""«مرصد عبدو نيوز»: يغذّي سجل القراءات data/marsad/series.json من «الأسواق» في الخلاصات المنشورة.

كل رقم في «الأسواق» منشور في خلاصة اجتازت بوابة التحقق، ومعه مصدران أو أكثر بروابطهما الأصلية.
فيُنسخ الرقم كما هو إلى المرصد مع مصادره، دون أي حساب أو تخمين:
  - تاريخ القراءة: أقدم تاريخ بين مصادرها (تاريخ الإغلاق أو السعر، لا تاريخ إعادة نشره).
  - تُترك القراءة إن تباعدت تواريخ مصادرها أكثر من يومين، أو اختلفت وحدتها، أو قفزت قفزة غير معقولة.
  - لا تُستبدل قراءة موجودة في السجل لنفس اليوم (قراءات المحرر اليدوية تبقى كما هي).
  - إن ورد اليوم نفسه في أكثر من خلاصة، تُعتمد الأحدث.
يعمل بعد كل خلاصة (khabar-agent.yml) قبل marsad.py build، وأول مرة على أرشيف الخلاصات كله.

الاستخدام: python3 khabar/agent/marsad_feed.py [--all] [--dry]
"""
import json, re, sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / 'data'
SERIES = ROOT / 'marsad' / 'series.json'

# معرّف المؤشر في «الأسواق» ← معرّف المرصد، والوحدة المتوقعة (بداية نص الوحدة العربية)، وأقصى تغير معقول بين قراءتين متتاليتين،
# وكلمة يجب أن ترد في ملاحظة الرقم ليطابق مقياس المؤشر (لا تُخلط في سلسلة واحدة قراءتان بمقياسين مختلفين).
# برنت يُغذّى فقط حين تنص الملاحظة على أن الرقم سعر التسوية (بدايتها «تسوية»)، فهو مقياس المرصد.
# لا يُغذّى من الخلاصات: الأونصة (المرصد الإغلاق الفوري،
# والخلاصة العقود الآجلة)، والدولار أمام الجنيه (المرصد سعر البنك المركزي، والخلاصة سعر البنك الأهلي).
MAP = {
    'qse': ('qse', 'نقطة', 0.15, 'إغلاق'), 'tasi': ('tasi', 'نقطة', 0.15, 'إغلاق'), 'dfm': ('dfm', 'نقطة', 0.15, 'إغلاق'),
    'egx30': ('egx30', 'نقطة', 0.15, 'إغلاق'), 'spx': ('spx', 'نقطة', 0.15, 'إغلاق'),
    'brent': ('brent', 'دولار', 0.25, re.compile(r'^\s*(سعر\s+)?(ال)?تسوية')),
    'goldeg': ('goldeg', 'جنيه', 0.15, ''), 'gold21eg': ('goldeg', 'جنيه', 0.15, ''),
    'goldqa': ('goldqa', 'ريال', 0.15, ''),
    'qasuper': ('fuel95', 'ريال', 0.2, ''),
}


MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']


def num(s):
    s = str(s).replace(',', '').replace('٬', '').replace('−', '-').replace('–', '-').strip()
    return float(s) if re.fullmatch(r'-?\d+(\.\d+)?', s) else None


def briefs(all_):
    files = sorted((ROOT / 'archive').glob('20*.json')) if all_ else []
    files.append(ROOT / 'brief.json')
    seen = set()
    for f in files:
        try:
            b = json.loads(f.read_text(encoding='utf-8'))
        except Exception:
            continue
        if not b.get('id') or b['id'] in seen:
            continue
        seen.add(b['id'])
        yield b


def main():
    all_, dry = '--all' in sys.argv, '--dry' in sys.argv
    s = json.loads(SERIES.read_text(encoding='utf-8'))
    ids = {i['id'] for i in s['indicators']}
    manual = {k: {o['d'] for o in v} for k, v in s.get('obs', {}).items()}
    found, skipped = {}, []
    for b in sorted(briefs(all_), key=lambda b: (b.get('published') or '', b['id'])):
        for m in b.get('markets') or []:
            if m.get('id') not in MAP:
                continue
            mid, unit, _, must = MAP[m['id']]
            if mid not in ids:
                continue
            v = num(m.get('value'))
            src = [x for x in (m.get('src') or []) if x in (b.get('sources') or {})]
            note = (m.get('note') or {}).get('ar') or ''
            if must and not (must.search(note) if hasattr(must, 'search') else must in note):
                skipped.append((b['id'], m['id'], 'ليس سعر إغلاق')); continue
            if v is None or len(src) < 1 or not (m.get('unit') or {}).get('ar', '').startswith(unit):
                skipped.append((b['id'], m['id'], 'قيمة أو وحدة أو مصدر')); continue
            S = [b['sources'][x] for x in src]
            try:
                ds = sorted(date.fromisoformat(x['date']) for x in S)
            except Exception:
                skipped.append((b['id'], m['id'], 'تاريخ مصدر')); continue
            if (ds[-1] - ds[0]).days > 2 or any(not str(x.get('url', '')).startswith('https://') for x in S):
                skipped.append((b['id'], m['id'], 'تواريخ متباعدة أو رابط')); continue
            d = ds[0].isoformat()
            # إن نصّت الملاحظة على يوم القراءة («إغلاق الخميس 3 ديسمبر») وكان قريباً من تاريخ المصادر، يُعتمد هو
            nd = re.search(r'(\d{1,2})\s+(' + '|'.join(MONTHS) + ')', note)
            if nd:
                try:
                    x = date(ds[0].year, MONTHS.index(nd.group(2)) + 1, int(nd.group(1)))
                    if x > ds[-1]: x = x.replace(year=x.year - 1)
                    if 0 <= (ds[-1] - x).days <= 3: d = x.isoformat()
                except ValueError:
                    pass
            if mid == 'fuel95':
                # سعر شهري يُعلن آخر الشهر للشهر التالي: يُسجَّل بتاريخ سريانه (أول الشهر)، كبقية قراءات المؤشر
                x = ds[0]
                d = (date(x.year + (x.month == 12), x.month % 12 + 1, 1) if x.day >= 25 else x.replace(day=1)).isoformat()
            found[(mid, d)] = (v, [(f"br-{b['id']}-{x}", b['sources'][x]) for x in src], b['id'])
    added = {}
    for (mid, d), (v, srcs, bid) in sorted(found.items()):
        if d in manual.get(mid, set()):
            continue
        added.setdefault(mid, []).append({'d': d, 'v': v, 'src': [k for k, _ in srcs], '_s': srcs})
    # فحص القفزات: كل قراءة تُقارن بالسابقة لها زمنياً (من السجل أو من المضاف)؛ ما يقفز فوق الحد يُترك
    total = 0
    for mid, new in added.items():
        lim = next(x[2] for x in MAP.values() if x[0] == mid)
        allobs = sorted(s['obs'].get(mid, []) + new, key=lambda o: o['d'])
        keep, prev = [], None
        for o in allobs:
            if prev and prev['v'] and abs(o['v'] / prev['v'] - 1) > lim and '_s' in o:
                skipped.append((o['d'], mid, f"قفزة من {prev['v']} إلى {o['v']}")); continue
            keep.append(o); prev = o
        for o in keep:
            if '_s' in o:
                for k, x in o.pop('_s'):
                    s['sources'][k] = {f: x[f] for f in ('ar', 'en', 'date', 'url') if x.get(f)}
                total += 1
        s['obs'][mid] = keep
    print(f'المرصد: أُضيفت {total} قراءة موثّقة من الخلاصات؛ تُركت {len(skipped)}.')
    for x in skipped[:15]:
        print('  تُركت:', *x)
    if total and not dry:
        SERIES.write_text(json.dumps(s, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
