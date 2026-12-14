exports.handler = async event => {
  if (event.httpMethod !== 'POST') return { statusCode: 405, body: 'Method not allowed.' };

  const callback = JSON.parse(event.body || '{}');
  console.log('M-Pesa callback:', JSON.stringify(callback));

  return {
    statusCode: 200,
    headers: {'Content-Type':'application/json'},
    body: JSON.stringify({ ResultCode: 0, ResultDesc: 'Accepted' })
  };
};
