# -*- coding: utf-8 -*-
"""قياس بنك أسئلة قبل الرفع: طول §24 (٤ أرقام + gain) ورتبة §21، ومقارنته باللايف.

    python3 _build/qc_measure.py --file <بنك.json> [--live] [--live-url URL]

بيقبل ملف بناء (فيه `ch`) أو ملف مصدر (لستة صفوف).
بيقارن باللايف ويوقف بـ exit 1 لو الطول أو الرتبة ساءوا.
"""
import json, os, sys, urllib.request, collections

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import qa_gate, qc_rank

LIVE = "https://elmnsy-app.github.io/elmnsy-uni/questions/%s.json"


def chapters_of(doc):
    """يرجّع [(اسم الفصل, [(id, options, answer_index), ...]), ...]"""
    if isinstance(doc, dict) and isinstance(doc.get("ch"), list):
        return [(ch.get("n", ""), [(q.get("id", ""), [str(o) for o in q.get("o") or []], q.get("a"))
                                   for q in ch.get("q") or []]) for ch in doc["ch"]]
    rows = doc if isinstance(doc, list) else (doc.get("questions") or doc.get("items") or [])
    groups = collections.OrderedDict()
    for r in rows:
        groups.setdefault(str(r.get("chapter") or "").strip(), []).append(
            (str(r.get("id") or "").strip(),
             [str(o).strip() for o in (r.get("options") or [])],
             r.get("answer_index")))
    return list(groups.items())


def measure(chapters):
    flat = [row for _, rows in chapters for row in rows]
    res = qa_gate.run(flat, chapters)
    st = qc_rank.rank_stats([{"options": o, "answer_index": a} for _, o, a in flat])
    low2 = st["shares"][1] + st["shares"][2]
    return {"n": len(flat), "length": res["length"], "rank": st, "low2": low2}


def show(tag, m):
    L = m["length"]
    p = L["pct"]
    print("%-6s n=%-4d  long %5.1f  short %5.1f  drop %5.1f  GAIN %5.1f %-6s | rank n=%-4d  r1 %5.1f  r2 %5.1f  LOW2 %5.1f"
          % (tag, m["n"], p["long"], p["short"], p["drop"], L["gain"], L["verdict"],
             m["rank"]["n"], m["rank"]["shares"][1] * 100, m["rank"]["shares"][2] * 100, m["low2"] * 100))


def main():
    a = sys.argv[1:]
    if "--file" not in a:
        raise SystemExit(__doc__)
    path = a[a.index("--file") + 1]
    want_live = "--live" in a
    url = a[a.index("--live-url") + 1] if "--live-url" in a else None

    cur = measure(chapters_of(json.load(open(path, encoding="utf-8"))))
    show("NEW", cur)
    if not want_live:
        return

    base = os.path.basename(path)
    if not url:
        doc = json.load(open(path, encoding="utf-8"))
        sid = (doc.get("id") if isinstance(doc, dict) else None)
        if not sid:
            # ملف مصدر اسمه q-<sid>.json
            sid = base[2:-5] if base.startswith("q-") else base[:-5].split("-")[0]
        url = LIVE % sid
    try:
        live_doc = json.loads(urllib.request.urlopen(url, timeout=30).read())
    except Exception as e:
        raise SystemExit("مش قادر أسحب اللايف (%s): %s" % (url, e))
    old = measure(chapters_of(live_doc))
    show("LIVE", old)

    d_len = cur["length"]["gain"] - old["length"]["gain"]
    d_rank = cur["low2"] - old["low2"]
    print("delta  gain %+.1f  low2 %+.1f  (%s)" % (d_len, d_rank, url))
    worse = []
    if d_len > 0.5:
        worse.append("الطول ساء (gain %+.1f)" % d_len)
    if d_rank > 2.0:
        worse.append("الرتبة ساءت (low2 %+.1f)" % d_rank)
    if worse:
        print("⛔ واقف — " + " · ".join(worse))
        raise SystemExit(1)
    print("✓ أحسن أو زي ما هو — الرفع ماشي")


if __name__ == "__main__":
    main()
