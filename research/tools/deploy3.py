#!/usr/bin/env python3
"""用 Git Data API 提交 Pages 站点并开启 Pages。"""
import os, json, base64, urllib.request, urllib.error

TOKEN = os.environ['GHT']
OWNER, REPO = 'ytpdre', 'ogk-p-a-g-e-s'
BASE = '/home/marvis/Marvis/User/4A699938408DE30464598B1E9C17BAC6/workspace/conv_0cf9428f0e6a473bb3f7378aa9869799/temp'
PG = os.path.join(BASE, 'build/pages')
API = 'https://api.github.com/repos/%s/%s' % (OWNER, REPO)


def api(path, method='GET', payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    headers = {'Authorization': 'Bearer ' + TOKEN, 'Accept': 'application/vnd.github+json',
               'User-Agent': 'marvis'}
    if data:
        headers['Content-Type'] = 'application/json'
    req = urllib.request.Request(API + path, data=data, method=method, headers=headers)
    try:
        r = urllib.request.urlopen(req, timeout=180)
        body = r.read()
        return r.status, (json.loads(body) if body else None)
    except urllib.error.HTTPError as e:
        return e.code, e.read()[:400]


st, ref = api('/git/ref/heads/main')
print('ref', st)
parent = ref['object']['sha']
st, parent_commit = api('/git/commits/' + parent)
base_tree = parent_commit['tree']['sha']

entries = []
for root, dirs, files in os.walk(PG):
    for f in sorted(files):
        src = os.path.join(root, f)
        rel = os.path.relpath(src, PG).replace(os.sep, '/')
        st, blob = api('/git/blobs', 'POST', {'content': base64.b64encode(open(src, 'rb').read()).decode(),
                                              'encoding': 'base64'})
        if st not in (200, 201):
            print('blob fail', rel, st, blob)
            raise SystemExit(1)
        entries.append({'path': rel, 'mode': '100644', 'type': 'blob', 'sha': blob['sha']})
        print('blob', rel, st)

README = """# ONGEKI WEB 离线镜像

原站：https://ongeki-web.nameless.ac.cn/
镜像：https://ytpdre.github.io/ogk-p-a-g-e-s/

## 结构

- 前端入口与播放器胶水代码：`index.html`、`web.mjs`、`entry.mjs`、`player-assets.mjs`
- 入口图：`Build/parts/entry-*.webp|png`、`art/bell.png`
- 资源索引 `asset-index.json`：`shards` 为分片文件名，`sizes` 为分片字节数，`files` 把 13000 个资源路径映射为 `[分片序号, 偏移, 长度]`
- 全量资源约 8.6 GB，打包为 5 个分片，托管于 https://github.com/ytpdre/ongeki/releases/tag/v1
- Release 资产：`ogk-assets-1..5.bin`（5 个分片，合计 8.56 GB）、`ogk-pages-site.zip`（本仓库前端文件打包）、`SHA256SUMS-v1.txt`（分片与索引校验值）

## 运行原理

`player-assets.mjs` 末尾注入离线分片传输层：

1. 索引加载：优先 jsDelivr CDN，其次 raw.githubusercontent.com，最后同源 `asset-index.json`，失败重试并校验 `files/shards` 字段。
2. 请求拦截：同源且匹配 `bundle/ chart/ clip/ stage/ sound/ cards/ Build/parts Build/player` 的请求，按索引从 Release 分片读取；未命中索引时回退到带项目前缀的同源静态文件。
3. 分片读取：按 4 MB 块请求并做内存块缓存，多个小资源落在同一块时只发一次请求；代理顺序 gh.jsdelivr.fyi → github.fxxk.dedyn.io → gh-proxy.com → 直连 GitHub，单次 45 s 超时、失败按代理健康度降权。
4. Range 透传：支持 Unity 侧的分段读取，返回 206 与 `content-range`。

## 更新方式

替换 Release 分片后，只需同步更新 `asset-index.json`；更换代理站修改 `player-assets.mjs` 中的 `PROXIES`，更换索引来源修改 `IDX_SRC`，并在 jsDelivr 上执行 purge。
"""
st, blob = api('/git/blobs', 'POST', {'content': base64.b64encode(README.encode()).decode(), 'encoding': 'base64'})
entries.append({'path': 'README.md', 'mode': '100644', 'type': 'blob', 'sha': blob['sha']})

st, tree = api('/git/trees', 'POST', {'base_tree': base_tree, 'tree': entries})
print('tree', st, tree.get('sha') if isinstance(tree, dict) else tree)
st, commit = api('/git/commits', 'POST', {'message': 'feat: ONGEKI WEB offline mirror (sharded assets via releases)',
                                          'tree': tree['sha'], 'parents': [parent]})
print('commit', st, commit.get('sha') if isinstance(commit, dict) else commit)
st, upd = api('/git/refs/heads/main', 'PATCH', {'sha': commit['sha'], 'force': True})
print('ref update', st, upd.get('object', {}).get('sha') if isinstance(upd, dict) else upd)

st, pages = api('/pages', 'POST', {'source': {'branch': 'main', 'path': '/'}})
print('pages create', st, pages if st not in (200, 201) else pages.get('html_url'))
st, pages = api('/pages')
print('pages state', st, pages.get('status'), pages.get('html_url') if isinstance(pages, dict) else pages)
