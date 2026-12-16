/* gekichumaicard 镜像加速 Service Worker
 * 拦截 /ogk-p-a-g-e-s/gekichumaicard/ 下的资源请求，转发到选定镜像的 raw URL。
 * 镜像失败自动回退直连（network first，镜像优先）。
 */
const SCOPE = '/ogk-p-a-g-e-s/gekichumaicard/';
const RAW_BASE = 'https://raw.githubusercontent.com/ytpdre/ogk-p-a-g-e-s/main/gekichumaicard/';

// 镜像前缀列表（按顺序尝试）；空表示直连
const MIRRORS = [
  'https://gh.jsdelivr.fyi/',
  'https://github.fxxk.dedyn.io/',
  'https://gh-proxy.net/',
  'https://v6.gh-proxy.com/',
  ''
];

async function fetchWithFallback(url) {
  // 先读线路偏好（1/2/3/4=镜像, 0=直连）。默认按 MIRRORS 顺序全试。
  let pref = 'all';
  try { pref = await caches.open('gk-cfg').then(async c => {
    const r = await c.match('pref'); return r ? await r.text() : 'all';
  }); } catch (e) {}

  let order;
  if (pref === 'direct') order = [''];
  else if (/^[0-4]$/.test(pref)) order = [MIRRORS[parseInt(pref,10)], ''];
  else order = MIRRORS; // 全部依次尝试，最后直连

  for (const mp of order) {
    const target = mp ? (mp + RAW_BASE + url.replace(SCOPE,'')) : (SCOPE + url.replace(SCOPE,''));
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 20000);
      const resp = await fetch(target, { signal: ctl.signal, credentials: 'omit' });
      clearTimeout(t);
      if (resp && resp.status >= 200 && resp.status < 400) {
        // 镜像返回 text/plain，需要按扩展名恢复正确 MIME
        const ct = correctContentType(url);
        const buf = await resp.arrayBuffer();
        return new Response(buf, { status: 200, headers: {
          'Content-Type': ct,
          'Cache-Control': 'public, max-age=86400',
          'Access-Control-Allow-Origin': '*'
        }});
      }
    } catch (e) { /* 下一条线路 */ }
  }
  return fetch(url); // 终极兜底
}

function correctContentType(url) {
  const u = url.split('?')[0].toLowerCase();
  if (u.endsWith('.html')) return 'text/html; charset=utf-8';
  if (u.endsWith('.css'))  return 'text/css; charset=utf-8';
  if (u.endsWith('.js') || u.endsWith('.mjs')) return 'application/javascript; charset=utf-8';
  if (u.endsWith('.json')) return 'application/json; charset=utf-8';
  if (u.endsWith('.webp')) return 'image/webp';
  if (u.endsWith('.png'))  return 'image/png';
  if (u.endsWith('.jpg') || u.endsWith('.jpeg')) return 'image/jpeg';
  if (u.endsWith('.ttf'))  return 'font/ttf';
  if (u.endsWith('.woff')) return 'font/woff';
  if (u.endsWith('.woff2'))return 'font/woff2';
  if (u.endsWith('.svg'))  return 'image/svg+xml';
  return 'application/octet-stream';
}

self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(self.clients.claim()); });

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin) return;            // 只拦同源
  if (!u.pathname.startsWith(SCOPE)) return;           // 只拦本站路径
  if (u.pathname.endsWith('/sw.js') || u.pathname.endsWith('accelerate.html')) return;
  if (e.request.method !== 'GET') return;
  e.respondWith(fetchWithFallback(e.request.url));
});
