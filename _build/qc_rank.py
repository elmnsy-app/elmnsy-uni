# -*- coding: utf-8 -*-
"""رتبة المفتاح في الأسئلة الرقمية.

لو كل اختيارات السؤال أرقام صافية، نرتّبهم من الأصغر للأكبر ونشوف المفتاح وقع في أنهي رتبة.
بنك مفتاحه أكبر رقم في أقل من 15% من أسئلته = البنك بيتحل بقاعدة واحدة.
"""
import re

PURE = re.compile(r'^(-?\d+(?:\.\d+)?(?:[eE][-+]?\d+)?)\s*(?:%|)$')
MIN_N = 50          # بنك أقل من كده أسئلة رقمية: العينة صغيرة، بيتجاهل
RANK4_MIN = 0.15    # أقل نسبة مسموحة للمفتاح كأكبر رقم
BAND = (0.15, 0.35)


def values(options):
    out = []
    for o in options:
        m = PURE.match(str(o).replace(',', '').replace('\u066c', '').strip())
        if not m:
            return None
        out.append(float(m.group(1)))
    return out


def rank_stats(rows):
    """يرجّع dict: n (أسئلة رقمية بمفتاح غير متعادل) · ties · ranks{1..4} · shares{1..4}"""
    ranks = {1: 0, 2: 0, 3: 0, 4: 0}
    ties = 0
    n = 0
    for r in rows:
        v = values(r.get('options') or [])
        if not v:
            continue
        try:
            ai = int(r['answer_index'])
        except (KeyError, TypeError, ValueError):
            continue
        if not 0 <= ai < len(v):
            continue
        k = v[ai]
        if v.count(k) > 1:
            ties += 1
            continue
        n += 1
        ranks[sorted(v).index(k) + 1] += 1
    shares = {i: (ranks[i] / n if n else 0.0) for i in ranks}
    return {'n': n, 'ties': ties, 'ranks': ranks, 'shares': shares}


def verdict(st):
    """يرجّع (reject:bool, warnings:list)"""
    if st['n'] < MIN_N:
        return False, ['عينة صغيرة (%d سؤال رقمي) — متجاهل' % st['n']]
    w = []
    if st['shares'][4] < RANK4_MIN:
        w.append('رتبة ٤ (المفتاح أكبر رقم) = %.1f%% < %.0f%%' % (st['shares'][4] * 100, RANK4_MIN * 100))
        return True, w
    for i in (1, 2, 3, 4):
        s = st['shares'][i]
        if not (BAND[0] <= s <= BAND[1]):
            w.append('رتبة %d = %.1f%% برّه ١٥–٣٥' % (i, s * 100))
    return False, w
