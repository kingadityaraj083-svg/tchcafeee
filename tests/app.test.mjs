import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { Readable } from 'node:stream';

import {
  CAFE_TABLES,
  EXTRA_CHEESE_PRICE,
  MENU_ITEMS,
  ORDER_STATUSES,
  getKhariAvailability,
  supportsExtraCheese,
} from '../src/data/menu.js';
import { computeCartTotals, computeDailyRevenueSummary } from '../src/utils/format.js';
import {
  CaféStore,
  DEFAULT_SOCIAL_LINKS,
  sanitizeHttpUrl,
} from '../src/store/storage.js';
import serverDefaultHandler, {
  createRequestHandler,
  getRazorpayConfig,
  verifyRazorpaySignature,
} from '../server.mjs';
import vercelApiHandler from '../api/index.mjs';
import {
  OWNER_UPI_ID,
  buildUpiAppLinks,
  buildUpiPaymentUrl,
  isOnlineRazorpayMethod,
} from '../src/utils/razorpay.js';
import { resolveRoute } from '../src/utils/router.js';
import { renderNavbar } from '../src/components/Navbar.js';
import { renderCustomerMenuPage } from '../src/components/CustomerMenuPage.js';
import { renderOwnerPage, renderOwnerStockRows } from '../src/components/OwnerPage.js';
import { renderOrderTrackerPage } from '../src/components/OrderTrackerPage.js';
import { renderCartDrawer } from '../src/components/CartDrawer.js';

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

function createMockSupabaseEnv(extra = {}) {
  return {
    SUPABASE_PROJECT_ID: 'wpejnhmcfpolgcocffdt',
    SUPABASE_URL: 'https://wpejnhmcfpolgcocffdt.supabase.co',
    SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test_key',
    OWNER_EMAIL: 'thecakehouse1213@gmail.com',
    RAZORPAY_KEY_ID: '',
    RAZORPAY_KEY_SECRET: '',
    ...extra,
  };
}

function createMockSupabaseFetch({ offline = false } = {}) {
  const ownerEmail = 'thecakehouse1213@gmail.com';
  const otherEmail = 'random.user@example.com';
  let ownerPassword = 'SecureClientPassword1';
  const activeTokens = new Map();
  const refreshTokens = new Map();
  const recoveryTokens = new Set(['valid-recovery-hash']);

  const menuRows = MENU_ITEMS.map((item, idx) => ({
    id: item.id,
    name: item.name,
    category: item.category,
    price: item.price,
    description: item.description || '',
    tag: item.tag || '',
    supports_extra_cheese: Boolean(item.supportsExtraCheese),
    is_seasonal_khari: Boolean(item.isSeasonalKhari),
    veg: item.veg !== false,
    sold_out: false,
    sort_order: idx + 1,
    created_at: '2026-12-28T10:00:00.000Z',
    updated_at: '2026-12-28T10:00:00.000Z',
  }));

  const orderRows = [];
  let nextOrderNum = 101;
  const settingsRow = {
    id: 'default',
    khari_override: 'auto',
    instagram_url: DEFAULT_SOCIAL_LINKS.instagramUrl,
    google_review_url: DEFAULT_SOCIAL_LINKS.googleReviewUrl,
    updated_at: '2026-12-28T10:00:00.000Z',
  };

  function getAuthUserFromHeader(headers = {}) {
    const auth = headers.Authorization || headers.authorization || '';
    const token = auth.replace(/^Bearer\s+/i, '').trim();
    if (!token || !activeTokens.has(token)) return null;
    return activeTokens.get(token);
  }

  return {
    state: { menuRows, orderRows, settingsRow, recoveryTokens },
    async fetchImpl(url, init = {}) {
      if (offline) {
        throw new Error('network unreachable');
      }

      const parsedUrl = new URL(url);
      const method = (init.method || 'GET').toUpperCase();
      const body = init.body ? JSON.parse(init.body) : null;
      const headers = init.headers || {};

      // Mock Razorpay Orders API
      if (parsedUrl.hostname === 'api.razorpay.com' && parsedUrl.pathname === '/v1/orders') {
        return new Response(
          JSON.stringify({
            id: `order_mock_${nextOrderNum}`,
            amount: body.amount,
            currency: body.currency || 'INR',
            receipt: body.receipt,
          }),
          { status: 200 }
        );
      }

      // Mock Supabase Auth
      if (parsedUrl.pathname === '/auth/v1/token') {
        const grantType = parsedUrl.searchParams.get('grant_type');
        if (grantType === 'password') {
          const validAccount =
            (body.email === ownerEmail || body.email === otherEmail) &&
            body.password === ownerPassword;
          if (!validAccount) {
            return new Response(JSON.stringify({ error_description: 'Invalid login credentials' }), {
              status: 400,
            });
          }
          const accessToken = `access_${crypto.randomBytes(8).toString('hex')}`;
          const refreshToken = `refresh_${crypto.randomBytes(8).toString('hex')}`;
          const user = { id: 'owner-uid-1', email: body.email, role: 'authenticated' };
          activeTokens.set(accessToken, user);
          refreshTokens.set(refreshToken, user);
          return new Response(
            JSON.stringify({
              access_token: accessToken,
              refresh_token: refreshToken,
              expires_in: 3600,
              user,
            }),
            { status: 200 }
          );
        }

        if (grantType === 'refresh_token') {
          const user = refreshTokens.get(body.refresh_token);
          if (!user) {
            return new Response(JSON.stringify({ error_description: 'Invalid refresh token' }), {
              status: 400,
            });
          }
          const accessToken = `access_${crypto.randomBytes(8).toString('hex')}`;
          activeTokens.set(accessToken, user);
          return new Response(
            JSON.stringify({
              access_token: accessToken,
              refresh_token: body.refresh_token,
              expires_in: 3600,
              user,
            }),
            { status: 200 }
          );
        }
      }

      if (parsedUrl.pathname === '/auth/v1/user') {
        const user = getAuthUserFromHeader(headers);
        if (!user) {
          return new Response(JSON.stringify({ msg: 'Invalid JWT' }), { status: 401 });
        }
        if (method === 'PUT') {
          ownerPassword = body.password;
          return new Response(JSON.stringify({ ...user }), { status: 200 });
        }
        return new Response(JSON.stringify(user), { status: 200 });
      }

      if (parsedUrl.pathname === '/auth/v1/logout') {
        const auth = headers.Authorization || headers.authorization || '';
        const token = auth.replace(/^Bearer\s+/i, '').trim();
        activeTokens.delete(token);
        return new Response('', { status: 204 });
      }

      if (parsedUrl.pathname === '/auth/v1/recover') {
        return new Response('{}', { status: 200 });
      }

      if (parsedUrl.pathname === '/auth/v1/verify') {
        if (!recoveryTokens.has(body?.token_hash)) {
          return new Response(JSON.stringify({ error_description: 'Token has expired or is invalid' }), {
            status: 400,
          });
        }
        recoveryTokens.delete(body.token_hash);
        const accessToken = `recovery_access_${crypto.randomBytes(6).toString('hex')}`;
        const user = { id: 'owner-uid-1', email: ownerEmail, role: 'authenticated' };
        activeTokens.set(accessToken, user);
        return new Response(JSON.stringify({ access_token: accessToken, user }), { status: 200 });
      }

      // Mock PostgREST: menu_items
      if (parsedUrl.pathname === '/rest/v1/menu_items') {
        if (method === 'GET') {
          const sorted = [...menuRows].sort((a, b) => a.sort_order - b.sort_order);
          return new Response(JSON.stringify(sorted), { status: 200 });
        }

        const user = getAuthUserFromHeader(headers);
        if (!user) {
          return new Response(JSON.stringify({ message: 'new row violates row-level security policy' }), {
            status: 403,
          });
        }

        if (method === 'POST') {
          const row = {
            ...body,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          menuRows.push(row);
          return new Response(JSON.stringify([row]), { status: 201 });
        }

        if (method === 'PATCH') {
          const eqId = parsedUrl.searchParams.get('id');
          if (eqId && eqId.startsWith('eq.')) {
            const targetId = eqId.slice(3);
            const idx = menuRows.findIndex((r) => r.id === targetId);
            if (idx === -1) return new Response(JSON.stringify([]), { status: 200 });
            menuRows[idx] = { ...menuRows[idx], ...body };
            return new Response(JSON.stringify([menuRows[idx]]), { status: 200 });
          }

          if (eqId && eqId.startsWith('in.(')) {
            const ids = eqId.slice(4, -1).split(',');
            for (let i = 0; i < menuRows.length; i += 1) {
              if (ids.includes(menuRows[i].id)) {
                menuRows[i] = { ...menuRows[i], ...body };
              }
            }
            return new Response(JSON.stringify(menuRows), { status: 200 });
          }

          for (let i = 0; i < menuRows.length; i += 1) {
            menuRows[i] = { ...menuRows[i], ...body };
          }
          return new Response(JSON.stringify(menuRows), { status: 200 });
        }

        if (method === 'DELETE') {
          const targetId = (parsedUrl.searchParams.get('id') || '').replace(/^eq\./, '');
          const idx = menuRows.findIndex((r) => r.id === targetId);
          if (idx >= 0) menuRows.splice(idx, 1);
          return new Response('', { status: 204 });
        }
      }

      // Mock PostgREST: cafe_settings
      if (parsedUrl.pathname === '/rest/v1/cafe_settings') {
        if (method === 'GET') {
          return new Response(JSON.stringify([settingsRow]), { status: 200 });
        }
        const user = getAuthUserFromHeader(headers);
        if (!user) {
          return new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 });
        }
        Object.assign(settingsRow, body);
        return new Response(JSON.stringify([settingsRow]), { status: 200 });
      }

      // Mock PostgREST: orders
      if (parsedUrl.pathname === '/rest/v1/orders') {
        if (method === 'GET') {
          const eqId = parsedUrl.searchParams.get('id');
          if (eqId && eqId.startsWith('eq.')) {
            const orderId = eqId.slice(3);
            const found = orderRows.find((o) => o.id === orderId);
            return new Response(JSON.stringify(found ? [found] : []), { status: 200 });
          }
          const user = getAuthUserFromHeader(headers);
          if (!user) {
            return new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 });
          }
          return new Response(JSON.stringify([...orderRows].reverse()), { status: 200 });
        }

        if (method === 'POST') {
          const newOrder = {
            id: `TCH-${nextOrderNum++}`,
            ...body,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          orderRows.push(newOrder);
          return new Response(JSON.stringify([newOrder]), { status: 201 });
        }

        if (method === 'PATCH') {
          const user = getAuthUserFromHeader(headers);
          if (!user) {
            return new Response(JSON.stringify({ message: 'Forbidden' }), { status: 403 });
          }
          const orderId = (parsedUrl.searchParams.get('id') || '').replace(/^eq\./, '');
          const idx = orderRows.findIndex((o) => o.id === orderId);
          if (idx === -1) return new Response(JSON.stringify([]), { status: 200 });
          orderRows[idx] = { ...orderRows[idx], ...body };
          return new Response(JSON.stringify([orderRows[idx]]), { status: 200 });
        }
      }

      return new Response(JSON.stringify({ error: `Unmocked endpoint: ${method} ${parsedUrl.pathname}` }), {
        status: 500,
      });
    },
  };
}

async function invokeHandler(handler, { method = 'GET', url = '/', headers = {}, body = null } = {}) {
  const chunks = body ? [Buffer.from(JSON.stringify(body))] : [];
  const req = Readable.from(chunks);
  req.method = method;
  req.url = url;
  req.headers = { host: '127.0.0.1:5173', ...headers };

  return new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      headers: {},
      writeHead(code, hdrs = {}) {
        this.statusCode = code;
        for (const [k, v] of Object.entries(hdrs)) {
          this.headers[k.toLowerCase()] = v;
        }
      },
      end(data = '') {
        const text = Buffer.isBuffer(data) ? data.toString('utf8') : String(data);
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {
          // non-json response
        }
        resolve({ status: this.statusCode, headers: this.headers, text, json });
      },
    };
    Promise.resolve(handler(req, res)).catch(reject);
  });
}

function extractCookieHeader(setCookieHeader) {
  const list = Array.isArray(setCookieHeader) ? setCookieHeader : [setCookieHeader].filter(Boolean);
  return list.map((c) => c.split(';')[0]).join('; ');
}

test('menu contains all 62 items with expected prices', () => {
  assert.equal(MENU_ITEMS.length, 62);

  const expectedPrices = [
    ['Thick Cold Coffee', 40],
    ['TCH Sp. Cold Coffee', 50],
    ['Thick Cold Coffee with Crush', 55],
    ['Thick Cold Coffee with Ice-Cream', 60],
    ['Hot Coffee', 40],
    ['Hot Coffee 1 By 2', 50],
    ['Hot Chocolate', 50],
    ['Hot Chocolate 1 By 2', 60],
    ['Strawberry', 40],
    ['Mango', 50],
    ['Pista', 50],
    ['Chocolate', 60],
    ['Cold Chocolate', 70],
    ['Kit Kat Shake', 80],
    ['Oreo Shake', 80],
    ['CAD M', 100],
    ['CAD B', 100],
    ['TCH Special', 110],
    ['Garlic Bread', 60],
    ['Cheese Garlic Bread', 70],
    ['Peri Peri Spicy-Cheese Garlic Bread', 80],
    ['Regular Fries', 80],
    ['Peri Peri Fries', 90],
    ['Cheese Fries', 100],
    ['Veg Burger', 70],
    ['Veg Cheese Burger', 80],
    ['Tandoori Cheese Burger', 90],
    ['Plain Maggi', 60],
    ['Masala Maggi', 70],
    ['Cheese Maggi', 80],
    ['White Sauce Pasta', 100],
    ['Red Sauce Pasta', 110],
    ['Corn Chilli Toast', 70],
    ['Spicy Cheesy Toast', 80],
    ['Butter Sandwich', 50],
    ['Chutney Sandwich', 50],
    ['Veg Sandwich', 70],
    ['Club Sandwich 3 Layer', 100],
    ['Veg Cheese Grilled', 90],
    ['Corn Cheese Grilled', 90],
    ['Tandoori Paneer Grilled', 100],
    ['Paneer Peri Peri Grilled Sandwich', 100],
    ['Cheesy TCH Special', 110],
    ['Margherita', 110],
    ['Veg Celebration', 120],
    ['Cheese Chilli Corn', 130],
    ['Tandoori Paneer Pizza', 140],
    ['Peri Peri Paneer Pizza', 140],
    ['TCH Bonanza Pizza', 170],
    ['Veg Puff', 20],
    ['Khobra Cake', 25],
    ['Chocolate Balls', 25],
    ['Chocolate Muffin', 35],
    ['Bun Maska', 45],
    ['Choco Lava', 50],
    ['Donut', 50],
    ['Flavour Donut', 60],
    ['Walnut Brownie', 80],
    ['Truffle Pastry with Ice Cream', 100],
    ['Walnut Brownie with Ice-Cream', 100],
    ['Sizzling Brownie', 150],
  ];

  for (const [name, price] of expectedPrices) {
    const found = MENU_ITEMS.find((item) => item.name === name);
    assert.ok(found, `Missing menu item: ${name}`);
    assert.equal(found.price, price, `Unexpected price for ${name}`);
  }
});

test('extra cheese add-on (+₹10) only applies to Sandwich, Grilled Sandwich, and Pizza', () => {
  const butterSandwich = MENU_ITEMS.find((m) => m.id === 'butter-sandwich');
  const tandooriGrilled = MENU_ITEMS.find((m) => m.id === 'tandoori-paneer-grilled');
  const margherita = MENU_ITEMS.find((m) => m.id === 'margherita-pizza');
  const coldCoffee = MENU_ITEMS.find((m) => m.id === 'thick-cold-coffee');
  const burger = MENU_ITEMS.find((m) => m.id === 'veg-burger');

  assert.equal(supportsExtraCheese(butterSandwich), true);
  assert.equal(supportsExtraCheese(tandooriGrilled), true);
  assert.equal(supportsExtraCheese(margherita), true);
  assert.equal(supportsExtraCheese(coldCoffee), false);
  assert.equal(supportsExtraCheese(burger), false);
  assert.equal(EXTRA_CHEESE_PRICE, 10);
});

test('Khari Patice is available only on Thursday and Sunday unless overridden', () => {
  const monday = new Date('2026-12-28T12:00:00+05:30');
  const thursday = new Date('2026-12-31T12:00:00+05:30');
  const sunday = new Date('2026-12-27T12:00:00+05:30');

  assert.equal(getKhariAvailability('auto', monday).available, false);
  assert.equal(getKhariAvailability('auto', thursday).available, true);
  assert.equal(getKhariAvailability('auto', sunday).available, true);

  assert.equal(getKhariAvailability('force_on', monday).available, true);
  assert.equal(getKhariAvailability('force_off', sunday).available, false);
});

test('cart totals compute Extra Cheese and fixed ₹10 parcel fee accurately', () => {
  const cart = [
    { itemId: 'margherita-pizza', basePrice: 110, extraCheese: true, qty: 2 },
    { itemId: 'thick-cold-coffee', basePrice: 40, extraCheese: false, qty: 1 },
  ];

  const takeawayTotals = computeCartTotals(cart, {
    orderMode: 'Take Away / Parcel',
    applyParcelFee: true,
    parcelCount: 1,
  });
  assert.equal(takeawayTotals.subtotal, 280);
  assert.equal(takeawayTotals.parcelFee, 10);
  assert.equal(takeawayTotals.total, 290);

  const multiParcelTotals = computeCartTotals(cart, {
    orderMode: 'Take Away / Parcel',
    applyParcelFee: true,
    parcelCount: 2,
  });
  assert.equal(multiParcelTotals.parcelFee, 20);
  assert.equal(multiParcelTotals.total, 300);

  const dineInTotals = computeCartTotals(cart, {
    orderMode: 'Dine-In',
    applyParcelFee: false,
    parcelCount: 1,
  });
  assert.equal(dineInTotals.parcelFee, 0);
  assert.equal(dineInTotals.total, 280);

  // Dine-In never charges parcel fee even if applyParcelFee is passed, and hides Extra Parcel Pack UI
  const dineInWithFlagTotals = computeCartTotals(cart, {
    orderMode: 'Dine-In',
    applyParcelFee: true,
    parcelCount: 2,
  });
  assert.equal(dineInWithFlagTotals.parcelFee, 0);
  assert.equal(dineInWithFlagTotals.total, 280);

  const dineInDrawerHtml = renderCartDrawer({
    isOpen: true,
    cart: [{ ...cart[0], name: 'Margherita', unitPrice: 120, cartKey: 'k1' }],
    checkoutForm: {
      customerName: '',
      customerPhone: '',
      orderMode: 'Dine-In',
      tableNumber: 'T-01',
      applyParcelFee: false,
      parcelCount: 1,
      paymentMethod: 'Cash / Pay at Counter',
    },
    razorpayConfig: { configured: false, mode: 'unavailable', keyId: '' },
  });
  assert.doesNotMatch(dineInDrawerHtml, /Add Extra Parcel Pack|toggle-parcel-fee/);

  // Take Away / Parcel always enforces fixed ₹10 parcel fee
  const forcedParcelTotals = computeCartTotals(cart, {
    orderMode: 'Take Away / Parcel',
    applyParcelFee: false,
    parcelCount: 1,
  });
  assert.equal(forcedParcelTotals.parcelFee, 10);
  assert.equal(forcedParcelTotals.total, 290);
});

test('CaféStore has zero demo orders/credentials and persists only bag + recent order IDs', () => {
  const storage = createMemoryStorage();
  storage.setItem(
    'tch_cafe_app_state_v1',
    JSON.stringify({ ownerLoggedIn: true, orders: [{ id: 'TCH-101', customerName: 'Aarav Kulkarni' }] })
  );
  const store = new CaféStore(storage);

  // Legacy demo key removed & no client-side orders or ownerLoggedIn
  assert.equal(storage.getItem('tch_cafe_app_state_v1'), null);
  assert.equal(store.getState().ownerLoggedIn, undefined);
  assert.equal(store.getState().orders, undefined);
  assert.deepEqual(store.getState().cart, []);
  assert.deepEqual(store.getState().recentOrderIds, []);

  store.addToCart('margherita-pizza', { extraCheese: true, note: 'Crispy crust', menuItems: MENU_ITEMS });
  assert.equal(store.getState().cart.length, 1);
  assert.equal(store.getState().cart[0].unitPrice, 120);

  store.rememberOrderId('tch-101');
  assert.deepEqual(store.getState().recentOrderIds, ['TCH-101']);
  store.clearCart();
  assert.deepEqual(store.getState().cart, []);
});

test('production Razorpay config rejects placeholder keys, disables simulator, and verifies HMAC-SHA256', () => {
  const placeholderCfg = getRazorpayConfig({
    RAZORPAY_KEY_ID: 'rzp_test_your_key_id_here',
    RAZORPAY_KEY_SECRET: 'your_razorpay_key_secret_here',
  });
  assert.equal(placeholderCfg.configured, false);
  assert.equal(placeholderCfg.mode, 'unavailable');

  const liveCfg = getRazorpayConfig({
    RAZORPAY_KEY_ID: 'rzp_live_1234567890',
    RAZORPAY_KEY_SECRET: 'supersecret123',
  });
  assert.equal(liveCfg.configured, true);
  assert.equal(liveCfg.mode, 'live');

  const orderId = 'order_Prod123';
  const paymentId = 'pay_Prod456';
  const secret = 'my_rzp_secret';
  const validSig = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(
    verifyRazorpaySignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      keySecret: secret,
    }),
    true
  );

  assert.equal(
    verifyRazorpaySignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: '0'.repeat(validSig.length),
      keySecret: secret,
    }),
    false
  );

  assert.equal(isOnlineRazorpayMethod('Razorpay (UPI / Card / NetBanking)'), true);
  assert.equal(isOnlineRazorpayMethod('Cash / Pay at Counter'), false);
});

test('café has 8 Dine-In tables and social links default to Pune Google Review & @tch_pune Instagram', () => {
  assert.equal(CAFE_TABLES.length, 8);
  assert.equal(CAFE_TABLES[0].id, 'T-01');
  assert.equal(CAFE_TABLES[7].id, 'T-08');

  assert.equal(
    DEFAULT_SOCIAL_LINKS.instagramUrl,
    'https://www.instagram.com/tch_pune?evlk=anJ4NXphOGpua2sx'
  );
  assert.match(DEFAULT_SOCIAL_LINKS.googleReviewUrl, /TCH\+BAKERY\+%26\+CAFETERIA/);
  assert.equal(
    sanitizeHttpUrl('javascript:alert(1)', DEFAULT_SOCIAL_LINKS.googleReviewUrl),
    DEFAULT_SOCIAL_LINKS.googleReviewUrl
  );
});

test('routing hides owner links on customer pages and enforces /owner/dashboard auth guard', () => {
  assert.deepEqual(resolveRoute('/', false), { view: 'menu', path: '/', redirected: false });
  assert.deepEqual(resolveRoute('/track', false), { view: 'tracker', path: '/track', redirected: false });
  assert.deepEqual(resolveRoute('/owner/dashboard', false), {
    view: 'owner-login',
    path: '/owner',
    redirected: true,
  });
  assert.deepEqual(resolveRoute('/owner/dashboard', true), {
    view: 'owner-dashboard',
    path: '/owner/dashboard',
    redirected: false,
  });

  const publicNav = renderNavbar({ activeView: 'menu', cartItemCount: 2, ownerLoggedIn: true });
  assert.match(publicNav, /Menu/);
  assert.match(publicNav, /Track Order/);
  assert.match(publicNav, /Cart/);
  assert.doesNotMatch(publicNav, /Owner Login|Customer View|Owner Dashboard|Logout|\/owner/);

  const ownerNav = renderNavbar({
    activeView: 'owner-dashboard',
    cartItemCount: 0,
    ownerLoggedIn: true,
  });
  assert.doesNotMatch(ownerNav, /Customer View|Track Order|Cart/);
  assert.match(ownerNav, /Menu/);
  assert.match(ownerNav, /Owner Dashboard/);
  assert.match(ownerNav, /Logout/);
});

test('Owner Dashboard and Customer pages show clean empty/error states with no developer debug cards', () => {
  const emptyDashboard = renderOwnerPage({
    orders: [],
    menuItems: MENU_ITEMS,
    settings: { khariOverride: 'auto', ...DEFAULT_SOCIAL_LINKS },
    dbError: '',
    activeView: 'owner-dashboard',
    auth: { authenticated: true, user: { email: 'client@thecakehouse.in' } },
    ownerLoginForm: { email: '', password: '' },
    ownerLoginError: '',
    forgotForm: { identifier: '' },
    forgotResult: null,
    forgotError: '',
    resetState: {},
    orderStatusFilter: 'All',
    ownerStockSearch: '',
    razorpayConfig: { configured: false, mode: 'unavailable', keyId: '' },
  });

  assert.match(emptyDashboard, /No orders yet/);
  assert.match(emptyDashboard, /Unavailable/);
  assert.doesNotMatch(
    emptyDashboard,
    /Reset Demo Orders|Supabase Database|Copy Schema SQL|Open SQL Editor|Test Connection|Demo Credentials|owner@tchcafe\.in/
  );

  // Clean database connection error banner on customer page & empty tracker
  const errMenu = renderCustomerMenuPage({
    state: { cart: [] },
    menuItems: [],
    settings: { khariOverride: 'auto', ...DEFAULT_SOCIAL_LINKS },
    dbError: 'Unable to reach the live Supabase database.',
    searchQuery: '',
    selectedCategory: 'All',
    cheeseSelections: {},
  });
  assert.match(errMenu, /Database Connection Unavailable/);
  assert.match(errMenu, /Retry Connection/);

  const trackerHtml = renderOrderTrackerPage({
    recentOrderIds: [],
    trackedOrder: null,
    trackedOrderId: '',
    lookupInput: '',
    lookupError: '',
    socialLinks: DEFAULT_SOCIAL_LINKS,
  });
  assert.doesNotMatch(trackerHtml, /Demo Sample Orders/);
});

test('daily revenue summary starts at ₹0 and isolates today earnings from previous days history', () => {
  const emptySummary = computeDailyRevenueSummary([]);
  assert.equal(emptySummary.today.orderCount, 0);
  assert.equal(emptySummary.today.totalRevenue, 0);
  assert.equal(emptySummary.previousDays.length, 0);

  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  const summary = computeDailyRevenueSummary([
    { id: 'TCH-101', total: 220, paymentStatus: 'Paid', createdAt: now.toISOString(), status: 'Completed' },
    { id: 'TCH-102', total: 180, paymentStatus: 'Pending', createdAt: now.toISOString(), status: 'Preparing' },
    { id: 'TCH-103', total: 410, paymentStatus: 'Paid', createdAt: yesterday.toISOString(), status: 'Completed' },
  ]);

  assert.equal(summary.today.orderCount, 2);
  assert.equal(summary.today.totalRevenue, 400);
  assert.equal(summary.today.paidRevenue, 220);
  assert.equal(summary.today.pendingRevenue, 180);
  assert.equal(summary.previousDays.length, 1);
  assert.equal(summary.previousTotalRevenue, 410);
});

test('owner menu management and social URL cards are read-only by default and reveal Save only on Edit', () => {
  const sampleItems = [
    {
      id: 'thick-cold-coffee',
      name: 'Thick Cold Coffee',
      category: 'Cold Coffee',
      price: 40,
      description: 'Classic cold coffee',
      tag: '',
      supportsExtraCheese: false,
      soldOut: false,
    },
  ];

  const defaultHtml = renderOwnerStockRows([], '', {
    menuItems: sampleItems,
    editingMenuId: null,
  });
  assert.match(defaultHtml, /id="price-input-thick-cold-coffee"[^>]*readonly/);
  assert.doesNotMatch(defaultHtml, />Save</);

  const editHtml = renderOwnerStockRows([], '', {
    menuItems: sampleItems,
    editingMenuId: 'thick-cold-coffee',
    editMenuForm: { price: 40 },
  });
  assert.match(editHtml, /id="edit-price-thick-cold-coffee"/);
  assert.doesNotMatch(editHtml, /id="edit-price-thick-cold-coffee"[^>]*readonly/);
  assert.match(editHtml, /type="submit"[^>]*>\s*Save\s*</);

  const baseDashboardArgs = {
    orders: [],
    menuItems: sampleItems,
    settings: { khariOverride: 'auto', ...DEFAULT_SOCIAL_LINKS },
    activeView: 'owner-dashboard',
    auth: { authenticated: true, user: { email: 'client@thecakehouse.in' } },
    ownerLoginForm: { email: '', password: '' },
    ownerLoginError: '',
    forgotForm: { identifier: '' },
    forgotResult: null,
    forgotError: '',
    resetState: {},
    orderStatusFilter: 'All',
    ownerStockSearch: '',
    razorpayConfig: { configured: false, mode: 'unavailable', keyId: '' },
  };

  const defaultSocialHtml = renderOwnerPage({ ...baseDashboardArgs, editingSocialKey: null });
  assert.match(defaultSocialHtml, /id="social-readonly-googleReviewUrl"[^>]*readonly/);
  assert.match(defaultSocialHtml, /id="social-readonly-instagramUrl"[^>]*readonly/);
  assert.doesNotMatch(defaultSocialHtml, /data-action="submit-edit-social"/);

  const editSocialHtml = renderOwnerPage({
    ...baseDashboardArgs,
    editingSocialKey: 'googleReviewUrl',
    socialDraftValue: 'https://g.page/r/tch-pune/review',
  });
  assert.match(editSocialHtml, /id="social-edit-googleReviewUrl"/);
  assert.match(editSocialHtml, /id="social-readonly-instagramUrl"[^>]*readonly/);
});

test('Supabase backend handles auth cookies, orders, menu CRUD, settings persistence, and 503 offline errors', async () => {
  const mock = createMockSupabaseFetch();
  const rzpSecret = 'rzp_test_secret_backend_1';
  const env = createMockSupabaseEnv({
    RAZORPAY_KEY_ID: 'rzp_test_backend_1',
    RAZORPAY_KEY_SECRET: rzpSecret,
  });
  const handler = createRequestHandler({ env, fetchImpl: mock.fetchImpl });

  // 1. Sensitive schema files and old SQLite paths are blocked (404)
  assert.equal((await invokeHandler(handler, { url: '/supabase/schema.sql' })).status, 404);

  // 2. Starts unauthenticated with 0 orders
  const s0 = await invokeHandler(handler, { url: '/api/auth/session' });
  assert.equal(s0.json.authenticated, false);
  assert.equal((await invokeHandler(handler, { url: '/api/orders' })).status, 401);

  // 3. Invalid login rejected (401) and non-owner Supabase account rejected (403)
  const badLogin = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/auth/login',
    body: { email: 'thecakehouse1213@gmail.com', password: 'wrong' },
  });
  assert.equal(badLogin.status, 401);

  const nonOwnerLogin = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/auth/login',
    body: { email: 'random.user@example.com', password: 'SecureClientPassword1' },
  });
  assert.equal(nonOwnerLogin.status, 403);

  // 4. Valid Supabase login for OWNER_EMAIL sets HttpOnly cookies
  const goodLogin = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/auth/login',
    body: { email: 'thecakehouse1213@gmail.com', password: 'SecureClientPassword1' },
  });
  assert.equal(goodLogin.status, 200);
  const cookieHeader = extractCookieHeader(goodLogin.headers['set-cookie']);
  assert.match(cookieHeader, /tch_sb_access=/);
  assert.match(cookieHeader, /tch_sb_refresh=/);

  const s1 = await invokeHandler(handler, {
    url: '/api/auth/session',
    headers: { cookie: cookieHeader },
  });
  assert.equal(s1.json.authenticated, true);
  assert.equal(s1.json.user.email, 'thecakehouse1213@gmail.com');

  // 5. Orders are ONLY created after payment signature is verified
  const unverifiedOrder = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/orders',
    body: {
      customerName: 'Riya Deshmukh',
      orderMode: 'Take Away / Parcel',
      paymentMethod: 'UPI',
      items: [{ itemId: 'margherita-pizza', qty: 1, extraCheese: true }],
    },
  });
  assert.equal(unverifiedOrder.status, 400);
  assert.equal(mock.state.orderRows.length, 0);

  const verifiedSig = crypto
    .createHmac('sha256', rzpSecret)
    .update('order_riya_101|pay_riya_101')
    .digest('hex');
  const placeRes = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/orders',
    body: {
      customerName: 'Riya Deshmukh',
      customerPhone: '9822001122',
      orderMode: 'Take Away / Parcel',
      applyParcelFee: true,
      parcelCount: 1,
      paymentMethod: 'UPI',
      razorpayOrderId: 'order_riya_101',
      razorpayPaymentId: 'pay_riya_101',
      razorpaySignature: verifiedSig,
      items: [{ itemId: 'margherita-pizza', qty: 1, extraCheese: true, note: 'Extra oregano' }],
    },
  });
  assert.equal(placeRes.status, 201);
  assert.equal(placeRes.json.order.id, 'TCH-101');
  assert.equal(placeRes.json.order.paymentStatus, 'Paid');
  assert.equal(placeRes.json.order.subtotal, 120);
  assert.equal(placeRes.json.order.parcelFee, 10);
  assert.equal(placeRes.json.order.total, 130);

  // Public customer order lookup by ID works; owner updates status -> persisted
  const lookupRes = await invokeHandler(handler, { url: '/api/orders/TCH-101' });
  assert.equal(lookupRes.status, 200);
  assert.equal(lookupRes.json.order.customerName, 'Riya Deshmukh');

  const patchOrderRes = await invokeHandler(handler, {
    method: 'PATCH',
    url: '/api/orders/TCH-101',
    headers: { cookie: cookieHeader },
    body: { status: 'Preparing', paymentStatus: 'Paid' },
  });
  assert.equal(patchOrderRes.status, 200);
  assert.equal(patchOrderRes.json.order.status, 'Preparing');
  assert.equal(patchOrderRes.json.order.paymentStatus, 'Paid');

  // 6. Menu CRUD + boolean stock toggle persists
  const addMenu = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/menu',
    headers: { cookie: cookieHeader },
    body: { name: 'Hazelnut Cold Coffee', category: 'Cold Coffee', price: 75 },
  });
  assert.equal(addMenu.status, 201);

  const toggleRes = await invokeHandler(handler, {
    method: 'PATCH',
    url: '/api/menu/hot-coffee',
    headers: { cookie: cookieHeader },
    body: { soldOut: true, price: 45 },
  });
  assert.equal(toggleRes.json.item.soldOut, true);
  assert.equal(toggleRes.json.item.price, 45);

  const backInStock = await invokeHandler(handler, {
    method: 'PATCH',
    url: '/api/menu/hot-coffee',
    headers: { cookie: cookieHeader },
    body: { soldOut: 'false' },
  });
  assert.equal(backInStock.json.item.soldOut, false);

  // 7. Settings (Khari Patice & social links) save to Supabase
  const patchSettings = await invokeHandler(handler, {
    method: 'PATCH',
    url: '/api/settings',
    headers: { cookie: cookieHeader },
    body: { khariOverride: 'force_on' },
  });
  assert.equal(patchSettings.status, 200);
  assert.equal(patchSettings.json.settings.khariOverride, 'force_on');

  // 8. Password reset via Supabase recovery token verification + password update
  const forgot = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/auth/forgot-password',
    body: { email: 'thecakehouse1213@gmail.com' },
  });
  assert.equal(forgot.status, 200);
  assert.equal(forgot.json.devResetToken, undefined);

  const validateRecovery = await invokeHandler(handler, {
    method: 'POST',
    url: '/api/auth/reset-password/validate',
    body: { tokenHash: 'valid-recovery-hash' },
  });
  assert.equal(validateRecovery.status, 200);
  assert.equal(validateRecovery.json.valid, true);

  // 9. When Supabase is unreachable, server returns 503 instead of falling back to local mock data
  const offlineMock = createMockSupabaseFetch({ offline: true });
  const offlineHandler = createRequestHandler({ env, fetchImpl: offlineMock.fetchImpl });
  const offlineMenuRes = await invokeHandler(offlineHandler, { url: '/api/menu' });
  assert.equal(offlineMenuRes.status, 503);
  assert.match(offlineMenuRes.json.error, /Unable to reach the live Supabase database/);
});

test('production Razorpay endpoints reject unconfigured keys and verify live HMAC signatures without simulator', async () => {
  const mock = createMockSupabaseFetch();

  // Without keys: Razorpay order endpoint returns 503 Unavailable (no simulator fallback)
  const unconfiguredHandler = createRequestHandler({
    env: createMockSupabaseEnv(),
    fetchImpl: mock.fetchImpl,
  });
  const cfg0 = await invokeHandler(unconfiguredHandler, { url: '/api/payments/razorpay/config' });
  assert.equal(cfg0.json.configured, false);
  assert.equal(cfg0.json.mode, 'unavailable');

  const noSimRes = await invokeHandler(unconfiguredHandler, {
    method: 'POST',
    url: '/api/payments/razorpay/order',
    body: {
      items: [{ itemId: 'thick-cold-coffee', qty: 1 }],
      orderMode: 'Take Away / Parcel',
    },
  });
  assert.equal(noSimRes.status, 503);

  // Direct UPI app schemes (GPay, PhonePe, Paytm, Other UPI App) with properly URL-encoded parameters
  assert.equal(OWNER_UPI_ID, 'paytm.s1vp2re@pty');
  const upiLinks150 = buildUpiAppLinks({ amountInr: 150, transactionNote: 'TCH Order 101' });
  const gpayLink = upiLinks150.find((l) => l.id === 'gpay');
  const phonepeLink = upiLinks150.find((l) => l.id === 'phonepe');
  const paytmLink = upiLinks150.find((l) => l.id === 'paytm');
  const otherUpiLink = upiLinks150.find((l) => l.id === 'upi');

  assert.match(gpayLink.url, /^tez:\/\/upi\/pay\?pa=paytm\.s1vp2re%40pty&pn=TCH%20%26%20CAF%C3%89&am=150\.00&cu=INR&tn=TCH%20Order%20101$/);
  assert.match(gpayLink.fallbackUrl, /^gpay:\/\/upi\/pay\?/);
  assert.match(phonepeLink.url, /^phonepe:\/\/pay\?pa=paytm\.s1vp2re%40pty&pn=TCH%20%26%20CAF%C3%89&am=150\.00&cu=INR&tn=TCH%20Order%20101$/);
  assert.match(paytmLink.url, /^paytmmp:\/\/pay\?pa=paytm\.s1vp2re%40pty&pn=TCH%20%26%20CAF%C3%89&am=150\.00&cu=INR&tn=TCH%20Order%20101$/);
  assert.match(otherUpiLink.url, /^upi:\/\/pay\?pa=paytm\.s1vp2re%40pty&pn=TCH%20%26%20CAF%C3%89&am=150\.00&cu=INR&tn=TCH%20Order%20101$/);

  const upiUrlParcel = buildUpiPaymentUrl({ app: 'phonepe', amountInr: 90, transactionNote: 'TCH Order - Neha' });
  assert.match(upiUrlParcel, /^phonepe:\/\/pay\?/);
  assert.match(upiUrlParcel, /&am=90\.00&cu=INR/);

  const upiDrawerHtml = renderCartDrawer({
    isOpen: true,
    cart: [
      {
        itemId: 'thick-cold-coffee',
        name: 'Thick Cold Coffee',
        basePrice: 40,
        extraCheese: false,
        unitPrice: 40,
        qty: 2,
        cartKey: 'coffee-2',
      },
    ],
    checkoutForm: {
      customerName: 'Neha Kulkarni',
      customerPhone: '',
      orderMode: 'Take Away / Parcel',
      tableNumber: '',
      applyParcelFee: true,
      parcelCount: 1,
      paymentMethod: 'UPI',
      selectedUpiApp: 'phonepe',
    },
    razorpayConfig: { configured: false, mode: 'unavailable', keyId: '' },
  });
  assert.match(upiDrawerHtml, /paytm\.s1vp2re@pty/);
  assert.match(upiDrawerHtml, /Google Pay \(GPay\)/);
  assert.match(upiDrawerHtml, /PhonePe/);
  assert.match(upiDrawerHtml, /Paytm/);
  assert.match(upiDrawerHtml, /Other UPI App/);
  assert.match(upiDrawerHtml, /data-action="copy-upi-details"/);
  assert.match(upiDrawerHtml, /Copy UPI ID &amp; ₹90\.00/);
  assert.match(upiDrawerHtml, /data-upi-url="phonepe:\/\/pay\?pa=paytm\.s1vp2re%40pty&amp;pn=TCH%20%26%20CAF%C3%89&amp;am=90\.00&amp;cu=INR/);
  assert.match(upiDrawerHtml, /Pay ₹90 via PhonePe/);
  assert.match(upiDrawerHtml, /Items Subtotal[\s\S]*₹80/);
  assert.match(upiDrawerHtml, /Parcel Fee \(1 × ₹10\)[\s\S]*₹10/);
  assert.match(upiDrawerHtml, /Total Payable[\s\S]*₹90/);
  assert.doesNotMatch(upiDrawerHtml, /Cash \/ Pay at Counter|NetBanking|Debit \/ Credit|checkout-payment/);

  // Orders MUST NOT be created without verified payment confirmation (even with upi_direct)
  const unverifiedUpiOrder = await invokeHandler(unconfiguredHandler, {
    method: 'POST',
    url: '/api/orders',
    body: {
      customerName: 'Neha Kulkarni',
      orderMode: 'Take Away / Parcel',
      parcelCount: 1,
      paymentMethod: 'UPI',
      paymentChannel: 'upi_direct',
      items: [{ itemId: 'thick-cold-coffee', qty: 2 }],
    },
  });
  assert.equal(unverifiedUpiOrder.status, 503);
  assert.equal(mock.state.orderRows.length, 0);

  // When payment awaits verification, CartDrawer shows the Opened notice with all 4 UPI app links + GPay fallback
  const pendingNoticeHtml = renderCartDrawer({
    isOpen: true,
    cart: [
      {
        itemId: 'thick-cold-coffee',
        name: 'Thick Cold Coffee',
        basePrice: 40,
        extraCheese: false,
        unitPrice: 40,
        qty: 2,
        cartKey: 'coffee-2',
      },
    ],
    checkoutForm: {
      customerName: 'Neha Kulkarni',
      customerPhone: '',
      orderMode: 'Take Away / Parcel',
      tableNumber: '',
      applyParcelFee: true,
      parcelCount: 1,
      paymentMethod: 'UPI',
      selectedUpiApp: 'gpay',
    },
    upiPendingNotice: {
      total: 90,
      appLabel: 'Google Pay (GPay)',
      upiUrl: gpayLink.url,
      fallbackUrl: gpayLink.fallbackUrl,
      appLinks: buildUpiAppLinks({ amountInr: 90, transactionNote: 'TCH Order' }),
    },
    razorpayConfig: { configured: false, mode: 'unavailable', keyId: '' },
  });
  assert.match(pendingNoticeHtml, /Google Pay \(GPay\) Opened — Order Not Sent Yet/);
  assert.match(pendingNoticeHtml, /href="tez:\/\/upi\/pay\?/);
  assert.match(pendingNoticeHtml, /href="gpay:\/\/upi\/pay\?/);
  assert.match(pendingNoticeHtml, /href="phonepe:\/\/pay\?/);
  assert.match(pendingNoticeHtml, /href="paytmmp:\/\/pay\?/);
  assert.match(pendingNoticeHtml, /href="upi:\/\/pay\?/);

  // With production keys: creates Razorpay order from server-computed total and requires valid signature on /api/orders
  const prodSecret = 'rzp_prod_secret_xyz';
  const prodHandler = createRequestHandler({
    env: createMockSupabaseEnv({
      RAZORPAY_KEY_ID: 'rzp_live_abc123',
      RAZORPAY_KEY_SECRET: prodSecret,
    }),
    fetchImpl: mock.fetchImpl,
  });

  const orderInit = await invokeHandler(prodHandler, {
    method: 'POST',
    url: '/api/payments/razorpay/order',
    body: {
      items: [{ itemId: 'thick-cold-coffee', qty: 2 }], // 2 * 40 + 10 parcel = 90
      customerName: 'Neha Kulkarni',
      orderMode: 'Take Away / Parcel',
      applyParcelFee: true,
      parcelCount: 1,
    },
  });
  assert.equal(orderInit.status, 200);
  assert.equal(orderInit.json.order.amount, 9000);

  // Forged signature rejected on order creation
  const forgedOrder = await invokeHandler(prodHandler, {
    method: 'POST',
    url: '/api/orders',
    body: {
      customerName: 'Neha Kulkarni',
      orderMode: 'Take Away / Parcel',
      paymentMethod: 'UPI',
      razorpayOrderId: orderInit.json.order.id,
      razorpayPaymentId: 'pay_999',
      razorpaySignature: 'invalid_sig',
      items: [{ itemId: 'thick-cold-coffee', qty: 2 }],
    },
  });
  assert.equal(forgedOrder.status, 400);

  const validSig = crypto
    .createHmac('sha256', prodSecret)
    .update(`${orderInit.json.order.id}|pay_live_777`)
    .digest('hex');

  const verifiedOrder = await invokeHandler(prodHandler, {
    method: 'POST',
    url: '/api/orders',
    body: {
      customerName: 'Neha Kulkarni',
      orderMode: 'Take Away / Parcel',
      paymentMethod: 'UPI',
      razorpayOrderId: orderInit.json.order.id,
      razorpayPaymentId: 'pay_live_777',
      razorpaySignature: validSig,
      items: [{ itemId: 'thick-cold-coffee', qty: 2 }],
    },
  });
  assert.equal(verifiedOrder.status, 201);
  assert.equal(verifiedOrder.json.order.paymentStatus, 'Paid');
  assert.equal(verifiedOrder.json.order.total, 90);
});

test('supabase/schema.sql defines orders, menu_items (62 seeded), cafe_settings, owner RLS, and zero demo orders', () => {
  const schemaSql = fs.readFileSync('supabase/schema.sql', 'utf8');
  assert.match(schemaSql, /CREATE TABLE IF NOT EXISTS public\.menu_items/);
  assert.match(schemaSql, /CREATE TABLE IF NOT EXISTS public\.orders/);
  assert.match(schemaSql, /CREATE TABLE IF NOT EXISTS public\.cafe_settings/);
  assert.match(schemaSql, /thecakehouse1213@gmail\.com/);
  assert.match(schemaSql, /'thick-cold-coffee'/);
  assert.match(schemaSql, /'sizzling-brownie'/);
  assert.doesNotMatch(schemaSql, /Aarav Kulkarni|Rohan Deshmukh|Sneha Patil/);
});

test('Vercel serverless entrypoint, vercel.json rewrites, pre-parsed req.body, and empty env safety work cleanly', async () => {
  assert.equal(typeof serverDefaultHandler, 'function');
  assert.equal(vercelApiHandler, serverDefaultHandler);

  const vercelConfig = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  assert.equal(vercelConfig.framework, 'vite');
  assert.equal(vercelConfig.buildCommand, 'npm run build');
  assert.equal(vercelConfig.outputDirectory, 'dist');
  assert.ok(Array.isArray(vercelConfig.rewrites));
  assert.equal(vercelConfig.rewrites[0].source, '/api/(.*)');
  assert.match(vercelConfig.rewrites[0].destination, /\/api\/index/);

  // SPA rewrite matches /, /track, /owner, /owner/dashboard while excluding /api/*, /assets/*, .js, .css, .png, .svg
  const spaRule = vercelConfig.rewrites[vercelConfig.rewrites.length - 1];
  assert.equal(spaRule.destination, '/index.html');
  const spaRegex = new RegExp(`^${spaRule.source}$`);
  for (const spaPath of ['/', '/track', '/owner', '/owner/dashboard', '/owner/forgot-password']) {
    assert.equal(spaRegex.test(spaPath), true, `Expected SPA rule to match ${spaPath}`);
  }
  for (const assetOrApi of ['/api/menu', '/assets/index-123.js', '/assets/style.css', '/styles.css', '/logo.png', '/icon.svg']) {
    assert.equal(spaRegex.test(assetOrApi), false, `Expected SPA rule NOT to match ${assetOrApi}`);
  }

  const mock = createMockSupabaseFetch();
  const handler = createRequestHandler({
    env: createMockSupabaseEnv(),
    fetchImpl: mock.fetchImpl,
  });

  const missingAssetRes = await invokeHandler(handler, { url: '/assets/does-not-exist.js' });
  assert.equal(missingAssetRes.status, 404);

  // Rewritten /api/menu via __vercel_path
  const menuRes = await invokeHandler(handler, {
    url: '/api/index?__vercel_path=/api/menu',
  });
  assert.equal(menuRes.status, 200);
  assert.equal(menuRes.json.items.length, 62);

  // Blocked internal path via __vercel_path returns 404
  const blockedEnv = await invokeHandler(handler, {
    url: '/api/index?__vercel_path=/.env',
  });
  assert.equal(blockedEnv.status, 404);

  // Pre-parsed req.body (Vercel @vercel/node style) + HTTPS Secure cookie on x-forwarded-proto: https
  const loginReq = Readable.from([]);
  loginReq.method = 'POST';
  loginReq.url = '/api/index?__vercel_path=/api/auth/login';
  loginReq.headers = {
    host: 'tch-cafe.vercel.app',
    'x-forwarded-proto': 'https',
  };
  loginReq.body = {
    email: 'thecakehouse1213@gmail.com',
    password: 'SecureClientPassword1',
  };
  const loginRes = await new Promise((resolve, reject) => {
    const res = {
      statusCode: 200,
      headers: {},
      writeHead(code, hdrs = {}) {
        this.statusCode = code;
        for (const [k, v] of Object.entries(hdrs)) {
          this.headers[k.toLowerCase()] = v;
        }
      },
      end(data = '') {
        resolve({ status: this.statusCode, headers: this.headers, json: JSON.parse(String(data)) });
      },
    };
    Promise.resolve(handler(loginReq, res)).catch(reject);
  });
  assert.equal(loginRes.status, 200);
  assert.equal(loginRes.json.authenticated, true);
  assert.match(extractCookieHeader(loginRes.headers['set-cookie']), /tch_sb_access=/);
  const rawSetCookie = Array.isArray(loginRes.headers['set-cookie'])
    ? loginRes.headers['set-cookie'][0]
    : loginRes.headers['set-cookie'];
  assert.match(rawSetCookie, /; Secure/);

  // Empty env vars return clean JSON 503 instead of crashing with 500 FUNCTION_INVOCATION_FAILED
  const unconfiguredEnvHandler = createRequestHandler({
    env: {},
    fetchImpl: mock.fetchImpl,
  });
  const missingEnvRes = await invokeHandler(unconfiguredEnvHandler, { url: '/api/menu' });
  assert.equal(missingEnvRes.status, 503);
  assert.match(missingEnvRes.json.error, /not configured/);

  // Awaited static HTML fallback serves index.html cleanly for SPA routes
  const ownerSpaRes = await invokeHandler(handler, { url: '/owner/dashboard' });
  assert.equal(ownerSpaRes.status, 200);
  assert.match(ownerSpaRes.text, /<div id="app">/);
});
