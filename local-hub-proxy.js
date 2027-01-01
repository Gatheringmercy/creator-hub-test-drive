#!/usr/bin/env node
/* Outlaw Gospels Live — tiny local proxy (Node, no installs).
   Browsers block an https page from calling http://localhost:11434 (Ollama).
   This serves the Hub on http://localhost:8787 and forwards /ollama/* to
   Ollama, /lmstudio/* to LM Studio, /api/* to the live Hub API.
   Run: node local-hub-proxy.js   Then open http://localhost:8787
   Local Dock URL = http://localhost:8787/ollama   Model = llama3.2
   Keep Ollama running. Windows once: setx OLLAMA_ORIGINS "*" then restart Ollama. */
const http = require('http'), https = require('https');
const PORT = process.env.HUB_PROXY_PORT || 8787;
const ROUTES = [
  ['/ollama/', process.env.OLLAMA_URL || 'http://localhost:11434'],
  ['/lmstudio/', process.env.LMSTUDIO_URL || 'http://localhost:1234'],
  ['/api/', process.env.HUB_API_URL || 'https://creator-hub-test-drive.vercel.app'],
];
function forward(req, res, target) {
  const u = new URL(target);
  const lib = u.protocol === 'https:' ? https : http;
  const r = lib.request({hostname: u.hostname, port: u.port, path: u.pathname + u.search,
    method: req.method, headers: {'Content-Type': req.headers['content-type'] || 'application/json'}},
    up => { res.writeHead(up.statusCode, {'Content-Type': up.headers['content-type'] || 'application/json',
      'Access-Control-Allow-Origin': '*'}); up.pipe(res); });
  r.on('error', e => { res.writeHead(502, {'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*'});
    res.end(JSON.stringify({error: 'Local proxy could not reach ' + target + ': ' + e.message + '. Is Ollama/LM Studio running?'})); });
  req.pipe(r);
}
http.createServer((req, res) => {
  if (req.method === 'OPTIONS') { res.writeHead(204, {'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS'}); return res.end(); }
  for (const [prefix, base] of ROUTES)
    if (req.url.startsWith(prefix))
      return forward(req, res, base + (prefix === '/api/' ? req.url : req.url.slice(prefix.length - 1)));
  if (req.url.startsWith('/assets/')) return forward(req, res, 'https://creator-hub-test-drive.vercel.app' + req.url);
  if (req.url.startsWith('/visuals.js')) return forward(req, res, 'https://creator-hub-test-drive.vercel.app' + req.url);
  if (req.url === '/' || req.url.startsWith('/?') || req.url.startsWith('/index.html'))
    return forward(req, res, (process.env.HUB_URL || 'https://creator-hub-test-drive.vercel.app') + '/');
  res.writeHead(404, {'Content-Type': 'application/json'}); res.end('{"error":"not found"}');
}).listen(PORT, '127.0.0.1', () => {
  console.log('Outlaw Gospels Live local Hub:  http://localhost:' + PORT);
  console.log('Local Dock URL: http://localhost:' + PORT + '/ollama   Model: llama3.2');
  console.log('Keep Ollama running. Ctrl+C to stop.');
});
