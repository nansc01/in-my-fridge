// The account sheet: picture, favourites, activity and friends. Loaded after app.js, once someone is signed in.
(() => {
  const X = window.ACCOUNT, { sb, ok, why, conf } = X, $ = i => document.getElementById(i), A = $('ad');
  let prof = null, inbox = [], mail = [], friends = [], feed = [], ready = null, view = 'mine', at = null, list = [];
  const uid = () => X.me.id, SAFE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  const face = (p, cls = '') => `<span class="av ${cls}">${p?.avatar && SAFE.test(p.avatar) ? `<img src="${p.avatar}" alt="">` : esc((p?.name || '?')[0].toUpperCase())}</span>`;
  const missingSetup = e => ['PGRST202', 'PGRST205', '42P01', '42883'].includes(e?.code);
  const note = t => { $('am').textContent = t || ''; };
  const ago = t => { const m = Math.max(0, (Date.now() - new Date(t)) / 60000); return m < 1 ? 'just now' : m < 60 ? Math.round(m) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : m < 43200 ? Math.round(m / 1440) + (m < 2160 ? ' day ago' : ' days ago') : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }); };
  const VERB = { shared: 'Shared', saved: 'Saved', loved: 'Favorited', cooked: 'Cooked', friend: 'Became friends with' };
  const ICONS = { shared: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6', saved: 'M7 4h10v16l-5-4-5 4z', loved: 'M12 20S4 15 4 9.500A4 4 0 0 1 12 7a4 4 0 0 1 8 2.500C20 15 12 20 12 20z', cooked: 'M4 11h16a8 8 0 0 1-16 0zM9 4c-1 1 1 2 0 4M14 4c-1 1 1 2 0 4', friend: 'M9 11a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM2.500 20a6.500 6.500 0 0 1 13 0M19 8v6M16 11h6' };
  const icon = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}"/></svg>`;

  // ---------- Loading ----------
  async function load() {
    try {
      let p = (await ok(sb.from('profiles').select('user_id,name,avatar,share_saved').eq('user_id', uid())))[0];
      if (!p) { p = { user_id: uid(), name: X.name() || 'A home cook' }; await ok(sb.from('profiles').upsert(p)); p = { ...p, avatar: null, share_saved: true }; }
      prof = p; friends = await ok(sb.rpc('my_friends')); ready = true;
    } catch (e) { if (missingSetup(e)) ready = false; }
    corner(); if (A.open && !typing()) draw(); invited(); post();
  }
  // Messages: the owner's badge counts unanswered ones, everyone else's counts new replies.
  const SEEN = 'fridge-reply-seen', seen = () => { try { return localStorage.getItem(SEEN) || ''; } catch { return ''; } }, typing = () => [...A.querySelectorAll('textarea')].some(t => t.value.trim());
  const news = () => X.isOwner ? inbox.filter(m => !m.done).length + flagged.length : 0, replies = () => mail.filter(m => m.reply && m.replied_at > seen()).length;
  async function post() { try { mail = await ok(sb.from('feedback').select('id,kind,body,at,reply,replied_at').eq('user_id', uid()).order('id', { ascending: false }).limit(30)); if (X.isOwner) { inbox = await ok(sb.rpc('admin_feedback')); flagged = await ok(sb.rpc('admin_reports')); } corner(); } catch { corner(); } }
  function corner() { const n = friends.filter(f => f.state === 'asks').length + news() + replies(); $('acct').innerHTML = (prof?.avatar && SAFE.test(prof.avatar) ? `<img src="${prof.avatar}" alt="">` : esc((prof?.name || X.name() || X.me.email)[0].toUpperCase())) + (n ? `<em>${n}</em>` : ''); $('acct').setAttribute('aria-label', 'Your account' + (n ? `, ${n} new` : '')); }
  const log = async (kind, title, ref = '') => { if (!ready) return; try { await ok(sb.from('activity').insert({ kind, title: String(title).slice(0, 90), ref: String(ref).slice(0, 120) })); } catch {} };

  // ---------- Recipes inside the sheet ----------
  // Someone else's recipe is never trusted as it is: library dishes come from this app's own copy, and the rest is rebuilt field by field.
  const fromFriend = d => { try { const r = JSON.parse(d.json), own = LIB.find(x => x.id === r.id); if (own) return { ...own, fav: !!r.fav }; const c = clean({ ...r, cid: r.cid || r.id || r.title }, '', ''); return c && { ...c, uid: '', by: '', zh: String(r.zh || '').slice(0, 40), ai: !!r.ai, fav: !!r.fav }; } catch { return null; } };
  const tiles = l => { list = l; return `<div class="grid">${l.map((r, i) => `<button class="c" data-ar="${i}"><span class="im">${pic(r)}</span><h3>${r.fav ? '<i class="hrt">♥</i> ' : ''}${esc(r.title)}</h3><small>${esc(sub(r))}</small></button>`).join('')}</div>`; };
  const findDish = ref => ref && (([...saved, ...posts, ...LIB].find(r => String(idOf(r)) === ref) || LIB.find(r => r.was.includes(ref))));
  const rows = (l, who) => l.length ? `<ul class="fl">${l.map(x => { const d = x.kind !== 'friend' && findDish(x.ref); return `<li>${icon(x.kind)}<div><span>${who ? `<b>${esc(who)}</b> ${VERB[x.kind].toLowerCase()}` : VERB[x.kind]} ${d ? `<button class="lnk" data-ref="${esc(x.ref)}">${esc(x.title)}</button>` : `<b>${esc(x.title)}</b>`}</span><small>${ago(x.at)}</small></div></li>`; }).join('')}</ul>` : '';

  // ---------- The sheet ----------
  const TABS = () => [['mine', 'Saved'], ['act', 'Activity'], ['friends', 'Friends'], ['contact', 'Contact'], ...(X.isOwner ? [['admin', 'Admin']] : []), ['set', 'Settings']];
  const setup = () => X.isOwner ? '<p class="warn">One step left for you as the owner: run upgrade-friends.sql once in the Supabase SQL Editor. It switches on pictures, activity and friends.</p>' : '<p>This part is not switched on yet. Check back soon.</p>';
  function draw() {
    const n = friends.filter(f => f.state === 'asks').length, p = prof || { name: X.name() || X.me.email };
    $('ab').innerHTML = `<div class="who">${ready ? `<label class="avb">${face(p, 'xl')}<input type="file" id="avf" accept="image/*" aria-label="Change your picture"><span aria-hidden="true">Edit</span></label>` : face(p, 'xl')}<div><h2 id="ah">${esc(p.name)}</h2><p class="fine">${esc(X.me.email)}</p></div></div>
<div class="chips" role="tablist">${TABS().map(([k, t]) => `<button role="tab" data-tab="${k}" aria-selected="${view === k || view === 'person' && k === 'admin'}" aria-pressed="${view === k || view === 'person' && k === 'admin'}">${t}${(c => c ? ` <em>${c}</em>` : '')({ friends: n, contact: replies(), admin: news() }[k])}</button>`).join('')}</div><div id="av" class="sec" style="margin:0"></div>`;
    ({ mine: drawMine, act: drawAct, friends: drawFriends, contact: drawContact, admin: drawAdmin, person: drawPerson, set: drawSet, friend: drawFriend })[view]();
  }
  function drawMine() { const f = saved.filter(r => r.fav), o = saved.filter(r => !r.fav), l = [...f, ...o];
    if (!l.length) return void ($('av').innerHTML = '<p>Nothing saved yet. Open any recipe and tap Save, or tap the heart on its picture to make it a favorite.</p><button class="b go" data-find>Find a recipe</button>');
    const grid = (x, from) => tiles(x).replace(/data-ar="(\d+)"/g, (m, n) => `data-ar="${+n + from}"`);
    $('av').innerHTML = (f.length ? `<h3>Favorites</h3>${grid(f, 0)}` : '') + (o.length ? `<h3>${f.length ? 'Other saved recipes' : `${o.length} saved recipe${o.length > 1 ? 's' : ''}`}</h3>${grid(o, f.length)}` : ''); list = l; }
  async function drawAct() {
    if (ready === false) return void ($('av').innerHTML = setup());
    const show = () => { if (view === 'act') $('av').innerHTML = rows(feed) || '<p>Nothing here yet. Recipes you save, cook or share in the community show up here.</p><button class="b go" data-share>Share a recipe</button>'; };
    if (feed.length) show(); else $('av').innerHTML = '<p>Loading…</p>';
    try { feed = await ok(sb.from('activity').select('kind,title,ref,at').eq('user_id', uid()).order('id', { ascending: false }).limit(40)); show(); } catch (e) { if (view === 'act') $('av').innerHTML = missingSetup(e) ? setup() : '<p>Your activity did not load. Try again in a moment.</p>'; }
  }
  function drawFriends() {
    if (ready === false) return void ($('av').innerHTML = setup());
    const g = s => friends.filter(f => f.state === s), row = (f, b) => `<li>${face(f)}<div><b>${esc(f.name)}</b>${b}</div></li>`;
    $('av').innerHTML = `${g('asks').length ? `<h3>Friend requests</h3><ul class="fl">${g('asks').map(f => row(f, `<div class="row"><button class="b go" data-yes="${f.id}">Accept</button><button class="b" data-no="${f.id}">Decline</button></div>`)).join('')}</ul>` : ''}
${g('friend').length ? `<h3>Your friends</h3><ul class="fl">${g('friend').map(f => `<li class="tap"><button data-friend="${f.id}">${face(f)}<span><b>${esc(f.name)}</b><small>${f.shares ? 'See saved recipes' : 'Keeps saved recipes private'}</small></span></button></li>`).join('')}</ul>` : '<p>No friends here yet. Send your link to someone you cook with.</p>'}
<button class="b go" data-invite>Invite a friend</button>
${g('sent').length ? `<h3>Waiting for an answer</h3><ul class="fl">${g('sent').map(f => row(f, `<button class="lnk" data-cancel="${f.id}">Cancel request</button>`)).join('')}</ul>` : ''}
<p class="fine">Friends can see each other's saved recipes, favorites and cooking activity. They never see your fridge, diet, allergies or plans. You can turn sharing off in Settings.</p>`;
  }
  async function drawFriend() {
    const f = friends.find(x => x.id === at); if (!f || f.state !== 'friend') { view = 'friends'; return draw(); }
    const head = `<button class="lnk back" data-tab="friends">All friends</button><div class="who">${face(f, 'lg')}<div><h2>${esc(f.name)}</h2><p class="fine">Friends since ${new Date(f.at).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })}</p></div></div>`, foot = `<div class="row"><button class="b" data-unfriend>Remove friend</button>${window.blockBtn?.(f.id, f.name) || ''}</div>`;
    if (!f.shares) return void ($('av').innerHTML = head + `<p>${esc(f.name)} keeps saved recipes private.</p>` + foot);
    $('av').innerHTML = head + '<p>Loading recipes…</p>';
    try {
      const [docs, acts] = await Promise.all([ok(sb.from('private_docs').select('data').eq('user_id', f.id).eq('kind', 'saved').limit(300)), ok(sb.from('activity').select('kind,title,ref,at').eq('user_id', f.id).neq('kind', 'friend').order('id', { ascending: false }).limit(8))]);
      if (view !== 'friend' || at !== f.id) return; const l = docs.map(x => x.data).sort((a, b) => b.at - a.at).map(fromFriend).filter(Boolean).sort((a, b) => b.fav - a.fav);
      $('av').innerHTML = head + (l.length ? `<h3>${l.length} saved recipe${l.length > 1 ? 's' : ''}</h3>${tiles(l)}` : `<p>${esc(f.name)} has not saved any recipes yet.</p>`) + (acts.length ? `<h3>Lately</h3>${rows(acts, f.name)}` : '') + foot;
    } catch { if (view === 'friend') $('av').innerHTML = head + '<p>Their recipes did not load. Try again in a moment.</p>' + foot; }
  }
  window.onBlocked = async () => { await refresh(); if (A.open) draw(); };
  // ---------- Contact ----------
  const KINDS = { idea: 'Idea', problem: 'Something is wrong', other: 'Something else' }, KIND = { idea: 'Idea', problem: 'Problem', other: 'Message' };
  const HINT = { idea: 'What would make the app better for you?', problem: 'What did you tap, and what happened?', other: 'Say hello, ask a question or tell us what you like.' };
  let kind = 'idea', draft = '';
  const said = (m, by) => `<li class="msg"><div><small>${KIND[m.kind]}, ${ago(m.at)}</small>${by || ''}<p>${esc(m.body)}</p>${m.reply ? `<div class="ans"><small>Reply, ${ago(m.replied_at)}</small><p>${esc(m.reply)}</p></div>` : ''}`;
  async function drawContact() {
    const old = () => mail.length ? `<h3>Your messages</h3><ul class="fl">${mail.map(m => said(m) + '</div></li>').join('')}</ul>` : '';
    $('av').innerHTML = `<h3>Send us your feedback</h3><form id="cf"><div class="chips" role="radiogroup" aria-label="What is it about?">${Object.entries(KINDS).map(([k, t]) => `<button type="button" role="radio" data-kind="${k}" aria-checked="${kind === k}" aria-pressed="${kind === k}">${t}</button>`).join('')}</div><label class="f">Your message<textarea class="in" id="cm" rows="5" maxlength="2000" required placeholder="${HINT[kind]}">${esc(draft)}</textarea></label><br><button class="b go" id="cgo">Send</button></form><p class="fine">Only the person who runs this app sees your message, with your name and email. Replies show up on this page.</p><div id="cold">${old()}</div>`;
    try { mail = await ok(sb.from('feedback').select('id,kind,body,at,reply,replied_at').eq('user_id', uid()).order('id', { ascending: false }).limit(30)); if (view !== 'contact') return; $('cold').innerHTML = old(); const last = mail.map(m => m.replied_at || '').sort().pop(); if (last) try { localStorage.setItem(SEEN, last); } catch {} corner(); }
    catch (e) { if (view === 'contact' && missingSetup(e)) $('av').innerHTML = X.isOwner ? '<p class="warn">One step left for you as the owner: run upgrade-feedback.sql once in the Supabase SQL Editor. It switches on messages.</p>' : '<p>Messages are not switched on yet. Check back soon.</p>'; }
  }
  const inboxHTML = () => inbox.length ? `<h3>Messages</h3><ul class="fl">${inbox.map(m => said(m, `<b>${esc(m.name || m.email)}</b><small><a href="mailto:${encodeURIComponent(m.email)}">${esc(m.email)}</a></small>`) + (m.done ? '' : `<form data-reply="${m.id}"><textarea class="in" rows="2" maxlength="2000" aria-label="Reply to ${esc(m.name || m.email)}" placeholder="Write a reply"></textarea><div class="row"><button class="b go">Send reply</button><button class="b" type="button" data-done="${m.id}">Mark as done</button></div></form>`) + '</div></li>').join('')}</ul>` : '';
  // Owner only. The database refuses these two calls for anyone else, so hiding the tab is not what protects them.
  let people = [], who = null, flagged = [];
  const adminFail = e => missingSetup(e) ? '<p class="warn">One step left: run upgrade-admin.sql once in the Supabase SQL Editor.</p>' : e?.code === '42501' ? '<p>Only the owner can see this.</p>' : '<p>This did not load. Try again in a moment.</p>';
  const feedRows = (l, named) => l.length ? `<ul class="fl">${l.map(x => `<li>${icon(x.kind)}<div><span>${named ? `<b>${esc(x.name)}</b> ${VERB[x.kind].toLowerCase()}` : VERB[x.kind]} <b>${esc(x.title)}</b></span><small>${ago(x.at)}</small></div></li>`).join('')}</ul>` : '<p>No activity yet.</p>';
  const plural = (n, w) => `${n} ${w}${+n === 1 ? '' : 's'}`;
  async function drawAdmin() {
    if (!people.length) $('av').innerHTML = '<p>Loading…</p>';
    try {
      const [u, acts] = await Promise.all([ok(sb.rpc('admin_users')), ok(sb.rpc('admin_activity')), ok(sb.rpc('admin_feedback')).then(l => { inbox = l; corner(); }).catch(e => { inbox = []; note(missingSetup(e) ? 'To receive messages from people, run upgrade-feedback.sql once in the Supabase SQL Editor.' : ''); }), ok(sb.rpc('admin_reports')).then(l => { flagged = l; corner(); }).catch(() => { flagged = []; })]); if (view !== 'admin' || typing()) return; people = u;
      const week = Date.now() - 6048e5, fresh = u.filter(x => new Date(x.joined) > week).length, active = u.filter(x => x.last_seen && new Date(x.last_seen) > week).length;
      $('av').innerHTML = `<p><b>${plural(u.length, 'account')}</b>, ${fresh} new and ${active} active in the last 7 days.</p>${window.reportsHTML?.(flagged) || ''}${inboxHTML()}<h3>People</h3><ul class="fl">${u.map(x => `<li class="tap"><button data-person="${x.id}">${face({ name: x.name || x.email, avatar: x.avatar })}<span><b>${esc(x.name || x.email)}</b><small>Joined ${ago(x.joined)}, last seen ${x.last_seen ? ago(x.last_seen) : 'never'}</small><small>${x.saved} saved, ${x.cooked} cooked, ${x.shared} shared</small></span></button></li>`).join('')}</ul><h3>Latest activity</h3>${feedRows(acts, true)}`;
    } catch (e) { if (view === 'admin') $('av').innerHTML = adminFail(e); }
  }
  async function drawPerson() {
    const x = people.find(p => p.id === who); if (!x) { view = 'admin'; return draw(); }
    const day = t => t ? new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'never';
    const head = `<button class="lnk back" data-tab="admin">All people</button><div class="who">${face({ name: x.name || x.email, avatar: x.avatar }, 'lg')}<div><h2>${esc(x.name || 'No name yet')}</h2><p class="fine">${esc(x.email)}</p></div></div><p>Joined ${day(x.joined)}. Last seen ${day(x.last_seen)}.</p><p>${x.saved} saved now, ${x.loved} favorited, ${x.cooked} cooked, ${x.shared} shared, ${plural(x.friends, 'friend')}.</p><h3>Activity</h3>`;
    $('av').innerHTML = head + '<p>Loading…</p>';
    try { const l = await ok(sb.rpc('admin_activity', { who: x.id })); if (view === 'person' && who === x.id) $('av').innerHTML = head + feedRows(l); } catch (e) { if (view === 'person') $('av').innerHTML = head + adminFail(e); }
  }
  async function drawSet() {
    $('av').innerHTML = `<form id="af"><label class="f">Your name, as others will see it<input class="in" id="an" maxlength="40" required value="${esc(prof?.name || X.name())}"></label><br><button class="b go">Save name</button></form>
${ready ? `<label class="chk"><input type="checkbox" id="shr"${prof.share_saved ? ' checked' : ''}><span>Friends can see my saved recipes and cooking activity</span></label>${prof.avatar ? '<div class="row"><button class="b" data-nopic>Remove my picture</button></div>' : ''}` : ''}
${window.blockedPeople ? '<div class="row"><button class="b" data-blocklist>Blocked people</button></div>' : ''}<p id="ail" class="fine"></p><div class="row"><button class="b" id="aout">Sign out</button><button class="b" id="adel">Delete my account</button></div><p class="fine">Your name and picture are visible to members of this site. The person who runs it can see your email, when you were last here, and what you save, cook and share. Deleting your account removes your fridge, plans, saved recipes, friends and everything you shared.</p>`;
    if (conf.ai) try { const x = await ok(sb.rpc('ai_left')); if ($('ail')) $('ail').textContent = `${x.left} of ${x.per_day} AI requests left today` + (x.photos ? `. This month: ${x.photos_left} of ${x.photos} photo scans and ${x.prices_left} of ${x.prices} price checks left.` : ''); } catch {}
  }

  // ---------- Actions ----------
  const refresh = async () => { friends = await ok(sb.rpc('my_friends')); corner(); };
  const SAID = { asked: 'Request sent. You will see their recipes once they accept.', friends: 'You are friends now.', none: 'That person was not found.', limit: 'You have many requests waiting. Cancel a few first.' };
  async function ask(id) { const s = await ok(sb.rpc('ask_friend', { who: id })); await refresh(); if (s === 'friends') log('friend', friends.find(f => f.id === id)?.name || 'a friend'); return s; }
  async function invite() {
    const url = location.origin + location.pathname + '?friend=' + await ok(sb.rpc('my_invite')), msg = `Join me on What's in my fridge so we can see each other's recipes`;
    if (navigator.share && matchMedia('(pointer:coarse)').matches) { try { await navigator.share({ title: "What's in my fridge", text: msg, url }); } catch {} return note('You will get a request here when they use your link.'); }
    try { await navigator.clipboard.writeText(url); note('Invite link copied. Paste it in a message to your friend. You will get a request here when they use it.'); } catch { note('Copy this link: ' + url); }
  }
  // iPhones save canvas pictures as JPEG, so that is used everywhere.
  async function setPic(file) {
    const u = URL.createObjectURL(file); try { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'), s = Math.min(im.naturalWidth, im.naturalHeight); c.width = c.height = 256; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); g.drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, 256, 256);
      const avatar = c.toDataURL('image/jpeg', .82); await ok(sb.from('profiles').update({ avatar }).eq('user_id', uid())); prof.avatar = avatar; corner(); draw(); note('Picture updated.'); } catch (e) { note(e?.code ? why(e) : 'That picture could not be opened. Try a JPG or PNG, or a screenshot of it.'); } finally { URL.revokeObjectURL(u); }
  }
  async function setName(v) {
    v = v.trim().slice(0, 40); if (!v) return; X.me = (await ok(sb.auth.updateUser({ data: { name: v } }))).user; if (ready) { await ok(sb.from('profiles').update({ name: v }).eq('user_id', uid())); prof.name = v; }
    $('fby').value = v; const d = (await ok(sb.from('community').select('data').eq('user_id', uid())))[0]; if (d) await db.doc('community/' + uid()).set({ ...d.data, name: v }); corner(); draw(); note('Name saved.');
  }
  $('acct').onclick = () => { note(); if (friends.some(f => f.state === 'asks')) view = 'friends'; else if (view === 'friend') view = 'friends'; else if (view === 'person') view = 'admin'; draw(); A.showModal(); A.scrollTop = 0; load(); };
  A.addEventListener('change', async e => { try { if (e.target.id === 'avf' && e.target.files[0]) { note('Saving your picture…'); await setPic(e.target.files[0]); } if (e.target.id === 'shr') { const v = e.target.checked; await ok(sb.from('profiles').update({ share_saved: v }).eq('user_id', uid())); prof.share_saved = v; note(v ? 'Friends can see your saved recipes and activity.' : 'Friends can no longer see your saved recipes and activity.'); } } catch (x) { note(why(x)); draw(); } });
  A.addEventListener('submit', async e => { e.preventDefault(); if (e.target.id === 'af') try { await setName($('an').value); } catch (x) { note(why(x)); }
    if (e.target.id === 'cf') { const body = $('cm').value.trim(); if (!body) return; $('cgo').disabled = true; note('Sending…'); try { await ok(sb.from('feedback').insert({ kind, body })); draft = ''; await drawContact(); note('Sent. Thank you! If there is a reply, it shows up here.'); } catch (x) { note(x?.code === 'P0429' ? 'You have sent 10 messages today. Try again tomorrow.' : why(x)); $('cgo').disabled = false; } }
    if (e.target.dataset.reply) { const t = e.target.querySelector('textarea'), v = t.value.trim(); if (!v) return t.focus(); const b = e.target.querySelector('.go'); b.disabled = true; try { await ok(sb.rpc('answer_feedback', { msg: +e.target.dataset.reply, answer: v })); t.value = ''; await drawAdmin(); note('Reply sent. They see it on their Contact page.'); } catch (x) { note(why(x)); b.disabled = false; } } });
  A.addEventListener('input', e => { if (e.target.id === 'cm') draft = e.target.value; });
  A.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
    try {
      if (D.tab) { view = D.tab; note(); draw(); }
      if (D.kind) { kind = D.kind; for (const x of A.querySelectorAll('[data-kind]')) { x.setAttribute('aria-checked', x === b); x.setAttribute('aria-pressed', x === b); } $('cm').placeholder = HINT[kind]; $('cm').focus(); }
      if (D.done) { b.disabled = true; await ok(sb.rpc('answer_feedback', { msg: +D.done })); b.closest('form').remove(); await drawAdmin(); note('Marked as done.'); }
      if (D.look) { A.close(); await window.openPostOf(D.look); }
      if (D.okay) { b.disabled = true; await ok(sb.rpc('clear_report', { target: D.okay })); await drawAdmin(); note('Report cleared.'); }
      if (D.ar) openRecipe(list[+D.ar]);
      if (D.ref) { const r = findDish(D.ref); if (r) openRecipe(r); }
      if ('find' in D) { A.close(); tab('recipes'); mode('all'); scrollTo(0, 0); }
      if ('share' in D) { A.close(); tab('community'); $('newr').click(); }
      if (D.friend) { at = D.friend; view = 'friend'; note(); draw(); A.scrollTop = 0; }
      if (D.person) { who = D.person; view = 'person'; note(); draw(); A.scrollTop = 0; }
      if ('invite' in D) { b.disabled = true; await invite(); b.disabled = false; }
      if (D.yes) { b.disabled = true; const f = friends.find(x => x.id === D.yes); await ok(sb.rpc('answer_friend', { who: D.yes, yes: true })); log('friend', f.name); await refresh(); draw(); note(`You and ${f.name} are friends now.`); }
      if (D.no) { b.disabled = true; await ok(sb.rpc('answer_friend', { who: D.no, yes: false })); await refresh(); draw(); note('Request declined. They are not told.'); }
      if (D.cancel) { b.disabled = true; await ok(sb.rpc('remove_friend', { who: D.cancel })); await refresh(); draw(); }
      if ('unfriend' in D) { if (!D.sure) { D.sure = 1; b.textContent = 'Tap again to remove'; return; } await ok(sb.rpc('remove_friend', { who: at })); view = 'friends'; await refresh(); draw(); note('Removed. You can no longer see each other’s recipes.'); }
      if ('nopic' in D) { await ok(sb.from('profiles').update({ avatar: null }).eq('user_id', uid())); prof.avatar = null; corner(); draw(); }
      // The short wait lets the last fridge change finish saving.
      if (b.id === 'aout') { b.disabled = true; note('Signing out…'); try { localStorage.setItem('fridge-been', '1'); } catch {} await new Promise(r => setTimeout(r, 1200)); await sb.auth.signOut({ scope: 'local' }); }
      if (b.id === 'adel') { if (!D.sure) { D.sure = 1; b.textContent = 'Tap again to delete everything'; return; } b.disabled = true; await ok(sb.rpc('delete_me')); await sb.auth.signOut({ scope: 'local' }); }
    } catch (x) { note(why(x)); b.disabled = false; }
  });

  // The link at the end of every page.
  const foot = document.createElement('p'); foot.className = 'ctc'; foot.innerHTML = 'Ideas or problems? <button class="lnk">Send feedback</button>'; document.querySelector('main').append(foot);
  foot.querySelector('button').onclick = () => { note(); view = 'contact'; draw(); A.showModal(); A.scrollTop = 0; };

  // ---------- Hooks into the recipe sheet ----------
  const isFav = r => saved.some(s => idOf(s) === idOf(r) && s.fav);
  let quiet = false, cooked = new Set();
  window.onSavedRecipe = (r, off) => { const h = $('dh'); if (h) h.setAttribute('aria-pressed', isFav(r)); if (!off && !quiet) log('saved', r.title, idOf(r)); if (A.open && view === 'mine') draw(); };
  window.onCooked = (title, ref) => log('cooked', title, ref);
  window.onSharedRecipe = (r, had) => { if (!had) log('shared', r.title, idOf(r)); };
  window.onOpenRecipe = async r => {
    const cover = $('rd').querySelector('.cover'); cover.insertAdjacentHTML('beforeend', `<button class="heart" id="dh" aria-pressed="${isFav(r)}" aria-label="Favorite"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS.loved}"/></svg></button>`);
    $('dh').onclick = async () => { const on = !isFav(r), was = saved.find(s => idOf(s) === idOf(r)); $('dh').disabled = true; quiet = true; await save({ ...(was || cur.r0), fav: on }); quiet = false; $('dh').disabled = false; if (isFav(r) === on) { $('dsay').textContent = on ? 'Added to your favorites. They are on your account page.' : 'Removed from favorites. It is still saved.'; if (on) log('loved', r.title, idOf(r)); } };
    if (!ready) return; const end = $('rd').querySelector('.sh'), k = idOf(r) + dayKey();
    end.insertAdjacentHTML('beforeend', `<div class="row"><button class="b" id="dck"${cooked.has(k) ? ' disabled' : ''}>${cooked.has(k) ? 'Marked as cooked' : 'I cooked this'}</button></div>`);
    $('dck').onclick = () => { cooked.add(k); $('dck').disabled = true; $('dck').textContent = 'Marked as cooked'; log('cooked', r.title, idOf(r)); };
    if (!r.uid || r.uid === uid()) return;
    try {
      const p = (await ok(sb.from('profiles').select('user_id,name,avatar').eq('user_id', r.uid)))[0]; if (!p || cur.r !== r && idOf(cur.r) !== idOf(r)) return;
      const f = friends.find(x => x.id === r.uid), t = !f ? 'Add friend' : { friend: 'See their recipes', sent: 'Request sent', asks: 'Accept request' }[f.state];
      end.insertAdjacentHTML('afterbegin', `<div class="who by">${face(p)}<b>${esc(p.name)}</b><button class="b" id="dfr"${f?.state === 'sent' ? ' disabled' : ''}>${t}</button></div>`);
      $('dfr').onclick = async () => { if (f?.state === 'friend') { $('rd').close(); at = f.id; view = 'friend'; draw(); if (!A.open) A.showModal(); return; } $('dfr').disabled = true; try { const s = await ask(r.uid); $('dfr').textContent = s === 'friends' ? 'Friends' : s === 'asked' ? 'Request sent' : t; $('dmsg').textContent = SAID[s]; } catch (x) { $('dmsg').textContent = why(x); $('dfr').disabled = false; } };
    } catch {}
  };

  // ---------- Invite links ----------
  let asked = false;
  async function invited() {
    let code = ''; try { code = sessionStorage.getItem('fridge-invite') || ''; } catch {} if (!code || asked || !ready) return; asked = true; try { sessionStorage.removeItem('fridge-invite'); } catch {}
    try {
      const w = await ok(sb.rpc('who_invited', { invite: code })); if (w?.id === uid()) return; const f = w && friends.find(x => x.id === w.id);
      $('md').innerHTML = `<div class="sh"><div class="hd"><h2 id="mt">${w ? `Add ${esc(w.name)} as a friend?` : 'This invite link no longer works'}</h2><button class="x" data-close aria-label="Close">×</button></div>${w ? `<div class="who">${face(w, 'lg')}<p>Friends can see each other's saved recipes, favorites and cooking activity. Never your fridge, diet or plans.</p></div>${f?.state === 'friend' ? '<p>You are already friends.</p>' : '<button class="b go" id="iyes">Add friend</button>'}<p id="imsg" role="status"></p>` : '<p>Ask your friend for a new one.</p>'}</div>`;
      $('md').onclick = null; $('md').showModal(); if ($('iyes')) $('iyes').onclick = async () => { $('iyes').disabled = true; try { $('imsg').textContent = SAID[await ask(w.id)]; } catch (x) { $('imsg').textContent = why(x); $('iyes').disabled = false; } };
    } catch { asked = false; }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  load();
})();
