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
    '<div class="filterrow"><select id="agov" aria-label="تصفية حسب المحافظة"></select><span id="acount" class="tiny"></span></div>' +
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
