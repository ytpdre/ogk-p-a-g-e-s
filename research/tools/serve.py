#!/usr/bin/env python3
"""本地验证服务：静态文件 + Range 支持，模拟 CDN 分片。"""
import http.server, os, re, socketserver, sys

BASE = '/home/marvis/Marvis/User/4A699938408DE30464598B1E9C17BAC6/workspace/conv_0cf9428f0e6a473bb3f7378aa9869799/temp/build'
PG = os.path.join(BASE, 'pages')


class H(http.server.BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        print('REQ', self.address_string(), self.requestline, dict(self.headers), flush=True)

    def _map(self):
        path = self.path.split('?')[0]
        if path.startswith('/ogk-p-a-g-e-s/'):
            return os.path.join(PG, path[len('/ogk-p-a-g-e-s/'):] or 'index.html')
        if path.startswith('/shards/'):
            return os.path.join(BASE, path[len('/shards/'):])
        if path.startswith('/shards/'):
            return None
        return os.path.join(PG, path.lstrip('/') or 'index.html')

    def do_GET(self):
        f = self._map()
        print('MAP', self.path, f, os.path.isfile(f) if f else None, flush=True)
        if not f or not os.path.isfile(f):
            self.send_response(404)
            self.send_header('Content-Length', '0')
            self.end_headers()
            return
        size = os.path.getsize(f)
        rng = self.headers.get('Range')
        if rng:
            m = re.match(r'bytes=(\d+)-(\d*)', rng)
            start = int(m.group(1))
            end = int(m.group(2)) if m.group(2) else size - 1
            end = min(end, size - 1)
            length = end - start + 1
            self.send_response(206)
            self.send_header('Content-Range', 'bytes %d-%d/%d' % (start, end, size))
            self.send_header('Accept-Ranges', 'bytes')
            self.send_header('Content-Length', str(length))
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            with open(f, 'rb') as fh:
                fh.seek(start)
                self.wfile.write(fh.read(length))
            return
        self.send_response(200)
        self.send_header('Content-Length', str(size))
        self.send_header('Accept-Ranges', 'bytes')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Type', 'application/javascript' if f.endswith('.mjs') else 'application/octet-stream')
        self.end_headers()
        with open(f, 'rb') as fh:
            while True:
                b = fh.read(1 << 20)
                if not b:
                    break
                self.wfile.write(b)


socketserver.ThreadingTCPServer.allow_reuse_address = True
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 8099), H)
print('serving on 8099')
srv.serve_forever()
