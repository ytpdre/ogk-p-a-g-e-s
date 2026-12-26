/* =========================================================
 *  OGK · AtomGit 主源 Service Worker
 * ---------------------------------------------------------
 *  目标：GitHub Pages 前端 + AtomGit 主源（双管齐下）
 *
 *  链路分工：
 *    HTML 入口        → 同源（保证改造即时生效，不受镜像同步延迟影响）
 *    图片/字体/样式/JS → AtomGit Contents API（同源合成 200 响应）
 *    GB 级资源分片     → AtomGit Releases（经油猴桥接补 Range/CORS）
 *    任一环节失败      → 自动回落到原有 GitHub 镜像链与同源
 *
 *  为什么图片不走 blob 302 直链：
 *    raw.atomgit.com/blob 直链无 ACAO，302 之后浏览器把图片判定为
 *    跨源资源，canvas 会被污染，"保存卡面为图片"会抛 SecurityError。
 *    因此图片改为 Contents API 取回后由 SW 合成同源响应，像素可读。
 * ========================================================= */

const SCOPE = new URL('./', self.location.href).href;        // .../gekichumaicard/
const SCOPE_PATH = new URL(SCOPE).pathname;                 // /xxx/gekichumaicard/
const ROOT = SCOPE;

const MAP_URL = ROOT + 'atomgit-map.json';
const MAP_CACHE = 'ogk-atomgit-map-v1';
const TXT_CACHE = 'ogk-atomgit-text-v1';
const BIN_CACHE = 'ogk-atomgit-bin-v1';

const ATOM = {
  repo: 'aztcd/Music-game-collection',
  ref: 'main',
  raw: 'https://raw.atomgit.com/aztcd/Music-game-collection/blobs/',
  api: 'https://api.atomgit.com/api/v5/repos/aztcd/Music-game-collection/contents/',
  prefix: 'arcade/sega/gekichumai/ongeki/ogk-p-a-g-e-s/gekichumaicard/'
};

/* ---------- GitHub Releases 分片源（第一优先加速通道） ----------
 * 图片/字体/数据由 GitHub Actions 在工作流内打包成 geki-assets-*.bin 并挂到
 * Release geki-v1，SW 按 geki-index.json 的偏移做 Range 读取：
 *   命中块 → 内存 LRU；镜像站按健康度排序，失败自动换站并回落 Contents API。
 * 相比逐文件 Contents API（一次请求一个文件、base64 解包），
 * 分片 + 4MB 块读取把同屏几十张卡面的请求数压到个位数。
 * ---------------------------------------------------------- */
const REL = {
  repo: 'ytpdre/ogk-p-a-g-e-s',
  tag: 'geki-v1',
  base: 'https://github.com/ytpdre/ogk-p-a-g-e-s/releases/download/geki-v1/',
  mirrors: [
    'https://cdn.gh-proxy.com/',
    'https://gh.monlor.com/',
    'https://gh-proxy.org/',
    'https://gh.jsdelivr.fyi/',
    'https://v6.gh-proxy.com/',
    'https://gh.acmsz.top/',
    'https://github.fxxk.dedyn.io/',
    'https://gh-proxy.com/'
  ],
  block: 4 << 20,
  minFiles: 8000
};
const GIDX_CACHE = 'ogk-geki-index-v1';
const REL_LRU = 24;
const relBlocks = new Map();
const relBad = new Map();

function relGood(base) {
  const o = relBad.get(base);
  if (o) relBad.set(base, { n: Math.max(0, o.n - 1), t: Date.now() });
}
function relFail(base) {
  const o = relBad.get(base) || { n: 0, t: 0 };
  relBad.set(base, { n: o.n + 1, t: Date.now() });
}
function relScore(base) {
  const o = relBad.get(base);
  if (!o) return 0;
  return Date.now() - o.t > 90000 ? Math.max(0, o.n - 2) : o.n;
}

let relIdxPromise = null;
function loadRelIndex() {
  if (relIdxPromise) return relIdxPromise;
  relIdxPromise = (async () => {
    try {
      const c = await caches.open(GIDX_CACHE);
      const hit = await c.match('geki-index');
      if (hit) {
        const j = await hit.json();
        if (j && j.files && Object.keys(j.files).length >= REL.minFiles) return j;
      }
    } catch (e) {}
    const srcs = [
      ROOT + 'geki-index.json',
      'https://cdn.jsdelivr.net/gh/' + REL.repo + '@main/gekichumaicard/geki-index.json',
      'https://raw.githubusercontent.com/' + REL.repo + '/main/gekichumaicard/geki-index.json'
    ];
    for (let s = 0; s < srcs.length; s++) {
      for (let i = 0; i < 2; i++) {
        try {
          const u = new URL(srcs[s]);
          if (i) u.searchParams.set('r', String(Date.now()));
          const r = await fetch(u.href, { cache: i ? 'reload' : 'default', credentials: 'omit' });
          if (!r.ok) continue;
          const j = await r.json();
          if (j && j.files && Object.keys(j.files).length >= REL.minFiles) {
            try {
              const c = await caches.open(GIDX_CACHE);
              c.put('geki-index', new Response(JSON.stringify(j), { headers: { 'Content-Type': 'application/json' } }));
            } catch (e) {}
            return j;
          }
        } catch (e) {}
      }
    }
    relIdxPromise = null;
    return null;
  })();
  return relIdxPromise;
}

async function relBlock(shard, bi, total, signal) {
  const key = shard + ':' + bi;
  const hit = relBlocks.get(key);
  if (hit) { relBlocks.delete(key); relBlocks.set(key, hit); return hit; }
  const start = bi * REL.block;
  const end = total ? Math.min(start + REL.block, total) - 1 : start + REL.block - 1;
  const want = end - start + 1;
  const bases = REL.mirrors.map(m => m + REL.base).concat([REL.base])
    .sort((a, b) => relScore(a) - relScore(b));
  const p = (async () => {
    let lastErr;
    for (const base of bases) {
      for (let i = 0; i < 2; i++) {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 45000);
        const onAbort = () => ctl.abort();
        if (signal) signal.addEventListener('abort', onAbort, { once: true });
        try {
          const r = await fetch(base + shard, {
            headers: { Range: 'bytes=' + start + '-' + end },
            credentials: 'omit', redirect: 'follow', cache: 'default', signal: ctl.signal
          });
          if (r.status !== 206 && r.status !== 200) throw new Error('HTTP ' + r.status);
          const buf = await r.arrayBuffer();
          if (buf.byteLength !== want) throw new Error('分块长度不符 ' + buf.byteLength + '/' + want);
          relGood(base);
          return buf;
        } catch (e) {
          relFail(base);
          lastErr = e;
        } finally {
          clearTimeout(timer);
          if (signal) signal.removeEventListener('abort', onAbort);
        }
      }
    }
    throw lastErr || new Error('分片读取失败');
  })();
  relBlocks.set(key, p);
  if (relBlocks.size > REL_LRU) relBlocks.delete(relBlocks.keys().next().value);
  p.catch(() => relBlocks.delete(key));
  return p;
}

async function relSlice(shard, start, end, total, signal) {
  const b0 = Math.floor(start / REL.block), b1 = Math.floor(end / REL.block);
  const parts = [];
  for (let bi = b0; bi <= b1; bi++) parts.push(await relBlock(shard, bi, total, signal));
  if (parts.length === 1) {
    const base = b0 * REL.block;
    return parts[0].slice(start - base, end - base + 1);
  }
  const joined = new Uint8Array(parts.reduce((n, b) => n + b.byteLength, 0));
  let at = 0;
  for (const b of parts) { joined.set(new Uint8Array(b), at); at += b.byteLength; }
  const base = b0 * REL.block;
  return joined.buffer.slice(start - base, end - base + 1);
}

/* 从 Release 分片取资源；未收录返回 null（交给下层通道） */
async function fromRelease(rel, req) {
  const idx = await loadRelIndex();
  if (!idx || !idx.files) return null;
  const ent = idx.files[rel];
  if (!ent) return null;
  const shard = idx.shards[ent[0]], off = ent[1], size = ent[2];
  const total = idx.sizes ? (idx.sizes[ent[0]] || 0) : 0;
  let hs = 0, he = size - 1, status = 200;
  const rh = req.headers.get('Range');
  if (rh) {
    const m = /bytes=(\d+)-(\d*)/.exec(rh);
    if (m) {
      hs = Math.min(+m[1], size - 1);
      he = m[2] ? Math.min(+m[2], size - 1) : size - 1;
      status = 206;
    }
  }
  const buf = await relSlice(shard, off + hs, off + he, total, req.signal);
  const headers = new Headers({
    'Content-Type': mimeOf(rel),
    'Content-Length': String(he - hs + 1),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=604800',
    'X-OGK-Source': 'gh-release'
  });
  if (status === 206) headers.set('Content-Range', 'bytes ' + hs + '-' + he + '/' + size);
  return new Response(buf, { status, headers });
}

/* ---------- 旧链路兜底（保留原有 github 镜像语义） ---------- */
const RAW_BASE = 'https://raw.githubusercontent.com/ytpdre/ogk-p-a-g-e-s/main/gekichumaicard/';
const MIRRORS = [
  'https://gh.jsdelivr.fyi/https://raw.githubusercontent.com/ytpdre/ogk-p-a-g-e-s/main/gekichumaicard/',
  'https://github.fxxk.dedyn.io/https://raw.githubusercontent.com/ytpdre/ogk-p-a-g-e-s/main/gekichumaicard/',
  'https://gh-proxy.net/https://raw.githubusercontent.com/ytpdre/ogk-p-a-g-e-s/main/gekichumaicard/',
  'https://v6.gh-proxy.com/https://raw.githubusercontent.com/ytpdre/ogk-p-a-g-e-s/main/gekichumaicard/',
  RAW_BASE
];

/* ---------- 诊断缓冲（可在 SW 控制台 __OGK_DIAG 查看） ---------- */
const __OGK_DIAG = [];
self.__OGK_DIAG = __OGK_DIAG;
function diag() {
  try {
    __OGK_DIAG.push([Date.now(), ...Array.prototype.map.call(arguments, String)].join(' '));
    if (__OGK_DIAG.length > 200) __OGK_DIAG.shift();
  } catch (e) {}
}

/* ---------- 并发闸门：Contents API 同时最多 6 个 ---------- */
const MAX_INFLIGHT = 6;
let inflight = 0;
const waiters = [];
function acquire() {
  if (inflight < MAX_INFLIGHT) { inflight++; return Promise.resolve(); }
  return new Promise(res => waiters.push(res));
}
function release() {
  const next = waiters.shift();
  if (next) next(); else inflight--;
}

/* ---------- MIME ---------- */
const MIME = {
  html: 'text/html; charset=utf-8', htm: 'text/html; charset=utf-8',
  css: 'text/css; charset=utf-8', js: 'application/javascript; charset=utf-8',
  mjs: 'application/javascript; charset=utf-8', json: 'application/json; charset=utf-8',
  svg: 'image/svg+xml', txt: 'text/plain; charset=utf-8', md: 'text/markdown; charset=utf-8',
  xml: 'application/xml; charset=utf-8', webmanifest: 'application/manifest+json',
  ttf: 'font/ttf', otf: 'font/otf', woff: 'font/woff', woff2: 'font/woff2',
  webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  gif: 'image/gif', ico: 'image/x-icon', avif: 'image/avif', bmp: 'image/bmp',
  mp3: 'audio/mpeg', ogg: 'audio/ogg', wav: 'audio/wav', wasm: 'application/wasm',
  bin: 'application/octet-stream'
};
function mimeOf(p) {
  const e = (p.split('.').pop() || '').toLowerCase();
  return MIME[e] || 'application/octet-stream';
}
const BIN_EXT = /\.(webp|png|jpe?g|gif|ico|avif|bmp|ttf|otf|woff2?|mp3|ogg|wav|wasm)$/i;

/* ---------- 映射表 ---------- */
let mapPromise = null;
async function loadMap() {
  if (mapPromise) return mapPromise;
  mapPromise = (async () => {
    try {
      const c = await caches.open(MAP_CACHE);
      const hit = await c.match(MAP_URL);
      if (hit) {
        const j = await hit.json();
        if (j && j.img) return j;
      }
    } catch (e) {}
    for (let i = 0; i < 3; i++) {
      try {
        const r = await fetch(MAP_URL, { cache: 'no-store' });
        if (r.ok) {
          const j = await r.json();
          if (j && j.img) {
            try { const c = await caches.open(MAP_CACHE); c.put(MAP_URL, new Response(JSON.stringify(j), { headers: { 'Content-Type': 'application/json' } })); } catch (e) {}
            return j;
          }
        }
      } catch (e) {}
      await new Promise(r => setTimeout(r, 400 * (i + 1)));
    }
    mapPromise = null;
    return null;
  })();
  return mapPromise;
}

/* ---------- AtomGit 健康探测（单飞 + 短负缓存） ---------- */
let atomOk = true;
let lastProbe = 0;
let probing = null;
const PROBE_REL = 'index.html';

async function probeAtom(force) {
  const now = Date.now();
  if (!force && now - lastProbe < 60000) return atomOk;
  if (probing) return probing;
  probing = doProbe(now, force).finally(() => { probing = null; });
  return probing;
}

async function doProbe(now, force) {
  lastProbe = now;
  try {
    const c = await caches.open(MAP_CACHE);
    const saved = await c.match('atom-health');
    if (saved) {
      const j = await saved.json();
      if (!force && j && j.ok === false && now - j.t < 15000) { atomOk = false; return atomOk; }
      if (!force && j && j.ok === true && now - j.t < 600000) { atomOk = true; return atomOk; }
    }
  } catch (e) {}
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(ATOM.api + ATOM.prefix + PROBE_REL + '?ref=main', {
      headers: { Accept: 'application/json' }, credentials: 'omit', signal: ctl.signal
    });
    clearTimeout(t);
    atomOk = r.ok;
    diag('PROBE', atomOk ? 'ok' : 'bad-' + r.status);
  } catch (e) {
    atomOk = false;
    diag('PROBE', 'err', e && (e.name + ':' + e.message));
  }
  try {
    const c = await caches.open(MAP_CACHE);
    c.put('atom-health', new Response(JSON.stringify({ ok: atomOk, t: now }), { headers: { 'Content-Type': 'application/json' } }));
  } catch (e) {}
  return atomOk;
}

/* ---------- base64 → Uint8Array ---------- */
function b64ToBytes(b64) {
  const bin = atob(b64.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/* ---------- Contents API 取资源并合成同源响应 ---------- */
async function fromContentsApi(rel, req) {
  const cacheName = BIN_EXT.test(rel) ? BIN_CACHE : TXT_CACHE;
  const key = ROOT + rel;
  let cache = null;
  try {
    cache = await caches.open(cacheName);
    const hit = await cache.match(key);
    if (hit) return withSource(hit.clone(), 'atomgit-cache');
  } catch (e) {}

  await acquire();
  let resp;
  try {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 30000);
    resp = await fetch(ATOM.api + ATOM.prefix + rel + '?ref=' + ATOM.ref, {
      headers: { Accept: 'application/json' }, credentials: 'omit', signal: ctl.signal
    });
    clearTimeout(timer);
  } catch (e) {
    release();
    diag('API-ERR', rel, e && (e.name + ':' + e.message));
    throw e;
  }
  release();

  if (!resp.ok) { diag('API-HTTP', rel, resp.status); if (resp.status >= 500 || resp.status === 429) atomOk = false; return null; }
  atomOk = true;

  let j;
  try { j = await resp.json(); } catch (e) { diag('API-JSON', rel); return null; }
  if (!j || j.encoding !== 'base64' || typeof j.content !== 'string') {
    // 目录或子模块
    return null;
  }

  const bytes = b64ToBytes(j.content);
  const out = new Response(bytes, {
    status: 200,
    headers: {
      'Content-Type': mimeOf(rel),
      'Content-Length': String(bytes.length),
      'Cache-Control': 'public, max-age=172800',
      'X-OGK-Source': 'atomgit-contents'
    }
  });
  try { if (cache) cache.put(key, out.clone()); } catch (e) {}
  return out;
}

function withSource(resp, tag) {
  try {
    const h = new Headers(resp.headers);
    h.set('X-OGK-Source', tag);
    return new Response(resp.body, { status: resp.status, statusText: resp.statusText, headers: h });
  } catch (e) { return resp; }
}

/* ---------- 旧链路兜底 ---------- */
async function legacyFetch(url) {
  const rel = url.replace(ROOT, '');
  for (const base of MIRRORS) {
    try {
      const r = await fetch(base + rel, { cache: 'force-cache' });
      if (r.ok) {
        const buf = await r.arrayBuffer();
        return new Response(buf, {
          status: 200,
          headers: {
            'Content-Type': mimeOf(rel),
            'Cache-Control': 'public, max-age=86400',
            'X-OGK-Source': 'gh-mirror'
          }
        });
      }
    } catch (e) {}
  }
  try {
    return await fetch(url);
  } catch (e) {
    return new Response('resource unavailable', { status: 504, headers: { 'Content-Type': 'text/plain' } });
  }
}

/* ---------- 主处理 ---------- */
async function handle(req, url) {
  const rel = url.replace(ROOT, '').split('?')[0];
  if (!rel) return fetch(req);

  // 第一优先：GitHub Releases 分片（镜像按健康度排序 + 逐站回退）
  try {
    const rr = await fromRelease(rel, req);
    if (rr) { diag('R-OK', rel); return rr; }
  } catch (e) {
    diag('R-ERR', rel, e && (e.name + ':' + e.message));
  }

  const map = await loadMap();
  if (!map) return legacyFetch(url);

  const known = Object.prototype.hasOwnProperty.call(map.img, rel) ||
                (map.text && map.text.indexOf(rel) >= 0);

  // AtomGit 主源
  if (known) {
    try {
      const r = await fromContentsApi(rel, req);
      if (r) { diag('A-OK', rel); return r; }
    } catch (e) { diag('A-ERR', rel); }
  }

  // 未收录或取回失败 → 旧链路
  diag('FALLBACK', rel);
  return legacyFetch(url);
}

/* ---------- 生命周期 ---------- */
self.addEventListener('install', e => { self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let u;
  try { u = new URL(req.url); } catch (err) { return; }
  if (u.origin !== self.location.origin) return;
  if (!u.pathname.startsWith(SCOPE_PATH)) return;

  // HTML 入口、SW 自身、映射表、接入脚本留在同源
  if (/\.html?$/i.test(u.pathname)) return;
  if (u.pathname.endsWith('/sw.js') || u.pathname.endsWith('atomgit-map.json') || u.pathname.endsWith('atomgit-cdn.js') || u.pathname.endsWith('geki-index.json')) return;

  e.respondWith(handle(req, req.url));
});

/* ---------- 与页面通信 ---------- */
self.addEventListener('message', e => {
  const d = e.data || {};
  const port = (e.ports && e.ports[0]) || e.source;
  const reply = msg => { try { port && port.postMessage(msg); } catch (err) {} };

  if (d.type === 'ogk-status') {
    Promise.all([loadMap(), probeAtom(true), loadRelIndex()]).then(([m, , relIdx]) => {
      reply({
        type: 'ogk-status',
        atom: atomOk,
        imgs: m ? Object.keys(m.img).length : 0,
        texts: m ? (m.text || []).length : 0,
        rel: relIdx ? Object.keys(relIdx.files).length : 0,
        relTag: REL.tag,
        blocks: relBlocks.size,
        scope: SCOPE
      });
    });
  }

  if (d.type === 'ogk-purge') {
    Promise.all([caches.delete(MAP_CACHE), caches.delete(TXT_CACHE), caches.delete(BIN_CACHE), caches.delete(GIDX_CACHE)])
      .then(() => { mapPromise = null; relIdxPromise = null; relBlocks.clear(); lastProbe = 0; atomOk = true; reply({ type: 'ogk-purge', done: true }); });
  }
});
