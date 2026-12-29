import { store } from './store.js';
import { pairOf, other, effect, balance, newestFirst, money } from './ledger.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const wide = matchMedia('(min-width:900px)');
let me = null, people = [], entries = null, stop = null, reason = '';

const person = id => people.find(p => p.id === id) || { id, name: '؟', color: '#566773' };
const others = () => people.filter(p => p.id !== me.id);
const day = t => new Date(t).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'long' });
const month = t => new Date(t).toLocaleDateString('ar-EG-u-nu-latn', { month: 'long', year: 'numeric' });
const face = p => `<span class="face show" style="--c:${esc(p.color)}" aria-hidden="true">${esc(p.name[0])}</span>`;
const tone = n => n > 0 ? 'plus' : n < 0 ? 'minus' : '';
const door = (p, open) => `<span class="frame ${open ? 'ajar' : ''}"><span class="leaf" style="--c:${esc(p.color)}"><span class="plate">${esc(p.name)}</span><span class="knob"></span></span></span>`;

/* ── الشاشات ── */
function draw() {
  $('login').hidden = !!me;
  $('app').hidden = !me;
  if (!me) return drawLogin();
  if (!entries) { $('home').innerHTML = '<p class="none" role="status">بنجيب الحسابات…</p>'; $('account').innerHTML = ''; return; }
  const picked = others().find(p => p.id === decodeURIComponent(location.hash.slice(1)));
  $('app').classList.toggle('open', !!picked);
  drawHome();
  const first = [...others()].sort((a, b) => Math.abs(balance(entries, me.id, b.id)) - Math.abs(balance(entries, me.id, a.id)))[0];
  const shown = picked || first;
  if (shown) drawAccount(shown);
}

function drawLogin() {
  const doors = ['#b5402a', '#2458a6', '#a35f00', '#74397f'];
  $('login').innerHTML = `<div class="intro"><h1 class="show">حساب السكن</h1><p>مين دفع إيه، ومين ليه عند مين.</p></div>
  <div class="scene" aria-hidden="true">${doors.map(c =>
    `<span class="door-link"><span class="frame"><span class="leaf" style="--c:${c}"><span class="knob"></span></span></span></span>`).join('')}</div>
  <div class="box">
  <button class="btn" id="signin"><svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.7 1.2 9.2 3.600l6.9-6.900C35.9 2.4 30.5 0 24 0 14.6 0 6.5 5.4 2.6 13.200l8 6.200C12.4 13.7 17.7 9.5 24 9.500z"/><path fill="#4285F4" d="M47 24.600c0-1.6-.2-3.1-.4-4.600H24v9h12.900c-.6 3-2.2 5.5-4.7 7.200l7.7 6C44.4 38 47 32 47 24.600z"/><path fill="#FBBC05" d="M10.5 28.600a14.5 14.5 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600l8-6.200z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.800l-7.7-6c-2.2 1.5-4.9 2.3-8.2 2.3-6.3 0-11.6-4.2-13.5-9.900l-8 6.200C6.5 42.6 14.6 48 24 48z"/></svg>ادخل بحساب Google</button>
  <p class="error" id="login-error" role="alert" ${reason ? '' : 'hidden'}>${esc(reason)}</p></div>`;
  $('signin').onclick = async e => {
    e.target.disabled = true;
    try { await store.signIn(); }
    catch { $('login-error').hidden = false; $('login-error').textContent = 'الدخول ماكملش. جرب تاني.'; }
    finally { if ($('signin')) $('signin').disabled = false; }
  };
}

function drawHome() {
  const list = others().map(p => ({ p, b: balance(entries, me.id, p.id) }));
  const plus = list.reduce((s, x) => s + Math.max(x.b, 0), 0);
  const minus = list.reduce((s, x) => s + Math.min(x.b, 0), 0);
  const parts = [plus && `<span class="plus">ليك ${money(plus)}</span>`, minus && `<span class="minus">عليك ${money(minus)}</span>`].filter(Boolean);
  const recent = newestFirst(entries).slice(0, 6);
  $('home').innerHTML = `<div class="hall"><div class="top"><strong>أهلاً يا ${esc(me.name)}</strong><button class="link" id="out">خروج</button></div>
  <h1 class="sum show">${parts.join('<br>') || 'كله خالص، محدش عليه حاجة'}</h1>
  <div class="scene">${list.map(({ p, b }) => `<button class="door-link" data-go="${esc(p.id)}" aria-label="افتح حساب ${esc(p.name)}">${door(p, b !== 0)}</button>`).join('')}</div>
  <div class="floor">${list.map(({ p, b }) => `<button class="mat ${tone(b)}" data-go="${esc(p.id)}" tabindex="-1">${b ? `${b > 0 ? 'ليك' : 'عليك'}<b>${money(b)}</b>` : 'خالصين'}</button>`).join('')}</div></div>
  <div class="body"><h2>آخر الحركات</h2>${recent.length ? `<ul class="rows">${recent.map(e => row(e, true)).join('')}</ul>` : '<p class="none">لسه مفيش مصاريف. سجّل أول واحد.</p>'}</div>
  <div class="dock"><button class="btn" data-new="">سجّل مصروف</button></div>`;
  $('out').onclick = () => store.signOut();
}

function drawAccount(p) {
  const b = balance(entries, me.id, p.id);
  const list = newestFirst(entries.filter(e => e.pair.includes(p.id)));
  let last = '';
  const groups = list.map(e => {
    const m = month(e.time), head = m === last ? '' : `${last ? '</ul>' : ''}<h2 class="month">${m}</h2><ul class="rows">`;
    last = m;
    return head + row(e, false);
  }).join('') + (last ? '</ul>' : '');
  $('account').innerHTML = `<div class="band" style="--c:${esc(p.color)}"><div class="top">
  <button class="link back" id="back" aria-label="رجوع"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7"/></svg></button>
  <strong class="show" style="font-size:24px">إنت و${esc(p.name)}</strong><span style="width:44px"></span></div>
  <p class="say">${b ? `${b > 0 ? `ليك عند ${esc(p.name)}` : `عليك لـ${esc(p.name)}`}<b class="big">${money(b)}</b>` : '<b class="big show">خالصين</b>'}</p></div>
  <div class="body">${groups || `<p class="none">لسه مفيش حاجة بينك وبين ${esc(p.name)}.</p>`}</div>
  <div class="dock"><button class="btn" data-new="${esc(p.id)}">سجّل مصروف</button>${b ? `<button class="btn quiet" data-settle="${esc(p.id)}">سجّل سداد</button>` : ''}</div>`;
  $('back').onclick = () => { location.hash = ''; };
}

function row(e, showOther) {
  const p = person(other(e, me.id)), payer = person(e.payer), mine = e.payer === me.id, n = effect(e, me.id);
  const who = e.type === 'settle'
    ? (mine ? `إنت سددت لـ${esc(p.name)}` : `${esc(p.name)} سدد ليك`)
    : `${mine ? 'إنت دفعت' : `${esc(p.name)} دفع`} ${money(e.amount)}${showOther && mine ? ` مع ${esc(p.name)}` : ''}`;
  return `<li><button class="row" data-edit="${esc(e.id)}">${face(showOther ? p : payer)}<span><span class="t">${esc(e.desc)}</span><small>${who}، ${day(e.time)}</small></span>
  <span class="amt ${e.type === 'settle' ? '' : tone(n)}">${e.type === 'settle' ? `${money(e.amount)}<small>سداد</small>` : `${money(n)}<small>${n > 0 ? 'ليك' : 'عليك'}</small>`}</span></button></li>`;
}

/* ── نافذة التسجيل والتعديل ── */
const seg = (name, legend, options, value) => `<fieldset><legend>${legend}</legend><div class="seg">${options.map(([v, t]) =>
  `<label><input type="radio" name="${name}" value="${esc(v)}" ${v === value ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div></fieldset>`;

function openSheet({ entry, withId, settle }) {
  settle = settle || entry?.type === 'settle';
  const start = entry ? other(entry, me.id) : withId || others()[0].id;
  const due = balance(entries, me.id, start);
  const title = settle ? (entry ? 'تعديل السداد' : 'سجّل سداد') : (entry ? 'تعديل المصروف' : 'سجّل مصروف');
  const sheet = $('sheet');
  const id = entry?.id || store.newId();
  let time;
  sheet.innerHTML = `<form novalidate><div class="head"><h3 class="show" id="sheet-title">${title}</h3><button type="button" class="link" id="close">إلغاء</button></div>
  <label class="f">المبلغ<input id="amount" inputmode="decimal" autocomplete="off" placeholder="0" value="${entry ? entry.amount : settle ? Math.abs(due) : ''}"></label>
  ${settle ? '' : `<label class="f">على إيه؟<input id="desc" autocomplete="off" maxlength="80" placeholder="مثلاً: خضار، نت، غاز" value="${entry ? esc(entry.desc) : ''}"></label>`}
  ${entry || withId ? '' : seg('with', 'مع مين؟', others().map(p => [p.id, p.name]), start)}
  <div id="who"></div><p class="result" id="result" aria-live="polite"></p><p class="error" id="error" role="alert" hidden></p>
  <div class="acts"><button class="btn" id="save">${entry ? 'احفظ التعديل' : title}</button>${entry ? '<button type="button" class="btn bad" id="del">احذف</button>' : ''}</div></form>`;
  const form = sheet.querySelector('form');
  const val = n => form.elements[n]?.value;
  const themId = () => val('with') || start;
  const drawWho = () => {
    const p = person(themId()), payer = val('payer') || entry?.payer || (settle && due > 0 ? start : me.id), type = val('type') || entry?.type || 'split';
    const pays = payer === me.id ? me.id : p.id;
    $('who').innerHTML = `<div style="display:grid;gap:18px">${seg('payer', settle ? 'مين سدد؟' : 'مين دفع؟', [[me.id, 'أنا'], [p.id, p.name]], pays)}
    ${settle ? '' : seg('type', 'يتحسب إزاي؟', [['split', 'بالنص'], ['full', pays === me.id ? `كله على ${p.name}` : 'كله عليا']], type)}</div>`;
  };
  // بنقبل الأرقام العربي والإنجليزي
  const amount = () => {
    const s = $('amount').value.trim().replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫,،]/g, '.');
    return /^\d+(\.\d+)?$/.test(s) ? Math.round(Number(s) * 100) / 100 : NaN;
  };
  const read = () => ({ pair: pairOf(me.id, themId()), payer: val('payer'), amount: amount(), type: settle ? 'settle' : val('type'), desc: settle ? 'سداد' : $('desc').value.trim() });
  const preview = () => {
    const d = read(), p = person(themId());
    if (!(d.amount > 0)) { $('result').textContent = ''; return; }
    const b = balance([...entries.filter(e => e.id !== entry?.id), { ...d, time: '' }], me.id, p.id);
    $('result').className = 'result ' + tone(b);
    $('result').textContent = b ? `الحساب هيبقى: ${b > 0 ? 'ليك' : 'عليك'} ${money(b)} ${b > 0 ? 'عند ' : 'لـ'}${p.name}` : `هتبقوا خالصين إنت و${p.name}`;
  };
  const fail = m => { $('error').hidden = false; $('error').textContent = m; };
  drawWho(); preview();
  form.oninput = e => {
    $('error').hidden = true;
    if (e.target.type === 'radio') { const n = e.target.name; drawWho(); form.querySelector(`[name="${n}"]:checked`)?.focus(); }
    preview();
  };
  $('close').onclick = () => sheet.close();
  form.onsubmit = async e => {
    e.preventDefault();
    const d = read();
    if (!(d.amount > 0)) { fail('اكتب المبلغ بالأرقام، أكبر من صفر.'); return $('amount').focus(); }
    if (!d.desc) { fail('اكتب المصروف كان على إيه.'); return $('desc').focus(); }
    $('save').disabled = true; // يمنع التسجيل مرتين
    try {
      if (entry) await store.update(entry.id, d); else await store.add({ ...d, id, time: time ||= new Date().toISOString() });
      sheet.close();
      toast(entry ? 'اتحفظ التعديل' : settle ? 'اتسجل السداد' : 'اتسجل المصروف');
    } catch { fail('ماتحفظش. اتأكد من النت وجرب تاني.'); $('save').disabled = false; }
  };
  if (entry) $('del').onclick = async () => {
    $('del').disabled = true;
    try {
      await store.remove(entry.id);
      sheet.close();
      toast('اتحذف', { label: 'رجّعه', run: () => store.add(entry) });
    } catch { fail('ماتحذفش. اتأكد من النت وجرب تاني.'); $('del').disabled = false; }
  };
  sheet.showModal();
  if (!entry) $('amount').focus();
}

let timer;
function toast(text, act) {
  const t = $('toast');
  t.textContent = text;
  if (act) {
    const b = Object.assign(document.createElement('button'), { className: 'link', textContent: act.label });
    b.onclick = async () => { t.hidden = true; try { await act.run(); } catch { toast('مارجعش. جرب تاني.'); } };
    t.append(b);
  }
  t.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => { t.hidden = true; }, act ? 7000 : 2500);
}

/* ── الأحداث ── */
$('app').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if ('go' in b.dataset) location.hash = b.dataset.go;
  else if ('new' in b.dataset) openSheet({ withId: b.dataset.new });
  else if ('settle' in b.dataset) openSheet({ withId: b.dataset.settle, settle: true });
  else if ('edit' in b.dataset) openSheet({ entry: entries.find(x => x.id === b.dataset.edit) });
});
$('sheet').addEventListener('click', e => { if (e.target === $('sheet')) $('sheet').close(); });
addEventListener('hashchange', () => { if (me) { draw(); if (!wide.matches) scrollTo(0, 0); } });
wide.addEventListener('change', () => { if (me) draw(); });

store.onUser((user, list, why) => {
  stop?.(); stop = null;
  $('sheet').close(); $('toast').hidden = true;
  if (!user && !why && !me && reason) return; // سيب سبب الرفض ظاهر
  me = user; people = list || []; entries = null; reason = why || '';
  draw();
  if (!me) return;
  stop = store.watch(me.id, x => { entries = x; draw(); }, () => toast('مش قادر أوصل للبيانات. اتأكد من النت وافتح الموقع تاني.'));
  store.moveOld(me.id).then(r => {
    if (r?.count) toast(`اتنقل ${r.count} سجل من الموقع القديم${r.skipped ? `، و${r.skipped} بياناتهم ناقصة ماتنقلوش` : ''}`);
  }).catch(() => toast('السجلات القديمة ماتنقلتش. هنجرب تاني لما تفتح الموقع.'));
});
