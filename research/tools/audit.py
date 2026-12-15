import json, hashlib
idx=json.load(open('build/pages/asset-index.json'))
cat=json.load(open('probe/cat_dec.json'))
sha={}
for p,v in cat['tracks'].items(): sha[p]=v[1]
for f in ('dataUrl','codeUrl'):
    for rec in cat['build'][f]['parts']: sha[rec[0]]=rec[2]
for f in ('dataUrl','codeUrl'):
    n=(cat.get('transport') or {}).get(f) or {}
    for rec in (n.get('parts') or []): sha[rec[0]]=rec[2]
for g,arr in (cat['packs'] or {}).items():
    for rec in (arr or []): sha[rec[0]]=rec[2]
for k in ('options','optionArt'):
    if len(cat[k])>2: sha[cat[k][0]]=cat[k][2]
files=idx['files']
items=[(p,e) for p,e in files.items() if p in sha]
print('hashed known',len(sha),'checking',len(items),flush=True)
ok=bad=0; badl=[]; hs={}
for p,(sh,off,size) in items:
    h=hs.get(sh)
    if h is None: h=hs[sh]=open('build/'+idx['shards'][sh],'rb')
    h.seek(off); b=h.read(size)
    if hashlib.sha256(b).hexdigest()==sha[p]: ok+=1
    else:
        bad+=1
        if len(badl)<6: badl.append((p,sh,off,size))
print('ok',ok,'bad',bad)
for x in badl: print(' BAD',x)
