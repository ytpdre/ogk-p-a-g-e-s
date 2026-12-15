import json, hashlib, urllib.request
idx=json.load(open('build/pages/asset-index.json'))
cat=json.load(open('probe/cat_dec.json'))
tr=cat['tracks']
for path in ['chart/music0001/0001_00.ogkr','bundle/co_body_fa','stage/st_0006']:
    sh,off,size=idx['files'][path]; t=tr[path]
    print(path,'shard',sh,'off',off,'size',size,'declared',t[0],flush=True)
    P='https://github.com/ytpdre/ongeki/releases/download/v1/%s' % idx['shards'][sh-1]
    for proxy in ['https://gh.jsdelivr.fyi/','https://github.fxxk.dedyn.io/']:
        req=urllib.request.Request(proxy+P, headers={'Range':'bytes=%d-%d'%(off,off+size-1),'User-Agent':'Mozilla/5.0','Origin':'https://ytpdre.github.io'})
        try:
            r=urllib.request.urlopen(req,timeout=90); b=r.read(); h=hashlib.sha256(b).hexdigest()
            print(' ',proxy,r.status,len(b),h[:16],'match',h==t[1],'cors',r.headers.get('access-control-allow-origin'),flush=True)
        except Exception as e:
            print(' ',proxy,'ERR',e,flush=True)
