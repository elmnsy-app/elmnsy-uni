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
function qbForCourse(name) {
  if (!S.qbi) return null;
  var n = stripAlWords(norm(name));
  for (var i = 0; i < S.qbi.s.length; i++) {
    if (stripAlWords(norm(S.qbi.s[i].n)) === n) return S.qbi.s[i];
  }
  return null;
}
function qbCoursesFor(subject) {
  if (!S.idx) return [];
  var want = stripAlWords(norm(subject.n)), out = [];
  S.idx.c.forEach(function (c) {
    if (out.length >= 8) return;
    if (stripAlWords(norm(c[0])) === want) out.push(c);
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
        '<p class="hint" style="margin-bottom:12px">' + (meta.lang === 'en' ? 'أسئلة المادة بالإنجليزي زي ما هي في الملف. ' : '') +
        'الأسئلة تدريب على المادة، مش أسئلة امتحان الكلية.</p>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
        '<a class="btn" href="#/q/' + esc(sid) + '/all">ابدأ كل الأسئلة</a>' +
        '<a class="btn ghost" href="#/q/' + esc(sid) + '/0">ابدأ من الفصل الأول</a>' +
        '</div></div>';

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
        doc.ch.forEach(function (c) { c.q.forEach(function (q) { list.push(q); }); });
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
    '<div class="qb-meta"><span id="qbCount"></span><span id="qbScore"></span></div></div>' +
    '<div id="prac"></div>';
}

function renderPractice() {
  var p = S.prac;
  if (!p) { pageQBank(); return; }
  if (!el('prac')) { showPage(pracShell()); }
  var q = p.list[p.i];
  var answered = p.ans[q.id];
  var correct = 0, done = 0;
  p.list.forEach(function (x) { var a = p.ans[x.id]; if (a != null) { done++; if (a === x.q || a === x.a) correct++; } });

  var fill = el('qbFill'), cnt = el('qbCount'), sc = el('qbScore');
  if (fill) fill.style.width = Math.round(((p.i + 1) / p.list.length) * 100) + '%';
  if (cnt) cnt.textContent = 'سؤال ' + (p.i + 1) + ' من ' + p.list.length + ' · ' + p.chName;
  if (sc) sc.innerHTML = done ? ('صح ' + correct + ' من ' + done) : 'لسه مابدأتش';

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
