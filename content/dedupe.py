"""Removes repeats listed in dupes.txt:  kept < removed removed | t=new title | c=country | y=type | z=Chinese title
The kept recipe remembers the removed ids in "k", so old activity links still open, and add.py refuses the removed titles.
Safe to run twice. python3 content/dedupe.py"""
import json,pathlib
C=pathlib.Path(__file__).resolve().parent
def rules():
    for l in (C/'dupes.txt').read_text().split('\n'):
        if l.strip():
            a,*f=[x.strip() for x in l.split('|')]; k,_,d=a.partition('<'); yield k.strip(),d.split(),dict(x.split('=',1) for x in f)
def apply(R):
    T={r['id']:r for r in R}; gone={}
    for k,d,f in rules():
        r=T[k]; r.update(f); r['k']=d
        for i in d: assert i not in gone and i!=k; gone[i]=k
        if not r.get('z') and r['c'] in('China','Taiwan'):
            z=next((T[i]['z'] for i in d if i in T and T[i].get('z')),'')
            if z: r['z']=z
    assert not set(gone)&{k for k,_,_ in rules()}
    return [r for r in R if r['id'] not in gone]
if __name__=='__main__':
    S=C.parent/'site'/'recipes.json'; R=json.loads(S.read_text()); N=apply(R)
    old=C/'dupes_titles.json'; t=json.loads(old.read_text()) if old.exists() else {}
    keep={r['id'] for r in N}; t.update({r['id']:r['t'] for r in R if r['id'] not in keep}); old.write_text(json.dumps(t,ensure_ascii=False,indent=0))
    S.write_text(json.dumps(N,ensure_ascii=False,separators=(',',':'))); print(len(R),'->',len(N))
