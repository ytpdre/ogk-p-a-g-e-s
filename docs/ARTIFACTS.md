# 产物与校验清单

## 1. 在线位置

| 项 | 地址 |
| --- | --- |
| 镜像站 | https://ytpdre.github.io/ogk-p-a-g-e-s/ |
| 页面源码仓库 | https://github.com/ytpdre/ogk-p-a-g-e-s |
| 资源仓库（Release `v1`） | https://github.com/ytpdre/ongeki/releases/tag/v1 |
| 原站（对照） | https://ongeki-web.nameless.ac.cn/ |

## 2. Release `v1` 资产（共 8 个，合计约 8.57 GB）

| 资产 | 字节 | 用途 |
| --- | ---: | --- |
| `ogk-assets-1.bin` | 1,899,644,955 | 分片 1 |
| `ogk-assets-2.bin` | 1,899,828,127 | 分片 2 |
| `ogk-assets-3.bin` | 1,899,086,883 | 分片 3 |
| `ogk-assets-4.bin` | 1,899,784,227 | 分片 4 |
| `ogk-assets-5.bin` | 957,964,940 | 分片 5 |
| `ogk-pages-site.zip` | 1,021,929 | Pages 前端文件打包（含索引与校验清单） |
| `SHA256SUMS-v1.txt` | 565 | 5 个分片与索引的 sha256 校验值 |
| `ogk-research-docs.zip` | 5,005,974 | 本目录研究档案打包（docs/ + tools/ + evidence/），sha256 `cb55a605a2e8df80d92d5e450959e4f404681b9f5ec48454a9db0dea2b076bc8` |

校验方式：用 GitHub 资产 `digest` 字段与本地 `sha256sum` 逐一比对，5 个分片全部一致；另以代理 Range 请求抽查 `ogk-pages-site.zip` 可下载（HTTP 206）。

## 3. 资源与索引

| 项 | 数值 |
| --- | --- |
| 资源文件数 | 13,000 |
| 资源总字节 | 约 8.6 GB |
| 分片数 | 5 |
| 索引文件 | `asset-index.json`，583 KB |
| 索引结构 | `files[path] = [shard, offset, length]`，`shards[] = 各分片总长` |

## 4. Pages 前端文件

`index.html`、`web.mjs`、`entry.mjs`、`player-assets.mjs`、`Build/player.loader.js`、`Build/player.framework.js`、4 张入口图、`art/bell.png`。

## 5. 研究材料（本目录）

| 文件 | 内容 |
| --- | --- |
| `docs/RESEARCH.md` | 研究记录：问题拆解、站点结构调查、抓取/托管/传输层方案、验证方法、结论与改进项 |
| `docs/DECISIONS.md` | 10 条决策记录（选项、依据、后果） |
| `docs/TROUBLESHOOTING.md` | 11 条踩坑与修复 |
| `docs/VERIFICATION.md` | 双站各 2 轮验收数据与逐条报错比对 |
| `docs/TIMELINE.md` | 任务时间线 |
| `docs/ARTIFACTS.md` | 本文件：产物与校验清单 |
| `research/tools/` | 抓取、打包、校验、部署、测试脚本归档（令牌一律从环境变量 `GHT` 读取，仓库内无任何令牌值） |
| `research/evidence/` | 验收截图与 CDP 报告 |

## 6. 复现步骤（概要）

1. 取清单：带 UA / Referer 请求 `Build/parts/catalogue-*`。
2. 抓资源：按清单从 OSS 下载，处理 `clip/`、`-br-`、`objectVersions` 三类特例，逐文件 sha256 校验。
3. 打包分片：按清单顺序拼接为 5 个 `< 2 GB` 分片，生成 `asset-index.json`。
4. 上传：`upload.py` 建 Release `v1` 并上传分片，核对 `digest`。
5. 部署页面：`build_mirror.py` 生成 Pages 目录，`deploy3.py` 走 Git Data API 提交并开启 Pages。
6. 验收：`mirror_*` / `origin_*` 测试脚本（CDP）各跑 2 轮，按 `VERIFICATION.md` 的判据比对。

## 7. 维护入口

| 场景 | 位置 |
| --- | --- |
| 更换加速站 | `player-assets.mjs` 中 `PROXIES` 数组 |
| 更换索引来源 | `player-assets.mjs` 中 `IDX_SRC` 数组 |
| 更新资源 | 重传 Release 分片 → 更新 `asset-index.json` → jsDelivr purge |
