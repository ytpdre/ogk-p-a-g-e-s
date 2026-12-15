import json, os, hashlib, urllib.request, brotli

BASE = '/home/marvis/Marvis/User/4A699938408DE30464598B1E9C17BAC6/workspace/conv_0cf9428f0e6a473bb3f7378aa9869799/temp'
os.chdir(BASE)
cat = json.load(open('probe/cat_dec.json'))
OSS = cat['assetBase']
UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'
REF = 'https://ongeki-web.nameless.ac.cn/'

meta = {}
for field in ('dataUrl', 'codeUrl'):
    for p in cat['build'][field]['parts']:
        meta[p[0]] = (p[1], p[2] if len(p) > 2 else None)
for field in ('codeUrl', 'dataUrl'):
    n = (cat.get('transport') or {}).get(field)
    if n:
        for p in n.get('parts') or []:
            meta[p[0]] = (p[1], p[2] if len(p) > 2 else None)
for g in ('boot', 'chapter', 'accountChapter', 'team', 'accountBattle'):
    for p in cat['packs'].get(g) or []:
        meta[p[0]] = (p[1], p[2])

fails = json.load(open('dl2_failed.json'))
ok = bad = 0
for path, err in fails:
    size, sha = meta.get(path, (None, None))
    try:
        req = urllib.request.Request(OSS + path, headers={'User-Agent': UA, 'Referer': REF})
        raw = urllib.request.urlopen(req, timeout=180).read()
        is_br = path.split('/')[-1].split('-')[1] == 'br'
        data = brotli.decompress(raw) if is_br else raw
        hs = hashlib.sha256(data).hexdigest()
        good = (size is None or len(data) == size) and (not sha or hs == sha)
        print(path, 'len', len(data), 'expect', size, 'sha_ok', hs == sha, 'good', good, flush=True)
        if good:
            dst = os.path.join('mirror', path)
            os.makedirs(os.path.dirname(dst), exist_ok=True)
            open(dst, 'wb').write(data)
            ok += 1
        else:
            bad += 1
    except Exception as e:
        print(path, 'ERR', e, flush=True)
        bad += 1
print('fixed', ok, 'bad', bad)
