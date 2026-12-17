'use strict';
/* =====================================================================
   Pages: Dashboard, Buying, Selling, Stock, Rojmel, Parties
   plus shared forms (purchase, sale, payment, return, khata, lot)
   ===================================================================== */
const ACT = {};          // click actions: data-act="name"
const UI = {
  buy: { q: '', status: '', type: '', range: 'all', from: '', to: '' },
  sell: { q: '', status: '', type: '', range: 'all', from: '', to: '' },
  stock: { q: '', type: '', shape: '', color: '', clarity: '', status: 'in' },
  roj: { mode: 'day', date: today(), range: 'month', from: '', to: '' },
  parties: { tab: 'party', q: '' }
};
const PAGES = {};
const view = () => $('#view');
const setActions = html => { $('#topActions').innerHTML = html; };
function rangeOf(st) { return st.range === 'custom' ? [st.from || '2000-01-01', st.to || '2100-12-31'] : presetRange(st.range); }
const RANGE_OPTS = [['all', 'All time'], ['today', 'Today'], ['yesterday', 'Yesterday'], ['week', 'This week'], ['lastweek', 'Last week'], ['month', 'This month'], ['lastmonth', 'Last month'], ['fy', 'This financial year'], ['lastfy', 'Last financial year'], ['year', 'This calendar year'], ['custom', 'Custom range…']];
const matchQ = (q, ...vals) => !q || vals.some(v => String(v || '').toLowerCase().includes(q.toLowerCase()));
const statusMatch = (f, st) => !f || (f === 'unpaid' ? st.k !== 'paid' : f === 'alert' ? ['overdue', 'today', 'soon'].includes(st.k) : st.k === f);

/* =================== DASHBOARD =================== */
PAGES.dashboard = function () {
  setActions(`<button class="btn ghost hide-sm" data-act="new-purchase">${icon('buying')} New purchase</button><button class="btn primary" data-act="new-sale">${icon('plus')} New sale</button>`);
  const t = today();
  const empty = !S.purchases.length && !S.sales.length && !S.payments.length;
  if (empty) {
    view().innerHTML = `<div class="welcome card">
      <div class="welcome-art">${gemArt()}</div>
      <div><h2>Welcome${DB.user && DB.user.user_metadata && DB.user.user_metadata.business_name ? ', ' + esc(DB.user.user_metadata.business_name) : ''}</h2>
      <p class="muted">Start by recording your first purchase — it goes straight into stock. Then sell from stock, record payments, and everything else (rojmel, khata, reports, alerts) fills in automatically.</p>
      <div class="btn-row"><button class="btn primary" data-act="new-purchase">${icon('plus')} Record first purchase</button>
      ${DB.demo ? `<button class="btn ghost" data-act="seed">Load sample data to explore</button>` : ''}</div></div></div>`;
    return;
  }
  const sum = (arr, f) => arr.reduce((a, x) => a + num(f(x)), 0);
  const tp = S.purchases.filter(p => p.date === t), ts = S.sales.filter(s => s.date === t);
  const tin = S.payments.filter(p => p.date === t && p.direction === 'in'), tout = S.payments.filter(p => p.date === t && p.direction === 'out');
  let stockCt = 0, stockVal = 0, lotsIn = 0;
  for (const l of D.lots.values()) if (l.left > 0) { stockCt += l.left; stockVal += l.value; lotsIn++; }
  let recv = 0, pay = 0;
  for (const [pid, b] of D.bal) { const p = D.P.get(pid); if (!p) continue; if (b > 0) recv += b; else pay += -b; }
  const [m1, m2] = presetRange('month');
  const mSales = S.sales.filter(s => s.date >= m1 && s.date <= m2);
  const mProfit = sum(mSales, s => D.saleInfo.get(s.id).profit);
  const alerts = D.bills.filter(b => ['overdue', 'today', 'soon'].includes(b.status.k))
    .sort((a, b) => (b.status.days || 0) - (a.status.days || 0) || String(a.due_date).localeCompare(String(b.due_date)));
  const overdueAmt = sum(alerts.filter(b => b.status.k === 'overdue'), b => b.balance);

  // top customers / brokers this month
  const topC = new Map(), topB = new Map();
  mSales.forEach(s => { topC.set(s.customer_id, (topC.get(s.customer_id) || 0) + num(s.net_amount)); if (s.broker_id) topB.set(s.broker_id, (topB.get(s.broker_id) || 0) + num(s.net_amount)); });
  S.purchases.filter(p => p.date >= m1 && p.date <= m2 && p.broker_id).forEach(p => topB.set(p.broker_id, (topB.get(p.broker_id) || 0) + num(p.net_amount)));
  const bars = (m) => { const arr = [...m].sort((a, b) => b[1] - a[1]).slice(0, 5); const max = arr.length ? arr[0][1] : 1;
    return arr.length ? `<ul class="bars">${arr.map(([id, v]) => `<li><button class="link-plain" data-act="khata" data-id="${id}">${esc(partyName(id))}</button><span class="bar"><i style="width:${Math.max(4, v / max * 100)}%"></i></span><b>${money(v, 1)}</b></li>`).join('')}</ul>` : '<p class="muted small pad">No business this month yet.</p>'; };

  const recent = [
    ...S.purchases.map(p => ({ at: p.created_at, date: p.date, k: 'Bought', who: partyName(p.seller_id), what: `${esc(lotName(p))} · ${ct(p.carat)}`, amt: p.net_amount, cls: 'out' })),
    ...S.sales.map(s => ({ at: s.created_at, date: s.date, k: 'Sold', who: partyName(s.customer_id), what: `${esc(lotName((D.lots.get(s.purchase_id) || {}).pu))} · ${ct(s.carat)}`, amt: s.net_amount, cls: 'in' })),
    ...S.payments.map(p => ({ at: p.created_at, date: p.date, k: p.direction === 'in' ? 'Received' : 'Paid', who: p.party_id ? partyName(p.party_id) : p.category, what: esc(p.mode), amt: p.amount, cls: p.direction }))
  ].sort((a, b) => String(b.at).localeCompare(String(a.at))).slice(0, 8);

  const name = DB.user && DB.user.user_metadata && (DB.user.user_metadata.full_name || DB.user.user_metadata.business_name);
  view().innerHTML = `
  <p class="greet">${greeting()}${name ? ', ' + esc(name.split(' ')[0]) : ''} · <span class="muted">${fdate(t)}</span></p>
  <section class="kpis">
    ${kpi('Bought today', money(sum(tp, p => p.net_amount), 1), `${tp.length} lot${tp.length === 1 ? '' : 's'} · ${ct(sum(tp, p => p.carat))}`, 'buying')}
    ${kpi('Sold today', money(sum(ts, s => s.net_amount), 1), `${ts.length} sale${ts.length === 1 ? '' : 's'} · ${ct(sum(ts, s => s.carat))}`, 'selling')}
    ${kpi('Received today', money(sum(tin, p => p.amount), 1), `${tin.length} entr${tin.length === 1 ? 'y' : 'ies'}`, 'pay', 'pos')}
    ${kpi('Paid today', money(sum(tout, p => p.amount), 1), `${tout.length} entr${tout.length === 1 ? 'y' : 'ies'}`, 'pay', 'neg')}
  </section>
  <section class="kpis big">
    <div class="kpi hero"><small>Stock value (at cost)</small><b>${money(stockVal, 1)}</b><span>${ct(stockCt)} in ${lotsIn} lot${lotsIn === 1 ? '' : 's'}</span><button class="link light" data-go="stock">View stock →</button></div>
    ${kpi('Total receivable', money(recv, 1), 'Customers owe you', 'selling', 'pos')}
    ${kpi('Total payable', money(pay, 1), 'You owe sellers & brokers', 'buying', 'neg')}
    ${kpi('Profit this month', money(mProfit, 1), `${mSales.length} sale${mSales.length === 1 ? '' : 's'} · ${MON[new Date().getMonth()]}`, 'reports', mProfit >= 0 ? 'pos' : 'neg')}
  </section>
  <section class="dash-grid">
    <div class="card">
      <div class="card-h"><h3>${icon('bell')} Payment alerts</h3>${overdueAmt > 0 ? `<span class="chip st-overdue">${money(overdueAmt, 1)} overdue</span>` : ''}</div>
      ${alerts.length ? `<ul class="alerts">${alerts.slice(0, 8).map(b => `<li>
        <div><b>${b.kind === 'sale' ? 'Receive from' : 'Pay to'} ${esc(partyName(b.party_id))}</b>
        <span class="muted small">${b.kind === 'sale' ? 'Sale' : 'Purchase'} of ${fdate(b.date)} · due ${fdate(b.due_date)}</span></div>
        <div class="al-r"><b>${money(b.balance)}</b>${chip(b.status)}</div>
        <button class="btn sm ${b.kind === 'sale' ? 'primary' : 'ghost'}" data-act="${b.kind === 'sale' ? 'pay-sale' : 'pay-pur'}" data-id="${b.id}">${b.kind === 'sale' ? 'Receive' : 'Pay'}</button></li>`).join('')}</ul>
        ${alerts.length > 8 ? `<button class="link pad" data-act="go-report" data-r="outstanding">See all ${alerts.length} alerts →</button>` : ''}`
        : '<div class="ok-state">✓ No overdue or upcoming payments</div>'}
    </div>
    <div class="card"><div class="card-h"><h3>Top customers</h3><span class="muted small">This month</span></div>${bars(topC)}</div>
    <div class="card"><div class="card-h"><h3>Top brokers</h3><span class="muted small">Business this month</span></div>${bars(topB)}</div>
    ${loanCard()}
    <div class="card"><div class="card-h"><h3>Recent activity</h3></div>
      <ul class="recent">${recent.map(r => `<li><span class="dot ${r.cls}"></span><div><b>${r.k}</b> · ${esc(r.who)}<span class="muted small">${fdate(r.date)} · ${r.what}</span></div><b class="${r.cls === 'in' ? 'pos' : ''}">${money(r.amt)}</b></li>`).join('')}</ul></div>
  </section>`;
};
function loanCard() {
  let owe = 0, owed = 0;
  for (const b of D.loanBal.values()) { if (b < 0) owe += -b; else owed += b; }
  if (owe < 0.01 && owed < 0.01) return '';
  return `<div class="card"><div class="card-h"><h3>Loans</h3><button class="link" data-act="go-loans">View all →</button></div>
    <div class="loan-split"><div><small>You owe (borrowed)</small><b class="neg">${money(owe, 1)}</b></div><div><small>Owed to you (lent)</small><b class="pos">${money(owed, 1)}</b></div></div></div>`;
}
ACT['go-loans'] = () => { UI.parties.tab = 'loans'; go('parties'); };
function kpi(label, val, sub, ic, tone = '') { return `<div class="kpi"><div class="kpi-ic ${tone}">${icon(ic)}</div><small>${label}</small><b class="${tone}">${val}</b><span>${sub}</span></div>`; }
function greeting() { const h = new Date().getHours(); return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'; }
function gemArt() {
  return `<svg viewBox="0 0 200 160" class="gem-art" aria-hidden="true"><defs><linearGradient id="g1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e8fbff"/><stop offset="1" stop-color="#7cc7d6"/></linearGradient><linearGradient id="g2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfeaf2"/><stop offset="1" stop-color="#2b8ea3"/></linearGradient></defs>
  <ellipse cx="100" cy="148" rx="62" ry="7" fill="#0b1b2b" opacity=".12"/>
  <path d="M40 52 62 22h76l22 30-60 88z" fill="url(#g2)"/><path d="M40 52h120L100 140z" fill="url(#g1)" opacity=".9"/>
  <path d="M62 22 78 52 100 22 122 52 138 22M78 52l22 88 22-88M40 52l38 0M122 52h38" fill="none" stroke="#fff" stroke-width="1.6" opacity=".8"/>
  <path d="M150 20l3 8 8 3-8 3-3 8-3-8-8-3 8-3z" fill="#fff"/><path d="M32 88l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#9adbe6"/></svg>`;
}

/* =================== LIST FILTER BAR =================== */
function filterBar(key, extra = '') {
  const st = UI[key];
  return `<div class="filters" data-fk="${key}">
    <label class="search">${icon('search')}<input type="search" data-f="q" value="${esc(st.q)}" placeholder="Search party, lot, certificate…"></label>
    <select data-f="status" aria-label="Payment status">${opts([['', 'All statuses'], ['unpaid', 'Unpaid / partly paid'], ['alert', 'Overdue & due soon'], ['overdue', 'Overdue'], ['paid', 'Paid']], st.status)}</select>
    <select data-f="type" aria-label="Diamond type">${opts([['', 'Loose + certified'], ['loose', 'Loose only'], ['certified', 'Certified only']], st.type)}</select>
    <select data-f="range" aria-label="Period">${opts(RANGE_OPTS, st.range)}</select>
    <span class="custom-range ${st.range === 'custom' ? '' : 'hidden'}"><input type="date" data-f="from" value="${st.from}" aria-label="From"><span>to</span><input type="date" data-f="to" value="${st.to}" aria-label="To"></span>
    ${extra}
  </div>`;
}
function bindFilters(key, rerender) {
  const bar = $(`.filters[data-fk="${key}"]`); if (!bar) return;
  bar.addEventListener('input', e => {
    const f = e.target.dataset.f; if (!f) return;
    UI[key][f] = e.target.value;
    if (f === 'range') bar.querySelector('.custom-range').classList.toggle('hidden', e.target.value !== 'custom');
    rerender();
  });
}
const rowActs = btns => `<div class="row-acts">${btns.map(([act, id, ic, tip, cls]) => `<button class="icon-btn sm ${cls || ''}" data-act="${act}" data-id="${id}" title="${tip}" aria-label="${tip}">${icon(ic)}</button>`).join('')}</div>`;
const statusCell = b => `${chip(b.status)}${b.due_date ? `<span class="muted small block">Due ${fdate(b.due_date)}</span>` : ''}`;

/* =================== BUYING =================== */
PAGES.buying = function () {
  setActions(`<button class="btn primary" data-act="new-purchase">${icon('plus')} New purchase</button>`);
  view().innerHTML = `${filterBar('buy')}<div id="sumStrip" class="sum-strip"></div><div class="card flush" id="list"></div>`;
  bindFilters('buy', renderBuyList); renderBuyList();
};
function renderBuyList() {
  const st = UI.buy, [f, t] = rangeOf(st);
  const rows = S.purchases.filter(p => p.date >= f && p.date <= t && (!st.type || p.diamond_type === st.type))
    .map(p => ({ p, l: D.lots.get(p.id), b: D.billOf.get('purchase:' + p.id) }))
    .filter(r => statusMatch(st.status, r.b.status) && matchQ(st.q, r.p.lot_no, r.p.cert_no, r.p.shape, sizeTxt(r.p), qualTxt(r.p), partyName(r.p.seller_id), partyName(r.p.broker_id)))
    .sort((a, b) => (b.p.date + b.p.created_at).localeCompare(a.p.date + a.p.created_at));
  const s = (fn) => rows.reduce((a, r) => a + num(fn(r)), 0);
  $('#sumStrip').innerHTML = `<div><small>Purchases</small><b>${rows.length}</b></div><div><small>Carats</small><b>${ct(s(r => r.p.carat))}</b></div><div><small>Amount</small><b>${money(s(r => r.p.net_amount), 1)}</b></div><div><small>Still to pay</small><b class="neg">${money(s(r => r.b.balance), 1)}</b></div>`;
  $('#list').innerHTML = renderTable([
    { label: 'Date', t: 'date', get: r => r.p.date },
    { label: 'Lot', t: 'html', get: r => `<button class="link-plain strong" data-act="lot" data-id="${r.p.id}">${esc(lotName(r.p))}</button><span class="block">${typeChip(r.p)} ${r.p.shape ? `<span class="muted small">${esc(r.p.shape)}</span>` : ''}</span>${sizeTxt(r.p) || qualTxt(r.p) ? `<span class="muted small block">${esc([qualTxt(r.p), sizeTxt(r.p)].filter(Boolean).join(' · '))}</span>` : ''}` },
    { label: 'Seller', t: 'html', get: r => `<button class="link-plain" data-act="khata" data-id="${r.p.seller_id}">${esc(partyName(r.p.seller_id))}</button>` },
    { label: 'Broker', t: 'html', get: r => r.p.broker_id ? `<button class="link-plain" data-act="khata" data-id="${r.p.broker_id}">${esc(partyName(r.p.broker_id))}</button>${num(r.p.broker_pct) ? `<span class="muted small block">${NFC.format(r.p.broker_pct)}% · ${money(r.p.broker_amt)}</span>` : ''}` : '<span class="muted">Direct</span>' },
    { label: 'Carat', t: 'html', get: r => `${ct(r.p.carat)}${r.l.left < num(r.p.carat) ? `<span class="muted small block">${ct(r.l.left)} left</span>` : ''}`, cls: 'r' },
    { label: 'Rate / ct', t: 'money', get: r => r.p.price_per_ct },
    { label: 'Net amount', t: 'html', get: r => `<b>${money(r.p.net_amount)}</b>${num(r.p.discount_amt) ? `<span class="muted small block">less ${money(r.p.discount_amt)}</span>` : ''}`, cls: 'r' },
    { label: 'Balance', t: 'money', get: r => r.b.balance },
    { label: 'Status', t: 'html', get: r => statusCell(r.b) },
    { label: '', t: 'html', get: r => rowActs([['pay-pur', r.p.id, 'pay', 'Record payment'], ['ret-pur', r.p.id, 'ret', 'Return to seller'], ['edit-pur', r.p.id, 'edit', 'Edit'], ['del-pur', r.p.id, 'trash', 'Delete', 'danger']]) }
  ], rows, { empty: 'No purchases match these filters.' });
}

/* =================== SELLING =================== */
PAGES.selling = function () {
  setActions(`<button class="btn primary" data-act="new-sale">${icon('plus')} New sale</button>`);
  view().innerHTML = `${filterBar('sell')}<div id="sumStrip" class="sum-strip"></div><div class="card flush" id="list"></div>`;
  bindFilters('sell', renderSellList); renderSellList();
};
function renderSellList() {
  const st = UI.sell, [f, t] = rangeOf(st);
  const rows = S.sales.filter(s => s.date >= f && s.date <= t)
    .map(s => { const si = D.saleInfo.get(s.id); return { s, si, pu: si.lot ? si.lot.pu : null, b: D.billOf.get('sale:' + s.id) }; })
    .filter(r => (!st.type || (r.pu && r.pu.diamond_type === st.type)) && statusMatch(st.status, r.b.status) && matchQ(st.q, r.pu && r.pu.lot_no, r.pu && r.pu.cert_no, r.pu && r.pu.shape, partyName(r.s.customer_id), partyName(r.s.broker_id)))
    .sort((a, b) => (b.s.date + b.s.created_at).localeCompare(a.s.date + a.s.created_at));
  const s = (fn) => rows.reduce((a, r) => a + num(fn(r)), 0);
  $('#sumStrip').innerHTML = `<div><small>Sales</small><b>${rows.length}</b></div><div><small>Carats</small><b>${ct(s(r => r.s.carat))}</b></div><div><small>Amount</small><b>${money(s(r => r.s.net_amount), 1)}</b></div><div><small>Profit</small><b class="pos">${money(s(r => r.si.profit), 1)}</b></div><div><small>Still to receive</small><b>${money(s(r => r.b.balance), 1)}</b></div>`;
  $('#list').innerHTML = renderTable([
    { label: 'Date', t: 'date', get: r => r.s.date },
    { label: 'Lot', t: 'html', get: r => r.pu ? `<button class="link-plain strong" data-act="lot" data-id="${r.pu.id}">${esc(lotName(r.pu))}</button><span class="block">${typeChip(r.pu)} ${r.pu.shape ? `<span class="muted small">${esc(r.pu.shape)}</span>` : ''}</span>${qualTxt(r.pu) ? `<span class="muted small block">${esc(qualTxt(r.pu))}</span>` : ''}` : '—' },
    { label: 'Customer', t: 'html', get: r => `<button class="link-plain" data-act="khata" data-id="${r.s.customer_id}">${esc(partyName(r.s.customer_id))}</button>` },
    { label: 'Broker', t: 'html', get: r => r.s.broker_id ? `<button class="link-plain" data-act="khata" data-id="${r.s.broker_id}">${esc(partyName(r.s.broker_id))}</button><span class="muted small block">${NFC.format(r.s.broker_pct)}% · ${money(r.s.broker_amt)}</span>` : '<span class="muted">Direct</span>' },
    { label: 'Carat', t: 'html', get: r => `${ct(r.s.carat)}${r.si.retCt ? `<span class="chip st-overdue small">${ct(r.si.retCt)} returned</span>` : ''}`, cls: 'r' },
    { label: 'Rate / ct', t: 'money', get: r => r.s.price_per_ct },
    { label: 'Net amount', t: 'html', get: r => `<b>${money(r.s.net_amount)}</b>${num(r.s.discount_amt) ? `<span class="muted small block">less ${money(r.s.discount_amt)}</span>` : ''}`, cls: 'r' },
    { label: 'Profit', t: 'html', get: r => `<b class="${r.si.profit >= 0 ? 'pos' : 'neg'}">${money(r.si.profit)}</b>`, cls: 'r' },
    { label: 'Balance', t: 'money', get: r => r.b.balance },
    { label: 'Status', t: 'html', get: r => statusCell(r.b) },
    { label: '', t: 'html', get: r => rowActs([['pay-sale', r.s.id, 'pay', 'Receive payment'], ['ret-sale', r.s.id, 'ret', 'Customer return'], ['edit-sale', r.s.id, 'edit', 'Edit'], ['del-sale', r.s.id, 'trash', 'Delete', 'danger']]) }
  ], rows, { empty: S.sales.length ? 'No sales match these filters.' : 'No sales yet. Sell from your stock with “New sale”.' });
}

/* =================== STOCK =================== */
PAGES.stock = function () {
  setActions(`<button class="btn ghost" data-act="export-stock">${icon('excel')} Excel</button><button class="btn primary" data-act="new-purchase">${icon('plus')} Add stock</button>`);
  const st = UI.stock;
  view().innerHTML = `<div class="filters" id="stockF">
    <label class="search">${icon('search')}<input type="search" data-f="q" value="${esc(st.q)}" placeholder="Search lot, certificate, seller, colour…"></label>
    <select data-f="status">${opts([['in', 'In stock'], ['out', 'Sold out'], ['', 'All lots']], st.status)}</select>
    <select data-f="type">${opts([['', 'Loose + certified'], ['loose', 'Loose only'], ['certified', 'Certified only']], st.type)}</select>
    <select data-f="shape">${opts(getShapes(), st.shape, 'All shapes')}</select>
    <select data-f="color" aria-label="Colour">${opts(getList('color'), st.color, 'All colours')}</select>
    <select data-f="clarity" aria-label="Clarity">${opts(getList('clarity'), st.clarity, 'All clarities')}</select></div>
    <div id="sumStrip" class="sum-strip"></div><div class="card" id="looseSum"></div><div class="card flush" id="list"></div>`;
  $('#looseSum').addEventListener('click', e => { const b = e.target.closest('[data-shape]'); if (!b) return; const same = UI.stock.shape === b.dataset.shape && UI.stock.type === 'loose'; UI.stock.shape = same ? '' : b.dataset.shape; UI.stock.type = same ? '' : 'loose'; PAGES.stock(); });
  $('#stockF').addEventListener('input', e => { const f = e.target.dataset.f; if (f) { UI.stock[f] = e.target.value; renderStockList(); } });
  renderStockList();
};
function stockRows() {
  const st = UI.stock;
  return [...D.lots.values()].filter(l => (!st.status || (st.status === 'in' ? l.left > 0 : l.left <= 0)) && (!st.type || l.pu.diamond_type === st.type) && (!st.shape || l.pu.shape === st.shape) && (!st.color || l.pu.color === st.color) && (!st.clarity || l.pu.clarity === st.clarity) && matchQ(st.q, l.pu.lot_no, l.pu.cert_no, qualTxt(l.pu), l.pu.shape, sizeTxt(l.pu), partyName(l.pu.seller_id)))
    .sort((a, b) => (b.pu.date + b.pu.created_at).localeCompare(a.pu.date + a.pu.created_at));
}
const STOCK_COLS = [
  { label: 'Lot', t: 'html', get: l => `<button class="link-plain strong" data-act="lot" data-id="${l.pu.id}">${esc(lotName(l.pu))}</button>`, x: l => lotName(l.pu) },
  { label: 'Bought', t: 'date', get: l => l.pu.date },
  { label: 'Type', t: 'html', get: l => typeChip(l.pu), x: l => l.pu.diamond_type === 'certified' ? `Certified ${l.pu.cert_lab || ''} ${l.pu.cert_no || ''}`.trim() : 'Loose' },
  { label: 'Shape', t: 'text', get: l => l.pu.shape },
  { label: 'Size (mm)', t: 'text', get: l => sizeTxt(l.pu).replace(' mm', '') },
  { label: 'Colour', t: 'text', get: l => l.pu.color || (l.pu.clarity ? '' : l.pu.quality) },
  { label: 'Clarity', t: 'text', get: l => l.pu.clarity },
  { label: 'Seller', t: 'text', get: l => partyName(l.pu.seller_id) },
  { label: 'Bought ct', t: 'ct', get: l => l.pu.carat, sum: true },
  { label: 'Sold ct', t: 'ct', get: l => r3(l.sold - l.saleRet), sum: true },
  { label: 'Returned ct', t: 'ct', get: l => l.purRet, sum: true },
  { label: 'In stock', t: 'html', get: l => `<b>${ct(l.left)}</b>`, x: l => l.left, sum: true, cls: 'r' },
  { label: 'Cost / ct', t: 'money', get: l => r2(l.costPct) },
  { label: 'Stock value', t: 'money', get: l => l.value, sum: true },
  { label: '', t: 'html', noExport: true, get: l => l.left > 0 ? `<div class="row-acts"><button class="btn sm primary" data-act="sell-lot" data-id="${l.pu.id}">Sell</button><button class="icon-btn sm" data-act="ret-pur" data-id="${l.pu.id}" title="Return to seller" aria-label="Return to seller">${icon('ret')}</button></div>` : '<span class="chip st-paid">Sold out</span>' }
];
function renderStockList() {
  const rows = stockRows();
  const s = fn => rows.reduce((a, r) => a + num(fn(r)), 0);
  $('#sumStrip').innerHTML = `<div><small>Lots</small><b>${rows.length}</b></div><div><small>In stock</small><b>${ct(s(l => l.left))}</b></div><div><small>Stock value</small><b>${money(s(l => l.value), 1)}</b></div><div><small>Certified stones</small><b>${rows.filter(l => l.pu.diamond_type === 'certified' && l.left > 0).length}</b></div>`;
  // loose diamonds are tracked by shape: total carats in stock per shape
  const byShape = new Map();
  for (const l of D.lots.values()) if (l.left > 0 && l.pu.diamond_type !== 'certified') { const k = l.pu.shape || 'No shape'; const x = byShape.get(k) || { ct: 0, val: 0, n: 0 }; x.ct += l.left; x.val += l.value; x.n++; byShape.set(k, x); }
  const shapes = [...byShape].sort((a, b) => b[1].ct - a[1].ct);
  $('#looseSum').innerHTML = shapes.length ? `<div class="card-h"><h3>Loose stock by shape</h3><span class="muted small">Click a shape to filter</span></div>
    <div class="shape-sum">${shapes.map(([k, x]) => `<button type="button" data-shape="${esc(k === 'No shape' ? '' : k)}" class="${UI.stock.shape === k && UI.stock.type === 'loose' ? 'on' : ''}"><b>${esc(k)}</b><b>${ct(x.ct)}</b><span>${money(x.val, 1)} · avg ${money(x.val / x.ct, 1)}/ct · ${x.n} purchase${x.n === 1 ? '' : 's'}</span></button>`).join('')}</div>` : '';
  $('#looseSum').classList.toggle('hidden', !shapes.length);
  $('#list').innerHTML = renderTable(STOCK_COLS, rows, { totals: true, empty: S.purchases.length ? 'No lots match these filters.' : 'Your stock is empty. Every purchase you record shows up here.' });
}
ACT['export-stock'] = () => exportExcel(`Stock ${today()}`, [{ name: 'Stock', cols: STOCK_COLS, rows: stockRows(), totals: true }]);

/* =================== ROJMEL =================== */
PAGES.rojmel = function () {
  setActions(`<button class="btn ghost" data-act="export-roj">${icon('excel')} Excel</button><button class="btn primary" data-act="new-pay">${icon('plus')} New entry</button>`);
  const st = UI.roj;
  view().innerHTML = `<div class="filters roj-f" id="rojF">
    ${seg('rmode', [['day', 'Single day'], ['range', 'Date range']], st.mode)}
    <span class="day-nav ${st.mode === 'day' ? '' : 'hidden'}"><button class="icon-btn" data-d="-1" aria-label="Previous day">${icon('chevl')}</button><input type="date" data-f="date" value="${st.date}"><button class="icon-btn" data-d="1" aria-label="Next day">${icon('chev')}</button><button class="btn sm ghost" data-d="0">Today</button></span>
    <span class="rng ${st.mode === 'range' ? '' : 'hidden'}"><select data-f="range">${opts(RANGE_OPTS.filter(o => o[0] !== 'all'), st.range)}</select>
    <span class="custom-range ${st.range === 'custom' ? '' : 'hidden'}"><input type="date" data-f="from" value="${st.from}"><span>to</span><input type="date" data-f="to" value="${st.to}"></span></span>
  </div><div id="rojBody"></div>`;
  const F = $('#rojF');
  F.addEventListener('input', e => {
    if (e.target.name === 'rmode') { st.mode = e.target.value; PAGES.rojmel(); return; }
    const f = e.target.dataset.f; if (!f) return; st[f] = e.target.value;
    if (f === 'range') F.querySelector('.custom-range').classList.toggle('hidden', st.range !== 'custom');
    renderRoj();
  });
  F.addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; st.date = b.dataset.d === '0' ? today() : addDays(st.date, +b.dataset.d); F.querySelector('[data-f=date]').value = st.date; renderRoj(); });
  renderRoj();
};
function rojRange() { const st = UI.roj; return st.mode === 'day' ? [st.date, st.date] : rangeOf(st); }
function renderRoj() {
  const [f, t] = rojRange();
  const before = S.payments.filter(p => p.date < f).reduce((a, p) => a + (p.direction === 'in' ? 1 : -1) * num(p.amount), 0);
  const list = S.payments.filter(p => p.date >= f && p.date <= t).sort((a, b) => (a.date + a.created_at).localeCompare(b.date + b.created_at));
  const ins = list.filter(p => p.direction === 'in'), outs = list.filter(p => p.direction === 'out');
  const tIn = ins.reduce((a, p) => a + num(p.amount), 0), tOut = outs.reduce((a, p) => a + num(p.amount), 0);
  const close = before + tIn - tOut;
  const byMode = getModes().map(m => ({ m, i: ins.filter(p => p.mode === m).reduce((a, p) => a + num(p.amount), 0), o: outs.filter(p => p.mode === m).reduce((a, p) => a + num(p.amount), 0) })).filter(x => x.i || x.o);
  const line = p => `<li><div><b>${esc(p.party_id ? partyName(p.party_id) : p.category)}</b><span class="muted small">${p.party_id ? esc(p.category) + ' · ' : ''}${esc(p.mode)}${p.note ? ' · ' + esc(p.note) : ''}${UI.roj.mode === 'range' ? ' · ' + fdate(p.date) : ''}</span></div><b>${money(p.amount)}</b>${rowActs([['edit-pay', p.id, 'edit', 'Edit'], ['del-pay', p.id, 'trash', 'Delete', 'danger']])}</li>`;
  let days = '';
  if (UI.roj.mode === 'range') {
    const m = new Map(); list.forEach(p => { const x = m.get(p.date) || { i: 0, o: 0 }; x[p.direction === 'in' ? 'i' : 'o'] += num(p.amount); m.set(p.date, x); });
    let run = before;
    const rows = [...m.keys()].sort().map(d => { const x = m.get(d); const open = run; run += x.i - x.o; return { d, open, ...x, close: run }; });
    days = `<div class="card flush"><div class="card-h pad"><h3>Day-wise summary</h3></div>${renderTable([{ label: 'Date', t: 'date', get: r => r.d }, { label: 'Opening', t: 'money', get: r => r.open }, { label: 'Received', t: 'money', get: r => r.i, sum: true }, { label: 'Paid', t: 'money', get: r => r.o, sum: true }, { label: 'Closing', t: 'money', get: r => r.close }], rows, { totals: true, empty: 'No entries in this period.' })}</div>`;
  }
  $('#rojBody').innerHTML = `
  <section class="roj-sum">
    <div><small>Opening balance</small><b>${money(before)}</b></div>
    <div class="in"><small>Received (Jama)</small><b>+ ${money(tIn)}</b></div>
    <div class="out"><small>Paid (Udhar)</small><b>− ${money(tOut)}</b></div>
    <div class="close"><small>Closing balance</small><b>${money(close)}</b></div>
  </section>
  ${byMode.length ? `<div class="mode-row">${byMode.map(x => `<span><b>${esc(x.m)}</b> in ${money(x.i, 1)} · out ${money(x.o, 1)}</span>`).join('')}</div>` : ''}
  <section class="roj-cols">
    <div class="card"><div class="card-h"><h3 class="pos">Jama · Received</h3><span>${money(tIn)}</span></div>${ins.length ? `<ul class="roj-list">${ins.map(line).join('')}</ul>` : '<p class="muted pad">No money received.</p>'}<div class="add-row"><button class="btn ghost sm" data-act="new-pay" data-dir="in">${icon('plus')} Add receipt</button><button class="btn ghost sm" data-act="new-loan" data-cat="Loan taken">${icon('plus')} Loan taken</button></div></div>
    <div class="card"><div class="card-h"><h3 class="neg">Udhar · Paid</h3><span>${money(tOut)}</span></div>${outs.length ? `<ul class="roj-list">${outs.map(line).join('')}</ul>` : '<p class="muted pad">No money paid out.</p>'}<div class="add-row"><button class="btn ghost sm" data-act="new-pay" data-dir="out">${icon('plus')} Add payment / expense</button><button class="btn ghost sm" data-act="new-loan" data-cat="Loan given">${icon('plus')} Loan given</button></div></div>
  </section>${days}`;
}
ACT['export-roj'] = () => {
  const [f, t] = rojRange();
  const list = S.payments.filter(p => p.date >= f && p.date <= t).sort((a, b) => (a.date + a.created_at).localeCompare(b.date + b.created_at));
  exportExcel(`Rojmel ${f}${f !== t ? ' to ' + t : ''}`, [{ name: 'Rojmel', totals: true, rows: list, cols: [
    { label: 'Date', t: 'date', get: p => p.date, x: p => p.date }, { label: 'Party', t: 'text', get: p => p.party_id ? partyName(p.party_id) : '' }, { label: 'Category', t: 'text', get: p => p.category }, { label: 'Mode', t: 'text', get: p => p.mode },
    { label: 'Received', t: 'money', get: p => p.direction === 'in' ? p.amount : 0, sum: true }, { label: 'Paid', t: 'money', get: p => p.direction === 'out' ? p.amount : 0, sum: true }, { label: 'Note', t: 'text', get: p => p.note }] }]);
};

/* =================== PARTIES =================== */
PAGES.parties = function () {
  const st = UI.parties;
  setActions(st.tab === 'loans'
    ? `<button class="btn ghost" data-act="new-loan" data-cat="Loan given">${icon('plus')} Loan given</button><button class="btn primary" data-act="new-loan" data-cat="Loan taken">${icon('plus')} Loan taken</button>`
    : `<button class="btn primary" data-act="new-party">${icon('plus')} Add ${st.tab === 'broker' ? 'broker' : 'party'}</button>`);
  view().innerHTML = `<div class="filters">${seg('ptab', [['party', 'Customers & sellers'], ['broker', 'Brokers'], ['loans', 'Loans']], st.tab)}
    <label class="search">${icon('search')}<input type="search" id="pq" value="${esc(st.q)}" placeholder="Search name or phone…"></label></div><div class="card flush" id="list"></div>`;
  $('.filters').addEventListener('input', e => { if (e.target.name === 'ptab') { st.tab = e.target.value; PAGES.parties(); } else if (e.target.id === 'pq') { st.q = e.target.value; renderParties(); } });
  renderParties();
};
function renderParties() {
  const st = UI.parties;
  if (st.tab === 'loans') { renderLoans(); return; }
  const rows = S.parties.filter(p => p.type === st.tab && matchQ(st.q, p.name, p.phone)).sort((a, b) => a.name.localeCompare(b.name));
  if (st.tab === 'broker') {
    $('#list').innerHTML = renderTable([
      { label: 'Broker', t: 'html', get: p => `<button class="link-plain strong" data-act="khata" data-id="${p.id}">${esc(p.name)}</button>` },
      { label: 'Phone', t: 'text', get: p => p.phone },
      { label: 'Deals', t: 'num', get: p => brokerStats(p.id).deals },
      { label: 'Business', t: 'money', get: p => brokerStats(p.id).business },
      { label: 'Commission', t: 'money', get: p => brokerStats(p.id).commission },
      { label: 'Payable now', t: 'html', get: p => { const b = -(D.bal.get(p.id) || 0); return `<b class="${b > 0 ? 'neg' : ''}">${money(b)}</b>`; }, cls: 'r' },
      { label: '', t: 'html', get: p => rowActs([['khata', p.id, 'book', 'Open history'], ['edit-party', p.id, 'edit', 'Edit']]) }
    ], rows, { empty: 'No brokers yet. They are added automatically when you type a new broker name in a purchase or sale.' });
  } else {
    $('#list').innerHTML = renderTable([
      { label: 'Party', t: 'html', get: p => `<button class="link-plain strong" data-act="khata" data-id="${p.id}">${esc(p.name)}</button>` },
      { label: 'Phone', t: 'text', get: p => p.phone },
      { label: 'Sold to them', t: 'money', get: p => partyStats(p.id).sales },
      { label: 'Bought from them', t: 'money', get: p => partyStats(p.id).purchases },
      { label: 'Balance', t: 'html', get: p => { const b = D.bal.get(p.id) || 0; return Math.abs(b) < 0.01 ? '<span class="muted">Settled</span>' : `<b class="${b > 0 ? 'pos' : 'neg'}">${money(Math.abs(b))}</b><span class="muted small block">${b > 0 ? 'to receive' : 'to pay'}</span>`; }, cls: 'r' },
      { label: 'Loan', t: 'html', get: p => { const b = D.loanBal.get(p.id) || 0; return Math.abs(b) < 0.01 ? '<span class="muted">—</span>' : `<b class="${b > 0 ? 'pos' : 'neg'}">${money(Math.abs(b))}</b><span class="muted small block">${b > 0 ? 'lent · they owe you' : 'borrowed · you owe'}</span>`; }, cls: 'r' },
      { label: '', t: 'html', get: p => rowActs([['khata', p.id, 'book', 'Open khata'], ['edit-party', p.id, 'edit', 'Edit']]) }
    ], rows, { empty: 'No parties yet. They are added automatically when you type a new name in a purchase or sale.' });
  }
}

function loanRows() {
  const q = UI.parties.q;
  return S.parties.filter(p => S.payments.some(pm => pm.party_id === p.id && isLoan(pm)) && matchQ(q, p.name, p.phone))
    .map(p => ({ p, st: loanStats(p.id) })).sort((a, b) => Math.abs(b.st.balance) - Math.abs(a.st.balance));
}
function renderLoans() {
  const rows = loanRows();
  let owe = 0, owed = 0; rows.forEach(r => { if (r.st.balance < 0) owe += -r.st.balance; else owed += r.st.balance; });
  $('#list').innerHTML = `<div class="sum-strip flat"><div><small>You owe (loans taken)</small><b class="neg">${money(owe)}</b></div><div><small>Owed to you (loans given)</small><b class="pos">${money(owed)}</b></div><div><small>People</small><b>${rows.length}</b></div></div>` + renderTable([
    { label: 'Person', t: 'html', get: r => `<button class="link-plain strong" data-act="khata" data-id="${r.p.id}">${esc(r.p.name)}</button>${r.p.phone ? `<span class="muted small block">${esc(r.p.phone)}</span>` : ''}` },
    { label: 'Taken', t: 'money', get: r => r.st.taken }, { label: 'Repaid', t: 'money', get: r => r.st.repaid },
    { label: 'Given', t: 'money', get: r => r.st.given }, { label: 'Received back', t: 'money', get: r => r.st.back },
    { label: 'Balance', t: 'html', get: r => { const b = r.st.balance; return Math.abs(b) < 0.01 ? '<span class="chip st-paid">Settled</span>' : `<b class="${b > 0 ? 'pos' : 'neg'}">${money(Math.abs(b))}</b><span class="muted small block">${b > 0 ? 'they owe you' : 'you owe them'}</span>`; }, cls: 'r' },
    { label: 'Last entry', t: 'date', get: r => r.st.last },
    { label: '', t: 'html', get: r => { const b = r.st.balance; return `<div class="row-acts">${b < -0.009 ? `<button class="btn sm primary" data-act="loan-settle" data-id="${r.p.id}">Repay</button>` : b > 0.009 ? `<button class="btn sm primary" data-act="loan-settle" data-id="${r.p.id}">Receive back</button>` : ''}<button class="icon-btn sm" data-act="khata" data-id="${r.p.id}" title="History" aria-label="History">${icon('book')}</button></div>`; } }
  ], rows, { empty: 'No loans yet. Use “Loan taken” when you borrow money and “Loan given” when you lend money.' });
}
ACT['new-loan'] = d => paymentForm({ direction: d.cat === 'Loan taken' ? 'in' : 'out', category: d.cat, title: d.cat === 'Loan taken' ? 'Loan taken (money borrowed)' : 'Loan given (money lent)' });
ACT['loan-settle'] = d => {
  const b = D.loanBal.get(d.id) || 0;
  if (b < 0) paymentForm({ direction: 'out', party_id: d.id, amount: -b, category: 'Loan taken – repaid', title: 'Repay loan' });
  else paymentForm({ direction: 'in', party_id: d.id, amount: b, category: 'Loan given – received back', title: 'Loan received back' });
};

/* =====================================================================
   FORMS
   ===================================================================== */
function dealCalcHtml(c, kind, extra = {}) {
  const rows = [
    ['Gross (carat × rate)', money(c.gross)],
    c.discount_amt ? [`Discount${c.discount_type === 'pct' ? ` (${NFC.format(c.discount_value)}%)` : ''}`, '− ' + money(c.discount_amt)] : null,
    [kind === 'sale' ? 'Net receivable from customer' : 'Net payable to seller', `<b>${money(c.net_amount)}</b>`, 'tot'],
    c.broker_amt ? [`Broker commission (${NFC.format(c.broker_pct)}%)`, money(c.broker_amt)] : null,
    kind === 'purchase' && c.carat ? ['Your cost per carat', money((c.net_amount + c.broker_amt) / c.carat)] : null,
    kind === 'sale' && extra.cost != null ? ['Cost of these carats', '− ' + money(extra.cost)] : null,
    kind === 'sale' && extra.cost != null ? ['Profit on this sale', `<b class="${extra.profit >= 0 ? 'pos' : 'neg'}">${money(extra.profit)}</b>${c.net_amount ? ` <span class="muted small">(${(extra.profit / c.net_amount * 100).toFixed(1)}%)</span>` : ''}`, 'tot'] : null
  ].filter(Boolean);
  return rows.map(([a, b, cls]) => `<div class="${cls || ''}"><span>${a}</span><span>${b}</span></div>`).join('');
}
function wireDue(form) {
  const d = form.elements.date, days = form.elements.due_days, due = form.elements.due_date;
  days.addEventListener('input', () => { due.value = days.value !== '' && d.value ? addDays(d.value, days.value) : ''; });
  due.addEventListener('input', () => { days.value = due.value && d.value ? daysBetween(d.value, due.value) : ''; });
  d.addEventListener('input', () => { if (days.value !== '' && d.value) due.value = addDays(d.value, days.value); });
}
const dueFields = r => `<div class="field"><label>Payment terms (days)</label><input type="number" min="0" step="1" name="due_days" inputmode="numeric" value="${r.due_days ?? ''}" placeholder="e.g. 30"></div>
  <div class="field"><label>Due date</label><input type="date" name="due_date" value="${r.due_date || ''}"></div>`;
const discountField = r => `<div class="field"><label>Discount (optional)</label><div class="combo">${seg('discount_type', [['pct', '%'], ['amt', PREF.currency]], r.discount_type || 'pct')}<input type="number" step="any" min="0" name="discount_value" inputmode="decimal" value="${num(r.discount_value) || ''}" placeholder="0"></div></div>`;
const paidNowFields = (kind) => `<div class="field"><label>${kind === 'sale' ? 'Received now' : 'Paid now'} (optional)</label><input type="number" step="any" min="0" name="paid_now" inputmode="decimal" placeholder="0"></div>
  ${pickField({ name: 'paid_mode', label: 'Mode', list: getModes(), value: 'Cash', addText: 'Add new mode…' })}`;

/* ---------- Purchase form ---------- */
function purchaseForm(edit) {
  const r = edit || { date: today(), diamond_type: 'loose', discount_type: 'pct', due_days: 30, due_date: addDays(today(), 30) };
  const p = openPanel({
    title: edit ? `Edit purchase · ${lotName(edit)}` : 'New purchase', sub: edit ? '' : 'Goes into stock as a new lot', size: 'drawer',
    body: `<form class="form" novalidate>
      <div class="grid">
        <div class="field"><label>Date <b class="req">*</b></label><input type="date" name="date" value="${r.date}" required></div>
        <div class="field cert-only"><label>Lot / packet no.</label><input name="lot_no" value="${esc(r.lot_no || '')}" placeholder="${nextLotNo()} (auto)"></div>
        ${partyField({ name: 'seller', type: 'party', label: 'Seller (party)', required: true, value: r.seller_id })}
        ${partyField({ name: 'broker', type: 'broker', label: 'Broker (leave empty if direct)', value: r.broker_id, placeholder: 'Direct — no broker' })}
        <div class="field span2"><label>Diamond type</label>${seg('diamond_type', [['loose', 'Loose diamond'], ['certified', 'Certified diamond']], r.diamond_type)}</div>
        <div class="field cert-only"><label>Certificate lab</label><select name="cert_lab">${opts(LABS, r.cert_lab || 'IGI')}</select></div>
        <div class="field cert-only"><label>Certificate no. (optional)</label><input name="cert_no" value="${esc(r.cert_no || '')}" placeholder="e.g. LG5821947"></div>
        ${pickField({ name: 'shape', label: 'Shape (optional)', list: getShapes(), value: r.shape, blank: '— Not set —', addText: 'Add new shape…' })}
        <div class="field cert-only"><label>Size in mm (optional)</label><div class="mm"><input type="number" step="0.01" min="0" name="length_mm" inputmode="decimal" value="${num(r.length_mm) || ''}" placeholder="Length" aria-label="Length in mm"><span>×</span><input type="number" step="0.01" min="0" name="width_mm" inputmode="decimal" value="${num(r.width_mm) || ''}" placeholder="Width" aria-label="Width in mm"><em>mm</em></div></div>
        ${pickField({ name: 'color', label: 'Colour (optional)', list: getList('color'), value: r.color, blank: '— Not set —', addText: 'Add new colour…', cls: 'cert-only' })}
        ${pickField({ name: 'clarity', label: 'Clarity (optional)', list: getList('clarity'), value: r.clarity, blank: '— Not set —', addText: 'Add new clarity…', cls: 'cert-only' })}
        ${r.quality && !r.color && !r.clarity ? `<p class="hint span2 cert-only">Old description on this lot: <b>${esc(r.quality)}</b></p>` : ''}
        <div class="field"><label>Carat <b class="req">*</b></label><input type="number" step="0.001" min="0" name="carat" inputmode="decimal" value="${r.carat ?? ''}" required></div>
        <div class="field"><label>Price per carat <b class="req">*</b></label><input type="number" step="any" min="0" name="price_per_ct" inputmode="decimal" value="${r.price_per_ct ?? ''}" required></div>
        ${discountField(r)}
        <div class="field broker-only"><label>Broker commission %</label><input type="number" step="any" min="0" name="broker_pct" inputmode="decimal" value="${num(r.broker_pct) || ''}" placeholder="0"></div>
        ${dueFields(r)}
        ${edit ? '' : paidNowFields('purchase')}
        <div class="field span2"><label>Notes</label><input name="notes" value="${esc(r.notes || '')}"></div>
      </div>
      <div class="calc"></div>
      <div class="form-actions sticky"><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">${edit ? 'Save changes' : 'Save purchase'}</button></div>
    </form>`,
    onMount(el) {
      const form = el.querySelector('form');
      let brokerSet = !!r.broker_id;
      const upd = () => {
        const v = formData(form);
        form.classList.toggle('is-cert', v.diamond_type === 'certified');
        form.classList.toggle('has-broker', brokerSet);
        const c = calcDeal({ ...v, broker_id: brokerSet ? 'x' : null });
        form.querySelector('.calc').innerHTML = dealCalcHtml(c, 'purchase');
      };
      bindPartyField(el, 'seller');
      bindPartyField(el, 'broker', id => { brokerSet = !!id; upd(); });
      bindPicks(el);
      form.addEventListener('input', upd); wireDue(form); upd();
      form.addEventListener('submit', async e => {
        e.preventDefault();
        await busy(form.querySelector('[type=submit]'), async () => {
          const v = formData(form);
          if (!v.date) throw new Error('Please choose a date.');
          if (!(num(v.carat) > 0)) throw new Error('Please enter carat weight.');
          if (v.price_per_ct === '') throw new Error('Please enter price per carat.');
          if (edit) {
            const l = D.lots.get(edit.id); const used = r3(l.sold - l.saleRet + l.purRet);
            if (num(v.carat) < used) throw new Error(`${ct(used)} of this lot is already sold/returned. Carat cannot be less than that.`);
          }
          const seller_id = await resolvePartyField(el, 'seller', true, 'the seller');
          const broker_id = await resolvePartyField(el, 'broker', false);
          const c = calcDeal({ ...v, broker_id });
          const cert = v.diamond_type === 'certified';
          const lotNo = (cert && (v.lot_no || '').trim()) || (edit ? edit.lot_no : nextLotNo());
          if (S.purchases.some(x => x.lot_no.toLowerCase() === lotNo.toLowerCase() && (!edit || x.id !== edit.id))) throw new Error(`Lot number ${lotNo} already exists.`);
          const shape = await readPick(form, 'shape', 'shape');
          // loose diamonds are tracked by shape only
          const color = cert ? await readPick(form, 'color', 'color') : null;
          const clarity = cert ? await readPick(form, 'clarity', 'clarity') : null;
          if (!cert) { v.length_mm = ''; v.width_mm = ''; }
          const row = {
            date: v.date, lot_no: lotNo, seller_id, broker_id, diamond_type: v.diamond_type,
            shape, cert_lab: v.diamond_type === 'certified' ? v.cert_lab : null, cert_no: v.diamond_type === 'certified' ? (v.cert_no.trim() || null) : null,
            due_days: v.due_days === '' ? null : parseInt(v.due_days, 10), due_date: v.due_date || null, notes: v.notes.trim() || null, ...c
          };
          // newer columns are only sent when used, so older databases keep working
          if (color || clarity || (edit && (edit.color || edit.clarity))) { row.color = color; row.clarity = clarity; }
          if (v.length_mm !== '' || v.width_mm !== '' || (edit && (edit.length_mm != null || edit.width_mm != null))) {
            row.length_mm = v.length_mm === '' ? null : r2(v.length_mm);
            row.width_mm = v.width_mm === '' ? null : r2(v.width_mm);
          }
          const paidMode = edit ? null : (await readPick(form, 'paid_mode', 'mode')) || 'Cash';
          if (edit) await DB.update('purchases', edit.id, row);
          else {
            const saved = await DB.insert('purchases', row);
            if (num(v.paid_now) > 0) await DB.insert('payments', { date: v.date, direction: 'out', party_id: seller_id, category: 'Seller payment', mode: paidMode, amount: r2(v.paid_now), note: lotName(saved) });
          }
          p.close(); refresh(); toast(edit ? 'Purchase updated' : `Purchase saved · lot ${lotNo} added to stock`);
        });
      });
    }
  });
}

/* ---------- Sale form ---------- */
function saleForm(edit, presetLot) {
  const r = edit || { date: today(), discount_type: 'pct', due_days: 30, due_date: addDays(today(), 30), purchase_id: presetLot || '' };
  const si = edit ? D.saleInfo.get(edit.id) : null;
  const avail = l => r3(l.left + (edit && edit.purchase_id === l.pu.id ? num(edit.carat) - si.retCt : 0));
  const lots = [...D.lots.values()].filter(l => avail(l) > 0 || (edit && l.pu.id === edit.purchase_id)).sort((a, b) => lotLabel(a.pu).localeCompare(lotLabel(b.pu), undefined, { numeric: true }));
  if (!lots.length) { toast('No stock available. Record a purchase first.', 'err'); return; }
  const lotOpt = l => `<option value="${l.pu.id}" ${l.pu.id === r.purchase_id ? 'selected' : ''}>${esc(lotLabel(l.pu))} — ${ct(avail(l))} available</option>`;
  const p = openPanel({
    title: edit ? 'Edit sale' : 'New sale', sub: edit ? '' : 'Sell full or part of a lot from stock', size: 'drawer',
    body: `<form class="form" novalidate>
      <div class="grid">
        <div class="field span2"><label>Lot from stock <b class="req">*</b></label>
          ${lots.length > 8 ? `<input type="search" class="lot-search" placeholder="Filter lots…">` : ''}
          <select name="purchase_id" required ${si && si.retCt ? 'disabled' : ''}>${r.purchase_id ? '' : '<option value="">Choose a lot…</option>'}${lots.map(lotOpt).join('')}</select>
          <div class="lot-info"></div></div>
        <div class="field"><label>Date <b class="req">*</b></label><input type="date" name="date" value="${r.date}" required></div>
        <div class="field"><label>Sale type</label>${seg('via', [['direct', 'Direct'], ['broker', 'Through broker']], r.broker_id ? 'broker' : 'direct')}</div>
        ${partyField({ name: 'customer', type: 'party', label: 'Customer (party)', required: true, value: r.customer_id })}
        <div class="via-broker span2 grid-sub">${partyField({ name: 'broker', type: 'broker', label: 'Broker', value: r.broker_id })}
          <div class="field"><label>Broker commission %</label><input type="number" step="any" min="0" name="broker_pct" inputmode="decimal" value="${num(r.broker_pct) || ''}" placeholder="e.g. 1"></div></div>
        <div class="field"><label>Carat <b class="req">*</b> <span class="muted small max-ct"></span></label><div class="combo"><input type="number" step="0.001" min="0" name="carat" inputmode="decimal" value="${r.carat ?? ''}" required><button type="button" class="btn sm ghost all-ct">All</button></div></div>
        <div class="field"><label>Price per carat <b class="req">*</b></label><input type="number" step="any" min="0" name="price_per_ct" inputmode="decimal" value="${r.price_per_ct ?? ''}" required></div>
        ${discountField(r)}
        <div class="field"></div>
        ${dueFields(r)}
        ${edit ? '' : paidNowFields('sale')}
        <div class="field span2"><label>Notes</label><input name="notes" value="${esc(r.notes || '')}"></div>
      </div>
      <div class="calc"></div>
      <div class="form-actions sticky"><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">${edit ? 'Save changes' : 'Save sale'}</button></div>
    </form>`,
    onMount(el) {
      const form = el.querySelector('form');
      const sel = form.elements.purchase_id;
      const ls = form.querySelector('.lot-search');
      if (ls) ls.addEventListener('input', () => { const q = ls.value.toLowerCase(); [...sel.options].forEach(o => { o.hidden = !!o.value && !o.textContent.toLowerCase().includes(q); }); });
      const curLot = () => D.lots.get(sel.value);
      const upd = () => {
        const v = formData(form); const l = curLot();
        const viaB = form.querySelector('[name=via]:checked').value === 'broker';
        form.classList.toggle('has-broker', viaB);
        el.querySelector('.lot-info').innerHTML = l ? `<div class="lot-card">${typeChip(l.pu)}${l.pu.shape ? `<span>${esc(l.pu.shape)}</span>` : ''}${sizeTxt(l.pu) ? `<span>${esc(sizeTxt(l.pu))}</span>` : ''}${qualTxt(l.pu) ? `<span>${esc(qualTxt(l.pu))}</span>` : ''}<span>Available <b>${ct(avail(l))}</b></span><span>Cost <b>${money(l.costPct)}</b>/ct</span><span class="muted">from ${esc(partyName(l.pu.seller_id))}</span></div>` : '';
        el.querySelector('.max-ct').textContent = l ? `(max ${NFC.format(avail(l))})` : '';
        const c = calcDeal({ ...v, broker_id: viaB ? 'x' : null });
        const cost = l ? r2(c.carat * l.costPct) : null;
        form.querySelector('.calc').innerHTML = dealCalcHtml(c, 'sale', { cost, profit: cost == null ? 0 : r2(c.net_amount - c.broker_amt - cost) });
      };
      form.querySelector('.all-ct').onclick = () => { const l = curLot(); if (l) { form.elements.carat.value = avail(l); upd(); } };
      bindPartyField(el, 'customer'); bindPartyField(el, 'broker', () => upd()); bindPicks(el);
      form.addEventListener('input', upd); form.addEventListener('change', upd); wireDue(form); upd();
      form.addEventListener('submit', async e => {
        e.preventDefault();
        await busy(form.querySelector('[type=submit]'), async () => {
          const v = formData(form); const l = curLot();
          if (sel.disabled && edit) v.purchase_id = edit.purchase_id;
          if (!l) throw new Error('Please choose a lot from stock.');
          if (!v.date) throw new Error('Please choose a date.');
          const c0 = num(v.carat);
          if (!(c0 > 0)) throw new Error('Please enter carat weight.');
          if (c0 > avail(l) + 0.0005) throw new Error(`Only ${ct(avail(l))} available in ${lotName(l.pu)}.`);
          if (si && c0 < si.retCt) throw new Error(`${ct(si.retCt)} of this sale was returned; carat cannot be less than that.`);
          if (v.price_per_ct === '') throw new Error('Please enter price per carat.');
          const viaB = v.via === 'broker';
          const customer_id = await resolvePartyField(el, 'customer', true, 'the customer');
          const broker_id = viaB ? await resolvePartyField(el, 'broker', true, 'the broker name (or choose Direct)') : null;
          const c = calcDeal({ ...v, broker_id });
          const paidMode = edit ? null : (await readPick(form, 'paid_mode', 'mode')) || 'Cash';
          const row = { date: v.date, purchase_id: l.pu.id, customer_id, broker_id, due_days: v.due_days === '' ? null : parseInt(v.due_days, 10), due_date: v.due_date || null, notes: v.notes.trim() || null, ...c };
          if (edit) await DB.update('sales', edit.id, row);
          else {
            await DB.insert('sales', row);
            if (num(v.paid_now) > 0) await DB.insert('payments', { date: v.date, direction: 'in', party_id: customer_id, category: 'Customer payment', mode: paidMode, amount: r2(v.paid_now), note: lotName(l.pu) });
          }
          p.close(); refresh(); toast(edit ? 'Sale updated' : 'Sale saved');
        });
      });
    }
  });
}

/* ---------- Payment / rojmel entry ---------- */
function paymentForm({ edit = null, direction = 'in', party_id = null, amount = '', category = null, note = '', title = null } = {}) {
  const r = edit || { date: today(), direction, party_id, amount, category: category || (direction === 'in' ? 'Customer payment' : 'Seller payment'), mode: 'Cash', note };
  const pt = r.party_id && D.P.get(r.party_id) ? D.P.get(r.party_id).type : null;
  const catList = dir => { const l = dir === 'in' ? CATS_IN : CATS_OUT; return r.category && r.direction === dir && !l.includes(r.category) ? [...l, r.category] : l; };
  const catOpts = dir => opts(catList(dir), r.category);
  const p = openPanel({
    title: edit ? 'Edit entry' : title || (party_id ? (direction === 'in' ? 'Receive payment' : 'Make payment') : 'New rojmel entry'), size: 'modal',
    sub: party_id ? `${esc(partyName(party_id))} · balance ${money(Math.abs(D.bal.get(party_id) || 0))} ${(D.bal.get(party_id) || 0) >= 0 ? 'to receive' : 'to pay'}` : '',
    body: `<form class="form" novalidate><div class="grid">
      <div class="field span2"><label>Type</label>${seg('direction', [['in', 'Money received (Jama)'], ['out', 'Money paid (Udhar)']], r.direction)}</div>
      <div class="field"><label>Date <b class="req">*</b></label><input type="date" name="date" value="${r.date}" required></div>
      <div class="field"><label>Category</label><select name="category">${catOpts(r.direction)}</select></div>
      <div class="loan-tip span2 hint"></div>
      <div class="pay-party span2">${partyField({ name: 'party', type: 'party', label: 'Party (optional)', value: pt === 'party' ? r.party_id : null })}</div>
      <div class="pay-broker span2">${partyField({ name: 'pbroker', type: 'broker', label: 'Broker', value: pt === 'broker' ? r.party_id : null })}</div>
      <div class="field"><label>Amount <b class="req">*</b></label><input type="number" step="any" min="0" name="amount" inputmode="decimal" value="${r.amount === '' ? '' : r2(r.amount)}" required></div>
      ${pickField({ name: 'mode', label: 'Mode', list: getModes(), value: r.mode, addText: 'Add new mode…' })}
      <div class="field span2"><label>Note</label><input name="note" value="${esc(r.note || '')}" placeholder="Cheque no., reference, purpose…"></div>
    </div><div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">Save entry</button></div></form>`,
    onMount(el) {
      const form = el.querySelector('form');
      const LOAN_TIPS = { 'Loan taken': 'You borrowed money — it shows as owed BY you to this person.', 'Loan taken – repaid': 'You are paying back money you borrowed.', 'Loan given': 'You lent money — it shows as owed TO you by this person.', 'Loan given – received back': 'This person is paying back money you lent them.' };
      const upd = () => {
        const cat = form.elements.category.value, isB = cat === 'Broker commission', loan = !!LOAN_TIPS[cat];
        el.querySelector('.pay-party').classList.toggle('hidden', isB); el.querySelector('.pay-broker').classList.toggle('hidden', !isB);
        el.querySelector('.pay-party label').innerHTML = loan ? 'Person <b class="req">*</b>' : 'Party (optional)';
        const tip = el.querySelector('.loan-tip'); tip.textContent = LOAN_TIPS[cat] || ''; tip.classList.toggle('hidden', !loan);
        const pid = findParty(el.querySelector('[name=party_text]').value, 'party');
        if (loan && pid) { const lb = D.loanBal.get(pid.id) || 0; if (Math.abs(lb) > 0.009) tip.textContent += ` Current loan: ${lb > 0 ? 'they owe you' : 'you owe them'} ${PREF.currency}${NF2.format(Math.abs(lb))}.`; }
      };
      form.addEventListener('change', e => { if (e.target.name === 'direction') { form.elements.category.innerHTML = opts(catList(e.target.value), ''); } upd(); });
      form.addEventListener('input', e => { if (e.target.name === 'party_text') upd(); });
      bindPartyField(el, 'party'); bindPartyField(el, 'pbroker'); bindPicks(el); upd();
      form.addEventListener('submit', async e => {
        e.preventDefault();
        await busy(form.querySelector('[type=submit]'), async () => {
          const v = formData(form);
          if (!(num(v.amount) > 0)) throw new Error('Please enter an amount.');
          const isB = v.category === 'Broker commission';
          const loan = LOAN_IN.includes(v.category) || LOAN_OUT.includes(v.category);
          const pid = isB ? await resolvePartyField(el, 'pbroker', true, 'the broker') : await resolvePartyField(el, 'party', loan, 'the person for this loan');
          const mode = (await readPick(form, 'mode', 'mode')) || 'Cash';
          const row = { date: v.date, direction: v.direction, party_id: pid, category: v.category, mode, amount: r2(v.amount), note: v.note.trim() || null };
          if (edit) await DB.update('payments', edit.id, row); else await DB.insert('payments', row);
          p.close(); refresh(); toast(v.direction === 'in' ? 'Receipt saved' : 'Payment saved');
        });
      });
    }
  });
}

/* ---------- Returns ---------- */
function returnForm(kind, id) {
  let max, rate, title, sub;
  if (kind === 'sale') {
    const si = D.saleInfo.get(id); const s = si.s;
    max = r3(num(s.carat) - si.retCt); rate = num(s.net_amount) / (num(s.carat) || 1);
    title = 'Customer return'; sub = `${esc(partyName(s.customer_id))} · ${esc(lotLabel(si.lot && si.lot.pu))} · sold ${ct(s.carat)}`;
  } else {
    const l = D.lots.get(id); max = l.left; rate = num(l.pu.net_amount) / (num(l.pu.carat) || 1);
    title = 'Return to seller'; sub = `${esc(partyName(l.pu.seller_id))} · ${esc(lotLabel(l.pu))}`;
  }
  if (!(max > 0)) { toast(kind === 'sale' ? 'Everything from this sale has already been returned.' : 'Nothing left in stock to return for this lot.', 'err'); return; }
  const p = openPanel({
    title, sub, size: 'modal',
    body: `<form class="form" novalidate><div class="grid">
      <div class="field"><label>Date</label><input type="date" name="date" value="${today()}"></div>
      <div class="field"><label>Carat returned <span class="muted small">(max ${NFC.format(max)})</span></label><input type="number" step="0.001" min="0" max="${max}" name="carat" value="${max}" inputmode="decimal"></div>
      <div class="field"><label>Amount</label><input type="number" step="any" min="0" name="amount" value="${r2(max * rate)}" inputmode="decimal"><span class="hint">Auto: ${money(rate)}/ct (the deal's net rate). You can change it.</span></div>
      <div class="field"><label>Reason</label><input name="reason" placeholder="e.g. colour mismatch"></div>
    </div>
    <p class="hint">${kind === 'sale' ? 'The carats go back into stock, the customer\'s balance goes down, and any broker commission is reduced proportionally.' : 'The carats leave your stock and the amount you owe the seller goes down.'}</p>
    <div class="form-actions"><button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">Save return</button></div></form>`,
    onMount(el) {
      const form = el.querySelector('form');
      form.elements.carat.addEventListener('input', () => { form.elements.amount.value = r2(num(form.elements.carat.value) * rate); });
      form.addEventListener('submit', async e => {
        e.preventDefault();
        await busy(form.querySelector('[type=submit]'), async () => {
          const v = formData(form); const c = num(v.carat);
          if (!(c > 0) || c > max + 0.0005) throw new Error(`Carat must be between 0 and ${NFC.format(max)}.`);
          await DB.insert('returns', { date: v.date || today(), kind, ref_id: id, carat: r3(c), amount: r2(v.amount), reason: v.reason.trim() || null });
          p.close(); refresh(); toast('Return recorded');
        });
      });
    }
  });
}

/* ---------- Party edit ---------- */
function partyForm(edit, type) {
  const r = edit || { type: type || 'party', name: '', phone: '', notes: '' };
  const used = edit && D.entries.some(e => e.pid === edit.id);
  const p = openPanel({
    title: edit ? 'Edit ' + (r.type === 'broker' ? 'broker' : 'party') : 'Add ' + (r.type === 'broker' ? 'broker' : 'party'), size: 'modal',
    body: `<form class="form" novalidate><div class="grid">
      <div class="field span2"><label>Name <b class="req">*</b></label><input name="name" value="${esc(r.name)}" required></div>
      <div class="field"><label>Phone</label><input type="tel" name="phone" value="${esc(r.phone || '')}"></div>
      <div class="field"><label>Type</label><select name="type" ${used ? 'disabled' : ''}>${opts([['party', 'Customer / seller'], ['broker', 'Broker']], r.type)}</select></div>
      <div class="field span2"><label>Notes</label><input name="notes" value="${esc(r.notes || '')}" placeholder="Address, GST no., bank details…"></div>
    </div><div class="form-actions">${edit && !used ? `<button type="button" class="btn danger ghost left" data-del>Delete</button>` : ''}<button type="button" class="btn ghost" data-close>Cancel</button><button type="submit" class="btn primary">Save</button></div></form>`,
    onMount(el) {
      const form = el.querySelector('form');
      const del = el.querySelector('[data-del]');
      if (del) del.onclick = async () => { if (await confirmDialog(`Delete <b>${esc(r.name)}</b>?`)) { await busy(null, async () => { await DB.remove('parties', edit.id); p.close(); openPanels.slice().forEach(x => x.close()); refresh(); toast('Deleted'); }); } };
      form.addEventListener('submit', async e => {
        e.preventDefault();
        await busy(form.querySelector('[type=submit]'), async () => {
          const v = formData(form); if (!v.name.trim()) throw new Error('Please enter a name.');
          const row = { name: v.name.trim(), phone: v.phone.trim() || null, notes: v.notes.trim() || null };
          if (!used) row.type = v.type || r.type;
          if (edit) await DB.update('parties', edit.id, row); else await DB.insert('parties', row);
          p.close(); openPanels.slice().forEach(x => x.close()); refresh(); toast('Saved');
        });
      });
    }
  });
}

/* ---------- Khata (party ledger) ---------- */
function khataRows(pid, f, t) {
  const all = D.entries.filter(e => e.pid === pid);
  let run = 0; const rows = [];
  let opening = 0;
  for (const e of all) { if (e.date < f) { opening += e.debit - e.credit; continue; } if (e.date > t) continue; }
  run = opening;
  for (const e of all) { if (e.date < f || e.date > t) continue; run += e.debit - e.credit; rows.push({ ...e, bal: r2(run) }); }
  return { opening: r2(opening), rows, closing: r2(run) };
}
const balTxt = b => Math.abs(b) < 0.01 ? 'Settled' : `${money(Math.abs(b))} ${b > 0 ? 'Dr · to receive' : 'Cr · to pay'}`;
const KHATA_COLS = [
  { label: 'Date', t: 'date', get: e => e.date },
  { label: 'Entry', t: 'text', get: e => e.kind },
  { label: 'Details', t: 'text', get: e => e.desc },
  { label: 'Debit (Dr)', t: 'money', get: e => e.debit || 0, sum: true },
  { label: 'Credit (Cr)', t: 'money', get: e => e.credit || 0, sum: true },
  { label: 'Balance', t: 'html', get: e => `<span class="${e.bal > 0 ? 'pos' : e.bal < 0 ? 'neg' : ''}">${balTxt(e.bal)}</span>`, x: e => e.bal }
];
function openKhata(pid) {
  const pt = D.P.get(pid); if (!pt) return;
  let rng = 'all', from = '', to = '';
  const isB = pt.type === 'broker';
  openPanel({
    title: pt.name, sub: `${isB ? 'Broker' : 'Party'}${pt.phone ? ' · ' + esc(pt.phone) : ''}${pt.notes ? ' · ' + esc(pt.notes) : ''}`, size: 'drawer wide',
    body: `<div class="khata-top"></div>
      <div class="filters tight"><select data-k="rng">${opts(RANGE_OPTS, 'all')}</select><span class="custom-range hidden"><input type="date" data-k="from"><span>to</span><input type="date" data-k="to"></span>
      <span class="grow"></span>
      ${isB ? `<button class="btn sm primary" data-kp="out">${icon('pay')} Pay commission</button>` : `<button class="btn sm primary" data-kp="in">${icon('pay')} Receive</button><button class="btn sm ghost" data-kp="out">${icon('pay')} Pay</button>`}
      <button class="btn sm ghost" data-kx>${icon('excel')} Excel</button><button class="btn sm ghost" data-act="edit-party" data-id="${pid}">${icon('edit')} Edit</button></div>
      <div class="khata-body"></div>`,
    onMount(el, api) {
      const draw = () => {
        const [f, t] = rng === 'custom' ? [from || '2000-01-01', to || '2100-12-31'] : presetRange(rng);
        const k = khataRows(pid, f, t);
        const loanB = D.loanBal.get(pid) || 0;
        const bal = (D.bal.get(pid) || 0) + loanB;
        const loanCell = Math.abs(loanB) > 0.009 ? `<div><small>Loan</small><b class="${loanB > 0 ? 'pos' : 'neg'}">${money(Math.abs(loanB), 1)}</b><span class="muted small">${loanB > 0 ? 'they owe you' : 'you owe them'}</span></div>` : '';
        let top;
        if (isB) { const st = brokerStats(pid, f, t); top = `<div class="sum-strip"><div><small>Deals</small><b>${st.deals}</b></div><div><small>Carats</small><b>${ct(st.carat)}</b></div><div><small>Business</small><b>${money(st.business, 1)}</b></div><div><small>Commission</small><b>${money(st.commission - st.reversed, 1)}</b></div><div><small>Paid</small><b>${money(st.paid, 1)}</b></div>${loanCell}<div class="hl"><small>Payable now</small><b class="${-bal > 0 ? 'neg' : ''}">${money(-bal)}</b></div></div>`; }
        else { const st = partyStats(pid, f, t); top = `<div class="sum-strip"><div><small>Sold to them</small><b>${money(st.sales, 1)}</b></div><div><small>Bought from them</small><b>${money(st.purchases, 1)}</b></div><div><small>Received</small><b>${money(st.received, 1)}</b></div><div><small>Paid</small><b>${money(st.paid, 1)}</b></div><div><small>Profit earned</small><b class="pos">${money(st.profit, 1)}</b></div>${loanCell}<div class="hl"><small>Balance now</small><b class="${bal > 0 ? 'pos' : bal < 0 ? 'neg' : ''}">${money(Math.abs(bal))}</b><span class="muted small">${Math.abs(bal) < 0.01 ? 'Settled' : bal > 0 ? 'Dr · to receive' : 'Cr · to pay'}</span></div></div>`; }
        el.querySelector('.khata-top').innerHTML = top;
        el.querySelector('.khata-body').innerHTML = `${rng !== 'all' ? `<p class="muted small pad-x">Opening balance: <b>${balTxt(k.opening)}</b></p>` : ''}
          ${renderTable(KHATA_COLS, k.rows, { totals: true, empty: 'No entries in this period.' })}
          <p class="muted small pad-x">Closing balance: <b>${balTxt(k.closing)}</b>. Dr = they owe you · Cr = you owe them.</p>`;
        return { k, f, t };
      };
      el.addEventListener('input', e => { const k = e.target.dataset.k; if (!k) return; if (k === 'rng') { rng = e.target.value; el.querySelector('.custom-range').classList.toggle('hidden', rng !== 'custom'); } if (k === 'from') from = e.target.value; if (k === 'to') to = e.target.value; draw(); });
      el.addEventListener('click', e => {
        const kp = e.target.closest('[data-kp]');
        if (kp) { const bal = D.bal.get(pid) || 0; const dir = kp.dataset.kp; paymentForm({ direction: dir, party_id: pid, amount: dir === 'in' ? Math.max(0, bal) || '' : Math.max(0, -bal) || '', category: isB ? 'Broker commission' : (dir === 'in' ? 'Customer payment' : 'Seller payment') }); }
        if (e.target.closest('[data-kx]')) { const { k, f, t } = draw(); exportExcel(`Khata ${pt.name} ${rng === 'all' ? 'all' : f + ' to ' + t}`, [{ name: 'Khata', cols: KHATA_COLS, rows: k.rows, totals: true }]); }
      });
      api.redraw = draw; draw();
    }
  });
}

/* ---------- Lot detail ---------- */
function openLot(id) {
  const l = D.lots.get(id); if (!l) return; const pu = l.pu;
  const sales = l.sales.map(s => D.saleInfo.get(s.id));
  openPanel({
    title: pu.diamond_type === 'certified' ? `Lot ${pu.lot_no}` : `${pu.shape || 'Loose'} · loose`, sub: `${pu.diamond_type === 'certified' ? 'Certified' : 'Loose'}${pu.shape ? ' · ' + esc(pu.shape) : ''}${sizeTxt(pu) ? ' · ' + esc(sizeTxt(pu)) : ''}${qualTxt(pu) ? ' · ' + esc(qualTxt(pu)) : ''}`, size: 'drawer wide',
    body: `<div class="sum-strip"><div><small>Bought</small><b>${ct(pu.carat)}</b></div><div><small>Sold (net)</small><b>${ct(l.sold - l.saleRet)}</b></div><div><small>Returned to seller</small><b>${ct(l.purRet)}</b></div><div class="hl"><small>In stock</small><b>${ct(l.left)}</b></div><div><small>Cost / ct</small><b>${money(l.costPct)}</b></div><div><small>Profit so far</small><b class="${l.profit >= 0 ? 'pos' : 'neg'}">${money(l.profit)}</b></div></div>
      <dl class="info">
        <div><dt>Purchase date</dt><dd>${fdate(pu.date)}</dd></div><div><dt>Seller</dt><dd><button class="link-plain" data-act="khata" data-id="${pu.seller_id}">${esc(partyName(pu.seller_id))}</button></dd></div>
        <div><dt>Broker</dt><dd>${pu.broker_id ? esc(partyName(pu.broker_id)) + ` (${NFC.format(pu.broker_pct)}% · ${money(pu.broker_amt)})` : 'Direct'}</dd></div>
        <div><dt>Certificate</dt><dd>${pu.diamond_type === 'certified' ? esc((pu.cert_lab || '') + ' ' + (pu.cert_no || '—')) : '—'}</dd></div>
        <div><dt>Colour · clarity</dt><dd>${esc(qualTxt(pu) || '—')}</dd></div><div><dt>Size</dt><dd>${esc(sizeTxt(pu) || '—')}</dd></div>
        <div><dt>Rate / ct</dt><dd>${money(pu.price_per_ct)}</dd></div><div><dt>Gross · discount</dt><dd>${money(pu.gross)} · ${money(pu.discount_amt)}</dd></div>
        <div><dt>Net amount</dt><dd><b>${money(pu.net_amount)}</b></dd></div><div><dt>Payment</dt><dd>${chip(D.billOf.get('purchase:' + id).status)}</dd></div>
      </dl>
      <h3 class="sec">Sales from this lot</h3>
      ${renderTable([{ label: 'Date', t: 'date', get: x => x.s.date }, { label: 'Customer', t: 'text', get: x => partyName(x.s.customer_id) }, { label: 'Carat', t: 'ct', get: x => x.s.carat, sum: true }, { label: 'Rate / ct', t: 'money', get: x => x.s.price_per_ct }, { label: 'Net', t: 'money', get: x => x.s.net_amount, sum: true }, { label: 'Returned', t: 'ct', get: x => x.retCt, sum: true }, { label: 'Profit', t: 'money', get: x => x.profit, sum: true }], sales, { totals: sales.length > 1, empty: 'Nothing sold from this lot yet.' })}
      <h3 class="sec">Returns</h3>
      ${renderTable([{ label: 'Date', t: 'date', get: r => r.date }, { label: 'Type', t: 'text', get: r => r.kind === 'sale' ? 'Customer return' : 'Returned to seller' }, { label: 'Carat', t: 'ct', get: r => r.carat }, { label: 'Amount', t: 'money', get: r => r.amount }, { label: 'Reason', t: 'text', get: r => r.reason }, { label: '', t: 'html', get: r => rowActs([['del-ret', r.id, 'trash', 'Delete return', 'danger']]) }], l.returns, { empty: 'No returns.' })}
      <div class="form-actions">${l.left > 0 ? `<button class="btn ghost" data-act="ret-pur" data-id="${id}">${icon('ret')} Return to seller</button><button class="btn primary" data-act="sell-lot" data-id="${id}">Sell from this lot</button>` : ''}</div>`
  });
}

/* =====================================================================
   ACTIONS
   ===================================================================== */
ACT['new-purchase'] = () => purchaseForm();
ACT['new-sale'] = () => saleForm();
ACT['sell-lot'] = d => { openPanels.slice().forEach(x => x.close()); saleForm(null, d.id); };
ACT['edit-pur'] = d => purchaseForm(S.purchases.find(x => x.id === d.id));
ACT['edit-sale'] = d => saleForm(S.sales.find(x => x.id === d.id));
ACT['pay-pur'] = d => { const b = D.billOf.get('purchase:' + d.id); paymentForm({ direction: 'out', party_id: b.party_id, amount: b.balance > 0 ? b.balance : '', category: 'Seller payment', note: lotName(b.ref) }); };
ACT['pay-sale'] = d => { const b = D.billOf.get('sale:' + d.id); const l = D.lots.get(b.ref.purchase_id); paymentForm({ direction: 'in', party_id: b.party_id, amount: b.balance > 0 ? b.balance : '', category: 'Customer payment', note: l ? lotName(l.pu) : '' }); };
ACT['ret-pur'] = d => returnForm('purchase', d.id);
ACT['ret-sale'] = d => returnForm('sale', d.id);
ACT['new-pay'] = d => paymentForm({ direction: d.dir || 'in' });
ACT['edit-pay'] = d => paymentForm({ edit: S.payments.find(x => x.id === d.id) });
ACT['khata'] = d => openKhata(d.id);
ACT['lot'] = d => openLot(d.id);
ACT['new-party'] = () => partyForm(null, UI.parties.tab);
ACT['edit-party'] = d => partyForm(S.parties.find(x => x.id === d.id));
ACT['del-pur'] = async d => {
  const l = D.lots.get(d.id);
  if (l.sales.length || l.returns.length) { toast('This lot has sales or returns. Delete those first.', 'err'); return; }
  if (!(await confirmDialog(`Delete purchase <b>${esc(lotName(l.pu))}</b> (${ct(l.pu.carat)} from ${esc(partyName(l.pu.seller_id))})? Payments already recorded stay in the rojmel.`))) return;
  await busy(null, async () => { await DB.remove('purchases', d.id); refresh(); toast('Purchase deleted'); });
};
ACT['del-sale'] = async d => {
  const si = D.saleInfo.get(d.id);
  if (si.returns.length) { toast('This sale has returns. Delete the return first (open the lot).', 'err'); return; }
  if (!(await confirmDialog(`Delete sale of <b>${ct(si.s.carat)}</b> to <b>${esc(partyName(si.s.customer_id))}</b>? The carats go back into stock. Payments already recorded stay in the rojmel.`))) return;
  await busy(null, async () => { await DB.remove('sales', d.id); refresh(); toast('Sale deleted'); });
};
ACT['del-pay'] = async d => {
  const pm = S.payments.find(x => x.id === d.id);
  if (!(await confirmDialog(`Delete this ${pm.direction === 'in' ? 'receipt' : 'payment'} of <b>${money(pm.amount)}</b>?`))) return;
  await busy(null, async () => { await DB.remove('payments', d.id); refresh(); toast('Entry deleted'); });
};
ACT['del-ret'] = async d => {
  if (!(await confirmDialog('Delete this return? Stock and balances will be recalculated.'))) return;
  await busy(null, async () => { await DB.remove('returns', d.id); openPanels.slice().forEach(x => x.close()); refresh(); toast('Return deleted'); });
};
ACT['seed'] = async (d, btn) => { await busy(btn, async () => { await seedDemo(); refresh(); toast('Sample data loaded'); }); };
