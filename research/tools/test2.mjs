import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
const BASE = '/home/marvis/Marvis/User/4A699938408DE30464598B1E9C17BAC6/workspace/conv_0cf9428f0e6a473bb3f7378aa9869799/temp';
const cat = JSON.parse(readFileSync(BASE + '/probe/cat_dec.json', 'utf8'));
globalThis.location = { href: 'http://127.0.0.1:8099/ogk-p-a-g-e-s/', pathname: '/ogk-p-a-g-e-s/', origin: 'http://127.0.0.1:8099' };
globalThis.__OGK_SRC__ = ['http://127.0.0.1:8099/shards/'];
globalThis.window = globalThis;
const el = () => new Proxy(function(){}, { get:(t,k)=> k==='classList'?{add(){},remove(){},toggle(){},contains:()=>false}: k==='style'?{}: k==='children'?[]: ['value','textContent','innerHTML'].includes(k)?'': k==='getAttribute'?()=>null: k==='querySelector'?()=>el(): ()=>el(), set:()=>true, apply:()=>el() });
globalThis.document = { querySelector:()=>el(), querySelectorAll:()=>[], getElementById:()=>el(), createElement:()=>el(), addEventListener(){}, body:el(), head:el(), documentElement:el() };
globalThis.addEventListener = () => {};
globalThis.MutationObserver = class { observe(){} disconnect(){} };
const pa = await import(BASE + '/build/pages/player-assets.mjs?' + Date.now());
const sha = (b) => createHash('sha256').update(Buffer.from(b)).digest('hex');

const sizes = cat.sound.sizes, extra = new Set(cat.sound.extraMusic);
const order = Object.keys(sizes).filter(n => !extra.has(n)).sort().concat(cat.sound.extraMusic);
const hashes = cat.clipHashes;
const cases = [];
for (const i of [1, 7, 100, order.length - 1]) cases.push({ path: 'clip/' + i, size: sizes[order[i]], hash: hashes[i] });
cases.push({ path: 'sound/' + order[0], size: sizes[order[0]], hash: hashes[0] });
const dp = cat.build.dataUrl.parts;
cases.push({ path: dp[0][0], size: dp[0][1], hash: dp[0][2] });
const wp = cat.build.codeUrl.parts[0];
cases.push({ path: wp[0], size: wp[1], hash: wp[2] });
let ok = 0, bad = 0;
for (const c of cases) {
  try {
    const got = await pa.download(c.path, [c.size, c.hash]);
    const good = got.byteLength === c.size && (!c.hash || sha(got) === c.hash);
    console.log(good ? 'OK  ' : 'BAD ', c.path, got.byteLength, c.size, c.hash ? sha(got) === c.hash : 'nohash');
    good ? ok++ : bad++;
  } catch (e) { console.log('ERR ', c.path, e && e.message); bad++; }
}
console.log('ok', ok, 'bad', bad);
