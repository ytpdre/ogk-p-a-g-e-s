#!/usr/bin/env python3
import json, os, hashlib, threading, queue, time, urllib.request, sys

BASE = os.path.dirname(os.path.abspath(__file__))
CAT = os.path.join(BASE, "probe/cat_dec.json")
OSS = "https://ong-web-a000-d4db87bfdb280f.oss-cn-hangzhou.aliyuncs.com/webgl/v1/c4f7159efe3b83c1da7440e2/"
DEST = os.path.join(BASE, "mirror")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
REF = "https://ongeki-web.nameless.ac.cn/"

d = json.load(open(CAT))
items = {}
def put(path, size, sha):
    old = items.get(path)
    if old is None or size > old[0]:
        items[path] = [size, sha]

for g, v in d["groups"].items():
    for name, desc in v.items():
        if isinstance(desc, list) and len(desc) == 2 and isinstance(desc[1], str):
            put("bundle/" + name, desc[0], desc[1])
for name, size in d["bundles"]["sizes"].items():
    put("bundle/" + name, size, d["bootHashes"].get("bundle/" + name))
for k, v in d["tracks"].items():
    put(k, v[0], v[1])
for name, size in d["sound"]["sizes"].items():
    put("sound/" + name, size, d["bootHashes"].get("sound/" + name))
for key, f in d["build"].items():
    for part in f["parts"]:
        put(part[0], part[1], part[2] if len(part) > 2 else None)
for k, f in (d.get("transport") or {}).items():
    for part in f["parts"]:
        put(part[0], part[1], part[2] if len(part) > 2 else None)
for k in ("boot", "chapter", "accountChapter", "team", "accountBattle"):
    for part in d["packs"].get(k) or []:
        put(part[0], part[1], part[2])

items["Build/parts/options-" + d["options"][0].split("-")[1]] = [d["options"][1], d["options"][2]]
items["Build/parts/artindex-" + d["optionArt"][0].split("-")[1]] = [d["optionArt"][1], d["optionArt"][2]]
items.pop("Build/parts/catalogue-fc26c38ef5941d35eeed2f28", None)

# objects referenced by encoded/objectVersions have versioned names on disk? no - only canonical paths
total = sum(v[0] for v in items.values())
print("resources=%d total=%.1f MB" % (len(items), total / 1e6), flush=True)

existing = 0
todo = []
for p, (size, sha) in items.items():
    dst = os.path.join(DEST, p)
    if os.path.exists(dst) and os.path.getsize(dst) == size:
        existing += size
    else:
        todo.append((p, size, sha))
print("already=%.1f MB todo=%d files %.1f MB" % (existing / 1e6, len(todo), sum(t[1] for t in todo) / 1e6), flush=True)

lock = threading.Lock()
state = {"done": 0, "bytes": 0, "fail": [], "n": 0}
q = queue.Queue()
for t in todo:
    q.put(t)

def worker():
    while True:
        try:
            path, size, sha = q.get_nowait()
        except queue.Empty:
            return
        dst = os.path.join(DEST, path)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        tmp = dst + ".part"
        ok = False
        err = None
        for attempt in range(4):
            try:
                req = urllib.request.Request(OSS + path, headers={"User-Agent": UA, "Referer": REF})
                with urllib.request.urlopen(req, timeout=120) as r:
                    data = r.read()
                if len(data) != size:
                    raise IOError("size %d != %d" % (len(data), size))
                if sha and hashlib.sha256(data).hexdigest() != sha:
                    raise IOError("hash mismatch")
                with open(tmp, "wb") as f:
                    f.write(data)
                os.replace(tmp, dst)
                ok = True
                break
            except Exception as e:
                err = e
                time.sleep(1 + attempt * 2)
        with lock:
            state["n"] += 1
            state["bytes"] += size
            if ok:
                state["done"] += 1
            else:
                state["fail"].append((path, str(err)))
            if state["n"] % 500 == 0 or not ok:
                print("progress %d/%d files, %.0f MB, failed=%d %s" % (state["n"], len(todo), state["bytes"] / 1e6, len(state["fail"]), "" if ok else path + " :: " + str(err)), flush=True)

threads = [threading.Thread(target=worker) for _ in range(24)]
t0 = time.time()
for t in threads: t.start()
for t in threads: t.join()
print("DONE ok=%d fail=%d in %.1fs" % (state["done"], len(state["fail"]), time.time() - t0), flush=True)
if state["fail"]:
    json.dump(state["fail"], open(os.path.join(BASE, "dl_failed.json"), "w"), indent=1)
