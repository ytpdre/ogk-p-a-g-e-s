# ONGEKI WEB 离线镜像：研究记录

> 本文记录本次「把 https://ongeki-web.nameless.ac.cn/ 全量离线本地化到 GitHub Pages」任务中，实际采用的调查路径、判定依据、参数选择与放弃方案。所有数字均来自本任务的实测输出，不含推测值。
> 记录时间：2026-12-15 ~ 2026-12-16

## 1. 问题拆解

原始需求是一条：「把站点全量搬到 `ytpdre.github.io/ogk-p-a-g-e-s`，大文件放 Releases，线上要跟原站一样能跑」。

拆成 5 个必须分别成立的技术命题，任一不成立则整体失败：

| # | 命题 | 判据 |
| --- | --- | --- |
| P1 | 资源全集可枚举 | 能从站点自身声明的清单拿到完整资源路径 + 大小 + 哈希 |
| P2 | 资源可全量取回 | 8 GB 级数据在合理时间内下载并逐文件校验通过 |
| P3 | 资源可托管 | 在 GitHub 单文件 100 MB 与仓库体积限制下仍能被页面按需读取 |
| P4 | 页面可改写 | Unity 胶水代码与 HTML 中的绝对路径、域名校验可被离线化改造而不破坏构建 |
| P5 | 行为可等价 | 镜像站与原站进入同一画面，控制台报错逐条一致，无新增 404 / 未捕获异常 |

## 2. 站点结构调查（支撑 P1 / P4）

### 2.1 入口与构建产物

- 入口页 `index.html` 内联了样式与引导逻辑，其中存在以 `/Build/parts/` 开头的绝对路径引用。这类绝对路径在 `https://ytpdre.github.io/ogk-p-a-g-e-s/` 这种子路径部署下会指向域名根，必然 404 —— 这是「整站静态拷贝」失败的第一个必然原因。
- 构建产物由 `Build/parts/catalogue-fc26c38ef5941d35eeed2f28` 描述，这是一个清单文件，列出全部资源的相对路径、字节大小与 sha256。**它是整个任务唯一的权威事实来源**，后续抓取、打包、校验全部以它为准，不自行遍历目录猜测。
- 播放器侧由 `player-assets.mjs` 承担资源加载，这是注入离线传输逻辑的最佳位置：它在同源 fetch 层之下、Unity 运行时之上，改动它不需要触碰 `.wasm` / `.data` 构建产物。

### 2.2 资源访问规则（调查中确认的三个例外）

清单里的路径不等于可直接 GET 的 URL，实测发现三类特殊规则：

1. **音频走端点而非静态文件**：音频资产通过 `clip/<编号>?bytes=<大小>` 形式取回，直接按静态路径请求会失败。
2. **Brotli 分片**：形如 `*-br-*` 的资源返回的是 Brotli 压缩流，需解压后比对清单声明的原始大小才算校验通过。
3. **带版本哈希的路径**：清单 `objectVersions` 段中的资源实际抓取地址是 `path-v-<hash>`，但落盘必须还原为规范路径，否则索引键与运行时请求路径对不上。

这三条如果漏掉，表现不是报错，而是「文件数对了但页面缺资源」，属于必须靠清单逐一比对才能发现的隐性缺陷。

### 2.3 源站与 OSS 的差异

- 源站有 UA / Referer 要求，且限速大约 200 KB/s 量级，按此速率跑完 8.6 GB 不可接受。
- 页面实际使用的 `assetBase` 指向阿里云 OSS（`ong-web-a000-...oss-cn-hangzhou.aliyuncs.com/webgl/v1/...`），同一批资源在 OSS 上可达数十 MB/s。
- **结论：以 OSS 为主路径，源站只用于获取清单与校验一致性**。这是本次耗时从「不可行」变为「可行」的关键判断。

## 3. 抓取与校验（支撑 P2）

流程：解析 catalogue → 生成待抓清单 → 并发下载 → 逐文件 sha256 比对 → 记录失败项并重试。

- 记录到的失败/重下项单独落盘（`dl2_failed.json`），逐个补抓，不做「整体重跑」。
- Brotli 资源先解压到声明大小再校验。
- 最终结果：**13,000 个资源 / 约 8.6 GB，全部通过清单校验**。

## 4. 托管方案设计与取舍（支撑 P3）

GitHub 的硬约束：单文件 100 MB、仓库不建议承载 GB 级二进制历史。而页面启动实际需要读取约 147 MB，全量 8.6 GB。

### 4.1 落选方案

| 方案 | 落选原因 |
| --- | --- |
| 直接提交到仓库 | 8.6 GB 全部进 git 历史，仓库臃肿且无法用 CDN 按需读取 |
| 拆成数百个小文件放仓库 | 单文件虽合规，但 13,000 次请求在 GitHub Pages 上不可接受 |
| 全部交给 jsDelivr 拉 Releases | jsDelivr 对 Release 资产取回能力不稳定，且大文件不支持 Range |

### 4.2 采用方案：分片 + 索引 + Range

1. 按清单顺序，把全部资源字节流拼成 5 个分片：`ogk-assets-1..5.bin`（1.9 GB ×4 + 958 MB ×1）。单个分片体积控制在 GitHub Release 单资产限制之内。
2. 生成 `asset-index.json`（583 KB）：`files[路径] = [分片号, 偏移, 长度]`，另有 `shards[]` 记录每个分片总长。运行时一次索引加载即可定位任意资源。
3. 运行时按 Range 读分片：资源前缀命中 → 查索引 → 对 `releases/download/v1/ogk-assets-N.bin` 发 `Range: bytes=off-(off+len-1)` → 回填 200/206 响应给 Unity。**Unity 侧零改动**。

这一方案把「13,000 个文件」压成「5 个资产」，同时保留随机访问能力，是本次架构的核心。

## 5. 传输层实现细节（支撑 P4）

注入位置：`player-assets.mjs` 末尾。

| 机制 | 参数 / 做法 | 目的 |
| --- | --- | --- |
| 索引多源加载 | jsDelivr CDN → raw.githubusercontent → 同源，带重试与 `files`/`shards` 结构校验 | Pages 域名读取 583 KB JSON 时多次出现截断，不能只依赖同源 |
| 分片读取缓存 | 4 MB block 缓存 | 大量小资源落在同一 block 时只发一次 Range 请求，把请求数从万级压到百级 |
| 代理回退链 | `gh.jsdelivr.fyi` → `github.fxxk.dedyn.io` → `gh-proxy.com` → 直连 GitHub，45 s 超时、按健康度降权 | 单个加速站不可用时自动切换，不中断加载 |
| Range 透传 | 回填 206 与 `content-range` | 保持与真实静态服务器一致的下游语义 |
| 未命中回退 | 索引没有的路径 → 带项目前缀的同源静态路径 | 让 `index.html`、字体、入口图等小文件走 Pages 本身 |

## 6. 部署路线（支撑 P4）

- `dulwich` 本地推送曾出现超时且远端 ref 未更新，说明该路线在本环境不可靠，**放弃**。
- 改用 GitHub REST Git Data API：逐文件建 blob → 建 tree → 建 commit → 更新 `refs/heads/main` → 调 Pages API 开启发布。每次都是原子提交，可回滚，且能从返回体确认 ref 真的动了。
- 后续所有仓库写入（含本次研究文档）都复用这条路线。

## 7. 等价性验证方法（支撑 P5）

原则：**单轮结果不能定性**。软件渲染环境下同一站点的加载耗时会大幅波动，因此镜像站与原站各跑 2 轮，且逐条比对控制台条目而不是只数条数。

判定标准（本次确立）：

1. 能否进入同一画面（标题画面），看 canvas 可见性与加载层是否隐藏；
2. 控制台 error / warning 是否**逐条一致**（内容、次数），而不是数量接近；
3. 未捕获异常与 404 必须为 0；
4. 出现慢轮时，必须以「同时段多轮成功率」判断，不能以单轮截图判定缺陷。

结果详见 [VERIFICATION.md](VERIFICATION.md)。

## 8. 本次调查中最有价值的三个发现

1. **清单是唯一真相**：站点自己声明的 catalogue 才是资源全集，任何目录遍历都会漏掉 `objectVersions`、`clip/`、`-br-` 三类特例资源。
2. **速度瓶颈不在源站，而在「用哪个域名取」**：同一批资源，OSS 与源站速率差两个数量级，先做这一步调查省掉了数小时。
3. **报错一致 ≠ 站点正常，但报错不一致一定有问题**：最终采用「逐条比对控制台条目」作为验收手段，才能把上游构建缺陷与镜像引入的缺陷区分开。

## 9. 若重做一次的改进项

1. 索引体积可以再压缩（去重路径前缀 + 改用数组而非对象键），减少首屏 JSON 体积。
2. 分片可切成更小块（例如 512 MB ×17），配合更细粒度的 Range 与 CDN 友好度，缩短首屏启动时间。
3. 加速站链当前直连 github.com 基本失败，应改为「多加速站 + 自建对象存储」双通道。
4. 抓取阶段可以引入断点续传清单，避免单点失败导致整批重跑（本次是靠单文件重试兜住的）。

## 开源生态调研：加速站与抓取方案（2026-12-16）

### 一、GitHub 文件加速站（gh-proxy 生态）

- 上游事实标准是 **hunshcn/gh-proxy**（约 9.1k stars、2.4k forks，MIT），提供 Python 版与 Cloudflare Workers 单文件版；公共实例 `gh-proxy.com` 即基于它，`gh.acmsz.top`、`gh.monlor.com`、`v6.gh-proxy.com`、`cdn.gh-proxy.com` 同属该实现或其托管变体。
- 其他形态：`ghproxy.net` / `ghproxy.cn`（另一套公共聚合）、`gh.jsdelivr.fyi`（jsDelivr 系）、`github.fxxk.dedyn.io`（自建反代）。
- 社区清单（如 `lzwme/blog-examples` 的 ghproxy-sites）只能作为候选池，站点存活率波动大，必须实测筛选。
- 实测硬门槛：`Range` 返回 206 且带 CORS，才能进入浏览器分片兜底链。`ghproxy.net`、`gh-proxy.net` 对 Release 资产返回 200 整包或非二进制内容，仅可用于 raw 索引；`gh.llkk.cc`、`github.moeyy.xyz`、`gh.scy.ink`、`ghfast.top`、`ghfile.geekertao.top`、`gh.ddlc.top`、`gh.idayer.com` 等实测 DNS 失败、超时或 401/403/429，未纳入。

### 二、整站抓取方案

- 社区最常用：`wget --mirror`（命令行首选）、HTTrack（GUI）、ArchiveBox（WARC 归档）、single-file（单页存档）、Playwright/CDP 脚本（现代 JS 站点）。
- 本次结论：Unity WebGL 站点的资源不在 HTML 里，而是运行时按 catalogue 清单加载，且音频走 `clip/<id>?bytes=` 端点、卡面走 `cards/` 与 `Build/parts/illust-*`。`wget/HTTrack` 这类链接爬取工具**必然漏抓**，ArchiveBox/WARC 也无法还原运行时资源关系。
- 因此采用「清单驱动抓取」：以 `catalogue` 声明的 13,175 项（路径 + 大小 + sha256）为准，从页面实际使用的 OSS 源多线程直取并逐文件校验，等价于自建 aria2 式下载器但带校验与特例规则。这是与社区通用工具的本质差异，也是本次能拿到 100% 覆盖的原因。

### 三、兜底链设计依据

- 单站不可靠（HTTP/2 断流、Range 取消、限流），故 7 个实测可用站按健康度动态排序 + 直连 GitHub 兜底。
- 小切片（≤2 MB，选曲/卡面图）对最健康两站并发竞速，规避单站 5xx 导致的「选曲图片暂时无法加载」。
- 索引加载同样多源化，并以 `files >= 13175` 拒绝旧版索引（v1 只有 13,000 项、缺卡面资源）。

## 完全离线化到镜像站点：可用开源项目调研（2026-12-16）

> 面向本项目（Unity WebGL 站点 13,175 资源 / 约 14 GB，Pages 页面 + Release 分片 + 多镜像兜底）的选型评估。
> 已排除「只适用于纯静态博客」的方案，重点标注可直接借鉴或补强的部分。

## 一、整站镜像与网页归档

| 项目 | 定位 | 对本项目价值 | 结论 |
| --- | --- | --- | --- |
| ArchiveBox | 自托管归档全家桶，内置 Chromium/wget/yt-dlp，输出 HTML、PDF、截图、WARC | 抓取速度快慢不是关键，价值在 WARC 存证：可把每次线上验收的 HAR/WARC 落盘，日后复现 | 部分采用（只用于存证，不用于抓资源） |
| SingleFile (CLI) | 单页压成一个自包含 HTML | 对 catalogue 驱动的 WebGL 站完全无效（资源是运行时按清单拉的） | 不采用 |
| wget / wget2 / HTTrack | 递归爬链接 | 抓不到 Build/*.data、clip/<id>?bytes= 这类非链接资源；只能作为兜底补几个 HTML/CSS | 不采用为主路径 |
| Browsertrix Crawler | Docker 化浏览器爬虫，产出 WARC/WACZ | 适合"页面级"保真存档，不适合 14 GB 二进制资源 | 可选存证 |
| pywb | WARC 重放服务器 | 若要做"时间点存档站"可作二级站点 | 备选 |
| wabac.js | 浏览器端归档重放 | 可让镜像站支持"打开某个 WARC 快照" | 备选 |
| WARCIT | 目录 → WARC 打包 | 把已抓好的资源目录打成 WARC，用于长期保存 | 备选 |
| monolith | 单文件 HTML + 内嵌资源 | 同 SingleFile | 不采用 |

## 二、抓取引擎（关键差异所在）

| 项目 | 定位 | 与本项目关系 |
| --- | --- | --- |
| **PlatoMml/HtmlGameDownloader** | 专抓 HTML5 / Unity WebGL / Flash 网页游戏离线下载，三层引擎：① 静态解析 HTML/CSS/JS（含 JS 拼接还原 `buildUrl + "/x.loader.js"`）② 路径镜像（本地目录结构 == URL 结构）③ **运行时懒补漏**（本地起 HTTP 服务，浏览器要什么就回源抓什么） | **最贴合本项目的思路参照**。其文档明确写"只做第 1 层时，Unity 的 Build/*.data.br 全部抓不到"。我们的实现等价于「清单驱动 + 校验」，其第 ③ 层正好补我们的盲区：清单外的漏网资源（如动态拼接 URL、二次请求的音频） |
| Crawl4AI | AI 友好爬虫，自动发现链接、输出 Markdown/JSON | 适合抓数据，不适合抓二进制资源 | 
| Crawlee | Node/Python 爬虫框架，带指纹与并发队列 | 若源站有反爬，可用其反向代理+指纹能力 | 
| Scrapy + scrapy-playwright | Python 行业标准 | 大规模调度可参考，但本项目自写多线程已够用 | 
| aria2 | 多连接下载 + 断点续传 | 抓取阶段可替换自写下载器，支持 `-x16 -s16` 与 `--continue`，对 OSS 提速明显 | **建议采纳** |
| rclone | 多后端同步（S3/R2/B2/本地） | 若上二级对象存储，用它做镜像同步 | 建议采纳（若上 R2/B2） |

## 三、分发与加速

| 项目 | 说明 | 结论 |
| --- | --- | --- |
| hunshcn/gh-proxy | gh-proxy 事实标准，MIT，Python 版 + Cloudflare Workers 版，公共实例众多 | 已作为兜底链来源 |
| asjdf/ghproxy | Cloudflare Workers 版 gh-proxy（支持 api/release/archive/clone，带 edge caching） | **建议自建**：公共站健康度不可控，自建 Worker 可固定为第一优先级 |
| jsDelivr | npm/GitHub 文件 CDN | 已用于索引与小文件多源 |
| Cloudflare Pages / Vercel / Netlify | 免费静态托管，单文件上限较宽松 | 可作为备用页面托管，摆脱单点 Pages |
| IPFS (kubo) + Pinning（Pinata/web3.storage 类） | 内容寻址，可分片 pin，抗审查 | **建议做二级备份**：把 8 个分片 pin 一遍，获得与 GitHub 无关的第三条取回路径 |

## 四、大文件搬运与校验

| 项目 | 说明 | 结论 |
| --- | --- | --- |
| MrR0b0X/Download-Resumer（GitHub Actions 工具集） | aria2c 断点续传 + 自动压缩/分卷 + sha256sum -c 兼容校验 + 每 Release 附恢复说明 | 与本项目 `SHA256SUMS-v1.txt` + 分卷做法一致，可借鉴其"恢复说明"与 workflow 化 |
| git-annex | 大文件内容寻址 + 多副本位置追踪 | 适合管理 14 GB 资产的多地副本，但学习成本高 | 备选 |
| split + sha256sum | 最朴素的分卷与校验 | 已采用 | 
| GitHub Action 限制 | 单任务 6 小时、单 Release 附件 2 GB（官方文档口径） | 佐证必须分片（我们每片 <1.91 GB） |

## 五、对本项目的落地建议（按性价比排序）

1. **自建 Cloudflare Worker 版 gh-proxy 作为第一优先级**：把 `gh.acmsz.top` 之类公共站从"主用"降为"备用"，消除第三方站点下线/限流风险。代码即 `asjdf/ghproxy` 或 `hunshcn/gh-proxy` 的 Workers 分支。
2. **引入"运行时懒补漏"作为清单外兜底**：参考 HtmlGameDownloader 第 ③ 层，在 `player-assets.mjs` 未命中索引时，除回退同源静态路径外，增加"记录未命中路径 + 可选二次回源"，用真实游玩日志发现清单漏项，而不是靠猜。
3. **IPFS 分片 pin 作第三条取回路径**：与 GitHub Release、自建 Worker 三方并存，任一失效仍可起站。
4. **抓取阶段换 aria2 多连接**：对仍可用的源站补漏时，速度提升明显，且天然支持断点续传。
5. **归档存证用 WARC**：每轮验收产出 HAR/WARC，落 `research/evidence/`，比截图更可复现。

## 六、与用户提供清单（help-agent.md）的差异

- 该清单聚焦"抓取 → 打包 → Release"的通用链路（ArchiveBox / SingleFile / wget / Crawl4AI / Crawlee / Scrapy / action-gh-release），对**纯静态站与数据站**成立。
- 但其"sitemap 式爬链接"对 Unity WebGL 站会**系统性漏抓**：本项目实测只做静态解析时 `Build/*.data.br` 类资源全军覆没，必须靠 catalogue 清单 + 运行时回源。
- 该清单未涉及本项目最吃紧的两件事：**超 2 GB 资产的分片托管与 Range 回填**、**多镜像站失败降级**。这两点才是"完全离线可用"的真正瓶颈。
