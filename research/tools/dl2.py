#!/usr/bin/env python3
"""补全镜像：Build/* 分片、音源 clip、版本化资源、页面入口文件。"""
import json, os, hashlib, threading, queue, time, urllib.request, shutil

BASE = os.path.dirname(os.path.abspath(__file__))
cat = json.load(open(os.path.join(BASE, "probe/cat_dec.json")))
OSS = cat["assetBase"]
ORIGIN = "https://ongeki-web.nameless.ac.cn/"
DEST = os.path.join(BASE, "mirror")
UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
REF = "https://ongeki-web.nameless.ac.cn/"

tasks = []  # (kind, fetch_url, out_rel, size, sha)


def add_oss(key, out_rel=None, size=None, sha=None):
    if key in (cat.get("objectVersions") or {}):
        url = OSS + key + "-v-" + cat["objectVersions"][key]
    else:
        url = OSS + key
    tasks.append(("oss", url, out_rel or key, size, sha))


# 1. Build 分片 / options / artindex / catalogue
for field in ("dataUrl", "codeUrl"):
    for part in cat["build"][field]["parts"]:
        add_oss(part[0], size=part[1], sha=part[2])
for field in ("codeUrl", "dataUrl"):
    node = (cat.get("transport") or {}).get(field)
    if node:
        for part in node.get("parts") or []:
            add_oss(part[0], size=part[1], sha=part[2] if len(part) > 2 else None)
for group in ("boot", "chapter", "accountChapter", "team", "accountBattle"):
    for part in cat["packs"].get(group) or []:
        add_oss(part[0], size=part[1], sha=part[2])
add_oss(cat["options"][0], size=cat["options"][1], sha=cat["options"][2])
add_oss(cat["optionArt"][0], size=cat["optionArt"][1], sha=cat["optionArt"][2])
CAT_PATH = "Build/parts/catalogue-fc26c38ef5941d35eeed2f28"
add_oss(CAT_PATH, size=771255,
        sha="fc26c38ef5941d35eeed2f280594f9149f14138103052d150e16921a3880b097")

# 2. 音源（clip 编号端点）
sizes = cat["sound"]["sizes"]
extra = set(cat["sound"]["extraMusic"])
order = sorted([n for n in sizes if n not in extra]) + list(cat["sound"]["extraMusic"])
assert len(order) == len(sizes), (len(order), len(sizes))
hashes = cat["clipHashes"]
for idx, name in enumerate(order):
    if name in ("MU3/MU3.cues.json", "web_audio.json"):
        add_oss("sound/" + name, out_rel="sound/" + name, size=sizes[name],
                sha=hashes[idx] if idx < len(hashes) else None)
    else:
        tasks.append(("clip", OSS + "clip/%d?bytes=%d" % (idx, sizes[name]),
                      "clip/%d" % idx, sizes[name], hashes[idx] if idx < len(hashes) else None))

# 3. 首页直接引用的文件（仅原站有）
origin_files = {
    "index.html": "index.html",
    "web.mjs?v=149b6ede38691c943a485547": "web.mjs",
    "entry.mjs?v=1f7fb55462098940cc67d59b": "entry.mjs",
    "player-assets.mjs?v=42da13edb8b0bbd82838db56": "player-assets.mjs",
    "art/bell.png?v=0477ac7ae9f0c7eb3d4f3d89": "art/bell.png",
}
for src, out in origin_files.items():
    tasks.append(("origin", ORIGIN + src, out, None, None))
for src, out in (("/Build/parts/entry-a64aa155e7bc9e24559d0077.png", "Build/parts/entry-a64aa155e7bc9e24559d0077.png"),
                 ("/Build/parts/entry-bd5cf158e4913c9a8018d8db.webp", "Build/parts/entry-bd5cf158e4913c9a8018d8db.webp"),
                 ("/Build/player.loader.js?v=8e5e44b2fb9658e0d328e9d8", "Build/player.loader.js"),
                 ("/Build/player.framework.js?v=c7463234582ece1bd0c85f81", "Build/player.framework.js")):
    tasks.append(("origin", ORIGIN + src.lstrip("/"), out, None, None))

# 去重
seen, uniq = set(), []
for t in tasks:
    if t[2] in seen:
        continue
    seen.add(t[2])
    uniq.append(t)
tasks = uniq

todo = []
for kind, url, out, size, sha in tasks:
    dst = os.path.join(DEST, out)
    if size and os.path.exists(dst) and os.path.getsize(dst) == size:
        continue
    todo.append((kind, url, out, size, sha))
print("tasks=%d todo=%d planned=%.1f MB" % (len(tasks), len(todo), sum((t[3] or 0) for t in todo) / 1e6), flush=True)

lock = threading.Lock()
state = {"n": 0, "bytes": 0, "ok": 0, "fail": []}
q = queue.Queue()
for t in todo:
    q.put(t)


def worker():
    while True:
        try:
            kind, url, out, size, sha = q.get_nowait()
        except queue.Empty:
            return
        dst = os.path.join(DEST, out)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        tmp = dst + ".part"
        err = None
        ok = False
        for attempt in range(5):
            try:
                req = urllib.request.Request(url, headers={"User-Agent": UA, "Referer": REF})
                with urllib.request.urlopen(req, timeout=180) as r:
                    data = r.read()
                if size is not None and len(data) != size:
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
                time.sleep(1 + attempt * 3)
                if kind == "origin" and attempt >= 2:
                    try:
                        url = OSS + out if out.startswith(("Build/", "sound/")) else url
                    except Exception:
                        pass
        with lock:
            state["n"] += 1
            state["bytes"] += (size or 0)
            if ok:
                state["ok"] += 1
            else:
                state["fail"].append((out, str(err)))
            if state["n"] % 300 == 0 or not ok:
                print("progress %d/%d %.0f MB ok=%d fail=%d %s" % (
                    state["n"], len(todo), state["bytes"] / 1e6, state["ok"], len(state["fail"]),
                    "" if ok else out + " :: " + str(err)), flush=True)


threads = [threading.Thread(target=worker) for _ in range(20)]
t0 = time.time()
for t in threads:
    t.start()
for t in threads:
    t.join()
print("DONE ok=%d fail=%d %.0fs" % (state["ok"], len(state["fail"]), time.time() - t0), flush=True)
json.dump(state["fail"], open(os.path.join(BASE, "dl2_failed.json"), "w"), indent=1)
