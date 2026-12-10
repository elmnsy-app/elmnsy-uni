# -*- coding: utf-8 -*-
"""فحص تطابق الشكل: الاختيارات الأربعة لازم تكون بنفس الصيغة الرياضية.

لو المفتاح هو الوحيد في صنفه والثلاثة التانيين كلهم صنف واحد => رفض.
لو الأصناف مختلفة والمفتاح مش لوحده => تحذير.
"""
import re

INT = re.compile(r'^[-+]?\d+$')
DEC = re.compile(r'^[-+]?(\d+)\.(\d+)$')
SCI = re.compile(r'^[-+]?\d+(?:\.\d+)?[eE][-+]?\d+$')
PCT = re.compile(r'^[-+]?\d+(?:\.\d+)?\s*%$')


def shape(opt):
    """صنف الشكل: int · dec<N> · sci · pct · expr · expr_frac · text"""
    t = str(opt).strip().replace('\u066b', '.').replace('\u066c', ',')
    if INT.match(t):
        return 'int'
    m = DEC.match(t)
    if m:
        frac = m.group(2).rstrip('0')
        return 'int' if not frac else 'dec%d' % len(frac)
    if SCI.match(t):
        return 'sci'
    if PCT.match(t):
        return 'pct'
    if re.search(r'\d\s*/\s*[\dx(]|/\s*\d|/\s*x', t):
        return 'expr_frac'
    if re.search(r'[A-Za-z\u0600-\u06FF]', t):
        return 'expr'
    return 'text'


def check_rows(rows):
    """يرجّع (warnings, rejects): rejects = (id, key_shape, other_shapes)"""
    warn, rej = [], []
    for r in rows:
        opts = r.get('options') or []
        if len(opts) < 2:
            continue
        try:
            ai = int(r['answer_index'])
        except (KeyError, TypeError, ValueError):
            continue
        if not 0 <= ai < len(opts):
            continue
        sh = [shape(o) for o in opts]
        key = sh[ai]
        others = [s for i, s in enumerate(sh) if i != ai]
        if len(set(sh)) == 1:
            continue
        if all(s == others[0] for s in others):
            rej.append((r.get('id'), key, others[0]))
        else:
            warn.append((r.get('id'), key, '/'.join(sorted(set(others)))))
    return warn, rej
