#!/usr/bin/env python3
"""上传分片到 ytpdre/ongeki 的 v1 Release。token 从环境变量 GHT 读取。"""
import os, sys, json, time, threading, urllib.request

TOKEN = os.environ.get('GHT', '').strip()
REPO = 'ytpdre/ongeki'
RELEASE_ID = 483234940
BASE = '/home/marvis/Marvis/User/4A699938408DE30464598B1E9C17BAC6/workspace/conv_0cf9428f0e6a473bb3f7378aa9869799/temp'
OUT = os.path.join(BASE, 'build')


def existing():
    url = 'https://api.github.com/repos/%s/releases/%d/assets?per_page=100' % (REPO, RELEASE_ID)
    req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + TOKEN, 'Accept': 'application/vnd.github+json'})
    return {a['name']: a['size'] for a in json.load(urllib.request.urlopen(req, timeout=60))}


def upload(name):
    path = os.path.join(OUT, name)
    size = os.path.getsize(path)
    url = 'https://uploads.github.com/repos/%s/releases/%d/assets?name=%s' % (REPO, RELEASE_ID, name)
    data = open(path, 'rb')
    req = urllib.request.Request(url, data=data, method='POST', headers={
        'Authorization': 'Bearer ' + TOKEN,
        'Content-Type': 'application/octet-stream',
        'Content-Length': str(size),
        'Accept': 'application/vnd.github+json',
        'User-Agent': 'marvis-mirror',
    })
    t0 = time.time()
    try:
        resp = urllib.request.urlopen(req, timeout=7200)
        body = json.load(resp)
        print('OK %s %d bytes %.1fs %.1f MB/s id=%s' % (name, size, time.time() - t0, size / 1e6 / max(time.time() - t0, 1), body.get('id')), flush=True)
    except Exception as e:
        detail = ''
        try:
            detail = e.read().decode()[:300]
        except Exception:
            pass
        print('FAIL %s %s %s' % (name, e, detail), flush=True)


have = existing()
print('existing assets:', have, flush=True)
todo = [n for n in ('ogk-assets-1.bin', 'ogk-assets-2.bin', 'ogk-assets-3.bin', 'ogk-assets-4.bin', 'ogk-assets-5.bin')
        if have.get(n) != os.path.getsize(os.path.join(OUT, n))]
print('todo:', todo, flush=True)
threads = [threading.Thread(target=upload, args=(n,)) for n in todo]
for t in threads:
    t.start()
for t in threads:
    t.join()
print('ALL DONE', flush=True)
