'use strict';
/* =====================================================================
   Reports page — every report is filterable and exports to Excel
   ===================================================================== */
UI.rep = { type: 'summary', range: 'month', from: '', to: '', group: 'day', party: '', broker: '', dtype: '', shape: '', color: '', clarity: '' };

const REPORTS = [
  ['summary', 'Summary (day / week / month / year)'],
  ['purchases', 'Purchase register'],
  ['sales', 'Sales register & profit'],
  ['brokers', 'Broker-wise summary'],
  ['customers', 'Customer-wise sales'],
  ['sellers', 'Seller-wise purchases'],
  ['ledger', 'Party ledger (khata)'],
  ['outstanding', 'Outstanding & overdue (ageing)'],
  ['shape', 'Shape & type-wise'],
  ['stock', 'Stock report'],
  ['returns', 'Returns report'],
  ['loans', 'Loans taken & given'],
  ['rojmel', 'Rojmel / cash book']
];

function lotOfDeal(kind, d) { return kind === 'purchase' ? d : (D.lots.get(d.purchase_id) || {}).pu; }
function dealMatch(kind, d) {
  const st = UI.rep; const pu = lotOfDeal(kind, d) || {};
  if (st.party && (kind === 'purchase' ? d.seller_id : d.customer_id) !== st.party) return false;
  if (st.broker && d.broker_id !== st.broker) return false;
  if (st.dtype && pu.diamond_type !== st.dtype) return false;
  if (st.shape && pu.shape !== st.shape) return false;
  if (st.color && pu.color !== st.color) return false;
  if (st.clarity && pu.clarity !== st.clarity) return false;
  return true;
}
const inRange = (d, f, t) => d >= f && d <= t;
const sumBy = (arr, fn) => arr.reduce((a, x) => a + num(fn(x)), 0);

const PUR_COLS = [
  { label: 'Date', t: 'date', get: p => p.date, x: p => p.date },
  { label: 'Lot', t: 'text', get: p => lotName(p) },
  { label: 'Seller', t: 'text', get: p => partyName(p.seller_id) },
  { label: 'Broker', t: 'text', get: p => p.broker_id ? partyName(p.broker_id) : 'Direct' },
  { label: 'Type', t: 'text', get: p => p.diamond_type === 'certified' ? 'Certified' : 'Loose' },
  { label: 'Certificate', t: 'text', get: p => p.diamond_type === 'certified' ? `${p.cert_lab || ''} ${p.cert_no || ''}`.trim() : '' },
  { label: 'Shape', t: 'text', get: p => p.shape },
  { label: 'Size (mm)', t: 'text', get: p => sizeTxt(p).replace(' mm', '') },
  { label: 'Colour', t: 'text', get: p => p.color || (p.clarity ? '' : p.quality) },
  { label: 'Clarity', t: 'text', get: p => p.clarity },
  { label: 'Carat', t: 'ct', get: p => p.carat, sum: true },
  { label: 'Rate / ct', t: 'money', get: p => p.price_per_ct },
  { label: 'Gross', t: 'money', get: p => p.gross, sum: true },
  { label: 'Discount', t: 'money', get: p => p.discount_amt, sum: true },
  { label: 'Net amount', t: 'money', get: p => p.net_amount, sum: true },
  { label: 'Commission', t: 'money', get: p => p.broker_amt, sum: true },
  { label: 'Paid', t: 'money', get: p => D.billOf.get('purchase:' + p.id).paid, sum: true },
  { label: 'Balance', t: 'money', get: p => D.billOf.get('purchase:' + p.id).balance, sum: true },
  { label: 'Due date', t: 'date', get: p => p.due_date, x: p => p.due_date || '' },
  { label: 'Status', t: 'text', get: p => D.billOf.get('purchase:' + p.id).status.t }
];
const SALE_COLS = [
  { label: 'Date', t: 'date', get: s => s.date, x: s => s.date },
  { label: 'Lot', t: 'text', get: s => lotName(lotOfDeal('sale', s)) },
  { label: 'Customer', t: 'text', get: s => partyName(s.customer_id) },
  { label: 'Broker', t: 'text', get: s => s.broker_id ? partyName(s.broker_id) : 'Direct' },
  { label: 'Type', t: 'text', get: s => ((lotOfDeal('sale', s) || {}).diamond_type === 'certified' ? 'Certified' : 'Loose') },
  { label: 'Shape', t: 'text', get: s => (lotOfDeal('sale', s) || {}).shape },
  { label: 'Size (mm)', t: 'text', get: s => sizeTxt(lotOfDeal('sale', s)).replace(' mm', '') },
  { label: 'Colour', t: 'text', get: s => (lotOfDeal('sale', s) || {}).color },
  { label: 'Clarity', t: 'text', get: s => (lotOfDeal('sale', s) || {}).clarity },
  { label: 'Carat', t: 'ct', get: s => s.carat, sum: true },
  { label: 'Rate / ct', t: 'money', get: s => s.price_per_ct },
  { label: 'Gross', t: 'money', get: s => s.gross, sum: true },
  { label: 'Discount', t: 'money', get: s => s.discount_amt, sum: true },
  { label: 'Net amount', t: 'money', get: s => s.net_amount, sum: true },
  { label: 'Commission %', t: 'pct', get: s => s.broker_pct },
  { label: 'Commission', t: 'money', get: s => s.broker_amt, sum: true },
  { label: 'Returned ct', t: 'ct', get: s => D.saleInfo.get(s.id).retCt, sum: true },
  { label: 'Cost', t: 'money', get: s => D.saleInfo.get(s.id).cost, sum: true },
  { label: 'Profit', t: 'money', get: s => D.saleInfo.get(s.id).profit, sum: true },
  { label: 'Received', t: 'money', get: s => D.billOf.get('sale:' + s.id).paid, sum: true },
  { label: 'Balance', t: 'money', get: s => D.billOf.get('sale:' + s.id).balance, sum: true },
  { label: 'Due date', t: 'date', get: s => s.due_date, x: s => s.due_date || '' },
  { label: 'Status', t: 'text', get: s => D.billOf.get('sale:' + s.id).status.t }
];

const REPORT_FN = {
  summary(f, t) {
    const g = UI.rep.group; const M = new Map();
    const row = k => { if (!M.has(k)) M.set(k, { k, pc: 0, pct: 0, pa: 0, sc: 0, sct: 0, sa: 0, ret: 0, profit: 0, comm: 0, rin: 0, rout: 0 }); return M.get(k); };
    S.purchases.filter(p => inRange(p.date, f, t) && dealMatch('purchase', p)).forEach(p => { const r = row(periodKey(p.date, g)); r.pc++; r.pct += num(p.carat); r.pa += num(p.net_amount); r.comm += num(p.broker_amt); });
    S.sales.filter(s => inRange(s.date, f, t) && dealMatch('sale', s)).forEach(s => { const r = row(periodKey(s.date, g)); r.sc++; r.sct += num(s.carat); r.sa += num(s.net_amount); r.comm += num(s.broker_amt); r.profit += D.saleInfo.get(s.id).profit; });
    S.returns.filter(x => inRange(x.date, f, t)).forEach(x => { const d = x.kind === 'sale' ? S.sales.find(s => s.id === x.ref_id) : S.purchases.find(p => p.id === x.ref_id); if (!d || !dealMatch(x.kind, d)) return; row(periodKey(x.date, g)).ret += num(x.amount); });
    const fp = UI.rep.party || UI.rep.broker;
    S.payments.filter(p => inRange(p.date, f, t) && (!fp || p.party_id === fp)).forEach(p => { const r = row(periodKey(p.date, g)); if (p.direction === 'in') r.rin += num(p.amount); else r.rout += num(p.amount); });
    const rows = [...M.values()].sort((a, b) => String(a.k).localeCompare(String(b.k)));
    const label = k => g === 'day' ? fdate(k) : g === 'week' ? 'Week of ' + fdate(k) : g === 'month' ? `${MON[+k.slice(5, 7) - 1]} ${k.slice(0, 4)}` : k;
    const cols = [
      { label: 'Period', t: 'text', get: r => label(r.k) },
      { label: 'Purchases', t: 'num', get: r => r.pc, sum: true }, { label: 'Bought ct', t: 'ct', get: r => r.pct, sum: true }, { label: 'Bought amount', t: 'money', get: r => r.pa, sum: true },
      { label: 'Sales', t: 'num', get: r => r.sc, sum: true }, { label: 'Sold ct', t: 'ct', get: r => r.sct, sum: true }, { label: 'Sold amount', t: 'money', get: r => r.sa, sum: true },
      { label: 'Returns', t: 'money', get: r => r.ret, sum: true }, { label: 'Commission', t: 'money', get: r => r.comm, sum: true }, { label: 'Profit', t: 'money', get: r => r.profit, sum: true },
      { label: 'Received', t: 'money', get: r => r.rin, sum: true }, { label: 'Paid', t: 'money', get: r => r.rout, sum: true }
    ];
    return {
      kpis: [['Bought', money(sumBy(rows, r => r.pa), 1), ct(sumBy(rows, r => r.pct))], ['Sold', money(sumBy(rows, r => r.sa), 1), ct(sumBy(rows, r => r.sct))], ['Profit', money(sumBy(rows, r => r.profit), 1), ''], ['Commission', money(sumBy(rows, r => r.comm), 1), ''], ['Received', money(sumBy(rows, r => r.rin), 1), ''], ['Paid', money(sumBy(rows, r => r.rout), 1), '']],
      tables: [{ name: 'Summary', cols, rows, totals: true }]
    };
  },
  purchases(f, t) {
    const rows = S.purchases.filter(p => inRange(p.date, f, t) && dealMatch('purchase', p)).sort((a, b) => a.date.localeCompare(b.date));
    return { kpis: [['Purchases', rows.length, ''], ['Carats', ct(sumBy(rows, p => p.carat)), ''], ['Amount', money(sumBy(rows, p => p.net_amount), 1), ''], ['Balance to pay', money(sumBy(rows, p => D.billOf.get('purchase:' + p.id).balance), 1), '']], tables: [{ name: 'Purchases', cols: PUR_COLS, rows, totals: true }] };
  },
  sales(f, t) {
    const rows = S.sales.filter(s => inRange(s.date, f, t) && dealMatch('sale', s)).sort((a, b) => a.date.localeCompare(b.date));
    const amt = sumBy(rows, s => s.net_amount), pr = sumBy(rows, s => D.saleInfo.get(s.id).profit);
    return { kpis: [['Sales', rows.length, ''], ['Carats', ct(sumBy(rows, s => s.carat)), ''], ['Amount', money(amt, 1), ''], ['Profit', money(pr, 1), amt ? (pr / amt * 100).toFixed(1) + '% margin' : ''], ['Balance to receive', money(sumBy(rows, s => D.billOf.get('sale:' + s.id).balance), 1), '']], tables: [{ name: 'Sales', cols: SALE_COLS, rows, totals: true }] };
  },
  brokers(f, t) {
    const rows = S.parties.filter(p => p.type === 'broker' && (!UI.rep.broker || p.id === UI.rep.broker)).map(p => ({ p, st: brokerStats(p.id, f, t) })).filter(r => r.st.deals || Math.abs(r.st.balance) > 0.01).sort((a, b) => b.st.business - a.st.business);
    const cols = [{ label: 'Broker', t: 'text', get: r => r.p.name }, { label: 'Phone', t: 'text', get: r => r.p.phone }, { label: 'Deals', t: 'num', get: r => r.st.deals, sum: true }, { label: 'Carats', t: 'ct', get: r => r.st.carat, sum: true }, { label: 'Business', t: 'money', get: r => r.st.business, sum: true }, { label: 'Commission', t: 'money', get: r => r.st.commission, sum: true }, { label: 'Reversed (returns)', t: 'money', get: r => r.st.reversed, sum: true }, { label: 'Paid in period', t: 'money', get: r => r.st.paid, sum: true }, { label: 'Payable now', t: 'money', get: r => r.st.balance, sum: true }];
    return { kpis: [['Brokers', rows.length, ''], ['Business', money(sumBy(rows, r => r.st.business), 1), ''], ['Commission', money(sumBy(rows, r => r.st.commission), 1), ''], ['Payable now', money(sumBy(rows, r => r.st.balance), 1), '']], tables: [{ name: 'Brokers', cols, rows, totals: true }] };
  },
  customers(f, t) {
    const M = new Map();
    S.sales.filter(s => inRange(s.date, f, t) && dealMatch('sale', s)).forEach(s => { const r = M.get(s.customer_id) || { id: s.customer_id, n: 0, c: 0, a: 0, pr: 0, bal: 0 }; r.n++; r.c += num(s.carat); r.a += num(s.net_amount); r.pr += D.saleInfo.get(s.id).profit; r.bal += D.billOf.get('sale:' + s.id).balance; M.set(s.customer_id, r); });
    const rows = [...M.values()].sort((a, b) => b.a - a.a);
    const cols = [{ label: 'Customer', t: 'text', get: r => partyName(r.id) }, { label: 'Sales', t: 'num', get: r => r.n, sum: true }, { label: 'Carats', t: 'ct', get: r => r.c, sum: true }, { label: 'Amount', t: 'money', get: r => r.a, sum: true }, { label: 'Profit', t: 'money', get: r => r.pr, sum: true }, { label: 'Unpaid on these sales', t: 'money', get: r => r.bal, sum: true }, { label: 'Khata balance now', t: 'money', get: r => D.bal.get(r.id) || 0 }];
    return { kpis: [['Customers', rows.length, ''], ['Amount', money(sumBy(rows, r => r.a), 1), ''], ['Profit', money(sumBy(rows, r => r.pr), 1), ''], ['Unpaid', money(sumBy(rows, r => r.bal), 1), '']], tables: [{ name: 'Customers', cols, rows, totals: true }] };
  },
  sellers(f, t) {
    const M = new Map();
    S.purchases.filter(p => inRange(p.date, f, t) && dealMatch('purchase', p)).forEach(p => { const r = M.get(p.seller_id) || { id: p.seller_id, n: 0, c: 0, a: 0, bal: 0 }; r.n++; r.c += num(p.carat); r.a += num(p.net_amount); r.bal += D.billOf.get('purchase:' + p.id).balance; M.set(p.seller_id, r); });
    const rows = [...M.values()].sort((a, b) => b.a - a.a);
    const cols = [{ label: 'Seller', t: 'text', get: r => partyName(r.id) }, { label: 'Purchases', t: 'num', get: r => r.n, sum: true }, { label: 'Carats', t: 'ct', get: r => r.c, sum: true }, { label: 'Amount', t: 'money', get: r => r.a, sum: true }, { label: 'Unpaid on these purchases', t: 'money', get: r => r.bal, sum: true }, { label: 'Khata balance now', t: 'money', get: r => D.bal.get(r.id) || 0 }];
    return { kpis: [['Sellers', rows.length, ''], ['Amount', money(sumBy(rows, r => r.a), 1), ''], ['Unpaid', money(sumBy(rows, r => r.bal), 1), '']], tables: [{ name: 'Sellers', cols, rows, totals: true }] };
  },
  ledger(f, t) {
    const pid = UI.rep.party || UI.rep.broker;
    if (!pid) return { note: 'Choose a party or broker above to see their khata.', tables: [] };
    const k = khataRows(pid, f, t);
    return { kpis: [['Party', esc(partyName(pid)), ''], ['Opening', balTxt(k.opening), ''], ['Closing', balTxt(k.closing), '']], tables: [{ name: 'Khata ' + partyName(pid), cols: KHATA_COLS, rows: k.rows, totals: true }] };
  },
  outstanding(f, t) {
    const td = today();
    const rows = D.bills.filter(b => b.balance > 0.009 && inRange(b.date, f, t) && dealMatch(b.kind, b.ref)).map(b => {
      const od = b.due_date ? daysBetween(b.due_date, td) : null;
      const age = od != null ? Math.max(0, od) : daysBetween(b.date, td);
      return { ...b, od, bucket: od != null && od <= 0 ? 'Not yet due' : age <= 30 ? '0–30 days' : age <= 60 ? '31–60 days' : age <= 90 ? '61–90 days' : '90+ days' };
    }).sort((a, b) => (b.od ?? -1e9) - (a.od ?? -1e9));
    const cols = [{ label: 'Type', t: 'text', get: b => b.kind === 'sale' ? 'Receivable' : 'Payable' }, { label: 'Party', t: 'text', get: b => partyName(b.party_id) }, { label: 'Bill date', t: 'date', get: b => b.date, x: b => b.date }, { label: 'Lot', t: 'text', get: b => lotName(lotOfDeal(b.kind, b.ref)) }, { label: 'Amount', t: 'money', get: b => b.amount, sum: true }, { label: 'Paid', t: 'money', get: b => b.paid, sum: true }, { label: 'Balance', t: 'money', get: b => b.balance, sum: true }, { label: 'Due date', t: 'date', get: b => b.due_date, x: b => b.due_date || '' }, { label: 'Days overdue', t: 'text', get: b => b.od > 0 ? b.od : '' }, { label: 'Ageing', t: 'text', get: b => b.bucket }, { label: 'Status', t: 'text', get: b => b.status.t }];
    const recv = rows.filter(b => b.kind === 'sale'), pay = rows.filter(b => b.kind === 'purchase');
    const brokers = S.parties.filter(p => p.type === 'broker').map(p => ({ p, bal: -(D.bal.get(p.id) || 0) })).filter(x => x.bal > 0.009);
    const bcols = [{ label: 'Broker', t: 'text', get: x => x.p.name }, { label: 'Phone', t: 'text', get: x => x.p.phone }, { label: 'Commission payable', t: 'money', get: x => x.bal, sum: true }];
    const buckets = ['Not yet due', '0–30 days', '31–60 days', '61–90 days', '90+ days'];
    const bucketRows = buckets.map(k => ({ k, r: sumBy(recv.filter(b => b.bucket === k), b => b.balance), p: sumBy(pay.filter(b => b.bucket === k), b => b.balance) }));
    return {
      kpis: [['To receive', money(sumBy(recv, b => b.balance), 1), `${recv.length} bills`], ['To pay sellers', money(sumBy(pay, b => b.balance), 1), `${pay.length} bills`], ['Broker commission due', money(sumBy(brokers, x => x.bal), 1), ''], ['Overdue', money(sumBy(rows.filter(b => b.od > 0), b => b.balance), 1), `${rows.filter(b => b.od > 0).length} bills`]],
      tables: [
        { name: 'Ageing', title: 'Ageing summary', cols: [{ label: 'Ageing', t: 'text', get: x => x.k }, { label: 'Receivable', t: 'money', get: x => x.r, sum: true }, { label: 'Payable', t: 'money', get: x => x.p, sum: true }], rows: bucketRows, totals: true },
        { name: 'Outstanding bills', title: 'Outstanding bills', cols, rows, totals: true },
        { name: 'Broker payable', title: 'Broker commission payable', cols: bcols, rows: brokers, totals: true }
      ]
    };
  },
  shape(f, t) {
    const M = new Map();
    const key = pu => `${pu.shape || 'Not set'}|${pu.diamond_type === 'certified' ? 'Certified' : 'Loose'}`;
    const row = k => { if (!M.has(k)) { const [sh, ty] = k.split('|'); M.set(k, { sh, ty, bc: 0, ba: 0, sc: 0, sa: 0, pr: 0, stock: 0, sv: 0 }); } return M.get(k); };
    S.purchases.filter(p => inRange(p.date, f, t) && dealMatch('purchase', p)).forEach(p => { const r = row(key(p)); r.bc += num(p.carat); r.ba += num(p.net_amount); });
    S.sales.filter(s => inRange(s.date, f, t) && dealMatch('sale', s)).forEach(s => { const pu = lotOfDeal('sale', s); if (!pu) return; const r = row(key(pu)); r.sc += num(s.carat); r.sa += num(s.net_amount); r.pr += D.saleInfo.get(s.id).profit; });
    for (const l of D.lots.values()) if (l.left > 0 && dealMatch('purchase', l.pu)) { const r = row(key(l.pu)); r.stock += l.left; r.sv += l.value; }
    const rows = [...M.values()].sort((a, b) => b.sa - a.sa || b.ba - a.ba);
    const cols = [{ label: 'Shape', t: 'text', get: r => r.sh }, { label: 'Type', t: 'text', get: r => r.ty }, { label: 'Bought ct', t: 'ct', get: r => r.bc, sum: true }, { label: 'Bought amount', t: 'money', get: r => r.ba, sum: true }, { label: 'Sold ct', t: 'ct', get: r => r.sc, sum: true }, { label: 'Sold amount', t: 'money', get: r => r.sa, sum: true }, { label: 'Profit', t: 'money', get: r => r.pr, sum: true }, { label: 'In stock now', t: 'ct', get: r => r.stock, sum: true }, { label: 'Stock value', t: 'money', get: r => r.sv, sum: true }];
    return { tables: [{ name: 'Shape & type', cols, rows, totals: true }] };
  },
  stock() {
    const rows = [...D.lots.values()].filter(l => l.left > 0 && dealMatch('purchase', l.pu)).sort((a, b) => a.pu.date.localeCompare(b.pu.date));
    const cols = STOCK_COLS.filter(c => !c.noExport);
    return { kpis: [['Lots in stock', rows.length, ''], ['Carats', ct(sumBy(rows, l => l.left)), ''], ['Stock value', money(sumBy(rows, l => l.value), 1), 'at cost']], tables: [{ name: 'Stock', cols, rows, totals: true }] };
  },
  returns(f, t) {
    const rows = S.returns.filter(r => inRange(r.date, f, t)).map(r => {
      const d = r.kind === 'sale' ? S.sales.find(s => s.id === r.ref_id) : S.purchases.find(p => p.id === r.ref_id);
      return d ? { r, d } : null;
    }).filter(x => x && dealMatch(x.r.kind, x.d)).sort((a, b) => a.r.date.localeCompare(b.r.date));
    const cols = [{ label: 'Date', t: 'date', get: x => x.r.date, x: x => x.r.date }, { label: 'Type', t: 'text', get: x => x.r.kind === 'sale' ? 'Customer return' : 'Returned to seller' }, { label: 'Party', t: 'text', get: x => partyName(x.r.kind === 'sale' ? x.d.customer_id : x.d.seller_id) }, { label: 'Lot', t: 'text', get: x => lotName(lotOfDeal(x.r.kind, x.d)) }, { label: 'Carat', t: 'ct', get: x => x.r.carat, sum: true }, { label: 'Amount', t: 'money', get: x => x.r.amount, sum: true }, { label: 'Reason', t: 'text', get: x => x.r.reason }];
    return { tables: [{ name: 'Returns', cols, rows, totals: true }] };
  },
  loans(f, t) {
    const fp = UI.rep.party;
    const people = S.parties.filter(p => (!fp || p.id === fp) && S.payments.some(pm => pm.party_id === p.id && isLoan(pm)));
    const rows = people.map(p => ({ p, st: loanStats(p.id, f, t) })).filter(r => r.st.taken || r.st.repaid || r.st.given || r.st.back || Math.abs(r.st.balance) > 0.009);
    const cols = [{ label: 'Person', t: 'text', get: r => r.p.name }, { label: 'Phone', t: 'text', get: r => r.p.phone }, { label: 'Taken', t: 'money', get: r => r.st.taken, sum: true }, { label: 'Repaid by you', t: 'money', get: r => r.st.repaid, sum: true }, { label: 'Given', t: 'money', get: r => r.st.given, sum: true }, { label: 'Received back', t: 'money', get: r => r.st.back, sum: true }, { label: 'Balance now (+ they owe / − you owe)', t: 'money', get: r => r.st.balance, sum: true }];
    const list = S.payments.filter(pm => isLoan(pm) && inRange(pm.date, f, t) && (!fp || pm.party_id === fp)).sort((a, b) => (a.date + a.created_at).localeCompare(b.date + b.created_at));
    const lcols = [{ label: 'Date', t: 'date', get: x => x.date, x: x => x.date }, { label: 'Person', t: 'text', get: x => partyName(x.party_id) }, { label: 'Type', t: 'text', get: x => x.category }, { label: 'Mode', t: 'text', get: x => x.mode }, { label: 'Money in', t: 'money', get: x => x.direction === 'in' ? x.amount : 0, sum: true }, { label: 'Money out', t: 'money', get: x => x.direction === 'out' ? x.amount : 0, sum: true }, { label: 'Note', t: 'text', get: x => x.note }];
    const owe = sumBy(rows, r => r.st.balance < 0 ? -r.st.balance : 0), owed = sumBy(rows, r => r.st.balance > 0 ? r.st.balance : 0);
    return { kpis: [['You owe now', money(owe, 1), 'loans taken'], ['Owed to you now', money(owed, 1), 'loans given'], ['Taken in period', money(sumBy(rows, r => r.st.taken), 1), ''], ['Given in period', money(sumBy(rows, r => r.st.given), 1), '']],
      tables: [{ name: 'Loan balances', title: 'Balance per person', cols, rows, totals: true }, { name: 'Loan entries', title: 'All loan entries', cols: lcols, rows: list, totals: true }] };
  },
  rojmel(f, t) {
    const fp = UI.rep.party || UI.rep.broker;
    const before = S.payments.filter(p => p.date < f && (!fp || p.party_id === fp)).reduce((a, p) => a + (p.direction === 'in' ? 1 : -1) * num(p.amount), 0);
    let run = before;
    const rows = S.payments.filter(p => inRange(p.date, f, t) && (!fp || p.party_id === fp)).sort((a, b) => (a.date + a.created_at).localeCompare(b.date + b.created_at)).map(p => { run += (p.direction === 'in' ? 1 : -1) * num(p.amount); return { p, bal: run }; });
    const cols = [{ label: 'Date', t: 'date', get: x => x.p.date, x: x => x.p.date }, { label: 'Party', t: 'text', get: x => x.p.party_id ? partyName(x.p.party_id) : '' }, { label: 'Category', t: 'text', get: x => x.p.category }, { label: 'Mode', t: 'text', get: x => x.p.mode }, { label: 'Received', t: 'money', get: x => x.p.direction === 'in' ? x.p.amount : 0, sum: true }, { label: 'Paid', t: 'money', get: x => x.p.direction === 'out' ? x.p.amount : 0, sum: true }, { label: 'Running balance', t: 'money', get: x => x.bal }, { label: 'Note', t: 'text', get: x => x.p.note }];
    const cats = new Map(); rows.forEach(x => { const k = x.p.category + '|' + x.p.direction; cats.set(k, (cats.get(k) || 0) + num(x.p.amount)); });
    const crow = [...cats].map(([k, v]) => { const [c, d] = k.split('|'); return { c, d, v }; }).sort((a, b) => b.v - a.v);
    return {
      kpis: [['Opening', money(before, 1), ''], ['Received', money(sumBy(rows, x => x.p.direction === 'in' ? x.p.amount : 0), 1), ''], ['Paid', money(sumBy(rows, x => x.p.direction === 'out' ? x.p.amount : 0), 1), ''], ['Closing', money(run, 1), '']],
      tables: [{ name: 'Category-wise', title: 'Category-wise', cols: [{ label: 'Category', t: 'text', get: x => x.c }, { label: 'Received', t: 'money', get: x => x.d === 'in' ? x.v : 0, sum: true }, { label: 'Paid', t: 'money', get: x => x.d === 'out' ? x.v : 0, sum: true }], rows: crow, totals: true }, { name: 'Cash book', title: 'All entries', cols, rows, totals: true }]
    };
  }
};

PAGES.reports = function () {
  setActions(`<button class="btn ghost" data-act="export-all">${icon('excel')} Export everything</button>`);
  const st = UI.rep;
  const partyOpts = type => opts(S.parties.filter(p => p.type === type).sort((a, b) => a.name.localeCompare(b.name)).map(p => [p.id, p.name]), type === 'party' ? st.party : st.broker, type === 'party' ? 'All parties' : 'All brokers');
  view().innerHTML = `<div class="card rep-ctrl" id="repCtrl">
    <div class="field"><label>Report</label><select data-f="type">${opts(REPORTS, st.type)}</select></div>
    <div class="field"><label>Period</label><select data-f="range">${opts(RANGE_OPTS, st.range)}</select></div>
    <div class="field custom-range-f ${st.range === 'custom' ? '' : 'hidden'}"><label>From – to</label><span class="custom-range"><input type="date" data-f="from" value="${st.from}"><span>to</span><input type="date" data-f="to" value="${st.to}"></span></div>
    <div class="field ${st.type === 'summary' ? '' : 'hidden'}" id="grpF"><label>Group by</label><select data-f="group">${opts([['day', 'Day'], ['week', 'Week'], ['month', 'Month'], ['year', 'Calendar year'], ['fy', 'Financial year'], ['all', 'Whole period']], st.group)}</select></div>
    <div class="field"><label>Party</label><select data-f="party">${partyOpts('party')}</select></div>
    <div class="field"><label>Broker</label><select data-f="broker">${partyOpts('broker')}</select></div>
    <div class="field"><label>Diamond type</label><select data-f="dtype">${opts([['', 'Loose + certified'], ['loose', 'Loose'], ['certified', 'Certified']], st.dtype)}</select></div>
    <div class="field"><label>Shape</label><select data-f="shape">${opts(getShapes(), st.shape, 'All shapes')}</select></div>
    <div class="field"><label>Colour</label><select data-f="color">${opts(getList('color'), st.color, 'All colours')}</select></div>
    <div class="field"><label>Clarity</label><select data-f="clarity">${opts(getList('clarity'), st.clarity, 'All clarities')}</select></div>
    <div class="field btn-f"><label>&nbsp;</label><button class="btn primary" data-act="export-rep">${icon('excel')} Download Excel</button></div>
  </div><div id="repOut"></div>`;
  $('#repCtrl').addEventListener('input', e => {
    const f = e.target.dataset.f; if (!f) return; st[f] = e.target.value;
    if (f === 'range') $('.custom-range-f').classList.toggle('hidden', st.range !== 'custom');
    if (f === 'type') $('#grpF').classList.toggle('hidden', st.type !== 'summary');
    if (f === 'party' && st.party && st.type === 'ledger') { st.broker = ''; $('[data-f=broker]').value = ''; }
    if (f === 'broker' && st.broker && st.type === 'ledger') { st.party = ''; $('[data-f=party]').value = ''; }
    renderReport();
  });
  renderReport();
};
let lastReport = null;
function renderReport() {
  const st = UI.rep; const [f, t] = rangeOf(st);
  const out = REPORT_FN[st.type](f, t);
  lastReport = { out, f, t };
  const title = REPORTS.find(r => r[0] === st.type)[1];
  const period = st.range === 'all' ? 'All time' : (f === t ? fdate(f) : `${fdate(f)} – ${fdate(t)}`);
  $('#repOut').innerHTML = `<div class="rep-head"><h2>${esc(title)}</h2><span class="muted">${period}</span></div>
    ${out.note ? `<div class="card pad muted">${esc(out.note)}</div>` : ''}
    ${out.kpis ? `<div class="sum-strip">${out.kpis.map(([l, v, s]) => `<div><small>${esc(l)}</small><b>${v}</b>${s ? `<span class="muted small">${esc(s)}</span>` : ''}</div>`).join('')}</div>` : ''}
    ${out.tables.map(tb => `<div class="card flush">${tb.title ? `<div class="card-h pad"><h3>${esc(tb.title)}</h3></div>` : ''}${renderTable(tb.cols, tb.rows, { totals: tb.totals, empty: 'No data for this period and filters.' })}</div>`).join('')}`;
}
ACT['export-rep'] = () => {
  if (!lastReport || !lastReport.out.tables.length) { toast('Nothing to export', 'err'); return; }
  const { out, f, t } = lastReport; const st = UI.rep;
  const name = REPORTS.find(r => r[0] === st.type)[1].replace(/\s*\(.*\)/, '');
  exportExcel(`${name} ${st.range === 'all' ? 'all time' : f + ' to ' + t}`, out.tables);
};
ACT['go-report'] = d => { UI.rep.type = d.r; UI.rep.range = 'all'; go('reports'); };
ACT['export-all'] = () => {
  const all = ['2000-01-01', '2100-12-31'];
  const partyCols = [{ label: 'Name', t: 'text', get: p => p.name }, { label: 'Type', t: 'text', get: p => p.type === 'broker' ? 'Broker' : 'Party' }, { label: 'Phone', t: 'text', get: p => p.phone }, { label: 'Notes', t: 'text', get: p => p.notes }, { label: 'Balance (+ receive / − pay)', t: 'money', get: p => D.bal.get(p.id) || 0 }];
  const saved = Object.assign({}, UI.rep);
  Object.assign(UI.rep, { party: '', broker: '', dtype: '', shape: '', color: '', clarity: '' });
  const sheets = [
    { name: 'Purchases', cols: PUR_COLS, rows: [...S.purchases].sort((a, b) => a.date.localeCompare(b.date)), totals: true },
    { name: 'Sales', cols: SALE_COLS, rows: [...S.sales].sort((a, b) => a.date.localeCompare(b.date)), totals: true },
    ...REPORT_FN.stock().tables,
    ...REPORT_FN.rojmel(...all).tables.slice(1).map(x => ({ ...x, name: 'Rojmel' })),
    ...REPORT_FN.returns(...all).tables,
    ...REPORT_FN.loans(...all).tables,
    ...REPORT_FN.outstanding(...all).tables,
    { name: 'Parties & brokers', cols: partyCols, rows: [...S.parties].sort((a, b) => a.name.localeCompare(b.name)) }
  ];
  Object.assign(UI.rep, saved);
  exportExcel(`${CFG.APP_NAME} full backup ${today()}`, sheets);
};
