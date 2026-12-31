import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { EXTRA_CHEESE_PRICE, ORDER_STATUSES, PARCEL_FEE } from './src/data/menu.js';
import {
  SupabaseError,
  createSupabaseMenuItem,
  createSupabaseOrder,
  deleteSupabaseMenuItem,
  fetchSupabaseMenu,
  fetchSupabaseOrderById,
  fetchSupabaseOrders,
  fetchSupabaseSettings,
  getSupabaseAuthUser,
  refreshSupabaseAuthSession,
  sendSupabasePasswordReset,
  signInWithSupabaseAuth,
  signOutSupabaseAuth,
  updateSupabaseBulkStock,
  updateSupabaseMenuItem,
  updateSupabaseOrder,
  updateSupabasePassword,
  updateSupabaseSettings,
  verifySupabaseRecoveryToken,
} from './src/server/supabaseClient.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ACCESS_COOKIE = 'tch_sb_access';
const REFRESH_COOKIE = 'tch_sb_refresh';

export function loadDotEnv(envPath = path.join(__dirname, '.env')) {
  try {
    if (!fs.existsSync(envPath)) return {};
    const loaded = {};
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eqIdx = trimmed.indexOf('=');
      if (eqIdx === -1) continue;
      const key = trimmed.slice(0, eqIdx).trim();
      let val = trimmed.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
      loaded[key] = val;
    }
    return loaded;
  } catch {
    return {};
  }
}

loadDotEnv();

const PORT = Number(process.env.PORT) || 5173;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
};

export function parseCookies(cookieHeader = '') {
  const cookies = {};
  for (const part of String(cookieHeader || '').split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (key) cookies[key] = decodeURIComponent(val);
  }
  return cookies;
}

function isRequestHttps(req) {
  const xfProto = String(req?.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return xfProto === 'https' || Boolean(req?.socket?.encrypted);
}

function buildCookie(name, value, maxAgeSeconds, { secure = false } = {}) {
  return `${name}=${encodeURIComponent(value || '')}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${
    secure ? '; Secure' : ''
  }`;
}

function authCookiesHeaders(accessToken, refreshToken, expiresIn = 3600, opts = {}) {
  return {
    'Set-Cookie': [
      buildCookie(ACCESS_COOKIE, accessToken, Math.max(60, Number(expiresIn) || 3600), opts),
      buildCookie(REFRESH_COOKIE, refreshToken, 60 * 60 * 24 * 7, opts),
    ],
  };
}

function clearAuthCookiesHeaders(opts = {}) {
  return {
    'Set-Cookie': [
      buildCookie(ACCESS_COOKIE, '', 0, opts),
      buildCookie(REFRESH_COOKIE, '', 0, opts),
    ],
  };
}

export function getRazorpayConfig(env = process.env) {
  const keyId = String(env.RAZORPAY_KEY_ID || '').trim();
  const keySecret = String(env.RAZORPAY_KEY_SECRET || '').trim();
  const isPlaceholder =
    !keyId ||
    !keySecret ||
    keyId.includes('your_key_id') ||
    keySecret.includes('your_razorpay_key_secret');

  if (isPlaceholder) {
    return {
      configured: false,
      mode: 'unavailable',
      keyId: '',
    };
  }

  return {
    configured: true,
    mode: keyId.startsWith('rzp_live_') ? 'live' : 'test',
    keyId,
  };
}

export function verifyRazorpaySignature({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
  keySecret,
}) {
  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature || !keySecret) {
    return false;
  }
  const payload = `${razorpayOrderId}|${razorpayPaymentId}`;
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(payload)
    .digest('hex');

  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(String(razorpaySignature), 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

function sendJson(res, statusCode, body, extraHeaders = {}) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(JSON.stringify(body));
}

function readJsonBody(req) {
  if (req.body !== undefined) {
    if (req.body === null) return Promise.resolve({});
    if (typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
      return Promise.resolve(req.body);
    }
    const raw = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : String(req.body);
    if (!raw.trim()) return Promise.resolve({});
    try {
      return Promise.resolve(JSON.parse(raw));
    } catch {
      return Promise.reject(new Error('Invalid JSON body'));
    }
  }

  if (req.readableEnded) {
    return Promise.resolve({});
  }

  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1_000_000) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

async function resolveOwnerSession(req, { env = process.env, fetchImpl = fetch } = {}) {
  const cookies = parseCookies(req.headers?.cookie);
  const accessToken = cookies[ACCESS_COOKIE] || '';
  const refreshToken = cookies[REFRESH_COOKIE] || '';
  const secure = isRequestHttps(req);

  if (accessToken) {
    const user = await getSupabaseAuthUser(accessToken, env, fetchImpl);
    if (user) {
      return { authenticated: true, user, accessToken, refreshedHeaders: null };
    }
  }

  if (refreshToken) {
    const refreshed = await refreshSupabaseAuthSession(refreshToken, env, fetchImpl);
    if (refreshed?.accessToken && refreshed.user) {
      return {
        authenticated: true,
        user: refreshed.user,
        accessToken: refreshed.accessToken,
        refreshedHeaders: authCookiesHeaders(
          refreshed.accessToken,
          refreshed.refreshToken,
          refreshed.expiresIn,
          { secure }
        ),
      };
    }
  }

  return { authenticated: false, user: null, accessToken: '', refreshedHeaders: null };
}

function computeVerifiedOrderPayload(body, liveMenuItems) {
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    throw new SupabaseError(400, 'Cannot place an order with an empty cart.');
  }

  const customerName = String(body.customerName || '').trim();
  if (!customerName) {
    throw new SupabaseError(400, 'Customer name is required.');
  }

  const orderMode = body.orderMode === 'Dine-In' ? 'Dine-In' : 'Take Away / Parcel';
  const tableNumber = orderMode === 'Dine-In' ? String(body.tableNumber || '').trim() : '';
  if (orderMode === 'Dine-In' && !tableNumber) {
    throw new SupabaseError(400, 'Table selection is required for Dine-In.');
  }

  const menuMap = new Map(liveMenuItems.map((m) => [m.id, m]));
  const normalizedItems = [];
  let subtotal = 0;

  for (const entry of rawItems) {
    const menuItem = menuMap.get(entry.itemId);
    if (!menuItem) {
      throw new SupabaseError(400, `Menu item "${entry.itemId}" is no longer available.`);
    }
    if (menuItem.soldOut) {
      throw new SupabaseError(400, `${menuItem.name} is currently Sold Out.`);
    }
    const qty = Math.max(1, Math.round(Number(entry.qty) || 1));
    const extraCheese = Boolean(entry.extraCheese);
    const unitPrice = menuItem.price + (extraCheese ? EXTRA_CHEESE_PRICE : 0);
    subtotal += unitPrice * qty;

    normalizedItems.push({
      itemId: menuItem.id,
      name: menuItem.name,
      category: menuItem.category,
      basePrice: menuItem.price,
      extraCheese,
      unitPrice,
      qty,
      note: String(entry.note || '').trim(),
    });
  }

  const isParcelMode = orderMode === 'Take Away / Parcel';
  const parcelCharged = isParcelMode;
  const parcelCount = parcelCharged ? Math.max(1, Math.round(Number(body.parcelCount) || 1)) : 0;
  const parcelFee = parcelCharged ? PARCEL_FEE * parcelCount : 0;
  const total = subtotal + parcelFee;

  return {
    customerName,
    customerPhone: String(body.customerPhone || '').trim(),
    orderMode,
    tableNumber,
    parcelFee,
    parcelCount,
    items: normalizedItems,
    subtotal,
    total,
  };
}

async function handleApi(req, res, urlPath, fullUrl, { env = process.env, fetchImpl = fetch } = {}) {
  try {
    // ---------- Auth Endpoints (Supabase Auth) ----------
    if (req.method === 'GET' && urlPath === '/api/auth/session') {
      const session = await resolveOwnerSession(req, { env, fetchImpl });
      return sendJson(
        res,
        200,
        { authenticated: session.authenticated, user: session.user },
        session.refreshedHeaders || {}
      );
    }

    if (req.method === 'POST' && urlPath === '/api/auth/login') {
      const body = await readJsonBody(req);
      const auth = await signInWithSupabaseAuth(
        { email: body.email ?? body.identifier, password: body.password },
        env,
        fetchImpl
      );
      return sendJson(
        res,
        200,
        { authenticated: true, user: auth.user },
        authCookiesHeaders(auth.accessToken, auth.refreshToken, auth.expiresIn, {
          secure: isRequestHttps(req),
        })
      );
    }

    if (req.method === 'POST' && urlPath === '/api/auth/logout') {
      const cookies = parseCookies(req.headers?.cookie);
      await signOutSupabaseAuth(cookies[ACCESS_COOKIE], env, fetchImpl);
      return sendJson(
        res,
        200,
        { authenticated: false, user: null },
        clearAuthCookiesHeaders({ secure: isRequestHttps(req) })
      );
    }

    if (req.method === 'POST' && urlPath === '/api/auth/forgot-password') {
      const body = await readJsonBody(req);
      const host = req.headers?.host || `127.0.0.1:${PORT}`;
      const proto =
        String(req.headers?.['x-forwarded-proto'] || 'http')
          .split(',')[0]
          .trim() || 'http';
      const redirectTo = `${proto}://${host}/owner/reset-password`;
      const resBody = await sendSupabasePasswordReset(
        { email: body.email ?? body.identifier, redirectTo },
        env,
        fetchImpl
      );
      return sendJson(res, 200, resBody);
    }

    if (req.method === 'POST' && urlPath === '/api/auth/reset-password/validate') {
      const body = await readJsonBody(req);
      const result = await verifySupabaseRecoveryToken(
        { accessToken: body.accessToken, tokenHash: body.tokenHash },
        env,
        fetchImpl
      );
      if (!result.valid) {
        return sendJson(res, 400, { valid: false, error: result.error });
      }
      return sendJson(res, 200, { valid: true, email: result.email });
    }

    if (req.method === 'POST' && urlPath === '/api/auth/reset-password') {
      const body = await readJsonBody(req);
      const result = await updateSupabasePassword(
        {
          accessToken: body.accessToken,
          tokenHash: body.tokenHash,
          newPassword: body.newPassword,
        },
        env,
        fetchImpl
      );
      return sendJson(
        res,
        200,
        result,
        clearAuthCookiesHeaders({ secure: isRequestHttps(req) })
      );
    }

    // ---------- Menu Endpoints (Supabase PostgreSQL) ----------
    if (req.method === 'GET' && urlPath === '/api/menu') {
      const items = await fetchSupabaseMenu(env, fetchImpl);
      return sendJson(res, 200, { items });
    }

    if (req.method === 'POST' && urlPath === '/api/menu') {
      const session = await resolveOwnerSession(req, { env, fetchImpl });
      if (!session.authenticated) {
        return sendJson(res, 401, { error: 'Owner authentication required.' });
      }
      const body = await readJsonBody(req);
      const item = await createSupabaseMenuItem(body, session.accessToken, env, fetchImpl);
      return sendJson(res, 201, { item }, session.refreshedHeaders || {});
    }

    if (req.method === 'POST' && urlPath === '/api/menu/bulk-stock') {
      const session = await resolveOwnerSession(req, { env, fetchImpl });
      if (!session.authenticated) {
        return sendJson(res, 401, { error: 'Owner authentication required.' });
      }
      const body = await readJsonBody(req);
      const items = await updateSupabaseBulkStock(
        {
          soldOut: body.soldOut !== undefined ? body.soldOut : false,
          ids: Array.isArray(body.ids) ? body.ids : null,
        },
        session.accessToken,
        env,
        fetchImpl
      );
      return sendJson(res, 200, { items }, session.refreshedHeaders || {});
    }

    if (urlPath.startsWith('/api/menu/')) {
      const itemId = decodeURIComponent(urlPath.slice('/api/menu/'.length));
      const session = await resolveOwnerSession(req, { env, fetchImpl });
      if (!session.authenticated) {
        return sendJson(res, 401, { error: 'Owner authentication required.' });
      }

      if (req.method === 'PATCH') {
        const body = await readJsonBody(req);
        const item = await updateSupabaseMenuItem(
          itemId,
          body,
          session.accessToken,
          env,
          fetchImpl
        );
        return sendJson(res, 200, { item }, session.refreshedHeaders || {});
      }

      if (req.method === 'DELETE') {
        const result = await deleteSupabaseMenuItem(
          itemId,
          session.accessToken,
          env,
          fetchImpl
        );
        return sendJson(res, 200, result, session.refreshedHeaders || {});
      }
    }

    // ---------- Settings Endpoints (Khari Patice & Social Links) ----------
    if (req.method === 'GET' && urlPath === '/api/settings') {
      const settings = await fetchSupabaseSettings(env, fetchImpl);
      return sendJson(res, 200, { settings });
    }

    if (req.method === 'PATCH' && urlPath === '/api/settings') {
      const session = await resolveOwnerSession(req, { env, fetchImpl });
      if (!session.authenticated) {
        return sendJson(res, 401, { error: 'Owner authentication required.' });
      }
      const body = await readJsonBody(req);
      const settings = await updateSupabaseSettings(
        body,
        session.accessToken,
        env,
        fetchImpl
      );
      return sendJson(res, 200, { settings }, session.refreshedHeaders || {});
    }

    // ---------- Orders Endpoints (Supabase PostgreSQL) ----------
    if (req.method === 'GET' && urlPath === '/api/orders') {
      const session = await resolveOwnerSession(req, { env, fetchImpl });
      if (!session.authenticated) {
        return sendJson(res, 401, { error: 'Owner authentication required.' });
      }
      const orders = await fetchSupabaseOrders(session.accessToken, env, fetchImpl);
      return sendJson(res, 200, { orders }, session.refreshedHeaders || {});
    }

    if (req.method === 'POST' && urlPath === '/api/orders') {
      const body = await readJsonBody(req);
      const liveMenu = await fetchSupabaseMenu(env, fetchImpl);
      const verifiedPayload = computeVerifiedOrderPayload(body, liveMenu);

      const rzpCfg = getRazorpayConfig(env);
      if (!rzpCfg.configured) {
        return sendJson(res, 503, {
          error:
            'Payment verification gateway is not configured. Orders are only created after payment is verified.',
        });
      }

      const validSig = verifyRazorpaySignature({
        razorpayOrderId: body.razorpayOrderId,
        razorpayPaymentId: body.razorpayPaymentId,
        razorpaySignature: body.razorpaySignature,
        keySecret: String(env.RAZORPAY_KEY_SECRET || '').trim(),
      });
      if (!validSig) {
        return sendJson(res, 400, {
          error: 'Payment verification failed. Order was not placed.',
        });
      }

      const paymentMethod = String(body.paymentMethod || 'UPI');
      const order = await createSupabaseOrder(
        {
          ...verifiedPayload,
          paymentMethod,
          paymentStatus: 'Paid',
          razorpayOrderId: String(body.razorpayOrderId),
          razorpayPaymentId: String(body.razorpayPaymentId),
        },
        env,
        fetchImpl
      );
      return sendJson(res, 201, { order });
    }

    if (urlPath.startsWith('/api/orders/')) {
      const orderId = decodeURIComponent(urlPath.slice('/api/orders/'.length));

      if (req.method === 'GET') {
        const order = await fetchSupabaseOrderById(orderId, env, fetchImpl);
        if (!order) {
          return sendJson(res, 404, { error: `Order "${orderId}" was not found.` });
        }
        return sendJson(res, 200, { order });
      }

      if (req.method === 'PATCH') {
        const session = await resolveOwnerSession(req, { env, fetchImpl });
        if (!session.authenticated) {
          return sendJson(res, 401, { error: 'Owner authentication required.' });
        }
        const body = await readJsonBody(req);
        if (body.status !== undefined && !ORDER_STATUSES.includes(body.status)) {
          return sendJson(res, 400, { error: 'Invalid order status.' });
        }
        if (
          body.paymentStatus !== undefined &&
          body.paymentStatus !== 'Paid' &&
          body.paymentStatus !== 'Pending'
        ) {
          return sendJson(res, 400, { error: 'Invalid payment status.' });
        }
        const updates = { ...body };
        if (updates.status === 'Completed' && updates.paymentStatus === undefined) {
          updates.paymentStatus = 'Paid';
        }
        const order = await updateSupabaseOrder(
          orderId,
          updates,
          session.accessToken,
          env,
          fetchImpl
        );
        return sendJson(res, 200, { order }, session.refreshedHeaders || {});
      }
    }

    // ---------- Razorpay Endpoints (Production Only — No Simulator) ----------
    if (req.method === 'GET' && urlPath === '/api/payments/razorpay/config') {
      return sendJson(res, 200, getRazorpayConfig(env));
    }

    if (req.method === 'POST' && urlPath === '/api/payments/razorpay/order') {
      const cfg = getRazorpayConfig(env);
      if (!cfg.configured) {
        return sendJson(res, 503, {
          error: 'Online payments via Razorpay are currently unavailable. Please pay at the counter.',
        });
      }

      const body = await readJsonBody(req);
      const liveMenu = await fetchSupabaseMenu(env, fetchImpl);
      const verifiedPayload = computeVerifiedOrderPayload(body, liveMenu);
      const amountPaise = Math.round(verifiedPayload.total * 100);
      const receipt = `tch_${Date.now()}`.slice(0, 40);

      const keySecret = String(env.RAZORPAY_KEY_SECRET || '').trim();
      const authToken = Buffer.from(`${cfg.keyId}:${keySecret}`).toString('base64');

      const rzpRes = await fetchImpl('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: amountPaise,
          currency: 'INR',
          receipt,
          notes: {
            cafe: 'TCH & CAFÉ (The Cake House, Pune)',
            customerName: verifiedPayload.customerName,
            orderMode: verifiedPayload.orderMode,
          },
        }),
      });

      const rzpData = await rzpRes.json();
      if (!rzpRes.ok) {
        return sendJson(res, rzpRes.status, {
          error: rzpData?.error?.description || 'Failed to create Razorpay order.',
        });
      }

      return sendJson(res, 200, {
        mode: cfg.mode,
        keyId: cfg.keyId,
        order: rzpData,
      });
    }

    if (req.method === 'POST' && urlPath === '/api/payments/razorpay/verify') {
      const cfg = getRazorpayConfig(env);
      if (!cfg.configured) {
        return sendJson(res, 503, {
          verified: false,
          error: 'Razorpay is not configured on the server.',
        });
      }
      const body = await readJsonBody(req);
      const valid = verifyRazorpaySignature({
        razorpayOrderId: body.razorpay_order_id,
        razorpayPaymentId: body.razorpay_payment_id,
        razorpaySignature: body.razorpay_signature,
        keySecret: String(env.RAZORPAY_KEY_SECRET || '').trim(),
      });

      if (!valid) {
        return sendJson(res, 400, {
          verified: false,
          error: 'Razorpay payment signature verification failed.',
        });
      }

      return sendJson(res, 200, {
        verified: true,
        razorpayOrderId: body.razorpay_order_id,
        razorpayPaymentId: body.razorpay_payment_id,
      });
    }

    return sendJson(res, 404, { error: 'Unknown API route' });
  } catch (err) {
    if (err instanceof SupabaseError) {
      return sendJson(res, err.status || 503, { error: err.message });
    }
    return sendJson(res, 500, { error: err.message || 'Internal server error' });
  }
}

export function createRequestHandler(options = {}) {
  return async (req, res) => {
    try {
      let fullUrl;
      try {
        fullUrl = new URL(req.url || '/', `http://${req.headers?.host || '127.0.0.1'}`);
      } catch {
        fullUrl = new URL(req.url || '/', 'http://127.0.0.1');
      }

      let urlPath = fullUrl.pathname;
      const rewrittenPath = fullUrl.searchParams.get('__vercel_path');
      if (rewrittenPath) {
        urlPath = rewrittenPath.startsWith('/') ? rewrittenPath : `/${rewrittenPath}`;
        fullUrl.searchParams.delete('__vercel_path');
      }

      if (urlPath.startsWith('/api/')) {
        await handleApi(req, res, urlPath, fullUrl, options);
        return;
      }

      // Never expose schema, tests, server source, api files, or env files over static file serving
      if (
        urlPath.startsWith('/supabase/') ||
        urlPath.startsWith('/tests/') ||
        urlPath.startsWith('/src/server/') ||
        urlPath.startsWith('/.env')
      ) {
        res.writeHead(404, { 'Content-Type': 'text/plain' });
        res.end('Not Found');
        return;
      }

      const assetExtPattern = /\.(js|mjs|css|png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|json|map)$/i;
      let filePath = path.join(__dirname, urlPath === '/' ? 'index.html' : urlPath);

      if (!filePath.startsWith(__dirname)) {
        res.writeHead(403, { 'Content-Type': 'text/plain' });
        res.end('Forbidden');
        return;
      }

      try {
        const stats = await fs.promises.stat(filePath);
        if (!stats.isFile()) {
          if (assetExtPattern.test(urlPath)) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('Not Found');
            return;
          }
          filePath = path.join(__dirname, 'index.html');
        }
      } catch {
        if (assetExtPattern.test(urlPath)) {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('Not Found');
          return;
        }
        filePath = path.join(__dirname, 'index.html');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      const data = await fs.promises.readFile(filePath);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': 'no-cache',
      });
      res.end(data);
    } catch (err) {
      console.error('[Server handler error]', err);
      if (!res.headersSent) {
        sendJson(res, 500, { error: err?.message || 'Internal server error' });
      } else if (!res.writableEnded) {
        res.end();
      }
    }
  };
}

export function createAppServer(options = {}) {
  return http.createServer(createRequestHandler(options));
}

const defaultHandler = createRequestHandler();
export default defaultHandler;

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule && !process.env.VERCEL) {
  const server = createAppServer();
  server.listen(PORT, '127.0.0.1', () => {
    const rzp = getRazorpayConfig();
    console.log(
      `TCH & CAFÉ server running at http://127.0.0.1:${PORT} (Razorpay: ${
        rzp.configured ? rzp.mode : 'unavailable'
      })`
    );
  });
}
