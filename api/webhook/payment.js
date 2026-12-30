const crypto = require('crypto');
const { config, sb, json } = require('../_supabase');
module.exports.config = { api: { bodyParser: false } };
function rawBody(req) { return new Promise((resolve, reject) => { const c = []; req.on('data', d => c.push(d)); req.on('end', () => resolve(Buffer.concat(c))); req.on('error', reject); }); }
function verifyStripe(raw, sigHeader, secret) {
  if (!secret || !sigHeader) return false;
  const parts = Object.fromEntries(sigHeader.split(',').map(p => p.split('=')));
  if (!parts.t || !parts.v1) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${parts.t}.${raw.toString('utf8')}`).digest('hex');
  try { return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(parts.v1)); } catch { return false; }
}
const POINTS = { tip: 1, velvet_rose: 1, gold_mic: 1, outlaw_salute: 1, bandit_boost: 3, throne: 10 };
async function confirm(paymentId, eventId, providerPaymentId) {
  const found = await sb(`payments?id=eq.${encodeURIComponent(paymentId)}`);
  if (!found.length) throw new Error('PAYMENT_NOT_FOUND');
  const p = found[0];
  if (p.status === 'confirmed') return { already: true, payment: p }; // idempotent
  const now = new Date().toISOString();
  const updated = await sb(`payments?id=eq.${p.id}`, { method: 'PATCH', body: JSON.stringify({ status: 'confirmed', confirmed_at: now, provider_event_id: eventId || null, provider_payment_id: providerPaymentId || null }) });
  if (p.song_queue_id && (p.kind === 'bandit_boost' || p.kind === 'throne')) {
    await sb(`song_queue?id=eq.${p.song_queue_id}`, { method: 'PATCH', body: JSON.stringify({ tier: p.kind, status: 'up_next', paid_at: now, updated_at: now }) });
  }
  if (p.payer_name) {
    const existing = await sb(`top5_leaderboard?session_slug=eq.${encodeURIComponent(p.session_slug)}&name=eq.${encodeURIComponent(p.payer_name)}`);
    const pts = (existing[0] ? existing[0].points : 0) + (POINTS[p.kind] || 1);
    await sb('top5_leaderboard?on_conflict=session_slug,name', { method: 'POST', prefer: 'resolution=merge-duplicates,return=representation', body: JSON.stringify({ session_slug: p.session_slug, name: p.payer_name, points: pts, latest_action: p.kind, updated_at: now }) });
  }
  return { already: false, payment: updated[0] };
}
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
  if (!config().configured) return json(res, 503, { ok: false, error: 'SUPABASE_NOT_CONFIGURED' });
  const raw = await rawBody(req);
  let event; try { event = JSON.parse(raw.toString('utf8') || '{}'); } catch { return json(res, 400, { ok: false, error: 'BAD_JSON' }); }
  const stripeOk = verifyStripe(raw, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  const sharedOk = process.env.PAYMENT_WEBHOOK_SECRET && req.headers['x-webhook-secret'] === process.env.PAYMENT_WEBHOOK_SECRET;
  if (!stripeOk && !sharedOk) return json(res, 401, { ok: false, error: 'WEBHOOK_SIGNATURE_REQUIRED' });
  try {
    // Stripe checkout.session.completed, or generic {payment_id,event_id} with shared secret (Square/manual bridge).
    const obj = event.data && event.data.object ? event.data.object : event;
    const paymentId = (obj.metadata && obj.metadata.payment_id) || obj.payment_id;
    if (!paymentId) return json(res, 400, { ok: false, error: 'PAYMENT_ID_MISSING' });
    if (event.type && event.type !== 'checkout.session.completed' && !sharedOk) return json(res, 200, { ok: true, ignored: event.type });
    const result = await confirm(paymentId, event.id || obj.event_id || null, obj.payment_intent || obj.id || null);
    return json(res, 200, { ok: true, confirmed: true, already: result.already });
  } catch (e) { return json(res, 500, { ok: false, error: String(e.message || e) }); }
};
module.exports._test = { verifyStripe, POINTS };
