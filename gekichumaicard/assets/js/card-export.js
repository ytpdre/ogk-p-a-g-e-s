/* 卡面导出 PNG —— 与屏幕显示像素级一致，再整体放大导出。
 * 关键：真正带 transform:scale() 的是内层 canvas 元素，不是卡面根。
 * 所有坐标/字体统一用"屏幕显示值 × EXPORT"，保证文字与图层不错位。
 * 用法：window.saveCardAsPNG('#card-preview', '文件名')
 */
(function(){
  'use strict';
  function num(v){ var n=parseFloat(v); return isFinite(n)?n:0; }

  async function exportCard(rootSel, filename){
    var root = typeof rootSel === 'string' ? document.querySelector(rootSel) : rootSel;
    if(!root) throw new Error('找不到卡面容器');
    var card = root.querySelector('.mu3-card, .mai-card, .chu-card') || root.firstElementChild;
    if(!card) throw new Error('找不到卡面');

    // 找承载缩放的 canvas 元素（.mai-card__canvas / .mu3-card__canvas / .chu-card__canvas）
    var stage = card.querySelector('[class*="__canvas"]') || card;
    var sr = stage.getBoundingClientRect();          // 屏幕显示尺寸（已含 transform）
    if(sr.width < 1 || sr.height < 1) throw new Error('卡面尺寸异常');

    var EXPORT = 3;                                  // 导出放大倍数
    var W = Math.round(sr.width * EXPORT);
    var H = Math.round(sr.height * EXPORT);
    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    // 先铺卡面底色（如音击 rgb(13,13,24)），否则半透明背景层会显示为纯黑
    var cardBg = getComputedStyle(card).backgroundColor;
    if(cardBg && cardBg !== 'rgba(0, 0, 0, 0)' && cardBg !== 'transparent'){
      ctx.fillStyle = cardBg; ctx.fillRect(0,0,W,H);
    } else {
      ctx.clearRect(0,0,W,H);
    }

    // 取 stage 的有效缩放：computed fontSize 是 CSS 声明值，显示时被 transform 压缩。
    // 用 stage 的 matrix 求缩放（它自身 transform 含 scale）。
    var sm = new DOMMatrix(getComputedStyle(stage).transform || 'none');
    var stageScale = Math.abs(sm.a) || 1;

    var items = [];
    function collect(el){
      var cs = getComputedStyle(el);
      if(cs.display === 'none' || cs.visibility === 'hidden' || num(cs.opacity) === 0) return;
      var r = el.getBoundingClientRect();
      // 相对 stage 显示区左上角的显示坐标
      var rx = r.left - sr.left, ry = r.top - sr.top;
      if(el.tagName === 'IMG'){
        if(r.width>0 && r.height>0)
          items.push({t:'img',el:el,x:rx,y:ry,w:r.width,h:r.height,z:num(cs.zIndex),op:num(cs.opacity||1)});
      } else if(el.children.length === 0 && el.textContent.trim() && r.width>0 && r.height>0){
        // 字体显示尺寸 = CSS fontSize × stage缩放；导出再 × EXPORT
        items.push({t:'text',text:el.textContent.trim(),x:rx,y:ry,w:r.width,h:r.height,
          z:num(cs.zIndex),op:num(cs.opacity||1),
          fs:num(cs.fontSize)*stageScale, fw:cs.fontWeight||'400', ff:cs.fontFamily||'sans-serif',
          color:cs.color||'#000', align:cs.textAlign||'center', ls:num(cs.letterSpacing)});
      }
      for(var i=0;i<el.children.length;i++) collect(el.children[i]);
    }
    collect(stage);
    // 按 z-index 升序绘制（同层级保持 DOM 顺序）
    items.sort(function(a,b){ return a.z - b.z; });

    for(var j=0;j<items.length;j++){
      var it = items[j];
      ctx.globalAlpha = isNaN(it.op)?1:it.op;
      if(it.t === 'img'){
        var im = it.el;
        if(!im.complete || im.naturalWidth===0) continue;
        try{ ctx.drawImage(im, it.x*EXPORT, it.y*EXPORT, it.w*EXPORT, it.h*EXPORT); }catch(e){}
      } else {
        var fs = it.fs * EXPORT;
        if(fs <= 0) continue;
        ctx.font = it.fw + ' ' + fs + 'px ' + it.ff;
        ctx.fillStyle = it.color;
        ctx.textBaseline = 'middle';
        ctx.textAlign = it.align === 'left' ? 'left' : (it.align === 'right' ? 'right' : 'center');
        var tx = it.align === 'left' ? it.x*EXPORT : (it.align === 'right' ? (it.x+it.w)*EXPORT : (it.x+it.w/2)*EXPORT);
        var ty = (it.y + it.h/2) * EXPORT;
        ctx.fillText(it.text, tx, ty, it.w*EXPORT);
      }
    }
    ctx.globalAlpha = 1;

    var data = cv.toDataURL('image/png');
    var a = document.createElement('a');
    a.href = data;
    a.download = filename || ('card-' + Date.now() + '.png');
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    return {w:W, h:H, layers:items.length, bytes:data.length};
  }

  window.saveCardAsPNG = exportCard;
  window.__cardExportReady = true;
})();
