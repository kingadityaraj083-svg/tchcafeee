export async function fetchSettingsFromServer() {
  const res = await fetch('/api/settings', { cache: 'no-store' });
  const data = await res.json();
  if (!res.ok || !data.settings) {
    throw new Error(data.error || 'Unable to load café settings from database.');
  }
  return data.settings;
}

export async function updateSettingsOnServer(updates) {
  const res = await fetch('/api/settings', {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  const data = await res.json();
  if (!res.ok || !data.settings) {
    throw new Error(data.error || 'Could not save settings to database.');
  }
  return data.settings;
}

export async function fetchOrdersForOwner() {
  const res = await fetch('/api/orders', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok || !Array.isArray(data.orders)) {
    throw new Error(data.error || 'Unable to load orders from database.');
  }
  return data.orders;
}

export async function fetchOrderByIdFromServer(orderId) {
  const normalized = String(orderId || '').trim().toUpperCase();
  if (!normalized) return null;
  const res = await fetch(`/api/orders/${encodeURIComponent(normalized)}`, {
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Unable to fetch order status.');
  }
  return data.order || null;
}

export async function placeOrderOnServer(payload) {
  const res = await fetch('/api/orders', {
    method: 'POST',
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.order) {
    throw new Error(data.error || 'Could not place order.');
  }
  return data.order;
}

export async function updateOrderOnServer(orderId, updates) {
  const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  const data = await res.json();
  if (!res.ok || !data.order) {
    throw new Error(data.error || 'Could not update order.');
  }
  return data.order;
}
