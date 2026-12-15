// Stands in for the claude.ai page storage that the NOC page uses (window.claude.use('db')),
// backed by one Supabase table. Everyone can read; only a signed-in uploader can write.
(function () {
  const C = window.NOC_CONFIG || {};
  const ready = !!(C.supabaseUrl && C.supabaseAnonKey);
  const REST = C.supabaseUrl + '/rest/v1/' + (C.table || 'noc_docs');
  const AUTH = C.supabaseUrl + '/auth/v1';
  const SKEY = 'noc_session';

  let session = null;
  try { session = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) { session = null; }
  const saveSession = s => { session = s; if (s) localStorage.setItem(SKEY, JSON.stringify(s)); else localStorage.removeItem(SKEY); paintBadge(); };

  async function authCall(path, body) {
    const r = await fetch(AUTH + path, { method: 'POST', headers: { apikey: C.supabaseAnonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error_description || j.msg || j.message || ('Sign-in failed (' + r.status + ')'));
    return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: j.user && j.user.email };
  }
  async function token() {
    if (!session) return null;
    if (Date.now() > session.expires_at - 60000) {
      try { saveSession(await authCall('/token?grant_type=refresh_token', { refresh_token: session.refresh_token })); }
      catch (e) { saveSession(null); return null; }
    }
    return session.access_token;
  }
  async function api(url, opt) {
    opt = opt || {};
    const t = await token();
    const h = { apikey: C.supabaseAnonKey, 'Content-Type': 'application/json' };
    if (t) h.Authorization = 'Bearer ' + t;
    const r = await fetch(url, Object.assign({}, opt, { headers: Object.assign(h, opt.headers || {}) }));
    if (!r.ok) throw new Error('Storage error ' + r.status + ': ' + (await r.text()).slice(0, 200));
    return r.status === 204 ? null : r.json();
  }
  const split = p => { const i = p.indexOf('/'); return [p.slice(0, i), p.slice(i + 1)]; };
  const tsOf = d => { const v = d && (d.cpT ?? d.t ?? d.asOf); return typeof v === 'number' ? Math.round(v) : null; };
  const wrap = row => ({ exists: !!row, id: row && row.id, data: () => row ? row.data : undefined });

  const DB = {
    doc(path) {
      const [coll, id] = split(path);
      return {
        async get() {
          const rows = await api(`${REST}?select=id,data&coll=eq.${encodeURIComponent(coll)}&id=eq.${encodeURIComponent(id)}`);
          return wrap(rows[0]);
        },
        async set(data) {
          if (!session) throw new Error('Sign in as uploader to save');
          await api(`${REST}?on_conflict=coll,id`, { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify({ coll, id, ts: tsOf(data), data }) });
        }
      };
    },
    collection(coll) {
      const filters = [];
      const q = {
        where(field, op, val) {
          const opMap = { '>=': 'gte', '>': 'gt', '<=': 'lte', '<': 'lt', '==': 'eq' };
          const col = (field === 'cpT' || field === 't' || field === 'asOf') ? 'ts' : `data->>${field}`;
          filters.push(`${col}=${opMap[op] || 'eq'}.${encodeURIComponent(val)}`);
          return q;
        },
        async get() {
          let all = [], from = 0;
          for (;;) {
            const page = await api(`${REST}?select=id,data&coll=eq.${encodeURIComponent(coll)}${filters.map(f => '&' + f).join('')}&order=id`, { headers: { Range: `${from}-${from + 999}` } });
            all = all.concat(page);
            if (page.length < 1000) break;
            from += 1000;
          }
          return { docs: all.map(wrap), metadata: { fromCache: false } };
        }
      };
      return q;
    }
  };

  window.claude = window.claude || {};
  window.claude.use = async name => (name === 'db' && ready) ? DB : null;

  // Small uploader sign-in badge, bottom-right.
  let badge;
  function paintBadge() {
    if (!badge) return;
    badge.innerHTML = !ready ? 'Offline mode (no shared storage set)'
      : session ? `Uploader: ${session.email || 'signed in'} · <a href="#" data-noc="out">Sign out</a>`
      : `Viewing shared data · <a href="#" data-noc="in">Uploader sign-in</a>`;
  }
  function openForm() {
    const f = document.createElement('div');
    f.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.5);z-index:50;display:grid;place-items:center;padding:16px';
    f.innerHTML = `<form style="background:var(--card,#fff);color:var(--ink,#111);border-radius:12px;padding:18px;width:min(360px,100%);display:grid;gap:10px">
      <b style="font-size:17px">Uploader sign-in</b>
      <span style="font-size:13px;opacity:.75">Only the person who uploads the hourly alarm export needs to sign in.</span>
      <input name="e" type="email" placeholder="Email" required autocomplete="username" style="padding:10px;border-radius:8px;border:1px solid #ccc">
      <input name="p" type="password" placeholder="Password" required autocomplete="current-password" style="padding:10px;border-radius:8px;border:1px solid #ccc">
      <span data-m style="font-size:13px;color:#e5484d"></span>
      <div style="display:flex;gap:8px;justify-content:flex-end"><button type="button" data-su>Create account</button><button type="button" data-x>Cancel</button><button type="submit" style="background:#00463c;color:#fff">Sign in</button></div></form>`;
    document.body.appendChild(f);
    f.querySelector('[data-x]').onclick = () => f.remove();
    f.querySelector('[data-su]').onclick = async () => {
      const form = f.querySelector('form'), m = f.querySelector('[data-m]');
      if (!form.reportValidity()) return;
      m.textContent = 'Creating account…';
      try {
        const r = await fetch(AUTH + '/signup', { method: 'POST', headers: { apikey: C.supabaseAnonKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: form.e.value.trim(), password: form.p.value }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.msg || j.error_description || j.message || ('Sign-up failed (' + r.status + ')'));
        if (j.access_token) { saveSession({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: j.user && j.user.email }); f.remove(); }
        else m.textContent = 'Account created. Confirm the email Supabase sent, then sign in. Ask the NOC admin to add you as an uploader.';
      } catch (e) { m.textContent = e.message; }
    };
    f.querySelector('form').onsubmit = async ev => {
      ev.preventDefault();
      const m = f.querySelector('[data-m]'); m.textContent = 'Signing in…';
      try { saveSession(await authCall('/token?grant_type=password', { email: ev.target.e.value.trim(), password: ev.target.p.value })); f.remove(); }
      catch (e) { m.textContent = e.message; }
    };
  }
  document.addEventListener('DOMContentLoaded', () => {
    badge = document.createElement('div');
    badge.style.cssText = 'position:fixed;right:8px;bottom:calc(8px + var(--noc-nav, 0px));z-index:40;background:#00463c;color:#fff;font:12.5px Inter,system-ui,sans-serif;padding:6px 10px;border-radius:99px;opacity:.92';
    badge.addEventListener('click', e => {
      const a = e.target.closest('[data-noc]'); if (!a) return; e.preventDefault();
      if (a.dataset.noc === 'in') openForm(); else saveSession(null);
    });
    document.body.appendChild(badge); paintBadge();
    const style = document.createElement('style'); style.textContent = '[data-noc]{color:#e6f5c8}'; document.head.appendChild(style);
  });
})();
