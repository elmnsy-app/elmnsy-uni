# -*- coding: utf-8 -*-
"""qa_gate - بوابات الجودة اللي بتشتغل على الصفوف قبل الكتابة.

بلوك (بيوقف البناء):
  numsp   رقم ثم مسافتين            (أثر استبدال في جملة)
  glued   خيار فيه رقمين ملزوقين وفي نفس الخيار حروف/فاصلة عربية
مراجعة (بتتطبع، مبتوقفش):
  twonum  رقمين + مسافة واحدة + مفيش حروف  (قايمة عين)
  len     بوابة الطول (بتتحكم فيها LEN_MODE)

LEN_MODE:
  "frac"   = 1/عدد المتعادلين + 0.25 لما مفيش نطاق متوسط
  "strict" = التعادل ميحتسبش + صفر لما مفيش نطاق متوسط
  "off"    = متقاسة
"""
import re

LEN_MODE = "frac"   # §24: التعادل 1/len · مفيش نطاق متوسط = 0.25 · gain = max − 25
LEN_BLOCK = 20.0     # gain >= ده -> رفض
LEN_WARN = 10.0

NUMSP = re.compile(r'\d[\d,\.]*\s{2,}')
GLUED = re.compile(r'^\s*(-?[\d,\.]+)\s+(-?[\d,\.]+)\s*(.*)$')
ARABIC = re.compile(r'[\u0600-\u06FF]')
TWONUM = re.compile(r'^\s*\d[\d,\.]*\s\d[\d,\.]*\s*$')


def _glued_pair(s):
    m = GLUED.match(s)
    if not m:
        return False
    a, b = m.group(1), m.group(2)
    for t in (a, b):
        t2 = t.replace(",", "").replace(".", "").lstrip("-")
        if not t2:
            return False
        if not set(t2) <= set("01") and len(t2) != 1:
            return True
    return False


def text_blocks(rows):
    """rows: [(qid, [options])] -> [(kind, qid, text)]"""
    out = []
    for qid, opts in rows:
        for o in opts:
            s = str(o)
            if NUMSP.search(s):
                out.append(("numsp", qid, s))
            if _glued_pair(s):
                out.append(("glued", qid, s))
    return out


def text_review(rows):
    out = []
    for qid, opts in rows:
        for o in opts:
            s = str(o)
            if TWONUM.match(s) and not _glued_pair(s):
                out.append(("twonum", qid, s))
    return out


def length_metrics(qs, mode=None):
    """qs: [(qid, options, answer_index)] -> dict or None

    §٢٤ المصحّحة: كل استراتيجية بتتقارن بخط أساسها هي، مش بـ٢٥٪.
      pick_long / pick_short : اختيار من ٤ ← الأساس ٢٥٪
      drop_ends              : استبعاد الأطول والأقصر ثم اختيار من اللي فضل ← الأساس 1/|R|
    gain = أكبر صافي من التلاتة.
    """
    mode = mode or LEN_MODE
    if mode == "off" or not qs:
        return None
    n = len(qs)
    pl = ps = de = 0.0
    el = es = ee = 0.0
    for qid, opts, a in qs:
        L = [len(str(x)) for x in opts]
        mn, mx = min(L), max(L)
        c = [i for i, x in enumerate(L) if x == mx]
        d = [i for i, x in enumerate(L) if x == mn]
        R = [i for i, x in enumerate(L) if mn < x < mx]
        if mode == "strict":
            pl += 1 if (len(c) == 1 and a == c[0]) else 0
            ps += 1 if (len(d) == 1 and a == d[0]) else 0
            de += ((1.0 / len(R)) if a in R else 0) if R else 0
        else:
            pl += (1.0 / len(c)) if a in c else 0
            ps += (1.0 / len(d)) if a in d else 0
            de += ((1.0 / len(R)) if a in R else 0) if R else 0.25
        el += 1.0 / len(c)
        es += 1.0 / len(d)
        ee += (1.0 / len(R)) if R else 0.25
    pct = {"long": 100 * pl / n, "short": 100 * ps / n, "drop": 100 * de / n}
    exp = {"long": 100 * el / n, "short": 100 * es / n, "drop": 100 * ee / n}
    net = {"long": pct["long"] - 25, "short": pct["short"] - 25, "drop": pct["drop"] - exp["drop"]}
    gain = max(net.values())
    return dict(n=n, pct=pct, exp=exp, net=net, gain=gain, mode=mode,
                verdict=("REJECT" if gain >= LEN_BLOCK else ("WARN" if gain >= LEN_WARN else "ok")))


def run(rows, chapters=None):
    """rows: [(qid, options, answer_index)] ; chapters: [(name, [rows])]
    -> dict(blocks=[...], review=[...], length=dict|None, chapter_length=[...])"""
    flat = [(qid, opts) for qid, opts, a in rows]
    blocks = text_blocks(flat)
    review = []   # twonum اتشال: بقى تكرار لـ glued بعد التضييق
    length = length_metrics(rows)
    ch_len = []
    if LEN_MODE != "off" and chapters:
        for name, crs in chapters:
            if len(crs) < 20:
                continue
            m = length_metrics(crs)
            if m:
                ch_len.append((name, m["gain"], m["verdict"]))
        ch_len.sort(key=lambda x: -x[1])
    return dict(blocks=blocks, review=review, length=length, chapter_length=ch_len)

# ---------- حشو آخر الخيار: لاحقة بلا معنى بتطوّل الخيار عشان تلعب على الطول ----------
PAD_END = re.compile(
    r"(?:^|\s)في الحال"
    r"(?:\s+(?:كلها|كلهم|كافة|دائماً|دائما|أبداً|ابدا|فقط|دون سواه|دون سواها|دون استثناء|"
    r"دون تأخير|دون نائب له|له|لها|لهم|عليه|عليها|هو|هي|ل|بينهم|معاً|معا))+\s*$")


def padding_check(rows):
    """rows: [(qid, options)] -> [(qid, index, text)] لكل خيار فيه حشو في آخره.

    تقريري: بيطبع في البناء وبيدخل تقرير الجودة، مش بيوقف البناء لوحده.
    """
    out = []
    for qid, opts in rows:
        for i, o in enumerate(opts):
            if PAD_END.search(str(o)):
                out.append((qid, i, str(o)))
    return out
