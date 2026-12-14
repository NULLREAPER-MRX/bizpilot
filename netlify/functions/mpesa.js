const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Content-Type': 'application/json'
};

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (/^07\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^01\d{8}$/.test(digits)) return `254${digits.slice(1)}`;
  if (/^254\d{9}$/.test(digits)) return digits;
  throw new Error('Enter a valid Kenyan M-Pesa phone number.');
}

function darajaTimestamp(date = new Date()) {
  const pad = n => String(n).padStart(2, '0');
  return `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}`;
}

exports.handler = async event => {
  if (event.httpMethod === 'OPTIONS') return { statusCode: 204, headers, body: '' };
  if (event.httpMethod !== 'POST') return { statusCode: 405, headers, body: JSON.stringify({ error: 'Method not allowed.' }) };

  try {
    const body = JSON.parse(event.body || '{}');
    const phone = normalizePhone(body.phone);
    const amount = Math.round(Number(body.amount));
    if (!Number.isFinite(amount) || amount < 1) throw new Error('Enter a valid payment amount.');

    const {
      MPESA_CONSUMER_KEY,
      MPESA_CONSUMER_SECRET,
      MPESA_SHORTCODE,
      MPESA_PASSKEY,
      MPESA_CALLBACK_URL,
      MPESA_ENV = 'sandbox'
    } = process.env;

    if (!MPESA_CONSUMER_KEY || !MPESA_CONSUMER_SECRET || !MPESA_SHORTCODE || !MPESA_PASSKEY) {
      return { statusCode: 503, headers, body: JSON.stringify({ error: 'M-Pesa is not configured yet.' }) };
    }

    const baseUrl = MPESA_ENV === 'production'
      ? 'https://api.safaricom.co.ke'
      : 'https://sandbox.safaricom.co.ke';
    const credentials = Buffer.from(`${MPESA_CONSUMER_KEY}:${MPESA_CONSUMER_SECRET}`).toString('base64');
    const authResponse = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
      headers: { Authorization: `Basic ${credentials}` }
    });
    const auth = await authResponse.json();
    if (!authResponse.ok || !auth.access_token) throw new Error('M-Pesa authentication failed.');

    const timestamp = darajaTimestamp();
    const password = Buffer.from(`${MPESA_SHORTCODE}${MPESA_PASSKEY}${timestamp}`).toString('base64');
    const callbackUrl = MPESA_CALLBACK_URL || `${process.env.URL}/.netlify/functions/mpesa-callback`;
    const pushResponse = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${auth.access_token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        BusinessShortCode: MPESA_SHORTCODE,
        Password: password,
        Timestamp: timestamp,
        TransactionType: 'CustomerPayBillOnline',
        Amount: amount,
        PartyA: phone,
        PartyB: MPESA_SHORTCODE,
        PhoneNumber: phone,
        CallBackURL: callbackUrl,
        AccountReference: String(body.accountReference || 'BizPilot').slice(0, 12),
        TransactionDesc: String(body.transactionDescription || 'Sale payment').slice(0, 13)
      })
    });
    const push = await pushResponse.json();
    if (!pushResponse.ok || push.errorCode) {
      throw new Error(push.errorMessage || 'M-Pesa rejected the payment request.');
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify({
        merchantRequestId: push.MerchantRequestID,
        checkoutRequestId: push.CheckoutRequestID,
        customerMessage: push.CustomerMessage
      })
    };
  } catch (error) {
    return { statusCode: 400, headers, body: JSON.stringify({ error: error.message }) };
  }
};
