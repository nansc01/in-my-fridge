# Rebuilds site/recipes.json from the previous library plus the open world set, own recipes and translated steps.
import json,re,subprocess,sys
S='/home/claude/in-my-fridge/site/';C='/home/claude/content/'
base=json.loads(subprocess.check_output(['git','-C',S,'show','4b38604:site/recipes.json']))
T=json.load(open(C+'en_steps.json'))
def md(t):
    t=re.sub(r'\[([^\]]*)\]\([^)]*\)',r'\1',t); t=re.sub(r'(?<!\w)[_*]{1,2}([^_*]+)[_*]{1,2}(?!\w)',r'\1',t); return re.sub(r'\s+',' ',t.replace('¯\\\\_(ツ)\\_/¯','')).strip()
def steps(P):
    out=[]
    for p in P:
        p=md(p)
        if not p: continue
        if out and (p[0].islower() and (not re.search(r'[.!?:]$',out[-1]) or len(p.split())<3)): out[-1]+=' '+p
        else: out.append(p)
    r=[]
    for p in out:
        if re.fullmatch(r'(?i)(enjoy|profit|serve|done|preparation|cooking|instructions|eat)[.! ]*',p) : continue
        p=p[0].upper()+p[1:]
        if not re.search(r'[.!?:)]$',p): p+='.'
        if len(p)>330:
            b=''
            for q in re.split(r'(?<=[.!?])\s+(?=[A-Z0-9])',p):
                if b and len(b)+len(q)>240: r.append(b); b=q
                else: b=(b+' '+q).strip()
            r.append(b)
        else: r.append(p)
    return r or P
AM=r'(?:about |~)?[\d¼½¾⅓⅔./–-]+(?: [\d/]+)?\s*(?:kg|g|ml|dl|cl|l|L|lb|oz|tbsp|tsp|cups?|slices?|pieces?|cloves?|tablespoons?|teaspoons?)?'
def ing(i):
    a=i[0]; n=re.sub(r'^[-•*]\s*','',md(a)); extra=None
    m=re.match(r'^([^:|]{2,70}):\s*('+AM+r')\s*(?:\|[^()]*)?(\(.*\))?\.?$',n)
    if m: n=f"{m[2].strip()} {m[1][0].lower()+m[1][1:]}"+(f' {m[3]}' if m[3] else '')
    n=re.sub(r'(\d+(?:\.\d+)?)\s*dl\b',lambda q:f'{round(float(q[1])*100)} ml',n); n=re.sub(r'(\d+(?:\.\d+)?)\s*cl\b',lambda q:f'{round(float(q[1])*10)} ml',n); n=re.sub(r'(\d)\s*\|\s*[\d/ ]+\s*\w+',r'\1',n); n=n.rstrip('.')
    if len(n)>80:
        s=re.split(r'\s*\(|;|, (?=if|you|I|don|fresh pref)|\. | - ',n)[0]
        if len(s)>5: extra=a; n=s
    return [n]+i[1:],extra
def head(i): return bool(re.fullmatch(r'[A-Za-z ]{3,30}:',i[0].strip()))
# foods named only in the steps, so the diet and allergy check still sees them
STEPX={'z264':['egg'],'z60':['dried shrimp'],'z79':['crackers'],'z146':['soy sauce'],'z214':['soy sauce'],'z241':['pork sausage']}
TITLE={'z306':'Chickpea curry with fried bread'}
out=[]
for r in base:
    r=dict(r)
    if r['id'][0]=='e':
        L=[ing(i) for i in r['i'] if not head(i)]; ex=[e for _,e in L if e]
        if L: r['i']=[a for a,_ in L]
        if ex: r['x']=r.get('x',[])+ex
        r['p']=steps(r['p']); r['t']=re.sub(r'\s+',' ',r['t'].replace('"','')).strip()
    if r['id'] in T: r['o']=r['p']; r['p']=T[r['id']]
    if r['id'] in STEPX: r['x']=r.get('x',[])+STEPX[r['id']]
    if r['id'] in TITLE: r['t']=TITLE[r['id']]
    if r['id']=='z306': r['c']='India'
    if r['id']=='z195': r['i']=[[500,'g','chicken 鸡肉','chicken'] if i[-1]=='corn' else i for i in r['i']]  # 玉米鸡 is corn-fed chicken, not corn
    out.append(r)
# ---- own quick recipes
B=[b for b in open(C+'quick.txt').read().strip().split('\n')]; n=0
U='g|kg|ml|l|tbsp|tsp|cups?|cans?|cloves?|bunch|handful|piece|sprig|head|stalks?'
for k in range(0,len(B),3):
    c,t,y,m,s,*day=B[k].split('|'); I=[]
    for a in B[k+1].split(';'):
        a,_,key=a.partition('='); q=re.match(rf'([\d.]+)\s+(?:({U})\s+)?(.+)',a); I.append([float(q[1]) if '.' in q[1] else int(q[1]),q[2] or '',q[3],key or q[3]])
    n+=1; out.append(dict(id=f'n{n}',t=t,c=c,y=y,m=int(m),s=int(s),i=I,p=B[k+2].split('|'),**({'a':day[0]} if day else {})))
# ---- UniTools world set, CC BY-SA 4.0
D=json.load(open('/home/claude/ext/unitools-recipes/unitools-recipes-v1.json')); CN={k:(v['en'] if isinstance(v,dict) and 'en' in v else v.get('name',{}).get('en') if isinstance(v,dict) else v) for k,v in (D['countries'].items() if isinstance(D['countries'],dict) else {x['code']:x for x in D['countries']}.items())}
US=[('soured cream','sour cream'),('soured cabbage','fermented cabbage'),('yoghurt','yogurt'),('tinned','canned'),('shrimps','shrimp'),('groundnut oil','peanut oil'),('gelatine','gelatin'),('caster sugar','sugar'),('icing sugar','powdered sugar'),('plain flour','flour'),('strong white flour','bread flour'),('strong flour','bread flour'),('double cream','heavy cream'),('single cream','light cream'),('bicarbonate of soda','baking soda'),('cornflour','cornstarch'),('spring onion','green onion'),('aubergine','eggplant'),('courgette','zucchini'),('beetroot','beet'),('swede','rutabaga'),('king prawn','large shrimp'),('prawn','shrimp'),('minced beef','ground beef'),('minced lamb','ground lamb'),('minced pork','ground pork'),('minced meat','ground meat'),('beef mince','ground beef'),('lamb mince','ground lamb'),('pork mince','ground pork'),('mince','ground meat'),('chillies','chilies'),('chilli','chili'),('sweetcorn','corn'),('gherkin','pickle'),('sultana','golden raisin'),('rocket','arugula'),('frying pan','frying pan'),('hob','stove'),('greaseproof paper','parchment paper'),('baking paper','parchment paper'),('cling film','plastic wrap'),('kitchen paper','paper towels'),('tea towel','kitchen towel'),('colour','color'),('flavour','flavor'),('caramelise','caramelize'),('mould','mold'),('grey','gray'),('fibre','fiber'),('litre','liter'),('crystallise','crystallize'),('savoury','savory'),('streaky bacon','bacon')]
def us(t,keep):
    for a,b in US:
        def f(m): w=b; return w[0].upper()+w[1:] if m[0][0].isupper() else w
        t=re.sub(r'(?<![A-Za-z])'+a+r'(?=s?\b|d\b|ing\b|ed\b)',f,t,flags=re.I)
    if not keep: t=re.sub(r'(?<!ground )(?<!dried )\b([Ff]resh )?([Cc])oriander\b(?! seed)',lambda m:(m[1] or '')+('C' if m[2]=='C' else 'c')+'ilantro',t)
    def fc(c): return str(int(round((int(c)*9/5+32)/5)*5))
    t=re.sub(r'\b(\d{2,3})\s*(?:to|–|-)\s*(\d{2,3})\s*(?:°\s*C|degrees(?: C(?:elsius)?)?)\b',lambda m:f'{fc(m[1])} to {fc(m[2])}°F ({m[1]} to {m[2]}°C)',t)
    return re.sub(r'(?<!\()(?<!to )\b(\d{2,3})\s*(?:°\s*C|degrees(?: C(?:elsius)?)?)(?!\))\b',lambda m:f'{fc(m[1])}°F ({m[1]}°C)',t)
KM=[(r'stock cube|bouillon','bouillon'),(r'savoiardi|gingerbread|biscuit','cookies'),(r'tenkasu','breadcrumb'),(r'flatbread|somun|pitta|crispbread|crouton','bread'),(r'kefir|katyk|matsoni|ayran','milk'),(r'shito|padaek','shrimp paste'),(r'sorghum lea','spices'),(r'(chicken|beef|lamb|fish|vegetable|anchovy).*(stock|broth)',None),
 (r'\b(chicken|poussin|hen)\b(?!pea)','chicken'),(r'\b(goose|quail)\b','duck'),(r"brisket|sirloin|oxtail|marrow|\bflank|\bbeef\b(?! (stock|broth|tallow))",'beef'),(r'\b(ground lamb|mutton|lamb|tail fat|kidneys|heart|tripe|horse|goat)\b(?! cheese)','lamb'),(r"pig's blood|morcilla|black pudding",'pork blood'),(r'salo\b|kassler|\bpork\b|gammon|trotter|\bribs\b','pork'),(r'kielbasa|chouriço|chorizo|frankfurter|rookworst|sausage|wurst','sausage'),
 (r'ground meat','ground beef'),(r'crème fraîche|creme fraiche','creme fraiche'),(r'halloumi|suluguni|vacherin|bryn[zd]a|kajmak|emmental|bergk|gruy|ayib|ricotta salata|quark|curd|qurut|jameed','cheese'),(r'dulce de leche','condensed milk'),
 (r'scotch bonnet|habanero','habanero'),(r'(dried|ancho|guajillo|pasilla|mulato|cobanero).*chil|(ancho|guajillo|pasilla|mulato|cobanero)','dried chili'),(r'gochugaru|biber|chil[il]+i? flake|flakes? chili','chili flakes'),(r'chil[il]|aj[ií] |piri|pili','chili pepper'),(r'harissa|zhug','hot sauce'),
 (r'baharat|khmeli|ras el|char masala|garam|achiote|annatto|mace\b|mahlab|savory|lovage|fenugreek|methi|asafoetida|aniseed|guascas|marigold|sumac|juniper|kaffir|pandan|laksa leaf|epazote','spices'),(r'cracked wheat|whole wheat|freekeh|dzavar|bulgur|lavash|roti|paratha|cornflakes|white loaf|empanada disc|savoiardi|bran bor|rye malt','bread'),(r'\binjera|arepa|tostada|masa harina|maize meal|cornmeal|hominy|gari\b|atti[eé]k[eé]|cassava flour|tapioca','cornmeal'),
 (r'bucatini|tagliatelle|vermicelli|orzo|macaroni|egg noodle','pasta'),(r'belacan|prahok|shrimp paste','shrimp paste'),(r'octopus','octopus'),(r'cockle|clam','clams'),(r'whitebait|carp|grouper|bream|dorado|perch|hilsa|herring|haddock|sea bass|roe or milt|catfish|snapper|monkfish|stockfish|dried fish|white fish','fish'),(r'bonito','fish'),(r'kecap manis','soy sauce'),(r'kombu|wakame|nori','seaweed'),(r'porcini','mushroom'),(r'\b(toor|moong|urad|chana) dal\b','lentils'),(r'tamarind|goraka','tamarind'),(r'pomegranate molasses','syrup'),(r'\blager|\bstout|\bale\b','beer'),(r'kirsch|marsala','spirits'),(r'candlenut','macadamia nuts'),(r'celeriac','celery'),(r'vine lea|collard|molokhia|eru lea|waterleaf|sorrel|gundruk|kale','greens'),(r'tomatillo','tomatillo'),(r'prune','dried plum'),(r'golden raisin','raisins'),(r'pickle','pickle'),(r'rutabaga','rutabaga'),(r'passion','passion fruit'),(r'espresso','coffee'),(r'rosewater|orange blossom','rosewater'),(r'ginseng','ginseng'),(r'palm fruit','palm oil'),(r'amba\b','mango pickle'),(r'\bice\b','ice'),(r'rennet','rennet'),(r'coleslaw','cabbage'),(r'\bchips\b','potato'),
 (r'neutral oil|vegetable oil|sunflower oil|frying oil|oil for','oil'),(r'^(flour|bread flour|00 flour|self.raising flour|wheat flour)$','flour'),(r'(sea|coarse|kosher|flaky) salt','salt'),(r'^(ground )?black pepper','black pepper'),(r'(rice|long.grain|basmati|jasmine|arborio|bomba|short.grain).*rice$|^cooked rice','rice'),(r'^(water|warm water|cold water|lukewarm water|boiling water|hot water)$','water'),(r'egg yolk|egg white|^eggs?\b|boiled egg','egg'),(r'butter\b(?!milk|nut| bean)',None)]
CATS=dict(main='Entree',soup='Soup',dessert='Dessert',snack='Snack',breakfast='Breakfast',bread='Bread',side='Side',salad='Salad',sauce='Sauce',drink='Drink')
NAME={'Korea':'South Korea','Republic of Korea':'South Korea','USA':'United States','UK':'United Kingdom','Czechia':'Czech Republic','Türkiye':'Turkey','The Netherlands':'Netherlands'}
norm=lambda t:re.sub(r'[^a-z]','',re.sub(r'\(.*?\)','',t.lower()))
new=[]
for k,x in enumerate(D['recipes']):
    names=' '.join(i['name']['en'] for i in x['ingredients']).lower(); keep=bool(re.search(r'(ground|dried) coriander|coriander seed',names)) and not re.search(r'fresh coriander',names)
    I=[]
    for i in x['ingredients']:
        nm=us(i['name']['en'],bool(re.search(r'ground|seed|dried',i['name']['en'],re.I))); nm=nm[0].lower()+nm[1:] if not re.match(r'[A-Z][a-z]+ (?:cheese|sausage)|[A-Z]{2}',nm) else nm
        low=nm.lower(); key=None
        for p,v in KM:
            if re.search(p,low): key=v or low; break
        key=key or low; note=i.get('note') and us(i['note']['en'],keep); u={'piece':'','toTaste':'','clove':'cloves' if (i['quantity'] or 0)>1 else 'clove','sprig':'sprigs' if (i['quantity'] or 0)>1 else 'sprig','slice':'slices' if (i['quantity'] or 0)>1 else 'slice'}.get(i['unit'],i['unit'])
        opt=note and re.search('optional',note,re.I); q=0 if i['unit']=='toTaste' else i['quantity'] or 0
        if i['unit'] in('kg','l') and q<1: q,u=round(q*1000),{'kg':'g','l':'ml'}[i['unit']]
        I.append([q,u,nm+(f' ({note})' if note else ', to taste' if i['unit']=='toTaste' else ''),key])
    t=us(x['name']['en'],keep); y=CATS[x['category']]
    if y=='Entree' and re.search(r'rice|noodle|pasta|spaghetti|risotto|paella|biryani|pilaf|plov|pilau|jollof|ramen|udon|lasagn|carbonara|pad thai|pho\b|goreng|bibimbap|gnocchi|ravioli',t,re.I): y='Noodles and rice'
    c=CN.get(x['country'],x['country']); c=NAME.get(c,c)
    new.append(dict(id=f'u{k}',t=t,z=x.get('nativeName') if x.get('nativeName') and re.search('[\u4e00-\u9fff]',x['nativeName']) and x['country'] in('CN','TW') else '',c=c,y=y,m=x['prepMinutes']+x['cookMinutes'],s=x['baseServings'],i=I,p=[us(s['text']['en'],keep).strip() for s in x['steps']],v=[s['minutes'] or 0 for s in x['steps']],g=round(x['nutritionPerServing']['protein']),_d=x['diets']))
import unicodedata
def plain(t,vn=0): return ''.join(ch for ch in unicodedata.normalize('NFD',t.replace('đ','d').replace('Đ','D')) if not unicodedata.combining(ch)) if vn else ''.join(unicodedata.normalize('NFD',ch)[0] if 0x1EA0<=ord(ch)<=0x1EF9 or ch in 'ơưƠƯ' else ch for ch in t)
AL={'egg':r'\beggs?\b','peanuts':'peanut','sesame seeds':'sesame|tahini','shrimp':r'shrimp|crab|oyster','milk':r'\bmilk\b|\bcream\b|cheese|yogh?urt','butter':r'\bbutter\b','fish':r'fish sauce|anchov','flour':r'\bflour|breadcrumb|\bbread\b','nuts':'walnut|almond|cashew|pistachio|hazelnut','pork':r'\bpork|bacon|lard\b','soy sauce':'soy sauce'}
for r in new+[q for q in out if q['id'][0]=='n']:
    vn=r['c']=='Vietnam'; r['t']=plain(r['t'],vn); r['p']=[plain(p) for p in r['p']]
    for i in r['i']: i[2]=plain(i[2],vn)
    txt=re.sub(r'(walnut|hazelnut|egg)[- ]siz\w*|size of (a |an )?(small |large )?(walnut|hazelnut|egg)','',' '.join(r['p']).lower()); hv=(r['t']+' '+' '.join(i[2]+' '+i[3] for i in r['i'])).lower(); ex=[a for a,p in AL.items() if re.search(p,txt) and not re.search(p,hv)]
    if ex: r['x']=ex; print('x',r['t'],ex)
have={norm(r['t']):r for r in out}; drop=set(); add=[]
for r in new:
    o=have.get(norm(r['t']))
    if o and (o['id'][0]!='e' or o.get('h')): continue
    if o: drop.add(o['id'])
    add.append(r)
for r in add: r.pop('z') if not r['z'] else None
RAW=re.compile(r'kibbeh nayyeh|kitfo|tartare|ceviche|crudo|carpaccio|sashimi|sushi|tiradito|gravlax|poke\b|tiramisu|mousse|mayonnaise|zabaglione',re.I)
for r in out+add:
    if RAW.search(r['t']): r['w']=1
final=[r for r in out if r['id'] not in drop]+add
import sys; sys.path.insert(0,str(__import__('pathlib').Path(__file__).resolve().parent)); from dedupe import apply; final=apply(final)
json.dump(final,open(C+'draft.json','w'),ensure_ascii=False)
json.dump([{k:v for k,v in r.items() if k!='_d'} for r in final],open(S+'recipes.json','w'),ensure_ascii=False,separators=(',',':'))
import collections
print(len(out),'+',len(add),'dropped',len(drop),'=',len(final)); print(collections.Counter(r['c'] for r in final).most_common(140)); print(len([r for r in final if r['id'][0]=='n']))
print([p for r in add for p in r['p'] if '°' in p][:4]); print('raw',[r['t'] for r in final if r.get('w')]); print('rawtext',[(r['t'],p[:110]) for r in final if r['id'][0]=='u' for p in r['p'] if re.search(r'\braw\b|uncooked',p) and not r.get('w')][:40]); print(sorted(set(CN.values()))[:3])
