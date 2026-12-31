const { config, sb, sortQueue, code, json } = require('./_supabase');
const BLOCKED_MSG = 'You have been blocked from this show.';
const nameKey = n => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ');
async function blockedKeys(session) {
  try {
    const rows = await sb(`blocked_viewers?session_slug=eq.${encodeURIComponent(session)}&select=name_key,submission_code`);
    return { names: new Set(rows.map(r => r.name_key)), codes: new Set(rows.map(r => r.submission_code).filter(Boolean)) };
  } catch (e) { return { names: new Set(), codes: new Set() }; } // schema not run yet: degrade, never break queue
}
async function isBlocked(session, name, codeVal) {
  const b = await blockedKeys(session);
  return b.names.has(nameKey(name)) || (codeVal && b.codes.has(codeVal));
}
module.exports = async (req, res) => {
  if (!config().configured) return json(res, 503, { ok: false, error: 'SUPABASE_NOT_CONFIGURED', need: ['SUPABASE_URL', 'SUPABASE_SERVICE_ROLE_KEY'] });
  const session = (req.query && req.query.session) || 'midnight-outlaw-gospels';
  try {
    if (req.method === 'GET') {
      const songs = await sb(`song_queue?session_slug=eq.${encodeURIComponent(session)}&status=in.(now_playing,up_next)&order=created_at.asc`);
      const cohost = await sb(`cohost_queue?session_slug=eq.${encodeURIComponent(session)}&order=created_at.asc`);
      const top5 = await sb(`top5_leaderboard?session_slug=eq.${encodeURIComponent(session)}&order=points.desc,updated_at.desc&limit=5`);
      const blk = await blockedKeys(session);
      const visibleSongs = songs.filter(s => !blk.names.has(nameKey(s.artist_name)) && !(s.submission_code && blk.codes.has(s.submission_code)));
      const visibleCohost = cohost.filter(c => c.status !== 'removed' && !blk.names.has(nameKey(c.name)));
      const visibleTop5 = top5.filter(t => !blk.names.has(nameKey(t.name)));
      let thanks = [], sideChatMode = 'host_only';
      try { thanks = await sb(`thanks_events?session_slug=eq.${encodeURIComponent(session)}&order=created_at.desc&limit=5`); } catch (e) {}
      try { const sr = await sb(`sessions?slug=eq.${encodeURIComponent(session)}&select=side_chat_mode`); if (sr[0] && sr[0].side_chat_mode) sideChatMode = sr[0].side_chat_mode; } catch (e) {}
      let played = [];
      try { played = await sb(`song_queue?session_slug=eq.${encodeURIComponent(session)}&status=eq.played&order=updated_at.desc&limit=20`); } catch (e) {}
      played = played.filter(s => !blk.names.has(nameKey(s.artist_name)) && !(s.submission_code && blk.codes.has(s.submission_code)));
      const now = visibleSongs.find(s => s.status === 'now_playing') || null;
      const votes = now ? await sb(`votes?session_slug=eq.${encodeURIComponent(session)}&song_queue_id=eq.${now.id}&order=created_at.asc&limit=500`) : [];
      return json(res, 200, { ok: true, now_playing: now, played, up_next: sortQueue(visibleSongs.filter(s => s.status === 'up_next')), cohost: visibleCohost, top5: visibleTop5, votes, thanks, side_chat_mode: sideChatMode });
    }
    if (req.method === 'POST') {
      let b = req.body || {}; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
      if (await isBlocked(session, b.name || b.artist_name || b.voter_name, b.submission_code)) return json(res, 403, { ok: false, error: 'BLOCKED', message: BLOCKED_MSG });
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
      if (process.env.REQUIRE_HOST_TOKEN === '1') { // enforcement on before selling: fail closed
        if (!process.env.HOST_ADMIN_TOKEN) return json(res, 503, { ok: false, error: 'HOST_TOKEN_NOT_CONFIGURED' });
        if (req.headers['x-host-token'] !== process.env.HOST_ADMIN_TOKEN) return json(res, 401, { ok: false, error: 'HOST_TOKEN_REQUIRED' }); }
      let b = req.body || {}; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
      const rows = await sb(`song_queue?id=eq.${encodeURIComponent(b.id)}`, { method: 'PATCH', body: JSON.stringify({ status: b.status, updated_at: new Date().toISOString() }) });
      return json(res, 200, { ok: true, entry: rows[0] });
    }
    return json(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
  } catch (e) { return json(res, 500, { ok: false, error: String(e.message || e) }); }
};
module.exports._test = { sortQueue };
