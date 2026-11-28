function send(res: any, status: number, body: Record<string, unknown>) {
  res.status(status).json(body);
}

function getObject(value: any): any {
  if (!value || typeof value !== 'object') return {};
  return value.data && typeof value.data === 'object' ? value.data : value;
}

function getId(value: any): string | undefined {
  const item = getObject(value);
  return item.id || item.customerId || item.installmentId || item.applicationId;
}

async function credablyRequest(path: string, method: string, body?: unknown, idempotencyKey?: string) {
  const key = process.env.CREDABLY_API_KEY;
  const base = (process.env.CREDABLY_BASE_URL || 'https://api.credably.ng').replace(/\/+$/, '');
  if (!key) throw new Error('Credably API key is missing from the server environment.');
  const response = await fetch(base + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + key,
      Accept: 'application/json',
      'Content-Type': 'application/json',
      ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await response.text();
  let data: any = {};
  try { data = text ? JSON.parse(text) : {}; } catch { data = { message: text }; }
  if (!response.ok) {
    const detail = data.message || data.error || data.detail || 'Credably returned HTTP ' + response.status;
    throw new Error(typeof detail === 'string' ? detail : JSON.stringify(detail));
  }
  return data;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return send(res, 405, { error: 'Method not allowed' });
  }

  try {
    const { product, customer, downPayment, tenureMonths, paymentInterval } = req.body || {};
    if (!product?.id || !product?.name || !Number.isFinite(Number(product?.price)) || !customer?.firstName || !customer?.lastName || !customer?.email || !customer?.phone || !customer?.dateOfBirth) {
      return send(res, 400, { error: 'Product and complete customer details are required.' });
    }
    const deposit = Number(downPayment);
    const term = Number(tenureMonths);
    if (!Number.isFinite(deposit) || deposit <= 0 || deposit >= Number(product.price)) {
      return send(res, 400, { error: 'Enter a valid down payment below the product price.' });
    }
    if (!Number.isInteger(term) || term < 1 || term > 24 || !['WEEKLY', 'BIWEEKLY', 'MONTHLY'].includes(paymentInterval)) {
      return send(res, 400, { error: 'Choose a valid repayment term and payment interval.' });
    }

    // Credably customer lookup avoids creating duplicate customer records.
    let customerId: string | undefined;
    try {
      const lookup = await credablyRequest('/v1/customers/lookup', 'POST', { phone: customer.phone });
      customerId = getId(lookup);
    } catch (error: any) {
      // A not-found lookup is expected for a first-time customer; other errors
      // are surfaced rather than silently bypassing authentication or validation.
      if (!/404|not found|no customer/i.test(error?.message || '')) throw error;
    }

    if (!customerId) {
      const created = await credablyRequest('/v1/customers', 'POST', {
        firstName: customer.firstName,
        lastName: customer.lastName,
        dateOfBirth: customer.dateOfBirth,
        email: customer.email,
        phone: customer.phone,
      });
      customerId = getId(created);
    }
    if (!customerId) throw new Error('Credably did not return a customer ID.');

    // Use the store's existing product identifier. The customer never needs
    // to enter or look up a separate Credably product code.
    const installment = await credablyRequest('/v1/installments', 'POST', {
      productId: String(product.id),
      downPayment: deposit,
      customerId,
      tenureMonths: term,
    }, 'cleo-' + String(product.id) + '-' + customerId + '-' + Date.now());
    const installmentId = getId(installment);
    if (!installmentId) throw new Error('Credably did not return an installment application ID.');

    const confirmed = await credablyRequest('/v1/installments/' + encodeURIComponent(installmentId) + '/confirm', 'POST', {
      tenureMonths: term,
      paymentInterval,
    }, 'cleo-confirm-' + installmentId);

    return send(res, 200, {
      message: 'Application submitted to Credably.',
      applicationId: getId(confirmed) || installmentId,
      status: getObject(confirmed).status || getObject(installment).status || 'submitted',
    });
  } catch (error: any) {
    console.error('Credably application error:', error?.message || error);
    return send(res, 502, { error: error?.message || 'Credably could not process this application.' });
  }
}
