# ONGEKI WEB 离线镜像

原站：https://ongeki-web.nameless.ac.cn/
镜像：https://ytpdre.github.io/ogk-p-a-g-e-s/

## 结构

- 前端入口与播放器胶水代码：`index.html`、`web.mjs`、`entry.mjs`、`player-assets.mjs`
- 入口图：`Build/parts/entry-*.webp|png`、`art/bell.png`
- 资源索引 `asset-index.json`：`shards` 为分片文件名，`sizes` 为分片字节数，`files` 把 13000 个资源路径映射为 `[分片序号, 偏移, 长度]`
- 全量资源约 8.6 GB，打包为 5 个分片，托管于 https://github.com/ytpdre/ongeki/releases/tag/v1
- Release 资产：`ogk-assets-1..5.bin`（5 个分片，合计 8.56 GB）、`ogk-pages-site.zip`（本仓库前端文件打包）、`SHA256SUMS-v1.txt`（分片与索引校验值）

## 运行原理

`player-assets.mjs` 末尾注入离线分片传输层：

1. 索引加载：优先 jsDelivr CDN，其次 raw.githubusercontent.com，最后同源 `asset-index.json`，失败重试并校验 `files/shards` 字段。
2. 请求拦截：同源且匹配 `bundle/ chart/ clip/ stage/ sound/ cards/ Build/parts Build/player` 的请求，按索引从 Release 分片读取；未命中索引时回退到带项目前缀的同源静态文件。
3. 分片读取：按 4 MB 块请求并做内存块缓存，多个小资源落在同一块时只发一次请求；代理顺序 gh.jsdelivr.fyi → github.fxxk.dedyn.io → gh-proxy.com → 直连 GitHub，单次 45 s 超时、失败按代理健康度降权。
4. Range 透传：支持 Unity 侧的分段读取，返回 206 与 `content-range`。

## 过程档案

本任务的调查路径、技术决策、踩坑修复与验收数据全部随仓库版本化：

- `docs/RESEARCH.md` — 研究记录：问题拆解、站点结构调查、抓取/托管/传输层方案
- `docs/DECISIONS.md` — 10 条关键决策（选项、依据、代价）
- `docs/TROUBLESHOOTING.md` — 11 条踩坑与修复
- `docs/VERIFICATION.md` — 镜像站与原站各 2 轮的逐条对比数据
- `docs/TIMELINE.md` — 过程时间线
- `docs/ARTIFACTS.md` — 产物清单、字节数与校验方式
- `research/tools/` — 抓取、打包、校验、部署、测试脚本归档
- `research/evidence/` — 验收截图与 CDP 控制台报告

索引见 [`research/README.md`](research/README.md)。

## 更新方式

替换 Release 分片后，只需同步更新 `asset-index.json`；更换代理站修改 `player-assets.mjs` 中的 `PROXIES`，更换索引来源修改 `IDX_SRC`，并在 jsDelivr 上执行 purge。
