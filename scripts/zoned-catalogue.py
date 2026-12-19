#!/usr/bin/env python3
"""
Builds src/data/zonedWorkouts.json: Zoned's running and swimming workouts, in English,
in the app's own workout shape (blocks and repeat boxes, see src/model/plan.ts).

Zoned (https://zoned.run) publishes its workout library as open data for apps and AI agents
(https://zoned.run/llms.txt). The workouts are licensed CC BY 4.0, credit "Zoned (https://zoned.run)".
The app ships this copy, so it never has to ask Zoned for anything while you use it.

Run it again to pick up new Zoned workouts:
    python3 scripts/zoned-catalogue.py            # downloads (one workout at a time, gently)
    python3 scripts/zoned-catalogue.py CACHE_DIR  # or reads <ID>.json files already downloaded there
"""
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

API = 'https://zoned.run/api/v1'
OUT = Path(__file__).resolve().parent.parent / 'src' / 'data' / 'zonedWorkouts.json'


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'runlog-build'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def zone(text):
    """ "Z4" → 4, "Z1-Z2" → 2 (the top of a range), "Z5+"/"Z6" → 5 (the app has zones 1–5). """
    nums = [int(n) for n in re.findall(r'\d', text or '')]
    return min(5, max(nums)) if nums else None


# A name that starts with its own amount ("30s VO2max", "3min jog Z1") repeats what the block already
# shows, so that part goes ("VO2max", "jog"); a zone at the end too (the zone pill shows it).
LEAD = re.compile(r'^\s*\d+(?:[.,]\d+)?\s*(?:s|sec|min|mn|m|km|h)\b\s*[:\-–]?\s*', re.I)
TAIL = re.compile(r'\s*\(?\bZ\d(?:\s*-\s*Z?\d)?\+?\)?\s*$')


def name(seg):
    text = (seg.get('descriptionEn') or '').strip()
    short = TAIL.sub('', LEAD.sub('', text)).strip()
    short = short[:1].upper() + short[1:]
    return short or text


def step(seg, part):
    """ One Zoned segment → one block, or None when it has no time or distance (e.g. "6–8 h rest"). """
    if seg.get('role') == 'transition':
        return None
    metres = seg.get('distanceM') or (seg.get('distanceKm') or 0) * 1000
    seconds = seg.get('durationSec') or 0
    # A distance is what Zoned asks for ("400 m"); its time is then only an estimate.
    if not metres and not seconds:
        return None
    kind = 'warmup' if part == 'warmup' else 'cooldown' if part == 'cooldown' else 'rest' if seg.get('role') == 'recovery' else 'active'
    out = {'name': name(seg), 'seconds': 0 if metres else round(seconds), 'kind': kind}
    if metres:
        out['metres'] = round(metres)
        if seconds:
            out['est'] = round(seconds)  # Zoned's time estimate, to fit a workout to a plan's time
    z = zone(seg.get('zone'))
    if z:
        out['zone'] = z
    return out


def items(segs, part):
    out = []
    for s in segs or []:
        if s.get('kind') == 'repeat':
            inner = items(s.get('steps'), part)
            if inner:
                out.append({'count': s.get('count') or 2, 'steps': inner, 'between': items(s.get('between'), part)})
        else:
            st = step(s, part)
            if st:
                out.append(st)
    return out


def convert(w):
    st = w.get('structure') or {}
    all_items = items(st.get('warmup'), 'warmup') + items(st.get('main'), 'main') + items(st.get('cooldown'), 'cooldown')
    if not all_items:
        return None
    out = {
        'id': w['id'],
        'name': w.get('nameEn') or w.get('name'),
        'about': w.get('descriptionEn') or '',
        'tips': w.get('coachingTipsEn') or [],
        'minutes': w.get('estimatedDurationMin') or (w.get('typicalDuration') or {}).get('max'),
        'items': all_items,
    }
    return out


def main():
    cache = Path(sys.argv[1]) if len(sys.argv) > 1 else None
    index = get(f'{API}/workouts.json')
    wanted = [w['id'] for w in index['workouts'] if w['discipline'] in ('running', 'swimming')]
    result = []
    for wid in wanted:
        if cache and (cache / f'{wid}.json').exists():
            w = json.loads((cache / f'{wid}.json').read_text())
        else:
            w = get(f'{API}/workouts/{wid}.json')
            time.sleep(0.2)
        c = convert(w)
        if c:
            result.append(c)
    data = {
        'source': 'Zoned (https://zoned.run)',
        'license': 'CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)',
        'note': 'Converted to the app\'s workout shape by scripts/zoned-catalogue.py; names shortened.',
        'workouts': result,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n')
    print(f'{len(result)} workouts → {OUT} ({OUT.stat().st_size // 1024} kB)')


if __name__ == '__main__':
    main()
