# 研究材料索引

本目录是 ONGEKI WEB 离线镜像任务的**过程档案**：不是交付说明，而是「怎么做出来的、为什么这么做、踩了哪些坑」的完整记录，随页面仓库一起版本化。

## 阅读顺序

| 顺序 | 文件 | 读它解决什么问题 |
| --- | --- | --- |
| 1 | [docs/RESEARCH.md](docs/RESEARCH.md) | 任务怎么拆的、站点结构是什么、方案怎么成的 |
| 2 | [docs/DECISIONS.md](docs/DECISIONS.md) | 10 个关键决策的选项、依据与代价 |
| 3 | [docs/TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md) | 11 个实际踩过的坑与修法 |
| 4 | [docs/VERIFICATION.md](docs/VERIFICATION.md) | 镜像站与原站各 2 轮的逐条对比数据 |
| 5 | [docs/TIMELINE.md](docs/TIMELINE.md) | 按小时还原的过程顺序 |
| 6 | [docs/ARTIFACTS.md](docs/ARTIFACTS.md) | 产物位置、字节数、校验方式、复现步骤 |

## 目录结构

```
docs/                研究文档（上述 6 篇）
research/tools/      抓取、打包、校验、部署、测试脚本归档
research/evidence/   验收截图与 CDP 控制台报告
```

## 一句话结论

8.6 GB / 13,000 个资源经「清单驱动抓取 → 5 分片 + JSON 索引 → 运行时 Range 读取」搬上 GitHub，页面与原站控制台报错逐条一致、无 404、无未捕获异常；差异只在网络层，加载耗时 195~260 s（原站成功轮 45~64 s）。

## 安全说明

本目录所有脚本一律从环境变量 `GHT` 读取 GitHub 令牌，仓库内**不含任何令牌值**。本任务中曾出现过的令牌请在使用后撤销并重新生成。
