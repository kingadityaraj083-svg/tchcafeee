export async function fetchSupabaseStatus() {
  try {
    const res = await fetch('/api/supabase/status', { cache: 'no-store' });
    if (!res.ok) {
      return {
        configured: false,
        reachable: false,
        schemaReady: false,
        projectId: '',
        message: 'Supabase status unavailable.',
      };
    }
    return await res.json();
  } catch {
    return {
      configured: false,
      reachable: false,
      schemaReady: false,
      projectId: '',
      message: 'Offline — using local SQLite.',
    };
  }
}

export async function fetchSupabaseSchemaSql() {
  const res = await fetch('/api/supabase/schema', {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = await res.json();
  if (!res.ok || !data.sql) {
    throw new Error(data.error || 'Unable to load Supabase SQL schema.');
  }
  return data.sql;
}

export async function syncOrderToCloud(order) {
  if (!order) return { synced: false };
  try {
    const res = await fetch('/api/orders/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ order }),
    });
    if (!res.ok) return { synced: false };
    return await res.json();
  } catch {
    return { synced: false };
  }
}
