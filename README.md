# ONGEKI WEB 离线镜像

- 镜像站：https://ytpdre.github.io/ogk-p-a-g-e-s/
- 上游原站：https://ongeki-web.nameless.ac.cn/ （站长已公告关站，镜像**运行时不依赖**原站任何资源）

## 资源托管

| 项目 | 位置 | 体积 |
| --- | --- | --- |
| 全量游戏资源（13,175 个文件） | https://github.com/ytpdre/ogk/releases/tag/v1 | 约 14.3 GB，8 个分片 |
| 前端与索引 | 本仓库（GitHub Pages） | 约 1.5 MB |

Release 资产：

- `ogk-assets-1.bin` … `ogk-assets-8.bin`：分片 1 至 5 承载主资源（bundle / chart / clip / stage / sound / Build），分片 6 至 8 承载选曲与卡面资源（`cards/pack-*`、`Build/parts/illust-*`）
- `ogk-pages-site.zip`：本仓库前端文件打包
- `ogk-research-docs.zip`：研究与归档材料
- `SHA256SUMS-v1.txt`：分片与索引校验值

## 结构

- 前端入口与播放器胶水代码：`index.html`、`web.mjs`、`entry.mjs`、`player-assets.mjs`
- 入口图：`Build/parts/entry-*.webp|png`、`art/bell.png`
- 资源索引 `asset-index.json`：`shards` 为分片文件名，`sizes` 为分片字节数，`files` 把 13,175 个资源路径映射为 `[分片序号, 偏移, 长度]`

## 运行原理

`player-assets.mjs` 末尾注入离线分片传输层（`__OGK`）：

1. **索引加载**：按 `IDX_SRC` 依次尝试 gh-proxy 镜像站 → jsDelivr → raw.githubusercontent → 同源，逐源两次尝试（第二次带 cache-bust），并用 `files` 计数 ≥ 13175 校验结构，防止旧版索引（缺卡面资源）被误用，残缺或旧版索引直接跳过。
2. **请求拦截**：同源且匹配 `bundle/ chart/ clip/ stage/ sound/ cards/ Build/parts Build/player` 的请求，按索引从 Release 分片读取；未命中索引时回退到带项目前缀的同源静态文件。
3. **镜像站兜底链**：`gh.acmsz.top` → `gh-proxy.com` → `gh.monlor.com` → `gh.jsdelivr.fyi` → `github.fxxk.dedyn.io` → `v6.gh-proxy.com` → `cdn.gh-proxy.com` → 直连 GitHub。前 7 个均经实测对 Release 分片返回 `Range` 206 且带 CORS，可被浏览器 fetch 直接使用；`ghproxy.net`、`gh-proxy.net` 实测不返回 Range 分片（200 整包或非二进制），只用于索引类 raw 文件，不进入分片兜底链。顺序按健康度动态排序，失败计数 90 秒后衰减。
4. **小资源双站竞速**：单次请求切片 ≤ 2 MB（选曲卡面、卡图、UI 图）时同时向两个最健康的镜像站发起请求，取首个成功结果，规避单站 5xx/断流导致的“选曲图片暂时无法加载”。
5. **分片读取**：4 MB 块请求 + LRU 内存块缓存（保留最近 16 块），同一块内的多张卡面只发一次请求；单次失败后清缓存整块重试一次，单站最多重试 3 次、45 s 超时。
6. **Range 透传**：支持 Unity 侧分段读取，返回 206 与 `content-range`。

## 更新方式

- 替换或新增 Release 分片后，同步更新 `asset-index.json` 的 `shards`、`sizes`、`files` 与 `v`，并对 jsDelivr 的 `ogk-p-a-g-e-s@main` 执行 purge。
- 调整镜像站或索引源：修改 `player-assets.mjs` 中的 `ACC`（镜像站列表）与 `IDX_SRC`（索引源）。
- 新增资源目录时需同步扩展传输层的匹配正则 `RE`。
