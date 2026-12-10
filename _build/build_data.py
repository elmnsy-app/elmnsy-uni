# -*- coding: utf-8 -*-
"""يبني بيانات موقع ELMNSY UNI من ملفي الفهرس وخريطة المواد.

المدخلات (في /downloads):
  ELMNSY_2026-27_catalog-*.json   الهيكل: مؤسسة ← كلية ← برنامج ← مستوى ← مقررات
  ELMNSY_core_2026-27-*.json      خريطة المواد الأساسية: صفوف مقرر مسطّحة + صفوف فراغ

المخرجات (في /downloads/elmnsy-uni/data):
  index.min.json                  فهرس البحث: المؤسسات + الكليات + أسماء المواد
  u/<instId>.json                 تفصيل مؤسسة: كليات ← برامج ← فرق ← مواد
"""
import json, os, re, glob, hashlib

BASE = "/downloads"
OUT = os.path.join(BASE, "elmnsy-uni", "data")

TARGET_YEAR = "2026/2027"

AR_MAP = {
    "أ": "ا", "إ": "ا", "آ": "ا", "ٱ": "ا", "ى": "ي", "ي": "ي", "ة": "ه",
    "ؤ": "و", "ئ": "ي", "ک": "ك", "گ": "ك",
}


def norm(s):
    """تطبيع عربي/لاتيني للبحث."""
    if not s:
        return ""
    s = str(s)
    s = re.sub("[\u064B-\u0652\u0670\u0640]", "", s)  # تشكيل وتطويل
    s = "".join(AR_MAP.get(ch, ch) for ch in s)
    s = s.lower()
    s = re.sub(r"[^\w\u0600-\u06FF ]+", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def toks(s):
    return [t for t in norm(s).split(" ") if t]


def strip_al(t):
    return t[2:] if t.startswith("ال") and len(t) > 4 else t


def lev(a, b):
    if a == b:
        return 0
    la, lb = len(a), len(b)
    if not la:
        return lb
    if not lb:
        return la
    prev = list(range(lb + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[lb]


# ---------------------------------------------------------------- المدخلات
cat_path = sorted(glob.glob(os.path.join(BASE, "ELMNSY_2026-27_catalog-*.json")))[0]
core_path = sorted(glob.glob(os.path.join(BASE, "ELMNSY_core_2026-27-*.json")))[0]
cat = json.load(open(cat_path, encoding="utf-8"))
core = json.load(open(core_path, encoding="utf-8"))

# دفعات التغطية الجديدة (نفس شكل الفهرس) — بتتدمج مع الكتالوج الأساسي
BATCH_PATHS = sorted(glob.glob(os.path.join(BASE, "ELMNSY_coverage_batch*.json")))
BATCHES = [json.load(open(b, encoding="utf-8")) for b in BATCH_PATHS]
DOCS = [cat] + BATCHES

CSRC = {}                       # معرّف → {url, publisher, kind, academic_year}
for _d in DOCS:
    for k, v in (_d.get("sources") or {}).items():
        CSRC.setdefault(k, v)
CAT_INST = cat["institutions"]
CORE_ROWS = core["records"]

# جدول مصادر موحّد على مستوى الملف الواحد (per institution file) وعالمي للفهرس
SRC_GLOBAL = []          # [[url, kind, period], ...]
SRC_GLOBAL_IDX = {}


def src_idx(url, kind=None, period=None):
    key = (url or "", kind or "", period or "")
    if key in SRC_GLOBAL_IDX:
        return SRC_GLOBAL_IDX[key]
    SRC_GLOBAL.append([url or "", kind or "", period or ""])
    SRC_GLOBAL_IDX[key] = len(SRC_GLOBAL) - 1
    return SRC_GLOBAL_IDX[key]


def cat_src_entries(ids):
    out = []
    for sid in ids or []:
        s = CSRC.get(sid)
        if s and s.get("url"):
            out.append((s["url"], s.get("kind") or "", s.get("academic_year") or ""))
    return out


# ---------------------------------------------------------------- الكليات من خريطة المواد
STOP = {"كليه", "قسم", "برنامج", "شعبه", "عام", "العلوم", "الاساسيه", "الاعداديه",
        "الجدول", "اللائحه", "الجديده", "القديمه", "المقررات", "المنشوره", "الفرقه",
        "الاولي", "بدون", "فصل", "المسارات", "التخصص", "اول", "فرقتين", "مستوي"}


def tok_key(t):
    """يشيل حرف الجر الملتصق: «بشبرا» ← «شبرا»."""
    if len(t) > 4 and t[0] in "بوفلك":
        return t[1:]
    return t


def faculty_match(fac_short, faculties, program=""):
    """يرجّع فهرس الكلية المطابقة لاسم قصير زي «التربية» أو «الهندسة بشبرا»."""
    target = norm(fac_short)
    if not target:
        return None
    ptoks = set(t for t in toks(program) if len(t) > 2 and t not in STOP)
    scored = []
    for i, f in enumerate(faculties):
        fn = norm(f["n"])
        short = re.sub(r"^كليه\s+", "", fn).strip()
        cands = {fn, short}
        for a in f.get("al") or []:
            cands.add(norm(a))
        best = None
        for c in cands:
            if not c:
                continue
            if c == target:
                best = 0
            elif c.startswith(target) or target.startswith(c):
                best = 1 if best is None or best > 1 else best
            elif target in c:
                best = 2 if best is None or best > 2 else best
        if best is not None:
            overlap = sum(1 for t in toks(f["n"])
                          if len(t) > 3 and t not in STOP
                          and any(tok_key(t) == tok_key(q) for q in ptoks))
            scored.append((best, -overlap, len(fn), i))
    if not scored:
        return None
    scored.sort()
    # لو فيه أكثر من مطابقة من نفس الدرجة، بناخد الأقصر اسمًا فقط لو الفرق واضح
    return scored[0][3]


# ---------------------------------------------------------------- بناء المؤسسات
institutions = []
inst_by_norm = {}
dropped_hidden = 0
dropped_hidden_rows = 0


def reg_inst(rec):
    institutions.append(rec)
    for key in [rec["n"]] + rec["al"]:
        inst_by_norm.setdefault(norm(key), rec)
    return rec


def ensure_inst(ci, doc):
    inst = inst_by_norm.get(norm(ci.get("name") or ""))
    if inst is not None:
        if not inst["t"] and ci.get("type"):
            inst["t"] = ci["type"]
        if not inst["w"] and ci.get("website"):
            inst["w"] = ci["website"]
        for a in ci.get("aliases") or []:
            if a and a not in inst["al"]:
                inst["al"].append(a)
                inst_by_norm.setdefault(norm(a), inst)
        return inst
    iid = ci.get("id") or ("inst_b3_" + hashlib.sha1((ci.get("name") or "").encode()).hexdigest()[:12])
    return reg_inst({
        "id": iid,
        "n": ci.get("name") or "",
        "t": ci.get("type") or "",
        "w": ci.get("website") or "",
        "al": ci.get("aliases") or [],
        "gap": ci.get("gap") or "",
        "src": cat_src_entries(ci.get("source_ids")),
        "fac": [],
    })


def new_fac(f):
    return {
        "id": f.get("id") or ("fac_b3_" + hashlib.sha1((f.get("name") or "").encode()).hexdigest()[:12]),
        "n": f.get("name") or "",
        "al": f.get("aliases") or [],
        "y": f.get("study_years"),
        "gap": f.get("gap") or "",
        "src": [src_idx(*x) for x in cat_src_entries(f.get("source_ids"))],
        "from_core": False,
        "programs": [],
        "levels": {},
    }


def ensure_fac(inst, f):
    for cand in inst["fac"]:
        if cand["id"] == f.get("id"):
            return cand
    fn = norm(f.get("name") or "")
    for cand in inst["fac"]:
        if norm(cand["n"]) == fn:
            if not cand["y"] and f.get("study_years"):
                cand["y"] = f["study_years"]
            if not cand["gap"] and f.get("gap"):
                cand["gap"] = f["gap"]
            for x in cat_src_entries(f.get("source_ids")):
                gi = src_idx(*x)
                if gi not in cand["src"]:
                    cand["src"].append(gi)
            return cand
    rec = new_fac(f)
    inst["fac"].append(rec)
    return rec


def label_pref(fac):
    for lv in fac["levels"].values():
        if lv["lb"].startswith("المستوى"):
            return "المستوى"
    return "الفرقة"


def default_level_label(n, pref="الفرقة"):
    if n == 0:
        return "المستوى الصفري" if pref == "المستوى" else "الفرقة الإعدادية"
    return "%s %s" % (pref, AR_ORD.get(n, str(n)))


AR_ORD = {1: "الأولى", 2: "الثانية", 3: "الثالثة", 4: "الرابعة", 5: "الخامسة", 6: "السادسة", 7: "السابعة"}


def add_level_course(fac, lvl_num, lvl_label, course, prog, verified, src_list, note=None):
    n = lvl_num if lvl_num is not None else 0
    pref = label_pref(fac)
    base = default_level_label(n, pref)
    lv = fac["levels"].setdefault(n, {"n": n, "lb": lvl_label or base, "c": []})
    if lvl_label and lv["lb"] == base:
        lv["lb"] = lvl_label
    sem = course.get("semester")
    lv["c"].append({
        "n": course.get("name") or "",
        "c": course.get("code") or "",
        "s": sem if sem in (1, 2) else 0,
        "v": 1 if verified else 0,
        "src": src_list,
        "prog": prog,
        "nt": note,
    })


def add_program(fac, prog):
    idx = len(fac["programs"])
    fac["programs"].append(prog)
    return idx


def ensure_program(fac, name):
    pn = norm(name)
    for i, pr in enumerate(fac["programs"]):
        if norm(pr["n"]) == pn:
            return i
    return None


def ingest(doc):
    """يدخل مؤسسات/كليات/برامج/مقررات ملف بشكل الفهرس، من غير تكرار."""
    global dropped_hidden, dropped_hidden_rows
    for ci in doc.get("institutions") or []:
        inst = ensure_inst(ci, doc)
        for f in ci.get("faculties") or []:
            fac = ensure_fac(inst, f)
            for p in f.get("programs") or []:
                if p.get("student_visible") is False:
                    dropped_hidden += 1
                    dropped_hidden_rows += sum(len(lv.get("courses") or []) for lv in (p.get("levels") or []))
                    continue
                verified = (p.get("academic_year_verified") == TARGET_YEAR)
                srcs = [src_idx(u, k, per) for (u, k, per) in cat_src_entries(p.get("source_ids"))]
                if not srcs:
                    for sid in p.get("source_ids") or []:
                        sv = CSRC.get(sid)
                        if sv:
                            srcs = [src_idx(sv.get("url") or "", sv.get("kind") or "", sv.get("academic_year") or "")]
                            break
                pidx = ensure_program(fac, p.get("name") or "")
                if pidx is None:
                    pidx = add_program(fac, {
                        "n": p.get("name") or "",
                        "v": 1 if verified else 0,
                        "cv": p.get("coverage") or "",
                        "sc": p.get("scope") or "",
                        "gp": p.get("gap") or "",
                        "y": p.get("study_years"),
                        "src": srcs,
                    })
                else:
                    pr = fac["programs"][pidx]
                    if verified:
                        pr["v"] = 1
                    if not pr.get("cv") and p.get("coverage"):
                        pr["cv"] = p["coverage"]
                    if not pr.get("sc") and p.get("scope"):
                        pr["sc"] = p["scope"]
                    for x in srcs:
                        if x not in pr["src"]:
                            pr["src"].append(x)
                for lv in p.get("levels") or []:
                    for co in lv.get("courses") or []:
                        cs = [src_idx(*x) for x in cat_src_entries([co.get("source_id")])]
                        add_level_course(fac, lv.get("number"), lv.get("label"), co, pidx, verified, cs or srcs, None)


for _doc in DOCS:
    ingest(_doc)

# ---------------------------------------------------------------- برامج المعاهد (مستوى المؤسسة)
for _doc in DOCS:
  for ci in _doc.get("institutions") or []:
    inst = inst_by_norm.get(norm(ci.get("name") or ""))
    if inst is None:
        continue
    ip = inst.setdefault("ip", [])
    for p in ci.get("programs") or []:
        if p.get("student_visible") is False:
            continue
        ip.append({
            "n": p.get("name") or "",
            "d": p.get("degree") or "",
            "y": p.get("study_years"),
            "cv": p.get("coverage") or "",
            "gp": p.get("gap") or "",
            "src": [src_idx(*x) for x in cat_src_entries(p.get("source_ids"))],
        })

# ---------------------------------------------------------------- مقررات خريطة المواد
core_plans = {}          # (inst_norm, fac_id) → {plan_id: progIdx}
unmatched = []
year_inferred = 0

for r in CORE_ROWS:
    inst = inst_by_norm.get(norm(r["institution"]))
    if inst is None:
        unmatched.append(("inst", r["institution"], r["faculty"]))
        continue
    fidx = faculty_match(r["faculty"], inst["fac"], r.get("program") or "")
    if fidx is None:
        # كلية مذكورة في الخريطة ومش موجودة في دليل الجامعة → نسجّلها بمصدرها
        fac = {
            "id": "fac_core_" + hashlib.sha1((inst["id"] + r["faculty"]).encode()).hexdigest()[:12],
            "n": "كلية " + r["faculty"] if not r["faculty"].startswith("كلية") else r["faculty"],
            "al": [],
            "y": None,
            "gap": "الكلية مذكورة في خريطة المواد بمصدرها، ولم تظهر في دليل كليات الجامعة في هذه الدفعة.",
            "src": [],
            "from_core": True,
            "programs": [],
            "levels": {},
        }
        inst["fac"].append(fac)
        fidx = len(inst["fac"]) - 1
    fac = inst["fac"][fidx]
    plan_key = (inst["id"], fac["id"])
    plans = core_plans.setdefault(plan_key, {})
    pid = r.get("plan_id")
    verified = (r.get("academic_year_verified") == TARGET_YEAR)
    if r.get("year_evidence") == "from_file_path_only":
        year_inferred += 1
    note = None
    if r.get("year_evidence") == "from_file_path_only":
        note = "السنة مستفادة من مسار الملف أو إعلان الكلية، مش مطبوعة في الجدول"
    if r.get("reading_note"):
        note = (note + " — " if note else "") + r["reading_note"]
    s_idx = src_idx(r.get("source_url") or "", "خريطة المواد", r.get("source_period") or "")

    if r["record_type"] == "gap":
        if pid and pid in plans:
            fac["programs"][plans[pid]]["gaps_family"] = True
        continue

    if not pid:
        continue
    if pid not in plans:
        plans[pid] = add_program(fac, {
            "n": r.get("program") or "",
            "v": 1 if verified else 0,
            "cv": "",
            "sc": r.get("program") or "",
            "gp": "",
            "y": None,
            "src": [s_idx],
            "plan": pid,
        })
    pidx = plans[pid]
    if verified:
        fac["programs"][pidx]["v"] = 1
    add_level_course(
        fac, r.get("level"), None, {"name": r.get("course"), "code": r.get("code"), "semester": r.get("semester")},
        pidx, verified, [s_idx], note,
    )

# ---------------------------------------------------------------- دمج المكرر وتجهيز المخرجات
def clean_label(lb, n):
    """يوحّد «الفرقة 1» ← «الفرقة الأولى» مع الحفاظ على صيغة المصدر (فرقة/مستوى)."""
    m = re.match(r"^(الفرقة|المستوى)\s*([0-9]+)$", lb.strip())
    if not m:
        return lb
    pref, num = m.group(1), int(m.group(2))
    if pref == "المستوى":
        return "المستوى %d" % num if num else "المستوى الصفري"
    if num == 0:
        return "الفرقة الإعدادية"
    return "الفرقة %s" % AR_ORD.get(num, str(num))


def course_key(c):
    """مفتاح مركب: الكود (أو الاسم) + الفصل، عشان المادة اللي بتتكرر في الفصلين تفضل في مكانها."""
    if c["c"]:
        return ("code", norm(c["c"]), c["s"])
    return ("name", norm(c["n"]), c["s"])


STAT = {"verified": 0, "reference": 0, "faculties_with_data": 0, "faculties_levels_only": 0,
        "programs": 0, "levels": 0, "institutions_with_data": 0, "faculties_programs_only": 0}

for inst in institutions:
    inst["_filesrc"] = {}
    for fac in inst["fac"]:
        dedup = {}
        for n in sorted(fac["levels"]):
            lv = fac["levels"][n]
            keep = {}
            for c in lv["c"]:
                k = course_key(c)
                if k in keep:
                    old = keep[k]
                    # نفضّل الصف المؤكد، وبعده اللي عليه مصدر أدق
                    if c["v"] and not old["v"]:
                        keep[k] = c
                    elif c["v"] == old["v"] and c["nt"] and not old["nt"]:
                        keep[k] = c
                    continue
                keep[k] = c
            lv["c"] = sorted(keep.values(), key=lambda c: (c["s"] or 9, norm(c["n"])))
            if lv["c"]:
                dedup[n] = lv
        fac["levels"] = dedup
        # برنامج كل صفوفه اتدمجت في برنامج تاني → مش بنعرضه كبرنامج فاضي
        kept = {}
        for lv in fac["levels"].values():
            for c in lv["c"]:
                kept[c["prog"]] = kept.get(c["prog"], 0) + 1
        if len(fac["programs"]) > 1 and any(kept.get(i, 0) == 0 for i in range(len(fac["programs"]))):
            remap_p = {}
            newprogs = []
            for i, pr in enumerate(fac["programs"]):
                if kept.get(i, 0) > 0:
                    remap_p[i] = len(newprogs)
                    newprogs.append(pr)
            for lv in fac["levels"].values():
                for c in lv["c"]:
                    c["prog"] = remap_p.get(c["prog"], 0)
            fac["programs"] = newprogs
        nver = sum(1 for lv in fac["levels"].values() for c in lv["c"] if c["v"])
        nref = sum(1 for lv in fac["levels"].values() for c in lv["c"] if not c["v"])
        fac["nv"], fac["nr"] = nver, nref
        STAT["verified"] += nver
        STAT["reference"] += nref
        STAT["programs"] += len(fac["programs"])
        STAT["levels"] += len(fac["levels"])
        if nver:
            fac["st"] = 1
            STAT["faculties_with_data"] += 1
        elif nref:
            fac["st"] = 2
            STAT["faculties_with_data"] += 1
        elif fac["levels"]:
            fac["st"] = 3
            STAT["faculties_levels_only"] += 1
        elif fac["programs"]:
            fac["st"] = 4
            STAT["faculties_programs_only"] += 1
        else:
            fac["st"] = 0

    inst["fac"].sort(key=lambda f: norm(f["n"]))

# ---------------------------------------------------------------- المحافظات وفهرس المؤسسات
# ملف فهرس المؤسسات بيضيف المحافظة لكل مؤسسة، وأي كلية مذكورة فيه ومش عندنا بترفع بالاسم بس.
GOV_FILES = sorted(glob.glob(os.path.join(BASE, "ELMNSY_index_institutions*.json")))
gov_map = {}
added_fac = 0
for gf in GOV_FILES:
    gdoc = json.load(open(gf, encoding="utf-8"))
    for r in gdoc.get("institutions") or []:
        key = norm(r.get("institution") or "")
        if not key:
            continue
        if r.get("governorate"):
            gov_map[key] = r["governorate"]
        inst = inst_by_norm.get(key)
        if inst is None:
            continue
        for fn in r.get("faculties") or []:
            name = fn if isinstance(fn, str) else (fn.get("name") or "")
            if not name:
                continue
            if any(norm(f["n"]) == norm(name) for f in inst["fac"]):
                continue
            rec = new_fac({"name": name, "source_ids": []})
            if r.get("source_url"):
                rec["src"] = [src_idx(r["source_url"], "قائمة كليات المؤسسة", "")]
            rec["from_index"] = True
            inst["fac"].append(rec)
            added_fac += 1
        inst["fac"].sort(key=lambda f: norm(f["n"]))

for inst in institutions:
    inst["gov"] = gov_map.get(norm(inst["n"]), "")

print("governorates:", sum(1 for i in institutions if i.get("gov")), "of", len(institutions),
      "· faculties added from index:", added_fac)

# ---------------------------------------------------------------- الفهرس
index_inst = []
index_fac = []
index_course = []
files_written = 0

os.makedirs(os.path.join(OUT, "u"), exist_ok=True)

# جدول مصادر المؤسسات في الفهرس
idx_src = []
idx_src_map = {}

for inst in institutions:
    has_detail = bool(inst.get("ip")) or any(f["programs"] or f["levels"] for f in inst["fac"])
    nver = sum(f["nv"] for f in inst["fac"])
    nref = sum(f["nr"] for f in inst["fac"])
    if has_detail:
        STAT["institutions_with_data"] += 1
    lst = []
    for key in inst["src"]:
        key = (key[0], key[1], key[2])
        if key not in idx_src_map:
            idx_src_map[key] = len(idx_src)
            idx_src.append([key[0], key[1], key[2]])
        lst.append(idx_src_map[key])
    index_inst.append([
        inst["id"], inst["n"], inst["t"], inst["w"],
        "|".join(inst["al"]), len(inst["fac"]), nver, nref, 1 if has_detail else 0, lst,
        len(inst.get("ip") or []),
        inst.get("gov") or "",
    ])
    ii = len(index_inst) - 1
    fbase = len(index_fac)  # كلية كل مؤسسة بتتسجل بمكانها العام في جدول الكليات
    for fi, fac in enumerate(inst["fac"]):
        index_fac.append([
            ii, fac["id"], fac["n"], fac["y"] or 0, fac["st"], fac["nv"], fac["nr"],
            len(fac["programs"]), len(fac["levels"]),
        ])
        for n in sorted(fac["levels"]):
            for c in fac["levels"][n]["c"]:
                if c["n"]:
                    index_course.append([c["n"], ii, fbase + fi, n, c["v"], c["c"] or ""])

    if not has_detail:
        continue

    used = {}
    used_by_url = {}

    def remap(gidx):
        url = SRC_GLOBAL[gidx][0]
        if url in used_by_url:
            return used_by_url[url]
        used[gidx] = len(used)
        used_by_url[url] = used[gidx]
        return used[gidx]

    facs_out = []
    for fac in inst["fac"]:
        progs = []
        for p in fac["programs"]:
            progs.append({
                "n": p["n"], "v": p["v"], "cv": p["cv"], "sc": p["sc"], "gp": p["gp"],
                "y": p["y"] or 0, "src": [remap(x) for x in p["src"]],
            })
        levels = []
        for n in sorted(fac["levels"]):
            lv = fac["levels"][n]
            rows = []
            for c in lv["c"]:
                rows.append([c["n"], c["c"] or "", c["s"], c["v"],
                             [remap(x) for x in c["src"]], c["prog"], c["nt"] or ""])
            levels.append({"n": n, "lb": clean_label(lv["lb"], n), "c": rows})
        facs_out.append({
            "id": fac["id"], "n": fac["n"], "y": fac["y"] or 0, "st": fac["st"],
            "gap": fac["gap"], "src": [remap(x) for x in fac["src"]],
            "p": progs, "l": levels,
        })
    ip_out = [{
        "n": p["n"], "d": p["d"], "y": p["y"] or 0, "cv": p["cv"], "gp": p["gp"],
        "src": [remap(x) for x in p["src"]],
    } for p in (inst.get("ip") or [])]
    src_table = [SRC_GLOBAL[g] for g, _ in sorted(used.items(), key=lambda kv: kv[1])]
    doc = {
        "id": inst["id"], "n": inst["n"], "t": inst["t"], "w": inst["w"],
        "gap": inst["gap"], "src": src_table, "f": facs_out, "ip": ip_out,
    }
    with open(os.path.join(OUT, "u", inst["id"] + ".json"), "w", encoding="utf-8") as fh:
        json.dump(doc, fh, ensure_ascii=False, separators=(",", ":"))
    files_written += 1

index = {
    "v": 1,
    "yr": TARGET_YEAR,
    "gen": cat.get("checked_on"),
    "batches": [b.get("batch") for b in BATCHES],
    "rel": cat.get("release_status"),
    "stats": STAT,
    "src": idx_src,
    "i": index_inst,
    "f": index_fac,
    "c": index_course,
}
with open(os.path.join(OUT, "index.min.json"), "w", encoding="utf-8") as fh:
    json.dump(index, fh, ensure_ascii=False, separators=(",", ":"))

print(json.dumps(STAT, ensure_ascii=False, indent=1))
print("institutions:", len(institutions), "faculties:", len(index_fac), "courses:", len(index_course))
print("detail files:", files_written)
print("dropped hidden programs:", dropped_hidden, "rows:", dropped_hidden_rows)
print("core rows with inferred year:", year_inferred)
print("unmatched:", unmatched)
print("index bytes:", os.path.getsize(os.path.join(OUT, "index.min.json")))
tot = sum(os.path.getsize(os.path.join(OUT, "u", f)) for f in os.listdir(os.path.join(OUT, "u")))
print("detail bytes:", tot)
