const { config, sb, sortQueue, code, json } = require('./_supabase');
module.exports = async (req, res) => {
  if (!config().configured) return json(res, 503, { ok: false, error: 'SUPABASE_NOT_CONFIGURED', need: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] });
  const session = (req.query && req.query.session) || 'midnight-outlaw-gospels';
  try {
    if (req.method === 'GET') {
      const songs = await sb(`song_queue?session_slug=eq.${encodeURIComponent(session)}&status=in.(now_playing,up_next)&order=created_at.asc`);
      const cohost = await sb(`cohost_queue?session_slug=eq.${encodeURIComponent(session)}&order=created_at.asc`);
      const top5 = await sb(`top5_leaderboard?session_slug=eq.${encodeURIComponent(session)}&order=points.desc,updated_at.desc&limit=5`);
      const now = songs.find(s => s.status === 'now_playing') || null;
      const votes = now ? await sb(`votes?session_slug=eq.${encodeURIComponent(session)}&song_queue_id=eq.${now.id}&order=created_at.asc&limit=500`) : [];
      return json(res, 200, { ok: true, now_playing: now, up_next: sortQueue(songs.filter(s => s.status === 'up_next')), cohost, top5, votes });
    }
    if (req.method === 'POST') {
      const b = req.body || {};
      if (b.type === 'cohost') {
        const rows = await sb('cohost_queue', { method: 'POST', body: JSON.stringify({ session_slug: session, name: String(b.name || '').slice(0, 80), role: ['cohost','guest','on_mic','waiting'].includes(b.role) ? b.role : 'waiting', status: b.role === 'on_mic' ? 'on_mic' : 'waiting' }) });
        return json(res, 201, { ok: true, entry: rows[0] });
      }
      if (b.type === 'vote') {
        const rows = await sb('votes', { method: 'POST', body: JSON.stringify({ session_slug: session, song_queue_id: b.song_queue_id || null, voter_name: String(b.voter_name || '').slice(0, 80), score: b.score, label: b.label }) });
        return json(res, 201, { ok: true, vote: rows[0] });
      }
      const tier = ['free', 'bandit_boost', 'throne'].includes(b.tier) ? b.tier : 'free';
      const submission_code = code();
      const rows = await sb('song_queue', { method: 'POST', body: JSON.stringify({
        session_slug: session, artist_name: String(b.artist_name || '').slice(0, 80), title: String(b.title || '').slice(0, 160),
        link_notes: String(b.link_notes || '').slice(0, 500), tier, submission_code,
        status: tier === 'free' ? 'up_next' : 'pending_payment',
      }) });
      return json(res, 201, { ok: true, entry: rows[0], submission_code, next: tier === 'free' ? 'queued' : 'pay via /api/checkout; webhook confirms and auto-bumps' });
    }
    if (req.method === 'PATCH') { // host only
      if (!process.env.HOST_ADMIN_TOKEN || req.headers['x-host-token'] !== process.env.HOST_ADMIN_TOKEN) return json(res, 401, { ok: false, error: 'HOST_TOKEN_REQUIRED' });
      const b = req.body || {};
      const rows = await sb(`song_queue?id=eq.${encodeURIComponent(b.id)}`, { method: 'PATCH', body: JSON.stringify({ status: b.status, updated_at: new Date().toISOString() }) });
      return json(res, 200, { ok: true, entry: rows[0] });
    }
    return json(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
  } catch (e) { return json(res, 500, { ok: false, error: String(e.message || e) }); }
};
module.exports._test = { sortQueue };
