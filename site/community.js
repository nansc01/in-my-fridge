// Community: cooking photos, likes and comments. Shared recipes stay in app.js and get likes and comments from here.
// The website keeps posts in its own database. Inside Claude they live in the app's shared storage. Both offer the same few calls.
(() => {
  const web = () => window.ACCOUNT, when = t => { const m = Math.max(0, (Date.now() - new Date(t)) / 60000), d = Math.floor(m / 1440); return m < 1 ? 'just now' : m < 60 ? Math.floor(m) + ' min ago' : m < 1440 ? Math.floor(m / 60) + ' h ago' : d < 30 ? d + (d === 1 ? ' day ago' : ' days ago') : new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); };
  const PIC = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, HEART = 'M12 20S4 15 4 9.500A4 4 0 0 1 12 7a4 4 0 0 1 8 2.500C20 15 12 20 12 20z', TALK = 'M4 5h16v11H11l-5 4v-4H4z';
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, many = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const rid = r => `r:${r.uid}:${r.cid}`, faces = new Map(), tally = new Map(), photos = new Map();
  const say = e => e?.say || ({ P0429: 'That is the limit for today. Try again tomorrow.', P0404: 'This post is no longer here.', '23514': 'That could not be saved. Try a shorter text or another photo.' })[e?.code] || 'That did not go through. Check your connection and try again.';
  let api = null, state = 'wait', view = 'cooking', list = [], more = false, news = [], open = null, talk = [], blob = null, link = null, turn = 0, blocked = [];

  // ---------- Blocking ----------
  window.isBlocked = u => blocked.some(b => b.id === u);
  const blockBtn = (id, name) => `<button class="lnk" data-block="${esc(id)}" data-name="${esc(name)}">Block${open?.by === id || !open ? ' ' + esc(name) : ''}</button>`;
  window.blockBtn = blockBtn;
  const loadBlocks = async () => { try { blocked = await api.blocks(); } catch { blocked = []; } };
  async function setBlock(p, on) {
    await api.block(p, on); await loadBlocks(); asked = ''; if (api.local) drawCommunity(); await web()?.refresh?.(); await window.onBlocked?.();
    for (const d of document.querySelectorAll('dialog[open]')) if (on && d.id !== 'ad') d.close(); load(); loadNews(); loadTallies();
  }
  const people = () => { const m = $('md'); m.onclick = null; m.innerHTML = `<div class="sh"><div class="hd"><h2 id="mt">Blocked people</h2><button class="x" data-close aria-label="Close">×</button></div>${blocked.length ? `<p>You do not see their posts, recipes or comments.</p><ul class="blk">${blocked.map(b => `<li><b>${esc(b.name)}</b><button class="b" data-unblock="${esc(b.id)}">Unblock</button></li>`).join('')}</ul>` : '<p>You have not blocked anyone.</p>'}<p data-say role="status"></p></div>`; if (!m.open) m.showModal(); };
  window.blockedPeople = people;

  // ---------- Website storage ----------
  const site = () => { const { sb, ok } = web(), rpc = (n, a) => ok(sb.rpc(n, a)); return {
    feed: (before, who, one) => rpc('dish_feed', { before: before || null, who: who || null, one: one || null }),
    photo: p => rpc('dish_photo', { dish: p.id }),
    add: async (p, b) => rpc('post_dish', { ...p, photo: await dataURL(b) }), remove: p => rpc('delete_dish', { dish: p.id }),
    tallies: t => rpc('tallies', { targets: t }), like: (target, liked) => rpc('set_like', { target, liked }),
    comments: target => rpc('dish_comments', { target }), comment: (target, body) => rpc('add_comment', { target, body }), uncomment: c => rpc('delete_comment', { comment: c.id }),
    news: since => rpc('community_news', { since }), report: target => rpc('report_post', { target }), blocks: () => rpc('my_blocks'), block: (p, blocked) => rpc('block_person', { who: p.id, blocked }),
    faces: async ids => { for (const p of await ok(sb.from('profiles').select('user_id,avatar').in('user_id', ids))) faces.set(p.user_id, PIC.test(p.avatar || '') ? p.avatar : ''); } }; };
  const dataURL = b => new Promise((y, n) => { const r = new FileReader(); r.onload = () => y(r.result); r.onerror = n; r.readAsDataURL(b); });

  // ---------- Storage inside Claude: one document per person ----------
  const claudeStore = (db, assets) => {
    let docs = {}, first, line = Promise.resolve(); const loaded = new Promise(y => { first = y; });
    const shut = db.collection('data/users/' + me + '/lists/blocks').doc('main'), hid = u => blocked.some(b => b.id === u);
    const read = d => { const a = k => Array.isArray(d?.[k]) ? d[k] : [], s = (v, n) => String(v ?? '').slice(0, n); return { name: s(d?.name || 'A home cook', 40), posts: a('posts').map(p => ({ id: s(p.id, 60), title: s(p.title, 80), body: s(p.body, 600), ref: s(p.ref, 120), img: /^[\w-]{8,64}$/.test(p.img) ? p.img : '', at: +p.at || 0 })), likes: a('likes').map(l => ({ t: s(l.t, 160), at: +l.at || 0 })), comments: a('comments').map(c => ({ id: s(c.id, 60), t: s(c.t, 160), body: s(c.body, 500), at: +c.at || 0 })) }; };
    db.collection('social').onSnapshot(q => { docs = Object.fromEntries(q.docs.map(x => [x.id, read(x.data())])); first(); }, first); setTimeout(first, 10000);
    // One change at a time, each made on the latest copy.
    const edit = (uid, f) => { const job = line.then(async () => { const ref = db.doc('social/' + uid), s = await ref.get(), d = read(s.exists ? s.data() : null); if (uid === me) d.name = $('ptn').value.trim() || d.name; f(d); await ref.set(d); docs[uid] = d; }); line = job.catch(() => {}); return job; };
    const every = k => Object.entries(docs).filter(([u]) => !hid(u)).flatMap(([u, d]) => d[k].map(x => ({ ...x, user_id: u, name: d.name }))), key = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const count = t => { const l = every('likes').filter(x => x.t === t); return { likes: l.length, liked: l.some(x => x.user_id === me), comments: every('comments').filter(x => x.t === t).length }; };
    const joined = x => every('comments').some(c => c.t === x.t && c.user_id === me && c.at < x.at), mineIs = t => t.startsWith('p:') ? docs[me]?.posts.some(p => 'p:' + p.id === t) : t.startsWith(`r:${me}:`);
    return { local: true, canPhoto: !!assets,
      feed: async (before, who, one) => { await loaded; const all = every('posts').filter(p => (!who || p.user_id === who) && (!one || p.id === one)).sort((a, b) => b.at - a.at), i = before ? all.findIndex(p => p.id === before) + 1 : 0; return all.slice(i, i + 10).map(p => ({ ...p, ...count('p:' + p.id) })); },
      photo: async p => p.img ? '/_blob/' + p.img : null,
      add: async (p, b) => { const up = await assets.upload(b), id = key(); await edit(me, d => { d.posts.unshift({ id, title: p.title, body: p.body, ref: p.ref, img: up.id, at: Date.now() }); }); return id; },
      remove: async p => { await edit(p.user_id, d => { d.posts = d.posts.filter(x => x.id !== p.id); }); if (p.img) assets?.delete(p.img).catch(() => {}); return true; },
      tallies: async t => { await loaded; return t.map(x => ({ target: x, ...count(x) })); },
      like: async (t, on) => { await edit(me, d => { d.likes = d.likes.filter(x => x.t !== t); if (on) d.likes.push({ t, at: Date.now() }); }); return count(t).likes; },
      comments: async t => { await loaded; return every('comments').filter(c => c.t === t).sort((a, b) => a.at - b.at); },
      comment: async (t, body) => { const id = key(); await edit(me, d => { d.comments.push({ id, t, body, at: Date.now() }); }); return id; },
      uncomment: async c => { await edit(c.user_id, d => { d.comments = d.comments.filter(x => x.id !== c.id); }); return true; },
      news: async since => { await loaded; const s = +new Date(since), of = t => every('posts').find(p => 'p:' + p.id === t)?.title || ''; return [...every('likes').map(x => ({ ...x, kind: 'like' })), ...every('comments').map(x => ({ ...x, kind: 'comment' }))].filter(x => x.user_id !== me && x.at > s && (mineIs(x.t) || x.body && joined(x))).sort((a, b) => b.at - a.at).slice(0, 30).map(x => ({ ...x, target: x.t, title: of(x.t), kind: x.body && !mineIs(x.t) ? 'reply' : x.kind })); },
      blocks: async () => { const s = await shut.get(), l = s.exists ? s.data().people : []; return Array.isArray(l) ? l.map(x => ({ id: String(x.id), name: String(x.name).slice(0, 40) })) : []; },
      block: async (p, on) => { const l = (await api.blocks()).filter(x => x.id !== p.id); await shut.set({ people: on ? [{ id: p.id, name: p.name }, ...l] : l }); },
      faces: async () => {} }; };

  // ---------- Pieces ----------
  const face = p => `<span class="av">${faces.get(p.user_id) ? `<img src="${faces.get(p.user_id)}" alt="">` : esc((p.name || '?')[0].toUpperCase())}</span>`;
  const who = p => `<div class="pw">${face(p)}<div><b>${esc(p.user_id === me ? 'You' : p.name)}</b><small>${when(p.at)}</small></div></div>`;
  const dish = ref => ref && ([...posts, ...LIB, ...saved].find(r => String(idOf(r)) === ref) || LIB.find(r => r.was.includes(ref)));
  const acts = (t, c) => `<div class="pa"><button data-like="${esc(t)}" aria-pressed="${!!c.liked}" aria-label="Like, ${many(c.likes, 'like')}">${svg(HEART)}<span>${c.likes || 'Like'}</span></button><button data-talk="${esc(t)}" aria-label="${many(c.comments, 'comment')}">${svg(TALK)}<span>${c.comments || 'Comment'}</span></button></div>`;
  const body = p => { const r = dish(p.ref); return `<div class="pb"><h3>${esc(p.title)}</h3>${p.body ? `<p>${esc(p.body)}</p>` : ''}${r ? `<button class="lnk" data-dish="${esc(p.ref)}">See the recipe</button>` : ''}</div>`; };
  const photo = p => `<div class="pp" data-ph="${esc(p.id)}">${photos.has(p.id) ? img(p) : ''}</div>`, img = p => `<img src="${esc(photos.get(p.id))}" alt="${esc(p.title)}, cooked by ${esc(p.name)}">`;
  // Pictures load as they come near the screen.
  const eye = new IntersectionObserver(l => { for (const x of l) if (x.isIntersecting) { eye.unobserve(x.target); fetchPic(x.target); } }, { rootMargin: '500px' });
  async function fetchPic(e) { const p = list.find(x => String(x.id) === e.dataset.ph) || open?.p; if (!p) return; try { const d = await api.photo(p); if (!d || !d.startsWith('/_blob/') && !PIC.test(d)) throw 0; photos.set(p.id, d); e.innerHTML = img(p); e.firstChild.onerror = () => { e.innerHTML = '<p>This photo is not available.</p>'; }; } catch { e.innerHTML = '<p>This photo did not load.</p>'; } }
  const watch = box => box.querySelectorAll('.pp:empty').forEach(e => eye.observe(e));
  const needFaces = async l => { const ids = [...new Set(l.map(x => x.user_id))].filter(x => !faces.has(x)); if (!ids.length) return false; try { await api.faces(ids); } catch {} return true; };

  // ---------- The feed ----------
  function draw() {
    const cook = view !== 'recipes'; $('cseg').innerHTML = [['cooking', 'Cooking'], ['recipes', 'Recipes'], ['mine', 'My posts']].map(([k, t]) => `<button data-seg="${k}" aria-pressed="${view === k}">${t}</button>`).join('');
    $('recs').hidden = cook; $('feed').hidden = !cook; if (cook) { $('feed').innerHTML = feed(); watch($('feed')); } $('newp').hidden = state === 'setup' || !$('postf').hidden; $('blkb').hidden = !blocked.length; $('blkb').textContent = `Blocked people (${blocked.length})`; drawNews(); refit();
  }
  const feed = () => state === 'wait' ? '<p>Loading…</p>' : state === 'setup' ? (owner && !api?.local ? '<p class="warn">One step left for you as the owner: run upgrade-community.sql once in the Supabase SQL Editor. It switches on cooking photos, likes and comments.</p>' : '<p>Cooking photos are not switched on yet. Check back soon.</p>') : state === 'off' ? '<p>Posts did not load.</p><button class="b" data-again>Try again</button>'
    : list.length ? `<div class="posts">${list.map(p => `<article class="post" data-p="${esc(p.id)}">${who(p)}${photo(p)}${body(p)}${acts('p:' + p.id, p)}</article>`).join('')}</div>${more ? '<button class="b" data-pmore>Show more</button>' : ''}`
    : view === 'mine' ? '<div class="none"><h2>Show your first dish</h2><p>Take a photo next time you cook. It does not have to be perfect.</p></div>' : '<div class="none"><h2>Nobody has shared a dish yet</h2><p>Post a photo of something you cooked and get it started.</p></div>';
  async function load(add) {
    if (!api) return; const mine = ++turn; if (!add) { list = []; state = 'wait'; draw(); }
    try { const l = await api.feed(add && list.at(-1)?.id, view === 'mine' && me); if (mine !== turn) return; list = add ? [...list, ...l] : l; more = l.length === 10; state = 'on'; draw(); if (await needFaces(l) && mine === turn) draw(); }
    catch (e) { if (mine !== turn) return; if (add) return toast(say(e)); state = ['PGRST202', '42883', '42P01'].includes(e?.code) ? 'setup' : 'off'; if (state === 'setup' && view === 'cooking' && !owner) view = 'recipes'; draw(); }
  }
  // ---------- News on my own posts ----------
  const SEEN = () => 'fridge-news-' + me; let since = '';
  const seen = () => { try { let t = localStorage.getItem(SEEN()); if (!t) localStorage.setItem(SEEN(), t = new Date(Date.now() - 7 * 864e5).toISOString()); return t; } catch { return since || (since = new Date().toISOString()); } };
  async function loadNews() { if (!api || state === 'setup') return; try { news = await api.news(seen()); } catch { news = []; } drawNews(); }
  const about = n => n.title || posts.find(r => rid(r) === n.target)?.title;
  function drawNews() {
    const l = news.filter(about), b = $('n-community'); b.querySelector('em')?.remove(); if (l.length) b.insertAdjacentHTML('beforeend', `<em>${l.length > 29 ? '30+' : l.length}</em>`); b.setAttribute('aria-label', 'Community' + (l.length ? `, ${l.length} new` : ''));
    $('cnews').innerHTML = l.length ? `<div class="nws"><div class="hd"><h2>New for you</h2><button class="lnk" data-read>Clear</button></div>${l.slice(0, 5).map(n => `<button data-to="${esc(n.target)}"><b>${esc(n.name)}</b> ${n.kind === 'like' ? 'liked' : n.kind === 'reply' ? 'also commented on' : 'commented on'} <b>${esc(about(n))}</b>${n.body ? `<span>${esc(n.body)}</span>` : ''}<small>${when(n.at)}</small></button>`).join('')}${l.length > 5 ? `<p class="fine">and ${l.length - 5} more</p>` : ''}</div>` : '';
  }
  const read = () => { const t = news[0]?.at; if (t) try { localStorage.setItem(SEEN(), new Date(+new Date(t) + 1).toISOString()); } catch {} since = new Date().toISOString(); news = []; drawNews(); };

  // ---------- Likes ----------
  const cell = t => t.startsWith('p:') ? list.find(p => 'p:' + p.id === t) || (open?.t === t ? open.p : null) : tally.get(t) || tally.set(t, { likes: 0, liked: false, comments: 0 }).get(t);
  const repaint = t => { const c = cell(t); if (!c) return; for (const b of document.querySelectorAll('[data-like]')) if (b.dataset.like === t) { b.setAttribute('aria-pressed', !!c.liked); b.setAttribute('aria-label', `Like, ${many(c.likes, 'like')}`); b.lastChild.textContent = c.likes || 'Like'; } for (const b of document.querySelectorAll('[data-talk]')) if (b.dataset.talk === t) { b.setAttribute('aria-label', many(c.comments, 'comment')); b.lastChild.textContent = c.comments || 'Comment'; } for (const e of document.querySelectorAll('[data-tl]')) if (e.dataset.tl === t) e.innerHTML = small(c); };
  const small = c => `${c.likes ? `<span>${svg(HEART)}${c.likes}</span>` : ''}${c.comments ? `<span>${svg(TALK)}${c.comments}</span>` : ''}`, busy = new Set();
  async function like(t) {
    const c = cell(t); if (!c || !api || busy.has(t)) return; busy.add(t); c.liked = !c.liked; c.likes = Math.max(0, +c.likes + (c.liked ? 1 : -1)); repaint(t);
    try { c.likes = +await api.like(t, c.liked); } catch (e) { c.liked = !c.liked; c.likes = Math.max(0, +c.likes + (c.liked ? 1 : -1)); msg(say(e)); } busy.delete(t); repaint(t);
  }
  const msg = t => { const m = document.querySelector('dialog[open] [data-say]'); if (m) m.textContent = t; else toast(t); };
  // Shared recipes show their counts on the card.
  window.tallyOf = r => `<small class="tl2" data-tl="${esc(rid(r))}">${small(tally.get(rid(r)) || {})}</small>`;
  let asked = ''; window.loadTallies = async () => { const l = posts.map(rid), k = l.join(); if (!api || state === 'setup' || !l.length || k === asked) return; asked = k; try { for (const x of await api.tallies(l.slice(0, 500))) { tally.set(x.target, x); repaint(x.target); } } catch { asked = ''; } };

  // ---------- Comments ----------
  const said = c => `<li>${face(c)}<div><p><b>${esc(c.user_id === me ? 'You' : c.name)}</b> <small>${when(c.at)}</small></p><p class="cb">${esc(c.body)}</p><div>${c.user_id === me || open.by === me || owner ? `<button class="lnk" data-unsay="${esc(c.id)}">Delete</button>` : ''}${c.user_id !== me && !api.local ? `<button class="lnk" data-report="c:${esc(c.id)}">Report</button>` : ''}${c.user_id !== me ? blockBtn(c.user_id, c.name) : ''}</div></div></li>`;
  const box = () => `<section class="talk"><h2>Comments</h2><ul class="cl2" id="tkl"><li>Loading…</li></ul><p data-say role="status"></p><form id="tkf"><textarea class="in" id="tkt" rows="1" maxlength="500" aria-label="Write a comment" placeholder="Write a comment" required></textarea><button class="b go">Send</button></form></section>`;
  const drawTalk = () => { if ($('tkl')) $('tkl').innerHTML = talk.length ? talk.map(said).join('') : '<li>No comments yet.</li>'; };
  async function loadTalk() { const o = open; try { const l = await api.comments(o.t); if (open !== o) return; talk = l; await needFaces(l); if (open !== o) return; const c = cell(o.t); if (c) c.comments = l.length; drawTalk(); repaint(o.t); } catch (e) { if (open === o && $('tkl')) $('tkl').innerHTML = `<li>${esc(say(e))}</li>`; } }
  const cd = Object.assign(document.createElement('dialog'), { id: 'cd' }); cd.setAttribute('aria-label', 'Post'); document.body.append(cd); sheet(cd); cd.addEventListener('close', () => { if (open && !rd.open) open = null; cd.innerHTML = ''; });
  function openPost(p, type) {
    open = { t: 'p:' + p.id, by: p.user_id, p }; talk = [];
    cd.innerHTML = `<div class="sh"><div class="hd">${who(p)}<button class="x" data-close aria-label="Close">×</button></div>${photo(p)}${body(p)}${acts(open.t, p)}${box()}<div class="row">${p.user_id === me || owner ? '<button class="b" data-rmpost>Delete post</button>' : ''}${p.user_id !== me && !api.local ? `<button class="lnk" data-report="p:${esc(p.id)}">Report this post</button>` : ''}${p.user_id !== me ? blockBtn(p.user_id, p.name) : ''}</div></div>`;
    if (!cd.open) cd.showModal(); cd.scrollTop = 0; watch(cd); loadTalk(); if (type) $('tkt').focus(); else $('cd').querySelector('.x').focus();
  }
  async function goTo(t) {
    if (t.startsWith('r:')) { const r = posts.find(x => rid(x) === t); if (r) { openRecipe(r); rd.querySelector('.talk')?.scrollIntoView(); } return; }
    let p = list.find(x => 'p:' + x.id === t); if (!p) try { p = (await api.feed(null, null, t.slice(2)))[0]; if (p) await needFaces([p]); } catch {} if (p) openPost(p); else toast('This post is no longer here.');
  }
  // The recipe sheet: likes and comments on shared recipes, and a way to show your own version of any recipe.
  window.recipeTalk = r => {
    if (!api || state === 'setup') return; const s = rd.querySelector('.sh'), shared = r.uid && posts.some(p => p.uid === r.uid && p.cid === r.cid);
    s.insertAdjacentHTML('beforeend', `<section class="sec made"><h2>Made it?</h2><p>Show how yours turned out.</p><button class="b" data-show>Share a photo</button></section>`);
    if (!shared) { open = null; return; } const t = rid(r); open = { t, by: r.uid }; talk = [];
    s.insertAdjacentHTML('beforeend', acts(t, cell(t)) + box() + (r.uid !== me ? `<div class="row">${api.local ? '' : `<button class="lnk" data-report="${esc(t)}">Report this recipe</button>`}${blockBtn(r.uid, r.by)}</div>` : '')); loadTalk();
  };

  // ---------- Sharing a dish ----------
  const compose = on => { $('postf').hidden = !on; $('newp').hidden = on; if (!on) { $('postf').reset(); blob = link = null; $('pprev').innerHTML = ''; $('plink').textContent = ''; } };
  function start(r) {
    tab('community'); if (view === 'recipes') { view = 'cooking'; load(); } if (!api) return; compose(true); shareOpen(false); $('ptnl').hidden = !api.local; if (api.local) $('ptn').value ||= $('fby').value; $('pmsg2').textContent = api.local && !api.canPhoto ? 'Only people who can edit this app in Claude can add photos.' : '';
    if (r) { $('pt').value = r.title.slice(0, 80); link = String(idOf(r)).slice(0, 120); $('plink').textContent = 'Links to this recipe.'; } $('postf').scrollIntoView({ block: 'start' }); scrollBy(0, -12);
  }
  // Redrawing the picture makes it small and drops hidden details such as where it was taken.
  async function shrink(f) {
    const u = URL.createObjectURL(f); try { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'), g = c.getContext('2d');
      for (const [side, q] of [[1200, .8], [1080, .72], [900, .66], [720, .6]]) { const k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0, c.width, c.height); const b = await new Promise(y => c.toBlob(y, 'image/jpeg', q)); if (b && b.size < 3e5) return b; }
      throw 0; } catch { throw { say: 'That photo could not be opened. Try a JPG or PNG, or a screenshot of it.' }; } finally { URL.revokeObjectURL(u); } }
  $('pfile').onchange = async e => { const f = e.target.files[0]; if (!f) return; $('pmsg2').textContent = 'Getting your photo ready…'; try { blob = await shrink(f); const u = await dataURL(blob); $('pprev').innerHTML = `<img src="${u}" alt="Your photo">`; $('pmsg2').textContent = ''; } catch (x) { blob = null; $('pprev').innerHTML = ''; $('pmsg2').textContent = say(x); } e.target.value = ''; };
  $('pt').addEventListener('input', () => { link = null; $('plink').textContent = ''; });
  $('px').onclick = () => { compose(false); $('pmsg2').textContent = ''; };
  $('newp').onclick = () => start();
  $('newr').addEventListener('click', () => { compose(false); view = 'recipes'; draw(); });
  $('postf').onsubmit = async e => {
    e.preventDefault(); const title = $('pt').value.trim(); if (!blob) return void ($('pmsg2').textContent = 'Add a photo of your dish first.'); if (!title) return;
    const same = !link && [...LIB, ...posts].find(r => r.title.toLowerCase() === title.toLowerCase() || r.zh && r.zh === title), ref = link || (same ? String(idOf(same)).slice(0, 120) : '');
    $('pgo2').disabled = true; $('pmsg2').textContent = 'Posting…';
    try { const p = { title, body: $('pc').value.trim(), ref }; await api.add(p, blob); window.onCooked?.(title, ref); compose(false); $('pmsg2').textContent = 'Posted. Thanks for sharing!'; if (view === 'recipes') view = 'cooking'; await load(); }
    catch (x) { $('pmsg2').textContent = say(x); } $('pgo2').disabled = false;
  };

  // ---------- Taps ----------
  document.addEventListener('click', async e => {
    const b = e.target.closest('button'); if (!b) return; const D = b.dataset;
    if (D.seg) { view = D.seg; if (view === 'recipes') draw(); else load(); }
    if ('again' in D) load(); if ('pmore' in D) { b.disabled = true; load(true); }
    if (D.like) like(D.like); if ('read' in D) read(); if (D.to) { await goTo(D.to); }
    if (D.talk) { if (open?.t === D.talk && $('tkt')) $('tkt').focus(); else { const p = list.find(x => 'p:' + x.id === D.talk); if (p) openPost(p, !+p.comments); } }
    if (D.dish) { const r = dish(D.dish); if (r) { cd.close(); openRecipe(r); } }
    if ('show' in D) { const r = cur.r; rd.close(); start(r); }
    if (D.report) { b.disabled = true; try { await api.report(D.report); b.textContent = 'Reported. Thank you.'; } catch (x) { msg(say(x)); b.disabled = false; } }
    if ('blocklist' in D) people();
    if (D.block) { if (!D.sure) { D.sure = 1; b.textContent = `Tap again to block ${D.name}`; const t = api.local ? 'You will no longer see their posts, recipes or comments.' : 'You will not see each other’s posts, recipes or comments, and you will no longer be friends. They are not told.', n = $('am'); if (b.closest('#ad')) n.textContent = t; else msg(t); return; }
      b.disabled = true; const inAd = b.closest('#ad'); try { await setBlock({ id: D.block, name: D.name }, true); if (inAd) $('am').textContent = `${D.name} is blocked.`; else toast2x(`${D.name} is blocked.`); } catch (x) { msg(say(x)); b.disabled = false; } }
    if (D.unblock) { b.disabled = true; try { await setBlock(blocked.find(x => x.id === D.unblock), false); people(); } catch (x) { msg(say(x)); b.disabled = false; } }
    if (D.unsay) { if (!D.sure) { D.sure = 1; b.textContent = 'Tap again to delete'; return; } b.disabled = true; try { await api.uncomment(talk.find(c => String(c.id) === D.unsay)); await loadTalk(); } catch (x) { msg(say(x)); b.disabled = false; } }
    if ('rmpost' in D) { if (!D.sure) { D.sure = 1; b.textContent = 'Tap again to delete'; return; } b.disabled = true; const p = open.p; try { await api.remove(p); cd.close(); list = list.filter(x => x.id !== p.id); draw(); toast2x('Post deleted.'); } catch (x) { msg(say(x)); b.disabled = false; } }
  });
  const toast2x = t => { $('pmsg2').textContent = t; };
  document.addEventListener('submit', async e => {
    if (e.target.id !== 'tkf') return; e.preventDefault(); const t = $('tkt'), v = t.value.trim(), b = e.target.querySelector('button'), o = open; if (!v || !o) return; b.disabled = true;
    try { await api.comment(o.t, v); t.value = ''; t.style.height = ''; msg(''); await loadTalk(); } catch (x) { msg(say(x)); } b.disabled = false;
  });
  document.addEventListener('input', e => { if (e.target.id === 'tkt') { e.target.style.height = 'auto'; e.target.style.height = Math.min(140, e.target.scrollHeight + 3) + 'px'; } });
  const tabTap = $('n-community').onclick; $('n-community').onclick = () => { tabTap(); if (view !== 'recipes' && (state !== 'wait' || !list.length)) load(); loadNews(); };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadNews(); });

  // Admin tab on the website: what people reported.
  window.reportsHTML = l => l.length ? `<h3>Reported</h3><ul class="fl">${l.map(r => `<li class="msg"><div><b>${esc(r.name)}</b><p>${esc(r.body || posts.find(x => rid(x) === r.target)?.title || 'A shared recipe')}</p><small>${r.target[0] === 'c' ? 'Comment' : r.target[0] === 'p' ? 'Photo post' : 'Recipe'}, reported by ${many(+r.times, 'person').replace('persons', 'people')}</small><div class="row"><button class="b" data-look="${esc(r.parent)}">Open</button><button class="b" data-okay="${esc(r.target)}">It is fine</button></div></div></li>`).join('')}</ul>` : '';
  window.openPostOf = goTo;

  // app.js calls this once it knows who is here.
  window.startCommunity = async assets => { if (api) return; api = web() ? site() : claudeStore(db, assets); await loadBlocks(); if (blocked.length && api.local) drawCommunity(); await load(); loadNews(); loadTallies(); };
  if (window.communityReady) startCommunity(window.communityReady.assets); else { draw(); }
  window.communityOff = () => { state = 'off'; draw(); };
})();
