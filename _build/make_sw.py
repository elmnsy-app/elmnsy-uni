# -*- coding: utf-8 -*-
"""يبني manifest.webmanifest وsw.js ببصمات SHA-256 لكل ملف (زي ELMNSY)."""
import os, json, hashlib, base64

ROOT = "/tmp/full"
SKIP_DIRS = {"_build", ".git"}

files = []
for dirpath, dirnames, filenames in os.walk(ROOT):
    dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
    for fn in sorted(filenames):
        if fn in ("sw.js", "README.md") or fn.endswith((".py", ".md")) or fn.startswith("."):
            continue
        p = os.path.join(dirpath, fn)
        relpath = os.path.relpath(p, ROOT).replace(os.sep, "/")
        # بنك الأسئلة بيتحمّل بالطلب: بنخزّن الفهرس بس، وملفات المواد بتتخزن أول ما تفتحها
        if relpath.startswith("questions/") and relpath != "questions/index.json":
            continue
        rel = "./" + relpath
        files.append(rel)
files.sort()

hashes = {}
for rel in files:
    with open(os.path.join(ROOT, rel[2:]), "rb") as fh:
        h = hashlib.sha256(fh.read()).digest()
    hashes[rel] = base64.b64encode(h).decode()

# ملفات مواد بنك الأسئلة بتتخزن على الجهاز أول ما تتفتح، فمش داخلة في التخزين المسبق،
# بس بصمتها داخلة في رقم الإصدار: أي تعديل في أسئلة مادة لازم يغيّر الإصدار،
# وإلا المتصفح يفضل يخدم نسخة قديمة من ملف المادة من الكاش للأبد.
qfiles = []
for fn in sorted(os.listdir(os.path.join(ROOT, "questions"))):
    if fn.endswith(".json") and fn != "index.json":
        qfiles.append(fn)
qhash = []
for fn in qfiles:
    with open(os.path.join(ROOT, "questions", fn), "rb") as fh:
        qhash.append(hashlib.sha256(fh.read()).hexdigest())

# اي تغيير في منطق الـservice worker نفسه لازم يغير رقم الاصدار
SWLOGIC = "gen3-adopt-legacy"
version = "elmnsy-uni-" + hashlib.sha256((SWLOGIC + "|" + "".join(hashes.values()) + "|" + "|".join(qhash)).encode()).hexdigest()[:10]

manifest = {
    "id": "./index.html",
    "name": "ELMNSY — مناهج الجامعات المصرية",
    "short_name": "ELMNSY",
    "description": "ابحث باسم جامعتك أو كليتك واعرف مواد العام الدراسي 2026/2027. المواد المؤكدة والمرجعية مفصولة بوضوح، والتطبيق يعمل أوفلاين. © ELMNSY",
    "lang": "ar",
    "dir": "rtl",
    "start_url": "./index.html",
    "scope": "./",
    "display": "standalone",
    "display_override": ["standalone", "minimal-ui"],
    "orientation": "portrait",
    "background_color": "#0b1020",
    "theme_color": "#0b1020",
    "categories": ["education", "books"],
    "shortcuts": [
        {"name": "بنك الأسئلة", "short_name": "أسئلة", "url": "./index.html#/q",
         "icons": [{"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png"}]},
    ],
    "prefer_related_applications": False,
    "icons": [
        {"src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
        {"src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
        {"src": "icons/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"},
        {"src": "icons/apple-touch-icon.png", "sizes": "180x180", "type": "image/png", "purpose": "any"},
    ],
}
with open(os.path.join(ROOT, "manifest.webmanifest"), "w", encoding="utf-8") as fh:
    json.dump(manifest, fh, ensure_ascii=False, indent=2)
    fh.write("\n")

sw = '''/* ELMNSY — مناهج الجامعات المصرية | service worker
   - بيخزّن التطبيق وملفات البيانات على الجهاز، وبعد أول فتحة بيفتح من غير نت.
   - بيتحقق من بصمة SHA-256 لكل ملف قبل تخزينه: أي ملف اتغيّر أو اتلعب فيه مش هيتخزن.
   - تحديث في الخلفية (stale-while-revalidate) + إعلان للصفحة إن فيه نسخة جديدة.
   © 2026 ELMNSY — كل الحقوق محفوظة */
const VERSION = "%(version)s";
const META = "elmnsy-meta";
async function readMeta() {
  try { const c = await caches.open(META); const r = await c.match("./meta.json"); return r ? await r.json() : {}; }
  catch (e) { return {}; }
}
async function writeMeta(o) {
  try { const c = await caches.open(META); await c.put("./meta.json", new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } })); }
  catch (e) {}
}
const HASHES = %(hashes)s;
const FILES = Object.keys(HASHES);
const SCOPE = new URL(self.registration.scope).pathname;

const OFFLINE_HTML = `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>ELMNSY</title>
<body style="font-family:Tahoma,sans-serif;background:#0b1020;color:#eef1ff;padding:48px 20px;text-align:center;line-height:1.9">
<h1 style="letter-spacing:3px">ELMNSY</h1>
<p>التطبيق لسه بيحمّل ملفاته. افتحه من الأيقونة على الشاشة، أو وصّل النت مرة واحدة.</p>
<p style="opacity:.6;font-size:12px">© ELMNSY</p>
</body></html>`;

async function sha256(buf) {
  const d = await crypto.subtle.digest("SHA-256", buf);
  const b = new Uint8Array(d);
  let s = "";
  for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s);
}
function relOf(url) {
  if (url.origin !== self.location.origin) return null;
  if (!url.pathname.startsWith(SCOPE)) return null;
  const rest = url.pathname.slice(SCOPE.length);
  return rest ? "./" + rest : "./";
}
function expectedFor(rel) {
  if (rel === "./") return HASHES["./index.html"];
  return HASHES[rel];
}
async function fetchVerified(rel) {
  const res = await fetch(new Request(rel, { cache: "reload" }));
  if (!res || !res.ok) throw new Error("ELMNSY: fetch " + rel);
  const buf = await res.arrayBuffer();
  const want = expectedFor(rel);
  if (want) {
    const got = await sha256(buf);
    if (got !== want) throw new Error("ELMNSY: integrity " + rel);
  }
  return new Response(buf, { status: 200, statusText: "OK", headers: res.headers });
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    for (const f of FILES) {
      try { await cache.put(f, await fetchVerified(f)); } catch (e) { /* ملف واحد مش هيوقف التثبيت */ }
    }
    const shell = await cache.match("./index.html");
    if (shell) await cache.put("./", shell.clone());
    const meta = await readMeta();
    if (meta.current && meta.current !== VERSION) meta.previous = meta.current;
    /* أول ترقية من نسخة قديمة مفيهاش ميتا: بنتبنّى الكاش اللي كانت شغالة عليه كجيل سابق،
       وإلا الـactivate هيمسحه وتاب قديم يطلب ملف مش متخزن ياخد 504. */
    if (!meta.previous) {
      const olds = (await caches.keys()).filter(k => k !== VERSION && k !== META && k.indexOf("elmnsy-uni-") === 0);
      if (olds.length) meta.previous = olds[0];
    }
    meta.current = VERSION;
    await writeMeta(meta);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    /* بنسيب الجيل اللي قبله: تاب قديم لسه شغال بيلاقي ملفاته فيه بدل ما يشوف 504 */
    const meta = await readMeta();
    const keep = {};
    keep[VERSION] = 1; keep[META] = 1;
    if (meta.previous) keep[meta.previous] = 1;
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => !keep[k]).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const rel = relOf(url);
  if (rel === null) return;

  /* بنك الأسئلة: ملف كل مادة بيتحمّل أول ما تفتحها، وبيفضل متخزن بعد كده فيشتغل أوفلاين.
     مش بيأثر على فحص البصمة بتاع ملفات التطبيق نفسها. */
  if (rel.indexOf("./questions/") === 0 && rel !== "./questions/index.json") {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const hit = await cache.match(rel);
      if (hit) return hit;
      try {
        const res = await fetch(req);
        if (res && res.ok) cache.put(rel, res.clone());
        return res;
      } catch (e) {
        const meta = await readMeta();
        if (meta.previous) {
          try {
            const prev = await caches.open(meta.previous);
            const old = await prev.match(rel);
            if (old) return old;
          } catch (e2) {}
        }
        return new Response('{"error":"offline"}', { status: 504, headers: { "content-type": "application/json" } });
      }
    })());
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith((async () => {
      const cache = await caches.open(VERSION);
      const hit = await cache.match("./index.html");
      if (hit) {
        fetch("./index.html").then(r => { if (r && r.ok) cache.put("./index.html", r.clone()); }).catch(() => {});
        return hit;
      }
      try { return await fetch(req); } catch (e) { return new Response(OFFLINE_HTML, { headers: { "content-type": "text/html; charset=utf-8" } }); }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(VERSION);
    const key = rel === "./" ? "./index.html" : rel;
    const hit = await cache.match(key);
    if (hit) {
      fetch(key).then(async r => {
        if (r && r.ok) {
          const buf = await r.clone().arrayBuffer();
          const want = expectedFor(key);
          if (!want || (await sha256(buf)) === want) cache.put(key, r);
        }
      }).catch(() => {});
      return hit;
    }
    try {
      const res = await fetch(req);
      if (res && res.ok && key in HASHES) {
        const buf = await res.clone().arrayBuffer();
        if ((await sha256(buf)) === HASHES[key]) cache.put(key, res.clone());
      }
      return res;
    } catch (e) {
      return new Response("{}", { status: 504, headers: { "content-type": "application/json" } });
    }
  })());
});
''' % {"version": version, "hashes": json.dumps(hashes, ensure_ascii=False, sort_keys=True)}

with open(os.path.join(ROOT, "sw.js"), "w", encoding="utf-8") as fh:
    fh.write(sw)

print("version", version)
print("files", len(files), "| question files hashed", len(qfiles))
for f in files:
    print("  ", f, os.path.getsize(os.path.join(ROOT, f[2:])))
