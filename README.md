# ONGEKI WEB 离线镜像

原站：https://ongeki-web.nameless.ac.cn/

- 前端入口与播放器胶水代码：`index.html`、`web.mjs`、`entry.mjs`、`player-assets.mjs`
- 资源索引 `asset-index.json`：`shards` 为分片文件名，`files` 把资源路径映射为 `[分片序号, 偏移, 长度]`
- 全量资源（13000 个文件，约 8.6 GB）打包为 5 个分片，托管在 https://github.com/ytpdre/ongeki/releases/tag/v1
- `player-assets.mjs` 末尾注入离线分片传输层：拦截同源资源请求，按索引对 Release 分片发起 Range 请求，优先走 gh-proxy 加速站（gh.jsdelivr.fyi、github.fxxk.dedyn.io、gh-proxy.com），失败回退直连 GitHub

## 说明

本仓库不存放原始资源文件，只放索引与启动所需前端文件。分片读取依赖代理站的 CORS 与 Range 支持，更换代理站时修改 `player-assets.mjs` 中的 `PROXIES` 数组即可。
