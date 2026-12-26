#!/usr/bin/env python3
"""把 gekichumaicard 的图片/字体/数据打包为 GitHub Release 分片 + 索引。

产物：
  .geki-out/geki-assets-1.bin ...   顺序拼接的二进制分片（每个 <= SHARD_MAX）
  gekichumaicard/geki-index.json    {"v":1,"shards":[...],"sizes":[...],
                                     "files":{"<相对 gekichumaicard/ 的路径>":[分片序号,偏移,长度]}}

索引键与 sw.js 中的 rel（相对 /gekichumaicard/ 的路径）一致，便于 SW 直接命中。
站点代码（html/js/css/atomgit-map.json）不进分片，保证改造即时生效。
"""
import json
import os
import sys

ROOT = os.environ.get("GEKI_ROOT", "gekichumaicard")
OUT = os.environ.get("GEKI_OUT", ".geki-out")
SHARD_PREFIX = "geki-assets-"
SHARD_MAX = int(os.environ.get("GEKI_SHARD_MAX", str(1600 * 1000 * 1000)))
INDEX_PATH = os.path.join(ROOT, "geki-index.json")

INCLUDE_EXT = {
    ".webp", ".png", ".jpg", ".jpeg", ".gif", ".ico", ".avif", ".bmp",
    ".ttf", ".otf", ".woff", ".woff2", ".mp3", ".ogg", ".wav", ".wasm",
    ".json",
}
EXCLUDE_NAMES = {"atomgit-map.json", "geki-index.json"}


def collect():
    items = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames.sort()
        for name in sorted(filenames):
            if name in EXCLUDE_NAMES:
                continue
            ext = os.path.splitext(name)[1].lower()
            if ext not in INCLUDE_EXT:
                continue
            full = os.path.join(dirpath, name)
            rel = os.path.relpath(full, ROOT).replace(os.sep, "/")
            size = os.path.getsize(full)
            if size <= 0:
                continue
            items.append((rel, full, size))
    items.sort(key=lambda x: x[0])
    return items


def main():
    if not os.path.isdir(ROOT):
        print("missing root", ROOT, file=sys.stderr)
        return 2
    items = collect()
    if not items:
        print("no files", file=sys.stderr)
        return 3
    os.makedirs(OUT, exist_ok=True)
    for name in os.listdir(OUT):
        if name.startswith(SHARD_PREFIX):
            os.remove(os.path.join(OUT, name))

    shards, sizes, files = [], [], {}
    shard_idx, off, fh = 0, 0, None

    def open_shard():
        nonlocal fh, shard_idx
        name = f"{SHARD_PREFIX}{shard_idx + 1}.bin"
        fh = open(os.path.join(OUT, name), "wb")
        shards.append(name)
        sizes.append(0)

    try:
        open_shard()
        for rel, full, size in items:
            if off and off + size > SHARD_MAX:
                fh.close()
                shard_idx += 1
                off = 0
                open_shard()
            with open(full, "rb") as src:
                while True:
                    buf = src.read(1 << 20)
                    if not buf:
                        break
                    fh.write(buf)
            files[rel] = [shard_idx, off, size]
            off += size
            sizes[shard_idx] = off
    finally:
        if fh:
            fh.close()

    total = sum(sizes)
    index = {
        "v": 1,
        "repo": "ytpdre/ogk-p-a-g-e-s",
        "tag": "geki-v1",
        "shards": shards,
        "sizes": sizes,
        "files": files,
    }
    with open(INDEX_PATH, "w", encoding="utf-8", newline="\n") as f:
        json.dump(index, f, ensure_ascii=False, separators=(",", ":"))
        f.write("\n")
    print(f"files={len(files)} shards={shards} total={total} "
          f"({total / 1048576:.1f} MiB) index={os.path.getsize(INDEX_PATH)}B")
    for n, s in zip(shards, sizes):
        print(f"  {n} {s} ({s / 1048576:.1f} MiB)")
    return 0


if __name__ == "__main__":
    sys.exit(main())