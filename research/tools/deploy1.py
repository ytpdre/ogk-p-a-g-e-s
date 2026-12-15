#!/usr/bin/env python3
"""把 Pages 站点推送到 GitHub 仓库 ytpdre/ogk-p-a-g-e-s 并开启 Pages。"""
import os, json, base64, urllib.request, urllib.error

TOKEN = os.environ.get('GHT', '').strip()
OWNER, REPO = 'ytpdre', 'ogk-p-a-g-e-s'
PG = '/home/marvis/Marvis/User/4A699938408DE30464598B1E9C17BAC6/workspace/conv_0cf9428f0e6a473bb3f7378aa9869799/temp/build/pages'
API = 'https://api.github.com'


def api(path, method='GET', payload=None, raw=False, base=API):
    data = None
    headers = {'Authorization': 'Bearer ' + TOKEN, 'Accept': 'application/vnd.github+json', 'User-Agent': 'marvis'}
    if payload is not None:
        data = json.dumps(payload).encode()
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(base + path, data=data, method=method, headers=headers)
    try:
        r = urllib.request.urlopen(req, timeout=120)
        body = r.read()
        return r.status, (body if raw else (json.loads(body) if body else None))
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:300]


st, me = api('/user')
print('user', st, me.get('login') if isinstance(me, dict) else me)

st, repo = api('/repos/%s/%s' % (OWNER, REPO))
if st == 404:
    st, repo = api('/user/repos', 'POST', {'name': REPO, 'private': False,
                                           'description': 'ONGEKI WEB offline mirror (Unity WebGL, sharded assets via releases)'})
    print('create', st, repo.get('full_name') if isinstance(repo, dict) else repo)
else:
    print('repo exists', st, repo.get('full_name') if isinstance(repo, dict) else '')
