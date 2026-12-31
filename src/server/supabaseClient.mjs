import { EXTRA_CHEESE_CATEGORIES } from '../data/menu.js';

export class SupabaseError extends Error {
  constructor(status, message, code = '') {
    super(message);
    this.name = 'SupabaseError';
    this.status = status;
    this.code = code;
  }
}

function isPlaceholder(val) {
  const s = String(val || '').trim();
  return (
    !s ||
    s.includes('your_supabase') ||
    s.includes('your_key_here') ||
    s.includes('your_service_role')
  );
}

export function getSupabaseConfig(env = process.env) {
  const rawProjectId = String(env.SUPABASE_PROJECT_ID || '').trim();
  const rawUrl = String(env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim();
  const rawPub = String(
    env.SUPABASE_PUBLISHABLE_KEY ||
      env.VITE_SUPABASE_PUBLISHABLE_KEY ||
      env.SUPABASE_ANON_KEY ||
      env.VITE_SUPABASE_ANON_KEY ||
      ''
  ).trim();
  const rawSecret = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  const projectId = isPlaceholder(rawProjectId) ? '' : rawProjectId;
  let url = '';
  if (!isPlaceholder(rawUrl)) {
    url = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    url = url.replace(/\/+$/, '');
  } else if (projectId) {
    url = `https://${projectId}.supabase.co`;
  }

  const publishableKey = isPlaceholder(rawPub) ? '' : rawPub;
  const serviceRoleKey = isPlaceholder(rawSecret) ? '' : rawSecret;
  const ownerEmail = String(env.OWNER_EMAIL || '').trim().toLowerCase();

  return {
    configured: Boolean(url && publishableKey),
    url,
    publishableKey,
    serviceRoleKey,
    ownerEmail,
  };
}

export function isAllowedOwnerEmail(email, env = process.env) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) return false;
  const configuredOwner = getSupabaseConfig(env).ownerEmail;
  if (!configuredOwner) return true;
  return cleanEmail === configuredOwner;
}

export function parseBooleanFlag(value, fallback = false) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no' || normalized === '') {
      return false;
    }
  }
  return fallback;
}

export function slugifyMenuId(name) {
  const base = String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `item-${Date.now().toString(36)}`;
}

function buildHeaders(apiKey, bearerToken, extra = {}) {
  return {
    apikey: apiKey,
    Authorization: `Bearer ${bearerToken || apiKey}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function supabaseFetch(path, { method = 'GET', body, bearerToken, extraHeaders = {}, env = process.env, fetchImpl = fetch } = {}) {
  const cfg = getSupabaseConfig(env);
  if (!cfg.configured) {
    throw new SupabaseError(503, 'Database is not configured.');
  }

  let res;
  try {
    res = await fetchImpl(`${cfg.url}${path}`, {
      method,
      headers: buildHeaders(cfg.publishableKey, bearerToken || cfg.serviceRoleKey, extraHeaders),
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch (err) {
    const cause = err?.cause;
    const causeParts = [
      cause?.code,
      cause?.errno,
      cause?.hostname ? `host=${cause.hostname}` : '',
      cause?.message && cause.message !== err.message ? cause.message : '',
    ].filter(Boolean);
    const reason = causeParts.length > 0 ? `${err.message}: ${causeParts.join(' ')}` : err.message;
    console.error('[Supabase fetch error]', {
      endpoint: `${cfg.url}${path}`,
      method,
      message: err?.message,
      cause,
    });
    throw new SupabaseError(
      503,
      `Unable to reach the live Supabase database (${reason}). Please check your internet connection or server network access.`
    );
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }

  if (!res.ok) {
    const msg =
      data?.error_description ||
      data?.msg ||
      data?.message ||
      data?.error ||
      `Database request failed (${res.status}).`;
    const code = String(data?.code || '');
    if (res.status === 404 || code === 'PGRST205' || code === '42P01') {
      throw new SupabaseError(
        503,
        'Database tables have not been initialized yet in Supabase.',
        code
      );
    }
    throw new SupabaseError(res.status, msg, code);
  }

  return data;
}

// ---------- Mapping Helpers ----------
export function mapMenuRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    price: Number(row.price),
    description: row.description || '',
    tag: row.tag || '',
    supportsExtraCheese: Boolean(row.supports_extra_cheese),
    isSeasonalKhari: Boolean(row.is_seasonal_khari),
    veg: row.veg !== false,
    soldOut: Boolean(row.sold_out),
    sortOrder: Number(row.sort_order || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapOrderRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    customerName: row.customer_name,
    customerPhone: row.customer_phone || '',
    orderMode: row.order_mode,
    tableNumber: row.table_number || '',
    parcelFee: Number(row.parcel_fee || 0),
    parcelCount: Number(row.parcel_count || 0),
    paymentMethod: row.payment_method,
    paymentStatus: row.payment_status || 'Pending',
    razorpayOrderId: row.razorpay_order_id || '',
    razorpayPaymentId: row.razorpay_payment_id || '',
    status: row.status || 'Order Placed',
    items: Array.isArray(row.items) ? row.items : [],
    subtotal: Number(row.subtotal || 0),
    total: Number(row.total || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapSettingsRow(row) {
  if (!row) {
    return {
      khariOverride: 'auto',
      instagramUrl: 'https://www.instagram.com/tch_pune?evlk=anJ4NXphOGpua2sx',
      googleReviewUrl:
        'https://www.google.com/maps/place/TCH+BAKERY+%26+CAFETERIA/@18.4579299,73.8799075,17z/data=!4m18!1m9!3m8!1s0x3bc2eb001f4d561d:0x99195d87fbb40df6!2sTCH+BAKERY+%26+CAFETERIA!8m2!3d18.4579248!4d73.8824824!9m1!1b1!16s%2Fg%2F11yxfzfrf9!3m7!1s0x3bc2eb001f4d561d:0x99195d87fbb40df6!8m2!3d18.4579248!4d73.8824824!9m1!1b1!16s%2Fg%2F11yxfzfrf9?entry=ttu&g_ep=EgoyMDI2MTIxNi4wIKXMDSoASAFQAw%3D%3D',
    };
  }
  return {
    khariOverride: row.khari_override || 'auto',
    instagramUrl: row.instagram_url,
    googleReviewUrl: row.google_review_url,
    updatedAt: row.updated_at,
  };
}

// ---------- Supabase Auth ----------
export async function signInWithSupabaseAuth({ email, password }, env = process.env, fetchImpl = fetch) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail || !password) {
    throw new SupabaseError(400, 'Email and password are required.');
  }
  if (!isAllowedOwnerEmail(cleanEmail, env)) {
    throw new SupabaseError(403, 'Access restricted to the authorized café owner email.');
  }
  let data;
  try {
    data = await supabaseFetch('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: cleanEmail, password: String(password) },
      env,
      fetchImpl,
    });
  } catch (err) {
    if (err.status === 400) {
      throw new SupabaseError(401, err.message || 'Invalid email or password.', err.code);
    }
    throw err;
  }
  const authedEmail = data.user?.email || cleanEmail;
  if (!isAllowedOwnerEmail(authedEmail, env)) {
    await signOutSupabaseAuth(data.access_token, env, fetchImpl);
    throw new SupabaseError(403, 'Access restricted to the authorized café owner email.');
  }
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresIn: Number(data.expires_in || 3600),
    user: {
      id: data.user?.id || '',
      email: authedEmail,
      role: data.user?.role || 'authenticated',
    },
  };
}

export async function getSupabaseAuthUser(accessToken, env = process.env, fetchImpl = fetch) {
  if (!accessToken) return null;
  try {
    const user = await supabaseFetch('/auth/v1/user', {
      method: 'GET',
      bearerToken: accessToken,
      env,
      fetchImpl,
    });
    if (!user?.id || !isAllowedOwnerEmail(user.email, env)) return null;
    return {
      id: user.id,
      email: user.email || '',
      role: user.role || 'authenticated',
    };
  } catch (err) {
    if (err.status === 401 || err.status === 403) return null;
    throw err;
  }
}

export async function refreshSupabaseAuthSession(refreshToken, env = process.env, fetchImpl = fetch) {
  if (!refreshToken) return null;
  try {
    const data = await supabaseFetch('/auth/v1/token?grant_type=refresh_token', {
      method: 'POST',
      body: { refresh_token: refreshToken },
      env,
      fetchImpl,
    });
    if (!isAllowedOwnerEmail(data.user?.email, env)) {
      await signOutSupabaseAuth(data.access_token, env, fetchImpl);
      return null;
    }
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: Number(data.expires_in || 3600),
      user: {
        id: data.user?.id || '',
        email: data.user?.email || '',
        role: data.user?.role || 'authenticated',
      },
    };
  } catch (err) {
    if (err.status === 400 || err.status === 401 || err.status === 403) return null;
    throw err;
  }
}

export async function signOutSupabaseAuth(accessToken, env = process.env, fetchImpl = fetch) {
  if (!accessToken) return;
  try {
    await supabaseFetch('/auth/v1/logout', {
      method: 'POST',
      bearerToken: accessToken,
      env,
      fetchImpl,
    });
  } catch {
    // Ignore revoke errors on logout
  }
}

export async function sendSupabasePasswordReset({ email, redirectTo }, env = process.env, fetchImpl = fetch) {
  const cleanEmail = String(email || '').trim().toLowerCase();
  if (!cleanEmail) {
    throw new SupabaseError(400, 'Please enter your owner email address.');
  }
  const genericResponse = {
    requested: true,
    message:
      'If an owner account matches that email, a password reset link has been sent to your inbox.',
  };
  if (!isAllowedOwnerEmail(cleanEmail, env)) {
    return genericResponse;
  }
  await supabaseFetch('/auth/v1/recover', {
    method: 'POST',
    body: {
      email: cleanEmail,
      ...(redirectTo ? { redirect_to: redirectTo } : {}),
    },
    env,
    fetchImpl,
  });
  return genericResponse;
}

export async function verifySupabaseRecoveryToken({ accessToken, tokenHash }, env = process.env, fetchImpl = fetch) {
  if (accessToken) {
    const user = await getSupabaseAuthUser(accessToken, env, fetchImpl);
    if (!user) {
      return { valid: false, error: 'Reset link is invalid or has expired.' };
    }
    return { valid: true, accessToken, email: user.email };
  }

  if (tokenHash) {
    try {
      const data = await supabaseFetch('/auth/v1/verify', {
        method: 'POST',
        body: { type: 'recovery', token_hash: tokenHash },
        env,
        fetchImpl,
      });
      if (!data?.access_token || !isAllowedOwnerEmail(data.user?.email, env)) {
        return { valid: false, error: 'Reset token is invalid or has expired.' };
      }
      return {
        valid: true,
        accessToken: data.access_token,
        email: data.user?.email || '',
      };
    } catch (err) {
      return { valid: false, error: err.message || 'Reset token is invalid or has expired.' };
    }
  }

  return { valid: false, error: 'Reset token is missing.' };
}

export async function updateSupabasePassword({ accessToken, tokenHash, newPassword }, env = process.env, fetchImpl = fetch) {
  if (String(newPassword || '').length < 6) {
    throw new SupabaseError(400, 'New password must be at least 6 characters.');
  }
  const verified = await verifySupabaseRecoveryToken({ accessToken, tokenHash }, env, fetchImpl);
  if (!verified.valid || !verified.accessToken) {
    throw new SupabaseError(400, verified.error || 'Reset link is invalid or has expired.');
  }
  await supabaseFetch('/auth/v1/user', {
    method: 'PUT',
    bearerToken: verified.accessToken,
    body: { password: String(newPassword) },
    env,
    fetchImpl,
  });
  return {
    reset: true,
    message: 'Password updated successfully. Please sign in with your new password.',
  };
}

// ---------- Menu Items ----------
export async function fetchSupabaseMenu(env = process.env, fetchImpl = fetch) {
  const rows = await supabaseFetch(
    '/rest/v1/menu_items?select=*&order=sort_order.asc,created_at.asc',
    { env, fetchImpl }
  );
  return Array.isArray(rows) ? rows.map(mapMenuRow) : [];
}

export async function createSupabaseMenuItem(payload, authToken, env = process.env, fetchImpl = fetch) {
  const name = String(payload?.name || '').trim();
  const category = String(payload?.category || '').trim();
  const price = Math.round(Number(payload?.price));
  if (!name) throw new SupabaseError(400, 'Item name is required.');
  if (!category) throw new SupabaseError(400, 'Category is required.');
  if (!Number.isFinite(price) || price <= 0) {
    throw new SupabaseError(400, 'Price must be a positive number in INR.');
  }

  const existing = await fetchSupabaseMenu(env, fetchImpl);
  const existingIds = new Set(existing.map((m) => m.id));
  const baseSlug = slugifyMenuId(name);
  let id = baseSlug;
  let suffix = 2;
  while (existingIds.has(id)) {
    id = `${baseSlug}-${suffix}`;
    suffix += 1;
  }
  const maxOrder = existing.reduce((max, m) => Math.max(max, m.sortOrder || 0), 0);

  const supportsExtraCheese =
    payload?.supportsExtraCheese !== undefined
      ? parseBooleanFlag(payload.supportsExtraCheese, false)
      : EXTRA_CHEESE_CATEGORIES.has(category);

  const rows = await supabaseFetch('/rest/v1/menu_items', {
    method: 'POST',
    bearerToken: authToken,
    extraHeaders: { Prefer: 'return=representation' },
    body: {
      id,
      name,
      category,
      price,
      description: String(payload?.description || '').trim(),
      tag: String(payload?.tag || '').trim(),
      supports_extra_cheese: supportsExtraCheese,
      is_seasonal_khari: false,
      veg: payload?.veg !== undefined ? parseBooleanFlag(payload.veg, true) : true,
      sold_out: false,
      sort_order: maxOrder + 1,
    },
    env,
    fetchImpl,
  });

  return mapMenuRow(Array.isArray(rows) ? rows[0] : rows);
}

export async function updateSupabaseMenuItem(id, updates, authToken, env = process.env, fetchImpl = fetch) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new SupabaseError(400, 'Menu item ID is required.');

  const body = { updated_at: new Date().toISOString() };
  if (updates?.name !== undefined) {
    const name = String(updates.name).trim();
    if (!name) throw new SupabaseError(400, 'Item name cannot be empty.');
    body.name = name;
  }
  if (updates?.category !== undefined) {
    const category = String(updates.category).trim();
    if (!category) throw new SupabaseError(400, 'Category cannot be empty.');
    body.category = category;
  }
  if (updates?.price !== undefined) {
    const price = Math.round(Number(updates.price));
    if (!Number.isFinite(price) || price <= 0) {
      throw new SupabaseError(400, 'Price must be a positive number in INR.');
    }
    body.price = price;
  }
  if (updates?.description !== undefined) {
    body.description = String(updates.description).trim();
  }
  if (updates?.tag !== undefined) {
    body.tag = String(updates.tag).trim();
  }
  if (updates?.supportsExtraCheese !== undefined) {
    body.supports_extra_cheese = parseBooleanFlag(updates.supportsExtraCheese, false);
  }
  if (updates?.veg !== undefined) {
    body.veg = parseBooleanFlag(updates.veg, true);
  }
  if (updates?.soldOut !== undefined) {
    body.sold_out = parseBooleanFlag(updates.soldOut, false);
  }

  const rows = await supabaseFetch(
    `/rest/v1/menu_items?id=eq.${encodeURIComponent(cleanId)}`,
    {
      method: 'PATCH',
      bearerToken: authToken,
      extraHeaders: { Prefer: 'return=representation' },
      body,
      env,
      fetchImpl,
    }
  );
  const updated = Array.isArray(rows) ? rows[0] : rows;
  if (!updated) throw new SupabaseError(404, 'Menu item not found.');
  return mapMenuRow(updated);
}

export async function updateSupabaseBulkStock({ soldOut = false, ids = null }, authToken, env = process.env, fetchImpl = fetch) {
  const nextSoldOut = parseBooleanFlag(soldOut, false);
  const filter =
    Array.isArray(ids) && ids.length > 0
      ? `?id=in.(${ids.map((i) => encodeURIComponent(String(i))).join(',')})`
      : '?id=not.is.null';

  await supabaseFetch(`/rest/v1/menu_items${filter}`, {
    method: 'PATCH',
    bearerToken: authToken,
    body: {
      sold_out: nextSoldOut,
      updated_at: new Date().toISOString(),
    },
    env,
    fetchImpl,
  });

  return fetchSupabaseMenu(env, fetchImpl);
}

export async function deleteSupabaseMenuItem(id, authToken, env = process.env, fetchImpl = fetch) {
  const cleanId = String(id || '').trim();
  if (!cleanId) throw new SupabaseError(400, 'Menu item ID is required.');
  if (cleanId === 'khari-patice') {
    throw new SupabaseError(400, 'Seasonal Khari Patice special cannot be deleted; mark it Sold Out or Pause instead.');
  }
  await supabaseFetch(`/rest/v1/menu_items?id=eq.${encodeURIComponent(cleanId)}`, {
    method: 'DELETE',
    bearerToken: authToken,
    env,
    fetchImpl,
  });
  return { deleted: true, id: cleanId };
}

// ---------- Café Settings ----------
export async function fetchSupabaseSettings(env = process.env, fetchImpl = fetch) {
  const rows = await supabaseFetch('/rest/v1/cafe_settings?id=eq.default&limit=1', {
    env,
    fetchImpl,
  });
  return mapSettingsRow(Array.isArray(rows) ? rows[0] : null);
}

export async function updateSupabaseSettings(updates, authToken, env = process.env, fetchImpl = fetch) {
  const body = { updated_at: new Date().toISOString() };
  if (updates?.khariOverride !== undefined) {
    if (!['auto', 'force_on', 'force_off'].includes(updates.khariOverride)) {
      throw new SupabaseError(400, 'Invalid Khari Patice override mode.');
    }
    body.khari_override = updates.khariOverride;
  }
  if (updates?.instagramUrl !== undefined) {
    body.instagram_url = String(updates.instagramUrl).trim();
  }
  if (updates?.googleReviewUrl !== undefined) {
    body.google_review_url = String(updates.googleReviewUrl).trim();
  }

  const rows = await supabaseFetch('/rest/v1/cafe_settings?id=eq.default', {
    method: 'PATCH',
    bearerToken: authToken,
    extraHeaders: { Prefer: 'return=representation' },
    body,
    env,
    fetchImpl,
  });
  const row = Array.isArray(rows) ? rows[0] : rows;
  if (!row) {
    const defaults = mapSettingsRow(null);
    const inserted = await supabaseFetch('/rest/v1/cafe_settings', {
      method: 'POST',
      bearerToken: authToken,
      extraHeaders: { Prefer: 'return=representation' },
      body: {
        id: 'default',
        khari_override: body.khari_override || defaults.khariOverride,
        instagram_url: body.instagram_url || defaults.instagramUrl,
        google_review_url: body.google_review_url || defaults.googleReviewUrl,
        updated_at: body.updated_at,
      },
      env,
      fetchImpl,
    });
    return mapSettingsRow(Array.isArray(inserted) ? inserted[0] : inserted);
  }
  return mapSettingsRow(row);
}

// ---------- Orders ----------
export async function fetchSupabaseOrders(authToken, env = process.env, fetchImpl = fetch) {
  const rows = await supabaseFetch('/rest/v1/orders?select=*&order=created_at.desc', {
    bearerToken: authToken,
    env,
    fetchImpl,
  });
  return Array.isArray(rows) ? rows.map(mapOrderRow) : [];
}

export async function fetchSupabaseOrderById(orderId, env = process.env, fetchImpl = fetch) {
  const normalized = String(orderId || '').trim().toUpperCase();
  if (!normalized) return null;
  const rows = await supabaseFetch(
    `/rest/v1/orders?id=eq.${encodeURIComponent(normalized)}&limit=1`,
    { env, fetchImpl }
  );
  return Array.isArray(rows) && rows[0] ? mapOrderRow(rows[0]) : null;
}

export async function createSupabaseOrder(orderPayload, env = process.env, fetchImpl = fetch) {
  const rows = await supabaseFetch('/rest/v1/orders', {
    method: 'POST',
    extraHeaders: { Prefer: 'return=representation' },
    body: {
      customer_name: String(orderPayload.customerName || '').trim(),
      customer_phone: String(orderPayload.customerPhone || '').trim(),
      order_mode: orderPayload.orderMode,
      table_number: orderPayload.orderMode === 'Dine-In' ? String(orderPayload.tableNumber || '').trim() : '',
      parcel_fee: Number(orderPayload.parcelFee || 0),
      parcel_count: Number(orderPayload.parcelCount || 0),
      payment_method: orderPayload.paymentMethod,
      payment_status: orderPayload.paymentStatus || 'Pending',
      razorpay_order_id: String(orderPayload.razorpayOrderId || ''),
      razorpay_payment_id: String(orderPayload.razorpayPaymentId || ''),
      status: 'Order Placed',
      items: Array.isArray(orderPayload.items) ? orderPayload.items : [],
      subtotal: Number(orderPayload.subtotal || 0),
      total: Number(orderPayload.total || 0),
    },
    env,
    fetchImpl,
  });
  return mapOrderRow(Array.isArray(rows) ? rows[0] : rows);
}

export async function updateSupabaseOrder(orderId, updates, authToken, env = process.env, fetchImpl = fetch) {
  const cleanId = String(orderId || '').trim().toUpperCase();
  if (!cleanId) throw new SupabaseError(400, 'Order ID is required.');

  const body = { updated_at: new Date().toISOString() };
  if (updates?.status !== undefined) {
    body.status = updates.status;
  }
  if (updates?.paymentStatus !== undefined) {
    body.payment_status = updates.paymentStatus;
  }

  const rows = await supabaseFetch(
    `/rest/v1/orders?id=eq.${encodeURIComponent(cleanId)}`,
    {
      method: 'PATCH',
      bearerToken: authToken,
      extraHeaders: { Prefer: 'return=representation' },
      body,
      env,
      fetchImpl,
    }
  );
  const updated = Array.isArray(rows) ? rows[0] : rows;
  if (!updated) throw new SupabaseError(404, 'Order not found.');
  return mapOrderRow(updated);
}
