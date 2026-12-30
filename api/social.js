const { config, sb, json } = require('./_supabase');
// Host side-chat (whisper), block/mute, Send Thanks, audit log.
// Tables: side_chats, side_chat_messages, blocked_viewers, thanks_events, audit_log
// (see supabase/schema.sql — idempotent). If tables are not created yet, GET
// degrades gracefully with schema_needed:true so the Hub keeps working locally.
const BLOCKED_MSG = 'You have been blocked from this show.';
const nameKey = n => String(n || '').trim().toLowerCase().replace(/\s+/g, ' ').slice(0, 80);
const clean = (v, n) => String(v || '').trim().slice(0, n);
function hostOk(req) {
  // Test-drive: host actions work without hunting a token. Before selling,
  // set REQUIRE_HOST_TOKEN=1 in Vercel to enforce HOST_ADMIN_TOKEN.
  const token = req.headers['x-host-token'];
  if (process.env.REQUIRE_HOST_TOKEN === '1') return !!process.env.HOST_ADMIN_TOKEN && token === process.env.HOST_ADMIN_TOKEN; // fail closed
  return true; // empty or stale token never blocks the host in test-drive
}
async function audit(session, action, name, detail) {
  try { await sb('audit_log', { method: 'POST', body: JSON.stringify({ session_slug: session, action, viewer_name: clean(name, 80), detail: clean(detail, 300) }) }); } catch (e) {}
}
async function getMode(session) {
  try {
    const rows = await sb(`sessions?slug=eq.${encodeURIComponent(session)}&select=side_chat_mode`);
    return (rows[0] && rows[0].side_chat_mode) || 'host_only';
  } catch (e) { return 'host_only'; }
}
async function blockedRow(session, name, code) {
  const k = nameKey(name);
  let rows = [];
  if (k) rows = await sb(`blocked_viewers?session_slug=eq.${encodeURIComponent(session)}&name_key=eq.${encodeURIComponent(k)}&select=*`);
  if (!rows.length && code) rows = await sb(`blocked_viewers?session_slug=eq.${encodeURIComponent(session)}&submission_code=eq.${encodeURIComponent(code)}&select=*`);
  return rows[0] || null;
}
async function findChat(session, name, code) {
  const k = nameKey(name);
  let rows = await sb(`side_chats?session_slug=eq.${encodeURIComponent(session)}&name_key=eq.${encodeURIComponent(k)}&order=created_at.desc&limit=1`);
  if (!rows.length && code) rows = await sb(`side_chats?session_slug=eq.${encodeURIComponent(session)}&submission_code=eq.${encodeURIComponent(code)}&order=created_at.desc&limit=1`);
  return rows[0] || null;
}
async function upsertChat(session, name, code, status, initiatedBy) {
  const existing = await findChat(session, name, code);
  const body = { viewer_name: clean(name, 80), name_key: nameKey(name), submission_code: code || (existing && existing.submission_code) || null, status, initiated_by: initiatedBy, updated_at: new Date().toISOString() };
  if (existing) {
    const rows = await sb(`side_chats?id=eq.${existing.id}`, { method: 'PATCH', body: JSON.stringify(body) });
    return rows[0];
  }
  const rows = await sb('side_chats', { method: 'POST', body: JSON.stringify({ session_slug: session, ...body }) });
  return rows[0];
}
async function messages(chatId) {
  if (!chatId) return [];
  return sb(`side_chat_messages?chat_id=eq.${chatId}&order=created_at.asc&limit=200`);
}
async function addTopPoint(session, name, action) {
  const rows = await sb(`top5_leaderboard?session_slug=eq.${encodeURIComponent(session)}&name=eq.${encodeURIComponent(clean(name, 80))}`);
  if (rows[0]) {
    await sb(`top5_leaderboard?id=eq.${rows[0].id}`, { method: 'PATCH', body: JSON.stringify({ points: (rows[0].points || 0) + 1, latest_action: action, updated_at: new Date().toISOString() }) });
  } else {
    await sb('top5_leaderboard', { method: 'POST', body: JSON.stringify({ session_slug: session, name: clean(name, 80), points: 1, latest_action: action }) });
  }
}
const schemaMissing = e => /side_chats|side_chat_messages|blocked_viewers|thanks_events|audit_log|side_chat_mode|PGRST|42P01|42703/i.test(String(e.message || e));

module.exports = async (req, res) => {
  if (!config().configured) return json(res, 503, { ok: false, error: 'SUPABASE_NOT_CONFIGURED' });
  const session = (req.query && req.query.session) || 'midnight-outlaw-gospels';
  try {
    if (req.method === 'GET') {
      const name = (req.query && req.query.name) || '';
      const code = (req.query && req.query.code) || '';
      try {
        const mode = await getMode(session);
        const blocked = await sb(`blocked_viewers?session_slug=eq.${encodeURIComponent(session)}&order=created_at.desc&limit=100`);
        const chats = await sb(`side_chats?session_slug=eq.${encodeURIComponent(session)}&status=in.(requested,open)&order=updated_at.desc&limit=50`);
        const thanks = await sb(`thanks_events?session_slug=eq.${encodeURIComponent(session)}&order=created_at.desc&limit=5`);
        const auditRows = await sb(`audit_log?session_slug=eq.${encodeURIComponent(session)}&order=created_at.desc&limit=30`);
        let mine = null, myMessages = [], myBlocked = null;
        if (name || code) {
          myBlocked = await blockedRow(session, name, code);
          mine = await findChat(session, name, code);
          if (mine && !myBlocked) myMessages = await messages(mine.id);
        }
        return json(res, 200, { ok: true, mode, blocked, chats, thanks, audit: auditRows, mine, messages: myMessages, blocked_me: myBlocked ? { blocked: myBlocked.blocked, muted: myBlocked.muted, message: BLOCKED_MSG } : null });
      } catch (e) {
        if (schemaMissing(e)) return json(res, 200, { ok: true, schema_needed: true, mode: 'host_only', blocked: [], chats: [], thanks: [], audit: [], mine: null, messages: [], note: 'Run supabase/schema.sql once in Supabase SQL Editor to enable live whisper/block/thanks.' });
        throw e;
      }
    }
    if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
    let b = req.body || {}; if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
    const action = b.action;
    const name = clean(b.name, 80);
    const code = clean(b.submission_code, 40) || null;
    const hostActions = ['host_open', 'host_send', 'accept', 'decline', 'block', 'mute', 'unblock', 'report_ban', 'thanks', 'set_mode'];
    if (hostActions.includes(action) && !hostOk(req)) return json(res, 401, { ok: false, error: 'HOST_TOKEN_REQUIRED' });

    try {
      if (action === 'set_mode') {
        const mode = ['host_only', 'anyone', 'off'].includes(b.mode) ? b.mode : 'host_only';
        await sb(`sessions?slug=eq.${encodeURIComponent(session)}`, { method: 'PATCH', body: JSON.stringify({ side_chat_mode: mode }) });
        await audit(session, 'set_mode', '', mode);
        return json(res, 200, { ok: true, mode });
      }
      if (action === 'request') { // viewer asks to whisper
        const mode = await getMode(session);
        if (mode === 'off') return json(res, 403, { ok: false, error: 'SIDE_CHAT_OFF', message: 'Side-chat is off for this show.' });
        if (mode === 'host_only') return json(res, 403, { ok: false, error: 'HOST_INITIATES_ONLY', message: 'The host opens private chats. Watch for a whisper from the host.' });
        const blk = await blockedRow(session, name, code);
        if (blk) return json(res, 403, { ok: false, error: 'BLOCKED', message: BLOCKED_MSG });
        const chat = await upsertChat(session, name, code, 'requested', 'viewer');
        await audit(session, 'whisper_request', name, '');
        return json(res, 201, { ok: true, chat });
      }
      if (action === 'host_open' || action === 'accept') {
        const blk = await blockedRow(session, name, code);
        if (blk) return json(res, 403, { ok: false, error: 'BLOCKED', message: BLOCKED_MSG });
        const chat = await upsertChat(session, name, code, 'open', action === 'accept' ? 'viewer' : 'host');
        await audit(session, action, name, '');
        return json(res, 200, { ok: true, chat, messages: await messages(chat.id) });
      }
      if (action === 'decline') {
        const chat = await upsertChat(session, name, code, 'declined', 'viewer');
        await audit(session, 'decline', name, '');
        return json(res, 200, { ok: true, chat });
      }
      if (action === 'host_send' || action === 'viewer_send') {
        const blk = await blockedRow(session, name, code);
        if (blk) return json(res, 403, { ok: false, error: 'BLOCKED', message: BLOCKED_MSG });
        let chat = await findChat(session, name, code);
        if (action === 'host_send') {
          if ((await getMode(session)) === 'off') return json(res, 403, { ok: false, error: 'SIDE_CHAT_OFF' });
          chat = await upsertChat(session, name, code, 'open', 'host');
        } else if (!chat || chat.status !== 'open') {
          return json(res, 403, { ok: false, error: 'NO_OPEN_CHAT', message: 'No open private chat yet. The host opens it first.' });
        }
        const rows = await sb('side_chat_messages', { method: 'POST', body: JSON.stringify({ chat_id: chat.id, session_slug: session, sender: action === 'host_send' ? 'host' : 'viewer', body: clean(b.body, 500) }) });
        await sb(`side_chats?id=eq.${chat.id}`, { method: 'PATCH', body: JSON.stringify({ updated_at: new Date().toISOString() }) });
        return json(res, 201, { ok: true, chat, message: rows[0], messages: await messages(chat.id) });
      }
      if (action === 'block' || action === 'mute' || action === 'report_ban') {
        const isBlock = action !== 'mute';
        const existing = await blockedRow(session, name, code);
        const body = { viewer_name: name, name_key: nameKey(name), submission_code: code || (existing && existing.submission_code) || null, blocked: isBlock || Boolean(existing && existing.blocked), muted: action === 'mute' || Boolean(existing && existing.muted), reason: clean(b.reason || action, 200) };
        let row;
        if (existing) row = (await sb(`blocked_viewers?id=eq.${existing.id}`, { method: 'PATCH', body: JSON.stringify(body) }))[0];
        else row = (await sb('blocked_viewers', { method: 'POST', body: JSON.stringify({ session_slug: session, ...body }) }))[0];
        // Close side-chat, remove from active queues.
        try { await sb(`side_chats?session_slug=eq.${encodeURIComponent(session)}&name_key=eq.${encodeURIComponent(nameKey(name))}`, { method: 'PATCH', body: JSON.stringify({ status: 'blocked', updated_at: new Date().toISOString() }) }); } catch (e) {}
        try { await sb(`song_queue?session_slug=eq.${encodeURIComponent(session)}&artist_name=eq.${encodeURIComponent(name)}&status=in.(up_next,pending_payment)`, { method: 'PATCH', body: JSON.stringify({ status: 'skipped', updated_at: new Date().toISOString() }) }); } catch (e) {}
        try { await sb(`cohost_queue?session_slug=eq.${encodeURIComponent(session)}&name=eq.${encodeURIComponent(name)}`, { method: 'PATCH', body: JSON.stringify({ status: 'removed' }) }); } catch (e) {}
        await audit(session, action, name, body.reason);
        return json(res, 200, { ok: true, entry: row, message: BLOCKED_MSG });
      }
      if (action === 'unblock') {
        const existing = await blockedRow(session, name, code);
        if (existing) await sb(`blocked_viewers?id=eq.${existing.id}`, { method: 'DELETE', prefer: 'return=minimal' });
        await audit(session, 'unblock', name, '');
        return json(res, 200, { ok: true });
      }
      if (action === 'thanks') {
        const kind = ['velvet_rose', 'gold_mic', 'crown_salute', 'custom'].includes(b.kind) ? b.kind : 'custom';
        const label = { velvet_rose: '🌹 Velvet Rose', gold_mic: '🎙️ Gold Mic', crown_salute: '👑 Crown Salute', custom: '💛 Thank you' }[kind];
        const rows = await sb('thanks_events', { method: 'POST', body: JSON.stringify({ session_slug: session, viewer_name: name, kind, note: clean(b.note, 200) }) });
        await addTopPoint(session, name, 'Host thanks — ' + label);
        await audit(session, 'thanks', name, kind);
        return json(res, 201, { ok: true, thanks: rows[0], alert: `Host thanked ${name}! ${label}` });
      }
      return json(res, 400, { ok: false, error: 'UNKNOWN_ACTION' });
    } catch (e) {
      if (schemaMissing(e)) return json(res, 503, { ok: false, error: 'SCHEMA_NEEDED', message: 'Run supabase/schema.sql once in Supabase SQL Editor to enable live whisper/block/thanks.' });
      throw e;
    }
  } catch (e) { return json(res, 500, { ok: false, error: String(e.message || e) }); }
};
module.exports._test = { nameKey, BLOCKED_MSG };
