import json, subprocess, time, urllib.request, os
WD=os.path.dirname(os.path.abspath(__file__)); PORT=9351
p=subprocess.Popen(["/opt/chromium/chrome-linux64/chrome","--headless=new","--no-sandbox",
 "--disable-dev-shm-usage","--window-size=1600,900",
 "--user-data-dir="+os.path.join(WD,"p1b"),"--remote-debugging-port=%d"%PORT,"about:blank"],
 stdout=open(os.path.join(WD,"p1b.log"),"w"),stderr=subprocess.STDOUT)
for i in range(20):
    time.sleep(1)
    try:
        v=urllib.request.urlopen("http://127.0.0.1:%d/json/version"%PORT,timeout=3).read().decode()[:120]
        print(i,"VERSION",v)
        break
    except Exception as e:
        print(i,"wait",type(e).__name__, str(e)[:80])
try:
    print("LIST", urllib.request.urlopen("http://127.0.0.1:%d/json/list"%PORT,timeout=5).read().decode()[:400])
except Exception as e:
    print("LIST ERR", str(e)[:150])
print("alive", p.poll())
p.kill()
