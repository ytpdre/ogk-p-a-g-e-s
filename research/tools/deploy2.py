#!/usr/bin/env python3
"""用 dulwich 推送 Pages 站点内容并开启 GitHub Pages。"""
import os, json, shutil, urllib.request, urllib.error
from dulwich import porcelain
from dulwich.repo import Repo

TOKEN = os.environ['GHT']
OWNER, REPO = 'ytpdre', 'ogk-p-a-g-e-s'
BASE = '/home/marvis/Marvis/User/4A699938408DE30464598B1E9C17BAC6/workspace/conv_0cf9428f0e6a473bb3f7378aa9869799/temp'
PG = os.path.join(BASE, 'build/pages')
WORK = os.path.join(BASE, 'pagesrepo')

README = """# ONGEKI WEB 离线镜像

原站：https://ongeki-web.nameless.ac.cn/

- 入口与播放器胶水代码：`index.html`、`web.mjs`、`entry.mjs`、`player-assets.mjs`
- 资源索引：`asset-index.json`，字段 `shards` 为分片文件名，`files` 将资源路径映射到 `[分片序号, 偏移, 长度]`
- 全量资源（约 8.6 GB，13000 个文件）打包为 5 个分片，存放在 https://github.com/ytpdre/ongeki/releases/tag/v1
- `player-assets.mjs` 末尾注入了离线分片传输层：拦截同源资源请求，按索引向 Release 分片发起 Range 请求，优先使用 gh-proxy 加速站（gh.jsdelivr.fyi、github.fxxk.dedyn.io），失败回退直连 GitHub

## 说明

本仓库不保存原始资源文件，只保存索引与播放器启动所需的前端文件。
分片读取依赖代理站的 CORS 与 Range 支持；若更换代理站，修改 `player-assets.mjs` 中 `PROXIES` 数组即可。
"""

if os.path.isdir(WORK):
    shutil.rmtree(WORK)
os.makedirs(WORK)
for root, dirs, files in os.walk(PG):
    for f in files:
        src = os.path.join(root, f)
        rel = os.path.relpath(src, PG)
        dst = os.path.join(WORK, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(src, dst)
open(os.path.join(WORK, 'README.md'), 'w', encoding='utf-8').write(README)

repo = Repo.init(WORK)
porcelain.add(repo, paths=[p for p in os.listdir(WORK) if p != '.git'])
msg = b'feat: ONGEKI WEB offline mirror with sharded assets'
sha = porcelain.commit(repo, message=msg, author=b'marvis <marvis@local>', committer=b'marvis <marvis@local>')
print('commit', sha.decode())
url = 'https://%s@github.com/%s/%s.git' % (TOKEN, OWNER, REPO)
porcelain.push(repo, url, 'HEAD:refs/heads/main', force=True)
print('pushed main')

API = 'https://api.github.com'


def api(path, method='GET', payload=None):
    data = None
    headers = {'Authorization': 'Bearer ' + TOKEN, 'Accept': 'application/vnd.github+json', 'User-Agent': 'marvis'}
    if payload is not None:
        data = json.dumps(payload).encode()
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(API + path, data=data, method=method, headers=headers)
    try:
        r = urllib.request.urlopen(req, timeout=120)
        body = r.read()
        return r.status, (json.loads(body) if body else None)
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:300]


print('pages', api('/repos/%s/%s/pages' % (OWNER, REPO), 'POST',
                   {'source': {'branch': 'main', 'path': '/'}}))
print('pages now', api('/repos/%s/%s/pages' % (OWNER, REPO)))
