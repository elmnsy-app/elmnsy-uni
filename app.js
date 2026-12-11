/* ELMNSY — مناهج الجامعات المصرية
   تطبيق ساكن: بحث عربي مرن + مسار جامعة ← كلية ← فرقة ← مواد.
   كل الصفوف المعروضة من ملفات البيانات، ومفيش أي مادة مكتوبة يدويًا.
   © 2026 ELMNSY */
'use strict';

var S = { idx: null, det: new Map(), q: '', type: '', items: null, more: 12,
          qbi: null, qbiP: null, qbs: new Map(), prac: null };

var TYPE_ORDER = ['حكومية', 'خاصة', 'أهلية', 'تكنولوجية حكومية', 'الأزهر', 'جامعة ذات طبيعة خاصة', 'فرع جامعة أجنبية', 'معهد عالٍ / بكالوريوس مثبت', 'معهد عالٍ / مرشح للتحقق'];
var TYPE_SHORT = {
  'حكومية': 'حكومية', 'خاصة': 'خاصة', 'أهلية': 'أهلية', 'تكنولوجية حكومية': 'تكنولوجية',
  'الأزهر': 'الأزهر', 'جامعة ذات طبيعة خاصة': 'طبيعة خاصة', 'فرع جامعة أجنبية': 'فرع أجنبي',
  'معهد عالٍ / بكالوريوس مثبت': 'معاهد', 'معهد عالٍ / مرشح للتحقق': 'معاهد'
};
var AR_ORD = { 1: 'الأولى', 2: 'الثانية', 3: 'الثالثة', 4: 'الرابعة', 5: 'الخامسة', 6: 'السادسة', 7: 'السابعة' };

/* ---------------------------------------------------------------- أدوات */
var ICONS = {
  inst: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M5 21V8l7-4 7 4v13"/><path d="M9.5 21v-6h5v6"/></svg>',
  fac: '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18"/><path d="M4 9l8-4 8 4"/><path d="M6.5 21V10"/><path d="M10.2 21V10"/><path d="M13.8 21V10"/><path d="M17.5 21V10"/></svg>',
  crs: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h6"/><path d="M9 17h4"/></svg>'
};
function icon(kind) { return '<span class="ic">' + (ICONS[kind] || '') + '</span>'; }

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
var AR_MAP = { 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ٱ': 'ا', 'ى': 'ي', 'ة': 'ه', 'ؤ': 'و', 'ئ': 'ي', 'ک': 'ك', 'گ': 'ك' };
function norm(s) {
  if (!s) return '';
  s = String(s).replace(/[\u064B-\u0652\u0670\u0640]/g, '');
  var out = '';
  for (var i = 0; i < s.length; i++) { var ch = s[i]; out += (AR_MAP[ch] || ch); }
  return out.toLowerCase().replace(/[^\w\u0600-\u06FF ]+/g, ' ').replace(/\s+/g, ' ').trim();
}
function toks(s) { var n = norm(s).split(' '); return n.filter(function (t) { return t; }); }
function lev(a, b) {
  if (a === b) return 0;
  var la = a.length, lb = b.length;
  if (!la) return lb; if (!lb) return la;
  var prev = [], cur = [], i, j;
  for (j = 0; j <= lb; j++) prev[j] = j;
  for (i = 1; i <= la; i++) {
    cur = [i];
    for (j = 1; j <= lb; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[lb];
}
function levelLabel(n, pref) {
  if (n === 0) return pref === 'المستوى' ? 'المستوى الصفري' : 'الفرقة الإعدادية';
  return (pref === 'المستوى' ? 'المستوى ' : 'الفرقة ') + (AR_ORD[n] || n);
}
function semName(s) { return s === 1 ? 'الفصل الأول' : s === 2 ? 'الفصل الثاني' : 'الفصل غير محدد في المصدر'; }
function typeLabel(t) { return TYPE_SHORT[t] || t; }
function el(id) { return document.getElementById(id); }
function toast(msg) {
  var t = el('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast._h); toast._h = setTimeout(function () { t.classList.remove('on'); }, 2600);
}

/* ---------------------------------------------------------------- تحميل البيانات */
function loadIndex() {
  return fetch('data/index.min.json', { cache: 'default' })
    .then(function (r) { if (!r.ok) throw new Error('index ' + r.status); return r.json(); })
    .then(function (j) { S.idx = j; buildItems(); return j; });
}
function loadDetail(iid) {
  if (S.det.has(iid)) return Promise.resolve(S.det.get(iid));
  return fetch('data/u/' + iid + '.json')
    .then(function (r) { if (!r.ok) throw new Error('detail ' + r.status); return r.json(); })
    .then(function (j) { S.det.set(iid, j); return j; })
    .catch(function (e) {
      if (navigator.onLine === false) { toast('الملف ده مش متخزن على الجهاز. وصّل النت مرة وافتحه.'); return null; }
      toast('تعذّر تحميل بيانات المؤسسة.'); return null;
    });
}

/* ---------------------------------------------------------------- فهرس البحث */
function buildItems() {
  var items = [];
  var I = S.idx.i, F = S.idx.f, C = S.idx.c;
  I.forEach(function (r, i) {
    var tn = toks(r[1] + ' ' + (r[4] || '').replace(/\|/g, ' '));
    items.push({ k: 0, i: i, name: r[1], extra: typeLabel(r[2]), hay: norm(r[1] + ' ' + (r[4] || '').replace(/\|/g, ' ')), t: tn, nn: tn.map(stripAl).join(' '), n: r[6] + r[7] });
  });
  F.forEach(function (r, j) {
    var tnf = toks(r[2] + ' ' + I[r[0]][1]);
    items.push({ k: 1, i: r[0], fi: j, name: r[2], extra: I[r[0]][1], hay: norm(r[2] + ' ' + I[r[0]][1]), t: tnf, nn: toks(r[2]).map(stripAl).join(' '), n: r[5] + r[6], st: r[4] });
  });
  C.forEach(function (r) {
    items.push({ k: 2, i: r[1], fi: r[2], lvl: r[3], name: r[0], code: r[5], v: r[4], hay: norm(r[0] + ' ' + (r[5] || '')), t: toks(r[0] + ' ' + (r[5] || '')), n: r[4] });
  });
  S.items = items;
}

function stripAl(t) { return (t.length >= 4 && t.indexOf('ال') === 0) ? t.slice(2) : t; }

function scoreItem(it, qn, qt) {
  if (!it.hay) return 0;
  if (it.hay === qn) return 1000;
  var exact = 0, prefix = 0, fuzzy = 0;
  for (var i = 0; i < qt.length; i++) {
    var qs = stripAl(qt[i]);
    var found = 0;
    for (var j = 0; j < it.t.length; j++) {
      var ts = stripAl(it.t[j]);
      if (ts === qs) { found = 3; break; }
      if (ts.indexOf(qs) === 0 && found < 2) found = 2;
      else if (found < 1 && qs[0] === ts[0]) {
        var lim = qs.length <= 4 ? 1 : 2;
        if (lev(qs, ts) <= lim) found = 1;
      }
    }
    if (!found) return 0;
    if (found === 3) exact++; else if (found === 2) prefix++; else fuzzy++;
  }
  var sc = exact === qt.length ? 900 : (prefix ? 700 : 450);
  // اسم الكلية/الجامعة نفسه = الاستعلام → أولوية
  var qsAll = qt.map(stripAl).join(' ');
  if (it.k === 1 && it.nn === 'كليه ' + qsAll) sc += 40;
  if (it.k === 0 && (it.nn === 'جامعه ' + qsAll || it.nn === 'معهد ' + qsAll)) sc += 40;
  return sc;
}

function search(qraw) {
  var qn = norm(qraw);
  var out = { inst: [], fac: [], crs: [] };
  if (!qn) return out;
  var qt = qn.split(' ').filter(function (t) { return t; });
  var scored = [];
  for (var i = 0; i < S.items.length; i++) {
    var it = S.items[i];
    if (S.type && it.k !== 2) {
      var inst = S.idx.i[it.i];
      if (inst[2] !== S.type) continue;
    }
    var sc = scoreItem(it, qn, qt);
    if (sc > 0) scored.push([sc, it]);
  }
  scored.sort(function (a, b) {
    if (b[0] !== a[0]) return b[0] - a[0];
    if (a[1].k !== b[1].k) return a[1].k - b[1].k;
    if ((b[1].n || 0) !== (a[1].n || 0)) return (b[1].n || 0) - (a[1].n || 0);
    if (a[1].t.length !== b[1].t.length) return a[1].t.length - b[1].t.length;
    return a[1].name.length - b[1].name.length;
  });
  scored.forEach(function (p) {
    var it = p[1];
    if (it.k === 0 && out.inst.length < 8) out.inst.push(it);
    else if (it.k === 1 && out.fac.length < 14) out.fac.push(it);
    else if (it.k === 2 && out.crs.length < 14) out.crs.push(it);
  });
  return out;
}

/* ---------------------------------------------------------------- عرض: الرئيسية */
function renderChips() {
  if (!S.idx) return;
  var types = [];
  S.idx.i.forEach(function (r) { if (types.indexOf(r[2]) < 0) types.push(r[2]); });
  types.sort(function (a, b) {
    var ia = TYPE_ORDER.indexOf(a), ib = TYPE_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  var html = '<button class="chip" data-type="" aria-pressed="' + (S.type === '' ? 'true' : 'false') + '">الكل</button>';
  types.forEach(function (t) {
    html += '<button class="chip" data-type="' + esc(t) + '" aria-pressed="' + (S.type === t ? 'true' : 'false') + '">' + esc(typeLabel(t)) + '</button>';
  });
  el('chips').innerHTML = html;
}

function facStatus(f) {
  if (f[4] === 1) return '<span class="bd ok">' + f[5] + ' مادة مؤكدة</span>';
  if (f[4] === 2) return '<span class="bd ref">مرجعي بس</span>';
  if (f[4] === 4 || f[4] === 3) return '<span class="bd none">البرامج معروفة</span>';
  return '<span class="bd none">المواد قيد الإضافة</span>';
}

function rowInstitution(r) {
  var n = r[6] + r[7];
  var badge = r[6] ? '<span class="bd ok">' + r[6] + ' مؤكد</span>'
    : (r[7] ? '<span class="bd ref">مرجعي بس</span>'
      : (r[5] ? '<span class="bd none">المواد قيد الإضافة</span>' : '<span class="bd none">الكليات قيد الإضافة</span>'));
  var detail = r[5] ? (r[5] + ' كلية') : (r[10] ? (r[10] + ' برنامج') : '');
  return '<a class="row" href="#/u/' + r[0] + '">' + icon('inst') +
    '<span class="main"><span class="t">' + esc(r[1]) + '</span><span class="s">' + esc(typeLabel(r[2])) +
    ' · ' + esc(instGov(r)) + (detail ? ' · ' + detail : '') + ' · ' + (n ? (r[6] + ' مؤكد / ' + r[7] + ' مرجعي') : 'المواد قيد الإضافة') +
    '</span></span>' + badge + '<span class="go">›</span></a>';
}

function rowFaculty(it) {
  var I = S.idx.i[it.i];
  var f = S.idx.f[it.fi];
  return '<a class="row" href="#/u/' + I[0] + '/f/' + f[1] + '">' + icon('fac') +
    '<span class="main"><span class="t">' + esc(it.name) + '</span><span class="s">' + esc(I[1]) + ' · ' +
    (f[5] + f[6] ? (f[5] + ' مؤكد / ' + f[6] + ' مرجعي') : 'لسه بنجمع المواد') +
    '</span></span>' + facStatus(f) + '</a>';
}

function rowCourse(it) {
  var I = S.idx.i[it.i];
  var f = S.idx.f[it.fi];
  var b = it.v ? '<span class="bd ok">مؤكد 2026/2027</span>' : '<span class="bd ref">مرجعي</span>';
  return '<a class="row" href="#/u/' + I[0] + '/f/' + f[1] + '/l/' + it.lvl + '">' + icon('crs') +
    '<span class="main"><span class="t">' + esc(it.name) + (it.code ? ' <span class="code">' + esc(it.code) + '</span>' : '') +
    '</span><span class="s">' + esc(I[1]) + ' · ' + esc(f[2]) + ' · ' + esc(levelLabel(it.lvl, 'الفرقة')) +
    '</span></span>' + b + '</a>';
}

function renderResults() {
  var box = el('results');
  if (!S.q.trim()) { box.innerHTML = ''; renderBrowse(); return; }
  var res = search(S.q);
  var total = res.inst.length + res.fac.length + res.crs.length;
  if (!total) {
    box.innerHTML = '<div class="card"><div class="emptybox"><b>مفيش نتائج لـ «' + esc(S.q) + '»</b>' +
      '<p>جرّب اسم الجامعة أو الكلية لوحده، أو اكتب جزء من الاسم.</p>' +
      '<p class="tiny">مثال: «هندسة»، «طب أسنان»، «تجارة المنصورة».</p></div></div>';
    el('browse').innerHTML = '';
    return;
  }
  var html = '';
  if (res.inst.length) {
    html += '<div class="grp"><div class="grp-h"><b>جامعات ومؤسسات</b><span class="n">' + res.inst.length + '</span></div>' +
      res.inst.map(function (it) { return rowInstitution(S.idx.i[it.i]); }).join('') + '</div>';
  }
  if (res.fac.length) {
    html += '<div class="grp"><div class="grp-h"><b>كليات</b><span class="n">' + res.fac.length + '</span></div>' +
      res.fac.map(rowFaculty).join('') + '</div>';
  }
  if (res.crs.length) {
    html += '<div class="grp"><div class="grp-h"><b>مواد</b><span class="n">' + res.crs.length + '</span></div>' +
      res.crs.map(rowCourse).join('') + '</div>';
  }
  box.innerHTML = html;
  el('browse').innerHTML = '';
}

function renderBrowse() {
  var box = el('browse');
  var withData = [], rest = [];
  S.idx.i.forEach(function (r) {
    if (S.type && r[2] !== S.type) return;
    (r[8] ? withData : rest).push(r);
  });
  withData.sort(function (a, b) { return (b[6] - a[6]) || (b[7] - a[7]); });
  rest.sort(function (a, b) { return a[1].localeCompare(b[1], 'ar'); });
  var html = '';
  if (withData.length) {
    html += '<div class="grp"><div class="grp-h"><b>مؤسسات عندنا موادها</b><span class="n">' + withData.length + '</span></div>' +
      withData.map(rowInstitution).join('') + '</div>';
  }
  var show = rest.slice(0, S.more);
  html += '<div class="grp"><div class="grp-h"><b>كل المؤسسات</b><span class="n">' + rest.length + '</span></div>' +
    (show.length ? show.map(rowInstitution).join('') : '<p class="hint">اضغط «عرض الكل» تشوف القائمة كاملة.</p>') + '</div>';
  if (rest.length > show.length) {
    html += '<div style="text-align:center;margin:10px 0 18px"><button class="btn ghost" id="more">عرض الكل (' + rest.length + ')</button></div>';
  }
  box.innerHTML = html;
}

function renderStats() {
  var st = S.idx.stats;
  var total = S.idx.i.length, facs = S.idx.f.length;
  var qn = S.qbi ? qbTotal() : 0;
  el('stats').innerHTML = '<div class="card"><h3 style="margin-top:0">اللي عندنا دلوقتي</h3>' +
    '<div class="stats">' +
    '<div class="stat"><b>' + total + '</b><span>مؤسسة</span></div>' +
    '<div class="stat"><b>' + facs + '</b><span>كلية ومجال</span></div>' +
    '<div class="stat"><b>' + (st.verified + st.reference) + '</b><span>مادة (صف مقرر)</span></div>' +
    '<div class="stat"><b>' + (qn || '—') + '</b><span>سؤال في بنك الأسئلة</span></div>' +
    '</div>' +
    '<p class="hint">الأسماء من أدلة رسمية، والمواد بس من جداول أو لوائح منشورة. ' +
    'أي كلية مش عليها مواد معناها إنها قيد الإضافة، مش إنها من غير مواد. عدد المواد = صفوف المقررات عبر الكليات والفرق.</p>' +
    '<p style="margin:12px 0 0;display:flex;gap:8px;flex-wrap:wrap">' +
    '<a class="btn ghost small" href="#/all">كل الجامعات والمعاهد (' + total + ')</a>' +
    '<a class="btn ghost small" href="#/about">عن البيانات والمصادر</a></p></div>';
}

/* ---------------------------------------------------------------- صفحة مؤسسة */
var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
function arDate(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return iso || '';
  return Number(m[3]) + ' ' + AR_MONTHS[Number(m[2]) - 1] + ' ' + m[1];
}
function hostOf(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; }
}
function srcLabel(s) {
  var h = hostOf(s[0] || '');
  var kind = s[1] || 'مصدر';
  return h ? (h + ' · ' + kind) : kind;
}
function srcLink(s) {
  if (!s || !s[0]) return '';
  return '<a class="src" href="' + esc(s[0]) + '" target="_blank" rel="noopener">المصدر ↗</a>';
}

function pageInstitution(iid) {
  var r = S.idx.i.filter(function (x) { return x[0] === iid; })[0];
  if (!r) return pageMissing();
  var srcs = (r[9] || []).map(function (k) { return S.idx.src[k]; });
  var head = '<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <span>' + esc(r[1]) + '</span></div>' +
    '<div class="card"><div class="page-h"><div><h1>' + esc(r[1]) + '</h1>' +
    '<div class="meta-line"><span class="bd type">' + esc(typeLabel(r[2])) + '</span> · ' + esc(instGov(r)) + ' · ' +
    (r[3] ? '<a href="' + esc(r[3]) + '" target="_blank" rel="noopener" class="tiny">الموقع الرسمي ↗</a>' : '') +
    '</div></div></div>';

  if (!r[5]) {
    var isInst = r[2].indexOf('معهد') === 0;
    if (r[10]) {
      var shell = head + '<div class="meta-line" style="margin-top:12px">' + r[10] + ' برنامج · أسماء المواد لسه متحققتش</div></div>' +
        '<div class="card"><h2>البرامج</h2><div id="instBody"><p class="hint">بنحمّل البرامج…</p></div></div>';
      showPage(shell);
      loadDetail(iid).then(function (doc) {
        var body = el('instBody');
        if (!body) return;
        if (!doc) { body.innerHTML = '<p class="hint">تعذّر تحميل البيانات.</p>'; return; }
        var html = '';
        (doc.ip || []).forEach(function (p) {
          var srcl = (p.src || []).map(function (k) { return doc.src[k]; }).filter(Boolean);
          html += '<div class="fac-item empty"><span class="grow"><span class="nm">' + esc(p.n) + '</span>' +
            '<span class="sub2">' + esc(p.d || 'برنامج') + (p.y ? ' · الدراسة ' + p.y + ' سنوات' : '') +
            ' · أسماء المواد لسه</span></span>' +
            (srcl.length ? '<a class="src" href="' + esc(srcl[0][0]) + '" target="_blank" rel="noopener">المصدر ↗</a>' : '') +
            '</div>';
        });
        html += '<p class="hint">البرنامج والمدة من دليل التنسيق الرسمي، لكن أسماء المقررات محتاجة جدول أو لائحة من المعهد.</p>';
        body.innerHTML = html;
      });
      return;
    }
    head += '<div class="emptybox" style="margin-top:14px"><b>' + (isInst ? 'البرامج قيد الإضافة' : 'الكليات قيد الإضافة') + '</b>' +
      '<p>المؤسسة مسجّلة في الدليل الرسمي، لكن ' + (isInst ? 'برامجها' : 'قائمة كلياتها وبرامجها') + ' لسه متحققتش في النسخة دي.</p>' +
      '<p class="tiny">لو عندك الدليل الرسمي، ابعتلنا لينكه ونضيفه.</p></div>' +
      '<p style="margin:12px 0 0">' + srcs.map(function (s) { return '<a class="btn ghost small" href="' + esc(s[0]) + '" target="_blank" rel="noopener">' + esc(s[1] || 'المصدر') + ' ↗</a> '; }).join('') + '</p>';
    showPage(head + '</div>');
    return;
  }

  var facs = S.idx.f.filter(function (f) { return f[0] === S.idx.i.indexOf(r); });
  var withData = facs.filter(function (f) { return f[4] === 1 || f[4] === 2; });
  var empty = facs.filter(function (f) { return f[4] !== 1 && f[4] !== 2; });

  head += '<div class="meta-line" style="margin-top:12px">' + facs.length + ' كلية · ' +
    (r[6] + r[7] ? (r[6] + ' مادة مؤكدة و' + r[7] + ' مرجعية') : 'مفيش مواد متحققة بعد') + '</div></div>';

  var html = head;
  if (withData.length) {
    html += '<div class="card"><h2>كليات عندنا موادها</h2>' + withData.map(function (f) {
      return '<a class="fac-item" href="#/u/' + r[0] + '/f/' + f[1] + '"><span class="grow"><span class="nm">' + esc(f[2]) + '</span>' +
        '<span class="sub2">' + (f[5] + f[6]) + ' صف مقرر · ' + f[8] + ' فرقة</span></span>' + facStatus(f) + '</a>';
    }).join('') + '</div>';
  }
  if (empty.length) {
    html += '<div class="card"><h2>كليات موادها قيد الإضافة</h2>' + empty.map(function (f) {
      return '<a class="fac-item empty" href="#/u/' + r[0] + '/f/' + f[1] + '"><span class="grow"><span class="nm">' + esc(f[2]) + '</span>' +
        '<span class="sub2">' + (f[3] ? 'مدة الدراسة: ' + f[3] + ' سنة' : 'الأسماء متحققة من الدليل') + '</span></span>' +
        '<span class="go">›</span></a>';
    }).join('') + '</div>';
  }
  if (srcs.length) {
    html += '<div class="card"><h3 style="margin-top:0">مصادر الكليات</h3><p class="hint" style="margin:0">' +
      srcs.map(function (s) { return '<a href="' + esc(s[0]) + '" target="_blank" rel="noopener">' + esc(srcLabel(s)) + ' ↗</a>'; }).join('<br>') +
      '</p></div>';
  }
  showPage(html);
}

/* ---------------------------------------------------------------- صفحة كلية */
function pageFaculty(iid, fid) {
  var r = S.idx.i.filter(function (x) { return x[0] === iid; })[0];
  if (!r) return pageMissing();
  var fr = S.idx.f.filter(function (x) { return x[0] === S.idx.i.indexOf(r) && x[1] === fid; })[0];
  if (!fr) return pageMissing();

  var shell = '<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <a href="#/u/' + r[0] + '">' + esc(r[1]) +
    '</a> <span>›</span> <span>' + esc(fr[2]) + '</span></div>' +
    '<div class="card"><h1 style="text-align:start">' + esc(fr[2]) + '</h1>' +
    '<div class="meta-line">' + esc(r[1]) + (fr[3] ? ' · الدراسة ' + fr[3] + ' سنوات' : '') + '</div>' +
    '<div id="facBody" style="margin-top:14px"><p class="hint">بنحمّل بيانات الكلية…</p></div></div>';
  showPage(shell);

  loadDetail(iid).then(function (doc) {
    var body = el('facBody');
    if (!body) return;
    if (!doc) { body.innerHTML = '<p class="hint">تعذّر تحميل البيانات. جرّب تاني.</p>'; return; }
    var fac = (doc.f || []).filter(function (f) { return f.id === fid; })[0];
    if (!fac) { body.innerHTML = '<p class="hint">الكلية دي مش في ملف البيانات.</p>'; return; }
    body.innerHTML = facultyBody(doc, fac, iid);
  });
}

function facultyBody(doc, fac, iid) {
  var html = '';
  var levels = fac.l || [];
  var hasRows = levels.some(function (l) { return l.c && l.c.length; });
  var srcs = (fac.src || []).map(function (k) { return doc.src[k]; }).filter(Boolean);

  if (!hasRows) {
    html += '<div class="emptybox"><b>المواد قيد الإضافة</b>' +
      '<p>عندنا اسم الكلية من الدليل الرسمي' + (fac.p && fac.p.length ? '، وعندنا أسماء البرامج/الشعب بس من غير أسماء مواد' : '، لكن مفيش جدول أو لائحة منشورة اتوثقت للسنة دي') + '.</p>' +
      (fac.gap ? '<p class="tiny">' + esc(fac.gap) + '</p>' : '') + '</div>';
  }

  if (fac.p && fac.p.length) {
    html += '<h3>البرامج والشعب</h3><div class="chips" style="flex-wrap:wrap;overflow:visible;padding-top:0">' +
      fac.p.map(function (p) {
        var b = p.v ? '<span class="bd ok">2026/2027</span>' : '<span class="bd ref">مرجعي</span>';
        return '<span class="chip" style="white-space:normal;text-align:start;max-width:100%">' + esc(p.n) + ' ' + b + '</span>';
      }).join('') + '</div>';
    var scopes = fac.p.filter(function (p) { return p.sc; });
    if (scopes.length) {
      html += '<div class="legend" style="margin-top:10px">' + scopes.map(function (p) {
        return '<div><span class="bd type">نطاق</span><span><b style="color:var(--tx)">' + esc(p.n) + '</b>: ' + esc(p.sc) + '</span></div>';
      }).join('') + '</div>';
    }
  }

  if (hasRows) {
    html += '<h3>الفرق</h3>';
    levels.forEach(function (l) {
      var ver = l.c.filter(function (c) { return c[3]; }).length;
      var ref = l.c.length - ver;
      html += '<a class="lvl" href="#/u/' + iid + '/f/' + fac.id + '/l/' + l.n + '"><span class="nm">' + esc(l.lb) + '</span>' +
        '<span class="cnt">' + l.c.length + ' مادة' + (ver ? ' · ' + ver + ' مؤكد' : '') + (ref ? ' · ' + ref + ' مرجعي' : '') + ' ›</span></a>';
    });
    html += '<div class="legend" style="margin-top:14px">' +
      '<div><span class="bd ok">مؤكد 2026/2027</span><span>الصف من جدول أو لائحة للعام الدراسي الحالي.</span></div>' +
      '<div><span class="bd ref">مرجعي</span><span>الصف من لائحة أقدم أو غير مؤرخة. بنعرضه للمساعدة بس مش بنأكده للسنة دي، ولينك المصدر جنبه.</span></div>' +
      '</div>';
  }

  if (srcs.length) {
    html += '<h3>المصادر</h3><p class="hint" style="margin:0">' + srcs.map(function (s) {
      return '<a href="' + esc(s[0]) + '" target="_blank" rel="noopener">' + esc(srcLabel(s)) + (s[2] ? ' · ' + esc(s[2]) : '') + ' ↗</a>';
    }).join('<br>') + '</p>';
  }
  return html;
}

/* ---------------------------------------------------------------- صفحة فرقة */
function pageLevel(iid, fid, lvn) {
  var r = S.idx.i.filter(function (x) { return x[0] === iid; })[0];
  if (!r) return pageMissing();
  var fr = S.idx.f.filter(function (x) { return x[0] === S.idx.i.indexOf(r) && x[1] === fid; })[0];
  if (!fr) return pageMissing();
  showPage('<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <a href="#/u/' + r[0] + '">' + esc(r[1]) +
    '</a> <span>›</span> <a href="#/u/' + r[0] + '/f/' + fr[1] + '">' + esc(fr[2]) + '</a> <span>›</span> <span>الفرقة</span></div>' +
    '<div class="card"><p class="hint">بنحمّل المواد…</p></div>');

  loadDetail(iid).then(function (doc) {
    if (!doc) return;
    var fac = (doc.f || []).filter(function (f) { return f.id === fid; })[0];
    if (!fac) return pageMissing();
    var lv = (fac.l || []).filter(function (l) { return String(l.n) === String(lvn); })[0];
    if (!lv) return pageMissing();

    var pref = lv.lb.indexOf('المستوى') === 0 ? 'المستوى' : 'الفرقة';
    var groups = { 1: [], 2: [], 0: [] };
    lv.c.forEach(function (c) { (groups[c[2]] || groups[0]).push(c); });
    var ver = lv.c.filter(function (c) { return c[3]; }).length;
    var ref = lv.c.length - ver;

    var html = '<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <a href="#/u/' + r[0] + '">' + esc(r[1]) +
      '</a> <span>›</span> <a href="#/u/' + r[0] + '/f/' + fac.id + '">' + esc(fac.n) + '</a> <span>›</span> <span>' + esc(lv.lb) + '</span></div>' +
      '<div class="card"><h1 style="text-align:start;font-size:21px">' + esc(lv.lb) + ' — ' + esc(fac.n) + '</h1>' +
      '<div class="meta-line">' + esc(r[1]) + ' · ' + lv.c.length + ' مادة' +
      (ver ? ' · <span class="bd ok">' + ver + ' مؤكد</span>' : '') +
      (ref ? ' · <span class="bd ref">' + ref + ' مرجعي</span>' : '') + '</div></div>';

    [1, 2, 0].forEach(function (s) {
      var list = groups[s];
      if (!list || !list.length) return;
      html += '<div class="card"><h2>' + semName(s) + '</h2>';
      list.forEach(function (c) {
        var srcs = (c[4] || []).map(function (k) { return doc.src[k]; }).filter(Boolean);
        var prog = fac.p && fac.p[c[5]] ? fac.p[c[5]].n : '';
        var qb = qbForCourse(c[0], fac.n);
        html += '<div class="crs v' + (c[3] ? '1' : '0') + '"><div class="body">' +
          '<span class="nm">' + esc(c[0]) + '</span>' +
          '<div class="line2">' +
          (c[1] ? '<span class="code">' + esc(c[1]) + '</span>' : '') +
          '<span class="bd ' + (c[3] ? 'ok">مؤكد 2026/2027' : 'ref">مرجعي — مش مؤكد للسنة دي') + '</span>' +
          (prog ? '<span>' + esc(prog) + '</span>' : '') +
          (qb ? qbPill(qb) : '') +
          (srcs.length ? '<a class="src" href="' + esc(srcs[0][0]) + '" target="_blank" rel="noopener">المصدر ↗</a>' : '') +
          '</div>' +
          (c[6] ? '<div class="note">' + esc(c[6]) + '</div>' : '') +
          '</div></div>';
      });
      html += '</div>';
    });

    html += '<div class="card"><h3 style="margin-top:0">قبل ما تعتمد على القائمة</h3>' +
      '<div class="legend">' +
      '<div><span class="bd ok">مؤكد</span><span>صف من جدول أو لائحة مطبوعة للعام 2026/2027.</span></div>' +
      '<div><span class="bd ref">مرجعي</span><span>صف من لائحة أقدم أو غير مؤرخة. ممكن يكون اتغيّر، فاسأل شؤون الطلاب قبل ما تعتمد عليه.</span></div>' +
      '</div>' +
      '<p class="hint">الجدول الدراسي يثبت إن المادة بتتدرس في فصل معين، ومش بيثبت مفرداتها. القايمة دي مش بديل عن اللائحة الرسمية.</p></div>';
    showPage(html);
  });
}

/* ---------------------------------------------------------------- بنك الأسئلة
   ملفات questions/index.json و questions/<id>.json بتتحمّل بالطلب (lazy)،
   وبتتخزن في الـ service worker بعد أول فتحة فتشتغل أوفلاين.
   الأسئلة والإجابات والشرح زي ما هي في الملفات المصدر: مفيش سؤال مكتوب يدوي. */
var QDIFF = { e: 'سهل', m: 'متوسط', h: 'صعب' };
var QLETTER = ['أ', 'ب', 'ج', 'د'];

function loadQBIndex() {
  if (S.qbi) return Promise.resolve(S.qbi);
  if (S.qbiP) return S.qbiP;
  S.qbiP = fetch('questions/index.json')
    .then(function (r) { if (!r.ok) throw new Error('qb ' + r.status); return r.json(); })
    .then(function (j) { S.qbi = j; return j; })
    .catch(function () { S.qbiP = null; return null; });
  return S.qbiP;
}
function loadQBSubject(sid) {
  if (S.qbs.has(sid)) return Promise.resolve(S.qbs.get(sid));
  return fetch('questions/' + encodeURIComponent(sid) + '.json')
    .then(function (r) { if (!r.ok) throw new Error('qbs ' + r.status); return r.json(); })
    .then(function (j) { S.qbs.set(sid, j); return j; })
    .catch(function () {
      if (navigator.onLine === false) toast('ملف أسئلة المادة ده مش متخزن على الجهاز. افتحه مرة والنت شغال.');
      else toast('تعذّر تحميل أسئلة المادة.');
      return null;
    });
}
function qbTotal() {
  if (!S.qbi) return 0;
  return S.qbi.s.reduce(function (a, s) { return a + s.c; }, 0);
}
function stripAlWords(n) {
  return n.split(' ').map(function (t) { return (t.length >= 4 && t.indexOf('ال') === 0) ? t.slice(2) : t; }).join(' ');
}
/* المواد اللي اسمها مصطلح علمي عام (تشريح/فسيولوجيا/كيمياء حيوية...) بتتربط بكليات
   الطب البشري والأسنان والصيدلة والعلاج الطبيعي والعلوم الصحية بس.
   نفس الاسم في بيطري/زراعة/علوم/تمريض = مفيش شارة، عشان الطالب ما يفتحش أسئلة مش بتاعته. */
var QB_GENERIC = ['anatomy', 'physiology', 'biochemistry', 'pharmaceutics',
  'microbiology', 'histology', 'pathology', 'pharmacology',
  'parasitology', 'forensic medicine and toxicology', 'community medicine'];
var QB_MED_FAC = ['كليه الطب', 'كليه الطب البشري', 'كليه الاسنان', 'كليه طب الاسنان',
  'كليه طب الفم والاسنان', 'كليه الصيدله', 'كليه العلاج الطبيعي', 'كليه تكنولوجيا العلوم الصحيه'];

function qbGeneric(name) { return QB_GENERIC.indexOf(norm(name)) >= 0; }
/* المادة ممكن يكون اسمها في الواجهة عربي والمصدر إنجليزي: القاعدة بتتطبق على الاتنين */
function qbIsGeneric(sub) { return qbGeneric(sub.n) || qbGeneric(sub.src_n || ''); }
function qbMedFaculty(facName) {
  var n = norm(facName || '');
  if (!n) return false;
  if (n.indexOf('بيطري') >= 0) return false;
  for (var i = 0; i < QB_MED_FAC.length; i++) {
    if (n === QB_MED_FAC[i] || n.indexOf(QB_MED_FAC[i] + ' ') === 0) return true;
  }
  return false;
}
function qbForCourse(name, facName) {
  if (!S.qbi) return null;
  var n = stripAlWords(norm(name));
  for (var i = 0; i < S.qbi.s.length; i++) {
    var sub = S.qbi.s[i];
    if (stripAlWords(norm(sub.n)) !== n) continue;
    if (qbIsGeneric(sub) && !qbMedFaculty(facName)) continue;
    return sub;
  }
  return null;
}
function qbCoursesFor(subject) {
  if (!S.idx) return [];
  var want = stripAlWords(norm(subject.n)), out = [];
  S.idx.c.forEach(function (c) {
    if (out.length >= 8) return;
    if (stripAlWords(norm(c[0])) !== want) return;
    if (qbIsGeneric(subject) && !qbMedFaculty((S.idx.f[c[2]] || [])[2])) return;
    out.push(c);
  });
  return out;
}
function qbPill(s) {
  return '<a class="qb-pill" href="#/q/' + esc(s.id) + '">أسئلة <b>' + s.c + '</b></a>';
}
function qbLinkLine(s) {
  return '<a class="btn small" href="#/q/' + esc(s.id) + '">ابدأ الأسئلة (' + s.c + ' سؤال)</a>';
}

/* ---------- فهرس بنك الأسئلة ---------- */
function pageQBank() {
  showPage('<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <span>بنك الأسئلة</span></div>' +
    '<div class="card"><p class="hint">بنحمّل فهرس الأسئلة…</p></div>');
  loadQBIndex().then(function (j) {
    if (!j) { pageMissing(); return; }
    var html = '<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <span>بنك الأسئلة</span></div>' +
      '<div class="card"><h1 style="text-align:start;font-size:22px">بنك الأسئلة</h1>' +
      '<div class="meta-line">' + j.s.length + ' مادة · ' + qbTotal() + ' سؤال اختيار من متعدد · آخر تحديث ' + esc(arDate(j.gen)) + '</div>' +
      '<p class="hint">' + esc(j.note || '') + '</p></div>' +
      '<div class="card"><h2>المواد</h2>' +
      j.s.map(function (s) {
        return '<a class="row" href="#/q/' + esc(s.id) + '">' + icon('crs') +
          '<span class="main"><span class="t">' + esc(s.n) + '</span>' +
          '<span class="s">' + s.c + ' سؤال · ' + s.chc + ' فصل · ' + QDIFF.e + ' ' + s.d.easy + ' / ' + QDIFF.m + ' ' + s.d.medium + ' / ' + QDIFF.h + ' ' + s.d.hard +
          (s.lang === 'en' ? ' · الأسئلة إنجليزي' : '') + '</span></span><span class="go">›</span></a>';
      }).join('') + '</div>' +
      '<div class="card"><h3 style="margin-top:0">قبل ما تعتمد على الأسئلة</h3>' +
      '<div class="legend">' +
      '<div><span class="bd type">تدريب</span><span>الأسئلة للتدريب والمراجعة، مش أسئلة امتحانات الكلية ولا نموذج رسمي.</span></div>' +
      '<div><span class="bd type">الشرح</span><span>كل سؤال جاي مع الإجابة الصحيحة وشرح قصير ليها من نفس الملف.</span></div>' +
      '</div></div>';
    showPage(html);
  });
}

/* ---------- صفحة مادة في بنك الأسئلة ---------- */
function pageQSubject(sid) {
  showPage('<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <a href="#/q">بنك الأسئلة</a> <span>›</span> <span>المادة</span></div>' +
    '<div class="card"><p class="hint">بنحمّل أسئلة المادة…</p></div>');
  loadQBIndex().then(function (j) {
    if (!j) { pageMissing(); return; }
    var meta = j.s.filter(function (s) { return s.id === sid; })[0];
    if (!meta) { pageMissing(); return; }
    loadQBSubject(sid).then(function (doc) {
      if (!doc) {
        showPage('<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <a href="#/q">بنك الأسئلة</a> <span>›</span> <span>' + esc(meta.n) + '</span></div>' +
          '<div class="card"><div class="emptybox"><b>ملف الأسئلة مش متاح دلوقتي</b>' +
          '<p>افتح الصفحة والنت شغال مرة واحدة، وبعدها الملف بيفضل على الجهاز.</p>' +
          '<p style="margin-top:12px"><a class="btn small" href="#/q">رجوع لبنك الأسئلة</a></p></div></div>');
        return;
      }
      var crumb = '<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <a href="#/q">بنك الأسئلة</a> <span>›</span> <span>' + esc(meta.n) + '</span></div>';
      var html = crumb +
        '<div class="card"><h1 style="text-align:start;font-size:22px">' + esc(meta.n) + '</h1>' +
        '<div class="meta-line">' + meta.c + ' سؤال · ' + meta.chc + ' فصل · آخر تحديث ' + esc(arDate(meta.up)) + '</div>' +
        (meta.src_n && meta.src_n !== meta.n ? '<div class="tiny" style="margin-top:4px">الاسم في الملف: ' + esc(meta.src_n) + '</div>' : '') +
        '<p class="hint" style="margin-bottom:12px">' + (meta.lang === 'en' ? 'أسئلة المادة بالإنجليزي زي ما هي في الملف. ' : '') +
        'الأسئلة تدريب على المادة، مش أسئلة امتحان الكلية.</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<a class="btn" href="#/q/' + esc(sid) + '/all">ابدأ كل الأسئلة</a>' +
        '<a class="btn ghost" href="#/q/' + esc(sid) + '/0">ابدأ من الفصل الأول</a>' +
        '</div></div>';

      if (doc.note) {
        html += '<div class="card" style="border-inline-start:4px solid #b8860b">' +
          '<h3 style="margin-top:0">ملاحظة على المادة</h3>' +
          '<p class="hint" style="margin:0">' + esc(doc.note) + '</p></div>';
      }

      var courses = qbCoursesFor(meta);
      if (courses.length) {
        html += '<div class="card"><h3 style="margin-top:0">نفس المادة في المناهج</h3>' +
          '<p class="hint" style="margin:0 0 8px">المواد دي في كتالوج المناهج بنفس اسم المادة، فتقدر تتنقّل بينها وبين الأسئلة.</p>' +
          courses.map(function (c) {
            var I = S.idx.i[c[1]], F = S.idx.f[c[2]];
            return '<a class="row" href="#/u/' + I[0] + '/f/' + F[1] + '/l/' + c[3] + '">' + icon('crs') +
              '<span class="main"><span class="t">' + esc(c[0]) + '</span><span class="s">' + esc(I[1]) + ' · ' + esc(F[2]) + ' · ' + esc(levelLabel(c[3], 'الفرقة')) +
              '</span></span><span class="go">›</span></a>';
          }).join('') + '</div>';
      }

      html += '<div class="card"><h2>الفصول</h2>';
      doc.ch.forEach(function (c, i) {
        html += '<a class="lvl" href="#/q/' + esc(sid) + '/' + i + '"><span class="nm">' + esc(c.n) + '</span>' +
          '<span class="cnt">' + c.q.length + ' سؤال ›</span></a>';
      });
      html += '<p class="qb-note">الفصول بترتيب الملف المصدر. تقدر تدرب على فصل واحد أو على كل الأسئلة.</p></div>';
      showPage(html);
    });
  });
}

/* ---------- التدريب ---------- */
function pageQPractice(sid, chKey) {
  showPage('<div class="card"><p class="hint">بنحمّل الأسئلة…</p></div>');
  loadQBIndex().then(function (j) {
    if (!j) { pageMissing(); return; }
    var meta = j.s.filter(function (s) { return s.id === sid; })[0];
    if (!meta) { pageMissing(); return; }
    loadQBSubject(sid).then(function (doc) {
      if (!doc) { pageQSubject(sid); return; }
      var all = String(chKey) === 'all';
      var chIdx = all ? -1 : Number(chKey);
      var list = [];
      if (all) {
        doc.ch.forEach(function (c) { c.q.forEach(function (q) { q._ch = c.n; list.push(q); }); });
      } else {
        var ch = doc.ch[chIdx];
        if (!ch) { pageQSubject(sid); return; }
        list = ch.q.slice();
      }
      if (!list.length) { pageQSubject(sid); return; }
      S.prac = { sid: sid, meta: meta, chName: all ? 'كل الفصول' : doc.ch[chIdx].n, chKey: String(chKey), list: list, i: 0, ans: {}, done: false };
      renderPractice();
    });
  });
}

function pracShell() {
  var p = S.prac;
  return '<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <a href="#/q">بنك الأسئلة</a> <span>›</span> ' +
    '<a href="#/q/' + esc(p.sid) + '">' + esc(p.meta.n) + '</a> <span>›</span> <span>' + esc(p.chName) + '</span></div>' +
    '<div class="card qb-top"><div class="qb-bar"><div class="qb-fill" id="qbFill"></div></div>' +
    '<div class="qb-meta"><span id="qbCount"></span><span id="qbScore"></span></div>' +
    '<div class="qb-ch" id="qbCh"></div></div>' +
    '<div id="prac"></div>';
}

function renderPractice() {
  var p = S.prac;
  if (!p) { pageQBank(); return; }
  if (!el('prac')) { showPage(pracShell()); }
  var q = p.list[p.i];
  var answered = p.ans[q.id];
  var correct = 0, done = 0;
  p.list.forEach(function (x) { var a = p.ans[x.id]; if (a != null) { done++; if (a === x.a) correct++; } });

  var fill = el('qbFill'), cnt = el('qbCount'), sc = el('qbScore');
  if (fill) fill.style.width = Math.round(((p.i + 1) / p.list.length) * 100) + '%';
  if (cnt) cnt.textContent = 'سؤال ' + (p.i + 1) + ' من ' + p.list.length;
  if (sc) sc.textContent = done ? ('صح ' + correct + ' من ' + done) : 'لسه مابدأتش';
  var chEl = el('qbCh');
  if (chEl) {
    if (p.chKey === 'all') { chEl.textContent = q._ch || ''; chEl.hidden = false; }
    else { chEl.textContent = ''; chEl.hidden = true; }
  }

  var html = '<div class="card qb-q">' +
    '<div class="qb-topic">' + esc(q.t || '') + ' · <span class="bd ' + (q.d === 'e' ? 'ok' : q.d === 'm' ? 'type' : 'ref') + '">' + esc(QDIFF[q.d] || '') + '</span></div>' +
    '<div class="qb-text" dir="auto">' + esc(q.q) + '</div><div class="qb-opts">';
  q.o.forEach(function (opt, k) {
    var cls = 'qb-opt';
    if (answered != null) {
      if (k === q.a) cls += ' ok';
      else if (k === answered) cls += ' no';
      else cls += ' dim';
    }
    html += '<button class="' + cls + '" data-k="' + k + '"' + (answered != null ? ' disabled' : '') + '>' +
      '<span class="k">' + QLETTER[k] + '</span><span class="tx" dir="auto">' + esc(opt) + '</span></button>';
  });
  html += '</div>';
  if (answered != null) {
    var ok = answered === q.a;
    html += '<div class="qb-exp"><b>' + (ok ? 'إجابة صحيحة' : 'الإجابة الصحيحة ' + QLETTER[q.a]) + '</b><br>' + esc(q.e) + '</div>';
  }
  html += '<div class="qb-nav">' +
    '<button class="btn ghost small" id="qbPrev"' + (p.i === 0 ? ' disabled' : '') + '>السابق</button>' +
    (p.i === p.list.length - 1
      ? '<button class="btn small" id="qbDone">خلصت — شوف النتيجة</button>'
      : '<button class="btn small" id="qbNext">التالي</button>') +
    '</div></div>';
  el('prac').innerHTML = html;
}

function pracAnswer(k) {
  var p = S.prac;
  if (!p) return;
  var q = p.list[p.i];
  if (p.ans[q.id] != null) return;
  p.ans[q.id] = k;
  renderPractice();
}

function pracResult() {
  var p = S.prac;
  if (!p) return;
  var correct = 0, done = 0;
  p.list.forEach(function (x) { var a = p.ans[x.id]; if (a != null) { done++; if (a === x.a) correct++; } });
  var pct = done ? Math.round((correct / done) * 100) : 0;
  var html = '<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <a href="#/q">بنك الأسئلة</a> <span>›</span> ' +
    '<a href="#/q/' + esc(p.sid) + '">' + esc(p.meta.n) + '</a> <span>›</span> <span>النتيجة</span></div>' +
    '<div class="card"><h1 style="text-align:start;font-size:21px">نتيجتك في ' + esc(p.chName) + '</h1>' +
    '<div class="qb-score">' + correct + ' / ' + done + '</div>' +
    '<div class="meta-line" style="text-align:center">' + pct + '% صح · ' + (done - correct) + ' غلط' +
    (done < p.list.length ? ' · فاضل ' + (p.list.length - done) + ' سؤال ما اتجاوبش' : '') + '</div>' +
    '<div class="qb-nav" style="margin-top:16px">' +
    '<a class="btn ghost small" href="#/q/' + esc(p.sid) + '">الفصول</a>' +
    '<button class="btn small" id="qbRestart">أعد من الأول</button></div>' +
    '<p class="qb-note">النتيجة دي على الأسئلة اللي جاوبتها في الجلسة دي بس، ومش تقدير رسمي.</p></div>';
  showPage(html);
}

function wireQBank() {
  el('s-page').addEventListener('click', function (e) {
    var opt = e.target.closest ? e.target.closest('.qb-opt') : null;
    if (opt) { pracAnswer(Number(opt.getAttribute('data-k'))); return; }
    if (e.target.id === 'qbNext') { S.prac.i = Math.min(S.prac.i + 1, S.prac.list.length - 1); renderPractice(); return; }
    if (e.target.id === 'qbPrev') { S.prac.i = Math.max(S.prac.i - 1, 0); renderPractice(); return; }
    if (e.target.id === 'qbDone') { pracResult(); return; }
    if (e.target.id === 'qbRestart') {
      S.prac.i = 0; S.prac.ans = {};
      showPage(pracShell());
      renderPractice();
      return;
    }
  });
}

function renderQBankCTA() {
  var box = el('qbank');
  if (!box || !S.qbi || !S.qbi.s.length) { if (box) box.innerHTML = ''; return; }
  box.innerHTML = '<div class="card qb-cta"><div class="page-h"><div><h3 style="margin:0">بنك الأسئلة</h3>' +
    '<p class="hint" style="margin:6px 0 0">' + qbTotal() + ' سؤال اختيار من متعدد في ' + S.qbi.s.length + ' مادة، مع الإجابة والشرح.</p></div></div>' +
    '<p style="margin:12px 0 0"><a class="btn small" href="#/q">افتح بنك الأسئلة</a></p></div>';
}

/* ---------------------------------------------------------------- فهرس كل المؤسسات
   صفحة واحدة لكل مؤسسات مصر: بحث + فلترة بالنوع + فلترة بالمحافظة.
   المحافظة جاية من ملف فهرس المؤسسات؛ اللي مش معروف بيتكتب «غير محددة» مش بيتخترع. */
var GOV_NONE = 'غير محددة';

function instGov(r) { return r[11] || GOV_NONE; }
function allState() { if (!S.all) S.all = { q: '', type: '', gov: '', more: 24 }; return S.all; }

function govList() {
  var seen = {}, out = [];
  S.idx.i.forEach(function (r) {
    var g = instGov(r);
    if (!seen[g]) { seen[g] = 1; out.push(g); }
  });
  out.sort(function (a, b) {
    if (a === GOV_NONE) return 1;
    if (b === GOV_NONE) return -1;
    return a.localeCompare(b, 'ar');
  });
  return out;
}

function matchAll(r, qt) {
  if (!qt.length) return true;
  var hay = norm(r[1] + ' ' + (r[4] || '').replace(/\|/g, ' '));
  for (var i = 0; i < qt.length; i++) {
    if (hay.indexOf(stripAl(qt[i])) < 0) return false;
  }
  return true;
}

function allRows() {
  var st = allState(), qt = toks(st.q);
  var rows = S.idx.i.filter(function (r) {
    if (st.type && r[2] !== st.type) return false;
    if (st.gov && instGov(r) !== st.gov) return false;
    return matchAll(r, qt);
  });
  rows.sort(function (a, b) {
    var da = (a[6] + a[7]) ? 1 : 0, db = (b[6] + b[7]) ? 1 : 0;
    if (da !== db) return db - da;
    if (db) return (b[6] + b[7]) - (a[6] + a[7]);
    return a[1].localeCompare(b[1], 'ar');
  });
  return rows;
}

function renderAllChips() {
  var st = allState();
  var types = [];
  S.idx.i.forEach(function (r) { if (types.indexOf(r[2]) < 0) types.push(r[2]); });
  types.sort(function (a, b) {
    var ia = TYPE_ORDER.indexOf(a), ib = TYPE_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  var html = '<button class="chip achip" data-type="" aria-pressed="' + (st.type === '' ? 'true' : 'false') + '">الكل</button>';
  types.forEach(function (t) {
    html += '<button class="chip achip" data-type="' + esc(t) + '" aria-pressed="' + (st.type === t ? 'true' : 'false') + '">' + esc(typeLabel(t)) + '</button>';
  });
  el('achips').innerHTML = html;
}

function renderGovSelect() {
  var st = allState(), box = el('agov');
  if (!box) return;
  var html = '<option value="">كل المحافظات</option>';
  govList().forEach(function (g) {
    html += '<option value="' + esc(g) + '"' + (st.gov === g ? ' selected' : '') + '>' + esc(g) + '</option>';
  });
  box.innerHTML = html;
  box.value = st.gov;
}

function renderAllList() {
  var st = allState(), box = el('alist');
  if (!box) return;
  var rows = allRows();
  var show = rows.slice(0, st.more);
  var cnt = el('acount');
  if (cnt) cnt.textContent = rows.length + ' مؤسسة';
  var html = '';
  if (!rows.length) {
    html = '<div class="card"><div class="emptybox"><b>مفيش مؤسسة بالفلتر ده</b>' +
      '<p>جرّب اسم أقصر، أو شيّل فلتر النوع أو المحافظة.</p></div></div>';
  } else {
    html = '<div class="grp"><div class="grp-h"><b>المؤسسات</b><span class="n">' + rows.length + '</span></div>' +
      show.map(rowInstitution).join('') + '</div>';
    if (rows.length > show.length) {
      html += '<div style="text-align:center;margin:10px 0 18px"><button class="btn ghost" id="amore">عرض الباقي (' + (rows.length - show.length) + ')</button></div>';
    }
  }
  box.innerHTML = html;
}

function pageAll() {
  var st = allState();
  showPage('<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <span>كل الجامعات والمعاهد</span></div>' +
    '<div class="card"><h1 style="text-align:start;font-size:22px">كل الجامعات والمعاهد</h1>' +
    '<div class="meta-line">' + S.idx.i.length + ' مؤسسة · ' + S.idx.f.length + ' كلية ومجال · ' +
    S.idx.stats.institutions_with_data + ' مؤسسة عندها مواد</div>' +
    '<div class="searchbox" style="margin-top:12px">' +
    '<input id="aq" type="search" inputmode="search" autocomplete="off" spellcheck="false" placeholder="ابحث باسم الجامعة أو المعهد…" aria-label="ابحث في كل المؤسسات" value="' + esc(st.q) + '">' +
    '</div>' +
    '<div id="achips" class="chips" role="group" aria-label="تصفية حسب النوع"></div>' +
    '<div class="filterrow"><select id="agov" aria-label="تصفية حسب المحافظة"></select></div>' +
    '<div class="tiny" id="acount"></div>' +
    '</div><div id="alist"></div>');
  renderAllChips();
  renderGovSelect();
  renderAllList();
}

function wireAll() {
  var box = el('s-page');
  var timer = null;
  box.addEventListener('input', function (e) {
    if (e.target.id !== 'aq') return;
    var st = allState();
    st.q = e.target.value; st.more = 24;
    clearTimeout(timer);
    timer = setTimeout(renderAllList, 90);
  });
  box.addEventListener('change', function (e) {
    if (e.target.id !== 'agov') return;
    allState().gov = e.target.value; allState().more = 24;
    renderAllList();
  });
  box.addEventListener('click', function (e) {
    var c = e.target.closest ? e.target.closest('.achip') : null;
    if (c) {
      allState().type = c.getAttribute('data-type') || '';
      allState().more = 24;
      renderAllChips();
      renderAllList();
      return;
    }
    if (e.target.id === 'amore') { allState().more += 48; renderAllList(); }
  });
}

/* ---------------------------------------------------------------- عن البيانات */
function pageAbout() {
  var st = S.idx.stats;
  var rows = S.idx.i.filter(function (r) { return r[8]; })
    .sort(function (a, b) { return (b[6] + b[7]) - (a[6] + a[7]); });
  var html = '<div class="crumb"><a href="#/">الرئيسية</a> <span>›</span> <span>عن البيانات</span></div>' +
    '<div class="card"><h1 style="text-align:start;font-size:22px">عن البيانات</h1>' +
    '<p class="sub" style="text-align:start">آخر مراجعة: ' + esc(arDate(S.idx.gen)) + ' · العام الدراسي ' + esc(S.idx.yr) + '</p>' +
    '<div class="stats">' +
    '<div class="stat"><b>' + S.idx.i.length + '</b><span>مؤسسة مسجّلة</span></div>' +
    '<div class="stat"><b>' + S.idx.f.length + '</b><span>كلية ومجال</span></div>' +
    '<div class="stat"><b>' + st.verified + '</b><span>صف مؤكد 2026/2027</span></div>' +
    '<div class="stat"><b>' + st.reference + '</b><span>صف مرجعي</span></div>' +
    '</div>' +
    '<p class="hint">' + esc(S.idx.rel || '') + '</p>' +
    '<h3>إيه اللي بنعرضه وإيه اللي لأ</h3>' +
    '<div class="legend">' +
    '<div><span class="bd ok">مؤكد</span><span>صف مقرر ظهر في جدول أو لائحة للعام 2026/2027، ومربوط بمصدره.</span></div>' +
    '<div><span class="bd ref">مرجعي</span><span>صف من لائحة أقدم أو غير مؤرخة. بنعرضه بعلامة واضحة ولينك المصدر، ومش بنقدّمه كأنه مؤكد.</span></div>' +
    '<div><span class="bd none">لسه بنجمع</span><span>مفيش دليل متحقق. ده مش معناه إن الكلية من غير مواد.</span></div>' +
    '</div>' +
    '<h3>قواعد ثابتة</h3>' +
    '<p class="hint" style="margin:0">مفيش مادة أو كلية مكتوبة بالتخمين: كل صف جاي من مصدر منشور ومذكور معاه. ' +
    'الجداول الدراسية بتثبت وجود المادة في فصل، مش مفرداتها. مفيش دمج بين مقررات بنفس الاسم في برامج أو لوائح مختلفة. ' +
    'صفوف كلية الحقوق جامعة القاهرة موقوفة لحد ما يتحقق القسم لكل صورة.</p>' +
    '<h3>المؤسسات اللي عندها صفوف مقرر</h3>' +
    '<table class="cov"><thead><tr><th>المؤسسة</th><th>كليات</th><th>مؤكد</th><th>مرجعي</th></tr></thead><tbody>' +
    rows.map(function (r) {
      return '<tr><td><a href="#/u/' + r[0] + '">' + esc(r[1]) + '</a></td><td class="n">' + r[5] + '</td><td class="n">' + r[6] + '</td><td class="n">' + r[7] + '</td></tr>';
    }).join('') + '</tbody></table>' +
    '<p class="hint">الباقي: أسماء المؤسسات والكليات متحققة من أدلة المجلس الأعلى للجامعات وبوابة التنسيق، والمواد لسه بتتجمع.</p>' +
    (S.qbi && S.qbi.s.length ? '<h3>بنك الأسئلة</h3><p class="hint" style="margin:0">' + qbTotal() + ' سؤال اختيار من متعدد في ' + S.qbi.s.length +
      ' مادة، كل سؤال مع الإجابة الصحيحة وشرحها. دي أسئلة تدريب، مش أسئلة امتحانات الكلية. ' +
      '<a href="#/q">افتح بنك الأسئلة</a></p>' : '') +
    '<p style="margin-top:14px"><a class="btn ghost small" href="#/">رجوع للبحث</a></p></div>';
  showPage(html);
}

function pageMissing() {
  showPage('<div class="card"><div class="emptybox"><b>الصفحة دي مش موجودة</b><p>يمكن اللينك قديم أو المؤسسة مش في الفهرس.</p>' +
    '<p style="margin-top:12px"><a class="btn small" href="#/">ابدأ من البحث</a></p></div></div>');
  return '';
}

function showPage(html) {
  el('s-home').classList.remove('on');
  el('s-page').classList.add('on');
  el('s-page').innerHTML = html;
  window.scrollTo(0, 0);
}

/* ---------------------------------------------------------------- المسار */
function route() {
  var h = location.hash.replace(/^#\/?/, '');
  var parts = h.split('/').filter(function (p) { return p; });
  if (!parts.length) {
    el('s-page').classList.remove('on');
    el('s-home').classList.add('on');
    return;
  }
  if (parts[0] === 'about') { pageAbout(); return; }
  if (parts[0] === 'all') { pageAll(); return; }
  if (parts[0] === 'q') {
    if (!parts[1]) { pageQBank(); return; }
    if (parts[2] != null) { pageQPractice(parts[1], parts[2]); return; }
    pageQSubject(parts[1]); return;
  }
  if (parts[0] === 's') {
    var q = decodeURIComponent(parts.slice(1).join('/'));
    S.q = q;
    el('s-page').classList.remove('on');
    el('s-home').classList.add('on');
    var box = el('q');
    if (box && box.value !== q) { box.value = q; el('qclear').hidden = !q; }
    renderResults();
    return;
  }
  if (parts[0] === 'u' && parts[1]) {
    if (parts[2] === 'f' && parts[3] && parts[4] === 'l' && parts[5] != null) pageLevel(parts[1], parts[3], parts[5]);
    else if (parts[2] === 'f' && parts[3]) pageFaculty(parts[1], parts[3]);
    else pageInstitution(parts[1]);
    return;
  }
  pageMissing();
}

/* ---------------------------------------------------------------- أحداث */
function wire() {
  var q = el('q'), timer = null;
  q.addEventListener('input', function () {
    S.q = q.value;
    el('qclear').hidden = !q.value;
    clearTimeout(timer);
    timer = setTimeout(renderResults, 90);
  });
  el('qclear').addEventListener('click', function () {
    q.value = ''; S.q = ''; el('qclear').hidden = true; q.focus(); renderResults();
  });
  el('chips').addEventListener('click', function (e) {
    var b = e.target.closest('.chip');
    if (!b) return;
    S.type = b.getAttribute('data-type') || '';
    S.more = 0;
    renderChips();
    renderResults();
  });
  el('browse').addEventListener('click', function (e) {
    if (e.target && e.target.id === 'more') { S.more = 9999; renderBrowse(); }
  });
  window.addEventListener('hashchange', function () {
    route();
    if (!location.hash || location.hash === '#/') { window.scrollTo(0, 0); }
  });
  wireQBank();
  wireAll();
  window.addEventListener('online', function () { toast('رجع النت.'); });
  window.addEventListener('offline', function () { toast('مفيش نت — التطبيق شغال من الملفات المتخزنة.'); });
}

/* ---------------------------------------------------------------- تثبيت + أوفلاين */
var deferredPrompt = null;
window.addEventListener('beforeinstallprompt', function (e) {
  e.preventDefault(); deferredPrompt = e; el('install').hidden = false;
});
function wireInstall() {
  var btn = el('install'), foot = document.querySelector('footer');
  var footSeen = false;
  function sync() {
    var bottom = (window.innerHeight + window.scrollY) >= (document.documentElement.scrollHeight - 160);
    btn.classList.toggle('away', footSeen || bottom);
  }
  if (foot && 'IntersectionObserver' in window) {
    // الزر بيلبس على الفوتر وعلى آخر كارت في القوايم الطويلة، فبيختفي في الحالتين
    new IntersectionObserver(function (rows) {
      rows.forEach(function (r) { footSeen = r.isIntersecting; sync(); });
    }, { rootMargin: '0px 0px -8px 0px', threshold: 0.05 }).observe(foot);
  }
  window.addEventListener('scroll', sync, { passive: true });
  window.addEventListener('resize', sync);
  el('install').addEventListener('click', function () {
    if (!deferredPrompt) { el('install').hidden = true; return; }
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then(function () { deferredPrompt = null; el('install').hidden = true; });
  });
}
function registerSW() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('sw.js').then(function (reg) {
    reg.addEventListener('updatefound', function () {
      var w = reg.installing;
      if (!w) return;
      w.addEventListener('statechange', function () {
        if (w.state === 'installed' && navigator.serviceWorker.controller) toast('فيه نسخة جديدة. اقفل وافتح التطبيق.');
      });
    });
  }).catch(function () { /* التطبيق بيفضل شغال من غير أوفلاين */ });
}

/* ---------------------------------------------------------------- بدء */
function boot() {
  wire();
  wireInstall();
  registerSW();
  loadQBIndex();
  loadIndex().then(function () {
    renderChips();
    renderStats();
    renderResults();
    route();
    loadQBIndex().then(function () { renderQBankCTA(); renderStats(); });
  }).catch(function () {
    el('results').innerHTML = '<div class="card"><div class="emptybox"><b>تعذّر تحميل البيانات</b>' +
      '<p>افتح الصفحة من لينك الموقع، أو جرّب تحديث الصفحة بعد ما تتأكد إن النت شغال.</p></div></div>';
  });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
