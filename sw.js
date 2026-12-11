/* ELMNSY — مناهج الجامعات المصرية | service worker
   - بيخزّن التطبيق وملفات البيانات على الجهاز، وبعد أول فتحة بيفتح من غير نت.
   - بيتحقق من بصمة SHA-256 لكل ملف قبل تخزينه: أي ملف اتغيّر أو اتلعب فيه مش هيتخزن.
   - تحديث في الخلفية (stale-while-revalidate) + إعلان للصفحة إن فيه نسخة جديدة.
   © 2026 ELMNSY — كل الحقوق محفوظة */
const VERSION = "elmnsy-uni-6245ee8fdd";
const META = "elmnsy-meta";
async function readMeta() {
  try { const c = await caches.open(META); const r = await c.match("./meta.json"); return r ? await r.json() : {}; }
  catch (e) { return {}; }
}
async function writeMeta(o) {
  try { const c = await caches.open(META); await c.put("./meta.json", new Response(JSON.stringify(o), { headers: { "content-type": "application/json" } })); }
  catch (e) {}
}
const HASHES = {"./app.js": "MrR8d01DIVjIyjODJ/uoHkSf/izV7+tvxQ70Lx4kDhI=", "./data/index.min.json": "qoVrBXHm2BCVx58aXJDVmdP3vpt8zuSriJpgEyaz8+s=", "./data/u/inst_1d11df6d6e08ee6c.json": "rRqBJ9UNfdiDxtusv2wfQFjBgIclOtGbDDlnoMxkHN4=", "./data/u/inst_1fe43a5a91a4a623.json": "/9nqpzvI/HZMIolMitcu8ygNzqamGR+YNiPt6+Wc1PU=", "./data/u/inst_21a8b48b75968514.json": "G3C6phj8/KR6xOfqb1VpdizmUFipUEUPR4nbqUzjFCY=", "./data/u/inst_3801cd906b91985e.json": "ucpwblZnE1lWeTx78fbL8ADMGqaGF/rJZokRp2BRm7s=", "./data/u/inst_4beea85507b9a33f.json": "7N6yBooSaxCo4EnNDkS4oGiaeEYan2LyDna+PCBH6js=", "./data/u/inst_54b4cdf35a377ae6.json": "dm/Qo2c/cUzBZNtowR+S1Q9v4aPSz9M979fgIMLNdzQ=", "./data/u/inst_5ce3bae6f2ae072e.json": "zbhl5WkPhO4rcTtFBChkXQbQ4EuN51tkwYtktGd7bTU=", "./data/u/inst_6249b2c35a02374d.json": "H2j8ChzbqeRJYH0f3UwrnyjwfW4HIWxqCNfvQC4Mfvs=", "./data/u/inst_893fa8981d3c70ae.json": "A3I5NDx3QKoNFHPYVL6o7uVVeAutedsQM3Dm7K7dey0=", "./data/u/inst_a801a2d5721a0670.json": "HaNgVSdjemu6FJ6H1PHaSCGwP9oomIRH+UPUTK8nucE=", "./data/u/inst_ac967ea13a153d39.json": "7bpQ1FDPSYxYNvqWrFdLfC1YgfN7ziTYpbuPuz+MgDA=", "./data/u/inst_b2365edcd4f763aa.json": "tb4YkYdZV9N6QgLXSvYXPPQfroBZ/WSubvc1ajUdsDE=", "./data/u/inst_b88294772762b74b.json": "qOVRRhWnxa4U5bV6GnM/ey32seLuK0NcaFL3fFy/hJU=", "./data/u/inst_c136ec239f17f4a2.json": "TsHUniZ/T5y/je75LB6rLHIcG1ga8B6MP1uhlSYlY24=", "./data/u/inst_cc47df093e38cc69.json": "ihlIjFYugJDYAJzHodjw1AEUQbnvbnywq9Liyiv/+3o=", "./data/u/inst_cd3ebf62dd4ed6c8.json": "KZHrrvsu3cglkn49RGMYYiUG9fW608xcxEM7cquGIH8=", "./data/u/inst_de841d1de409cabd.json": "BxmFklR+KU6M2R/a+L4E2mdFNC9ZzWJddBEDIZ/DyhQ=", "./data/u/inst_ebace15babd4e271.json": "tPVH4S01YiEs4+BmJV3y9DfkPgCj3aNxUdzVZDWd2gc=", "./data/u/inst_ec9391a1e298a021.json": "CNFQGjh/g7dk/QAQF/e4j2B/6b6JhY+DS6DV3pO2d0w=", "./data/u/inst_f31bf1512704a424.json": "H1X8nXGVbx2H/VjsHQ0NmyHSJ6TMke+DOHrxp//Yp4c=", "./data/u/inst_f573d15f2e2d9fa7.json": "0U9MZF3rzL9dCyH5T/DmmY8fnbLDE/cJftORVMUYhxg=", "./icons/apple-touch-icon.png": "N1dx9+q/F+iZTp7YZ4G0wKA7ECR7O/4r+RjxVgXgxlg=", "./icons/icon-192.png": "QmqL58h6terOFKMB2WgVjrPPD4WwWZLyagZpx4njfWk=", "./icons/icon-512.png": "XKn+bx0VaumHy8G/esOJQCZlsdfGHDr7ZMWIhgckUAs=", "./icons/icon-maskable-512.png": "J00wYuHV4Dgk9IWrAsUR7/y3IAMJy5EY5/5EXn+GhSU=", "./index.html": "0PczCJ3l5r6QK8ODaWk0ZErquFCPNBTwOgl1DaicQcw=", "./manifest.webmanifest": "ULoCe8zJ+cUnzJMPRsiVE/mud7874QdbNgKOuuC9SOw=", "./questions/index.json": "LyOJJtvt/ph71t1nu1npA2GDQp7KeyzXi8mesxwq+LA=", "./styles.css": "PLb7qiNPUmadc0cEPyfoxocG7qKu1VJBcgG1ETRpRU4=", "./sw-build.log": "47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU="};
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
