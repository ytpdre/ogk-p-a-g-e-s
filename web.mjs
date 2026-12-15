import {addOptionArt, catalogue, packJobs, runJobs, configureAssets, installAudioTransport, installSongs, playerURLs, TransferBatch, download} from './player-assets.mjs?v=42da13edb8b0bbd82838db56';

const $ = selector => document.querySelector(selector);
const guest = $('#guest');
const guestGuide = $('#guide').textContent;
const newCanvas = $('#unity').cloneNode(false);
import * as entry from './entry.mjs?v=1f7fb55462098940cc67d59b';
let ready, busy = false;
entry.init(enter);
$('#retry').onclick = () => location.reload();
$('#full').hidden = !document.fullscreenEnabled;
$('#full').onclick = () => $('#player').requestFullscreen().catch(() => $('#unity').focus());

// The native panel owns its open state, including clicks on the canvas icon.
const mod = $('#mod');
let unity, modAvailable = false;
// Only the native player consumes these inputs. Pointer movement reports
// the current canvas coordinate, independent of CSS scale or pixel ratio.
// Releasing the mouse keeps the cabinet lever at its last position.
const player = $('#player');
const menuButtons = [$('#menu-left'),$('#menu-right')];
const heldMenus = new Map();
let queuedMenus = 0, mouseAxis = 2, dragId = null, battle = false, choosing = false;
const inputEnabled = () => unity && !player.hidden && mod.getAttribute('aria-pressed')!=='true';
function releasePointers() {
  heldMenus.clear();
  queuedMenus = 0;
  dragId = null;
  mouseAxis = 2;
  for (const button of menuButtons) button.classList.remove('down');
}
function endPointer(e) {
  const bit = heldMenus.get(e.pointerId);
  heldMenus.delete(e.pointerId);
  if (bit && ![...heldMenus.values()].includes(bit)) menuButtons[bit-1].classList.remove('down');
  if (e.pointerId===dragId) dragId = null;
}
function holdMenu(bit,e) {
  heldMenus.set(e.pointerId,bit);
  queuedMenus |= bit;
  menuButtons[bit-1].classList.add('down');
  e.currentTarget.setPointerCapture(e.pointerId);
  $('#unity').focus({preventScroll:true});
}
menuButtons.forEach((button,i)=>{
  button.addEventListener('pointerdown',e=>{
    if (e.button!==0 || !inputEnabled() || button.disabled) return;
    e.preventDefault();
    holdMenu(i+1,e);
  });
  button.addEventListener('contextmenu',e=>e.preventDefault());
  button.addEventListener('click',e=>{
    // A short keyboard / accessibility activation has no pointer events.
    if (e.detail===0 && inputEnabled()) queuedMenus |= i+1;
    $('#unity').focus({preventScroll:true});
  });
});
window.ongMenuInput = () => {
  let mask = queuedMenus;
  queuedMenus = 0;
  for (const bit of heldMenus.values()) mask |= bit;
  return mask;
};
window.ongMouseFader = () => {
  const sample = mouseAxis;
  mouseAxis = 2;
  return sample;
};
function readPointer(e) {
  if (e.pointerType!=='mouse') { mouseAxis = 2; return; }
  if (!battle || !inputEnabled() || e.target.id!=='unity' && e.pointerId!==dragId) return;
  const canvas = $('#unity');
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  const x = (e.clientX-rect.left)/rect.width, y = (e.clientY-rect.top)/rect.height;
  if (e.pointerId!==dragId && (x<0 || x>1 || y<0 || y>1 || x>.87 && y<.081)) return;
  if (e.type==='pointerdown' && e.button===0) {
    dragId = e.pointerId;
    canvas.setPointerCapture(dragId);
  }
  mouseAxis = Math.min(1,Math.max(-1,2*x-1));
}
player.addEventListener('pointermove',readPointer,{passive:true});
player.addEventListener('pointerdown',e=>{
  if (e.target.id!=='unity') return;
  // The printed labels and the small coloured switches are one target.
  if (choosing && inputEnabled() && e.button===0) {
    const r=e.target.getBoundingClientRect();
    const x=(e.clientX-r.left)/r.width, y=(e.clientY-r.top)/r.height;
    const bit=x>.14 && x<.44 ? 1 : x>.56 && x<.86 ? 2 : 0;
    if (y>.845 && y<.884 && bit) {
      holdMenu(bit,e);
      return;
    }
  }
  readPointer(e);
});
window.addEventListener('pointerup',endPointer,true);
window.addEventListener('lostpointercapture',endPointer,true);
window.addEventListener('pointercancel',e=>{
  const bit=heldMenus.get(e.pointerId);
  if (bit) queuedMenus &= ~bit;
  if (dragId===e.pointerId) mouseAxis=2;
  endPointer(e);
},true);
window.addEventListener('blur',releasePointers);
document.addEventListener('visibilitychange',()=>{ if (document.hidden) releasePointers(); });
window.addEventListener('keydown',e=>{
  if (e.repeat || !inputEnabled() || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code==='KeyQ' || e.code==='KeyE') menuButtons[Number(e.code==='KeyE')].classList.add('down');
});
window.addEventListener('keyup',e=>{
  if (e.code==='KeyQ' || e.code==='KeyE') menuButtons[Number(e.code==='KeyE')].classList.remove('down');
});
window.ongModState = open => {
  releasePointers();
  for (const button of menuButtons) button.disabled = open;
  modAvailable = true;
  mod.disabled = !unity;
  mod.setAttribute('aria-pressed',String(open));
  mod.querySelector('span').textContent = open ? '关闭 MOD' : '打开 MOD';
};
function toggleMod() {
  if (!unity || !modAvailable || $('#player').hidden) return;
  $('#unity').focus({preventScroll:true});
  unity.SendMessage('OngekiModRuntime','ToggleWebMenu');
}
mod.onclick = toggleMod;
window.addEventListener('keydown', event => {
  if (event.code !== 'KeyM' || event.ctrlKey || event.metaKey || event.altKey ||
      event.isComposing || event.target?.closest?.('input,textarea,[contenteditable]') ||
      !unity || $('#player').hidden) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (!event.repeat) toggleMod();
}, true);

function progress(text, fraction, note='') {
  $('#status').textContent = text;
  $('progress').value = fraction;
  $('#percent').textContent = Math.round(fraction * 100) + '%';
  $('#detail').textContent = note;
}
function problem(text) {
  entry.dropPending();
  entry.forget();
  $('#guide').hidden = true;
  $('#player').hidden = true;
  $('#gate').hidden = false;
  $('#choice').hidden = true;
  $('#loading').hidden = false;
  $('#status').textContent = '启动中断';
  $('progress').hidden = true;
  $('#percent').hidden = true;
  $('#detail').textContent = text;
  $('#retry').hidden = false;
}
window.ongLoginFailure = () => problem('游戏未能登录这张 AIME。请返回登录页，重新输入或选择游客。');
let returningToEntry = false;
window.ongSessionEnded = async () => {
  if (returningToEntry || !ready?.account || !unity) return;
  returningToEntry = true;
  releasePointers();
  battle = choosing = false;
  window.ongStopWindows?.();
  $('#player').hidden = true;
  $('#gate').hidden = false;
  $('#choice').hidden = true;
  $('#loading').hidden = false;
  $('#guide').hidden = true;
  progress('已登出',1,'正在返回登录页…');
  try {
    if (document.fullscreenElement) await document.exitFullscreen().catch(()=>{});
    // Wait for Unity's own shutdown and deinitializers. A page reload
    // would also throw away the only in-memory copy of the manual entry.
    await unity.Quit();
    unity = ready = null;
    window.ongAccountActive = window.ongCloseTip = false;
    for (const hook of ['ongBundleReady','ongTakeBundle','ongGuestChapter','ongMenuReady',
                         'ongWarmDeck','ongListWindow','ongStopWindows','ongResultArt','ongCardRange','ongLoadSong','ongSongFailure'])
      delete window[hook];
    $('#unity').replaceWith(newCanvas.cloneNode(false));
    $('#practice').hidden = $('#exit-help').hidden = true;
    $('#song-load').hidden = $('#song-retry').hidden = $('#tips-key').hidden = true;
    $('#song-retry').onclick = null;
    mod.disabled = true;
    modAvailable = false;
    mod.setAttribute('aria-pressed','false');
    mod.querySelector('span').textContent = '打开 MOD';
    $('#guide').textContent = guestGuide;
    $('#loading').hidden = true;
    busy = false;
    entry.finish();
    $('#choice').hidden = false;
    $('#aime').focus({preventScroll:true});
  } catch {
    problem('账号已登出，播放器未能关闭。请重新打开登录页。');
  } finally {
    returningToEntry = false;
  }
};
window.ongMilestone = step => {
  if ([10,11,12,14,15,16,17,19,20,62,121,122].includes(step)) {
    releasePointers();
    battle = step===62;
    choosing = step===15 || step===122;
  }
  window.dispatchEvent(new CustomEvent('ong-step',{detail:step}));
  if (step===20) window.ongResultArt?.();
  if (step>=40 && step<=43 || step===20) {
    const badge=$('#practice');
    badge.textContent=({41:'自动战斗已开 · 出发后不计分',42:'练习模式 · 本曲不计分',
      43:'自动战斗 · 本曲成绩未计入'})[step] || '';
    badge.classList.toggle('finished',step===43);
    badge.hidden=!badge.textContent;
  }
  if (step===10 || step===20 || (step>=94 && step<=100)) {
    const help=$('#exit-help');
    const instructions={94:'按 D 选中结束游戏，再按 H 确认',95:'已选中结束游戏 · 按 H 确认',
      96:'正在结束游戏…',97:'正在结束游戏…',
      99:'正在同步存档，请勿关闭页面',100:'正在登出，请勿关闭页面'};
    help.textContent=step>=99 && !ready?.account ? '' : instructions[step] || '';
    help.hidden=!help.textContent;
  }
  if (ready?.account) {
    if (step>=110 && step<=120) $('#mode').textContent='同步兑换记录 '+(step-110)*10+'%';
    if (step===20) $('#mode').textContent='总结果 · 请完成登出';
    if (step===100) $('#mode').textContent='等待登出回执';
    const label = {29:'正在读取队伍',38:'正在核对活动',31:'档案已载入',12:'AIME 游戏中'}[step];
    if (label) $('#mode').textContent = label;
  }
  const tips = $('#tips-key');
  if (tips && (step===22 || step===23)) {
    window.ongCloseTip=false;
    tips.hidden = step!==22;
  }
};
$('#tips-key').onclick = () => {
  if (mod.getAttribute('aria-pressed')==='true' || $('#tips-key').hidden) return;
  window.ongCloseTip = true;
  $('#unity').focus();
};
window.ongAccountProgress = step => {
  if (!ready?.account) return;
  entry.progress(step);
  window.dispatchEvent(new CustomEvent('ong-step',{detail:step}));
  const text = ['','正在连接 AIME','已接入 AIME','按 G 开始读卡','正在读取卡片','已匹配档案',
    '登录成功','正在读取成绩','已收到存档回执','已登出'];
  if (text[step]) $('#mode').textContent = text[step];
};

async function request(url, options = {}) {
  const response = await fetch(url,options);
  if (!response.ok) throw new Error('无法读取游戏资源 ' + url);
  return response;
}
const loaderUrl = 'Build/player.loader.js?v=8e5e44b2fb9658e0d328e9d8';
const frameworkUrl = 'Build/player.framework.js?v=c7463234582ece1bd0c85f81';
function preloadPlayerScripts(framework=frameworkUrl) {
  for (const url of [loaderUrl,framework]) {
    if (document.head.querySelector(`link[rel="preload"][as="script"][href="${url}"]`)) continue;
    const hint = document.createElement('link');
    hint.rel = 'preload';
    hint.as = 'script';
    hint.href = url;
    document.head.append(hint);
  }
}
function loader() {
  return new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = loaderUrl;
    script.onload = () => { script.remove(); resolve(); };
    script.onerror = () => { script.remove(); reject(new Error('无法加载 Unity WebGL。')); };
    document.head.append(script);
  });
}
function releasePlayerURLs(urls) {
  for (const url of Object.values(urls)) if (url.startsWith('blob:')) URL.revokeObjectURL(url);
}
async function mountFiles(config, batch) {
  const records = [];
  for (const [manifest,url,path] of [[config.bundles,'bundle/','/mu3/A000/assets/'],[config.sound,'sound/','/mu3/Sound/']]) {
    for (const key of ['bootstrap','guest','battle']) {
      for (const name of manifest[key] || []) records.push({url:url+name,path:path+name,size:manifest.sizes[name]});
    }
  }
  const members = new Map(records.map(item=>[item.url,{
    size:item.size,hash:config.bootHashes?.[item.url],store:bytes=>{item.bytes=bytes;}
  }]));
  const jobs=packJobs(config.packs?.boot,members,batch);
  if (!config.account && config.libraryVersion===2) {
    // The public headers gate the mount, not the start of the player
    // transfers. Use the same worker and integrity limits as the boot pack.
    const [key,size,hash] = config.options;
    batch.expect(key,size);
    jobs.unshift(async ()=>{
      config.optionBytes = await download(key,[size,hash],false,batch,null,true);
    });
  }
  for (const [url,item] of members) {
    batch.expect(url,item.size);
    jobs.push(async ()=>item.store(await download(url,[item.size,item.hash],false,batch,null,true)));
  }
  await runJobs(jobs,config.build ? 3 : 6);
  return function preRun(mod) {
    if (config.account) entry.installSession(mod);
    installSongs(config,installAudioTransport(mod,config.sound.sizes,config.clipHashes,config.sound.extraMusic));
    if ((config.account || config.libraryVersion===2) && config.optionBytes) {
      mod.FS_createPath('/','mu3',true,true);
      mod.FS_createDataFile('/mu3','options.gz',config.optionBytes,true,true,true);
      delete config.optionBytes;
    }
    const dirs = new Set();
    for (const item of records) {
      const dir = item.path.slice(0,item.path.lastIndexOf('/'));
      if (!dirs.has(dir)) {
        mod.FS_createPath('/',dir.slice(1),true,true);
        dirs.add(dir);
      }
      mod.FS_createDataFile(item.path,null,item.bytes,true,true,true);
    }
    const mounted = records.reduce((sum,file)=>sum+file.size,0);
    console.log('[WebHost] Mounted files=' + records.length + ' bytes=' + mounted);
    records.length = 0;
  };
}
function log(value, warning=false) {
  if (!ready || ready.account) return;
  const text = String(value).trim();
  if (!ready.account && /\w+Exception:/.test(text)) {
    const cause = text.match(/\w+Exception:/)[0];
    const trace = text.split('\n').map(s=>s.match(/(?:^|at )([.\w\x60<>]+)\s*\(/)?.[1]).filter(Boolean);
    console.warn('[WebMU3] '+cause+' '+trace.slice(0,10).join(' > '));
    return;
  }
  // Forward only lifecycle diagnostics, never player-provided card or response data.
  if ((/^\[(WebMU3|MU3\.Launcher|AppMU3|PlayLoop|LoginLoop|GPDialog|TouchInputAdapter|AssetBundleLoad)\]/.test(text)
      || !ready.account)
      && !/access|aime|userId|auth|token|password|https?:\/\/|\d{16}/i.test(text))
    (warning ? console.warn : console.log)(text.slice(0,1600));
}
async function enter(account) {
  if (busy || (account && !entry.validEntry())) return;
  busy = guest.disabled = true;
  entry.lock(true);
  if (!account) entry.forget();
  try {
    const meta = document.querySelector('meta[name="ong-catalogue"]');
    if (meta) {
      if (!account) preloadPlayerScripts();
      $('#hint').classList.remove('error');
      $('#hint').textContent = '正在读取游戏目录…';
    }
    ready = await catalogue(meta);
    if (!ready.ready) throw new Error('Unity WebGL 构建尚未就绪。');
    configureAssets(ready);
    if (!account) ready.account = false;
    if (account || ready.libraryVersion===2) {
      const [key,size,hash] = ready.options || [];
      if (!/^Build\/parts\/options-[a-f0-9]{24}$/.test(key) || !/^[a-f0-9]{64}$/.test(hash) ||
          !key.endsWith(hash.slice(0,24)) || !Number.isSafeInteger(size) || size<1 || size>3145728)
        throw new Error('曲库尚未就绪');
      if (account) {
        await entry.submit(ready);
        // Only public table and art metadata may use the shared byte cache.
        const [artKey,artSize,artHash]=ready.optionArt || [];
        if (ready.hosted && (!/^Build\/parts\/artindex-[a-f0-9]{24}$/.test(artKey) ||
            !/^[a-f0-9]{64}$/.test(artHash) || !artKey.endsWith(artHash.slice(0,24)) ||
            !Number.isSafeInteger(artSize) || artSize<1 || artSize>1024*1024))
          throw new Error('卡面数据尚未就绪');
        const [options,deck,extra] = await Promise.all([
          download(key,[size,hash],false,null,null,true),
          ready.deckIndex ? download('cards/deck.json',ready.deckIndex) : null,
          artKey ? download(artKey,[artSize,artHash],false,null,null,true) : null
        ]);
        ready.optionBytes = options;
        if (deck) ready.deck = JSON.parse(new TextDecoder().decode(deck));
        if (extra) addOptionArt(ready.deck,JSON.parse(new TextDecoder().decode(extra)));
      }
    }
    window.ongAccountActive = !!account;
  } catch (e) {
    busy = guest.disabled = false;
    entry.dropPending();
    entry.failed();
    $('#hint').textContent = e.publicMessage || (account ? '暂时无法连接账号服务。请检查网络后重试。' : '游戏资源读取失败，请重试。');
    $('#hint').classList.add('error');
    return;
  }
  $('#mode').textContent = account ? 'AIME' : '游客模式';
  $('#guide').hidden = false;
  $('#guest-keys').hidden = account;
  if (account) $('#guide').textContent = '标题画面按 G 读卡，档案出现后按 H 确认。完成游戏请从游戏内登出，等待存档回执。';
  $('#choice').hidden = true;
  $('#loading').hidden = false;
  progress('载入游戏资源',0);
  try {
    const weight = ready.build ? .75 : .18;
    const batch = new TransferBatch((percent,attempt)=>{
      const note = attempt ? '正在重试下载' : '正在读取 Unity 播放器和共享数据';
      progress('载入游戏资源',weight*percent/100,note);
    });
    const framework = account && ready.accountFramework ?
      frameworkUrl.split('?')[0]+'?v='+ready.accountFramework.slice(0,24) : frameworkUrl;
    if (ready.hosted) preloadPlayerScripts(framework);
    const streams=playerURLs(ready,batch);
    let mount,urls;
    try {
      [mount,urls]=await Promise.all([mountFiles(ready,batch),streams,loader()]);
    } catch (error) {
      streams.then(releasePlayerURLs,()=>{});
      throw error;
    }
    const config = {
      ...urls,frameworkUrl:framework,
      streamingAssetsUrl:'StreamingAssets',companyName:'OngekiPort',productName:'ONGEKI Web',
      productVersion:'1.0',matchWebGLToCanvasSize:false,devicePixelRatio:1,
      preRun:[mount],print:message=>log(message),printErr:message=>log(message,true),
      showBanner: (message,type) => {
        if (!account) console.warn(String(message).slice(0,500));
        if (type === 'error') problem('Unity WebGL 运行异常，请检查浏览器和显卡支持。');
      }
    };
    try {
      unity = await window.createUnityInstance($('#unity'),config,
        value => progress('启动音击',weight+(1-weight)*value,'正在载入 Unity WebAssembly'));
    } finally {
      releasePlayerURLs(urls);
    }
    if ($('#retry').hidden) {
      $('#gate').hidden = true;
      $('#player').hidden = false;
      mod.disabled = !modAvailable;
      $('#unity').focus();
    }
  } catch (error) {
    if (!account) console.error(String(error).slice(0,500));
    problem('无法启动 Unity WebGL。请检查网络，并确认浏览器已启用硬件加速。');
  }
}
guest.onclick = () => enter(false);
$('#choice').removeAttribute('inert');
$('#choice').removeAttribute('aria-busy');
