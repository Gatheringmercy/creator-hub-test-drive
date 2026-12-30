// Server-only Supabase REST helper. Keys come from Vercel env vars, never code.
function config() {
  const url = process.env.SUPABASE_URL;
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anon = process.env.SUPABASE_ANON_KEY;
  return { url, service, anon, configured: Boolean(url && service) };
}
async function sb(path, opts = {}) {
  const { url, service } = config();
  if (!url || !service) throw new Error('SUPABASE_NOT_CONFIGURED');
  const res = await fetch(`${url.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...opts,
    headers: {
      apikey: service,
      Authorization: `Bearer ${service}`,
      'Content-Type': 'application/json',
      Prefer: opts.prefer || 'return=representation',
      ...(opts.headers || {}),
    },
  });
  const text = await res.text();
  let data; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) throw new Error(`SUPABASE_${res.status}:${typeof data === 'string' ? data : JSON.stringify(data)}`);
  return data;
}
function tierRank(t) { return t === 'throne' ? 0 : t === 'bandit_boost' ? 1 : 2; }
// Now Playing never interrupted; Up Next: Throne by paid time -> Bandit Boost by paid time -> Free FIFO.
function sortQueue(rows) {
  return [...rows].sort((a, b) => {
    const r = tierRank(a.tier) - tierRank(b.tier);
    if (r) return r;
    const at = a.paid_at || a.created_at, bt = b.paid_at || b.created_at;
    return String(at).localeCompare(String(bt));
  });
}
function code() { return 'OG-' + Math.random().toString(36).slice(2, 8).toUpperCase(); }
function json(res, status, body) { res.status(status).json(body); }
module.exports = { config, sb, sortQueue, tierRank, code, json };
