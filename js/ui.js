'use strict';
/* =====================================================================
   UI helpers: formatting, icons, modals, toasts, party picker, tables
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const NF2 = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NF0 = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
const NFC = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
const money = (n, short) => {
  const v = num(n), neg = v < 0, a = Math.abs(v);
  let s;
  if (short && a >= 1e7) s = NF2.format(a / 1e7) + ' Cr';
  else if (short && a >= 1e5) s = NF2.format(a / 1e5) + ' L';
  else s = short ? NF0.format(a) : NF2.format(a);
  return (neg ? '−' : '') + esc(PREF.currency) + s;
};
const ct = n => NFC.format(num(n)) + ' ct';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const fdate = iso => { if (!iso) return '—'; const [y, m, d] = String(iso).slice(0, 10).split('-'); return `${+d} ${MON[+m - 1]} ${y}`; };

const SHAPES = ['Round', 'Princess', 'Oval', 'Pear', 'Marquise', 'Emerald', 'Cushion', 'Radiant', 'Asscher', 'Heart', 'Baguette', 'Mixed'];
const LABS = ['IGI', 'GIA', 'HRD', 'SGL', 'Other'];
const MODES = ['Cash', 'Bank', 'UPI', 'Cheque', 'RTGS / NEFT', 'Angadia'];
const CATS_IN = ['Customer payment', 'Loan taken', 'Loan given – received back', 'Other income', 'Capital in', 'Opening balance'];
const CATS_OUT = ['Seller payment', 'Broker commission', 'Loan given', 'Loan taken – repaid', 'Expense', 'Salary', 'Rent', 'Other expense', 'Capital out'];

/* ---------- user-added shapes & payment modes ----------
   Saved in the account (user_metadata) so they appear on every device,
   plus anything already used in your data. */
const meta = () => (DB.user && DB.user.user_metadata) || {};
const uniq = arr => { const seen = new Set(); return arr.map(x => String(x || '').trim()).filter(x => x && !seen.has(x.toLowerCase()) && seen.add(x.toLowerCase())); };
const COLORS = ['D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N–Z', 'Fancy'];
const CLARITIES = ['FL', 'IF', 'VVS1', 'VVS2', 'VS1', 'VS2', 'SI1', 'SI2', 'SI3', 'I1', 'I2', 'I3'];
const CUSTOM = {
  shape: { key: 'custom_shapes', base: SHAPES, used: () => S.purchases.map(p => p.shape) },
  mode: { key: 'custom_modes', base: MODES, used: () => S.payments.map(p => p.mode) },
  color: { key: 'custom_colors', base: COLORS, used: () => S.purchases.map(p => p.color) },
  clarity: { key: 'custom_clarities', base: CLARITIES, used: () => S.purchases.map(p => p.clarity) }
};
const getList = kind => { const c = CUSTOM[kind]; return uniq([...c.base, ...(meta()[c.key] || []), ...c.used()]); };
const getShapes = () => getList('shape');
const getModes = () => getList('mode');
async function rememberCustom(kind, value) {
  const { key, base } = CUSTOM[kind];
  const v = String(value || '').trim(); if (!v) return;
  const cur = meta()[key] || [];
  if ([...base, ...cur].some(x => x.toLowerCase() === v.toLowerCase())) return;
  try { await DB.updateMeta({ [key]: [...cur, v] }); } catch (e) { console.warn('could not save custom list', e); }
}
/* A dropdown with a "+ Add new…" choice that turns into a text box */
function pickField({ name, label, list, value, blank = null, addText = 'Add new…', cls = '' }) {
  const has = value && list.some(x => x.toLowerCase() === String(value).toLowerCase());
  const l = has || !value ? list : [...list, value];
  return `<div class="field pick ${cls}" data-pick="${name}"><label>${label}</label>
    <select name="${name}">${opts(l, value, blank)}<option value="__new">+ ${esc(addText)}</option></select>
    <div class="pick-new hidden"><input name="${name}__new" placeholder="Type the new name" maxlength="40"><button type="button" class="icon-btn sm" data-pick-cancel title="Cancel" aria-label="Cancel">${icon('x')}</button></div></div>`;
}
function bindPicks(root) {
  root.querySelectorAll('[data-pick]').forEach(box => {
    const sel = box.querySelector('select'), nw = box.querySelector('.pick-new'), inp = nw.querySelector('input');
    let prev = sel.value === '__new' ? '' : sel.value;
    sel.addEventListener('change', () => {
      if (sel.value === '__new') { sel.classList.add('hidden'); nw.classList.remove('hidden'); inp.value = ''; inp.focus(); }
      else prev = sel.value;
    });
    nw.querySelector('[data-pick-cancel]').onclick = () => { nw.classList.add('hidden'); sel.classList.remove('hidden'); sel.value = prev; inp.value = ''; sel.dispatchEvent(new Event('input', { bubbles: true })); };
  });
}
/* returns the chosen value; remembers a newly typed one */
async function readPick(form, name, kind) {
  const sel = form.elements[name];
  if (sel.value !== '__new') return sel.value || null;
  const v = form.elements[name + '__new'].value.trim();
  if (!v) return null;
  const match = getList(kind).find(x => x.toLowerCase() === v.toLowerCase());
  if (match) return match;
  await rememberCustom(kind, v);
  return v;
}

/* ---------- icons (stroke SVG) ---------- */
const ICON_PATHS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  buying: '<path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6.2"/><circle cx="10" cy="20.5" r="1"/><circle cx="17" cy="20.5" r="1"/>',
  selling: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
  stock: '<path d="M6 3h12l4 6-10 12L2 9z"/><path d="M2 9h20M12 21 8 9l4-6 4 6-4 12"/>',
  rojmel: '<path d="M4 4h12a4 4 0 0 1 4 4v12H8a4 4 0 0 1-4-4z"/><path d="M8 9h8M8 13h8M8 17h5"/>',
  reports: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  parties: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18.5 14a6.5 6.5 0 0 1 3 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  pay: '<rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 9.5v.01M18 14.5v.01"/>',
  ret: '<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>',
  excel: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M9 13l4 5M13 13l-4 5"/>',
  logout: '<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 16l-4-4 4-4M6 12h10"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  chevl: '<path d="m15 6-6 6 6 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  book: '<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>'
};
const icon = (n, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATHS[n] || ''}</svg>`;

/* ---------- toasts ---------- */
function toast(msg, type = 'ok') {
  const el = document.createElement('div');
  el.className = 'toast ' + type; el.textContent = msg;
  $('#toasts').appendChild(el);
  setTimeout(() => el.classList.add('out'), 3200);
  setTimeout(() => el.remove(), 3700);
}
function errMsg(e) {
  const m = (e && (e.message || e.error_description)) || String(e);
  if (/foreign key|violates/i.test(m)) return 'This record is linked to other entries and cannot be changed that way.';
  if (/length_mm|width_mm|'color'|'clarity'|column.*(color|clarity)/i.test(m)) return 'Your database needs the new columns (size / colour / clarity). Run the SQL update from the README (Supabase → SQL Editor), then try again.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Network error — check your internet connection.';
  return m;
}

/* ---------- modal / drawer ---------- */
const openPanels = [];
function openPanel({ title, sub = '', body, size = 'modal', onMount }) {
  const wrap = document.createElement('div');
  wrap.className = 'ov ' + size;
  wrap.innerHTML = `<div class="ov-bg" data-close></div>
    <section class="panel" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="panel-h"><div><h2>${esc(title)}</h2>${sub ? `<p class="muted">${sub}</p>` : ''}</div>
      <button class="icon-btn" data-close aria-label="Close">${icon('x')}</button></header>
      <div class="panel-b">${body}</div>
    </section>`;
  document.body.appendChild(wrap);
  document.body.classList.add('noscroll');
  requestAnimationFrame(() => wrap.classList.add('in'));
  const api = {
    el: wrap,
    close() {
      wrap.classList.remove('in');
      setTimeout(() => { wrap.remove(); if (!$('.ov')) document.body.classList.remove('noscroll'); }, 180);
      const i = openPanels.indexOf(api); if (i >= 0) openPanels.splice(i, 1);
    }
  };
  wrap.addEventListener('click', e => { if (e.target.closest('[data-close]')) api.close(); });
  openPanels.push(api);
  if (onMount) onMount(wrap.querySelector('.panel'), api);
  const first = wrap.querySelector('.panel-b input:not([type=hidden]):not([readonly]), .panel-b select');
  if (first && size !== 'sm' && window.innerWidth > 700) setTimeout(() => first.focus(), 60);
  return api;
}
document.addEventListener('keydown', e => { if (e.key === 'Escape' && openPanels.length) openPanels[openPanels.length - 1].close(); });

function confirmDialog(message, { ok = 'Delete', danger = true, title = 'Are you sure?' } = {}) {
  return new Promise(res => {
    let done = false;
    const p = openPanel({
      title, size: 'sm',
      body: `<p class="confirm-msg">${message}</p><div class="form-actions"><button class="btn ghost" data-no>Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-yes>${esc(ok)}</button></div>`,
      onMount(el) {
        el.querySelector('[data-yes]').onclick = () => { done = true; res(true); p.close(); };
        el.querySelector('[data-no]').onclick = () => { done = true; res(false); p.close(); };
      }
    });
    const obs = new MutationObserver(() => { if (!document.body.contains(p.el)) { obs.disconnect(); if (!done) res(false); } });
    obs.observe(document.body, { childList: true });
  });
}

async function busy(btn, fn) {
  if (btn) { btn.disabled = true; btn.dataset.label = btn.innerHTML; btn.innerHTML = '<span class="spin"></span> Saving…'; }
  try { return await fn(); }
  catch (e) { console.warn(e); toast(errMsg(e), 'err'); return undefined; }
  finally { if (btn && document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = btn.dataset.label; } }
}

/* ---------- party picker (select existing OR type a new name) ---------- */
function refreshDatalists() {
  let host = $('#datalists');
  if (!host) { host = document.createElement('div'); host.id = 'datalists'; document.body.appendChild(host); }
  const opt = type => S.parties.filter(p => p.type === type).sort((a, b) => a.name.localeCompare(b.name))
    .map(p => `<option value="${esc(partyLabel(p))}"></option>`).join('');
  host.innerHTML = `<datalist id="dl-party">${opt('party')}</datalist><datalist id="dl-broker">${opt('broker')}</datalist>`;
}
const partyLabel = p => p.phone ? `${p.name} · ${p.phone}` : p.name;
function findParty(text, type) {
  const t = String(text || '').trim().toLowerCase(); if (!t) return null;
  const list = S.parties.filter(p => p.type === type);
  return list.find(p => partyLabel(p).toLowerCase() === t) || (list.filter(p => p.name.toLowerCase() === t).length === 1 ? list.find(p => p.name.toLowerCase() === t) : null);
}
function partyField({ name, type, label, required = false, value = null, placeholder = '' }) {
  const p = value ? D.P.get(value) : null;
  return `<div class="field party-field span2" data-pf="${name}" data-type="${type}">
    <label>${esc(label)}${required ? ' <b class="req">*</b>' : ''}</label>
    <div class="pf-row"><input type="text" list="dl-${type}" autocomplete="off" name="${name}_text" value="${p ? esc(partyLabel(p)) : ''}" placeholder="${esc(placeholder || (type === 'broker' ? 'Search or add broker' : 'Search or add party'))}">
    <button type="button" class="icon-btn sm pf-clear" title="Clear" aria-label="Clear">${icon('x')}</button></div>
    <div class="pf-new hidden"><span class="chip new">New ${type === 'broker' ? 'broker' : 'party'}</span><input type="tel" name="${name}_phone" placeholder="Phone number (optional)"></div>
    <div class="pf-hist"></div>
  </div>`;
}
function bindPartyField(root, name, onChange) {
  const box = root.querySelector(`[data-pf="${name}"]`); if (!box) return;
  const inp = box.querySelector('input[type=text]'), nw = box.querySelector('.pf-new'), hist = box.querySelector('.pf-hist');
  const type = box.dataset.type;
  const sync = () => {
    const p = findParty(inp.value, type);
    nw.classList.toggle('hidden', !!p || !inp.value.trim());
    hist.innerHTML = p ? historyCard(p.id) : '';
    if (onChange) onChange(p ? p.id : (inp.value.trim() ? 'new' : null));
  };
  inp.addEventListener('input', sync); inp.addEventListener('change', sync);
  box.querySelector('.pf-clear').onclick = () => { inp.value = ''; sync(); inp.focus(); };
  sync();
}
async function resolvePartyField(root, name, required, label) {
  const box = root.querySelector(`[data-pf="${name}"]`);
  const inp = box.querySelector('input[type=text]');
  const text = inp.value.trim(); const type = box.dataset.type;
  if (!text) { if (required) throw new Error(`Please enter ${label}.`); return null; }
  const p = findParty(text, type); if (p) return p.id;
  const phone = box.querySelector(`[name="${name}_phone"]`).value.trim();
  const nameOnly = text.split(' · ')[0].trim();
  const row = await DB.insert('parties', { name: nameOnly, phone: phone || null, type });
  derive(); refreshDatalists();
  return row.id;
}
function historyCard(pid) {
  const p = D.P.get(pid); if (!p) return '';
  if (p.type === 'broker') {
    const st = brokerStats(pid);
    const last = st.list.slice(0, 4).map(x => `<li><span>${fdate(x.d.date)} · ${x.kind} · ${ct(x.d.carat)}</span><b>${money(x.d.broker_amt)}</b></li>`).join('');
    return `<div class="hist"><div class="hist-k"><div><small>Deals</small><b>${st.deals}</b></div><div><small>Business</small><b>${money(st.business, 1)}</b></div><div><small>Commission</small><b>${money(st.commission, 1)}</b></div><div><small>Payable now</small><b class="${st.balance > 0 ? 'neg' : ''}">${money(st.balance, 1)}</b></div></div>
      ${last ? `<ul class="hist-l">${last}</ul>` : '<p class="muted small">No deals with this broker yet.</p>'}
      <button type="button" class="link" data-act="khata" data-id="${pid}">Open full history →</button></div>`;
  }
  const st = partyStats(pid); const b = st.balance;
  const last = st.list.slice(0, 4).map(x => `<li><span>${fdate(x.d.date)} · ${x.kind} · ${ct(x.d.carat)}</span><b>${money(x.d.net_amount)}</b></li>`).join('');
  return `<div class="hist"><div class="hist-k"><div><small>Sold to</small><b>${money(st.sales, 1)}</b></div><div><small>Bought from</small><b>${money(st.purchases, 1)}</b></div><div><small>${b >= 0 ? 'To receive' : 'To pay'}</small><b class="${b < 0 ? 'neg' : 'pos'}">${money(Math.abs(b), 1)}</b></div></div>
    ${last ? `<ul class="hist-l">${last}</ul>` : '<p class="muted small">No previous deals.</p>'}
    <button type="button" class="link" data-act="khata" data-id="${pid}">Open khata →</button></div>`;
}

/* ---------- status chip ---------- */
const chip = st => `<span class="chip st-${st.k}">${esc(st.t)}</span>`;
const typeChip = pu => pu ? (pu.diamond_type === 'certified' ? `<span class="chip cert">${esc(pu.cert_lab || 'Certified')}${pu.cert_no ? ' ' + esc(pu.cert_no) : ''}</span>` : '<span class="chip loose">Loose</span>') : '';

/* ---------- generic table ---------- */
/* cols: {k, label, t:'money'|'ct'|'num'|'date'|'text'|'html'|'pct', get(row), x(row) export value, sum:true, cls} */
function cellVal(c, r) { return c.get ? c.get(r) : r[c.k]; }
function fmtCell(c, v) {
  switch (c.t) {
    case 'money': return money(v);
    case 'ct': return ct(v);
    case 'num': return NF0.format(num(v));
    case 'pct': return NFC.format(num(v)) + '%';
    case 'date': return fdate(v);
    case 'html': return v == null ? '' : v;
    default: return esc(v == null || v === '' ? '—' : v);
  }
}
function renderTable(cols, rows, { totals = false, empty = 'Nothing here yet.', rowAttr = null, cls = '' } = {}) {
  if (!rows.length) return `<div class="empty">${icon('stock', 'big')}<p>${esc(empty)}</p></div>`;
  const isNum = c => ['money', 'ct', 'num', 'pct'].includes(c.t);
  const head = cols.map(c => `<th class="${isNum(c) ? 'r' : ''} ${c.cls || ''}">${esc(c.label)}</th>`).join('');
  const body = rows.map(r => `<tr ${rowAttr ? rowAttr(r) : ''}>${cols.map(c => `<td class="${isNum(c) ? 'r' : ''}${c.t === 'date' ? ' nw' : ''} ${c.cls || ''}" data-l="${esc(c.label)}">${fmtCell(c, cellVal(c, r))}</td>`).join('')}</tr>`).join('');
  let foot = '';
  if (totals) {
    foot = `<tfoot><tr>${cols.map((c, i) => {
      if (c.sum) { const s = rows.reduce((a, r) => a + num(c.x ? c.x(r) : cellVal(c, r)), 0); return `<td class="r" data-l="${esc(c.label)}">${fmtCell(c, s)}</td>`; }
      return `<td${i === 0 ? '' : ' class="tf-empty"'}>${i === 0 ? `Total (${rows.length})` : ''}</td>`;
    }).join('')}</tr></tfoot>`;
  }
  return `<div class="tbl-wrap"><table class="tbl stack ${cls}"><thead><tr>${head}</tr></thead><tbody>${body}</tbody>${foot}</table></div>`;
}

/* ---------- Excel export ---------- */
function exportRaw(c, r) {
  const v = c.x ? c.x(r) : cellVal(c, r);
  if (['money', 'ct', 'num', 'pct'].includes(c.t)) return r3(num(v));
  if (c.t === 'html') return String(v == null ? '' : v).replace(/<[^>]+>/g, '').trim();
  return v == null ? '' : v;
}
const HL_COLORS = [['FFF2A8', 'Yellow'], ['C8F2D4', 'Green'], ['CFE6FF', 'Blue'], ['FFD6E7', 'Pink'], ['FFE0B8', 'Orange']];
function sheetFrom(cols, rows, totals, o = {}) {
  const cs = cols.filter(c => !c.noExport && (!o.include || o.include.has(c.label)));
  const aoa = [cs.map(c => c.label), ...rows.map(r => cs.map(c => exportRaw(c, r)))];
  if (totals) aoa.push(cs.map((c, i) => c.sum ? r3(rows.reduce((a, r) => a + num(c.x ? c.x(r) : cellVal(c, r)), 0)) : (i === 0 ? 'TOTAL' : '')));
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws['!cols'] = cs.map(c => ({ wch: Math.max(10, Math.min(40, c.label.length + 4, ...rows.slice(0, 50).map(r => String(exportRaw(c, r)).length + 2))) }));
  ws['!freeze'] = { xSplit: 0, ySplit: 1 };
  // styling (header, highlighted columns, overdue rows, totals)
  const statusIdx = cs.findIndex(c => c.label === 'Status');
  const border = { bottom: { style: 'thin', color: { rgb: 'E4E8EF' } } };
  for (let R = 0; R < aoa.length; R++) {
    const isHead = R === 0, isTot = totals && R === aoa.length - 1;
    const overdue = !isHead && !isTot && o.overdueRows && statusIdx >= 0 && /overdue/i.test(String(aoa[R][statusIdx]));
    for (let C = 0; C < cs.length; C++) {
      const ref = XLSX.utils.encode_cell({ r: R, c: C }); const cell = ws[ref]; if (!cell) continue;
      const col = cs[C]; const hl = o.highlight && o.highlight.has(col.label);
      const st = { font: { name: 'Calibri', sz: 11 }, border, alignment: { vertical: 'center' } };
      if (['money', 'ct', 'num', 'pct'].includes(col.t) && !isHead) {
        cell.t = typeof cell.v === 'number' ? 'n' : cell.t;
        st.numFmt = col.t === 'ct' ? '0.000' : col.t === 'num' ? '#,##0' : '#,##,##0.00';
        st.alignment.horizontal = 'right';
      }
      if (isHead) { st.font = { bold: true, color: { rgb: 'FFFFFF' } }; st.fill = { fgColor: { rgb: hl ? 'B8860B' : '0C1424' } }; st.alignment = { vertical: 'center', wrapText: true }; }
      else if (isTot) { st.font.bold = true; st.fill = { fgColor: { rgb: 'EEF1F5' } }; st.border = { top: { style: 'thin', color: { rgb: '0C1424' } } }; }
      else if (overdue) st.fill = { fgColor: { rgb: 'FDE2E2' } };
      if (!isHead && hl) { st.fill = { fgColor: { rgb: o.color || 'FFF2A8' } }; st.font.bold = true; }
      cell.s = st;
    }
  }
  return ws;
}
function writeBook(filename, sheets, o) {
  const wb = XLSX.utils.book_new();
  sheets.forEach(s => XLSX.utils.book_append_sheet(wb, sheetFrom(s.cols, s.rows, s.totals, o), s.name.slice(0, 31).replace(/[\\/?*[\]:]/g, '-')));
  XLSX.writeFile(wb, filename.replace(/[^\w\- .]/g, '_') + '.xlsx');
  toast('Excel file downloaded');
}
/* Opens a small dialog: choose columns to include and to highlight, then downloads */
function exportExcel(filename, sheets) {
  if (!window.XLSX) { toast('Excel library did not load — check internet connection.', 'err'); return; }
  const labels = uniq(sheets.flatMap(s => s.cols.filter(c => !c.noExport && c.label).map(c => c.label)));
  const hasStatus = labels.includes('Status');
  const saved = lsGet('dl_xl_prefs', {});
  const prevHl = new Set(saved.highlight || []), prevOff = new Set(saved.excluded || []);
  const p = openPanel({
    title: 'Download Excel', sub: esc(filename) + '.xlsx', size: 'modal',
    body: `<form class="form xl-form" novalidate>
      <p class="hint">Tick <b>Include</b> for the columns you want in the file, and <b>Highlight</b> for the ones to colour so they stand out.</p>
      <div class="xl-head"><span>Column</span><span>Include</span><span>Highlight</span></div>
      <div class="xl-list">${labels.map((l, i) => `<div class="xl-row"><span>${esc(l)}</span>
        <label class="ck"><input type="checkbox" name="inc" value="${i}" ${prevOff.has(l) ? '' : 'checked'}><i></i></label>
        <label class="ck hl"><input type="checkbox" name="hl" value="${i}" ${prevHl.has(l) ? 'checked' : ''}><i></i></label></div>`).join('')}</div>
      <div class="xl-quick"><button type="button" class="link" data-all>Include all</button><button type="button" class="link" data-nohl>Clear highlights</button></div>
      <div class="grid">
        <div class="field"><label>Highlight colour</label>${seg('color', HL_COLORS.map(([v, n]) => [v, n]), saved.color || 'FFF2A8')}</div>
        ${hasStatus ? `<div class="field"><label>Rows</label><label class="ck-line"><input type="checkbox" name="overdue" ${saved.overdue === false ? '' : 'checked'}> Highlight overdue rows in red</label></div>` : ''}
      </div>
      <div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">${icon('excel')} Download</button></div>
    </form>`,
    onMount(el) {
      const form = el.querySelector('form');
      el.querySelector('[data-all]').onclick = () => form.querySelectorAll('[name=inc]').forEach(c => { c.checked = true; });
      el.querySelector('[data-nohl]').onclick = () => form.querySelectorAll('[name=hl]').forEach(c => { c.checked = false; });
      form.querySelectorAll('.seg span').forEach((sp, i) => { sp.style.boxShadow = `inset 0 -4px 0 #${HL_COLORS[i][0]}`; });
      form.addEventListener('submit', e => {
        e.preventDefault();
        const pick = n => new Set([...form.querySelectorAll(`[name=${n}]:checked`)].map(c => labels[+c.value]));
        const include = pick('inc'), highlight = pick('hl');
        if (!include.size) { toast('Choose at least one column.', 'err'); return; }
        const color = (form.querySelector('[name=color]:checked') || {}).value || 'FFF2A8';
        const overdue = hasStatus ? form.elements.overdue.checked : saved.overdue;
        lsSet('dl_xl_prefs', { highlight: [...highlight], excluded: labels.filter(l => !include.has(l)).concat((saved.excluded || []).filter(l => !labels.includes(l))), color, overdue });
        try { writeBook(filename, sheets, { include, highlight, color, overdueRows: overdue }); p.close(); }
        catch (err) { console.warn(err); toast('Could not create the Excel file: ' + errMsg(err), 'err'); }
      });
    }
  });
}

/* ---------- form helpers ---------- */
const formData = form => Object.fromEntries(new FormData(form).entries());
const opts = (list, sel, blank) => (blank != null ? `<option value="">${esc(blank)}</option>` : '') + list.map(v => { const [val, lab] = Array.isArray(v) ? v : [v, v]; return `<option value="${esc(val)}" ${String(val) === String(sel ?? '') ? 'selected' : ''}>${esc(lab)}</option>`; }).join('');
function seg(name, options, val) {
  return `<div class="seg" role="radiogroup">${options.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === val ? 'checked' : ''}><span>${esc(l)}</span></label>`).join('')}</div>`;
}
