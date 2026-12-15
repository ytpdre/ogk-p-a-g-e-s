import json, subprocess, time, urllib.request, threading, os, sys, base64
import websocket

WD = os.path.dirname(os.path.abspath(__file__))
PORT = 9347
URL = "https://ytpdre.github.io/ogk-p-a-g-e-s/"
BUDGET = 480

chrome = subprocess.Popen([
    "/opt/chromium/chrome-linux64/chrome", "--headless=new", "--no-sandbox",
    "--disable-dev-shm-usage", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
    "--window-size=1600,900", "--hide-scrollbars", "--mute-audio",
    "--user-data-dir=" + os.path.join(WD, "chrome-profile-run1"),
    "--remote-debugging-port=%d" % PORT, "about:blank"
], stdout=open(os.path.join(WD, "chrome_run.log"), "w"), stderr=subprocess.STDOUT)

def get_json(path):
    return json.loads(urllib.request.urlopen("http://127.0.0.1:%d%s" % (PORT, path), timeout=5).read().decode())

ws_url = None
for _ in range(40):
    try:
        tabs = get_json("/json/list")
        for t in tabs:
            if t.get("type") == "page":
                ws_url = t["webSocketDebuggerUrl"]; break
        if ws_url: break
    except Exception as e:
        pass
    time.sleep(0.5)
if not ws_url:
    print("NO_WS"); chrome.kill(); sys.exit(1)

ws = websocket.create_connection(ws_url, timeout=2.0, suppress_origin=True)
mid = [0]
lock = threading.Lock()
consoles = []
exceptions = []
reqs = {}
failed = []
bad_status = []
log_entries = []
events_done = [False]

def dispatch(m, p):
    if m == "Runtime.consoleAPICalled":
        txt = " ".join(str(a.get("value", a.get("description", a.get("type")))) for a in p.get("args", []))
        consoles.append({"t": round(time.time()-T0[0],1), "type": p.get("type"), "text": txt[:800]})
    elif m == "Runtime.exceptionThrown":
        d = p.get("exceptionDetails", {})
        desc = (d.get("exception") or {}).get("description") or d.get("text") or ""
        exceptions.append({"t": round(time.time()-T0[0],1), "text": str(desc)[:1500], "url": d.get("url"), "line": d.get("lineNumber")})
    elif m == "Log.entryAdded":
        e = p.get("entry", {})
        log_entries.append({"t": round(time.time()-T0[0],1), "level": e.get("level"), "source": e.get("source"),
                            "text": str(e.get("text"))[:800], "url": e.get("url")})
    elif m == "Network.requestWillBeSent":
        reqs[p.get("requestId")] = {"url": p.get("request", {}).get("url"), "type": p.get("type"), "t": round(time.time()-T0[0],1)}
    elif m == "Network.responseReceived":
        r = reqs.get(p.get("requestId"))
        st = p.get("response", {}).get("status")
        if r is not None and "status" not in r:
            r["status"] = st
            r["mime"] = p.get("response", {}).get("mimeType")
        if st and st >= 400:
            bad_status.append({"url": p.get("response", {}).get("url"), "status": st, "type": p.get("type"), "t": round(time.time()-T0[0],1)})
    elif m == "Network.loadingFailed":
        r = reqs.get(p.get("requestId"), {})
        failed.append({"url": r.get("url"), "type": r.get("type") or p.get("type"),
                       "error": p.get("errorText"), "canceled": p.get("canceled"), "t": round(time.time()-T0[0],1)})

T0 = [time.time()]

def send(method, params=None, budget=60):
    with lock:
        mid[0] += 1
        i = mid[0]
        ws.send(json.dumps({"id": i, "method": method, "params": params or {}}))
    deadline = time.time() + budget
    while time.time() < deadline:
        try:
            msg = json.loads(ws.recv())
        except Exception:
            continue
        if msg.get("id") == i:
            if "error" in msg:
                raise RuntimeError(method + ": " + json.dumps(msg["error"]))
            return msg.get("result", {})
        if msg.get("method"):
            dispatch(msg["method"], msg.get("params", {}))
    raise TimeoutError(method)


for domain in ["Page", "Runtime", "Log", "Network"]:
    send(domain + ".enable")
send("Network.setCacheDisabled", {"cacheDisabled": True})
send("Page.navigate", {"url": URL})
t0 = time.time()

PROBE = r"""
(() => {
  const out = {title: document.title, href: location.href, readyState: document.readyState};
  const vis = el => { if(!el) return false; const s = getComputedStyle(el); const r = el.getBoundingClientRect();
    return s.display!=='none' && s.visibility!=='hidden' && parseFloat(s.opacity||'1')>0.01 && r.width>1 && r.height>1; };
  const bars = [];
  document.querySelectorAll('progress,[role=progressbar],[class*=progress],[id*=progress],[class*=loading],[id*=loading],[class*=boot],[id*=boot]').forEach(el => {
    if (bars.length > 25) return;
    const r = el.getBoundingClientRect();
    bars.push({sel: (el.tagName.toLowerCase() + (el.id? '#'+el.id : '') + (el.className && typeof el.className==='string' ? '.'+el.className.trim().split(/\s+/).join('.') : '')).slice(0,120),
      text: (el.innerText||'').trim().slice(0,120),
      visible: vis(el), w: Math.round(r.width), h: Math.round(r.height),
      value: el.getAttribute && (el.getAttribute('aria-valuenow') || el.getAttribute('value') || '')});
  });
  out.bars = bars;
  const cs = [...document.querySelectorAll('canvas')].map(c => ({id:c.id, cls:c.className, w:c.width, h:c.height, visible: vis(c)}));
  out.canvases = cs;
  out.bodyText = (document.body ? document.body.innerText : '').replace(/\s+/g,' ').trim().slice(0,400);
  out.scripts = [...document.scripts].map(s => s.src).filter(Boolean).map(s=>s.slice(0,160));
  out.assetRoot = window.__ASSET_ROOT__ || null;
  return out;
})()
"""

timeline = []
shot_done = False
last_progress = None
progress_history = []
start_game_seen = None

while time.time() - t0 < BUDGET:
    el = round(time.time() - t0, 1)
    try:
        r = send("Runtime.evaluate", {"expression": PROBE, "returnByValue": True, "awaitPromise": False})
        val = r.get("result", {}).get("value")
    except Exception as e:
        val = {"probe_error": str(e)}
    if val:
        val["elapsed"] = el
        timeline.append(val)
        if el % 1 == 0:
            pass
        pbars = [b for b in val.get("bars", []) if b.get("w", 0) > 40 and b.get("h", 0) > 3]
        key = json.dumps([{ "s": b["sel"], "t": b["text"], "v": b["value"], "vis": b["visible"]} for b in pbars], ensure_ascii=False)
        if key != last_progress:
            last_progress = key
            progress_history.append({"elapsed": el, "bars": pbars, "canvases": val.get("canvases"), "bodyText": val.get("bodyText", "")[:200]})
        # 完成判定：进度出现100 或 canvas 渲染且无加载层
        texts = (val.get("bodyText") or "") + " ".join(b.get("text", "") for b in val.get("bars", []))
        if ("100" in texts and ("%" in texts or "100%" in texts)) and start_game_seen is None:
            start_game_seen = el
        if el > 20 and not shot_done and any(c.get("visible") and c.get("w", 0) > 200 for c in val.get("canvases", [])):
            pass
    if el > BUDGET - 30 and not shot_done:
        try:
            shot = send("Page.captureScreenshot", {"format": "png"}, budget=180)
            open(os.path.join(WD, "final_shot.png"), "wb").write(base64.b64decode(shot["data"]))
            shot_done = True
        except Exception as e:
            print("shot err", e)
    time.sleep(2)

if not shot_done:
    try:
        shot = send("Page.captureScreenshot", {"format": "png"}, budget=180)
        open(os.path.join(WD, "final_shot.png"), "wb").write(base64.b64decode(shot["data"]))
        shot_done = True
    except Exception as e:
        print("shot err2", e)

report = {
    "url": URL, "duration_s": round(time.time() - t0, 1),
    "progress_history": progress_history,
    "timeline_tail": timeline[-5:],
    "consoles": consoles[:200],
    "exceptions": exceptions[:100],
    "log_entries": log_entries[:200],
    "failed_requests": failed[:200],
    "bad_status": bad_status[:200],
    "request_count": len(reqs),
    "start_game_seen_at": start_game_seen,
}
json.dump(report, open(os.path.join(WD, "cdp_report.json"), "w"), ensure_ascii=False, indent=1)
print("DONE", len(timeline), len(consoles), len(exceptions), len(failed), len(bad_status), len(reqs), shot_done)
try:
    chrome.kill()
except Exception:
    pass
