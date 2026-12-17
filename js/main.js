'use strict';
/* =====================================================================
   App shell: auth, navigation, refresh, settings, boot
   ===================================================================== */
const NAV = [
  ['dashboard', 'Dashboard'], ['buying', 'Buying'], ['selling', 'Selling'],
  ['stock', 'Stock'], ['rojmel', 'Rojmel'], ['reports', 'Reports'], ['parties', 'Parties']
];
let current = 'dashboard';

function renderNav() {
  const overdue = D ? D.bills.filter(b => b.status.k === 'overdue').length : 0;
  const item = ([k, l], cls) => `<a href="#${k}" class="${cls} ${current === k ? 'on' : ''}" data-go="${k}">${icon(k)}<span>${l}</span>${k === 'dashboard' && overdue ? `<em class="badge" title="${overdue} overdue">${overdue}</em>` : ''}</a>`;
  $('#sideNav').innerHTML = NAV.map(n => item(n, 'nav-i')).join('');
  $('#bottomNav').innerHTML = NAV.slice(0, 6).map(n => item(n, 'bn-i')).join('');
  const u = DB.user || {}; const m = u.user_metadata || {};
  $('#userBox').innerHTML = `<div class="avatar">${esc((m.full_name || m.business_name || u.email || '?').trim().charAt(0).toUpperCase())}</div>
    <div class="u-txt"><b>${esc(m.business_name || CFG.APP_NAME)}</b><span>${esc(m.full_name || u.email || '')}</span></div>
    <button class="icon-btn" data-act="settings" title="Settings" aria-label="Settings">${icon('settings')}</button>
    <button class="icon-btn" data-act="logout" title="Log out" aria-label="Log out">${icon('logout')}</button>`;
  $('#brandName').textContent = m.business_name || CFG.APP_NAME;
}
function go(page) {
  if (!PAGES[page]) page = 'dashboard';
  current = page;
  if (location.hash !== '#' + page) history.replaceState(null, '', '#' + page);
  $('#pageTitle').textContent = NAV.find(n => n[0] === page)[1];
  document.title = `${NAV.find(n => n[0] === page)[1]} · ${CFG.APP_NAME}`;
  renderNav();
  PAGES[page]();
  window.scrollTo({ top: 0 });
}
function refresh() {
  derive(); refreshDatalists(); renderNav();
  PAGES[current]();
  openPanels.forEach(p => { if (p.redraw) p.redraw(); });
}

/* ---------- global clicks ---------- */
document.addEventListener('click', e => {
  const g = e.target.closest('[data-go]');
  if (g) { e.preventDefault(); openPanels.slice().forEach(p => p.close()); closeMenu(); go(g.dataset.go); return; }
  const a = e.target.closest('[data-act]');
  if (a && ACT[a.dataset.act]) { e.preventDefault(); closeMenu(); ACT[a.dataset.act](a.dataset, a, e); }
});
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (h && h !== current && PAGES[h] && !$('#app').classList.contains('hidden')) go(h); });

/* ---------- mobile menu ---------- */
function closeMenu() { const m = $('#mMenu'); if (m) m.classList.add('hidden'); }
ACT['menu'] = (d, btn, e) => { e.stopPropagation(); $('#mMenu').classList.toggle('hidden'); };
document.addEventListener('click', e => { if (!e.target.closest('#mMenu') && !e.target.closest('[data-act=menu]')) closeMenu(); });

ACT['logout'] = async () => { if (await confirmDialog('Log out of this device?', { ok: 'Log out', danger: false, title: 'Log out' })) { await DB.signOut(); showAuth('login'); } };

ACT['settings'] = () => {
  const m = (DB.user && DB.user.user_metadata) || {};
  const p = openPanel({
    title: 'Settings', size: 'modal',
    body: `<form class="form" novalidate><div class="grid">
      <div class="field span2"><label>Business name</label><input name="business_name" value="${esc(m.business_name || '')}"></div>
      <div class="field span2"><label>Your name</label><input name="full_name" value="${esc(m.full_name || '')}"></div>
      <div class="field"><label>Currency symbol</label><select name="currency">${opts([['₹', '₹ Rupee'], ['$', '$ Dollar'], ['€', '€ Euro'], ['AED ', 'AED Dirham'], ['HK$', 'HK$ Dollar']], PREF.currency)}</select></div>
      <div class="field"><label>“Due soon” alert (days before)</label><input type="number" min="0" max="60" name="soonDays" value="${PREF.soonDays}"></div>
      <div class="field span2"><label>Your own shapes <span class="muted small">(comma separated)</span></label><input name="custom_shapes" value="${esc((m.custom_shapes || []).join(', '))}" placeholder="e.g. Trillion, Old mine cut"></div>
      <div class="field"><label>Your own colours <span class="muted small">(comma separated)</span></label><input name="custom_colors" value="${esc((m.custom_colors || []).join(', '))}" placeholder="e.g. G-H, Fancy Yellow"></div>
      <div class="field"><label>Your own clarities <span class="muted small">(comma separated)</span></label><input name="custom_clarities" value="${esc((m.custom_clarities || []).join(', '))}" placeholder="e.g. VS-SI"></div>
      <div class="field span2"><label>Your own payment modes <span class="muted small">(comma separated)</span></label><input name="custom_modes" value="${esc((m.custom_modes || []).join(', '))}" placeholder="e.g. Hawala, Card"></div>
    </div>
    <p class="hint">Signed in as <b>${esc(DB.user ? DB.user.email : '')}</b>${DB.demo ? ' · <b>Demo mode</b>: data is saved only in this browser. Add your Supabase keys in config.js to store it online.' : ' · Data stored securely in Supabase.'}</p>
    <div class="form-actions">${DB.demo ? '<button type="button" class="btn danger ghost left" data-wipe>Clear demo data</button>' : ''}<button type="button" class="btn ghost" data-close>Cancel</button><button class="btn primary" type="submit">Save</button></div></form>`,
    onMount(el) {
      const form = el.querySelector('form');
      const wipe = el.querySelector('[data-wipe]');
      if (wipe) wipe.onclick = async () => { if (await confirmDialog('Delete all demo data in this browser?')) { TABLES.forEach(t => { S[t] = []; }); DB.saveDemo(); p.close(); refresh(); toast('Demo data cleared'); } };
      form.addEventListener('submit', async e => {
        e.preventDefault();
        await busy(form.querySelector('[type=submit]'), async () => {
          const v = formData(form);
          PREF.currency = v.currency; PREF.soonDays = Math.max(0, parseInt(v.soonDays, 10) || 0); savePrefs();
          const list = t => uniq(String(t || '').split(','));
          await DB.updateMeta({ business_name: v.business_name.trim(), full_name: v.full_name.trim(), custom_shapes: list(v.custom_shapes), custom_modes: list(v.custom_modes), custom_colors: list(v.custom_colors), custom_clarities: list(v.custom_clarities) });
          p.close(); refresh(); toast('Settings saved');
        });
      });
    }
  });
};

/* =====================================================================
   AUTH SCREEN
   ===================================================================== */
function showAuth(mode = 'login', msg = '') {
  $('#app').classList.add('hidden'); $('#boot').classList.add('hidden');
  $('#auth').classList.remove('hidden');
  document.title = `${mode === 'signup' ? 'Create account' : 'Log in'} · ${CFG.APP_NAME}`;
  const box = $('#authForm');
  const demoNote = DB.demo ? `<div class="demo-note"><b>Demo mode</b> — Supabase keys are not set in <code>config.js</code>, so accounts and data are saved only in this browser.</div>` : '';
  if (mode === 'recover') {
    box.innerHTML = `<h2>Set a new password</h2><p class="muted">Choose a new password for your account.</p>
      <form id="af" novalidate><div class="field"><label>New password</label><input type="password" name="pw" minlength="6" autocomplete="new-password" required></div>
      <div class="field"><label>Confirm password</label><input type="password" name="pw2" autocomplete="new-password" required></div>
      <div class="auth-msg" role="alert"></div><button class="btn primary block" type="submit">Update password</button></form>`;
  } else if (mode === 'forgot') {
    box.innerHTML = `<h2>Reset password</h2><p class="muted">We'll email you a link to set a new password.</p>
      <form id="af" novalidate><div class="field"><label>Email</label><input type="email" name="email" autocomplete="email" required></div>
      <div class="auth-msg" role="alert"></div><button class="btn primary block" type="submit">Send reset link</button></form>
      <p class="switch"><button class="link" data-auth="login">← Back to log in</button></p>`;
  } else {
    const su = mode === 'signup';
    box.innerHTML = `${demoNote}<div class="auth-tabs" role="tablist"><button class="${su ? '' : 'on'}" data-auth="login" role="tab">Log in</button><button class="${su ? 'on' : ''}" data-auth="signup" role="tab">Create account</button></div>
      <h2>${su ? 'Create your account' : 'Welcome back'}</h2><p class="muted">${su ? 'Set up your diamond business in a minute.' : 'Log in to manage your purchases, sales and payments.'}</p>
      <form id="af" novalidate>
        ${su ? `<div class="field"><label>Business name</label><input name="business_name" autocomplete="organization" placeholder="e.g. Shree Gems" required></div>
        <div class="field"><label>Your name</label><input name="full_name" autocomplete="name" required></div>` : ''}
        <div class="field"><label>Email</label><input type="email" name="email" autocomplete="email" required></div>
        <div class="field"><label>Password ${su ? '<span class="muted small">(at least 6 characters)</span>' : ''}</label>
          <div class="pw"><input type="password" name="pw" minlength="6" autocomplete="${su ? 'new-password' : 'current-password'}" required><button type="button" class="icon-btn sm" data-eye aria-label="Show password">${icon('eye')}</button></div></div>
        ${su ? `<div class="field"><label>Confirm password</label><input type="password" name="pw2" autocomplete="new-password" required></div>` : ''}
        ${su ? '' : '<div class="row-end"><button type="button" class="link" data-auth="forgot">Forgot password?</button></div>'}
        <div class="auth-msg" role="alert"></div>
        <button class="btn primary block" type="submit">${su ? 'Create account' : 'Log in'}</button>
      </form>
      <p class="switch">${su ? 'Already have an account? <button class="link" data-auth="login">Log in</button>' : 'New here? <button class="link" data-auth="signup">Create an account</button>'}</p>`;
  }
  const form = $('#af'); const out = box.querySelector('.auth-msg');
  const say = (t, ok) => { out.className = 'auth-msg ' + (ok ? 'ok' : 'err'); out.textContent = t; };
  if (msg) say(msg, true);
  const eye = box.querySelector('[data-eye]');
  if (eye) eye.onclick = () => { const i = form.elements.pw; i.type = i.type === 'password' ? 'text' : 'password'; };
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const v = formData(form); const btn = form.querySelector('[type=submit]');
    const lab = btn.innerHTML; btn.disabled = true; btn.innerHTML = '<span class="spin"></span> Please wait…';
    try {
      if (mode === 'recover') {
        if ((v.pw || '').length < 6) throw new Error('Password must be at least 6 characters.');
        if (v.pw !== v.pw2) throw new Error('Passwords do not match.');
        await DB.updatePassword(v.pw); history.replaceState(null, '', location.pathname); await enterApp(); toast('Password updated'); return;
      }
      if (!/^\S+@\S+\.\S+$/.test(v.email || '')) throw new Error('Please enter a valid email address.');
      if (mode === 'forgot') { await DB.resetPassword(v.email.trim()); say('If an account exists for this email, a reset link is on its way. Check your inbox.', true); return; }
      if ((v.pw || '').length < 6) throw new Error('Password must be at least 6 characters.');
      if (mode === 'signup') {
        if (!v.business_name.trim() || !v.full_name.trim()) throw new Error('Please fill in business name and your name.');
        if (v.pw !== v.pw2) throw new Error('Passwords do not match.');
        const r = await DB.signUp(v.email.trim(), v.pw, { business_name: v.business_name.trim(), full_name: v.full_name.trim() });
        if (r.needsConfirm) { showAuth('login', 'Account created! Please open the confirmation email we sent you, then log in.'); return; }
        await enterApp(); toast('Account created — welcome!');
      } else {
        await DB.signIn(v.email.trim(), v.pw); await enterApp();
      }
    } catch (err) {
      let m = errMsg(err);
      if (/Invalid login credentials/i.test(m)) m = 'Wrong email or password.';
      if (/Email not confirmed/i.test(m)) m = 'Please confirm your email first — check your inbox for the link.';
      say(m);
    } finally { if (document.body.contains(btn)) { btn.disabled = false; btn.innerHTML = lab; } }
  });
}
document.addEventListener('click', e => { const a = e.target.closest('[data-auth]'); if (a) { e.preventDefault(); showAuth(a.dataset.auth); } });

async function enterApp() {
  $('#auth').classList.add('hidden'); $('#boot').classList.remove('hidden');
  try {
    await DB.loadAll();
  } catch (e) {
    console.error(e);
    $('#boot').innerHTML = `<div class="boot-err"><h2>Could not load your data</h2><p>${esc(errMsg(e))}</p><p class="muted small">If you just created the Supabase project, make sure you ran <code>supabase/schema.sql</code> in the SQL editor.</p><button class="btn primary" onclick="location.reload()">Try again</button> <button class="btn ghost" data-act="logout">Log out</button></div>`;
    return;
  }
  derive(); refreshDatalists();
  $('#boot').classList.add('hidden'); $('#app').classList.remove('hidden');
  $('#demoBanner').classList.toggle('hidden', !DB.demo);
  const h = location.hash.slice(1);
  go(PAGES[h] ? h : 'dashboard');
}

/* ---------- boot ---------- */
(async function boot() {
  try { DB.init(); } catch (e) { $('#boot').innerHTML = `<div class="boot-err"><h2>Setup problem</h2><p>${esc(e.message)}</p></div>`; return; }
  const recovering = /type=recovery/.test(location.hash);
  if (!DB.demo) {
    DB.sb.auth.onAuthStateChange((ev, session) => {
      if (ev === 'PASSWORD_RECOVERY') showAuth('recover');
      if (ev === 'SIGNED_OUT') { DB.user = null; if ($('#auth').classList.contains('hidden')) showAuth('login'); }
      if (session) DB.user = session.user;
    });
  }
  const user = await DB.getUser().catch(() => null);
  if (recovering && !DB.demo) { showAuth('recover'); return; }
  if (user) enterApp(); else showAuth('login');
})();
