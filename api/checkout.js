const { config, sb, json } = require('./_supabase');
// Creates a pending payment. Money goes to host's own Stripe/Square/link — Hub never holds funds.
// Automated bump happens ONLY in /api/webhook/payment after provider confirmation.
module.exports = async (req, res) => {
  if (req.method !== 'POST') return json(res, 405, { ok: false, error: 'METHOD_NOT_ALLOWED' });
  if (!config().configured) return json(res, 503, { ok: false, error: 'SUPABASE_NOT_CONFIGURED' });
  const b = req.body || {};
  const kind = ['tip', 'bandit_boost', 'throne', 'velvet_rose', 'gold_mic', 'outlaw_salute'].includes(b.kind) ? b.kind : 'tip';
  try {
    try { const blk = await sb(`blocked_viewers?session_slug=eq.${encodeURIComponent(b.session || 'midnight-outlaw-gospels')}&name_key=eq.${encodeURIComponent(String(b.payer_name || '').trim().toLowerCase())}&select=id`);
      if (blk.length) return json(res, 403, { ok: false, error: 'BLOCKED', message: 'You have been blocked from this show.' }); } catch (e) {}
    const rows = await sb('payments', { method: 'POST', body: JSON.stringify({
      session_slug: b.session || 'midnight-outlaw-gospels', song_queue_id: b.song_queue_id || null,
      payer_name: String(b.payer_name || '').slice(0, 80), kind, amount_cents: Number(b.amount_cents || 0),
      provider: process.env.STRIPE_SECRET_KEY ? 'stripe' : 'manual', submission_code: b.submission_code || null,
    }) });
    const payment = rows[0];
    const price = kind === 'throne' ? process.env.STRIPE_PRICE_THRONE : process.env.STRIPE_PRICE_BANDIT_BOOST;
    if (process.env.STRIPE_SECRET_KEY && price) {
      const form = new URLSearchParams({
        mode: 'payment', 'line_items[0][price]': price, 'line_items[0][quantity]': '1',
        success_url: 'https://creator-hub-test-drive.vercel.app/?paid=1', cancel_url: 'https://creator-hub-test-drive.vercel.app/?paid=0',
        'metadata[payment_id]': payment.id, 'metadata[kind]': kind, 'metadata[submission_code]': b.submission_code || '',
      });
      const r = await fetch('https://api.stripe.com/v1/checkout/sessions', { method: 'POST', headers: { Authorization: `Bearer ${process.env.STRIPE_SECRET_KEY}` }, body: form });
      const s = await r.json();
      if (!r.ok) return json(res, 502, { ok: false, error: 'STRIPE_CHECKOUT_FAILED', detail: s.error && s.error.message });
      return json(res, 201, { ok: true, payment_id: payment.id, checkout_url: s.url, status: 'pending_webhook_confirmation' });
    }
    const link = kind === 'throne' ? process.env.CHECKOUT_URL_THRONE : kind === 'bandit_boost' ? process.env.CHECKOUT_URL_BANDIT_BOOST : process.env.CHECKOUT_URL_TIP;
    return json(res, 201, { ok: true, payment_id: payment.id, checkout_url: link || null, status: 'pending_manual_or_webhook_confirmation', note: link ? 'Host payment link; bump after webhook/manual confirm.' : 'Set CHECKOUT_URL_* or Stripe env vars in Vercel.' });
  } catch (e) { return json(res, 500, { ok: false, error: String(e.message || e) }); }
};
