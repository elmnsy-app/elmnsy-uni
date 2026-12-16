# -*- coding: utf-8 -*-
"""يبني بنك الأسئلة: questions/index.json + questions/<subject>.json

المصدر: _build/questions_src/*.json بالسكيما الموحّدة
  id, subject, chapter, difficulty, question, options[4], answer_index(0-3), explanation, topic_tag

قواعد:
- مفيش سؤال بيتكتب أو بيتعدّل يدويًا: أي صف مش مستوفي الشروط بيترفض ويتطبع في التقرير.
- الترتيب: الفصول بترتيب أول ظهور في الملف المصدر، والأسئلة بترتيب المصدر.
- مفتاح التخزين المختصر لتقليل حجم الملف على نت ضعيف.
"""
import os, sys, json, glob, re, datetime, hashlib, unicodedata

ROOT = "/downloads/elmnsy-uni"
SRC = os.path.join(ROOT, "_build", "questions_src")
OUT = os.path.join(ROOT, "questions")
DIFF = {"easy": "e", "medium": "m", "hard": "h"}
ARABIC = re.compile(r"[\u0600-\u06FF]")
FORCE = "--force" in sys.argv

NOTES_PATH = os.path.join(SRC, "..", "notes.json")
NOTES = {}
if os.path.exists(NOTES_PATH):
    try:
        NOTES = json.load(open(NOTES_PATH, encoding="utf-8"))
    except Exception:
        NOTES = {}  # تجاوز بوابة الحشو مع تسجيل العدد
MISSING = []  # مواد من غير اسم عربي: البناء بيرفض لو فيه حاجة هنا
DIFF_AR = {"easy": "سهل", "medium": "متوسط", "hard": "صعب"}
# أسماء عربية واضحة في الواجهة للمواد اللي اسمها في الملف إنجليزي (الاسم الأصلي بيفضل محفوظ في src_n)
DISPLAY = {
    "Pathology": "علم الأمراض",
    "Plastic Surgery": "جراحة التجميل",
    "Plastic Surgery and Burns": "جراحة التجميل والحروق",
    "Pharmacology": "علم الأدوية",
    "Microbiology": "علم الأحياء الدقيقة",
    "Pharmaceutical Microbiology": "الميكروبيولوجيا الصيدلانية",
    "Parasitology": "علم الطفيليات",
    "Histology": "علم الأنسجة",
    "Forensic Medicine and Toxicology": "الطب الشرعي والسموم",
    "Community Medicine": "طب المجتمع",
    "Internal Medicine": "الباطنة العامة",
    "General Internal Medicine": "الباطنة العامة",
    "Medicine": "الباطنة العامة",
    "Physics": "الفيزياء",
    "Biophysics": "الفيزياء الحيوية",
    "Surgery": "الجراحة",
    "General Surgery": "الجراحة",
    "Pediatrics": "طب الأطفال",
    "Pharmaceutical Chemistry": "الكيمياء الصيدلانية",
    "ENT": "أنف وأذن وحنجرة",
    "Otorhinolaryngology": "أنف وأذن وحنجرة",
    "Ophthalmology": "الرمد",
    "Paediatrics": "طب الأطفال",
    "Dermatology": "الجلدية",
    "Psychiatry": "الطب النفسي",
    "Orthopedics": "العظام",
    "Orthopaedics": "العظام",
    "General Chemistry": "الكيمياء العامة",
    "Toxicology": "علم السموم",
    "Anesthesiology": "التخدير",
    "Anaesthesiology": "التخدير",
    "Radiology": "الأشعة",
    "مبادئ الإدارة المالية": "الإدارة المالية",
    "Financial Management": "الإدارة المالية",
    "Family Medicine": "طب الأسرة",
    "Urology": "المسالك البولية",
    "Neurosurgery": "جراحة الأعصاب",
    "Emergency Medicine": "طب الطوارئ",
    "Intensive Care": "الرعاية المركزة",
    "Computer Networks": "شبكات الحاسب",
    "Algorithms": "الخوارزميات وتركيب البيانات",
    "Clinical Pharmacy and Practice": "الصيدلة الإكلينيكية",
    "Software Engineering": "هندسة البرمجيات",
    "Fundamentals of Nursing": "أساسيات التمريض",
    "Cardiology": "أمراض القلب",
    "Medical Ethics": "الأخلاقيات الطبية وآداب المهنة",
    "Critical Care": "الرعاية المركزة",
    "Programming Fundamentals": "أساسيات البرمجة",
    "CS": "أساسيات البرمجة",
    "Data Structures": "هياكل البيانات",
    "Digital Logic / Computer Organization": "المنطق الرقمي وتنظيم الحاسب",
    "Digital Logic": "المنطق الرقمي وتنظيم الحاسب",
    "Computer Organization": "المنطق الرقمي وتنظيم الحاسب",
    "Electrical Circuits": "الدوائر الكهربية",
    "Rheumatology": "الروماتيزم",
    "Engineering Mechanics / Statics": "الميكانيكا",
    "Engineering Mechanics": "الميكانيكا",
    "Statics": "الميكانيكا",
    "Mechanics": "الميكانيكا",
    "Auditing": "المراجعة",
    "Audit": "المراجعة",
    "Database Systems": "قواعد البيانات",
    "Databases": "قواعد البيانات",
    "Database": "قواعد البيانات",
    "Tropical Medicine": "طب المناطق الحارة",
    "Tropical Medicine (TROP)": "طب المناطق الحارة",
    "Pharmaceutical Technology": "تكنولوجيا الصيدلة",
    "الباثوفسيولوجيا": "الباثوفسيولوجيا — تمريض",
    "التمريض الباطني الجراحي": "التمريض الباطني الجراحي",
    "Adult Health Nursing": "التمريض الباطني الجراحي",
    "Medical Surgical Nursing": "التمريض الباطني الجراحي",
    # ملف التمريض بيحمل اسم المادة «علم الأدوية» جوه الملف، فبنفرّقه عن مادة الصيدلة في القائمة
    "علم الأدوية": "علم الأدوية — تمريض",
    "Pharmaceutics Technology": "تكنولوجيا الصيدلة",
    "Operating Systems": "أنظمة التشغيل",
    "OS": "أنظمة التشغيل",
    "Analytical Chemistry": "الكيمياء التحليلية",
    "Anatomy": "التشريح",
    "Biochemistry": "الكيمياء الحيوية",
    "Organic Chemistry": "الكيمياء العضوية",
    "Pharmaceutics": "الصيدلانيات",
    "Pharmacognosy": "العقاقير الطبية",
    "Physiology": "الفسيولوجيا",
    "Mathematics (Calculus)": "الرياضيات (التفاضل والتكامل)",
}

# أكواد الملفات: بعض المواد بتشترك في نفس بادئة الـ id (PHY للفسيولوجيا والفيزياء)
SLUG_OVERRIDE = {"Physics": "phys", "Biophysics": "bio"}
AR = re.compile(r"[\u0600-\u06FF]")


def norm_txt(s):
    s = unicodedata.normalize("NFKC", str(s or ""))
    s = re.sub(r"[\u064B-\u0652\u0670\u0640]", "", s)
    s = re.sub(r"[^\w\u0600-\u06FF ]+", " ", s)
    return re.sub(r"\s+", " ", s).strip().lower()


def key_text(s):
    """مفتاح تكرار السؤال: نفس النص بالحرف بعد توحيد المسافات بس.
    من غير حذف رموز ولا تشكيل، عشان أسئلة زي x^3+3x و x^3-3x تفضل مختلفة."""
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", str(s or ""))).strip()


def slug(name, used, hint=""):
    if name in SLUG_OVERRIDE:
        s = SLUG_OVERRIDE[name]
        out, i = s, 2
        while out in used:
            out = "%s%d" % (s, i)
            i += 1
        used.add(out)
        return out
    m = re.match(r"([A-Za-z]+)\d*", (hint or "").strip()) or re.match(r"([A-Za-z]+)", name.strip())
    s = (m.group(1).lower() if m else "")
    s = s or hashlib.sha1(name.encode("utf-8")).hexdigest()[:6]
    out, i = s, 2
    while out in used:
        out = "%s%d" % (s, i)
        i += 1
    used.add(out)
    return out


def _file_md5(path):
    """بصمة الملف اللي اتكتب."""
    with open(path, "rb") as fh:
        return hashlib.md5(fh.read()).hexdigest()[:10]


def main():
    os.makedirs(OUT, exist_ok=True)
    files = sorted(glob.glob(os.path.join(SRC, "*.json")))
    if not files:
        raise SystemExit("مفيش ملفات أسئلة في " + SRC)

    # ===== بوابات الجودة: الشكل + رتبة المفتاح =====
    # البوابات بتمنع ملفات الدفعة بس (shape_scope.json)؛ الباقي بيتطبع تحذير ويتصلح على دفعات.
    import qc_shape, qc_rank
    scope_path = os.path.join(SRC, "..", "shape_scope.json")
    scope = None
    if os.path.exists(scope_path):
        scope = set(json.load(open(scope_path, encoding="utf-8")).get("gate") or [])
    by_subject_rows = {}
    shape_bad, shape_hold = [], []
    for path in files:
        base = os.path.basename(path)
        gated = (scope is None) or (base in scope)
        doc = json.load(open(path, encoding="utf-8"))
        rows = doc if isinstance(doc, list) else (doc.get("questions") or doc.get("items") or [])
        w, bad = qc_shape.check_rows(rows)
        (shape_bad if gated else shape_hold).extend([(base,) + x for x in bad])
        for r in rows:
            by_subject_rows.setdefault(str(r.get("subject") or "").strip(), []).append(r)

    rank_bad, rank_hold = [], []
    for subj, rows in sorted(by_subject_rows.items()):
        st = qc_rank.rank_stats(rows)
        rej, w = qc_rank.verdict(st)
        if not rej:
            continue
        files_of = sorted({os.path.basename(p) for p in files
                           if any(str(r.get("subject") or "").strip() == subj
                                  for r in (lambda d: d if isinstance(d, list) else (d.get("questions") or d.get("items") or []))(json.load(open(p, encoding="utf-8"))))})
        gated = (scope is None) or bool(set(files_of) & scope)
        rec = (subj, st["n"], st["shares"][4] * 100, ", ".join(files_of))
        (rank_bad if gated else rank_hold).append(rec)

    if shape_bad:
        by = {}
        for f, i, k, o in shape_bad:
            by[f] = by.get(f, 0) + 1
        raise SystemExit("⛔ البناء موقوف — المفتاح لوحده في شكله (%d سؤال): %s"
                         % (len(shape_bad), " · ".join("%s=%d" % kv for kv in sorted(by.items()))))
    if rank_bad:
        raise SystemExit("⛔ البناء موقوف — رتبة المفتاح (المفتاح أكبر رقم في أقل من 15%%): "
                         + " · ".join("%s %.1f%% (%s)" % (x[0], x[2], x[3]) for x in rank_bad))
    if shape_hold:
        print("⚠️ شكل — ملفات برّه الدفعة (مش بتمنع البناء): %d سؤال في %d ملف"
              % (len(shape_hold), len({x[0] for x in shape_hold})))
    if rank_hold:
        print("⚠️ رتبة — مواد برّه الدفعة (مش بتمنع البناء): "
              + " · ".join("%s %.1f%%" % (x[0], x[2]) for x in rank_hold))

    seen_ids, seen_q = set(), set()
    used_slugs = set()
    subjects = []
    report = []
    # مادة واحدة ممكن تيجي على أكتر من ملف (زي batches المادة نفسها): بنجمّعهم بمفتاح اسم المادة
    by_subject = {}
    dropped = {"schema": 0, "dup_id": 0, "dup_text": 0, "empty": 0}

    for path in files:
        doc = json.load(open(path, encoding="utf-8"))
        rows = doc if isinstance(doc, list) else (doc.get("questions") or doc.get("items") or [])
        up = datetime.date.fromtimestamp(os.path.getmtime(path)).isoformat()

        for r in rows:
            subj = str(r.get("subject") or "").strip()
            ch = str(r.get("chapter") or "").strip()
            q = str(r.get("question") or "").strip()
            opts = r.get("options") or []
            ai = r.get("answer_index")
            exp = str(r.get("explanation") or "").strip()
            tag = str(r.get("topic_tag") or "").strip()
            d = str(r.get("difficulty") or "").strip().lower()
            qid = str(r.get("id") or "").strip()

            if not (subj and ch and q and exp and qid and isinstance(opts, list) and len(opts) == 4
                    and all(str(o).strip() for o in opts) and isinstance(ai, int) and 0 <= ai <= 3
                    and d in DIFF):
                dropped["schema"] += 1
                continue
            if (subj, qid) in seen_ids:
                dropped["dup_id"] += 1
                continue
            key = subj.strip() + "|" + key_text(q)
            if key in seen_q:
                dropped["dup_text"] += 1
                continue
            seen_ids.add((subj, qid))
            seen_q.add(key)

            box0 = by_subject.setdefault(subj, {"rows": [], "up": up, "files": []})
            if os.path.basename(path) not in box0["files"]:
                box0["files"].append(os.path.basename(path))
            by_subject[subj]["rows"].append({
                "id": qid, "ch": ch, "d": DIFF[d],
                "q": q, "o": [str(o).strip() for o in opts],
                "a": ai, "e": exp, "t": tag,
            })
            if up > by_subject[subj]["up"]:
                by_subject[subj]["up"] = up

    # ---------- بوابات الجودة: النص والطول بيتقاسوا قبل أي كتابة ----------
    import qa_gate

    def src_md5(names):
        """بصمة ملفات المصدر لمادة — عشان كل رقم يتقال يكون معاه بصمته."""
        h = hashlib.md5()
        for nm in sorted(names):
            p = os.path.join(SRC, nm)
            if os.path.exists(p):
                with open(p, "rb") as fh:
                    h.update(fh.read())
        return h.hexdigest()[:10]
    violations = []
    lenres = {}
    padhits = {}
    for subj, box in by_subject.items():
        chmap = {}
        for r in box["rows"]:
            chmap.setdefault(r["ch"], []).append((r["id"], r["o"], r["a"]))
        res = qa_gate.run([(r["id"], r["o"], r["a"]) for r in box["rows"]], list(chmap.items()))
        if res["blocks"]:
            violations.append((subj, res["blocks"]))
        if res["length"]:
            lenres[subj] = res["length"]
            print("   طول %-10s gain %5.1f%%  src %s  %s" % (subj[:10], res["length"]["gain"], src_md5(box["files"]), res["length"]["verdict"]))
        ph = qa_gate.padding_check([(r["id"], r["o"]) for r in box["rows"]])
        if ph:
            padhits[subj] = ph
            print("   حشو  %-10s %d خيار في %d سؤال · مثال: %s" % (subj[:10], len(ph), len({x[0] for x in ph}), ph[0][2][:50]))
    if padhits:
        line = " · ".join("%s %d" % (s2, len(v)) for s2, v in sorted(padhits.items()))
        if not FORCE:
            print("⛔ البناء موقوف — حشو آخر الخيار في: " + line)
            for s2, v in sorted(padhits.items()):
                for qid, idx, txt in v[:3]:
                    print("   %-14s خيار %d: %s" % (qid, idx, txt[:70]))
            print("   صلّح الحشو، أو شغّل بـ --force لو البنك قديم ومحتاج ينشر — العدد هيفضل في اللوج")
            raise SystemExit(1)
        print("⚠️  حشو مع --force: " + line)

    if violations:
        print("⛔ البناء موقوف — بوابات النص رفضت: " + " · ".join("%s %d" % (s2, len(bl)) for s2, bl in violations))
        for subj, bl in violations:
            for kind, qid, txt in bl[:4]:
                print("   %-6s %-14s %s" % (kind, qid, txt[:70]))
        raise SystemExit(1)

    if True:
        missing = sorted([x for x in by_subject if not DISPLAY.get(x) and not ARABIC.search(x)])
        if missing:
            raise SystemExit("⛔ البناء موقوف: مواد من غير اسم عربي في DISPLAY: " + " · ".join(missing))
        for subj, box in by_subject.items():
            rows_s = box["rows"]
            sid = slug(subj, used_slugs, rows_s[0]["id"])
            chapters, order = {}, []
            for r in rows_s:
                if r["ch"] not in chapters:
                    chapters[r["ch"]] = []
                    order.append(r["ch"])
                row = {k: r[k] for k in ("d", "q", "o", "a", "e", "t")}
                row["id"] = sid + ":" + r["id"]
                chapters[r["ch"]].append(row)
            arabic = sum(len(AR.findall(r["q"])) for r in rows_s)
            lang = "ar" if arabic > len(rows_s) * 6 else "en"
            shown = DISPLAY.get(subj)
            if not shown:
                if ARABIC.search(subj): shown = subj
                else:
                    MISSING.append(subj); shown = subj
            payload = {
                "id": sid, "n": shown, "lang": lang, "up": box["up"],
                "src": ", ".join(box["files"]),
                "src_n": subj,
                "ch": [{"n": c, "q": chapters[c]} for c in order],
            }
            if NOTES.get(sid):
                payload["note"] = NOTES[sid]
            with open(os.path.join(OUT, sid + ".json"), "w", encoding="utf-8") as fh:
                json.dump(payload, fh, ensure_ascii=False, separators=(",", ":"))

            counts = {k: 0 for k in ("e", "m", "h")}
            for r in rows_s:
                counts[r["d"]] += 1
            subjects.append({
                "id": sid, "n": shown, "src_n": subj, "lang": lang, "up": box["up"],
                "c": len(rows_s), "chc": len(order),
                "d": {"easy": counts["e"], "medium": counts["m"], "hard": counts["h"]},
                "ch": [{"n": c, "c": len(chapters[c])} for c in order],
            })
            report.append((sid, subj, len(rows_s), len(order), box["up"], lang, ", ".join(box["files"]), dropped))

    subjects.sort(key=lambda s: (-s["c"], s["n"]))
    index = {
        "v": 1,
        "gen": datetime.date.today().isoformat(),
        "note": "بنك أسئلة تدريبي. الأسئلة والإجابات والشرح من ملفات البيانات المرفقة، مش أسئلة امتحانات رسمية.",
        "s": subjects,
    }
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False, separators=(",", ":"))

    total = sum(s["c"] for s in subjects)
    print("subjects", len(subjects), "questions", total)
    for sid, subj, n, nch, up, lang, f, dropped in report:
        p = os.path.join(OUT, sid + ".json")
        lr = lenres.get(subj) or {}
        print("  %-10s %-22s %4d q %7d B · %2d ch · %s · %s · drop %s · md5 %s · gain %5.1f%% %s"
              % (sid, subj, n, os.path.getsize(p), nch, up, lang, dropped,
                 _file_md5(p), lr.get("gain", 0.0), lr.get("verdict", "-")))
    print("index bytes", os.path.getsize(os.path.join(OUT, "index.json")))


if __name__ == "__main__":
    main()
