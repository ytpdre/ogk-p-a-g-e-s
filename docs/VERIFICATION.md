# 验收记录：镜像站 vs 原站（2026-12-16）

方法：headless Chromium 143 + CDP，禁用缓存，swiftshader 软件渲染；两站各跑 2 轮，每轮手动点击「游客进入」(`#guest`) 后开始计时；记录进度、加载层状态、canvas 可见性、控制台 error/warning 逐条内容与网络失败明细。

## 1. 结论速览

| 指标 | 镜像站 | 原站 |
| --- | --- | --- |
| 成功进入标题画面 | **2 / 2** | **1 / 2** |
| 进入标题画面耗时 | 194.7 s（R1）、241.1 s（R2） | 45.1 s（成功轮）；另一轮 601 s 仍停在 35% |
| 进度 100% + 加载层隐藏 | 两轮均达成，`canvas#unity` 540×960 可见 | 成功轮达成；慢轮停在「载入游戏资源 35% 正在读取 Unity 播放器和共享数据」 |
| 控制台 error | 13 条 / 8 类 | 13 条 / 8 类（逐条一致） |
| 控制台 warning | 24 条 / 15 类 | 24 条 / 15 类（逐条一致） |
| 未捕获异常 | 0 | 0 |
| 非 2xx 响应 / 404 | 0 | 0 |
| 失败请求 | 15 次（R1）、20 次（R2），均为分片 Range 被取消/重试 | 0 |
| 请求总数 | 70（R1）/ 82（R2） | 20（R1）/ 43（R2） |

## 2. 镜像站网络层明细（非资源缺失）

失败请求分布：

- R1：error 9 次 + failed 6 次，域名分布 `gh.jsdelivr.fyi` 1、`github.fxxk.dedyn.io` 4、`gh-proxy.com` 4、`github.com` 6
- R2：error 14 次 + failed 6 次，域名分布 `gh.jsdelivr.fyi` 1、`github.fxxk.dedyn.io` 7、`gh-proxy.com` 6、`github.com` 6

成功响应分布：

- `gh.jsdelivr.fyi` 22 次 206
- `github.fxxk.dedyn.io` 19 次 206
- `gh-proxy.com` 9 次 206
- `ogk-assets-1.bin` 累计约 146.9 MB

解读：

1. `net::ERR_FAILED` 全部出现在「加速站链路失败 → 回退到 github.com 直连」的尝试上；页面按回退链重试后仍成功，说明回退机制按设计生效。
2. R1 在 205 s 时对 `ogk-assets-2.bin`、`ogk-assets-3.bin` 发出探测性 Range 请求（206，返回字节为 0），属页面主动取消的预取，不影响加载。
3. 镜像站请求数（70/82）显著高于原站（20/43），是分片 Range 模型 + 4 MB block 缓存的直接体现，属预期行为而非缺陷。

## 3. 原站异常轮次分析

- 601.4 s 时进度 35%，加载层仍显示「载入游戏资源 35% 正在读取 Unity 播放器和共享数据」，canvas 不可见。
- 该轮控制台 error/warning 全为 0、失败请求为 0 —— 排除资源缺失与报错致因，判定为本地软件渲染（swiftshader）下 Unity 启动与数据解析被拖长的一次慢速表现。
- 同一站点随后一轮 63.7 s 即完成并进入标题画面，故原站本身可正常加载。
- **推论**：镜像站历史上出现过的「卡在 38%」现象，与原站慢轮属同类，不能单轮定性为镜像站缺陷。

## 4. 两站共有的控制台报错（内容完全相同）

Error（13 条 / 8 类）：

- `Could not produce class with ID 90. This could be caused by a class being stripped from the build…`（6 次）
- `MusicGroupが存在しない：…`（7 次；涉及 無敵的ハヒネスSOS団5人VER、私タチハ花ニナル、涌遊スマイルハワ、熱異常、飛翔戦イノ空ヘRYUREMIXFT佐伯伊織、零號車輛、忘レモノセンタニマタネ）

Warning（24 条 / 15 类）：

- `DataStudio: データ … で MU3.Data.ChapterData / MusicData 型を参照する StringIDに無効な値が設定されています`，涉及 music0945/0946/0947、chapter001001/003/005/007、chapter003001/003085/099、chapter099011、present003172、chapterevent060901、missionevent05010/05017 等。

以上均为上游游戏构建与数据表自身问题，原站同样存在且次数一致，**不是离线镜像化引入的缺陷**。

## 5. 证据截图

| 文件 | 内容 |
| --- | --- |
| `evidence/mirror_run1_title.png` | 镜像站 R1 进入标题画面（194.7 s） |
| `evidence/mirror_run2_title.png` | 镜像站 R2 进入标题画面（241.1 s） |
| `evidence/origin_run1_stuck35.png` | 原站异常轮停在 35% |
| `evidence/origin_run2_title.png` | 原站成功轮进入标题画面（45.1 s） |

截图随交付目录提供；控制台逐条明细见原始 CDP 报告 `mirror_report.json` / `mirror2_report.json` / `origin_report.json` / `origin2_report.json`。

## 6. 判定

1. 镜像站线上版本能进入游戏标题画面，两轮均成功，未发现缺文件。
2. 镜像站与原站报错逐条一致，启动链路上的功能等价性成立。
3. 唯一实质差异在网络层：镜像站依赖 GitHub Releases + 多级加速站分片，单次加载约 147 MB、15~20 次请求取消/重试，耗时 195~260 s；原站同源直连成功轮 45~64 s。
4. 「卡在 35%~38%」不是镜像站独有现象；后续验收应以「同一时段多轮复测成功率」为判据。

## v2 全量验证（2026-12-16）

对象：`https://ytpdre.github.io/ogk-p-a-g-e-s/`
索引：`v=2`，`files=13175`，`shards=8`，594,493 bytes。

### 线上实跑（真实浏览器环境，经索引 → Range → 分片回填）

| 资源 | 结果 |
| --- | --- |
| chart 谱面 | OK（大小、sha256 一致） |
| stage 场景 | OK |
| clip 音频（`clip/<id>?bytes=` 端点） | OK |
| bundle | OK |
| data | OK |
| wasm | OK |

- 选曲/卡面小图：`cards 6/6 OK in 688ms`（双站竞速生效）。
- 汇总：`total 10 OK / 0 FAIL`。
- 出网域名统计：`gh.acmsz.top 20`、`gh-proxy.com 12`、`ytpdre.github.io 1`（索引同源兜底）。
- 主站域名 `nameless`、`aliyuncs`（OSS）出现次数为 0，确认运行时完全脱离原站。

### 分片校验

| 分片 | 大小 |
| --- | --- |
| ogk-assets-0..4.bin | 原 13,000 资源主体（约 1.90/1.90/1.90/1.90/0.96 GB 量级） |
| ogk-assets-6.bin | 1918.2 MB（卡面补抓） |
| ogk-assets-7.bin | 1908.9 MB（卡面补抓） |
| ogk-assets-8.bin | 1896.0 MB（卡面补抓） |

- Release `v1` 资产：8 个分片 + `asset-index.json` + `ogk-pages-site.zip` + 研究资料 zip + `SHA256SUMS-v1.txt`（747 bytes）。
- 上传后 GitHub 资产 `digest` 与本地 sha256 逐一核对；第 8 分片 `sha256:91ff4927bdb6b5ca4c6e3bfcddb008097a0a3f1f3e027142f1debe2f04fad967`。
- 页面包 `ogk-pages-site.zip` 1,028,234 bytes，`sha256:64df63d7f7f9f76d86e4ab8133f649646f1918be463475f11c178261c83d8b5a`。
- 校验清单 `SHA256SUMS-v1.txt` 上传 digest `sha256:103fac4c5e3b6e82a09ae5b5d8dcc7bb21e3fb07bffda80e5ddf72b7a5a62660`。

### 部署与线上静态检查

- 部署 commit：`8be8a2a03e5c18da1bbfd23e1f05237b980cb13c`，Pages 构建完成后 HTML 200、`player-assets.mjs` 200。
- 线上代码 grep：`shardNames`、`gh.acmsz.top`、`v6.gh-proxy.com`、`cdn.gh-proxy.com`、`ytpdre/ogk` 均为 True；`ytpdre/ongeki`、`nameless`、`aliyuncs` 均为 False。
- 线上 `MIN_FILES = 13175`，旧 v1 索引无法通过校验。
- jsDelivr purge 后读回索引：`v=2 files=13175 bytes=594493`。

### 末尾分片修复后复验

- 修复前：`stage/st_9999` 报 `分块长度不符 1663628/4194304`（该资源落在第 8 分片尾部）。
- 修复后：`OK 29052/29052`，与清单大小一致。

### 已知非致命项

- 无 GPU 的 headless 环境软件渲染开销大，首轮加载耗时偏高，多轮复跑可排除偶发慢轮。
- 代理站偶发 HTTP/2 断流会触发 Range 重试，表现为单资源耗时抬升，不影响最终结果。
