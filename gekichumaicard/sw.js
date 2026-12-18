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
  if (u.pathname.endsWith('/sw.js') || u.pathname.endsWith('atomgit-map.json') || u.pathname.endsWith('atomgit-cdn.js')) return;

  e.respondWith(handle(req, req.url));
});

/* ---------- 与页面通信 ---------- */
self.addEventListener('message', e => {
  const d = e.data || {};
  const port = (e.ports && e.ports[0]) || e.source;
  const reply = msg => { try { port && port.postMessage(msg); } catch (err) {} };

  if (d.type === 'ogk-status') {
    Promise.all([loadMap(), probeAtom(true)]).then(([m]) => {
      reply({
        type: 'ogk-status',
        atom: atomOk,
        imgs: m ? Object.keys(m.img).length : 0,
        texts: m ? (m.text || []).length : 0,
        scope: SCOPE
      });
    });
  }

  if (d.type === 'ogk-purge') {
    Promise.all([caches.delete(MAP_CACHE), caches.delete(TXT_CACHE), caches.delete(BIN_CACHE)])
      .then(() => { mapPromise = null; lastProbe = 0; atomOk = true; reply({ type: 'ogk-purge', done: true }); });
  }
});
