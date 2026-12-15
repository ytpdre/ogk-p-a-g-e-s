import json, subprocess, time, urllib.request, os, sys
import websocket
WD=os.path.dirname(os.path.abspath(__file__))
PORT=9351; URL=sys.argv[1]; PROF=sys.argv[2]
chrome=subprocess.Popen(["/opt/chromium/chrome-linux64/chrome","--headless=new","--no-sandbox",
 "--disable-dev-shm-usage","--use-angle=swiftshader","--enable-unsafe-swiftshader",
 "--window-size=1600,900","--hide-scrollbars","--mute-audio",
 "--user-data-dir="+os.path.join(WD,PROF),"--remote-debugging-port=%d"%PORT,"about:blank"],
 stdout=open(os.path.join(WD,PROF+".log"),"w"),stderr=subprocess.STDOUT)
lock=None; mid=[0]
def getj(p): return json.loads(urllib.request.urlopen("http://127.0.0.1:%d%s"%(PORT,p),timeout=5).read().decode())
ws_url=None
for i in range(60):
    try:
        urllib.request.urlopen("http://127.0.0.1:%d/json/version"%PORT,timeout=3).read()
    except Exception as e:
        time.sleep(1); continue
    try:
        tabs=getj("/json/list")
        for t in tabs:
            if t.get("type")=="page":
                ws_url=t["webSocketDebuggerUrl"]; break
    except Exception as e:
        print("list err", str(e)[:80])
    if ws_url: break
    time.sleep(1)
print("WS:", (ws_url or "NONE")[:60])
ws=websocket.create_connection(ws_url,timeout=2.0,suppress_origin=True)
def send(m,p=None,b=60):
    mid[0]+=1; i=mid[0]; ws.send(json.dumps({"id":i,"method":m,"params":p or {}}))
    dl=time.time()+b
    while time.time()<dl:
        try: msg=json.loads(ws.recv())
        except Exception: continue
        if msg.get("id")==i: return msg.get("result",{})
    raise TimeoutError(m)
def ev(e):
    r=send("Runtime.evaluate",{"expression":e,"returnByValue":True}); return r.get("result",{}).get("value")
send("Page.enable"); send("Runtime.enable")
send("Page.navigate",{"url":URL}); time.sleep(12)
print("TITLE:", ev("document.title"))
print("BODY:", (ev("document.body.innerText") or "").replace("\n"," | ")[:600])
print("BUTTONS:", json.dumps(ev("""[...document.querySelectorAll('button,a,[role=button],input[type=button]')].map(b=>({t:(b.innerText||b.value||'').trim().slice(0,30), id:b.id, cls:(b.className||'').toString().slice(0,40)})).slice(0,30)"""), ensure_ascii=False))
print("PROGRESS:", ev("(()=>{const p=document.querySelector('progress');return p?{v:p.value,m:p.max}:null})()"))
print("CANVAS:", ev("(()=>{const c=document.querySelector('canvas');return c?{w:c.width,h:c.height}:null})()"))
chrome.kill()
