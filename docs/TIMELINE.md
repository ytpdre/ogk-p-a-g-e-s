# 任务时间线

> 时间取自工作区文件时间戳与实测日志，用于还原过程顺序；同一分钟内有多步操作时合并为一条。

## 2026-12-15 20:50 — 起点：抓取入口与请求头

- 保存原站 `index.html` 与请求头样本，确认站点为 Unity WebGL 构建、需要 UA / Referer。
- 发现入口页内联样式中存在 `/Build/parts/` 绝对路径，标记为后续必须处理的子路径问题。

## 2026-12-15 21:30 ~ 22:00 — 清单解析与首轮抓取

- 定位清单 `Build/parts/catalogue-fc26c38ef5941d35eeed2f28`，解析资源全集（13,000 项、约 8.6 GB、含 size 与 sha256）。
- 首轮从源站抓取，速率约 200 KB/s 量级，判定不可行。
- 改走页面实际使用的 OSS `assetBase`，速率提升到数十 MB/s。

## 2026-12-15 22:00 ~ 22:15 — 特例修正与本地站点搭建

- 处理三类特例：`clip/<编号>?bytes=` 音频端点、`*-br-*` Brotli 解压、`objectVersions` 的 `path-v-<hash>` 抓取但规范路径落盘。
- `fix_br.py` 修正 Brotli 资源；失败项单列 `dl2_failed.json` 逐个补抓。
- `build_mirror.py` 生成镜像站目录，改写绝对路径、补齐缺失入口图。

## 2026-12-15 22:15 ~ 23:00 — 分片打包与索引

- 按清单顺序拼出 `ogk-assets-1..5.bin`（1.9 GB ×4 + 958 MB）。
- 生成 `asset-index.json`：`files[path] = [shard, offset, length]`、`shards[]` 记录各分片总长。
- 本地起服务（`serve.py`）验证传输层可按索引从分片取字节。

## 2026-12-15 23:00 ~ 23:40 — 首次部署尝试

- `deploy1.py` / `deploy2.py` 试 dulwich 推送：超时且远端 ref 未更新，判定不可靠。
- 改走 Git Data API；`audit.py` 校对页面文件与索引引用一致性。
- 首轮 headless 测试发现索引加载被截断、部分路径异常。

## 2026-12-15 23:40 ~ 2026-12-16 00:10 — 传输层加固与四轮测试

- `player-assets.mjs` 注入传输层：索引多源加载（jsDelivr → raw → 同源）、4 MB block 缓存、三代理 + 直连回退（45 s 超时）、Range 透传、未命中回退静态路径。
- 连续多轮 headless 测试（`chrome_run*.log`），记录到「卡 38%」现象，并观察到控制台报错稳定复现。

## 2026-12-16 00:30 ~ 01:00 — 双站对照验收

- 镜像站 2 轮、原站 2 轮，禁用缓存，逐条比对控制台条目。
- 镜像站 2/2 成功（194.7 s、241.1 s）；原站 1/2 成功（45.1 s / 一轮 601 s 停在 35%）。
- 控制台 error 13 条 / 8 类、warning 24 条 / 15 类，两站逐条一致；404 与未捕获异常均为 0。
- 产出 `镜像站与原站加载对比报告.md` 与 4 张证据截图。

## 2026-12-16 00:55 ~ 01:10 — Release 全量打包上传

- `upload.py` 建 `v1` Release，上传 5 个分片 + `ogk-pages-site.zip` + `SHA256SUMS-v1.txt`，共 7 个资产、8.56 GB。
- 用资产 `digest` 与本地 `sha256sum` 逐一核对，5 个分片全部一致；代理 Range 抽查 zip 返回 206。
- `deploy3.py` 提交最新页面到 `main` 并确认 Pages 发布。
- 产出 `ONGEKI镜像站交付说明.md`。

## 2026-12-16 — 过程材料归档进仓库

- 用户要求「所有思考、所有研究也上传到仓库」。
- 盘点工作区脚本，扫描敏感串（`ghp_`、`Bearer `、`GHT=`），确认脚本均从环境变量 `GHT` 读取令牌、无明文。
- 整理为本目录下的研究文档与脚本归档，通过 Git Data API 提交到 `ytpdre/ogk-p-a-g-e-s` 的 `docs/` 与 `research/`（39 个文件，commit `18250bf`）。
- 同批材料打包为 `ogk-research-docs.zip`（5,005,974 字节）上传至资源仓库 Release `v1` 作为补充资料，资产 `digest` 与本地 sha256 一致；经 gh.jsdelivr.fyi 与 gh-proxy.com 以 Range 请求抽查返回 206。
- [2026-12-16] 多镜像站兜底与完全脱离主站改造：资源仓库 `ytpdre/ongeki` 重命名为 `ytpdre/ogk`，补抓 `guestArt.packs` 175 项卡面资源并打包为分片 6–8，索引升级 `v=2 files=13175 shards=8`；`player-assets.mjs` 传输层重写（7 个实测可用镜像 + 直连 GitHub 兜底、索引多源、小切片双站竞速、4MB LRU、失败清块重试）；修复 `totalOf` 误用 `sizes.indexOf` 导致末尾分片长度报错；线上实跑 10/10 通过、卡面 6/6 通过、零主站出网。
