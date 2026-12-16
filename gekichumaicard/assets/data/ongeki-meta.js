/* O.N.G.E.K.I. (MU3) gallery constants.
 * Data is built by Web/tools/rebuild-mu3-data.py into Web/assets/data/mu3-*.json.
 * Style follows Web/Web素材/design.md: gold / midnight art-deco chrome only;
 * game colours (attribute icons, rarity frames) stay inside the card canvas.
 */
(function () {
  'use strict';

  window.ONGEKI_META = {
    game: 'O.N.G.E.K.I.',
    gameSlug: 'ongeki',
    gameTitle: '音.击.',
    title: '音.击. 卡面档案',
    total: 2892,
    price: 6,
    perPage: 24,
    /* 列表页与详情页都使用构建期 JSON（2892 张卡无法在运行时逐张抓 XML）；
     * xmlRoot 仅为历史兼容保留，当前没有任何脚本再读取 XML。 */
    dataUrl: './assets/data/mu3-cards.json?v=6',
    skillsUrl: './assets/data/mu3-skills.json?v=4',
    missingUrl: './assets/data/mu3-missing.json?v=5',
    resRoot: window.ASSET_BASE + '/WebAssets/Resources_MU3/',
    xmlRoot: './WebAssets/XML_MU3/',
    assets: {
      thumb: 'CardmakerPack/UI_Card/S/UI_Card_{id}_S.webp',
      chara: 'CardmakerPack/UI_Card_Chara/P/UI_Card_Chara_{id}_P.webp',
      mask: 'CardmakerPack/UI_Card_Chara_Mask/Base/UI_Card_Chara_Mask_{id}.webp',
      cardHolo: 'CardmakerPack/UI_Card_Holo/Base/UI_Card_Holo_{id}.webp',
      rights: 'CardmakerPack/UI_Rights/Base/UI_Rights_{rightsId}.webp',
      specialPrint: 'CardmakerPack/UI_Card_SpecialPrint/Base/UI_Card_SpecialPrint_{id}.webp'
    },
    starCaps: { N: 11, R: 5, SR: 5, SRPlus: 5, SSR: 5 },
    rarities: [
      { id: 'N', label: 'N' },
      { id: 'R', label: 'R' },
      { id: 'SR', label: 'SR' },
      { id: 'SRPlus', label: 'SR+' },
      { id: 'SSR', label: 'SSR' }
    ],
    attributes: [
      { id: 'Fire', label: 'Fire' },
      { id: 'Aqua', label: 'Aqua' },
      { id: 'Leaf', label: 'Leaf' }
    ],
    sortOptions: [
      { id: 'id', label: '卡号顺序' },
      { id: 'rarity', label: '稀有度' },
      { id: 'name', label: '卡名' },
      { id: 'attack', label: '攻击力' }
    ],
    kaikaModes: [
      { id: 'normal', label: '普通' },
      { id: 'kaika', label: '解花' },
      { id: 'chokaika', label: '超解花' }
    ],
    showControls: [
      { id: 'kaika', label: '解花 / 超解花', default: true },
      { id: 'rarityAttribute', label: '稀有度 / 属性', default: true },
      { id: 'skillFrame', label: '技能框', default: true },
      { id: 'charaName', label: '角色名', default: true },
      { id: 'grade', label: '年级标', default: true },
      { id: 'userName', label: '用户名', default: true },
      { id: 'qrcode', label: '二维码', default: true },
      { id: 'stars', label: '星星 / MAX 攻击力', default: true },
      { id: 'bgBorders', label: '背景边框', default: true, hidden: true }
    ],
    watermark: 'SAMPLE',
    priceLabel: '￥6 / 张'
  };
})();
