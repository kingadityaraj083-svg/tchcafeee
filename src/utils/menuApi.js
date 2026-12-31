export async function fetchMenuItems() {
  const res = await fetch('/api/menu', { cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || 'Failed to load menu items from Supabase.');
  }
  return Array.isArray(data.items) ? data.items : [];
}

export async function createMenuItemOnServer(payload) {
  const res = await fetch('/api/menu', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  if (!res.ok || !data.item) {
    throw new Error(data.error || 'Could not add menu item.');
  }
  return data.item;
}

export async function updateMenuItemOnServer(id, updates) {
  const res = await fetch(`/api/menu/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updates),
  });
  const data = await res.json();
  if (!res.ok || !data.item) {
    throw new Error(data.error || 'Could not update menu item.');
  }
  return data.item;
}

export async function deleteMenuItemOnServer(id) {
  const res = await fetch(`/api/menu/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  const data = await res.json();
  if (!res.ok || !data.deleted) {
    throw new Error(data.error || 'Could not delete menu item.');
  }
  return data;
}

export async function updateBulkStockOnServer({ soldOut = false, ids = null } = {}) {
  const res = await fetch('/api/menu/bulk-stock', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ soldOut: Boolean(soldOut), ids }),
  });
  const data = await res.json();
  if (!res.ok || !Array.isArray(data.items)) {
    throw new Error(data.error || 'Could not update bulk stock status.');
  }
  return data;
}
