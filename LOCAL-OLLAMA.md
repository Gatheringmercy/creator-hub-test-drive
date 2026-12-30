# Local Ollama with Outlaw Gospels Live — fastest working way

**Why "Failed to fetch" on the live Hub:** browsers block https pages from
calling localhost. The live Hub is https; Ollama is http://localhost:11434,
so the browser stops the call (mixed content). It is not your key and not
Ollama being broken. Gemini is never silently used instead — if Local is
selected, you get the exact Local error.

## Mercy — exact steps on your laptop (Windows)

1. Make sure Ollama is installed and the model is pulled (once):
   `ollama pull llama3.2`
2. Allow the Hub to talk to Ollama (once), then restart Ollama:
   `setx OLLAMA_ORIGINS "*"`
3. Download the tiny local proxy from the Hub Guide (Settings / Docks / Guide
   → How to Connect Your AIs → 3) LOCAL AI):
   `local-hub-proxy.ps1` (Windows) — or `local-hub-proxy.py` / `.js`.
4. Run it (leave that window open while you use Local):
   `powershell -ExecutionPolicy Bypass -File .\local-hub-proxy.ps1`
   (Python instead: `python local-hub-proxy.py`)
5. Open the Hub locally in your browser: http://localhost:8787
   Same Hub, same live queue — just served from your own computer.
6. Settings / Docks → Local Model:
   - URL: `http://localhost:8787/ollama`
   - Model: `llama3.2`
   - Click **Save Local Dock** once. It stays saved on that browser.
7. Talk to = **Local Model**, send "hello". Ollama answers from your laptop.

Notes:
- LM Studio instead: start its Local Server (port 1234), Local Dock URL
  `http://localhost:8787/lmstudio/v1`, model name shown in LM Studio.
- Keys saved on the https Hub do not carry over to localhost — paste each
  key once on the local Hub too. Gemini works normally either way.
- Stop the proxy with Ctrl+C in its window. Nothing is installed; the proxy
  only forwards on your own computer.
