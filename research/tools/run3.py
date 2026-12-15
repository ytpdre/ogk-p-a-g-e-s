import json, subprocess, time, urllib.request, threading, os, sys, base64
import websocket

WD = os.path.dirname(os.path.abspath(__file__))
PORT = 9349
URL = "https://ytpdre.github.io/ogk-p-a-g-e-s/"
BUDGET = 170

chrome = subprocess.Popen([
    "/opt/chromium/chrome-linux64/chrome", "--headless=new", "--no-sandbox",
    "--disable-dev-shm-usage", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--window-size=1600,900", "--hide-scrollbars", "--mute-audio",
    "--user-data-dir=" + os.path.join(WD, "chrome-profile-run3"),
    "--remote-debugging-port=%d" % PORT, "about:blank"
], stdout=open(os.path.join(WD, "chrome_run3.log"), "w"), stderr=subprocess.STDOUT)

T0=[time.time()]
consoles=[]; exceptions=[]; reqs={}; failed=[]; bad=[]; logs=[]
lock=threading.Lock(); mid=[0]

def dispatch(m,p):
    if m=="Runtime.consoleAPICalled":
        txt=" ".join(str(a.get("value",a.get("description",a.get("type")))) for a in p.get("args",[]))
        consoles.append({"t":round(time.time()-T0[0],1),"type":p.get("type"),"text":txt[:600]})
    elif m=="Runtime.exceptionThrown":
        d=p.get("exceptionDetails",{}); desc=(d.get("exception") or {}).get("description") or d.get("text") or ""
        exceptions.append({"t":round(time.time()-T0[0],1),"text":str(desc)[:1200],"url":d.get("url")})
    elif m=="Log.entryAdded":
        e=p.get("entry",{}); logs.append({"t":round(time.time()-T0[0],1),"level":e.get("level"),"source":e.get("source"),"text":str(e.get("text"))[:400],"url":e.get("url")})
    elif m=="Network.requestWillBeSent":
        reqs[p.get("requestId")]={"url":p.get("request",{}).get("url"),"type":p.get("type"),"t":round(time.time()-T0[0],1)}
    elif m=="Network.responseReceived":
        st=p.get("response",{}).get("status"); u=p.get("response",{}).get("url")
        r=reqs.get(p.get("requestId"))
        if r is not None and "status" not in r: r["status"]=st
        if st and st>=400: bad.append({"url":u,"status":st,"type":p.get("type"),"t":round(time.time()-T0[0],1)})
        if r is not None: r["status"]=st; r["mime"]=p.get("response",{}).get("mimeType")
    elif m=="Network.loadingFinished":
        r=reqs.get(p.get("requestId"))
        if r is not None: r["bytes"]=p.get("encodedDataLength")
    elif m=="Network.loadingFailed":
        r=reqs.get(p.get("requestId"),{})
        failed.append({"url":r.get("url"),"type":r.get("type") or p.get("type"),"error":p.get("errorText"),"canceled":p.get("canceled"),"t":round(time.time()-T0[0],1)})

def send(method,params=None,budget=60):
    with lock:
        mid[0]+=1; i=mid[0]
        ws.send(json.dumps({"id":i,"method":method,"params":params or {}}))
    dl=time.time()+budget
    while time.time()<dl:
        try: msg=json.loads(ws.recv())
        except Exception: continue
        if msg.get("id")==i:
            if "error" in msg: raise RuntimeError(method+": "+json.dumps(msg["error"]))
            return msg.get("result",{})
        if msg.get("method"): dispatch(msg["method"],msg.get("params",{}))
    raise TimeoutError(method)

def getj(path):
    return json.loads(urllib.request.urlopen("http://127.0.0.1:%d%s"%(PORT,path),timeout=5).read().decode())

ws_url=None
for _ in range(40):
    try:
        for t in getj("/json/list"):
            if t.get("type")=="page": ws_url=t["webSocketDebuggerUrl"]; break
        if ws_url: break
    except Exception: pass
    time.sleep(0.5)

ws=websocket.create_connection(ws_url,timeout=2.0,suppress_origin=True)
for d in ["Page","Runtime","Log","Network"]: send(d+".enable")
send("Network.setCacheDisabled",{"cacheDisabled":True})
send("Page.navigate",{"url":URL})
T0[0]=time.time()

PROBE=r"""
(() => { const o={title:document.title,readyState:document.readyState};
 const vis=el=>{const s=getComputedStyle(el);const r=el.getBoundingClientRect();return s.display!=='none'&&s.visibility!=='hidden'&&parseFloat(s.opacity||'1')>0.01&&r.width>1&&r.height>1;};
 const pg=document.querySelector('progress'); o.progress = pg? {value:pg.value, max:pg.max, visible:vis(pg), text:(pg.innerText||'').trim()} : null;
 const ld=document.querySelector('section#loading'); o.loading = ld? {visible:vis(ld), text:(ld.innerText||'').replace(/\s+/g,' ').trim().slice(0,150)}:null;
 const cv=document.querySelector('canvas#unity'); o.canvas = cv? {w:cv.width,h:cv.height,visible:vis(cv)}:null;
 o.bodyText=(document.body?document.body.innerText:'').replace(/\s+/g,' ').trim().slice(0,300);
 return o; })()
"""

def ev(expr):
    r=send("Runtime.evaluate",{"expression":expr,"returnByValue":True})
    return r.get("result",{}).get("value")

time.sleep(12)
before=ev(PROBE)
# 点击游客进入
click_res=ev(r"""
(() => { const btns=[...document.querySelectorAll('button,a,[role=button],input[type=button]')];
 const t=btns.filter(b=>/游客|GUEST|guest/i.test((b.innerText||b.value||'')) && /进入|ENTER|enter/i.test((b.innerText||b.value||'')));
 if(t.length){ t[0].click(); return 'clicked:'+(t[0].innerText||'').trim().slice(0,40); }
 return 'notfound:'+btns.map(b=>(b.innerText||b.value||'').trim().slice(0,20)).join('|').slice(0,300); })()
""")
print("click:", click_res)
t_click=time.time()-T0[0]

states=[]
while time.time()-T0[0] < BUDGET:
    s=ev(PROBE); s["elapsed"]=round(time.time()-T0[0],1); states.append(s)
    time.sleep(3)

shot=send("Page.captureScreenshot",{"format":"png"},budget=180)
open(os.path.join(WD,"run3_shot.png"),"wb").write(base64.b64decode(shot["data"]))
json.dump({"before":before,"click_result":click_res,"click_t":t_click,"states":states,"consoles":consoles,
           "exceptions":exceptions,"logs":logs,"failed":failed,"bad":bad,"reqs":list(reqs.values()),
           "request_count":len(reqs)}, open(os.path.join(WD,"run3_report.json"),"w"), ensure_ascii=False, indent=1)
print("DONE reqs",len(reqs),"bad",len(bad),"failed",len(failed),"exc",len(exceptions),"console",len(consoles))
print("FINAL STATE", json.dumps(states[-1], ensure_ascii=False)[:500])
chrome.kill()
