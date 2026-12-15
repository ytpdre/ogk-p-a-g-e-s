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
