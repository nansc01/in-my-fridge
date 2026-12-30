// Accounts, storage and AI for the website. It gives app.js the same storage and AI calls it uses inside Claude.
(() => {
  const C = window.CONFIG || {}, el = i => document.getElementById(i), gate = el('gate');
  const text = (i, t) => { el(i).textContent = t; };
  if (!/^https?:\/\/\S+$/.test(C.url || '') || !C.key) { gate.hidden = false; el('gform').hidden = true; text('gmsg', 'Almost there. Add your Supabase URL and publishable key to config.js.'); return; }
  document.documentElement.classList.toggle('noai', !C.ai);
  const sb = supabase.createClient(C.url.trim().replace(/\/+$/, ''), C.key.trim());
  let me = null, started = false, left = null;
  const ok = async p => { const { data, error } = await p; if (error) throw error; return data; };
  // Saving tries once more after a dropped connection or an expired sign-in before it tells anyone.
  const sure = async f => { try { return await ok(f()); } catch (e) { const lapsed = /^PGRST30/.test(e?.code || ''); if (!lapsed && !/fetch|network|load failed/i.test(e?.message || '')) throw e; await new Promise(r => setTimeout(r, 900)); if (lapsed) await sb.auth.refreshSession(); return ok(f()); } };

  // ---------- Storage ----------
  const subs = [], refresh = kind => Promise.all(subs.filter(s => !kind || s.kind === kind).map(s => s.run()));
  const watch = (kind, load, cb, bad) => { const s = { kind, run: () => load().then(cb).catch(e => bad?.(e)) }; subs.push(s); s.run(); return () => subs.splice(subs.indexOf(s), 1); };
  const snap = (id, data) => ({ id, exists: !!data, data: () => data ? structuredClone(data) : undefined, metadata: { fromCache: false } });
  const mine = kind => { const T = () => sb.from('private_docs'), one = id => { const self = {
    get: async () => { const l = await ok(T().select('data').eq('user_id', me.id).eq('kind', kind).eq('id', id)); return snap(id, l[0]?.data); },
    set: async data => { await sure(() => T().upsert({ user_id: me.id, kind, id, data })); if (kind === 'saved') refresh(kind); },
    delete: async () => { await sure(() => T().delete().eq('user_id', me.id).eq('kind', kind).eq('id', id)); refresh(kind); },
    onSnapshot: (cb, bad) => watch(kind, self.get, cb, bad) }; return self; };
    return { doc: one, onSnapshot: (cb, bad) => watch(kind, async () => ({ docs: (await ok(T().select('id,data').eq('user_id', me.id).eq('kind', kind))).map(r => snap(r.id, r.data)) }), cb, bad) }; };
  const shared = { doc: uid => ({
      get: async () => snap(uid, (await ok(sb.from('community').select('data').eq('user_id', uid)))[0]?.data),
      set: async data => { await ok(uid === me.id ? sb.from('community').upsert({ user_id: uid, data }) : sb.from('community').update({ data }).eq('user_id', uid)); await refresh('community'); } }),
    onSnapshot: (cb, bad) => watch('community', async () => ({ docs: (await ok(sb.from('community').select('user_id,data').limit(500))).map(r => snap(r.user_id, r.data)) }), cb, bad) };
  const db = {
    collection: p => p === 'community' ? shared : mine(/\/lists\/kitchen$/.test(p) ? 'kitchen' : 'saved'),
    doc: p => { const i = p.lastIndexOf('/'); return db.collection(p.slice(0, i)).doc(p.slice(i + 1)); } };
  // Coming back to the app picks up changes made on another device.
  document.addEventListener('visibilitychange', () => { if (!document.hidden && started) refresh(); });

  // ---------- AI ----------
  const b64 = b => new Promise((y, n) => { const r = new FileReader(); r.onload = () => y({ type: b.type, data: r.result.split(',')[1] }); r.onerror = n; r.readAsDataURL(b); });
  const LIMITS = { person: 'You have used today’s AI requests. You get more tomorrow.', everyone: 'Everyone’s AI requests for today are used up. Try again tomorrow.' };
  const month = x => `You have used your ${x.limit} ${x.why === 'photos' ? 'photo scans' : 'price checks'} for this month. You get more on ${new Date(x.again + 'T12:00').toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}.`;
  const ask = async (prompt, o = {}) => {
    const { data: { session } } = await sb.auth.getSession(); if (!session) throw { say: 'Sign in again to use AI.' };
    let r; try { r = await fetch(C.url.trim().replace(/\/+$/, '') + '/functions/v1/ai', { method: 'POST', signal: o.signal, headers: { 'content-type': 'application/json', apikey: C.key.trim(), authorization: 'Bearer ' + session.access_token }, body: JSON.stringify({ prompt, webSearch: !!o.webSearch, images: await Promise.all((o.images || []).map(b64)) }) }); }
    catch (e) { throw e?.name === 'AbortError' ? { code: 'cancelled' } : { say: 'No connection to AI. Check your internet and try again.' }; }
    const x = await r.json().catch(() => ({})); if (typeof x.left === 'number') left = x.left;
    if (x.code === 'daily_limit') throw { say: x.again ? month(x) : x.why === 'person' && x.left > 0 ? `Price estimates use 3 AI requests and you have ${x.left} left today.` : LIMITS[x.why] };
    if (!r.ok) throw { code: x.code, say: r.status === 401 ? 'Sign in again to use AI.' : r.status === 404 ? 'AI is not set up on this site yet.' : undefined };
    return x; };
  const json = async (p, o) => { const t = (await ask(p, o)).text || ''; const s = t.replace(/```(?:json)?/g, ''), at = s.search(/[[{]/); if (at < 0) throw { code: 'bad_json' };
    for (let end = s.length; end > at;) { end = Math.max(s.lastIndexOf('}', end - 1), s.lastIndexOf(']', end - 1)) + 1; if (end <= at) break; try { return JSON.parse(s.slice(at, end)); } catch { end--; } } throw { code: 'bad_json' }; };
  const ai = { json, limits: async () => ({ images: { maxCount: 6 }, webSearch: true }) };

  const downloads = { save: async ({ filename, data }) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: 'text/calendar' })); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); } };
  const user = { id: async () => me.id, isOwner: async () => ok(sb.rpc('is_owner')) };
  const caps = { db, user, sample: C.ai ? ai : null, downloads };
  window.claude = { use: async n => caps[n] || null };

  // ---------- Sign in ----------
  // The fridge on the sign-in page: food pops out, its eyes follow the pointer or the typing, and it looks away from passwords.
  const stage = el('stage');
  [['tomato', -112, -96, -10], ['cheese', 104, -112, 10], ['broccoli', -146, -28, 8], ['egg', 146, -44, -8], ['shrimp', 98, 24, 12], ['carrot', -118, 44, -14], ['lemon', 142, 66, 10], ['mushroom', -64, -142, -8], ['avocado', 56, -146, 8]].forEach(([k, x, y, r], n) => stage.insertAdjacentHTML('beforeend', `<div class="fd" style="--x:${x}px;--y:${y}px;--r:${r}deg;--n:${n}"><svg viewBox="0 0 56 52">${artOf(k)}</svg></div>`));
  el('pantry').innerHTML = [['soy sauce', 1], ['rice', 1], ['garlic', .7], ['laoganma', .95], ['bread', .9], ['olive oil', 1.05], ['pumpkin', .95], ['flour', 1], ['honey', .85], ['banana', .85], ['tomato soup', .8], ['vinegar', 1], ['corn', .85], ['salt', .85], ['pineapple', 1.05]].map(([k, z], n) => `<svg style="--k:${z};--n:${n}" viewBox="0 0 56 52" preserveAspectRatio="xMidYMax meet">${artOf(k)}</svg>`).join('');
  const PLATES = [['Kung pao chicken', 'Entree', 'chicken,peanut,chili pepper,green onion', 'China'], ['Borscht', 'Soup', 'beet,carrot,potato,sour cream', 'Ukraine'], ['Shrimp noodles', 'Noodles and rice', 'noodles,shrimp,green onion', 'China'], ['Margherita pizza', 'Entree', 'tomato,cheese,basil', 'Italy'], ['Chicken satay skewers', 'Entree', 'chicken,bell pepper,onion', 'Indonesia'], ['Greek salad', 'Salad', 'lettuce,tomato,cucumber,cheese,olive', 'Greece'], ['Fried eggs', 'Breakfast', 'egg', 'United States'], ['Beef tacos', 'Entree', 'beef,tomato,lettuce,lime', 'Mexico'], ['Chicken curry', 'Entree', 'chicken,potato,carrot', 'India'], ['Chocolate chip cookies', 'Dessert', 'flour,chocolate', 'United States'], ['Yangzhou fried rice', 'Noodles and rice', 'rice,egg,pea,shrimp,carrot', 'China'], ['Blueberry pancakes', 'Breakfast', 'flour,blueberry', 'United States'], ['Broccoli beef', 'Entree', 'beef,broccoli', 'China'], ['Strawberry cheesecake', 'Dessert', 'strawberry,cream cheese', 'United States']];
  const row = PLATES.map(([title, type, ks, country], n) => `<svg viewBox="31 11 98 98">${dishArt({ id: 'belt' + n, title, type, country, ingredients: ks.split(',').map(k => ({ n: k, k })) })}</svg>`).join('');
  el('belt').innerHTML = row.repeat(4);
  const look = (x, y) => { const b = stage.querySelector('.fxt').getBoundingClientRect(), a = Math.atan2(y - b.top - b.height / 2, x - b.left - b.width / 2); stage.style.setProperty('--ex', Math.cos(a) * 4 + 'px'); stage.style.setProperty('--ey', Math.sin(a) * 5 + 'px'); };
  gate.addEventListener('pointermove', e => look(e.clientX, e.clientY));
  gate.addEventListener('focusin', e => { stage.classList.toggle('shy', e.target.type === 'password'); const b = e.target.getBoundingClientRect(); look(b.left + b.width / 2, b.top); });
  gate.addEventListener('focusout', () => stage.classList.remove('shy'));
  gate.addEventListener('input', e => { const b = e.target.getBoundingClientRect(); look(b.left + Math.min(b.width, 20 + e.target.value.length * 9), b.top); });
  const KEYS = ['fridge1', 'fridge1tr', 'fridge1saved'], WHO = 'fridge-user';
  const forget = () => { try { for (const k of [...KEYS, WHO]) localStorage.removeItem(k); } catch {} };
  const nameOf = () => (me.user_metadata?.name || '').slice(0, 40);
  function start(u) {
    if (started) return; started = true; me = u;
    try { if (localStorage.getItem(WHO) !== u.id) { forget(); localStorage.setItem(WHO, u.id); } } catch {}
    gate.hidden = true; el('app').hidden = false; el('acct').hidden = false; text('acct', (nameOf() || u.email)[0].toUpperCase()); user.isOwner().then(o => { window.ACCOUNT.isOwner = o; }, () => {});
    const s = document.createElement('script'); s.src = 'app.js'; s.onload = () => { if (!el('fby').value) el('fby').value = nameOf(); const a = document.createElement('script'); a.src = 'account.js'; const c = document.createElement('script'); c.src = 'community.js'; document.body.append(c, a); }; document.body.append(s);
  }
  let how = 'up';
  const FACE = { up: ['Create your account', 'Create account', 'new-password'], in: ['Welcome back', 'Sign in', 'current-password'], forgot: ['Reset your password', 'Email me a link', ''], fresh: ['Choose a new password', 'Save password', 'new-password'] };
  const face = m => { how = m; const [h, b, ac] = FACE[m]; text('gh', h); text('gb', b); text('gmsg', '');
    el('gnl').hidden = m !== 'up'; el('gn').required = m === 'up'; el('gel').hidden = m === 'fresh'; el('ge').required = m !== 'fresh';
    el('gpl').hidden = m === 'forgot'; el('gp').required = m !== 'forgot'; el('gp').autocomplete = ac; el('gp').minLength = m === 'in' ? 1 : 8; el('gtip').hidden = m === 'in' || m === 'forgot'; el('gpriv').hidden = m !== 'up';
    text('gswap', m === 'up' ? 'I already have an account' : 'Create a new account'); el('gswap').hidden = m === 'fresh'; el('gforgot').hidden = m !== 'in' || !C.passwordEmails; };
  const SAY = { invalid_credentials: 'That email and password do not match.', user_already_exists: 'You already have an account with this email. Sign in instead.', email_exists: 'You already have an account with this email. Sign in instead.', weak_password: 'Choose a longer password.', email_address_invalid: 'Check the email address.', validation_failed: 'Check the email address.', email_not_confirmed: 'Open the link in your confirmation email first.', email_address_not_authorized: 'New accounts are not open yet. Ask the person who shared this app to turn off email confirmation.', signup_disabled: 'New accounts are closed right now.', over_request_rate_limit: 'Too many tries. Wait a few minutes.', over_email_send_rate_limit: 'Too many emails sent. Try again in an hour.', same_password: 'Choose a password you have not used here before.' };
  const why = e => SAY[e?.code] || (/fetch/i.test(e?.message || '') ? 'No connection. Check your internet and try again.' : 'That did not work. Please try again.');
  el('gswap').onclick = () => face(how === 'up' ? 'in' : 'up'); el('gforgot').onclick = () => face('forgot');
  el('gform').onsubmit = async e => {
    e.preventDefault(); const email = el('ge').value.trim(), password = el('gp').value; el('gb').disabled = true; text('gmsg', 'One moment…');
    try {
      if (how === 'up') { const d = await ok(sb.auth.signUp({ email, password, options: { data: { name: el('gn').value.trim().slice(0, 40) } } })); if (d.session) start(d.user); else { face('in'); text('gmsg', 'Check your email for a confirmation link, then sign in.'); } }
      else if (how === 'in') start((await ok(sb.auth.signInWithPassword({ email, password }))).user);
      else if (how === 'forgot') { await ok(sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname })); text('gmsg', 'If that email has an account, a link is on its way.'); }
      else start((await ok(sb.auth.updateUser({ password }))).user);
      if (started) el('gp').value = '';
    } catch (x) { text('gmsg', why(x)); }
    el('gb').disabled = false;
  };
  let recovering = /type=recovery/.test(location.hash);
  sb.auth.onAuthStateChange((ev, s) => { if (ev === 'PASSWORD_RECOVERY') { recovering = true; gate.hidden = false; face('fresh'); } if (ev === 'SIGNED_OUT' && started) { forget(); location.reload(); } });
  sb.auth.getSession().then(({ data }) => { if (recovering && data.session) { gate.hidden = false; face('fresh'); } else if (data.session) start(data.session.user); else { gate.hidden = false; let been = false; try { been = !!localStorage.getItem('fridge-been'); } catch {} face(been ? 'in' : 'up'); } });

  // ---------- Account ----------
  // account.js draws the account sheet with these.
  window.ACCOUNT = { sb, ok, refresh: () => refresh('community'), why, conf: C, name: nameOf, isOwner: false, get me() { return me; }, set me(u) { me = u; } };
  // An invite link survives signing up, then account.js asks about it.
  const inv = new URLSearchParams(location.search).get('friend');
  if (inv && /^[a-z0-9]{6,40}$/i.test(inv)) { try { sessionStorage.setItem('fridge-invite', inv); } catch {} history.replaceState(null, '', location.pathname); text('gnote', 'A friend invited you. Create an account or sign in to connect.'); }
})();
