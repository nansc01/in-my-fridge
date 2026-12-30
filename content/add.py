"""Adds the recipes in content/new.txt to the site. Run from the repo: python3 content/add.py [--check] [--date YYYY-MM-DD]
Three lines per recipe, no blank lines:
  Country|Title|Type|minutes|servings
  400 g thin beef steaks=beef;2 onions=onion;1 tbsp vinegar      (the part after = is the plain food name the fridge matches)
  First step.|Second step.
Nothing is written unless every recipe passes. On success new.txt is moved into quick.txt and emptied."""
import json,re,sys,datetime,pathlib
C=pathlib.Path(__file__).resolve().parent; S=C.parent/'site'/'recipes.json'; N=C/'new.txt'; Q=C/'quick.txt'
day=sys.argv[sys.argv.index('--date')+1] if '--date' in sys.argv else datetime.date.today().isoformat()
R=json.loads(S.read_text()); TYPES={'Entree','Dessert','Noodles and rice','Soup','Breakfast','Side','Sauce','Drink','Snack','Bread','Salad','Appetizer'}
COUNTRIES={r['c'] for r in R}; KEYS={i[3] for r in R for i in r['i'] if len(i)>3}
norm=lambda t:re.sub(r'[^a-z]','',re.sub(r'\(.*?\)|\b(quick|easy|simple|homemade|classic)\b','',t.lower())); inside=lambda t:{re.sub('[^a-z]','',x) for x in re.findall(r'\((.*?)\)',t.lower())}
have={norm(r['t']):r['t'] for r in R}; have.update({k:r['t'] for r in R for k in inside(r['t'])})
have.update({k:t for t in json.loads((C/'dupes_titles.json').read_text()).values() for k in {norm(t)}|inside(t)})  # repeats removed earlier stay out
BASIC={'salt','oil','water','pepper','black pepper','sugar','olive oil','garlic','onion','butter'}
foods=lambda l:{i[3].lower() for i in l if len(i)>3}-BASIC
def twin(c,y,I):  # same country with nearly the same ingredients is most likely the same dish under another name
    a=foods(I); b=[(len(a&foods(r['i']))/len(a|foods(r['i'])),r['t']) for r in R if r['c']==c and len(foods(r['i']))>2] if len(a)>2 else []
    return max(b,default=(0,''))
U='g|kg|ml|l|litres?|tbsp|tsp|cups?|cans?|cloves?|bunch|handful|piece|pinch|sprigs?|head|stalks?|slices|sheet'
HIDDEN={'egg':r'\beggs?\b','peanuts':'peanut','sesame seeds':'sesame|tahini','shrimp':r'shrimp|prawn','crab':r'\bcrab','oysters':'oyster','milk':r'(?<!coconut )\bmilk\b|(?<!coconut )\bcream\b|cheese|yogh?urt','butter':r'(?<!peanut )\bbutter\b','fish':r'\bfish\b|fish sauce|anchov','flour':r'\bflour|breadcrumb|\bbread\b|pasta|couscous','soy sauce':'soy sauce','nuts':'walnut|almond|cashew|pistachio|pine nut|hazelnut','pork':r'\bpork\b|bacon|\bham\b|lard'}
MEAT=[(r'chicken(?! (stock|broth|bouillon))|turkey|duck','165°F'),(r'ground (beef|pork|lamb)|sausage','160°F')]
RAW=re.compile(r'ceviche|tartare|carpaccio|sashimi|sushi|poke\b|tiramisu|mousse|mayonnaise|crudo',re.I)
bad=[]; new=[]; L=[l for l in N.read_text().split('\n') if l.strip()] if N.exists() else []
if len(L)%3: sys.exit('new.txt must have 3 lines per recipe')
num=max(int(r['id'][1:]) for r in R if r['id'][0]=='n')
for k in range(0,len(L),3):
    h=L[k].split('|'); say=lambda m:bad.append(f'{h[1] if len(h)>1 else L[k]}: {m}')
    if len(h)!=5: say('first line needs 5 parts'); continue
    c,t,y,m,s=h; I=[]
    if y not in TYPES: say('unknown type '+y)
    if c not in COUNTRIES: say('new country '+c+', check the spelling matches the app')
    for q in {norm(t)}|inside(t):
        if q in have: say('already in the app as '+have[q])
        have[q]=t
    for a in L[k+1].split(';'):
        a,_,key=a.partition('='); q=re.match(rf'([\d.]+)\s+(?:({U})\s+)?(.+)',a)
        if not q: say('no amount in "'+a+'"'); continue
        key=key or q[3]; I.append([float(q[1]) if '.' in q[1] else int(q[1]),q[2] or '',q[3],key])
        if key not in KEYS: say(f'WARN new food name "{key}"')
    s2,o=twin(c,y,I)
    if s2>=.75: say(f'nearly the same ingredients as {o}, choose another dish')
    elif s2>=.55: say(f'WARN close to {o}, make sure it is a different dish')
    p=[x.strip() for x in L[k+2].split('|')]; txt=' '.join(p); full=txt.lower(); names=' '.join(i[2]+' '+i[3] for i in I).lower()
    if not 3<=len(p)<=10: say(f'{len(p)} steps, want 3 to 10')
    if re.search('[—–]',L[k]+L[k+1]+txt): say('no long dashes')
    if y in('Entree','Soup','Snack','Appetizer','Noodles and rice') and not re.search(r'\b(minutes?|hours?)\b',full): say('no times in the steps')
    for w,f in MEAT:
        if re.search(w,names) and f not in txt and not re.search(r'cooked chicken|roast chicken',names): say(f'needs a safe temperature ({f})')
    if re.search(r'green beans|kidney beans',names) and not re.search(r'boil|simmer|cooked through|tender|cans?',full+' '+L[k+1]): say('beans must be fully cooked')
    r=dict(id=f'n{num+1+len(new)}',t=t,c=c,y=y,m=int(m),s=int(s),i=I,p=p); x=[a for a,w in HIDDEN.items() if re.search(w,full) and not re.search(w,(t+' '+names).lower())]
    if x: r['x']=x
    if RAW.search(t): r['w']=1
    r['a']=day; new.append(r)
print('\n'.join(bad)); hard=[b for b in bad if 'WARN' not in b]; print(len(new),'recipes read,',len(hard),'to fix')
if hard or not new: sys.exit(1 if hard else 0)
for r in new: print(r['id'],r['t'],'| hidden:',r.get('x',[]))
if '--check' in sys.argv: sys.exit()
S.write_text(json.dumps(R+new,ensure_ascii=False,separators=(',',':')))
Q.write_text(Q.read_text().rstrip('\n')+'\n'+'\n'.join(l+(f'|{day}' if n%3==0 else '') for n,l in enumerate(L))+'\n'); N.write_text('')
print('Saved. The app now has',len(R)+len(new),'recipes.')
