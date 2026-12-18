/* ============================================================
 * atomgit-cdn.js · AtomGit 主链 CDN 接入层
 * ------------------------------------------------------------
 * 分两件事：
 *  A. 卡面站点（/gekichumaicard/*）
 *     注册 Service Worker，图片/字体/样式/脚本统一由 Contents API
 *     取回后合成同源 200 响应（这样 canvas 不会被污染，导出可用）。
 *  B. Unity 游戏页（/index.html）
 *     在 player-assets.mjs 模块求值前注入 __OGK_IDX__ / __OGK_SRC__，
 *     让索引与 GB 级分片优先从 AtomGit 取；并在装了油猴桥接时
 *     把 AtomGit Releases 的 Range 读取交给特权通道。
 *
 * 必须作为同步 classic script 放在模块脚本之前。
 * 关闭：URL 带 ?atom=off 或 localStorage.atomp='off'
 * ============================================================ */
(function () {
  'use strict';

  var REPO = 'aztcd/Music-game-collection';                 // 静态站本体
  var PREFIX = 'arcade/sega/gekichumai/ongeki/ogk-p-a-g-e-s/';
  var API = 'https://api.atomgit.com/api/v5/repos/' + REPO + '/contents/';
  var BLOB = 'https://raw.atomgit.com/' + REPO + '/blobs/';
  var SHARD_REPO = 'https://atomgit.com/aztcd/fallout-nyc-debug/releases/download/ogk-v1/';

  var qs = new URLSearchParams(location.search);
  var off = qs.get('atom') === 'off' || (function () { try { return localStorage.getItem('atomp') === 'off'; } catch (e) { return false; } })();

  var state = { on: !off, idx: false, shard: false, sw: false, bridge: false };

  // 油猴桥接可能晚于本脚本注入（@run-at 决定），这里做一次实时探测 + 延迟补挂
  function bridgeUp() { return !!(window.ATOMGIT_BRIDGE && typeof window.ATOMGIT_BRIDGE.fetchRange === 'function'); }
  state.bridge = bridgeUp();
  var origFetch = globalThis.fetch;

  /* ---------- 1) Contents API 解 base64，供索引使用 ---------- */
  function b64ToUtf8(b64) {
    var bin = atob((b64 || '').replace(/\s+/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder('utf-8').decode(bytes);
  }

  function isIndexUrl(u) {
    return typeof u === 'string' && u.indexOf(API) === 0 && u.indexOf('asset-index.json') > -1;
  }

  // 油猴桥接的 Range 读取（特权通道，绕过 CORS 与预检）
  function bridgeRange(url, start, end, want) {
    var b = window.ATOMGIT_BRIDGE;
    if (!b) return Promise.reject(new Error('no bridge'));
    if (typeof b.fetchRange === 'function') return Promise.resolve(b.fetchRange(url, start, end)).then(function (buf) {
      if (!buf) throw new Error('bridge 空响应');
      var ab = buf instanceof ArrayBuffer ? buf : (buf.buffer ? buf.buffer : buf);
      if (want && ab.byteLength !== want) throw new Error('bridge 长度不符 ' + ab.byteLength + '/' + want);
      return ab;
    });
    if (typeof b.readRange === 'function') return Promise.resolve(b.readRange(url, start, end, want));
    return Promise.reject(new Error('bridge 无 Range 接口'));
  }

  if (state.on) {
    globalThis.fetch = function (input, init) {
      var url = typeof input === 'string' ? input : (input && input.url) || '';
      // 1) 索引：把 Contents API 的 base64 JSON 还原成正常 JSON 响应
      if (isIndexUrl(url)) {
        return origFetch.apply(globalThis, arguments).then(function (r) {
          if (!r.ok) throw new Error('Contents API ' + r.status);
          return r.json().then(function (j) {
            var text = b64ToUtf8(j.content);
            state.idx = true;
            return new Response(text, {
              status: 200,
              headers: { 'Content-Type': 'application/json; charset=utf-8', 'X-OGK-Source': 'atomgit-contents' }
            });
          });
        });
      }
      // 2) GB 级分片：仅在桥接可用时接管（否则交给原生 fetch，走 gh-proxy 兜底）
      if (bridgeUp() && url.indexOf(SHARD_REPO) === 0) {
        var h = (init && init.headers) || {};
        var range = h.Range || h.range || (typeof h.get === 'function' && h.get('range'));
        var m = range && /bytes=(\d+)-(\d+)/.exec(String(range));
        if (m) {
          var s = +m[1], e = +m[2], want = e - s + 1;
          return bridgeRange(url, s, e, want).then(function (ab) {
            state.shard = true;
            return new Response(ab, {
              status: 206,
              headers: {
                'Content-Type': 'application/octet-stream',
                'Content-Length': String(ab.byteLength),
                'Content-Range': 'bytes ' + s + '-' + e + '/' + ((init && typeof init.total === 'number') ? init.total : '*'),
                'Accept-Ranges': 'bytes',
                'X-OGK-Source': 'atomgit-bridge'
              }
            });
          });
        }
      }
      return origFetch.apply(globalThis, arguments);
    };
  }

  /* ---------- 2) 注入传输层源列表 ---------- */
  if (state.on) {
    // 索引主源：AtomGit Contents API（实测回显 ACAO），后面接原有 GitHub 系兜底
    window.__OGK_IDX__ = [
      'https://api.atomgit.com/api/v5/repos/' + REPO + '/contents/' + PREFIX + 'asset-index.json?ref=main'
    ];
    // 分片主源：AtomGit Releases 只有在桥接存在时才放第一位，
    // 否则会因无 ACAO 白白消耗一次超时并拖慢首屏。
    if (state.bridge) {
      window.__OGK_SRC__ = [SHARD_REPO];
    } else {
      // 桥接若在模块求值之后才就绪，补挂一次（对已发起的分片请求无效，
      // 下一次请求即可命中；桥接脚本建议 @run-at document-start）
      var attach = function () {
        if (!bridgeUp()) return;
        state.bridge = true;
        window.__OGK_SRC__ = [SHARD_REPO];
        try { document.dispatchEvent(new CustomEvent('ogk-bridge-ready')); } catch (e) {}
      };
      attach();
      document.addEventListener('DOMContentLoaded', attach, { once: true });
      window.addEventListener('load', attach, { once: true });
    }
  }

  /* ---------- 3) 卡面站点注册 SW ---------- */
  var isCardSite = /\/gekichumaicard\//.test(location.pathname);
  if (state.on && isCardSite && 'serviceWorker' in navigator) {
    try {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).then(function (reg) {
        state.sw = true;
        window.OGK_ATOMGIT_REG = reg;
      }).catch(function (e) {
        console.warn('[ogk] SW 注册失败，回退同源加载：', e && e.message);
      });
    } catch (e) {}
  }

  /* ---------- 4) 对外自检 ---------- */
  window.OGK_ATOMGIT = {
    state: state,
    ai: {
      repo: REPO, prefix: PREFIX, api: API, blob: BLOB, shard: SHARD_REPO
    },
    setShardRepo: function (base) {
      if (typeof base !== 'string' || !base) return false;
      window.__OGK_SRC__ = [base];
      return true;
    },
    status: function () {
      var sw = navigator.serviceWorker && navigator.serviceWorker.controller;
      return new Promise(function (resolve) {
        if (!sw) return resolve({ on: state.on, sw: false, idx: state.idx, shard: state.shard, bridge: state.bridge });
        var ch = new MessageChannel();
        ch.port1.onmessage = function (ev) { resolve(Object.assign({ on: state.on, sw: true, bridge: state.bridge }, ev.data)); };
        sw.postMessage({ type: 'ogk-status' }, [ch.port2]);
        setTimeout(function () { resolve({ on: state.on, sw: true, idx: state.idx, shard: state.shard, bridge: state.bridge, timeout: true }); }, 6000);
      });
    },
    purge: function () {
      var sw = navigator.serviceWorker && navigator.serviceWorker.controller;
      try { localStorage.removeItem('atomp'); } catch (e) {}
      if (sw) sw.postMessage({ type: 'ogk-purge' });
      return true;
    },
    off: function () { try { localStorage.setItem('atomp', 'off'); } catch (e) {} return location.reload(); }
  };
})();
