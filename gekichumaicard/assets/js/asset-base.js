/* 图片资源基址：本地（Live Server / 127.0.0.1 / file:// / 局域网 IP）读仓库里的
 * ./WebAssets，正式站点（gekichumaicard.cn、*.vercel.app）走腾讯云 CDN。 */
(function () {
  'use strict';

  var host = location.hostname;
  var production = /(^|\.)gekichumaicard\.cn$/.test(host) || /\.vercel\.app$/.test(host);

  window.ASSET_BASE = production ? 'https://img.gekichumaicard.cn' : '.';
})();
