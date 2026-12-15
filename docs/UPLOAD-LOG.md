# 研究档案上传说明

- 归档日期：2026-12-16
- 上游任务：把 https://ongeki-web.nameless.ac.cn/ 全量离线镜像到 GitHub Pages
- 需求：「所有思考、所有研究也上传到仓库里」

## 一、落库位置

| 位置 | 内容 |
| --- | --- |
| 页面仓库 `ytpdre/ogk-p-a-g-e-s` → `docs/` | 研究文档 6 篇 |
| 页面仓库 `ytpdre/ogk-p-a-g-e-s` → `research/` | 索引、脚本归档、证据文件 |
| 资源仓库 `ytpdre/ongeki` → Release `v1` | `ogk-research-docs.zip`（打包副本，作为补充资料） |

- 提交 1：`18250bf` — 归档 39 个文件（文档 7 + 脚本 23 + 证据 9），根 README 增加「过程档案」入口
- 提交 2：`4460219` — 补充 Release 资产清单（`ogk-research-docs.zip`）

## 二、目录结构

```
docs/
  RESEARCH.md          研究记录：问题拆解 / 站点结构调查 / 抓取 / 托管 / 传输层 / 验证方法 / 改进项
  DECISIONS.md         10 条决策记录（选项、依据、代价）
  TROUBLESHOOTING.md   11 条踩坑与修复
  VERIFICATION.md      镜像站与原站各 2 轮逐条对比数据
  TIMELINE.md          过程时间线
  ARTIFACTS.md         产物清单、字节数、校验方式、复现步骤
research/
  README.md            研究材料索引
  tools/               23 个脚本：抓取、打包、校验、部署、传输层测试
  evidence/            4 张验收截图 + 4 份 CDP 控制台报告
```

## 三、Release 补充资料

| 项 | 值 |
| --- | --- |
| 资产名 | `ogk-research-docs.zip` |
| 大小 | 5,005,974 字节 |
| sha256 | `cb55a605a2e8df80d92d5e450959e4f404681b9f5ec48454a9db0dea2b076bc8` |
| GitHub digest | 与本地 sha256 一致（已核对） |
| 下载可用性 | gh.jsdelivr.fyi、gh-proxy.com 的 Range 请求均返回 206；本环境直连 github.com 不可用，与先前调查结论一致 |

下载地址：https://github.com/ytpdre/ongeki/releases/download/v1/ogk-research-docs.zip

## 四、验收

| 检查项 | 结果 |
| --- | --- |
| 仓库文件可达性 | `docs/*.md`、`research/README.md`、`research/tools/*`、`research/evidence/*` 经 raw.githubusercontent 返回 200 |
| jsDelivr 可达性 | `cdn.jsdelivr.net/gh/ytpdre/ogk-p-a-g-e-s@main/docs/RESEARCH.md` 返回正文；证据 PNG 完整取回 |
| Pages 发布状态 | 最新构建 `built`，无 error，commit 指向 `18250bf` |
| 镜像站可用性 | `https://ytpdre.github.io/ogk-p-a-g-e-s/index.html` 返回 200，经加速站访问返回 200 |
| 敏感信息 | 全目录扫描 `ghp_` / `github_pat_` / `Bearer ghp` / `GHT=gh`，仓库内无任何令牌值；脚本统一从环境变量 `GHT` 读取 |

## 五、备注

1. 上传过程中部分 raw 请求在本环境出现连接重置，重试后均返回 200；属本地网络抖动，非仓库侧问题。
2. `asset-index.sample.json` 未入库，索引本体已随站点发布，避免仓库重复存放。
3. 本轮使用过的 GitHub 令牌曾在聊天中明文出现，请到 GitHub Settings → Developer settings → Personal access tokens 撤销并重新生成。
