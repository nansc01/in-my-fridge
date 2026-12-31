// ---------- Matching (pure functions) ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const ALIAS = { 'lao gan ma': 'laoganma', 'chili crisp': 'laoganma', 'laoganma chili crisp': 'laoganma', 'spicy chili crisp': 'laoganma', doubanjiang: 'chili bean paste', 'broad bean paste': 'chili bean paste', 'shaoxing wine': 'cooking wine', 'chinese cooking wine': 'cooking wine', 'rice wine': 'cooking wine', hoisin: 'hoisin sauce', teriyaki: 'teriyaki sauce', 'worcestershire sauce': 'worcestershire', mayo: 'mayonnaise', 'corn starch': 'cornstarch', 'chicken powder': 'chicken bouillon', 'light soy sauce': 'soy sauce', 'barbecue sauce': 'bbq sauce', 'hot chili oil': 'chili oil', 'black bean sauce': 'fermented black bean', scallion: 'green onion', 'spring onion': 'green onion', 'minced beef': 'ground beef', 'beef mince': 'ground beef', coriander: 'cilantro', garbanzo: 'chickpea', 'garbanzo bean': 'chickpea', spaghetti: 'pasta', penne: 'pasta', macaroni: 'pasta', cheddar: 'cheese', mozzarella: 'cheese', baguette: 'bread', capsicum: 'bell pepper', 'red pepper': 'bell pepper', 'green pepper': 'bell pepper', prawn: 'shrimp', 'double cream': 'heavy cream' };
const single = w => w.length < 4 || /(ss|us|as)$/.test(w) ? w : w.replace(/ies$/, 'y').replace(/(tomato|potato|mango|leave)e?s$/, '$1').replace(/^leave$/, 'leaf').replace(/([^s])s$/, '$1');
const cache = (f, m = new Map()) => (...a) => { const k = a.join('|'); let v = m.get(k); if (v === undefined) m.set(k, v = f(...a)); return v; };
// Chinese words are looked up in words.js first, so 番茄 and tomato are the same thing.
const ZK = Object.keys(ZH).sort((a, b) => b.length - a.length);
const zh = s => /[\u4e00-\u9fff]/.test(s) ? ZH[ZK.find(k => s.includes(k))] || s : s;
const norm = cache(s => { s = zh(s); s = s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).map(single).join(' '); return ALIAS[s] || s; });
// Two-word foods that are not a kind of their last word: coconut milk is not milk.
const OWN = /^(coconut|peanut|almond|sour|ice|cocoa|sweet|rice|glutinous|cream|garlic|onion|tomato|curry|black|bell|chili|green(?= (onion|bean|tea|curry|pea|chili)\b)|kidney|baking|oat|soy|cashew|fish|oyster) /;
const CUT = /^((boneless |skinless )*(thigh|breast|tender|tenderloin|leg|wing|drumstick|fillet|filet|steak|strip|chop|clove|noodle|belly|shoulder|loin|rib|butt|shank|brisket|sirloin|chuck|flank|mince|bit))$/;
// Other names for the same food, used only for matching. Allergy checks read the original name as well.
const KIND = [[/^((green|red|yellow|orange|mini|sweet|large|small|baby|long) )*(bell |sweet )?peppers?$/, m => /\w pepper/.test(m) ? 'bell pepper' : m], [/^((fresh|green|red|hot|thai|bird eye|birds eye|bird s eye) )*chill?(i|ie|e|y)( pepper)?$|^(jalape[nñ]o|serrano|habanero|fresno|poblano|cayenne)( pepper| chil[ie]+)?$/, 'chili pepper'],
  [/^(aubergine|(chinese|japanese|baby) eggplant)$/, 'eggplant'], [/^courgette$/, 'zucchini'], [/^(napa|chinese cabbage|wombok)$/, 'napa cabbage'], [/^(string|french|snap) bean$|^haricots? verts?$/, 'green bean'], [/^(parmigiano( reggiano)?|parmesan cheese)$/, 'parmesan'], [/^(pecorino|feta|ricotta|gruyere|paneer) cheese$/, m => m.replace(' cheese', '')], [/^(greek|plain|natural) yogh?urt$|^yoghurt$/, 'yogurt'], [/^beancurd$|^bean curd$/, 'tofu'], [/^rocket$/, 'arugula'], [/^beetroot$/, 'beet']];
// A specific food also covers the general one a recipe asks for, but not the other way round.
const SORTS = [['mushroom', /^(dried )?(shiitake|enoki|cremini|portobello|portabella|oyster mushroom|king oyster|maitake|porcini)\b/], ['beef', /^(ribeye|rib eye|sirloin|flank steak|skirt steak|new york strip|chuck roast|brisket|steak)$/], ['fish', /^(salmon|cod|tilapia|halibut|sea ?bass|trout|haddock|snapper|catfish|branzino|pollock)( fillet| filet| steak)?$/], ['green', /^(baby )?(bok choy|choy sum|yu choy|gai lan|spinach|kale|lettuce|romaine|chinese broccoli|swiss chard)$/]];
const kindOf = cache(s => { const n = norm(s), k = KIND.find(x => x[0].test(n)); return k ? typeof k[1] === 'string' ? k[1] : k[1](n) : n; });
const hit = cache((have, key) => {
  have = kindOf(have); key = kindOf(key);
  if (have === key || /vinegar$/.test(have) && /vinegar$/.test(key)) return true;
  if (have.endsWith(' ' + key) && !OWN.test(have)) return true;
  if (key.endsWith(' ' + have) && !OWN.test(key)) return true;
  if (SORTS.some(x => x[0] === key && x[1].test(have))) return true;
  return have.startsWith(key + ' ') && CUT.test(have.slice(key.length + 1));
});
const BASICS = /^(water|(olive |neutral |vegetable )?oil|salt|sugar|flour|(black |white )?pepper(corn)?|black peppercorn|.*(cumin|paprika|cinnamon|oregano|thyme|turmeric|chili powder|curry powder|garlic powder|garam masala|cumin seed|bay leaf))$/;
const has = (S, i) => i.k == null ? has(S, { ...i, k: core(i.n) }) : (S.base && BASICS.test(norm(i.k || i.n))) || S.have.some(h => hit(h, i.k || i.n) && !S.off?.includes(h));

const GROUP = {
  dairy: /\b(milk|butter|buttermilk|provolone|queso|dulce de leche|custard|ricotta|gouda|brie|swiss|emmental|half and half|cheese|dairy|cream|mascarpone|gruyere|pecorino|cheddar|parmigiano|b[eé]chamel|yogh?urt|feta|parmesan|mozzarella|ricotta|paneer|ghee|whey|casein|chocolate)\b/,
  gluten: /\b(flour|bread|pasta|spaghetti|penne|macaroni|lasagn[ae]|noodles?|flour tortillas?|buns?|soy sauce|couscous|bulgur|barley|rye|wheat|panko|breadcrumbs?|oats?|semolina|seitan|miso|beer|crackers?|pitas?|naan|bagels?|baguettes?|toast|croutons?|filo|phyllo|empanadas?|tortillas?|ramen|udon|matzo|malt|farro|spelt|rusks?|pizza|biscuits?|muffins?|waffles?|pretzels?|crumbs|chorizo|salami|meatballs?|gravy|stout|lager|ale|wraps?|rolls?|stock|sausages?|gochujang|teriyaki|hoisin|gluten|laoganma|bean (sauce|paste)|fermented black beans|soybean paste|hot pot base|dumplings?|pastry|cakes?|cookies?|bouillon|b[eé]chamel|gnocchi|worcestershire|curry powder)\b/,
  egg: /\b(eggs?|mayonnaise|meringue|pasta|spaghetti)\b/, soy: /\b(soy|tofu|miso|edamame|tempeh|soybeans?|laoganma|soybean paste|bean paste|fermented (tofu|black beans)|hot pot base|gochujang|chocolate|teriyaki|hoisin)\b/,
  nut: /\b(nuts?|almonds?|cashews?|walnuts?|pecans?|pistachios?|hazelnuts?|macadamias?|peanuts?|pesto|satay|laoganma|praline|marzipan|nutella|chocolate)\b/,
  peanut: /\b(peanuts?|laoganma|satay)\b/, sesame: /\b(sesame|tahini|hummus|buns?|five-spice powder)\b/,
  shellfish: /\b(shrimps?|prawns?|crabs?|lobsters?|clams?|mussels?|oysters?|scallops?|squid|octopus|calamari|langoustines?|cockles?|surimi|seafood|crayfish|snails|sea cucumber|oyster sauce|curry paste|kimchi)\b/,
  fish: /\b(fish|salmon|tuna|cod|anchov(y|ies)|sardines?|trout|tilapia|haddock|halibut|mackerel|herring|anglerfish|monkfish|trevally|swordfish|sea bass|eel|roe|caviar|surimi|worcestershire|dashi|seafood|kimchi|curry paste)\b/,
  meat: /\b(chicken|beef|pork|bacon|ham|sausages?|lamb|turkey|duck|veal|chorizo|prosciutto|pancetta|gelatine?|lard|parmesan|bouillon|stock|broth|tallow|rabbit|squab|frog|venison|mutton|guanciale|salami|liver|veal|steak|meat|hot pot base|gelatin)\b/
};
const SAFE = { dairy: /\b(coconut (milk|cream)|peanut butter|almond (milk|butter)|cocoa butter|oat milk|soy milk)\b/g, gluten: /\b(rice (noodles?|flour)|corn tortillas?|gluten[- ]free \w+)\b/g, nut: /\b(coconuts?|nutmeg)\b/g, meat: /\bvegetable (stock|broth|bouillon)\b/g };
const inGroup = (g, name) => { name = name.toLowerCase(); if (SAFE[g]) name = name.replace(SAFE[g], ''); return GROUP[g].test(name); };
const TERMS = { milk: 'dairy', lactose: 'dairy', dairy: 'dairy', gluten: 'gluten', wheat: 'gluten', celiac: 'gluten', coeliac: 'gluten', egg: 'egg', soy: 'soy', soya: 'soy', nut: 'nut', 'tree nut': 'nut', peanut: 'peanut', sesame: 'sesame', shellfish: 'shellfish', shrimp: 'shellfish', crustacean: 'shellfish', fish: 'fish', seafood: 'seafood', meat: 'meat' };
const split = s => s.split(/[,;\n]| and /i).map(x => x.trim()).filter(Boolean);
const breaks = (S, name) => {
  const n = (zh(name) + ' ' + name).toLowerCase(), D = { vegetarian: ['meat', 'fish', 'shellfish'], vegan: ['meat', 'fish', 'shellfish', 'dairy', 'egg'], gluten: ['gluten'], dairy: ['dairy'] }[S.diet] || [];
  // Plain chocolate and dried pasta pass the vegan check by name only when not an allergy question.
  if (D.some(g => inGroup(g, S.diet === 'vegan' ? n.replace(/dark chocolate|pasta|spaghetti/g, '') : n))) return true;
  if (S.diet === 'vegan' && /\b(honey|animal)\b/.test(n)) return true;
  return split(S.avoid).flatMap(a => { const b = respell(a); return b === a ? [a] : [a, b]; }).some(a => {
    const k = norm(a.replace(/\b(no|allerg(y|ic)|to|free|intolerant|products?)\b|-/gi, ' '));
    if (!k) return false;
    const g = TERMS[k] || ['peanut', 'sesame', 'shellfish', 'nut'].find(x => GROUP[x].test(k) && !/chocolate|pesto|bun|kimchi|curry/.test(k));
    if (g === 'seafood') return inGroup('fish', n) || inGroup('shellfish', n);
    if (g && inGroup(g, n)) return true;
    const raw = t => t.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).map(single).join(' '), all = [norm(n), norm(name), kindOf(name), kindOf(core(name))], own = raw(a.replace(/\b(no|allerg(y|ic)|to|free|intolerant|products?)\b|-/gi, ' '));
    // Avoiding egg must not hide eggplant.
    return (k === 'egg' ? all.map(t => t.replace(/egg ?plants?/g, '')) : all).some(t => t.includes(k) || t.includes(kindOf(k)) || own && t.includes(own));
  });
};
// Library records are compact. This opens one up into the shape the rest of the app uses.
const expand = r => ({ id: r.id, was: r.k || [], title: r.t, zh: r.z || '', country: r.c, type: r.y, minutes: r.m, servings: r.s, pic: r.h ? r.id : '', steps: r.p, also: r.x || [], orig: r.o, mins: r.v, prot: r.g || 0, raw: !!r.w, added: r.a || '',
  ingredients: r.i.map(i => typeof i[0] === 'string' ? { ...parseIng(i[0]), k: i[1] || core(parseIng(i[0]).n), unk: !!i[2] } : { q: i[0], u: i[1], n: i[2], k: i[3], unk: !!i[4] }) });
// With a diet or allergy set, a recipe with an ingredient the app does not recognise is hidden rather than risked.
let fitSig = '', fitMap = new Map();
const fits = (S, r) => {
  if (!S.diet && !S.avoid.trim()) return true;
  const sig = S.diet + '|' + S.avoid; if (sig !== fitSig) { fitSig = sig; fitMap = new Map(); }
  let v = fitMap.get(r);
  if (v === undefined) fitMap.set(r, v = !r.ingredients.some(i => i.unk || breaks(S, i.n) || breaks(S, i.k || '')) && !(r.also || []).some(x => breaks(S, x)) && !breaks(S, r.title) && !(r.id?.[0] === 'e' && r.steps.some(s => breaks(S, s))));
  return v;
};
// Optional extras never count as missing. Neither does water.
const isOpt = i => /optional|可选|to garnish|for garnish/i.test(i.n) || norm(i.k || i.n) === 'water' || norm(i.k || i.n) === 'ice';
const missing = (S, r) => { const seen = new Set(); return r.ingredients.filter(i => { const k = norm(i.k || core(i.n)); return !isOpt(i) && !has(S, i) && !seen.has(k) && seen.add(k); }); };
const mainHits = (S, r) => r.ingredients.filter(i => S.have.some(h => hit(h, i.k || core(i.n)) && !S.off?.includes(h))).length;
const rank = (S, all, f = {}) => all.filter(r => (!f.type || r.type === f.type) && (!f.country || r.country === f.country) && (!f.time || r.minutes && r.minutes <= f.time) && (!f.q || find(r).includes(f.q) || zh(f.q) !== f.q && r.ingredients.some(i => (i.k || '').startsWith(zh(f.q)))) && fits(S, r))
  .map(r => ({ r, miss: missing(S, r), main: mainHits(S, r), urg: S.soon?.length ? Math.min(10, expiring(S, r).reduce((t, x) => t + x.w, 0)) * (r.type === 'Side' ? .5 : 1) : 0 })).sort((a, b) => (b.main > 0) - (a.main > 0) || (a.miss.length - .7 * a.main - a.urg) - (b.miss.length - .7 * b.main - b.urg) || !!b.r.pic - !!a.r.pic);
const FIND = new WeakMap(), find = r => { let v = FIND.get(r); if (!v) FIND.set(r, v = [r.title, r.zh, r.country, ...r.ingredients.map(i => i.n + ' ' + i.k)].join(' ').toLowerCase()); return v; };

// ---------- Meals: which dishes suit which part of the day, and when it is usually eaten ----------
const MEALS = [['breakfast', 'Breakfast', 8, 0], ['brunch', 'Brunch', 11, 0], ['lunch', 'Lunch', 12, 30], ['early', 'Early dinner', 17, 0], ['dinner', 'Dinner', 18, 30]];
// The clock chooses the meal. A choice the person taps wins until that meal is over.
const MEAL_ENDS = { breakfast: 11, brunch: 14, lunch: 14.5, early: 18, dinner: 24 };
const dateKey = (now, add = 0) => { const d = new Date(now); d.setDate(d.getDate() + add); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const hourOf = now => new Date(now).getHours() + new Date(now).getMinutes() / 60;
const nextDay = (meal, now) => hourOf(now) < MEAL_ENDS[meal] ? 0 : 1;
const mealNow = (S, now = Date.now()) => {
  const p = S.pick, day = p && p.date === dateKey(now) ? 0 : p && p.date === dateKey(now, 1) ? 1 : -1;
  if (day >= 0 && MEAL_ENDS[p.meal] && (day || !nextDay(p.meal, now))) return { m: MEALS.find(m => m[0] === p.meal), day };
  const h = hourOf(now); return h >= 21 ? { m: MEALS[0], day: 1 } : { m: MEALS[h < 11 ? 0 : h < 14.5 ? 2 : h < 17 ? 3 : 4], day: 0 };
};
const mealOf = S => mealNow(S).m, dayWord = S => mealNow(S).day ? 'tomorrow' : 'today';
// The usual time for that meal, or as soon as the dish can be ready when that time has passed.
const mealTime = (m, day, minutes, now = Date.now()) => { const d = new Date(now); d.setDate(d.getDate() + day); d.setHours(m[2], m[3], 0, 0); const soon = now + (minutes || 30) * 6e4; return d >= soon ? d : new Date(Math.ceil(soon / 9e5) * 9e5); };
const COOKED = new Set(['Entree', 'Noodles and rice', 'Soup', 'Salad', 'Side']);
const MORNING = r => r.type === 'Breakfast' ? !/^(scotch eggs|microwave cake)$/i.test(r.title) : r.type !== 'Drink' && r.type !== 'Sauce' && /\b(omelet(te)?|frittata|waffles?|muffins|oatmeal pancakes|hangover eggs|scrambled eggs)\b/i.test(r.title) && !/clam|onion omelette|tomato/i.test(r.title);
const BRUNCH = r => MORNING(r) || r.type !== 'Dessert' && /\b(quiche|sandwich|omelet(te)?|omurice|scones|egg tarts)\b/i.test(r.title) || r.type === 'Salad' && /\b(greek|caesar|tuna|crab|potato)\b/i.test(r.title);
const forMeal = (m, r) => m === 'breakfast' ? MORNING(r) : m === 'brunch' ? BRUNCH(r) : COOKED.has(r.type) && !/^rice$|salsa|\bdip\b|sauce$|dressing/i.test(r.title) || m === 'lunch' && /sandwich|\bwrap\b/i.test(r.title);
// Slow dishes sink when there is little time before the meal. Midday also leans toward bowls, soups, salads and sandwiches.
const mealScore = (m, r) => { const t = r.minutes || 45, over = { breakfast: 30, brunch: 45, lunch: 40, early: 45 }[m]; return (over && t > over ? -Math.min(8, 1 + (t - over) / 15) : 0) + (m === 'lunch' && (/Noodles|Soup|Salad/.test(r.type) || /sandwich|\bwrap\b/i.test(r.title)) ? 2 : 0) + (m === 'brunch' && r.type === 'Breakfast' ? 1 : 0); };

// ---------- Tomorrow's plan ----------
const isMeat = i => MEATS.includes(iconOf(i.k || core(i.n)));
const plusMin = (d, m) => new Date(d.getTime() + m * 60000);
const words = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
const reminders = (r, dinner, frozen, miss, now) => {
  const out = [], day = (h, back) => { const d = new Date(dinner); d.setDate(d.getDate() - back); d.setHours(h, 0, 0, 0); return d; };
  if (frozen.length) { let at = plusMin(dinner, -1440); const late = at < now; if (late) at = plusMin(now, 10);
    out.push({ id: 'thaw', at, label: `Move the ${words(frozen)} from the freezer to the fridge`, note: late ? 'Less than a full day is left, so it may still be icy. To finish, keep it in a sealed bag in cold water, change the water every 30 minutes, then cook it right away.' : 'Use a tray on the lowest shelf. A pack up to 5 lb takes about 24 hours.' }); }
  const long = r.steps.find(s => /overnight|隔夜|过夜|一晚/i.test(s)), soak = r.steps.map(s => /marinat|soak|chill|refrigerat|proof|\brise\b|腌|泡|冷藏|发酵/i.test(s) && s.match(/(\d+)(?:\s*(?:-|–|~|to)\s*\d+)?\s*(?:hours?|hrs?|小时)/i)).find(Boolean);
  const cook = r.minutes || 45;
  if (long) out.push({ id: 'prep', at: day(20, 1), label: 'Start the overnight step', note: long });
  else if (soak && +soak[1] <= 24) out.push({ id: 'prep', at: plusMin(dinner, -(+soak[1]) * 60 - cook), label: `Start the ${soak[1]}-hour prep step`, note: soak.input });
  if (miss.length) out.push({ id: 'shop', at: (x => x > now ? x : plusMin(now, 5))(dinner.getHours() >= 14 ? day(12, 0) : day(18, 1)), label: `Buy ${miss.length > 4 ? miss.length + ' missing items' : words(miss)}`, note: miss.length > 4 ? miss.join(', ') : '' });
  out.push({ id: 'cook', at: plusMin(dinner, -cook), label: `Start cooking ${r.title}`, note: r.minutes ? `Takes about ${cook} minutes.` : 'No cooking time is listed, so this allows 45 minutes.' });
  return out.filter(x => x.at > now).sort((a, b) => a.at - b.at);
};
const p2 = n => String(n).padStart(2, '0');
const localISO = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}T${p2(d.getHours())}:${p2(d.getMinutes())}:00`;
const ics = (events, now) => {
  const t = s => s.replace(/[-:]/g, ''), e = s => String(s).replace(/([\\;,])/g, '\\$1').replace(/\n/g, '\\n'), fold = l => { const o = []; let cur = '', n = 0; for (const ch of l) { const b = new TextEncoder().encode(ch).length; if (n + b > 73) { o.push(cur); cur = ' '; n = 1; } cur += ch; n += b; } o.push(cur); return o.join('\r\n'); };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Fridge app//EN', ...events.flatMap((x, i) => ['BEGIN:VEVENT', `UID:${now.getTime()}-${i}@fridge`, `DTSTAMP:${now.toISOString().replace(/[-:]|\.\d+/g, '')}`, 'DTSTART:' + t(localISO(x.at)), 'DTEND:' + t(localISO(plusMin(x.at, 15))), ...(x.daily ? ['RRULE:FREQ=DAILY'] : []), 'SUMMARY:' + e(x.label), 'DESCRIPTION:' + e(x.note || ''), 'TRANSP:TRANSPARENT', 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + e(x.label), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR', ''].map(fold).join('\r\n');
};

// Which picture an ingredient gets. The first rule that matches wins, so prepared foods come before raw ones.
const ICON = [
  ['can', /\b(ginger ale|seltzer|soda|sprite|energy drink)\b(?<!baking soda)|coconut (milk|cream)|condensed milk|evaporated milk|cola\b|soda water|\bcanned\b|\btinned\b|\bcans? of\b/],
  ['milk', /milk|kefir/], ['noodles', /noodle|pasta|spaghetti|macaroni|penne|lasagn|ramen|udon|linguine|fettuc|gnocchi|vermicelli/],
  ['tofu', /tofu(?! skin)|tempeh/], ['jar', /peanut butter|almond butter|paste|kimchi|\bjam\b|jelly|honey|pickle|\bolives?\b|caper|tahini|salsa|pesto|stock|broth|preserved|sauerkraut|black beans?$(?<=fermented black beans?)|hot pot base|gochujang|miso|lard|tallow|ghee|hummus/],
  ['bottle', /sauce|\boils?\b|vinegar|syrup|juice|mirin|wine|beer|spirits|\b(rum|sake|gin|vodka|sherry|brandy|cognac|whiske?y|tequila|liqueur|water)\b|ketchup|mustard(?! (seed|green))|mayo|sriracha|dressing|worcestershire|teriyaki|hoisin|tabasco|bechamel|extract|vanilla/],
  ['shaker', /powder(?!ed sugar)|\bsalt\b|cumin|paprika|cinnamon|spice|cayenne|turmeric|cardamom|nutmeg|\bmsg\b|bouillon|seasoning|saffron|star anise|peppercorn|^(black |white |ground )*pepper$|(dried|ground) (chil|coriander|pepper)|(chil\w+|pepper) flakes|oregano|bay lea|dashi|garam|adobo|caraway|cloves? spice/],
  ['bag', /flour|starch|sugar|yeast|baking|cocoa(?! butter)|\boats?\b|oatmeal|semolina|breadcrumb|panko|gelatin|sago|cornmeal|starter/],
  ['nuts', /peanut|almond|walnut|cashew|pecan|pistachio|hazelnut|macadamia|chestnut|pine nut|\bnuts?\b|\bseeds?\b|raisin|goji|\bdates?\b|dried (longan|plum|tangerine)|\bchia\b|\bflax\b/],
  ['choc', /chocolate/], ['mug', /coffee|\btea\b/], ['tub', /yogh?urt|cream|ricotta|mascarpone|creme|fraiche/],
  ['eggplant', /eggplant|aubergine/], ['egg', /\beggs?\b/], ['cheese', /chees|cheddar|gouda|brie|feta|mozzarella|parmesan|pecorino|gruyere|paneer|dairy/], ['pumpkin', /butternut|pumpkin|squash/], ['butter', /butter|margarine/],
  ['shrimp', /shrimp|prawn/], ['crab', /crab|lobster|crayfish/], ['shell', /clam|oyster|mussel|scallop|snail/], ['fish', /fish|salmon|tuna|\bcod\b|anchov|sardine|trout|tilapia|squid|seafood|sea bass|sea cucumber|\beel\b/],
  ['drum', /chicken|turkey|duck|squab|\bwings?\b/], ['bacon', /bacon|pancetta|guanciale|prosciutto/], ['sausage', /sausage|chorizo|salami|pepperoni|hot dog/],
  ['steak', /beef|pork|steak|lamb|\bham\b|meat|veal|venison|mutton|liver|\bribs?\b|rabbit|frog|\bmince/],
  ['cauli', /cauliflower/], ['broccoli', /broccoli/], ['beans', /green bean|snow pea|edamame|\bpeas?\b|okra|snap pea|string bean/], ['mushroom', /mushroom|shiitake|enoki|wood ear|truffle/],
  ['bowl', /\brice\b(?! cake)|basmati|lentil|\bbeans?\b(?! sprout)|soybean|chickpea|quinoa|millet|couscous|bulgur|barley|buckwheat|leftover|soup|curry|porridge|stew/],
  ['dumpling', /dumpling|wonton|gyoza/], ['bread', /bread|tortilla|\bbuns?\b|bagel|pita|toast|pastry|cookie|cracker|cake|baguette|naan|filo|gluten/],
  ['corn', /\bcorn\b/], ['scallion', /green onion|scallion|spring onion|leek|chives?|garlic sprout|lemongrass|asparagus|celery|bean sprout/], ['garlic', /garlic|\bcloves?\b/], ['onion', /onion|shallot/], ['ginger', /ginger|galangal/],
  ['chili', /chil[ei]|jalape|habanero/], ['pepper', /pepper|capsicum/], ['potato', /potato|\btaro\b|\byams?\b|konjac|yuca|cassava/], ['carrot', /carrot|parsnip/], ['beet', /radish|turnip|beet|daikon|rutabaga/], ['lotus', /lotus/], ['bamboo', /bamboo/],
  ['cucumber', /cucumber|zucchini|courgette|celtuce|bitter melon|winter melon/], ['avocado', /avocado/], ['tomato', /tomato/],
  ['pineapple', /pineapple/], ['banana', /banana|plantain/], ['lemon', /lemon/], ['lime', /\blimes?\b/], ['orange', /orange|grapefruit|mandarin|clementine|tangerine|pomelo|passion fruit|persimmon/], ['mango', /mango|peach|apricot|nectarine|papaya/], ['pear', /\bpears?\b/], ['kiwi', /kiwi/], ['melon', /melon/], ['berry', /dragon fruit/],
  ['grapes', /grape|\bplums?\b|\bfigs?\b/], ['berry', /strawberr|raspberr|cranberr|berry|berries|hawthorn/], ['cherry', /cherry|cherries|lychee/], ['blue', /blueberr|blackberr/], ['coconut', /coconut/], ['apple', /apple/],
  ['cabbage', /cabbage|brussels|artichoke|fennel/], ['herb', /cilantro|coriander|basil|parsley|\bmint\b|\bdill\b|thyme|rosemary|\bsage\b|tarragon|marjoram|herb|perilla/], ['leaf', /lettuce|spinach|kale|bok choy|choy|greens|arugula|rocket|chard|salad|seaweed|nori|watercress/]
];
ICON.unshift(['jar', /laoganma|lao gan ma|chil[il]i? crisp|sambal|doubanjiang/], ['leaf', /water spinach/], ['tub', /mascarpone|pudding|jell-?o\b|custard|parfait|mousse|gelatin (cup|dessert)/], ['bottle', /\boils?\b|vinegar|juice|soy milk drink/], ['bowl', /soup|curry(?! (powder|paste|leaf|leaves))|leftover|stew|cannellini|cauliflower rice|congee|cereal/], ['shaker', /berbere|wasabi|za.?atar|sumac/], ['bread', /pizza|burger|sandwich|popcorn chicken|waffle|pancake|tofu skin roll/], ['tofu', /tofu skin|egg tofu/], ['tub', /ice cream|cream cheese|sour cream/], ['bread', /corn tortilla|cornbread|rice cake/], ['corn', /popcorn/], ['mug', /milk tea/], ['blue', /blueberr|blackberr/], ['berry', /strawberr|raspberr|cranberr/]);
const iconOf = n => { n = zh(String(n)).toLowerCase(); return (ICON.find(x => x[1].test(n)) || ['box'])[0]; };
// A word no rule recognises is compared with known foods, so "califlower" becomes cauliflower. Swapped letters count as one slip.
const slips = (a, b) => { const d = [...Array(a.length + 1)].map((_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) { d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1])); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1); } return d[a.length][b.length]; };
const SPELL = [...new Set([...KNOWN, ...Object.keys(TERMS), 'leftover'].flatMap(k => k.split(' ')).filter(w => w.length > 3))], SPELLED = new Set([...SPELL, ...'organic fresh frozen cooked uncooked leftover leftovers baked roasted roast grilled smoked whole sliced diced minced boneless skinless large small baby wild lean plain greek swiss dried canned natto mochi granola brisket plantain chard bison prune prunes grits cereal extra firm ripe unsalted salted spicy italian chinese japanese korean mexican purple yellow orange white brown green black trail lamb steak steaks chops thigh thighs breast breasts wings drumstick drumsticks fillet fillets homemade vegan vegetarian gluten allergy allergic tree milk soda sprite latte juice cider pomelo starfruit rambutan jicama kohlrabi collard swede crisp chips salad dressing'.split(' ')]);
const respell = cache(s => { if (!/^[a-z' -]+$/i.test(s)) return s;
  const out = s.toLowerCase().split(/\s+/).map(w => { const one = single(w); if (w.length < 5 || SPELLED.has(w) || SPELLED.has(one)) return w; const max = w.length > 5 ? 2 : 1;
    const best = SPELL.map(k => [k, Math.min(slips(w, k), slips(one, k) + (one !== w ? .5 : 0))]).filter(x => x[1] <= max && x[0][0] === w[0]).sort((a, b) => a[1] - b[1])[0]; return best ? best[0] : w; }).join(' ');
  return out === s.toLowerCase() ? s : out; });
const DAIRY = ['egg', 'milk', 'cheese', 'butter', 'tub', 'tofu'], MEATS = ['fish', 'shrimp', 'crab', 'shell', 'drum', 'bacon', 'sausage', 'steak'];
const FRESH = ['cauli', 'broccoli', 'beans', 'mushroom', 'corn', 'scallion', 'garlic', 'onion', 'ginger', 'chili', 'pepper', 'potato', 'carrot', 'beet', 'lotus', 'bamboo', 'cucumber', 'avocado', 'tomato', 'pineapple', 'banana', 'lemon', 'lime', 'orange', 'mango', 'pear', 'kiwi', 'melon', 'grapes', 'berry', 'cherry', 'blue', 'coconut', 'apple', 'cabbage', 'herb', 'leaf', 'eggplant', 'pumpkin'];
const zoneOf = n => { const k = iconOf(n); return DAIRY.includes(k) ? 0 : MEATS.includes(k) ? 2 : FRESH.includes(k) ? 3 : 1; };
const ZONES = ['Dairy and eggs', 'Leftovers, jars and bottles', 'Meat and fish', 'Fruit and vegetables'];
const TYPES = ['Appetizer', 'Soup', 'Salad', 'Entree', 'Noodles and rice', 'Side', 'Breakfast', 'Snack', 'Dessert', 'Drink', 'Bread', 'Sauce'];
const PLACES = { Asia: ['Afghanistan', 'Armenia', 'Azerbaijan', 'Bangladesh', 'Bhutan', 'Cambodia', 'China', 'Georgia', 'India', 'Indonesia', 'Japan', 'Kazakhstan', 'Kyrgyzstan', 'Laos', 'Malaysia', 'Maldives', 'Mongolia', 'Myanmar', 'Nepal', 'Pakistan', 'Philippines', 'Singapore', 'South Korea', 'Sri Lanka', 'Taiwan', 'Tajikistan', 'Thailand', 'Turkmenistan', 'Uzbekistan', 'Vietnam'], Europe: ['Albania', 'Austria', 'Belarus', 'Belgium', 'Bosnia and Herzegovina', 'Bulgaria', 'Croatia', 'Cyprus', 'Czech Republic', 'Denmark', 'Estonia', 'Finland', 'France', 'Germany', 'Greece', 'Hungary', 'Iceland', 'Ireland', 'Italy', 'Kosovo', 'Latvia', 'Lithuania', 'Luxembourg', 'Malta', 'Moldova', 'Montenegro', 'Netherlands', 'North Macedonia', 'Norway', 'Poland', 'Portugal', 'Romania', 'Russia', 'Serbia', 'Slovakia', 'Slovenia', 'Spain', 'Sweden', 'Switzerland', 'Ukraine', 'United Kingdom'], Americas: ['Argentina', 'Bolivia', 'Brazil', 'Canada', 'Chile', 'Colombia', 'Costa Rica', 'Cuba', 'Dominican Republic', 'Ecuador', 'Guatemala', 'Honduras', 'Jamaica', 'Mexico', 'Nicaragua', 'Panama', 'Paraguay', 'Peru', 'Trinidad and Tobago', 'United States', 'Uruguay', 'Venezuela'], 'Middle East': ['Iran', 'Iraq', 'Israel', 'Jordan', 'Kuwait', 'Lebanon', 'Oman', 'Palestine', 'Saudi Arabia', 'Syria', 'Turkey', 'United Arab Emirates', 'Yemen'], Africa: ['Algeria', 'Cameroon', 'DR Congo', 'Egypt', 'Ethiopia', 'Ghana', 'Ivory Coast', 'Kenya', 'Madagascar', 'Mali', 'Morocco', 'Mozambique', 'Nigeria', 'Senegal', 'South Africa', 'Sudan', 'Tanzania', 'Tunisia', 'Uganda', 'Zimbabwe'], Oceania: ['Australia', 'New Zealand'] };
// Recipes saved by the first version used cuisines and fewer types.
const OLD = { American: 'United States', British: 'United Kingdom', Caribbean: 'Jamaica', Chinese: 'China', Ethiopian: 'Ethiopia', Filipino: 'Philippines', French: 'France', German: 'Germany', Greek: 'Greece', Indian: 'India', Italian: 'Italy', Japanese: 'Japan', Korean: 'South Korea', Mexican: 'Mexico', Moroccan: 'Morocco', Peruvian: 'Peru', Spanish: 'Spain', Thai: 'Thailand', Turkish: 'Turkey', Vietnamese: 'Vietnam', 'West African': 'Nigeria' };
const country = r => r.country || OLD[r.cuisine] || r.cuisine || '';
const type = r => r.type || ({ Main: 'Entree', 'Side or snack': 'Side' }[r.kind] || r.kind || '');

// Turns a typed line such as "1 1/2 cups rice, rinsed" into a quantity, unit and name.
const UNIT = /^(g|kg|mg|ml|l|litres?|liters?|cups?|tbsps?|tablespoons?|tsps?|teaspoons?|oz|ounces?|lbs?|pounds?|cloves?|cans?|tins?|pinch(?:es)?|handfuls?|slices?|sticks?|bunch(?:es)?|pieces?|packets?|packs?|heads?|bottles?|jars?)\.?(?:\s+of)?\s+/i;
const VULGAR = { '¼': .25, '½': .5, '¾': .75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': .125 };
const parseIng = line => {
  let s = line.replace(/^[\s•*–-]+/, '').trim(), q = 0, u = '';
  const m = s.match(/^(?:(\d+)\s+(\d+)\/(\d+)|(\d+)\/(\d+)|(\d*)\s*([¼½¾⅓⅔⅛])|(\d+(?:[.,]\d+)?))(?:\s*(?:-|–|to)\s*\d+)?\s*/);
  if (m) { q = m[3] ? +m[1] + m[2] / m[3] : m[5] ? m[4] / m[5] : m[7] ? +(m[6] || 0) + VULGAR[m[7]] : +m[8].replace(',', '.'); s = s.slice(m[0].length); }
  const w = s.match(UNIT); if (w && s.length > w[0].length) { u = w[1]; s = s.slice(w[0].length); }
  return { q: isFinite(q) ? q : 0, u, n: s, k: core(s) };
};
const core = n => n.toLowerCase().replace(/\(.*?\)/g, ' ').split(',')[0].replace(/\b(fresh|freshly|chopped|diced|sliced|minced(?! (beef|pork))|grated|large|small|medium|ripe|cooked|uncooked|boneless|skinless|finely|roughly|thinly|optional|to taste)\b/g, ' ').replace(/\s+/g, ' ').trim() || n;
const idOf = r => r.cid || r.id || r.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60) || 'recipe';
// One shopping list from every saved recipe that is switched on, with repeated items added together.
const shopping = (S, saved) => {
  const L = new Map();
  for (const r of saved) if (!S.skip.includes(idOf(r))) for (const i of r.ingredients) {
    if (has(S, i) || isOpt(i)) continue;
    const key = norm(i.k || core(i.n)), e = L.get(key) || { key, name: i.k || core(i.n), amt: {}, of: [] };
    const u = single((i.u || '').toLowerCase()); e.amt[u] = (e.amt[u] || 0) + i.q * (r.want || r.servings) / r.servings;
    if (!e.of.includes(r.title)) e.of.push(r.title); L.set(key, e);
  }
  return [...L.values()].sort((a, b) => a.name.localeCompare(b.name));
};
// Adds up each store's basket. A store missing some items is ranked below one that has them all.
const baskets = (list, items) => {
  const T = {};
  for (const e of list) for (const p of items[e.key]?.prices || []) { const t = T[p.store] ||= { store: p.store, sum: 0, n: 0 }; t.sum += p.price; t.n++; }
  return Object.values(T).sort((a, b) => b.n - a.n || a.sum - b.sum);
};


// ---------- Pictures ----------
const P = (d, f) => `<path d="${d}" fill="${f}"/>`, C = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`, E = (x, y, a, b, f, t) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" fill="${f}"${t ? ` transform="rotate(${t} ${x} ${y})"` : ''}/>`, L = (d, c, w) => `<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
// Everything sits on the shelf line at y = 50 in a 56 by 52 box, lit from the upper left.
const ART = {
  egg: P('M4 30h48l-4 20H8z', '#8fa3ad') + E(16, 28, 8, 11, '#fff3e0') + E(40, 28, 8, 11, '#fff3e0') + E(28, 27, 8, 11, '#f3c9a0') + P('M2 34h52l-5 16H7z', '#b7c6cd'),
  milk: P('M14 18l6-12h16l6 12v32H14z', '#fff') + P('M32 6h4l6 12v32h-8V18z', '#cfe0ea') + P('M14 26h28v12H14z', '#3f8fd0') + P('M20 3h16v5H20z', '#3f8fd0'),
  cheese: P('M4 34L46 16q6 6 6 18z', '#ffd968') + P('M4 34h48v16H4z', '#f5b52e') + C(16, 42, 4, '#d9921a') + C(34, 44, 3, '#d9921a') + C(42, 38, 2.5, '#d9921a'),
  butter: P('M4 44h48v6H4z', '#b7c6cd') + P('M9 28l6-6h32l-5 6z', '#fff0a8') + P('M9 28h33v16H9z', '#ffdf6b') + P('M42 28l5-6v16l-5 6z', '#e8bd3f') + L('M20 28v16', '#e8bd3f', 1.5),
  tub: P('M11 22h34l-4 28H15z', '#fff') + P('M34 22h11l-4 28h-9z', '#d9e4ec') + P('M12.500 30h31l-1.500 11H14z', '#f08aa5') + P('M8 14h40v8H8z', '#e2607f') + P('M36 14h12v8H36z', '#c44a68'),
  tofu: P('M6 26l10-10h34L40 26z', '#fffdf5') + P('M6 26h34v24H6z', '#f5ecd8') + P('M40 26l10-10v24L40 50z', '#ddcfb1') + L('M17 26v24M28 26v24M6 38h34', '#ddcfb1', 1.5),
  fish: P('M4 38q18-22 38 0l11-9v20l-11-9q-20 20-38-2z', '#f58d6b') + P('M4 38q18-22 38 0-20-8-38 0z', '#ffb59b') + C(13, 36, 2, '#2b1210'),
  shrimp: L('M42 18C26 8 9 20 11 34c1 10 13 14 21 9', '#f58d6b', 12) + L('M40 15C26 8 13 18 12 30', '#ffb59b', 4) + P('M30 38l14-3-5 8 6 7-15-2z', '#d9603f') + L('M44 15q8-6 9-11M44 19q7-1 10-5', '#d9603f', 1.8) + C(41, 16, 1.8, '#2b1210') + L('M24 20l3 8M15 27l8 4M16 37l7-3', '#d9603f', 1.6),
  crab: L('M12 36l-8 4M13 41l-7 7M44 36l8 4M43 41l7 7M16 28l-6-8M40 28l6-8', '#c23a26', 4) + E(28, 37, 18, 12, '#e8553d') + E(24, 32, 10, 4, '#ff8a70') + P('M4 18q-2-10 8-10-3 5 3 7 1 7-11 3z', '#e8553d') + P('M52 18q2-10-8-10 3 5-3 7-1 7 11 3z', '#e8553d') + C(23, 24, 2.500, '#2b1210') + C(33, 24, 2.500, '#2b1210'),
  shell: P('M28 50q-8 0-10-4Q4 38 6 26 10 10 28 10t22 16q2 12-12 20-2 4-10 4z', '#e8c7b0') + P('M36 11q12 4 14 15 2 12-12 20-2 4-10 4 14-14 8-39z', '#cfa58a') + L('M28 46V14M23 45L14 18M33 45l9-27M20 43L8 27M36 43l12-16', '#b98a6d', 1.6),
  drum: P('M32 32l13-15 7 6-13 15z', '#dcbc92') + C(47, 16, 4.500, '#ecd2ab') + C(51, 22, 4.500, '#dcbc92') + E(24, 36, 19, 14, '#d9833b') + E(19, 31, 9, 5, '#f0a75f'),
  bacon: [0, 14].map(y => P(`M4 ${20 + y}q8-8 16 0t16 0 16 0v13q-8 8-16 0t-16 0-16 0z`, '#c8402f') + L(`M4 ${24 + y}q8-8 16 0t16 0 16 0`, '#ffd9c9', 3) + L(`M4 ${31 + y}q8-8 16 0t16 0 16 0`, '#ffd9c9', 1.8)).join(''),
  sausage: L('M12 24q14 14 34 4', '#c2553a', 13) + L('M12 21q14 13 32 4', '#e58a6b', 3) + L('M10 41q16 10 36 1', '#a84530', 13) + L('M11 38q16 9 33 1', '#d9745a', 3),
  steak: P('M6 36q0-18 20-18 26 0 26 18 0 14-16 14H20Q6 50 6 36z', '#fff0e8') + P('M11 36q0-13 16-13 20 0 20 13 0 9-12 9H22q-11 0-11-9z', '#d9483b') + C(22, 34, 4, '#fff0e8'),
  bowl: P('M10 30q4-14 18-14t18 14z', '#fffdf5') + P('M10 30q4-6 18-6t18 6z', '#eadfc6') + P('M4 30h48q-2 20-16 20H20Q6 50 4 30z', '#3f8fd0') + P('M38 30h14q-2 20-16 20h-6q8-6 8-20z', '#2f73ad'),
  noodles: L('M10 30c2-14 10-8 12-14M18 30c0-12 10-8 10-16M27 30c0-12 9-6 10-14M36 30c0-10 8-8 9-12M14 28c8-10 20 4 30-4', '#f2c14e', 4) + L('M34 24L50 3M39 25L54 6', '#8a4a2a', 2.200) + P('M4 30h48q-2 20-16 20H20Q6 50 4 30z', '#d9483b') + P('M38 30h14q-2 20-16 20h-6q8-6 8-20z', '#b13226'),
  dumpling: P('M4 46q0-20 24-22 24 2 24 22 0 4-5 4H9q-5 0-5-4z', '#fff3e0') + P('M4 46q0-20 24-22 6 0 12 3Q18 28 14 50H9q-5 0-5-4z', '#fffdf8') + L('M10 34q3-6 6 -2 2-7 7-3 3-6 8-1 5-4 7 1 5-2 7 4', '#dcc39c', 2),
  bread: P('M6 24q0-12 22-12t22 12q0 5-4 6v20H10V30q-4-1-4-6z', '#c9803a') + P('M11 24q0-8 17-8t17 8q0 3-4 4v18H15V28q-4-1-4-4z', '#f7d79b'),
  can: P('M12 12h32v34q-16 7-32 0z', '#c3ced4') + P('M12 19h32v20q-16 6-32 0z', '#d9483b') + P('M36 12h8v34q-4 2-8 2.500z', '#0000001f') + E(28, 12, 16, 5, '#e6edf0') + E(28, 12, 12, 3.200, '#b7c6cd') + E(28, 30, 8, 6, '#fff3e0'),
  bottle: P('M23 2h10v14q9 4 9 12v22H14V28q0-8 9-12z', '#7a3f24') + P('M22 1h12v7H22z', '#d92b1c') + P('M14 30h28v12H14z', '#ffe9b0'),
  jar: P('M12 14h32q4 3 4 8v24q0 4-4 4H12q-4 0-4-4V22q0-5 4-8z', '#d6785a') + P('M11 6h34v9H11z', '#8b5a2b') + P('M8 26h40v14H8z', '#fffdf5'),
  shaker: P('M17 18h22l3 32H14z', '#eef4f7') + P('M15.500 32h25l1.500 18H14z', '#c0592f') + P('M33 18h6l3 32h-7z', '#0000001a') + P('M17 18q0-13 11-13t11 13z', '#8fa3ad') + C(24, 11, 1.300, '#2b1210') + C(28, 9, 1.300, '#2b1210') + C(32, 11, 1.300, '#2b1210') + C(28, 13, 1.300, '#2b1210'),
  bag: P('M12 14h32l3 36H9z', '#e9d3ac') + P('M36 14h8l3 36h-9z', '#d0b484') + P('M12 14l3-9h26l3 9z', '#f5e6c8') + L('M12 14h32', '#b8965e', 1.500) + E(28, 33, 10, 9, '#fffdf5') + L('M28 40V27M28 31l-4-3M28 31l4-3M28 36l-4-3M28 36l4-3', '#c9903a', 1.800),
  nuts: E(17, 41, 11, 8, '#c98d4e', -20) + E(39, 42, 11, 7.500, '#b87838', 20) + E(28, 28, 11, 8, '#dba764', 10) + L('M10 43q7-5 14-5M32 39q7 1 13 6M20 27q8-3 16 2', '#8a5426', 1.600),
  choc: P('M10 8h36v42H10z', '#6b3a22') + [0, 1].map(x => [0, 1, 2].map(y => P(`M${13 + x * 16} ${11 + y * 9}h14v7H${13 + x * 16}z`, '#8a5030')).join('')).join('') + P('M8 36l6 3 6-3 6 3 6-3 6 3 6-3 4 2v14H8z', '#d9483b'),
  mug: L('M40 25q12-1 11 8t-13 8', '#d8e2e8', 5) + P('M8 18h33v24q0 8-8 8H16q-8 0-8-8z', '#fff') + P('M33 18h8v24q0 8-8 8h-4q4-4 4-10z', '#d8e2e8') + E(24.500, 18, 16.500, 4.500, '#7a4526') + L('M19 9q-3-3 0-6M28 9q-3-3 0-6', '#a9bac4', 2),
  box: P('M7 22h42l-4 28H11z', '#cfe6f0') + P('M38 22h11l-4 28h-9z', '#a9cbd9') + P('M11 34h35l-2.500 16H11z', '#f2b872') + P('M4 14h48v9H4z', '#3f8fd0') + P('M38 14h14v9H38z', '#2f73ad'),
  cauli: P('M8 34q-6 14 10 16h20q16-2 10-16-6 2-9 8-3-7-11-7t-11 7q-3-6-9-8z', '#7dbb5b') + [[16, 25, 9], [28, 18, 11], [40, 25, 9], [22, 32, 9], [34, 32, 9]].map(c => C(...c, '#fff6e2')).join('') + [[36, 21, 4], [42, 28, 4], [29, 28, 4], [19, 30, 3], [31, 36, 4], [24, 20, 3]].map(c => C(...c, '#ecdcb8')).join('') + P('M8 34q-6 14 10 16h6Q12 46 8 34zM48 34q6 14-10 16h-6q12-4 16-16z', '#5da845'),
  broccoli: P('M22 32h12l3 18H19z', '#a5cf78') + P('M30 32h4l3 18h-6z', '#7fb050') + [[14, 27, 9], [28, 16, 12], [42, 27, 9], [22, 30, 8], [34, 30, 8]].map(c => C(...c, '#4c9a3a')).join('') + [[24, 12, 4], [12, 24, 3], [33, 15, 3], [21, 27, 3], [39, 24, 3]].map(c => C(...c, '#74bd57')).join(''),
  beans: L('M8 42Q22 40 46 14', '#5da845', 8) + L('M10 49q20 0 38-20', '#438a33', 8) + [[17, 39], [27, 32], [36, 24]].map(c => C(...c, 2.600, '#97d077')).join('') + L('M46 14l4-6', '#2f6b24', 2.200),
  mushroom: P('M21 28h14l2 22H19z', '#fff3e0') + P('M5 32Q6 8 28 8t23 24q-23 7-46 0z', '#b98a62') + C(20, 20, 3, '#dcb691') + C(34, 17, 4, '#dcb691'),
  corn: P('M28 4q11 8 11 26 0 14-11 20-11-6-11-20Q17 12 28 4z', '#ffd23b') + [14, 20, 26, 32].map(y => [22, 28, 34].map(x => C(x, y, 2.300, '#eaa91e')).join('')).join('') + P('M10 20q12 6 18 30-18-4-18-30z', '#6cb84f') + P('M46 20Q34 26 28 50q18-4 18-30z', '#438a33'),
  scallion: L('M24 50L21 26M29 50l-1-24M34 50l2-24', '#fffdf5', 5) + L('M21 28L10 6M22 28L20 3M28 28l1-25M35 28l4-24M36 28L47 7', '#4c9a3a', 4.500) + L('M18 40l20 1', '#c23a26', 3),
  garlic: P('M28 5q1 9 6 13 16 6 16 19 0 13-22 13T6 37q0-13 16-19 5-4 6-13z', '#fffaf0') + P('M28 5q1 9 6 13 16 6 16 19 0 13-22 13 14-14 0-45z', '#e6d9e3') + L('M28 14q-13 14-8 35M28 14q13 14 8 35', '#c9b3c4', 1.500),
  onion: P('M28 4q2 10 6 13 17 5 17 18 0 15-23 15T5 35q0-13 17-18 5-4 6-13z', '#e0a04a') + P('M28 4q2 10 6 13 17 5 17 18 0 15-23 15 14-12 0-46z', '#c07f2e') + L('M22 18Q8 30 18 48M27 18q-6 14-2 31', '#f3c98a', 1.500),
  ginger: E(28, 38, 20, 10, '#dcb279', -8) + E(15, 27, 7, 10, '#dcb279', -30) + E(39, 24, 7, 11, '#c99b5e', 25) + E(27, 24, 6, 9, '#dcb279') + L('M12 36q5 2 8-1M24 44q5 2 9-1M35 34q5 2 9-2M35 22l7 3M12 24l6-3', '#a87a42', 1.600) + E(41, 14, 5, 3, '#f7dfae', 25),
  chili: P('M38 14q10 2 8 12Q42 46 8 50q22-12 22-28 1-8 8-8z', '#d9322b') + P('M44 17q4 4 2 10Q42 46 8 50q30-8 36-33z', '#a81f1a') + L('M39 15q0-8 8-11', '#438a33', 4),
  pepper: P('M26 14q-2-8 6-10l2 4q-4 1-3 6z', '#438a33') + P('M28 16q-20-8-20 12 0 22 12 22 5 0 8-3 3 3 8 3 12 0 12-22 0-20-20-12z', '#d93a2b') + P('M34 14q14-2 14 14 0 22-12 22 6-16-2-36z', '#ad2317') + E(16, 25, 3, 6, '#ffffff66', 15),
  potato: E(31, 37, 21, 13, '#c99a5b', -6) + E(28, 35, 18, 10, '#dcb279', -6) + [[20, 34], [31, 30], [38, 38], [26, 42]].map(c => E(...c, 2, 1.200, '#9c7038')).join(''),
  carrot: P('M22 16l-8-10 11 6 3-10 4 10 11-6-9 10z', '#5da845') + P('M16 18q12-6 24 0L29 51z', '#f58529') + P('M32 16q6 0 8 2L29 51z', '#d96a14') + L('M20 25h7M27 34h6', '#c85e10', 1.600),
  beet: P('M20 18L12 4q12 0 15 13L28 2q8 6 3 15L44 5q2 10-10 14z', '#5da845') + P('M28 17q19 0 19 15 0 11-19 19Q9 43 9 32q0-15 19-15z', '#fdf3f6') + P('M9 30q1-13 19-13t19 13q-19 7-38 0z', '#d9688e') + P('M38 19q9 4 9 13 0 11-19 19 14-14 10-32z', '#0000001a'),
  lotus: C(28, 30, 20, '#d6b28a') + C(28, 30, 17.500, '#fdf1df') + [0, 1, 2, 3, 4, 5, 6].map(i => E(28 + 10.500 * Math.cos(i * .898), 30 + 10.500 * Math.sin(i * .898), 3, 3, '#c39a6d')).join('') + C(28, 30, 2.500, '#c39a6d'),
  bamboo: P('M28 3q19 22 17 47H11Q9 25 28 3z', '#f1dfa8') + P('M28 3q19 22 17 47H34Q38 24 28 3z', '#d5b96e') + L('M12 40q16-6 32 0M14 28q14-7 28 0M20 16q8-4 16 0', '#a98a44', 1.800),
  cucumber: L('M12 40Q30 38 44 20', '#4c9a3a', 15) + L('M11 36q17-2 30-18', '#7cc25f', 3) + C(12, 40, 7.500, '#cdeab3') + C(12, 40, 5, '#eaf7da') + [[10, 38], [14, 39], [11, 43]].map(c => E(...c, 1, 1.600, '#a9cf86')).join(''),
  avocado: P('M28 3q9 0 12 14 8 8 8 17 0 16-20 16T8 34q0-9 8-17Q19 3 28 3z', '#3f6b2b') + P('M28 8q6 0 8 12 7 7 7 14 0 12-15 12T13 34q0-7 7-14 2-12 8-12z', '#d8e58c') + C(28, 34, 8, '#8a5426') + C(26, 32, 2.500, '#b67c45'),
  tomato: C(28, 32, 19, '#e2402f') + P('M40 18a19 19 0 0 1-14 33q18-10 14-33z', '#b3271a') + P('M28 18l-10-5 8-1 2-8 3 8 8 1z', '#438a33') + E(19, 26, 4, 6, '#ff8a76'),
  pineapple: P('M28 18Q16 14 14 4q8 1 11 7Q24 4 28 0q4 4 3 11 3-6 11-7-2 10-14 14z', '#438a33') + E(28, 34, 14, 17, '#f2b52e') + L('M17 25l20 20M15 35l12 14M24 18l18 18M39 25L19 45M41 35L29 49M32 18L14 36', '#c9861a', 1.600),
  banana: P('M10 12q2 26 36 28l4-4 2 4q-8 12-24 10Q6 46 5 13z', '#ffd23b') + P('M5 13l5-1q2 26 36 28-34 4-41-27z', '#ffe98a') + P('M4 8h6v6H5z', '#7a5a1e') + P('M46 40l4-4 2 4-3 3z', '#7a5a1e'),
  lemon: P('M4 36q4-2 6-7 6-13 18-13t18 13q2 5 6 7-4 2-6 6-6 8-18 8t-18-8q-2-4-6-6z', '#ffd83b') + P('M36 18q7 3 10 11 2 5 6 7-4 2-6 6-6 8-18 8 16-8 8-32z', '#e8b41f') + E(20, 27, 6, 3.500, '#fff3a8', -25),
  lime: C(28, 32, 18, '#5da845') + C(28, 32, 15.500, '#e9f7c4') + [0, 45, 90, 135, 180, 225, 270, 315].map(a => `<path d="M28 30L24 19q4-2 8 0z" fill="#a5d65c" transform="rotate(${a} 28 32)"/>`).join(''),
  orange: C(28, 31, 19, '#f58a1f') + P('M40 16a19 19 0 0 1-14 34q18-10 14-34z', '#d56d0c') + E(20, 24, 5, 3.500, '#ffc07a', -30) + P('M28 13q4-9 15-8-3 9-15 8z', '#4c9a3a') + C(28, 13, 1.800, '#2f6b24'),
  mango: P('M12 24Q24 8 38 14q14 8 10 22-6 16-24 14Q4 46 12 24z', '#f7a531') + P('M12 24Q24 8 38 14 20 18 16 44 4 40 12 24z', '#ffcf5e') + P('M38 14q14 8 10 22-3 9-11 12 8-20 1-34z', '#e2603a') + L('M37 14l4-8', '#6b4a22', 3),
  pear: P('M28 9q8 0 9 11 11 8 11 17 0 13-20 13T8 37q0-9 11-17 1-11 9-11z', '#b9cf4a') + P('M32 10q4 2 5 10 11 8 11 17 0 13-20 13 16-12 4-40z', '#94ab2e') + L('M28 10l3-8', '#6b4a22', 3) + E(18, 33, 3, 6, '#dcea8e', 20),
  kiwi: C(28, 31, 19, '#8a6236') + C(28, 31, 16, '#8cc63f') + E(28, 31, 5, 5, '#f4f7cf') + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(i => E(28 + 8.500 * Math.cos(i * .628), 31 + 8.500 * Math.sin(i * .628), 1.200, 1.200, '#2b1210')).join(''),
  melon: P('M3 22h50q-2 28-25 28T3 22z', '#3f8f3a') + P('M7 22h42q-2 23-21 23T7 22z', '#e9f7c4') + P('M10 22h36q-2 19-18 19T10 22z', '#ea4b4b') + [[20, 28], [29, 32], [37, 28], [25, 36]].map(c => E(...c, 1.200, 2, '#2b1210')).join(''),
  grapes: [[16, 21], [28, 21], [40, 21], [22, 31], [34, 31], [28, 41]].map(c => C(...c, 7.500, '#7d4aa3') + C(c[0] - 2, c[1] - 2, 2, '#b98fd6')).join('') + L('M28 14V5', '#6b4a22', 3) + P('M29 11q5-9 16-6-4 9-16 6z', '#5da845'),
  berry: P('M28 16q20-6 20 8 0 14-20 27Q8 38 8 24q0-14 20-8z', '#e0353b') + P('M40 15q8 2 8 9 0 14-20 27 16-20 12-36z', '#b3222b') + P('M28 19l-14-3 8-4-2-7 8 5 8-5-2 7 8 4z', '#4c9a3a') + [[17, 26], [27, 27], [37, 25], [22, 35], [32, 36], [27, 43]].map(c => E(...c, 1, 1.700, '#ffe08a')).join(''),
  cherry: L('M17 34Q20 14 38 5M39 34Q42 18 38 5', '#4c7a2e', 2.500) + P('M38 5q10-4 15 4-9 4-15-4z', '#5da845') + C(16, 40, 10, '#c81f35') + C(40, 40, 10, '#a81529') + C(12, 36, 2.500, '#f28a96') + C(36, 36, 2.500, '#f28a96'),
  blue: [[15, 40, '#4361a8'], [29, 41, '#3a5596'], [42, 40, '#4361a8'], [22, 29, '#5676c2'], [36, 29, '#4c6bb5']].map(c => C(c[0], c[1], 9, c[2]) + `<path d="M${c[0]} ${c[1] - 7}l1.500 2.500 3-.5-1.500 2.500 1.500 2.500-3-.5-1.500 2.500-1.500-2.500-3 .5 1.500-2.500-1.500-2.500 3 .5z" fill="#26396b"/>`).join(''),
  coconut: C(28, 32, 19, '#7a4a28') + E(28, 26, 16, 10, '#fff') + E(28, 27.500, 12.500, 7, '#e3edf2') + L('M14 40l4 5M24 45l2 5M36 43l-1 6M43 37l-3 5', '#5b3318', 1.800),
  apple: P('M28 17q22-8 21 12 0 22-14 21-4 0-7-2-3 2-7 2Q7 51 7 29 6 9 28 17z', '#dc3a34') + P('M42 15q8 3 7 14 0 22-14 21 12-14 7-35z', '#ad221f') + L('M28 17q0-8 4-13', '#6b4a22', 3) + P('M31 11q5-8 14-5-4 8-14 5z', '#5da845') + E(16, 26, 3.500, 6, '#ff8a80', 20),
  cabbage: C(28, 31, 19, '#a5d67a') + P('M28 50Q6 44 10 22 24 24 28 50z', '#c5e8a0') + P('M28 50q22-6 18-28-14 2-18 28z', '#7dbb5b') + P('M28 50Q14 26 28 12q14 14 0 38z', '#dcf2bf') + L('M28 48V20M28 34l-5-5M28 34l5-5M20 44q-4-8-7-14M36 44q4-8 7-14', '#6aa548', 1.500),
  herb: L('M28 50V16M28 40L16 28M28 38l12-12M28 28l-8-10M28 26l8-10', '#438a33', 2.400) + [[14, 25, -40], [42, 23, 40], [18, 14, -30], [38, 13, 30], [28, 9, 0], [20, 34, -60], [37, 34, 60]].map(c => E(c[0], c[1], 5, 7.500, c[2] > 0 ? '#4c9a3a' : '#74bd57', c[2])).join('') + P('M22 42h12v4H22z', '#c9803a'),
  leaf: P('M28 50Q6 44 8 22q8-2 14 4Q20 10 28 4q8 6 6 22 6-6 14-4 2 22-20 28z', '#6cb84f') + P('M28 50V10q2 8 3 16-1 14-3 24z', '#438a33') + L('M28 44Q18 38 14 28M28 44q10-6 14-16', '#438a33', 1.600),
  eggplant: P('M36 14q14 4 13 16-2 20-25 20Q6 50 6 38t14-13q8-1 16-11z', '#6b3a86') + P('M46 19q4 5 3 11-2 20-25 20 22-6 22-31z', '#4d2664') + E(17, 34, 6, 3, '#a877c4', -20) + P('M33 17q-1-9 8-11l5-5 4 4-4 4q4 5 0 11-5 1-13-3z', '#5da845'),
  pumpkin: E(28, 34, 23, 16, '#e87a1d') + E(17, 34, 10, 15.500, '#f5933a') + E(39, 34, 10, 15.500, '#d96a14') + E(28, 34, 9, 16.500, '#f5933a') + P('M25 19q-1-9 5-13l5 3q-4 4-3 10z', '#5b7a2e')
};
// Same food, different colour: green peppers, red onions, purple cabbage, green apples, ground meat.
const TONE = [['jar', /laoganma|lao gan ma|crisp|chili|gochujang|sambal|doubanjiang/, ['#d6785a', '#c02a1a', '#8b5a2b', '#d92b1c', '#fffdf5', '#ffd968']], ['jar', /miso|soybean|sesame|tahini/, ['#d6785a', '#c99a5b']], ['jar', /black bean/, ['#d6785a', '#3d2a26']], ['bottle', /sesame oil/, ['#7a3f24', '#c9822a']], ['bottle', /chili oil/, ['#7a3f24', '#c8321f']], ['bottle', /black vinegar|soy|oyster|hoisin|bean/, ['#7a3f24', '#3d1f16']], ['bottle', /vinegar/, ['#7a3f24', '#ead9a8', '#ffe9b0', '#fff']], ['bottle', /fish sauce/, ['#7a3f24', '#b5702a']], ['bottle', /orange juice|mango juice|carrot juice/, ['#7a3f24', '#f7a531', '#d92b1c', '#5da845']], ['bottle', /juice/, ['#7a3f24', '#c8405a']], ['scallion', /celery|asparagus|bok choy stem/, ['#fffdf5', '#c5e8a0', '#4c9a3a', '#7dbb5b']], ['beet', /daikon|white radish|turnip/, ['#d9688e', '#fdf3f6']], ['beet', /beet/, ['#fdf3f6', '#a3265e', '#d9688e', '#c23a78']], ['shaker', /salt|sugar|msg|garlic|onion/, ['#c0592f', '#fff']], ['shaker', /pepper|cumin|spice/, ['#c0592f', '#5b3f2e']], ['shaker', /bay|oregano|herb|italian/, ['#c0592f', '#6b8f4a']], ['shaker', /turmeric|curry/, ['#c0592f', '#e8a62e']], ['noodles', /rice noodle|glass|egg noodle/, ['#f2c14e', '#f5ead0']], ['pepper', /green|poblano/, ['#d93a2b', '#5da845', '#ad2317', '#3f7f30']], ['pepper', /yellow/, ['#d93a2b', '#ffc930', '#ad2317', '#dd9c12']], ['pepper', /orange/, ['#d93a2b', '#f58a1f', '#ad2317', '#cf6a0c']], ['onion', /red|shallot|purple/, ['#e0a04a', '#a5487a', '#c07f2e', '#7d2f59', '#f3c98a', '#d58db3']], ['onion', /white/, ['#e0a04a', '#f7f1e2', '#c07f2e', '#dccfb4', '#f3c98a', '#cbbd9d']], ['cabbage', /red|purple/, ['#a5d67a', '#93508f', '#c5e8a0', '#b377ae', '#7dbb5b', '#743a72', '#dcf2bf', '#d5a6cf', '#6aa548', '#54264f']], ['apple', /green|granny/, ['#dc3a34', '#9ccb3b', '#ad221f', '#77a324', '#ff8a80', '#d8efa0']], ['chili', /green|jalape/, ['#d9322b', '#5da845', '#a81f1a', '#3f7f30']], ['cucumber', /winter melon/, ['#4c9a3a', '#a9cba0', '#7cc25f', '#d5e8cd']], ['tomato', /green/, ['#e2402f', '#8bbf4a', '#b3271a', '#66973a', '#ff8a76', '#cfe8a0']], ['potato', /sweet|yam/, ['#c99a5b', '#b5533c', '#dcb279', '#d0705a', '#9c7038', '#8a3a28']], ['potato', /taro/, ['#c99a5b', '#7a5a4a', '#dcb279', '#9c7a68', '#9c7038', '#5b4034']], ['drum', /duck/, ['#d9833b', '#a8552a', '#f0a75f', '#cf7d48']], ['bottle', /\boil\b/, ['#7a3f24', '#e3b53a']], ['bottle', /water/, ['#7a3f24', '#8fcbe6', '#d92b1c', '#3f8fd0', '#ffe9b0', '#fff']], ['bottle', /wine|beer/, ['#7a3f24', '#2f5a35']], ['bottle', /milk/, ['#7a3f24', '#fff']], ['bottle', /ketchup|tomato|chili sauce|sriracha|hot sauce/, ['#7a3f24', '#d9322b', '#d92b1c', '#fff3e0']], ['bottle', /mustard|mayo/, ['#7a3f24', '#ffd968']], ['jar', /honey|peanut/, ['#d6785a', '#e8a62e']], ['jar', /pickle|olive|caper|pesto|preserved/, ['#d6785a', '#8aa63f']], ['jar', /stock|broth/, ['#d6785a', '#d9a54f']], ['grapes', /green/, ['#7d4aa3', '#9ccb3b', '#b98fd6', '#dcf0a8']]];
const artOf = cache(n => { n = zh(String(n)).toLowerCase(); const k = iconOf(n); let s = ART[k]; const t = TONE.find(x => x[0] === k && x[1].test(n)); if (t) for (let i = 0; i < t[2].length; i += 2) s = s.replaceAll(t[2][i], '~' + t[2][i + 1].slice(1)); return s.replaceAll('~', '#'); });

// ---------- How long food keeps in the fridge ----------
// Days at 40°F (4°C) once home, taken from the careful end of the US cold storage charts (FoodSafety.gov, FoodKeeper). First match wins; null means no useful estimate.
const KEEP = [
  [/剩/, 3], [/ice cream|sorbet|popsicle/, null], [/\b(juice|cider)\b(?! vinegar)/, 7],
  [/^(canned|dried|dry|frozen)\b|\b(canned|powder|jerky|seaweed|nori|broth|stock|bouillon|kimchi|pickle|pickles|pickled|peanut butter|jam|honey|chocolate)\b/, null],
  [/\b(leftovers?|cooked|soup|stew|curry|congee|casserole|pizza|takeout|rotisserie|roast chicken)\b/, 3],
  [/\b(hot ?dogs?|frankfurters?)\b/, 7], [/\bbacon|pancetta\b/, 7], [/\b(deli|lunch ?meat|sliced ham|ham|turkey slices)\b/, 4], [/\b(salami|pepperoni|prosciutto|chorizo)\b/, 14],
  [/\b(ground|minced?|sausages?|meatballs?|liver|kidney|giblets)\b.*|\b(chicken|turkey|duck|poultry|hen|quail)\b/, 2],
  [/\b(crab|lobster|clams?|mussels?|oysters?|scallops?|squid|calamari|octopus)\b/, 2], [/\b(shrimps?|prawns?|crayfish)\b/, 3], [/\b(fish|salmon|tuna|cod|tilapia|trout|halibut|sea ?bass|snapper|catfish|mackerel|sardines?|eel)\b(?! sauce)/, 2],
  [/\b(beef|pork|lamb|veal|steaks?|chops?|ribs?|brisket|mutton|venison|rabbit|meat)\b/, 4],
  [/\b(hard.?boiled eggs?|egg whites?|egg yolks?)\b/, 3], [/\beggs?\b(?! ?plants?)/, 28], [/\b(oat|almond|soy|coconut) milk\b/, 7], [/\bbuttermilk|kefir\b/, 7], [/\bmilk\b/, 7], [/\b(sour cream|yogurt|yoghurt)\b/, 10], [/\bcream cheese\b/, 14], [/\bcream\b/, 4],
  [/\b(mozzarella|ricotta|feta|cottage|paneer|brie|goat cheese|mascarpone|queso fresco)\b/, 7], [/\b(cheese|cheddar|parmesan|gouda|swiss|gruyere|pecorino)\b/, 24], [/\bbutter\b/, 45], [/\btofu\b/, 5],
  [/\b(berry|berries|raspberr(y|ies)|strawberr(y|ies)|blackberr(y|ies)|cherr(y|ies))\b/, 3], [/\b(blueberr(y|ies)|grapes?)\b/, 7], [/\b(bananas?|avocados?|peach(es)?|mangos?|mangoes|papayas?|apricots?|pineapples?|figs?|plums?)\b/, 4], [/\b(lemons?|limes?|oranges?|grapefruits?|tangerines?|pomelos?)\b/, 18], [/\bapples?\b/, 24], [/\b(pears?|kiwis?|melon|watermelon|cantaloupe)\b/, 5],
  [/\b(bean sprouts?|sprouts)\b(?<!brussels sprouts)/, 2], [/\bcorn\b(?! ?starch)/, 2], [/\b(bok choy|choy|asparagus|mushrooms?|okra|shiitake|enoki|artichokes?)\b/, 3], [/\b(spinach|lettuce|greens|arugula|kale|salad|watercress|chard|eggplants?|aubergines?|broccoli|brussels sprouts?|snow peas?|peas|green beans?|string beans?|zucchini|courgettes?|summer squash)\b/, 4], [/\b(tomato(es)?|cucumbers?|(bell|green|red|sweet) peppers?|chil(i|ies|li|lies|e|es)( peppers?)?|jalapenos?|okra)\b/, 6], [/\b(green onions?|scallions?|spring onions?|leeks?|chives?|celery|cauliflower|cilantro|coriander|parsley|basil|mint|dill|herbs?)\b/, 7], [/\b(cabbage|napa|fennel|radish(es)?|daikon|turnips?|beets?|lotus root|bamboo|kohlrabi)\b/, 10], [/\b(carrots?|parsnips?|ginger|potato(es)?|sweet potato(es)?|taro|yam|yams)\b/, 18], [/\b(garlic|onions?|shallots?|pumpkins?|butternut|winter squash|winter melon)\b/, 30],
  [/\b(bread|buns?|bagels?|tortillas?|baguette)\b/, 6], [/\b(fresh pasta|fresh noodles?|rice cakes?)\b/, 3], [/\b(tomato sauce|salsa|pesto|hummus|dip)\b/, 5]];
const keepDays = cache(h => { const n = zh(String(h)).toLowerCase(), raw = String(h).toLowerCase(), k = KEEP.find(x => x[0].test(n) || x[0].test(raw)); return k ? k[1] : { 0: 7, 2: 2, 3: 5 }[zoneOf(n)] ?? null; });
// Food that can make someone ill without looking or smelling bad.
const RISKY = h => zoneOf(zh(h)) === 2 || /leftover|cooked|soup|stew|curry|congee|pizza|sprouts|剩/i.test(zh(h) + h);
const dayNo = d => { d = new Date(d); return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5); };
const useBy = (S, h) => { const a = S.added?.[h]; if (!a || (S.frozen || []).includes(h)) return null; if (a.by) { const [y, m, d] = a.by.split('-').map(Number); return new Date(y, m - 1, d, 12); } const n = keepDays(h); if (n == null) return null; const d = new Date(a.t); d.setDate(d.getDate() + n); return d; };
const daysLeft = (S, h, now = new Date()) => { const u = useBy(S, h); return u ? dayNo(u) - dayNo(now) : null; };
// How strongly a food pulls dishes up the list as its date comes closer. Herbs pull less, since a dish rarely uses many.
const weightOf = (n, h = '') => (n == null || n > 5 ? 0 : n <= 1 ? 4.5 : n <= 3 ? 2.6 : .6) * (iconOf(zh(h)) === 'herb' || /green onion|scallion|garlic|ginger/i.test(zh(h)) ? .4 : 1);
// Fresh food does not stand in for the canned kind.
const uses = (h, i) => !isOpt(i) && !/\b(canned|tinned)\b|罐头|鲮鱼/i.test(i.n) && hit(h, i.k || core(i.n));
const expiring = (S, r) => (S.soon || []).filter(x => x.w && r.ingredients.some(i => uses(x.h, i)));
if (typeof module !== 'undefined') module.exports = { norm, hit, has, breaks, fits, rank, expand, parseIng, shopping, baskets, reminders, ics, iconOf, zoneOf, TYPES, PLACES, ART, artOf, respell, keepDays, daysLeft };
