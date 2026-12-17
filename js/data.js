'use strict';
/* =====================================================================
   Data layer: Supabase (or browser demo storage) + all business maths
   ===================================================================== */
const CFG = Object.assign({ APP_NAME: 'Diamond Ledger', CURRENCY: '₹', DUE_SOON_DAYS: 3 }, window.APP_CONFIG || {});
const TABLES = ['parties', 'purchases', 'sales', 'payments', 'returns'];
const S = { parties: [], purchases: [], sales: [], payments: [], returns: [] };
let D = null; // derived data, rebuilt by derive()

/* ---------- small helpers ---------- */
const num = v => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
const r2 = n => Math.round((num(n) + Number.EPSILON) * 100) / 100;
const r3 = n => Math.round((num(n) + Number.EPSILON) * 1000) / 1000;
const pad = n => String(n).padStart(2, '0');
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => isoOf(new Date());
const parseISO = s => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
const addDays = (iso, n) => { const d = parseISO(iso); d.setDate(d.getDate() + num(n)); return isoOf(d); };
const daysBetween = (a, b) => Math.round((Date.UTC(...ymd(b)) - Date.UTC(...ymd(a))) / 864e5);
function ymd(s) { const [y, m, d] = String(s).split('-').map(Number); return [y, m - 1, d]; }
const uid = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); });
const lsGet = (k, d = null) => { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage full or blocked */ } };

/* ---------- loans (money borrowed / lent) ---------- */
// in  → 'Loan taken' (we borrow, we owe them) / 'Loan given – received back'
// out → 'Loan given' (we lend, they owe us)   / 'Loan taken – repaid'
const LOAN_IN = ['Loan taken', 'Loan given – received back'];
const LOAN_OUT = ['Loan given', 'Loan taken – repaid'];
const isLoan = pm => LOAN_IN.includes(pm.category) || LOAN_OUT.includes(pm.category);
const qualTxt = pu => pu ? ([pu.color, pu.clarity].filter(Boolean).join(' ') || pu.quality || '') : '';
const sizeTxt = pu => (pu && (num(pu.length_mm) || num(pu.width_mm))) ? `${num(pu.length_mm) || '?'} × ${num(pu.width_mm) || '?'} mm` : '';

/* ---------- user preferences (per browser) ---------- */
const PREF = Object.assign({ currency: CFG.CURRENCY, soonDays: CFG.DUE_SOON_DAYS }, lsGet('dl_prefs', {}));
function savePrefs() { lsSet('dl_prefs', PREF); }

/* =====================================================================
   Backend
   ===================================================================== */
const DB = {
  demo: !(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY),
  sb: null,
  user: null,

  init() {
    if (!this.demo) {
      if (!window.supabase) throw new Error('Could not load the Supabase library. Check your internet connection.');
      this.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    }
  },

  /* ----- auth ----- */
  async getUser() {
    if (this.demo) return (this.user = lsGet('dl_demo_user'));
    const { data } = await this.sb.auth.getSession();
    return (this.user = data.session ? data.session.user : null);
  },
  async signIn(email, password) {
    if (this.demo) {
      const users = lsGet('dl_demo_users', {});
      const u = users[email.toLowerCase()];
      if (!u || u.pw !== password) throw new Error('Wrong email or password.');
      lsSet('dl_demo_user', u.user); return (this.user = u.user);
    }
    const { data, error } = await this.sb.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return (this.user = data.user);
  },
  async signUp(email, password, meta) {
    if (this.demo) {
      const users = lsGet('dl_demo_users', {});
      if (users[email.toLowerCase()]) throw new Error('An account with this email already exists.');
      const user = { id: uid(), email, user_metadata: meta };
      users[email.toLowerCase()] = { pw: password, user };
      lsSet('dl_demo_users', users); lsSet('dl_demo_user', user);
      return { user: (this.user = user), needsConfirm: false };
    }
    const { data, error } = await this.sb.auth.signUp({
      email, password, options: { data: meta, emailRedirectTo: location.origin + location.pathname }
    });
    if (error) throw error;
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0)
      throw new Error('An account with this email already exists. Please log in.');
    this.user = data.session ? data.user : null;
    return { user: this.user, needsConfirm: !data.session };
  },
  async signOut() {
    if (this.demo) { localStorage.removeItem('dl_demo_user'); this.user = null; return; }
    await this.sb.auth.signOut(); this.user = null;
  },
  async resetPassword(email) {
    if (this.demo) throw new Error('Password reset needs Supabase. In demo mode, just create a new account.');
    const { error } = await this.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) throw error;
  },
  async updatePassword(password) {
    const { error } = await this.sb.auth.updateUser({ password });
    if (error) throw error;
  },
  async updateMeta(meta) {
    if (this.demo) {
      this.user.user_metadata = Object.assign({}, this.user.user_metadata, meta);
      lsSet('dl_demo_user', this.user);
      const users = lsGet('dl_demo_users', {}); const k = (this.user.email || '').toLowerCase();
      if (users[k]) { users[k].user = this.user; lsSet('dl_demo_users', users); }
      return;
    }
    const { data, error } = await this.sb.auth.updateUser({ data: meta });
    if (error) throw error;
    this.user = data.user;
  },

  /* ----- data ----- */
  demoKey() { return 'dl_demo_data_' + (this.user ? this.user.id : 'x'); },
  saveDemo() { lsSet(this.demoKey(), S); },

  async loadAll() {
    if (this.demo) {
      const saved = lsGet(this.demoKey(), {});
      TABLES.forEach(t => { S[t] = Array.isArray(saved[t]) ? saved[t] : []; });
      return;
    }
    await Promise.all(TABLES.map(async t => { S[t] = await this.fetchAll(t); }));
  },
  async fetchAll(table) {
    const out = []; const size = 1000;
    for (let from = 0; ; from += size) {
      const { data, error } = await this.sb.from(table).select('*').order('created_at', { ascending: true }).range(from, from + size - 1);
      if (error) throw error;
      out.push(...data);
      if (data.length < size) break;
    }
    return out;
  },
  async insert(table, row) {
    row = Object.assign({ id: uid(), created_at: new Date().toISOString() }, row);
    if (this.demo) { S[table].push(row); this.saveDemo(); return row; }
    const { owner_id, ...clean } = row;
    const { data, error } = await this.sb.from(table).insert(clean).select().single();
    if (error) throw error;
    S[table].push(data); return data;
  },
  async update(table, id, patch) {
    const i = S[table].findIndex(r => r.id === id);
    if (this.demo) { if (i >= 0) S[table][i] = Object.assign({}, S[table][i], patch); this.saveDemo(); return S[table][i]; }
    const { data, error } = await this.sb.from(table).update(patch).eq('id', id).select().single();
    if (error) throw error;
    if (i >= 0) S[table][i] = data; return data;
  },
  async remove(table, id) {
    if (!this.demo) {
      const { error } = await this.sb.from(table).delete().eq('id', id);
      if (error) throw error;
    }
    S[table] = S[table].filter(r => r.id !== id);
    if (this.demo) this.saveDemo();
  }
};

/* =====================================================================
   Business maths
   ===================================================================== */
// Gross = carat × rate. Discount (% or flat) comes off gross. Commission is % of net.
function calcDeal(f) {
  const carat = num(f.carat), rate = num(f.price_per_ct);
  const gross = r2(carat * rate);
  const dv = num(f.discount_value);
  const discount_amt = f.discount_type === 'amt' ? r2(Math.min(dv, gross)) : r2(gross * dv / 100);
  const net_amount = r2(gross - discount_amt);
  const broker_pct = f.broker_id ? num(f.broker_pct) : 0;
  const broker_amt = r2(net_amount * broker_pct / 100);
  return { carat: r3(carat), price_per_ct: r2(rate), gross, discount_type: f.discount_type === 'amt' ? 'amt' : 'pct', discount_value: dv, discount_amt, net_amount, broker_pct, broker_amt };
}

function partyName(id) { const p = D && D.P.get(id); return p ? p.name : (id ? '—' : ''); }
function lotLabel(pu) {
  if (!pu) return '—';
  if (pu.diamond_type !== 'certified') return [pu.shape || 'No shape', 'Loose', 'from ' + partyName(pu.seller_id), fdate(pu.date)].join(' · ');
  const bits = [pu.lot_no, pu.shape, sizeTxt(pu), qualTxt(pu), (pu.cert_lab || 'Cert') + (pu.cert_no ? ' ' + pu.cert_no : '')];
  return bits.filter(Boolean).join(' · ');
}
/* Short name shown in lists: certified → lot number; loose → shape (loose diamonds are tracked by shape) */
function lotName(pu) { if (!pu) return '—'; return pu.diamond_type === 'certified' ? pu.lot_no : `${pu.shape || 'No shape'} (loose)`; }
function nextLotNo() {
  let max = 0;
  S.purchases.forEach(p => { const m = /^L-(\d+)$/.exec(p.lot_no || ''); if (m) max = Math.max(max, +m[1]); });
  return 'L-' + String(max + 1).padStart(4, '0');
}

/* Every money movement as a ledger (khata) entry for one party.
   debit = party owes us more / we paid them; credit = we owe them more / they paid us.
   balance = Σ(debit − credit): positive → receivable, negative → payable. */
function buildEntries() {
  const E = [];
  const saleById = new Map(S.sales.map(s => [s.id, s]));
  const purById = new Map(S.purchases.map(p => [p.id, p]));
  for (const s of S.sales) {
    const pu = purById.get(s.purchase_id);
    const d = `Sale · ${lotLabel(pu)} · ${r3(s.carat)} ct`;
    E.push({ pid: s.customer_id, date: s.date, at: s.created_at, kind: 'Sale', desc: d, debit: num(s.net_amount), credit: 0, ref: s });
    if (s.broker_id && num(s.broker_amt) > 0)
      E.push({ pid: s.broker_id, date: s.date, at: s.created_at, kind: 'Commission', desc: `Sale to ${partyName(s.customer_id)} · ${lotLabel(pu)}`, debit: 0, credit: num(s.broker_amt), ref: s });
  }
  for (const p of S.purchases) {
    const d = `Purchase · ${lotLabel(p)} · ${r3(p.carat)} ct`;
    E.push({ pid: p.seller_id, date: p.date, at: p.created_at, kind: 'Purchase', desc: d, debit: 0, credit: num(p.net_amount), ref: p });
    if (p.broker_id && num(p.broker_amt) > 0)
      E.push({ pid: p.broker_id, date: p.date, at: p.created_at, kind: 'Commission', desc: `Purchase from ${partyName(p.seller_id)} · ${lotLabel(p)}`, debit: 0, credit: num(p.broker_amt), ref: p });
  }
  for (const r of S.returns) {
    if (r.kind === 'sale') {
      const s = saleById.get(r.ref_id); if (!s) continue;
      const pu = purById.get(s.purchase_id);
      E.push({ pid: s.customer_id, date: r.date, at: r.created_at, kind: 'Sale return', desc: `Returned · ${lotLabel(pu)} · ${r3(r.carat)} ct`, debit: 0, credit: num(r.amount), ref: r });
      if (s.broker_id && num(s.broker_amt) > 0) {
        const share = r2(num(s.broker_amt) * num(r.carat) / (num(s.carat) || 1));
        E.push({ pid: s.broker_id, date: r.date, at: r.created_at, kind: 'Commission reversed', desc: `Sale return · ${lotLabel(pu)}`, debit: share, credit: 0, ref: r });
      }
    } else {
      const p = purById.get(r.ref_id); if (!p) continue;
      E.push({ pid: p.seller_id, date: r.date, at: r.created_at, kind: 'Purchase return', desc: `Returned to seller · ${lotLabel(p)} · ${r3(r.carat)} ct`, debit: num(r.amount), credit: 0, ref: r });
      if (p.broker_id && num(p.broker_amt) > 0) {
        const share = r2(num(p.broker_amt) * num(r.carat) / (num(p.carat) || 1));
        E.push({ pid: p.broker_id, date: r.date, at: r.created_at, kind: 'Commission reversed', desc: `Purchase return · ${lotLabel(p)}`, debit: share, credit: 0, ref: r });
      }
    }
  }
  for (const pm of S.payments) {
    if (!pm.party_id) continue;
    const amt = num(pm.amount);
    const loan = isLoan(pm);
    E.push({ pid: pm.party_id, date: pm.date, at: pm.created_at, loan, kind: loan ? pm.category : (pm.direction === 'in' ? 'Received' : 'Paid'), desc: `${pm.category} · ${pm.mode}${pm.note ? ' · ' + pm.note : ''}`, debit: pm.direction === 'out' ? amt : 0, credit: pm.direction === 'in' ? amt : 0, ref: pm });
  }
  E.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.at || '').localeCompare(String(b.at || ''))));
  return E;
}
function derive() {
  const P = new Map(S.parties.map(p => [p.id, p]));
  D = { P };
  // lots
  const lots = new Map();
  for (const pu of S.purchases) lots.set(pu.id, { pu, sold: 0, saleRet: 0, purRet: 0, purRetAmt: 0, sales: [], returns: [] });
  const saleInfo = new Map();
  for (const s of S.sales) {
    const l = lots.get(s.purchase_id);
    if (l) { l.sold += num(s.carat); l.sales.push(s); }
    saleInfo.set(s.id, { s, retCt: 0, retAmt: 0, returns: [] });
  }
  for (const r of S.returns) {
    if (r.kind === 'sale') {
      const si = saleInfo.get(r.ref_id); if (!si) continue;
      si.retCt += num(r.carat); si.retAmt += num(r.amount); si.returns.push(r);
      const l = lots.get(si.s.purchase_id); if (l) { l.saleRet += num(r.carat); l.returns.push(r); }
    } else {
      const l = lots.get(r.ref_id); if (l) { l.purRet += num(r.carat); l.purRetAmt += num(r.amount); l.returns.push(r); }
    }
  }
  for (const l of lots.values()) {
    const c = num(l.pu.carat);
    l.costPct = c ? (num(l.pu.net_amount) + num(l.pu.broker_amt)) / c : 0;
    l.left = Math.max(0, r3(c - l.sold + l.saleRet - l.purRet));
    l.value = r2(l.left * l.costPct);
    l.profit = 0;
  }
  for (const si of saleInfo.values()) {
    const s = si.s, l = lots.get(s.purchase_id), c = num(s.carat) || 1;
    si.lot = l;
    si.costPct = l ? l.costPct : 0;
    si.netCt = r3(num(s.carat) - si.retCt);
    si.netAmt = r2(num(s.net_amount) - si.retAmt);
    si.brokerAdj = r2(num(s.broker_amt) * (1 - si.retCt / c));
    si.cost = r2(si.netCt * si.costPct);
    si.profit = r2(si.netAmt - si.brokerAdj - si.cost);
    if (l) l.profit += si.profit;
  }
  D.lots = lots; D.saleInfo = saleInfo;

  // ledger entries + balances
  D.entries = buildEntries();
  // bal = trade balance (sales, purchases, commission, their payments); loanBal = loans only
  const bal = new Map(), loanBal = new Map();
  for (const e of D.entries) { const m = e.loan ? loanBal : bal; m.set(e.pid, r2((m.get(e.pid) || 0) + e.debit - e.credit)); }
  D.bal = bal; D.loanBal = loanBal;

  // bills (for due dates), payments allocated to oldest bill first
  const bills = [];
  for (const si of saleInfo.values()) {
    const s = si.s;
    bills.push({ kind: 'sale', id: s.id, ref: s, party_id: s.customer_id, date: s.date, due_date: s.due_date, amount: r2(num(s.net_amount) - si.retAmt) });
  }
  for (const l of lots.values()) {
    const p = l.pu;
    bills.push({ kind: 'purchase', id: p.id, ref: p, party_id: p.seller_id, date: p.date, due_date: p.due_date, amount: r2(num(p.net_amount) - l.purRetAmt) });
  }
  const inSum = new Map(), outSum = new Map();
  for (const pm of S.payments) {
    if (!pm.party_id || isLoan(pm)) continue;
    const m = pm.direction === 'in' ? inSum : outSum;
    m.set(pm.party_id, (m.get(pm.party_id) || 0) + num(pm.amount));
  }
  const byKey = b => (b.due_date || b.date) + '|' + b.date + '|' + (b.ref.created_at || '');
  bills.sort((a, b) => byKey(a).localeCompare(byKey(b)));
  const credit = { sale: new Map(inSum), purchase: new Map(outSum) };
  for (const b of bills) {
    const m = credit[b.kind]; const avail = m.get(b.party_id) || 0;
    const paid = r2(Math.max(0, Math.min(avail, b.amount)));
    m.set(b.party_id, avail - paid);
    b.paid = paid; b.balance = r2(b.amount - paid);
    b.status = billStatus(b);
  }
  D.bills = bills;
  D.billOf = new Map(bills.map(b => [b.kind + ':' + b.id, b]));
  return D;
}

function billStatus(b) {
  if (b.balance <= 0.009) return { k: 'paid', t: 'Paid' };
  const partly = b.paid > 0;
  if (!b.due_date) return { k: partly ? 'partial' : 'pending', t: partly ? 'Partly paid' : 'Pending' };
  const d = daysBetween(today(), b.due_date);
  if (d < 0) return { k: 'overdue', t: `Overdue ${-d} day${d === -1 ? '' : 's'}`, days: -d };
  if (d === 0) return { k: 'today', t: 'Due today' };
  if (d <= num(PREF.soonDays)) return { k: 'soon', t: `Due in ${d} day${d === 1 ? '' : 's'}` };
  return { k: partly ? 'partial' : 'pending', t: partly ? 'Partly paid' : 'Pending' };
}

/* Broker summary (deals, business, commission, paid, balance) */
function brokerStats(pid, from = '0000-01-01', to = '9999-12-31') {
  const st = { deals: 0, carat: 0, business: 0, commission: 0, reversed: 0, paid: 0, balance: -(D.bal.get(pid) || 0), list: [] };
  const inR = d => d >= from && d <= to;
  for (const s of S.sales) if (s.broker_id === pid && inR(s.date)) { st.deals++; st.carat += num(s.carat); st.business += num(s.net_amount); st.commission += num(s.broker_amt); st.list.push({ kind: 'Sale', d: s }); }
  for (const p of S.purchases) if (p.broker_id === pid && inR(p.date)) { st.deals++; st.carat += num(p.carat); st.business += num(p.net_amount); st.commission += num(p.broker_amt); st.list.push({ kind: 'Purchase', d: p }); }
  for (const e of D.entries) if (e.pid === pid && inR(e.date)) { if (e.kind === 'Commission reversed') st.reversed += e.debit; if (e.loan) continue; if (e.kind === 'Paid') st.paid += e.debit; if (e.kind === 'Received') st.paid -= e.credit; }
  st.list.sort((a, b) => (b.d.date + (b.d.created_at || '')).localeCompare(a.d.date + (a.d.created_at || '')));
  return st;
}
/* Party summary (sales to them, purchases from them, money in/out, balance) */
function partyStats(pid, from = '0000-01-01', to = '9999-12-31') {
  const st = { sales: 0, saleCt: 0, saleCount: 0, purchases: 0, purCt: 0, purCount: 0, received: 0, paid: 0, returns: 0, profit: 0, balance: D.bal.get(pid) || 0, loan: D.loanBal.get(pid) || 0, list: [] };
  const inR = d => d >= from && d <= to;
  for (const s of S.sales) if (s.customer_id === pid && inR(s.date)) { st.saleCount++; st.sales += num(s.net_amount); st.saleCt += num(s.carat); st.profit += D.saleInfo.get(s.id).profit; st.list.push({ kind: 'Sale', d: s }); }
  for (const p of S.purchases) if (p.seller_id === pid && inR(p.date)) { st.purCount++; st.purchases += num(p.net_amount); st.purCt += num(p.carat); st.list.push({ kind: 'Purchase', d: p }); }
  for (const pm of S.payments) if (pm.party_id === pid && inR(pm.date) && !isLoan(pm)) { if (pm.direction === 'in') st.received += num(pm.amount); else st.paid += num(pm.amount); }
  for (const e of D.entries) if (e.pid === pid && inR(e.date) && /return/i.test(e.kind)) st.returns += e.debit + e.credit;
  st.list.sort((a, b) => (b.d.date + (b.d.created_at || '')).localeCompare(a.d.date + (a.d.created_at || '')));
  return st;
}

/* Loan summary for one person: taken, repaid, given, received back, balance (+ they owe us / − we owe) */
function loanStats(pid, from = '0000-01-01', to = '9999-12-31') {
  const st = { taken: 0, repaid: 0, given: 0, back: 0, last: '' };
  for (const pm of S.payments) {
    if (pm.party_id !== pid || !isLoan(pm) || pm.date < from || pm.date > to) continue;
    const a = num(pm.amount);
    if (pm.category === 'Loan taken') st.taken += a; else if (pm.category === 'Loan taken – repaid') st.repaid += a;
    else if (pm.category === 'Loan given') st.given += a; else st.back += a;
    if (pm.date > st.last) st.last = pm.date;
  }
  st.balance = D.loanBal.get(pid) || 0;
  return st;
}

/* ---------- date ranges for reports ---------- */
function presetRange(k) {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const y = t.getFullYear(), m = t.getMonth();
  const iso = isoOf;
  switch (k) {
    case 'today': return [iso(t), iso(t)];
    case 'yesterday': { const d = new Date(t); d.setDate(d.getDate() - 1); return [iso(d), iso(d)]; }
    case 'week': { const d = new Date(t); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); const e = new Date(d); e.setDate(e.getDate() + 6); return [iso(d), iso(e)]; }
    case 'lastweek': { const d = new Date(t); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd - 7); const e = new Date(d); e.setDate(e.getDate() + 6); return [iso(d), iso(e)]; }
    case 'month': return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
    case 'lastmonth': return [iso(new Date(y, m - 1, 1)), iso(new Date(y, m, 0))];
    case 'fy': { const fy = m >= 3 ? y : y - 1; return [`${fy}-04-01`, `${fy + 1}-03-31`]; }
    case 'lastfy': { const fy = (m >= 3 ? y : y - 1) - 1; return [`${fy}-04-01`, `${fy + 1}-03-31`]; }
    case 'year': return [`${y}-01-01`, `${y}-12-31`];
    case 'all': default: return ['2000-01-01', '2100-12-31'];
  }
}
function periodKey(iso, g) {
  const d = parseISO(iso);
  if (g === 'day') return iso;
  if (g === 'week') { const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return isoOf(d); }
  if (g === 'month') return iso.slice(0, 7);
  if (g === 'year') return iso.slice(0, 4);
  if (g === 'fy') { const y = d.getFullYear(), fy = d.getMonth() >= 3 ? y : y - 1; return `FY ${fy}-${String(fy + 1).slice(2)}`; }
  return 'All';
}

/* ---------- demo sample data ---------- */
async function seedDemo() {
  const t = today();
  const mk = (n, ph, type) => DB.insert('parties', { name: n, phone: ph, type });
  const [rk, mh, sj, gem] = [await mk('Rakesh Diamonds', '98250 11223', 'party'), await mk('Mehta Exports', '98240 44556', 'party'), await mk('Shah Jewellers', '', 'party'), await mk('Gemline Traders', '99090 77881', 'party')];
  const [b1, b2] = [await mk('Bharat Bhai (Broker)', '98980 12121', 'broker'), await mk('Nilesh Patel (Broker)', '97250 34343', 'broker')];
  const buy = async (o) => {
    const c = calcDeal(o);
    return DB.insert('purchases', Object.assign({ lot_no: nextLotNo(), diamond_type: 'loose', due_days: o.due_days, due_date: addDays(o.date, o.due_days) }, o, c));
  };
  const L1 = await buy({ date: addDays(t, -40), seller_id: rk.id, broker_id: b1.id, broker_pct: 1, shape: 'Round', carat: 12.5, price_per_ct: 52000, discount_type: 'pct', discount_value: 2, due_days: 30 });
  const L2 = await buy({ date: addDays(t, -20), seller_id: mh.id, broker_id: null, shape: 'Oval', diamond_type: 'certified', cert_lab: 'IGI', cert_no: 'LG5821947', color: 'E', clarity: 'VVS2', carat: 1.52, price_per_ct: 210000, discount_type: 'amt', discount_value: 5000, due_days: 15 });
  const L3 = await buy({ date: addDays(t, -6), seller_id: rk.id, broker_id: b2.id, broker_pct: 0.5, shape: 'Pear', carat: 8.2, price_per_ct: 38000, discount_type: 'pct', discount_value: 0, due_days: 45 });
  await buy({ date: t, seller_id: gem.id, broker_id: b1.id, broker_pct: 1, shape: 'Princess', carat: 4.75, price_per_ct: 41000, discount_type: 'pct', discount_value: 1.5, due_days: 30 });
  const sell = async (o) => {
    const c = calcDeal(o);
    return DB.insert('sales', Object.assign({ due_days: o.due_days, due_date: addDays(o.date, o.due_days) }, o, c));
  };
  const s1 = await sell({ date: addDays(t, -30), purchase_id: L1.id, customer_id: sj.id, broker_id: b2.id, broker_pct: 1, carat: 5.2, price_per_ct: 61000, discount_type: 'pct', discount_value: 1, due_days: 20 });
  await sell({ date: addDays(t, -12), purchase_id: L1.id, customer_id: gem.id, broker_id: null, carat: 3.1, price_per_ct: 60000, discount_type: 'pct', discount_value: 0, due_days: 30 });
  await sell({ date: addDays(t, -3), purchase_id: L2.id, customer_id: sj.id, broker_id: b1.id, broker_pct: 1, carat: 1.52, price_per_ct: 245000, discount_type: 'amt', discount_value: 4000, due_days: 4 });
  await sell({ date: t, purchase_id: L3.id, customer_id: mh.id, broker_id: b2.id, broker_pct: 1, carat: 2.4, price_per_ct: 45500, discount_type: 'pct', discount_value: 0, due_days: 30 });
  const pay = (o) => DB.insert('payments', o);
  await pay({ date: addDays(t, -45), direction: 'in', party_id: null, category: 'Opening balance', mode: 'Bank', amount: 2500000, note: 'Opening capital' });
  await pay({ date: addDays(t, -15), direction: 'out', party_id: rk.id, category: 'Seller payment', mode: 'Bank', amount: 400000, note: 'Part payment lot L-0001' });
  await pay({ date: addDays(t, -18), direction: 'in', party_id: sj.id, category: 'Customer payment', mode: 'Bank', amount: 200000 });
  await pay({ date: addDays(t, -8), direction: 'out', party_id: mh.id, category: 'Seller payment', mode: 'Bank', amount: 314200 });
  await pay({ date: addDays(t, -2), direction: 'out', party_id: b2.id, category: 'Broker commission', mode: 'Cash', amount: 3000 });
  await pay({ date: t, direction: 'out', party_id: null, category: 'Expense', mode: 'Cash', amount: 1800, note: 'Office tea & courier' });
  await pay({ date: t, direction: 'in', party_id: gem.id, category: 'Customer payment', mode: 'UPI', amount: 75000 });
  await DB.insert('returns', { date: addDays(t, -25), kind: 'sale', ref_id: s1.id, carat: 0.4, amount: r2(num(s1.net_amount) / num(s1.carat) * 0.4), reason: 'Colour not matching' });
}
