#!/usr/bin/env python3
"""校验镜像完整性、打包分片与索引、准备 Pages 目录。"""
import json, os, hashlib, shutil

BASE = '/home/marvis/Marvis/User/4A699938408DE30464598B1E9C17BAC6/workspace/conv_0cf9428f0e6a473bb3f7378aa9869799/temp'
OUT = os.path.join(BASE, 'build')
MIRROR = os.path.join(BASE, 'mirror')
SHARD_LIMIT = 1_900_000_000

cat = json.load(open(os.path.join(BASE, 'probe/cat_dec.json')))
versions = cat.get('objectVersions') or {}

expected = {}  # path -> size


def put(path, size):
    expected[path] = size


for name, desc in cat['groups'].items():
    if isinstance(desc, dict):
        pass
for g, v in cat['groups'].items():
    for name, desc in v.items():
        if isinstance(desc, list) and len(desc) == 2:
            put('bundle/' + name, desc[0])
for name, size in cat['bundles']['sizes'].items():
    put('bundle/' + name, size)
for k, v in cat['tracks'].items():
    put(k, v[0])
for field in ('dataUrl', 'codeUrl'):
    for p in cat['build'][field]['parts']:
        put(p[0], p[1])
for field in ('codeUrl', 'dataUrl'):
    n = (cat.get('transport') or {}).get(field)
    if n:
        for p in n.get('parts') or []:
            put(p[0], p[1])
for g in ('boot', 'chapter', 'accountChapter', 'team', 'accountBattle'):
    for p in cat['packs'].get(g) or []:
        put(p[0], p[1])
put(cat['options'][0], cat['options'][1])
put(cat['optionArt'][0], cat['optionArt'][1])
put('Build/parts/catalogue-fc26c38ef5941d35eeed2f28', 771255)
sizes = cat['sound']['sizes']
extra = set(cat['sound']['extraMusic'])
order = sorted([n for n in sizes if n not in extra]) + list(cat['sound']['extraMusic'])
for idx, name in enumerate(order):
    if name in ('MU3/MU3.cues.json', 'web_audio.json'):
        put('sound/' + name, sizes[name])
    else:
        put('clip/%d' % idx, sizes[name])

missing, wrong, total = [], [], 0
for path, size in expected.items():
    dst = os.path.join(MIRROR, path)
    if not os.path.exists(dst):
        missing.append(path)
        continue
    got = os.path.getsize(dst)
    if got != size:
        wrong.append((path, got, size))
    else:
        total += got
print('expected=%d missing=%d wrong=%d bytes=%.1f MB' % (len(expected), len(missing), len(wrong), total / 1e6))
for p in missing[:10]:
    print('  missing', p)
for p, g, s in wrong[:10]:
    print('  wrong', p, g, s)

# 额外文件（页面入口 / 图片）
extra_files = []
for rel in ('index.html', 'web.mjs', 'entry.mjs', 'player-assets.mjs', 'art/bell.png',
            'Build/player.loader.js', 'Build/player.framework.js',
            'Build/parts/entry-a64aa155e7bc9e24559d0077.png',
            'Build/parts/entry-bd5cf158e4913c9a8018d8db.webp'):
    p = os.path.join(MIRROR, rel)
    if not os.path.exists(p):
        print('  MISSING page file', rel)
    else:
        extra_files.append((rel, os.path.getsize(p)))

shutil.rmtree(OUT, ignore_errors=True)
os.makedirs(os.path.join(OUT, 'pages'), exist_ok=True)

# 打包分片（阿隆索引：path -> [shard, offset, length]）
paths = sorted(expected)
index = {}
shards = []
cur_size = 0
cur = None
cur_paths = 0


def open_new(n):
    global cur, cur_size, cur_paths
    if cur:
        cur.close()
    name = 'ogk-assets-%d.bin' % n
    cur = open(os.path.join(OUT, name), 'wb')
    shards.append(name)
    cur_size = 0
    cur_paths = 0


n = 1
open_new(n)
for path in paths:
    size = expected[path]
    if cur_paths and cur_size + size > SHARD_LIMIT:
        n += 1
        open_new(n)
    idx = len(shards) - 1
    with open(os.path.join(MIRROR, path), 'rb') as f:
        while True:
            b = f.read(1 << 22)
            if not b:
                break
            cur.write(b)
    index[path] = [idx, cur_size, size]
    base = os.path.basename(path)
    if base in versions:
        index[base + '-v-' + versions[base]] = index[path]
    cur_size += size
    cur_paths += 1
if cur:
    cur.close()

print('shards=%d %s' % (len(shards), [(s, round(os.path.getsize(os.path.join(OUT, s)) / 1e9, 2)) for s in shards]))
json.dump({'v': 1, 'shards': shards, 'files': index}, open(os.path.join(OUT, 'pages/asset-index.json'), 'w'), separators=(',', ':'))
print('index entries=%d size=%.2f MB' % (len(index), os.path.getsize(os.path.join(OUT, 'pages/asset-index.json')) / 1e6))

for rel, size in extra_files:
    if rel in ('web.mjs', 'entry.mjs', 'player-assets.mjs', 'index.html'):
        continue
    dst = os.path.join(OUT, 'pages', rel)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copy2(os.path.join(MIRROR, rel), dst)
print('pages staging files:')
for root, dirs, files in os.walk(os.path.join(OUT, 'pages')):
    for f in files:
        p = os.path.join(root, f)
        print('   ', os.path.relpath(p, os.path.join(OUT, 'pages')), os.path.getsize(p))
