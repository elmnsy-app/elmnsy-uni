# -*- coding: utf-8 -*-
"""قياس بنك أسئلة قبل الرفع وبعد النشر.

    python3 _build/qc_measure.py --file <بنك.json> [--live]

بيطبع: طول §٢٤ (صافي كل استراتيجية مقابل خط أساسها) · رتبة §٢د · جذور §٢٨ ونسبة
الأسئلة القابلة للاستغلال · خيارات مكررة جوّه السؤال.

بيقبل ملف بناء (فيه `ch`) أو ملف مصدر (لستة صفوف). مع --live بيقارن باللايف
ويوقف بـ exit 1 لو أي مقياس ساء.
"""
import json, os, re, sys, urllib.request, collections

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa_gate, qc_rank

LIVE = "https://elmnsy-app.github.io/elmnsy-uni/questions/%s.json"
D_GAIN, D_LOW2, D_EXPLOIT = 1.0, 2.0, 3.0   # حدود الوقف: ساء بأكتر من كده
SOFT_GAIN = 0.5   # هامش مسموح فوقه لو الاستغلال أو الرتبة اتحسنوا

STOP_EN = set("a an the of on in with to for and or is are was were be been by as at from that this it its into than then so if not no".split())
STOP_AR = set("""في من على إلى الى عن مع أو او ثم إذا اذا لا ما هو هي هم أن ان إن كان كانت يكون تكون ذات ذو التي الذي هذا هذه ذلك تلك به بها له لها منه منها عند بين غير بعد قبل كل بعض أي اي وقد لم لن قد ولا وما فهو وهي وكذلك حيث كما لكن بل يكونون هناك هنالك""".split())
PREFIX_AR = ("وال", "بال", "كال", "فال", "لل", "ال")


def chapters_of(doc):
    """[(اسم الفصل, [{id,o,a}, ...]), ...]"""
    if isinstance(doc, dict) and isinstance(doc.get("ch"), list):
        return [(ch.get("n", ""), [{"id": q.get("id", ""), "o": [str(x) for x in q.get("o") or []],
                                    "a": q.get("a")} for q in ch.get("q") or []]) for ch in doc["ch"]]
    rows = doc if isinstance(doc, list) else (doc.get("questions") or doc.get("items") or [])
    groups = collections.OrderedDict()
    for r in rows:
        groups.setdefault(str(r.get("chapter") or "").strip(), []).append(
            {"id": str(r.get("id") or "").strip(),
             "o": [str(x).strip() for x in (r.get("options") or [])],
             "a": r.get("answer_index")})
    return list(groups.items())


def numval(x):
    t = str(x).strip().replace(",", "").replace("%", "").replace("°", "")
    return float(t) if re.fullmatch(r"[-+]?\d*\.?\d+", t) else None


def is_numeric(q):
    return all(numval(x) is not None for x in q["o"])


def root_of(text):
    t = str(text).lower()
    t = re.sub(r"[\u064B-\u0652]", "", t)
    t = re.sub(r"[^\w\s\u0600-\u06FF]", " ", t)
    out = []
    for w in [x for x in t.split() if x]:
        for p in PREFIX_AR:
            if w.startswith(p) and len(w) > len(p) + 2:
                w = w[len(p):]
                break
        if w in STOP_EN or w in STOP_AR or len(w) < 2:
            continue
        out.append(w)
        if len(out) == 2:
            break
    return " ".join(out)


def exploit(qs, min_app=4):
    """§٢٨: الجذور اللي بتظهر ≥٤ مرات وبتطلع مفتاح أقل من ٢٠٪ أو أكتر من ٨٠٪."""
    d = collections.defaultdict(lambda: [0, 0])
    for q in qs:
        a = q["a"]
        seen = set()
        for i, o in enumerate(q["o"]):
            r = root_of(o)
            if not r or r in seen:
                continue
            seen.add(r)
            d[r][0] += 1
            if i == a:
                d[r][1] += 1
    rows = [(r, app, key, key / app * 100) for r, (app, key) in d.items() if app >= min_app]
    bad = {r for r, app, key, pct in rows if pct < 20 or pct > 80}
    hit = 0
    for q in qs:
        if any(root_of(o) in bad for o in q["o"]):
            hit += 1
    return {"roots": len(rows), "bad": len(bad), "hit": hit,
            "pct": (hit / len(qs) * 100) if qs else 0.0,
            "worst": sorted([r for r in rows if r[0] in bad], key=lambda x: x[3])[:6]}


def concentration(qs):
    """§٢٨ التاني: تركيز العائلات — بيتقيس للتقرير بس، مش بوابة.
    الجذور اللي بتتكرر كتير هي اللي الطالب بيحفظها؛ فالمهم مش عدد الجذور الخارجة
    عن النطاق، المهم كام خيار متحكوم عليه بعائلة واحدة كبيرة."""
    cnt = collections.Counter()
    tot = 0
    for q in qs:
        seen = set()
        for o in q["o"]:
            r = root_of(o)
            if not r or r in seen:
                continue
            seen.add(r)
            cnt[r] += 1
            tot += 1
    if not tot:
        return None
    fam = sorted(cnt.values(), reverse=True)
    acc = 0
    half = len(fam)
    for i, c in enumerate(fam):
        acc += c
        if acc >= tot / 2:
            half = i + 1
            break
    big = [c for c in fam if c >= 40]
    return {"roots": len(cnt), "tot": tot, "top6": 100 * sum(fam[:6]) / tot, "half": half,
            "big": len(big), "big_pct": 100 * sum(big) / tot, "biggest": fam[0] if fam else 0}


def measure(chapters):
    qs = [q for _, rows in chapters for q in rows]
    verbal = [q for q in qs if not is_numeric(q)]
    triples = lambda xs: [(q["id"], q["o"], q["a"]) for q in xs]
    Lv = qa_gate.length_metrics(triples(verbal)) if verbal else None
    La = qa_gate.length_metrics(triples(qs))
    st = qc_rank.rank_stats([{"options": q["o"], "answer_index": q["a"]} for q in qs])
    dup = sum(1 for q in qs if len(set(q["o"])) < len(q["o"]))
    ex = exploit(verbal if len(verbal) >= 60 else qs)
    return {"n": len(qs), "n_verbal": len(verbal), "Lv": Lv, "La": La, "rank": st,
            "low2": (st["shares"][1] + st["shares"][2]) * 100 if st["n"] else 0.0,
            "dup": dup, "ex": ex,
            "conc": concentration(verbal if len(verbal) >= 60 else qs)}


def show(tag, m):
    L = m["Lv"] or m["La"]
    if L:
        print("%-4s n=%-4d (كلامي %-4d)  gain %6.1f %-6s | long %6.1f (أس %5.1f)  short %6.1f (أس %5.1f)  drop %6.1f (أس %5.1f)"
              % (tag, m["n"], m["n_verbal"], L["gain"], L["verdict"],
                 L["net"]["long"], L["exp"]["long"], L["net"]["short"], L["exp"]["short"],
                 L["net"]["drop"], L["exp"]["drop"]))
    r = m["rank"]
    if r["n"]:
        print("     rank n=%-4d  r1 %5.1f  r2 %5.1f  r3 %5.1f  r4 %5.1f  LOW2 %5.1f | exploit %4.1f%% (%d/%d, %d جذر خارج النطاق) | dup %d"
              % (r["n"], r["shares"][1] * 100, r["shares"][2] * 100, r["shares"][3] * 100,
                 r["shares"][4] * 100, m["low2"], m["ex"]["pct"], m["ex"]["hit"], m["n"], m["ex"]["bad"], m["dup"]))
    else:
        print("     rank n=0 (مفيش أسئلة رقمية) | exploit %4.1f%% (%d/%d, %d جذر خارج النطاق) | dup %d"
              % (m["ex"]["pct"], m["ex"]["hit"], m["n"], m["ex"]["bad"], m["dup"]))
    c = m.get("conc")
    if c:
        print("     تركيز: %d جذر · أكبر ٦ عائلات %.1f%% من الخيارات · عائلات ≥٤٠ ظهور: %d (%.1f%% من الخيارات، أكبرها %d) · جذور لتغطية ٥٠٪: %d"
              % (c["roots"], c["top6"], c["big"], c["big_pct"], c["biggest"], c["half"]))


def main():
    a = sys.argv[1:]
    if "--file" not in a:
        print(__doc__)
        raise SystemExit(1)
    path = a[a.index("--file") + 1]
    url = a[a.index("--live-url") + 1] if "--live-url" in a else None
    doc = json.load(open(path, encoding="utf-8"))
    cur_chapters = chapters_of(doc)
    cur = measure(cur_chapters)
    show("NEW", cur)
    if "--live" not in a:
        return
    if not url:
        sid = doc.get("id") if isinstance(doc, dict) else None
        if not sid:
            base = os.path.basename(path)
            sid = base[2:-5] if base.startswith("q-") else base.split("-")[0]
        url = LIVE % sid
    try:
        old_doc = json.loads(urllib.request.urlopen(url, timeout=30).read())
        old_chapters = chapters_of(old_doc)
        old = measure(old_chapters)
    except Exception as e:
        raise SystemExit("مش قادر أسحب اللايف (%s): %s" % (url, e))
    show("LIVE", old)

    # Additions may shift whole-bank aggregates even when existing questions did not regress.
    old_ids = {q.get("id", "") for _, rows in old_chapters for q in rows}
    cur_ids = {q.get("id", "") for _, rows in cur_chapters for q in rows}
    common = old_ids & cur_ids
    if not common:
        raise SystemExit("مفيش IDs مشتركة بين الملف واللايف؛ المقارنة التراجعية غير ممكنة")
    cur_common = [(name, [q for q in rows if q.get("id", "") in common]) for name, rows in cur_chapters]
    old_common = [(name, [q for q in rows if q.get("id", "") in common]) for name, rows in old_chapters]
    cur_common = [(name, rows) for name, rows in cur_common if rows]
    old_common = [(name, rows) for name, rows in old_common if rows]
    cur_cmp, old_cmp = measure(cur_common), measure(old_common)
    show("SAME IDs NEW", cur_cmp)
    show("SAME IDs LIVE", old_cmp)
    dg = ((cur_cmp["Lv"] or cur_cmp["La"])["gain"] - (old_cmp["Lv"] or old_cmp["La"])["gain"]) if (cur_cmp["Lv"] or cur_cmp["La"]) else 0.0
    dl = cur_cmp["low2"] - old_cmp["low2"]
    de = cur_cmp["ex"]["pct"] - old_cmp["ex"]["pct"]
    print("delta same IDs (%d shared) gain %+.1f  LOW2 %+.1f  exploit %+.1f  | %s" % (len(common), dg, dl, de, url))
    bad = []
    if dg > D_GAIN:
        bad.append("الطول ساء (gain %+.1f)" % dg)
    elif dg > SOFT_GAIN and not (de < 0 or dl < 0):
        bad.append("الطول ساء %+.1f والجذور والرتبة ما اتحسنوش" % dg)
    if dl > D_LOW2:
        bad.append("الرتبة ساءت (LOW2 %+.1f)" % dl)
    if de > D_EXPLOIT:
        bad.append("الاستغلال ساء (exploit %+.1f)" % de)
    if cur["dup"]:
        bad.append("خيار مكرر جوّه %d سؤال" % cur["dup"])
    if bad:
        print("⛔ واقف — " + " · ".join(bad))
        raise SystemExit(1)
    print("✓ أحسن أو زي ما هو — الرفع ماشي")


if __name__ == "__main__":
    main()
