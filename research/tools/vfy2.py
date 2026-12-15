import json, hashlib, urllib.request
idx=json.load(open('build/pages/asset-index.json'))
cat=json.load(open('probe/cat_dec.json'))
tr=cat['tracks']; sizes=cat['sound']['sizes']
order=sorted([n for n in sizes if n not in set(cat['sound']['extraMusic'])])+list(cat['sound']['extraMusic'])
def get(path,size,hash_expect):
    sh,off,ln=idx['files'][path]
    P='https://github.com/ytpdre/ongeki/releases/download/v1/%s'%idx['shards'][sh]
    for proxy in ('https://gh.jsdelivr.fyi/','https://github.fxxk.dedyn.io/'):
        req=urllib.request.Request(proxy+P,headers={'Range':'bytes=%d-%d'%(off,off+ln-1),'User-Agent':'Mozilla/5.0','Origin':'https://ytpdre.github.io'})
        r=urllib.request.urlopen(req,timeout=90); b=r.read()
        h=hashlib.sha256(b).hexdigest()
        print(' ',path,'via',proxy[:28],r.status,len(b),'hash_ok',h==hash_expect,'cors',r.headers.get('access-control-allow-origin'),flush=True)
for p in ('chart/music0001/0001_00.ogkr','bundle/co_body_fa','stage/st_0006'):
    get(p,tr[p][0],tr[p][1])
get('clip/7',sizes[order[7]],cat['clipHashes'][7])
