# Outlaw Gospels Live - tiny local proxy (Windows PowerShell, no installs).
# Browsers block an https page from calling http://localhost:11434 (Ollama).
# This serves the Hub on http://localhost:8787 and forwards /ollama/* to
# Ollama, /lmstudio/* to LM Studio, /api/* to the live Hub API.
# Run:  powershell -ExecutionPolicy Bypass -File .\local-hub-proxy.ps1
# Then: open http://localhost:8787
#       Local Dock URL = http://localhost:8787/ollama   Model = llama3.2
# Keep Ollama running. Once: setx OLLAMA_ORIGINS "*"  then restart Ollama.
# Stop with Ctrl+C.
$Port = 8787
$listener = New-Object System.Net.HttpListener
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Outlaw Gospels Live local Hub:  http://localhost:$Port"
Write-Host "Local Dock URL: http://localhost:$Port/ollama   Model: llama3.2"
Write-Host "Keep Ollama running. Ctrl+C to stop."
while ($listener.IsListening) {
  $ctx = $listener.GetContext(); $req = $ctx.Request; $res = $ctx.Response
  $path = $req.Url.AbsolutePath
  $target = $null
  if ($path.StartsWith("/ollama/"))   { $target = "http://localhost:11434" + $path.Substring(7) }
  elseif ($path.StartsWith("/lmstudio/")) { $target = "http://localhost:1234" + $path.Substring(9) }
  elseif ($path.StartsWith("/api/"))  { $target = "https://creator-hub-test-drive.vercel.app" + $path }
  elseif ($path.StartsWith("/assets/")) { $target = "https://creator-hub-test-drive.vercel.app" + $path }
  elseif ($path -eq "/visuals.js") { $target = "https://creator-hub-test-drive.vercel.app/visuals.js" }
  elseif ($path -eq "/" -or $path -eq "/index.html") { $target = "https://creator-hub-test-drive.vercel.app/" }
  $res.Headers.Add("Access-Control-Allow-Origin", "*")
  $res.Headers.Add("Cache-Control", "no-cache, no-store, must-revalidate")
  if ($req.HttpMethod -eq "OPTIONS") { $res.StatusCode = 204; $res.Close(); continue }
  if (-not $target) { $res.StatusCode = 404; $res.Close(); continue }
  if ($req.Url.Query) { $target += $req.Url.Query }
  try {
    $body = $null
    if ($req.HasEntityBody) {
      $reader = New-Object System.IO.StreamReader($req.InputStream)
      $body = $reader.ReadToEnd()
    }
    $params = @{ Uri = $target; Method = $req.HttpMethod; UseBasicParsing = $true }
    if ($body) { $params.Body = $body; $params.ContentType = "application/json" }
    $up = Invoke-WebRequest @params
    $bytes = $up.RawContentStream.ToArray()
    $res.StatusCode = [int]$up.StatusCode
    $res.ContentType = $up.Headers["Content-Type"]
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
  } catch {
    $msg = '{"error":"Local proxy could not reach ' + $target + '. Is Ollama/LM Studio running?"}'
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($msg)
    $res.StatusCode = 502; $res.ContentType = "application/json"
    $res.OutputStream.Write($bytes, 0, $bytes.Length)
  }
  $res.Close()
}
