import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const BASE = '/home/marvis/Marvis/User/4A699938408DE30464598B1E9C17BAC6/workspace/conv_0cf9428f0e6a473bb3f7378aa9869799/temp';
const cat = JSON.parse(readFileSync(BASE + '/probe/cat_dec.json', 'utf8'));

globalThis.location = { href: 'http://127.0.0.1:8099/', origin: 'http://127.0.0.1:8099' };
globalThis.__OGK_SRC__ = ['http://127.0.0.1:8099/shards/'];
globalThis.window = globalThis;

const el = () => new Proxy(function () {}, {
  get: (t, k) => {
    if (k === 'classList') return { add() {}, remove() {}, toggle() {}, contains: () => false };
    if (k === 'style') return {};
    if (k === 'children' || k === 'childNodes') return [];
    if (k === 'value' || k === 'textContent' || k === 'innerHTML') return '';
    if (k === 'getAttribute') return () => null;
    if (k === 'querySelector') return () => el();
    if (k === 'appendChild' || k === 'removeChild' || k === 'remove' || k === 'addEventListener' || k === 'setAttribute' || k === 'focus' || k === 'click' || k === 'replaceChildren' || k === 'append') return () => el();
    return el();
  },
  set: () => true,
  apply: () => el(),
});
globalThis.document = {
  querySelector: () => el(),
  querySelectorAll: () => [],
  getElementById: () => el(),
  createElement: () => el(),
  addEventListener() {},
  body: el(),
  head: el(),
  documentElement: el(),
};
/* navigator built-in */
globalThis.addEventListener = () => {};
globalThis.MutationObserver = class { observe() {} disconnect() {} };

const pa = await import(BASE + '/pa_dbg.mjs?' + Date.now());
const names = Object.keys(pa).join(',');
console.log('exports:', names.slice(0, 300));

const sha = (buf) => createHash('sha256').update(Buffer.from(buf)).digest('hex');

const cases = [];
const tr = cat.tracks;
const keys = Object.keys(tr);
for (const k of [keys[0], keys[1], keys[Math.floor(keys.length / 2)]]) {
  cases.push({ path: k, size: tr[k][0], hash: tr[k][1] });
}
const bs = cat.bundles.sizes;
const bkey = Object.keys(bs)[0];
cases.push({ path: 'bundle/' + bkey, size: bs[bkey], hash: (cat.bundles.hashes || {})[bkey] });
const sizesKeys = Object.keys(cat.sound.sizes);
cases.push({ path: 'sound/' + sizesKeys[0], size: cat.sound.sizes[sizesKeys[0]] });
cases.push({ path: 'clip/7', size: null });

const download = pa.download || pa.default?.download;
if (!download) {
  console.log('download export missing');
}

for (const c of cases) {
  try {
    const got = await download(c.path, [c.size, c.hash]);
    const h = sha(got);
    console.log(c.path, 'bytes', got.byteLength, 'expect', c.size, c.hash ? ('hash_ok=' + (h === c.hash)) : '');
  } catch (e) {
    console.log(c.path, 'ERR', e && e.message);
  }
}

// Range 语义验证
try {
  const r = await fetch('http://127.0.0.1:8099/' + keys[0], { headers: { Range: 'bytes=10-29' } });
  console.log('range status', r.status, 'len', (await r.arrayBuffer()).byteLength, 'cr', r.headers.get('content-range'));
} catch (e) {
  console.log('range ERR', e.message);
}
