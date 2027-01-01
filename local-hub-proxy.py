#!/usr/bin/env python3
"""Outlaw Gospels Live — tiny local proxy (no installs, Python 3 only).

Why: browsers block an https page (the live Vercel Hub) from calling
http://localhost:11434 (Ollama) — "Failed to fetch" / mixed content.
This script serves the Hub itself on http://localhost:8787 and forwards
  /ollama/*   -> http://localhost:11434/*   (Ollama)
  /lmstudio/* -> http://localhost:1234/*    (LM Studio)
  /api/*      -> https://creator-hub-test-drive.vercel.app/api/* (live queue)
so everything is same-origin on your own computer. Nothing leaves your PC
except the Hub page download and the normal live-queue API calls.

Run:  python local-hub-proxy.py
Then: open http://localhost:8787
      Local Dock URL = http://localhost:8787/ollama   Model = llama3.2
Keep Ollama running. Windows, once: setx OLLAMA_ORIGINS "*"  then restart Ollama.
Stop with Ctrl+C.
"""
import os, urllib.request, urllib.error
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT = int(os.environ.get("HUB_PROXY_PORT", "8787"))
HUB_URL = os.environ.get("HUB_URL", "https://creator-hub-test-drive.vercel.app/")
OLLAMA = os.environ.get("OLLAMA_URL", "http://localhost:11434")
LMSTUDIO = os.environ.get("LMSTUDIO_URL", "http://localhost:1234")
API = os.environ.get("HUB_API_URL", "https://creator-hub-test-drive.vercel.app")

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def _send(self, code, body, ctype="application/json"):
        if isinstance(body, str): body = body.encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.send_header("Access-Control-Allow-Methods", "GET,POST,PATCH,OPTIONS")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers(); self.wfile.write(body)
    def do_OPTIONS(self): self._send(204, b"")
    def _proxy(self, target):
        length = int(self.headers.get("Content-Length") or 0)
        data = self.rfile.read(length) if length else None
        req = urllib.request.Request(target, data=data, method=self.command,
            headers={"Content-Type": self.headers.get("Content-Type", "application/json")})
        try:
            with urllib.request.urlopen(req, timeout=300) as r:
                self._send(r.status, r.read(), r.headers.get("Content-Type", "application/json"))
        except urllib.error.HTTPError as e:
            self._send(e.code, e.read(), e.headers.get("Content-Type", "application/json"))
        except Exception as e:
            self._send(502, '{"error":"Local proxy could not reach %s: %s. Is Ollama/LM Studio running?"}' % (target, e))
    def _route(self):
        p = self.path
        if p.startswith("/ollama/"):   return self._proxy(OLLAMA + p[len("/ollama"):])
        if p.startswith("/lmstudio/"): return self._proxy(LMSTUDIO + p[len("/lmstudio"):])
        if p.startswith("/api/"):      return self._proxy(API + p)
        if p.startswith("/assets/"):  return self._proxy(API + p)
        if p == "/visuals.js":         return self._proxy(API + p)
        if p in ("/", "/index.html") or p.startswith("/?") or p.startswith("/index.html?"):
            try:
                with urllib.request.urlopen(HUB_URL, timeout=30) as r:
                    return self._send(200, r.read(), "text/html; charset=utf-8")
            except Exception as e:
                return self._send(502, "Could not download the Hub page: %s" % e, "text/plain")
        self._send(404, '{"error":"not found"}')
    do_GET = do_POST = do_PATCH = _route

if __name__ == "__main__":
    print("Outlaw Gospels Live local Hub:  http://localhost:%d" % PORT)
    print("Local Dock URL: http://localhost:%d/ollama   Model: llama3.2" % PORT)
    print("Keep Ollama running. Ctrl+C to stop.")
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
