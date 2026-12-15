import json, subprocess, time, urllib.request, threading, os, sys, base64
import websocket

WD=os.path.dirname(os.path.abspath(__file__))
URL=sys.argv[1]; TAG=sys.argv[2]; PORT=int(sys.argv[3]); PROF=sys.argv[4]
BUDGET=int(sys.argv[5]) if len(sys.argv)>5 else 600

chrome=subprocess.Popen(["/opt/chromium/chrome-linux64/chrome","--headless=new","--no-sandbox",
 "--disable-dev-shm-usage","--use-angle=swiftshader","--enable-unsafe-swiftshader",
 "--window-size=1600,900","--hide-scrollbars","--mute-audio",
 "--user-data-dir="+os.path.join(WD,PROF),"--remote-debugging-port=%d"%PORT,"about:blank"],
 stdout=open(os.path.join(WD,TAG+"_chrome.log"),"w"),stderr=subprocess.STDOUT)

T0=[time.time()]; consoles=[]; exceptions=[]; reqs={}; failed=[]; bad=[]
lock=threading.Lock(); mid=[0]; ws=[None]

def dispatch(m,p):
    if m=="Runtime.consoleAPICalled":
        txt=" ".join(str(a.get("value",a.get("description",a.get("type")))) for a in p.get("args",[]))
        consoles.append({"t":round(time.time()-T0[0],1),"type":p.get("type"),"text":txt})
    elif m=="Runtime.exceptionThrown":
        d=p.get("exceptionDetails",{}); desc=(d.get("exception") or {}).get("description") or d.get("text") or ""
        exceptions.append({"t":round(time.time()-T0[0],1),"text":str(desc)[:1500],"url":d.get("url")})
    elif m=="Network.requestWillBeSent":
        reqs[p.get("requestId")]={"url":p.get("request",{}).get("url"),"type":p.get("type"),"t":round(time.time()-T0[0],1)}
    elif m=="Network.responseReceived":
        st=p.get("response",{}).get("status"); u=p.get("response",{}).get("url")
        r=reqs.get(p.get("requestId"))
        if r is not None:
            if "status" not in r: r["status"]=st
            r["mime"]=p.get("response",{}).get("mimeType")
        if st and st>=400 or (st and st not in (200,206,304)):
            bad.append({"t":round(time.time()-T0[0],1),"status":st,"url":u,"type":p.get("type")})
    elif m=="Network.loadingFinished":
        r=reqs.get(p.get("requestId"))
        if r is not None: r["bytes"]=p.get("encodedDataLength")
    elif m=="Network.loadingFailed":
        r=reqs.get(p.get("requestId"),{})
        failed.append({"t":round(time.time()-T0[0],1),"url":r.get("url"),"type":r.get("type") or p.get("type"),
                       "error":p.get("errorText"),"canceled":p.get("canceled")})

def send(method,params=None,budget=60):
    with lock:
        mid[0]+=1; i=mid[0]; ws[0].send(json.dumps({"id":i,"method":method,"params":params or {}}))
    dl=time.time()+budget
    while time.time()<dl:
        try: msg=json.loads(ws[0].recv())
        except Exception: continue
        if msg.get("id")==i:
            if "error" in msg: raise RuntimeError(method+": "+json.dumps(msg["error"]))
            return msg.get("result",{})
        if msg.get("method"): dispatch(msg["method"],msg.get("params",{}))
    raise TimeoutError(method)

def getj(p): return json.loads(urllib.request.urlopen("http://127.0.0.1:%d%s"%(PORT,p),timeout=5).read().decode())

ws_url=None
for _ in range(60):
    try: urllib.request.urlopen("http://127.0.0.1:%d/json/version"%PORT,timeout=3).read()
    except Exception: time.sleep(1); continue
    try:
        for t in getj("/json/list"):
            if t.get("type")=="page": ws_url=t["webSocketDebuggerUrl"]; break
    except Exception: pass
    if ws_url: break
    time.sleep(1)
if not ws_url:
    print("NO_WS"); chrome.kill(); sys.exit(1)

ws[0]=websocket.create_connection(ws_url,timeout=2.0,suppress_origin=True)
for d in ["Page","Runtime","Log","Network"]: send(d+".enable")
send("Network.setCacheDisabled",{"cacheDisabled":True})
send("Page.navigate",{"url":URL})
T0[0]=time.time(); T0_t=None

PROBE=r"""
(() => { const o={title:document.title,readyState:document.readyState};
 const vis=el=>{ if(!el) return false; const s=getComputedStyle(el); const r=el.getBoundingClientRect();
   return s.display!=='none'&&s.visibility!=='hidden'&&parseFloat(s.opacity||'1')>0.01&&r.width>1&&r.height>1;};
 const pg=document.querySelector('progress');
 o.pv = pg? pg.value : null; o.pmax = pg? pg.max : null; o.pvis = pg? vis(pg):null;
 o.ppct = (pg && pg.max>0) ? Math.round(pg.value/pg.max*100) : null;
 const ld=document.querySelector('section#loading');
 o.loadingVis = ld? vis(ld) : null;
 o.loadingText = ld? (ld.innerText||'').replace(/\s+/g,' ').trim().slice(0,180) : null;
 const cv=document.querySelector('canvas#unity')||document.querySelector('canvas');
 o.canvas = cv? {w:cv.width,h:cv.height,vis:vis(cv)} : null;
 o.body = (document.body? document.body.innerText:'').replace(/\s+/g,' ').trim().slice(0,260);
 return o; })()
"""
def ev(e,b=30):
    r=send("Runtime.evaluate",{"expression":e,"returnByValue":True},budget=b); return r.get("result",{}).get("value")

time.sleep(12)
before=ev(PROBE)
click=ev(r"""(() => { const g=document.querySelector('#guest');
 if(g){ g.click(); return 'clicked #guest'; }
 const b=[...document.querySelectorAll('button,a,[role=button]')].filter(x=>/游客|ゲスト|GUEST/i.test(x.innerText||''));
 if(b.length){ b[0].click(); return 'clicked text'; }
 return 'notfound'; })()""")
print("click:", click)
t_click=round(time.time()-T0[0],1)

curve=[]; pct100_at=None; title_at=None; zero_since=None; last_pct=None
while time.time()-T0[0] < BUDGET:
    s=ev(PROBE); s["elapsed"]=round(time.time()-T0[0],1); curve.append(s)
    pct=s.get("ppct")
    if pct==100 and pct100_at is None: pct100_at=s["elapsed"]
    if s.get("canvas") and s["canvas"].get("vis") and (pct==100) and not s.get("loadingVis"):
        if title_at is None: title_at=s["elapsed"]
    if title_at is not None and s["elapsed"]-title_at>15: break
    time.sleep(2)

shot=send("Page.captureScreenshot",{"format":"png"},budget=180)
open(os.path.join(WD,TAG+"_final.png"),"wb").write(base64.b64decode(shot["data"]))

def uniq(items,key):
    seen={}; out=[]
    for it in items:
        k=it.get(key,"")[:120]
        if k in seen: seen[k]["n"]+=1; continue
        it=dict(it); it["n"]=1; seen[k]=it; out.append(it)
    return out

report={"url":URL,"tag":TAG,"duration":round(time.time()-T0[0],1),"click":click,"click_t":t_click,
 "before_click":before,"final":curve[-1] if curve else None,
 "pct100_at":pct100_at,"title_at":title_at,
 "curve_pct":[[c["elapsed"],c.get("ppct"),c.get("pvis"),c.get("loadingVis"),(c.get("loadingText") or "")[:40]] for c in curve],
 "consoles":consoles,"exceptions":exceptions,"failed":failed,"bad":bad,
 "requests":[r for r in reqs.values()],"request_count":len(reqs)}
json.dump(report,open(os.path.join(WD,TAG+"_report.json"),"w"),ensure_ascii=False,indent=1)
print("DONE",TAG,"dur",report["duration"],"pct100",pct100_at,"title",title_at,
      "reqs",len(reqs),"bad",len(bad),"failed",len(failed),"exc",len(exceptions),
      "err",sum(1 for c in consoles if c["type"]=="error"),"warn",sum(1 for c in consoles if c["type"]=="warning"))
print("FINAL", json.dumps(report["final"],ensure_ascii=False)[:400])
chrome.kill()
