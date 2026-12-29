// node content/check.js YYYY-MM-DD : shows how the diet and allergy filter reads each recipe added that day.
const fs = require('fs'), vm = require('vm'), path = require('path'), S = path.join(__dirname, '../site/'), c = { console }; vm.createContext(c);
vm.runInContext(['words', 'logic'].map(f => fs.readFileSync(S + f + '.js', 'utf8')).join('\n') + ';this.X={iconOf,breaks,expand}', c);
const X = c.X, R = JSON.parse(fs.readFileSync(S + 'recipes.json')), day = process.argv[2], none = new Set();
const hit = (r, s) => r.ingredients.some(i => X.breaks(s, i.n) || X.breaks(s, i.k)) || r.also.some(a => X.breaks(s, a));
for (const r of R.filter(r => r.a === day).map(X.expand)) {
  const ok = ['vegetarian', 'vegan', 'gluten', 'dairy'].filter(d => !hit(r, { diet: d, avoid: '' })), has = ['egg', 'soy', 'nut', 'peanut', 'sesame', 'shellfish', 'fish'].filter(a => hit(r, { diet: '', avoid: a }));
  for (const i of r.ingredients) if (X.iconOf(i.k) === 'box') none.add(i.k);
  console.log(r.title, '| OK for:', ok.join(', ').replace('gluten', 'gluten-free').replace('dairy', 'dairy-free') || '-', '| contains:', has.join(', ') || '-');
}
console.log('No drawing for:', [...none].join(', ') || 'none');
