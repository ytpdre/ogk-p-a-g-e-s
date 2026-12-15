#!/usr/bin/env python3
"""生成 Pages 站点文件：复制入口文件并注入离线分片传输层。"""
import os, shutil, re, json

BASE = '/home/marvis/Marvis/User/4A699938408DE30464598B1E9C17BAC6/workspace/conv_0cf9428f0e6a473bb3f7378aa9869799/temp'
MIR = os.path.join(BASE, 'mirror')
PG = os.path.join(BASE, 'build/pages')
os.makedirs(PG, exist_ok=True)

for f in ('index.html', 'web.mjs', 'entry.mjs', 'player-assets.mjs'):
    shutil.copy2(os.path.join(MIR, f), os.path.join(PG, f))

pa = os.path.join(PG, 'player-assets.mjs')
s = open(pa, encoding='utf-8').read()

before = s
s = re.sub(r"location\.origin\s*!==\s*'https://ongeki-web\.nameless\.ac\.cn'\s*\|\|\s*", '', s)
s = re.sub(r"\|\|\s*base\s*!==\s*assetBase", '', s)
assert s != before, 'configureAssets 未命中'
print('origin/base 校验已解除')

OFFLINE = r"""

/* ===== 离线分片传输层（由镜像构建注入） ===== */
const __OGK = (() => {
  const CDN = 'https://github.com/ytpdre/ongeki/releases/download/v1/';
  const PROXIES = globalThis.__OGK_SRC__ || [
    'https://gh.jsdelivr.fyi/' + CDN,
    'https://github.fxxk.dedyn.io/' + CDN,
    'https://gh-proxy.com/' + CDN,
    CDN
  ];
  const orig = globalThis.fetch.bind(globalThis);
  const bad = new Map();
  function fail(base) { bad.set(base, (bad.get(base) || 0) + 1); }
  function score(base) { return bad.get(base) || 0; }
  const RE = /^(?:bundle|chart|clip|stage|sound|cards)\/|^Build\/(?:parts|player)\.?/;
  const IDX_SRC = globalThis.__OGK_IDX__ || [
    'https://cdn.jsdelivr.net/gh/ytpdre/ogk-p-a-g-e-s@main/asset-index.json',
    'https://raw.githubusercontent.com/ytpdre/ogk-p-a-g-e-s/main/asset-index.json',
    ''
  ];
  let indexPromise = null;
  function index() {
    if (indexPromise) return indexPromise;
    indexPromise = (async () => {
      for (const src of IDX_SRC) {
        for (let i = 0; i < 2; i++) {
          try {
            const u = new URL(src || 'asset-index.json', location.href);
            if (i) u.searchParams.set('r', String(Date.now()));
            const r = await orig(u.href, { cache: i ? 'reload' : 'default', credentials: 'omit' });
            if (r.ok) {
              const v = await r.json();
              if (v && v.files && v.shards) return v;
            }
          } catch (e) {}
          await new Promise(res => setTimeout(res, 300 * (i + 1)));
        }
      }
      indexPromise = null;
      return null;
    })();
    return indexPromise;
  }
  const BLOCK = 4 << 20;
  const blocks = new Map();
  let shardSizes = null;
  function totalOf(shard) {
    const i = shardSizes ? shardSizes.indexOf(shard) : -1;
    return i >= 0 ? shardSizes[i] : 0;
  }
  async function block(shard, bi, signal) {
    const key = shard + ':' + bi;
    const hit = blocks.get(key);
    if (hit) { blocks.delete(key); blocks.set(key, hit); return hit; }
    const total = totalOf(shard);
    const start = bi * BLOCK;
    const end = total ? Math.min(start + BLOCK, total) - 1 : start + BLOCK - 1;
    const want = end - start + 1;
    const p = (async () => {
      let lastErr;
      const order = PROXIES.slice().sort((a, b) => score(a) - score(b));
      for (const base of order) {
        for (let attempt = 0; attempt < 2; attempt++) {
          const ctl = new AbortController();
          const timer = setTimeout(() => ctl.abort(), 45000);
          const onAbort = () => ctl.abort();
          if (signal) signal.addEventListener('abort', onAbort, { once: true });
          try {
            const r = await orig(base + shard, {
              headers: { Range: 'bytes=' + start + '-' + end }, credentials: 'omit',
              redirect: 'follow', cache: 'default', signal: ctl.signal
            });
            if (r.status !== 206 && r.status !== 200) throw new Error('HTTP ' + r.status);
            const buf = await r.arrayBuffer();
            if (buf.byteLength !== want) throw new Error('分块长度不符 ' + buf.byteLength + '/' + want);
            return buf;
          } catch (e) {
            lastErr = e; fail(base);
          } finally {
            clearTimeout(timer);
            if (signal) signal.removeEventListener('abort', onAbort);
          }
        }
      }
      throw lastErr || new Error('分片读取失败');
    })();
    blocks.set(key, p);
    if (blocks.size > 64) blocks.delete(blocks.keys().next().value);
    p.catch(() => blocks.delete(key));
    return p;
  }
  async function slice(shard, start, end, signal) {
    const b0 = Math.floor(start / BLOCK), b1 = Math.floor(end / BLOCK);
    if (b0 === b1) {
      const buf = await block(shard, b0, signal);
      const base = b0 * BLOCK;
      return buf.slice(start - base, end - base + 1);
    }
    const parts = [];
    for (let bi = b0; bi <= b1; bi++) parts.push(await block(shard, bi, signal));
    const total = parts.reduce((n, b) => n + b.byteLength, 0);
    const out = new Uint8Array(total);
    let at = 0;
    for (const b of parts) { out.set(new Uint8Array(b), at); at += b.byteLength; }
    const base = b0 * BLOCK;
    return out.buffer.slice(start - base, end - base + 1);
  }
  globalThis.fetch = async function (input, init) {
    init = init || {};
    let url;
    try {
      url = typeof input === 'string' ? input : (input && input.url) || String(input);
    } catch (e) {
      return orig(input, init);
    }
    let path;
    try {
      const u = new URL(url, location.href);
      if (u.origin !== location.origin) return orig(input, init);
      const dir = (location.pathname || new URL(location.href).pathname).replace(/[^/]*$/, '');
      path = u.pathname.startsWith(dir) ? u.pathname.slice(dir.length) : u.pathname.replace(/^\/+/, '');
    } catch (e) {
      return orig(input, init);
    }
    if (!RE.test(path)) return orig(input, init);
    const idx = await index();
    if (!idx || !idx.files) return orig(input, init);
    if (!shardSizes) shardSizes = idx.sizes || null;
    let ent = idx.files[path];
    if (!ent) {
      const coded = path.match(/^(.*)-br-([a-f0-9]{24})$/);
      if (coded) ent = idx.files[coded[1]];
    }
    if (!ent) {
      try {
        const d = (location.pathname || new URL(location.href).pathname).replace(/[^/]*$/, '');
        const abs = new URL(url, location.href);
        if (d && d !== '/' && !abs.pathname.startsWith(d)) {
          return orig(abs.origin + d + path + abs.search, init);
        }
      } catch (e) {}
      return orig(input, init);
    }
    const shard = idx.shards[ent[0]], off = ent[1], size = ent[2];
    let hs = 0, he = size - 1, status = 200;
    const headers = new Headers({ 'content-type': 'application/octet-stream', 'accept-ranges': 'bytes' });
    const h = init.headers;
    const rh = h ? (typeof h.get === 'function' ? h.get('Range') : h.Range || h.range) : null;
    if (rh) {
      const m = /bytes=(\d+)-(\d*)/.exec(rh);
      if (m) {
        hs = Math.min(+m[1], size - 1);
        he = m[2] ? Math.min(+m[2], size - 1) : size - 1;
        status = 206;
        headers.set('content-range', 'bytes ' + hs + '-' + he + '/' + size);
      }
    }
    const buf = await slice(shard, off + hs, off + he, init.signal);
    headers.set('content-length', String(he - hs + 1));
    return new Response(buf, { status, headers });
  };
  return true;
})();
/* ===== 离线分片传输层结束 ===== */
"""

s = s.rstrip() + OFFLINE
open(pa, 'w', encoding='utf-8').write(s)
print('player-assets.mjs patched, bytes=%d' % len(s))

# index.html：增加本地镜像标识与 favicon
ih = os.path.join(PG, 'index.html')
h = open(ih, encoding='utf-8').read()
h = h.replace('src="/Build/parts/', 'src="./Build/parts/')
h = h.replace('href="/Build/parts/', 'href="./Build/parts/')
h = h.replace('url(/Build/parts/', 'url(./Build/parts/')
import glob, shutil as _sh
for _f in glob.glob(os.path.join(os.path.dirname(__file__), 'mirror/Build/parts/entry-*.webp')) + glob.glob(os.path.join(os.path.dirname(__file__), 'mirror/Build/parts/entry-*.png')):
    _dst = 'build/pages/Build/parts/' + os.path.basename(_f)
    os.makedirs(os.path.dirname(_dst), exist_ok=True)
    _sh.copy2(_f, _dst)
h = h.replace('"/Build/parts/', '"./Build/parts/')
h = h.replace('<meta name="referrer" content="strict-origin">',
              '<meta name="referrer" content="strict-origin">\n  <meta name="ogk-mirror" content="offline-shard">')
open(ih, 'w', encoding='utf-8').write(h)
print('index.html ok')

for f in ('web.mjs', 'entry.mjs'):
    print(f, os.path.getsize(os.path.join(PG, f)))
