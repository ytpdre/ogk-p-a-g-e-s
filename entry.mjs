// A session always starts from a deliberate form submission on this page.
const $ = selector => document.querySelector(selector);
const code = $('#access'), message = $('#hint'), aime = $('#aime'), guest = $('#guest');
const hosted = document.body.classList.contains('online');
// The release builder links the isolated account player by content hash.
// A guest always uses the original, unmodified WebGL catalogue.
const accountCode = {"build":{"codeUrl":{"parts":[["Build/parts/wasm-993ddf53139e8370b524",8388608,"993ddf53139e8370b524fedbb17deabb90eb10235b27aec5319f4264c8795a0a"],["Build/parts/wasm-22dd35f80ef7ed0eb509",860143,"22dd35f80ef7ed0eb509ce4cc17394bc62d9a2662ed2189c8fbdb2794416281f"]],"size":30628513},"dataUrl":{"parts":[["Build/parts/data-b80573511756f765d8d2",8388608,"b80573511756f765d8d2c0033a7eb9194a00c3e808f3e79fe5260c8c25ba05a0"],["Build/parts/data-ff3e029ebbb21cec625b",8388608,"ff3e029ebbb21cec625b7ea558e198f937553b645b9a7223e69888118d82afe9"],["Build/parts/data-5d350901e032fd9d5f5b",8388608,"5d350901e032fd9d5f5ba51c54f0c8cc5e427b736d92f271d9522b088d5a0722"],["Build/parts/data-79f8c5f081beb4bd45ce",8388608,"79f8c5f081beb4bd45ce3eb3ed81ed55b644546391e0a931f10ed4e73944c92e"],["Build/parts/data-6dd08e3303a888818a99",8388608,"6dd08e3303a888818a996d1bfbcc603148951811c9e6c8de1b11995300e665a4"],["Build/parts/data-54f90c343d10e2e234f0",8388608,"54f90c343d10e2e234f0394d81e4450caa9d242c490d763eb0d81d5985f0b753"],["Build/parts/data-b7cf4f153f412805d88e",8388608,"b7cf4f153f412805d88e10081361f344b7cef86aa80f661a18c5a0b5066388f7"],["Build/parts/data-f30ef9183ddbb728d3cf",8388608,"f30ef9183ddbb728d3cf667d052ebe5b306fa2440e120cbce351de2c1525e79e"],["Build/parts/data-33337fd062d567049dfc",4972151,"33337fd062d567049dfce7a9f4b0b8a5602203f342e28cbe0e8cd5139c223bdb"]],"size":92091261}},"framework":"623bb46b7f9319f0e816299880924bd294979c7a857fe7f05992ae5debc015b5","transport":{"codeUrl":{"parts":[["Build/parts/wasm-br-fe7dd95895f832e15b119081",8388608,"8c413ad73a7a6dd58d573d18c04a5ab7a347cf7c9ce1ba48df82fda662791773",2219204],["Build/parts/wasm-br-28031d52a8ff345ce20d9984",8388608,"515ee022b9c149cc504cb2d5b53074d8c0a988ec94c48c53d996ba9551d1aaee",1699340],["Build/parts/wasm-br-3c9b3ecaf16a6987babd7f10",8388608,"1fda1410e73be2bcd3fb348486cbf62a2d9ce8b1914145eba676d05be3b73ff8",1548762],["Build/parts/wasm-br-9f716fe59c4cca055f573938",5462689,"de83e31b30566a7073ec9b128fe3018cc2dd83313a655224b34f1893ca7307bc",1158326]],"size":30628513},"dataUrl":{"parts":[["Build/parts/data-br-8807b3707c18856ee868c659",8388608,"31665876805af0f0970d05bcc7f3faabbc48c7e588b478759a4adc34267022cf",6564268],["Build/parts/data-br-163ebb36de3adbe0884126d8",8388608,"25a1bfdd75f4daa41b5376773005ce04042ece4a4ed78825abde40778cc7337f",6546735],["Build/parts/data-br-a323b4191fcf9ff469175bbb",8388608,"202ca0b7da4374a4769aaa685fd1714ee295f8fdeb21d7d23185c69eb393268f",6081371],["Build/parts/data-br-d8ca9c8695332a190f474fc9",8388608,"ab68031fbdff81782ed09a6c50df903a97930c10298166859b8928b12ab83fec",6065980],["Build/parts/data-br-30e677317b569c1eb9c266f9",8388608,"fdc6434963d5c1920c3bdfa1594c8c16202d212e1ca1a106a1bfbac4c920df78",6168446],["Build/parts/data-br-ccdfc834f0a0140a82389869",8388608,"11051d6bdfc87d8cb831f8cb4f4140568f685b0c421fe1d1373e144ce5fb505f",6495596],["Build/parts/data-br-304499e74bb34db93dfc352b",8388608,"364defbd482489af014401d21e06000c6d092a5444238e7c0ca6b6982f8e816e",6839370],["Build/parts/data-br-a045483ee8150489d07a7487",8388608,"89afb95572ac404b062a8c9d9622d3ff955a2c7b3e39446bf5ebaac643019506",7175480],["Build/parts/data-br-e155cdf293f8fd40317ee065",8388608,"98da046bc4ce7143aca7734b00f3f6b4ee492dbc01318767e1032e725c0bd261",6649716],["Build/parts/data-br-e52df04dd062ba09403aa403",8388608,"0d0e97538e521e54a2d6f60d4a5ffaa35b72de15de4eedc07be9439e8dacd049",4627190],["Build/parts/data-br-caff89cdc4ca1c45e4cdb4c4",8205181,"be8aeb59bb6c050851d05a92ef44250ff998d9cdf6454947edffc1e45a2ddc5f",1568111]],"size":92091261}}};
const settings = $('#machine'), provider = $('#server'), serial = $('#serial');
const fields = [provider,serial];
settings.hidden = !hosted;
const help = '登出后可再次登录。刷新或关闭页面会清空凭证。';
const forgetButton = $('#forget');
const errors = {
  not_registered:'所选服务器没有这张卡的登记记录，请核对服务器和卡号。',
  registration_cancelled:'已取消登记，没有创建卡片记录。',
  confirmation_expired:'本次确认已失效，请重新输入卡号查询。',
  registration_uncertain:'未能确认登记结果。请先在 RinNet 后台核对卡片状态，勿重复登记。',
  poweron_rejected:'服务器未通过音击开机认证，请核对机台和音击接入权限。',
  poweron_denied:'服务器拒绝了机台认证，请核对机台序列号和访问权限。',
  invalid_card:'请输入 20 位有效的 AIME 卡号。',
  invalid_machine:'机台序列号应为 4 位和 11 位字母或数字，中间可加短横线。',
  unsupported:'本站未接入所选服务器，请刷新后重新选择。',
  unavailable:'账号服务暂不可用，可选择游客进入。',
  lookup_failed:'AIME 查询失败，请重试或选择游客进入。',
  poweron_failed:'机台连接失败，请核对服务器和机台序列号。',
  route_rejected:'该机台的游戏路由不可用。',
  busy:'账号会话尚未结束，请先从游戏内登出。',
  rate_limited:'操作过于频繁，请稍后再试。',
  forbidden:'会话校验失败，请重新打开登录页。'
};
function problem(name) {
  const e = new Error('Account request failed');
  e.publicMessage = Object.hasOwn(errors,name) ? errors[name] :
    (String(name).startsWith('poweron_') ? errors.poweron_failed : errors.lookup_failed);
  return e;
}
let busy = false, pendingToken = '', ticket = '';
// Deliberately scoped to this live document. There is no reload handoff.
// Never restore a previous token or place the credentials back in the DOM.
let inputBytes = null, returning = false, signedIn = false, signedOut = false;
let pageEpoch = 0;
function discardInput() {
  inputBytes?.fill(0);
  inputBytes = null;
  returning = signedIn = signedOut = false;
}
function presentation() {
  $('#manual').hidden = returning;
  $('#returning').hidden = !returning;
  settings.hidden = returning || !hosted;
  $('#returning span').textContent = returning && hosted ? provider.selectedOptions[0].text+' 已登出' : '已安全登出';
  $('#aime span').textContent = returning ? '再次登录 AIME' : 'AIME 登录';
  forgetButton.disabled = busy;
  for (const field of [code,...fields,$('#reveal')]) field.disabled = busy || returning;
}
export function forget() {
  if ($('#enroll')?.open) $('#enroll').close('cancel');
  ticket = "";
  provider.value = 'aqua';
  discardInput();
  clear();
  presentation();
  validate();
}
forgetButton.onclick = () => {
  if (busy) return;
  forget();
  (hosted ? provider : code).focus();
};
window.addEventListener('ong-step',event=>{
  const label={123:'首次游玩 · 请确认创建档案',124:'设置昵称 · F / G 选字，H 输入，Q 完成',
    126:'请确认昵称',127:'昵称已确认'}[event.detail];
  if (label && busy && inputBytes) $('#mode').textContent=label;
});
export function progress(step) {
  if (!inputBytes || !busy) return;
  if (step===6) signedIn = true;
  if (step===9 && signedIn) signedOut = true;
}
export function failed() {
  if (!returning) discardInput();
  clear();
  lock(false);
}
export function finish() {
  // Native success also requires a confirmed /session/end.
  ticket = pendingToken = '';
  returning = !!inputBytes && signedIn && signedOut;
  signedIn = signedOut = false;
  if (!returning) discardInput();
  clear();
  lock(false);
}

const digits = () => code.value.replace(/[ -]/g,'');
const valid = value => /^[0-9]{20}$/.test(value) && !/^0+$/.test(value);
function cabinet() {
  const value = serial.value.trim().toUpperCase().replace(/^([A-Z0-9]{4})([A-Z0-9]{11})$/,'$1-$2');
  if (!['aqua','rinnet','munet'].includes(provider.value) || !/^[A-Z0-9]{4}-[A-Z0-9]{11}$/.test(value)) return null;
  return {provider:provider.value,serial:value};
}
function hint(text, bad=false) {
  message.textContent = text;
  message.classList.toggle('error',bad);
}
function validate() {
  const v = digits();
  const validMachine = !hosted || !!cabinet();
  aime.disabled = busy || (!returning && (!valid(v) || !validMachine));
  guest.disabled = busy;
  if (busy) return;
  if (returning) hint('可用上次的登录信息重新读卡。关闭或刷新页面后需重新填写。');
  else if (hosted && serial.value && !validMachine) hint(errors.invalid_machine,true);
  else if (v && !valid(v)) hint(errors.invalid_card,true);
  else if (v && !validMachine) hint('请填写所选服务器的机台序列号。');
  else if (!v) hint(help);
  else hint(hosted ? '上游连接使用 HTTP。登录会更新真实存档，请从游戏内登出。' : '登录后游戏会更新真实存档，请从游戏内登出。');
}
function hideCode() {
  code.type = 'password';
  $('#reveal').setAttribute('aria-pressed','false');
  $('#reveal').title = $('#reveal').ariaLabel = '显示卡号';
}
export function clear() {
  code.value = serial.value = '';
  hideCode();
}
for (const item of [code,...fields]) item.addEventListener('input',validate);
provider.addEventListener('change',()=>{
  // Keychips belong to one provider. Never submit one to a different host by accident.
  serial.value = '';
  validate();
});
$('#reveal').onclick = () => {
  if (code.type === 'text') return hideCode();
  code.type = 'text';
  $('#reveal').setAttribute('aria-pressed','true');
  $('#reveal').title = $('#reveal').ariaLabel = '隐藏卡号';
};
export function dropPending() {
  // Once claimed, Unity is responsible for save/logout.
  if (!pendingToken) return;
  const token = pendingToken + (ticket ? '.'+ticket : '');
  pendingToken = ticket = '';
  fetch('session/end',{method:'POST',keepalive:true,cache:'no-store',redirect:'error',
    headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},
    body:'{}'}).catch(()=>{});
}
window.addEventListener('pagehide', () => {
  ++pageEpoch;
  dropPending();
  ticket = '';
  forget();
});
window.addEventListener('pageshow', e => {
  if (e.persisted) location.reload();
  else {provider.value = 'aqua'; clear(); validate();}
});
window.ongTakeSession = () => {
  const value = pendingToken;
  pendingToken = '';
  return value;
};
export function lock(value) {
  busy = value;
  hideCode();
  presentation();
  validate();
}
export function validEntry() {return returning ? !!inputBytes : valid(digits()) && (!hosted || !!cabinet());}

// Only Unity's same-origin session POSTs need the memory-only ticket.
// No interception of global fetch, CDN requests or credentialless guests.
export function installSession(mod) {
  if (!hosted || !ticket) return;
  for (const method of ['fetchWithProgress','cachedFetch']) {
    const send=mod[method];
    if (typeof send!=='function') continue;
    mod[method]=function(resource,init={}) {
      if (init.method==='POST') {
        const url=new URL(resource,location.href);
        if (url.origin===location.origin && /^\/session\/(claim|game|end)$/.test(url.pathname)) {
          const headers=new Headers(init.headers);
          const auth=headers.get('Authorization');
          if (ticket && /^Bearer [A-Za-z0-9_-]{43}$/.test(auth || '')) {
            headers.set('Authorization',auth+'.'+ticket);
            init={...init,headers,redirect:'error',cache:'no-store',credentials:'same-origin'};
          }
        }
      }
      return send.call(this,resource,init);
    };
  }
}
function confirmRegistration() {
  const dialog=$('#enroll');
  if (!dialog?.showModal) throw problem('unavailable');
  return new Promise(resolve=>{
    const cancel=$('#cancel-enroll'), accept=$('#accept-enroll');
    dialog.returnValue='';
    let confirmed=false;
    const timer=setTimeout(()=>dialog.close('expired'),115000);
    cancel.onclick=()=>dialog.close('cancel');
    accept.onclick=()=>{confirmed=true; dialog.close('confirm');};
    dialog.addEventListener('close',()=>{
      clearTimeout(timer);
      cancel.onclick=accept.onclick=null;
      resolve(confirmed && dialog.returnValue==='confirm' ? 'confirm' :
        (dialog.returnValue==='expired' ? 'expired' : 'cancel'));
    },{once:true});
    dialog.showModal();
    cancel.focus();
  });
}
async function lookup(body,confirming=false) {
  let response,info;
  try {
    response=await fetch('session/aime',{method:'POST',cache:'no-store',redirect:'error',
      headers:{'Content-Type':'application/json'},body});
    info=await response.json();
  } catch {
    throw problem(confirming ? 'registration_uncertain' : 'unavailable');
  }
  if (!response.ok) throw problem(info.error);
  return info;
}
export async function submit(ready) {
  if (!validEntry() || (hosted ? !ready.hosted || !ready.accountSupported : !ready.account))
    throw problem('unavailable');
  hint('正在连接机台并查询 AIME…');
  const epoch = pageEpoch;
  const retrying = returning;
  if (!retrying) {
    discardInput();
    const values=hosted ? {...cabinet(),accessCode:digits()} : {accessCode:digits()};
    inputBytes = new TextEncoder().encode(JSON.stringify(values));
  }
  clear();
  try {
    let info=await lookup(inputBytes);
    if (epoch!==pageEpoch) throw problem('unavailable');
    if (info.confirmRegistration) {
      if (!hosted || retrying || provider.value!=='rinnet' || info.token ||
          !/^[A-Za-z0-9_-]{43}$/.test(info.confirmRegistration)) throw problem('not_registered');
      hint('请确认是否在 RinNet 登记卡片。');
      const choice=await confirmRegistration();
      if (choice!=='confirm' || epoch!==pageEpoch || !inputBytes)
        throw problem(choice==='expired'?'confirmation_expired':'registration_cancelled');
      hint('正在登记卡片，请勿刷新或重复提交…');
      // Never put a confirmation into the reusable, in-page credentials.
      const values=JSON.parse(new TextDecoder().decode(inputBytes));
      const body=new TextEncoder().encode(JSON.stringify({...values,confirmRegistration:info.confirmRegistration}));
      try { info=await lookup(body,true); }
      finally { body.fill(0); }
    }
    if (epoch!==pageEpoch) throw problem('unavailable');
    if (!/^[A-Za-z0-9_-]{43}$/.test(info.token || '')) throw problem(info.error);
    if (hosted && !/^[A-Za-z0-9_-]{44,3299}$/.test(info.ticket || '')) throw problem('unavailable');
    pendingToken=info.token;
    ticket=hosted ? info.ticket : '';
  } catch (error) {
    if (!retrying) discardInput();
    throw error;
  }
  if (hosted && accountCode) {
    ready.build = accountCode.build;
    ready.transport = accountCode.transport;
    ready.accountFramework = accountCode.framework;
  }
  ready.account = true;
  hint('卡片查询成功，准备载入游戏…');
}
export function init(enter) {
  $('#login').onsubmit = e => { e.preventDefault(); if (!busy) enter(true); };
  presentation();
  clear();
  validate();
}
