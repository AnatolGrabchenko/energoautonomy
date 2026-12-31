const { randomUUID } = require('crypto');
const { saveOrder } = require('./_lib/db');

const clean = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const phonePattern = /^[+()\d\s-]{8,30}$/;

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ ok: false, error: 'Method not allowed' });
  }
  try {
    const customer = req.body?.customer || {};
    const items = req.body?.items;
    const name = clean(customer.name, 100);
    const phone = clean(customer.phone, 30);
    const city = clean(customer.city, 100);\n    const delivery = clean(customer.delivery, 100);\n    const deliveryDetails = clean(customer.deliveryDetails, 200);\n    const website = clean(customer.website, 120);\n    if (website) return res.status(400).json({ ok: false, error: 'Invalid request' });
    const comment = clean(customer.comment, 500);
    if (!name || !phonePattern.test(phone) || !city) {
      return res.status(400).json({ ok: false, error: 'Перевірте ім’я, телефон і місто.' });
    }
    if (!Array.isArray(items) || items.length < 1 || items.length > 50) {
      return res.status(400).json({ ok: false, error: 'Кошик порожній або містить забагато позицій.' });
    }
    const normalized = items.map(item => ({
      product_id: clean(item.id, 100),
      name: clean(item.name, 240),
      sku: clean(item.sku, 100),
      quantity: Math.max(1, Math.min(99, Number.parseInt(item.quantity, 10) || 1)),
      displayed_price: Number.isFinite(Number(item.displayedPrice)) && Number(item.displayedPrice) > 0 ? Number(item.displayedPrice) : null
    })).filter(item => item.product_id && item.name);
    if (!normalized.length) return res.status(400).json({ ok: false, error: 'Не вдалося прочитати товари у кошику.' });

    const orderId = 'EA-' + new Date().toISOString().slice(0,10).replace(/-/g,'') + '-' + randomUUID().slice(0,8).toUpperCase();
    const lines = normalized.map(x => `• ${x.name} × ${x.quantity}${x.sku ? ' (' + x.sku + ')' : ''}`).join('\n');
    const order = {
      order_id: orderId, customer_name: name, phone, city, delivery: [delivery || 'Потрібне узгодження', deliveryDetails].filter(Boolean).join(' · '),
      payment_method: 'Після підтвердження менеджером', payment_status: 'not_started',
      order_status: 'new', total: null, currency: 'UAH', items: normalized, comment,
      payment_provider: 'manager_confirmation'
    };
    let saved = false;
    try { const result = await saveOrder(order); saved = Array.isArray(result) ? result.length > 0 : !!result; }
    catch (error) { console.error('Order persistence failed', error.status || error.message); }

    let notified = false;
    if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID) {
      const message = `Нова заявка ENERGOAUTONOMY ${orderId}\nІм’я: ${name}\nТелефон: ${phone}\nМісто: ${city}\n\n${lines}\n\nКоментар: ${comment || '—'}`;
      const response = await fetch('https://api.telegram.org/bot' + process.env.TELEGRAM_BOT_TOKEN + '/sendMessage', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: message }),
        signal: AbortSignal.timeout(8000)
      });
      const result = await response.json();
      notified = response.ok && result.ok === true;
      if (!notified) console.error('Telegram order notification failed');
    }
    if (!saved && !notified) {
      return res.status(503).json({ ok: false, error: 'Зараз не налаштовано канал приймання заявок. Спробуйте пізніше або зателефонуйте менеджеру.' });
    }
    return res.status(200).json({ ok: true, orderId, saved, notified });
  } catch (error) {
    console.error('Order API error', error.message);
    return res.status(500).json({ ok: false, error: 'Не вдалося оформити заявку. Спробуйте ще раз.' });
  }
};
