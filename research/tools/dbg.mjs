globalThis.location = { href: 'http://127.0.0.1:8099/', origin: 'http://127.0.0.1:8099' };
globalThis.__OGK_SRC__ = ['http://127.0.0.1:8099/shards/'];
globalThis.window = globalThis;
const idx = await (await fetch('http://127.0.0.1:8099/asset-index.json')).json();
console.log('index files', Object.keys(idx.files).length, 'shards', idx.shards);
const e = idx.files['chart/music0001/0001_00.ogkr'];
console.log('entry', e);
const r = await fetch('http://127.0.0.1:8099/shards/' + idx.shards[e[0]], { headers: { Range: `bytes=${e[1]}-${e[1]+e[2]-1}` } });
console.log('range status', r.status, (await r.arrayBuffer()).byteLength);
