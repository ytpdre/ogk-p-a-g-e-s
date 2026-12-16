/* 卡面导出 PNG —— 把 div/img 层叠卡面合成为图片并下载。
 * 用法：window.saveCardAsPNG('#card-preview', '文件名')
 */
(function(){
  'use strict';

  function num(v){ return parseFloat(v) || 0; }

  async function exportCard(rootSel, filename){
    var root = typeof rootSel === 'string' ? document.querySelector(rootSel) : rootSel;
    if(!root) throw new Error('找不到卡面容器');
    // 卡面根：优先具体类，否则第一个子元素
    var card = root.querySelector('.mu3-card, .mai-card, .chu-card') || root.firstElementChild;
    if(!card) throw new Error('找不到卡面');

    var cr = card.getBoundingClientRect();
    var m = new DOMMatrix(getComputedStyle(card).transform || 'none');
    var scale = m.a || 1;
    // 导出分辨率：设计尺寸的 2 倍（清晰），设计尺寸 = 显示尺寸 / scale
    var EXPORT = 2;
    var W = Math.round(cr.width / scale * EXPORT);
    var H = Math.round(cr.height / scale * EXPORT);

    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#000';
    ctx.clearRect(0,0,W,H);
    var kx = EXPORT / scale; // 从"相对设计坐标"到导出像素

    // 收集所有需要绘制的元素：img + 文本 div，按 z-index 排序
    var items = [];
    function collect(el){
      var cs = getComputedStyle(el);
      if(cs.display === 'none' || cs.visibility === 'hidden') return;
      if(el.tagName === 'IMG'){
        var r = el.getBoundingClientRect();
        items.push({
          type:'img', el:el,
          x:(r.left-cr.left)/scale, y:(r.top-cr.top)/scale,
          w:r.width/scale, h:r.height/scale,
          z:num(cs.zIndex), op:num(cs.opacity||1)
        });
      } else if(el.children.length === 0 && el.textContent.trim()){
        // 叶子文本节点
        var r2 = el.getBoundingClientRect();
        if(r2.width>0 && r2.height>0){
          items.push({
            type:'text', el:el, text:el.textContent.trim(),
            x:(r2.left-cr.left)/scale, y:(r2.top-cr.top)/scale,
            w:r2.width/scale, h:r2.height/scale,
            z:num(cs.zIndex), op:num(cs.opacity||1), cs:cs
          });
        }
      }
      for(var i=0;i<el.children.length;i++) collect(el.children[i]);
    }
    collect(card);
    items.sort(function(a,b){ return a.z - b.z; });

    // 依次绘制
    for(var j=0;j<items.length;j++){
      var it = items[j];
      ctx.globalAlpha = isNaN(it.op)?1:it.op;
      if(it.type === 'img'){
        var im = it.el;
        if(!im.complete || im.naturalWidth===0) continue;
        try{
          ctx.drawImage(im, it.x*kx, it.y*kx, it.w*kx, it.h*kx);
        }catch(e){}
      } else {
        var c = it.cs;
        var fs = num(c.fontSize) * kx;
        if(fs <= 0) continue;
        ctx.font = (c.fontWeight||'400')+' '+fs+'px '+(c.fontFamily||'sans-serif');
        ctx.fillStyle = c.color || '#000';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(it.text, (it.x + it.w/2)*kx, (it.y + it.h/2)*kx, it.w*kx);
      }
    }
    ctx.globalAlpha = 1;

    var data = cv.toDataURL('image/png');
    var a = document.createElement('a');
    a.href = data;
    a.download = filename || ('card-' + Date.now() + '.png');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return {w:W, h:H, layers:items.length, bytes:data.length};
  }

  window.saveCardAsPNG = exportCard;
  window.__cardExportReady = true;
})();
