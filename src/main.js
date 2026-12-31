import { getKhariAvailability } from './data/menu.js';
import { CaféStore, DEFAULT_SOCIAL_LINKS } from './store/storage.js';
import { computeCartTotals, escapeHtml, formatINR } from './utils/format.js';
import { icons } from './utils/icons.js';
import {
  fetchAuthSession,
  loginWithServer,
  logoutFromServer,
  requestPasswordReset,
  submitPasswordReset,
  validateResetToken,
} from './utils/authApi.js';
import {
  OWNER_UPI_ID,
  buildUpiAppLinks,
  buildUpiPaymentUrl,
  createServerRazorpayOrder,
  fetchRazorpayConfig,
  getUpiAppOption,
  openLiveRazorpayCheckout,
} from './utils/razorpay.js';
import {
  createMenuItemOnServer,
  deleteMenuItemOnServer,
  fetchMenuItems,
  updateBulkStockOnServer,
  updateMenuItemOnServer,
} from './utils/menuApi.js';
import {
  fetchOrderByIdFromServer,
  fetchOrdersForOwner,
  fetchSettingsFromServer,
  placeOrderOnServer,
  updateOrderOnServer,
  updateSettingsOnServer,
} from './utils/cafeApi.js';
import { resolveRoute } from './utils/router.js';
import { renderNavbar } from './components/Navbar.js';
import { renderCustomerMenuPage } from './components/CustomerMenuPage.js';
import { renderCartDrawer } from './components/CartDrawer.js';
import { renderOrderTrackerPage } from './components/OrderTrackerPage.js';
import { renderOwnerPage, renderOwnerStockRows } from './components/OwnerPage.js';

const store = new CaféStore();

function extractResetParams() {
  const hashRaw = String(window.location.hash || '').replace(/^#/, '');
  const hashParams = new URLSearchParams(hashRaw);
  const queryParams = new URLSearchParams(window.location.search);

  const accessToken =
    hashParams.get('access_token') || queryParams.get('access_token') || '';
  const tokenHash =
    queryParams.get('token_hash') || hashParams.get('token_hash') || '';

  return { accessToken, tokenHash };
}

function syncRoute({ replace = false, pathname = window.location.pathname } = {}) {
  const resolved = resolveRoute(pathname, ui.auth.authenticated);
  const preserveLocation =
    resolved.view === 'owner-reset'
      ? `${resolved.path}${window.location.search}${window.location.hash}`
      : resolved.path;

  if (window.location.pathname !== resolved.path) {
    const method = replace || resolved.redirected ? 'replaceState' : 'pushState';
    window.history[method](null, '', preserveLocation);
  }
  if (resolved.view === 'owner-reset') {
    startResetTokenValidation();
  }
  return resolved.view;
}

function navigate(pathWithQuery, { replace = false } = {}) {
  const [rawPath, rawSearch = ''] = String(pathWithQuery || '/').split('?');
  const resolved = resolveRoute(rawPath, ui.auth.authenticated);
  const fullTarget =
    resolved.path + (rawSearch && !resolved.redirected ? `?${rawSearch}` : '');
  const currentFull = window.location.pathname + window.location.search;
  if (currentFull !== fullTarget) {
    const method = replace || resolved.redirected ? 'replaceState' : 'pushState';
    window.history[method](null, '', fullTarget);
  }
  ui.activeView = resolved.view;
  ui.cartOpen = false;

  if (resolved.view === 'owner-reset') {
    startResetTokenValidation();
  } else if (resolved.view === 'owner-dashboard' && ui.auth.authenticated) {
    refreshOwnerOrders();
  } else if (resolved.view === 'tracker' && ui.trackedOrderId) {
    refreshTrackedOrder(ui.trackedOrderId, { silent: true });
  }

  render();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

const initialRecentIds = store.getState().recentOrderIds;

const ui = {
  activeView: 'menu', // 'menu' | 'tracker' | 'owner-login' | 'owner-forgot' | 'owner-reset' | 'owner-dashboard'
  menuItems: [],
  orders: [],
  settings: {
    khariOverride: 'auto',
    ...DEFAULT_SOCIAL_LINKS,
  },
  dbError: '',
  auth: {
    checked: false,
    authenticated: false,
    user: null,
  },
  cartOpen: false,
  searchQuery: '',
  selectedCategory: 'All',
  cheeseSelections: {}, // { [itemId]: boolean }
  checkoutForm: {
    customerName: '',
    customerPhone: '',
    orderMode: 'Take Away / Parcel',
    tableNumber: '',
    applyParcelFee: true,
    parcelCount: 1,
    paymentMethod: 'UPI',
    selectedUpiApp: 'gpay',
  },
  razorpayConfig: { configured: false, mode: 'unavailable', keyId: '' },
  paymentBusy: false,
  upiPendingNotice: null,
  trackedOrderId: initialRecentIds[0] || '',
  trackedOrder: null,
  lookupInput: initialRecentIds[0] || '',
  lookupError: '',
  loadingOrder: false,
  ownerLoginForm: {
    email: '',
    password: '',
  },
  ownerLoginError: '',
  ownerLoginBusy: false,
  forgotForm: {
    identifier: '',
  },
  forgotResult: null,
  forgotError: '',
  forgotBusy: false,
  resetState: {
    accessToken: '',
    tokenHash: '',
    validating: false,
    valid: false,
    email: '',
    validationError: '',
    newPassword: '',
    confirmPassword: '',
    submitError: '',
    submitting: false,
  },
  orderStatusFilter: 'All',
  ownerStockSearch: '',
  revenueHistoryOpen: false,
  revenueHistoryScope: 'previous',
  revenueHistoryDate: '',
  selectedHistoryDateKey: '',
  addMenuOpen: false,
  addMenuForm: {
    name: '',
    category: 'Cold Coffee',
    price: '',
    description: '',
    tag: '',
    supportsExtraCheese: false,
  },
  addMenuBusy: false,
  addMenuError: '',
  editingMenuId: null,
  editMenuForm: {},
  menuBusyId: null,
  editingSocialKey: null,
  socialDraftValue: '',
  toasts: [],
};

let lastValidatedResetKey = null;
function startResetTokenValidation() {
  const { accessToken, tokenHash } = extractResetParams();
  const key = `${accessToken}::${tokenHash}`;
  if (lastValidatedResetKey === key && !ui.resetState.validating) {
    return;
  }
  lastValidatedResetKey = key;
  ui.resetState = {
    accessToken,
    tokenHash,
    validating: true,
    valid: false,
    email: '',
    validationError: '',
    newPassword: '',
    confirmPassword: '',
    submitError: '',
    submitting: false,
  };

  if (!accessToken && !tokenHash) {
    ui.resetState.validating = false;
    ui.resetState.valid = false;
    ui.resetState.validationError = 'Missing or expired password reset link.';
    render();
    return;
  }

  validateResetToken({ accessToken, tokenHash }).then((res) => {
    if (`${ui.resetState.accessToken}::${ui.resetState.tokenHash}` !== key) return;
    ui.resetState.validating = false;
    if (res.valid) {
      ui.resetState.valid = true;
      ui.resetState.email = res.email || '';
      ui.resetState.validationError = '';
    } else {
      ui.resetState.valid = false;
      ui.resetState.validationError = res.error || 'Reset link is invalid or has expired.';
    }
    render();
  });
}

function showToast(message) {
  const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  ui.toasts.push({ id, message });
  renderToasts();
  setTimeout(() => {
    ui.toasts = ui.toasts.filter((t) => t.id !== id);
    renderToasts();
  }, 3200);
}

function renderToasts() {
  const container = document.getElementById('toast-container');
  if (!container) return;
  container.innerHTML = ui.toasts
    .map(
      (t) => `
        <div class="toast" role="status">
          <span class="icon" style="color: var(--gold-crumb);">${icons.check}</span>
          <span>${escapeHtml(t.message)}</span>
        </div>
      `
    )
    .join('');
}

function render() {
  const app = document.getElementById('app');
  if (!app) return;

  const state = store.getState();
  const totals = computeCartTotals(state.cart, {
    orderMode: ui.checkoutForm.orderMode,
    applyParcelFee: ui.checkoutForm.applyParcelFee,
    parcelCount: ui.checkoutForm.parcelCount,
  });

  // Preserve active input focus across full re-renders
  const activeEl = document.activeElement;
  const activeId = activeEl && activeEl.id ? activeEl.id : null;
  const selStart = activeEl && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
  const selEnd = activeEl && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;

  let pageHtml = '';
  if (ui.activeView === 'menu') {
    pageHtml = renderCustomerMenuPage({
      state,
      menuItems: ui.menuItems,
      settings: ui.settings,
      dbError: ui.dbError,
      searchQuery: ui.searchQuery,
      selectedCategory: ui.selectedCategory,
      cheeseSelections: ui.cheeseSelections,
    });
  } else if (ui.activeView === 'tracker') {
    pageHtml = renderOrderTrackerPage({
      recentOrderIds: state.recentOrderIds,
      trackedOrder: ui.trackedOrder,
      trackedOrderId: ui.trackedOrderId,
      lookupInput: ui.lookupInput,
      lookupError: ui.lookupError,
      loadingOrder: ui.loadingOrder,
      socialLinks: ui.settings,
    });
  } else {
    pageHtml = renderOwnerPage({
      orders: ui.orders,
      menuItems: ui.menuItems,
      settings: ui.settings,
      dbError: ui.dbError,
      activeView: ui.activeView,
      auth: ui.auth,
      ownerLoginForm: ui.ownerLoginForm,
      ownerLoginError: ui.ownerLoginError,
      ownerLoginBusy: ui.ownerLoginBusy,
      forgotForm: ui.forgotForm,
      forgotResult: ui.forgotResult,
      forgotError: ui.forgotError,
      forgotBusy: ui.forgotBusy,
      resetState: ui.resetState,
      orderStatusFilter: ui.orderStatusFilter,
      ownerStockSearch: ui.ownerStockSearch,
      revenueHistoryOpen: ui.revenueHistoryOpen,
      revenueHistoryScope: ui.revenueHistoryScope,
      revenueHistoryDate: ui.revenueHistoryDate,
      selectedHistoryDateKey: ui.selectedHistoryDateKey,
      addMenuOpen: ui.addMenuOpen,
      addMenuForm: ui.addMenuForm,
      addMenuBusy: ui.addMenuBusy,
      addMenuError: ui.addMenuError,
      editingMenuId: ui.editingMenuId,
      editMenuForm: ui.editMenuForm,
      menuBusyId: ui.menuBusyId,
      editingSocialKey: ui.editingSocialKey,
      socialDraftValue: ui.socialDraftValue,
      razorpayConfig: ui.razorpayConfig,
    });
  }

  app.innerHTML = `
    <div class="app-shell">
      ${renderNavbar({
        activeView: ui.activeView,
        cartItemCount: totals.totalItems,
        ownerLoggedIn: ui.auth.authenticated,
      })}

      <main class="main-content">
        <div class="container">
          ${pageHtml}
        </div>
      </main>

      <footer class="footer">
        <div class="container footer-inner">
          <div>
            <strong>TCH &amp; CAFÉ (The Cake House)</strong> • @thecakehouse_pune • Pune, India
          </div>
          <div class="footer-links">
            <a
              href="${escapeHtml(ui.settings.googleReviewUrl || DEFAULT_SOCIAL_LINKS.googleReviewUrl)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Review
            </a>
            <span>•</span>
            <a
              href="${escapeHtml(ui.settings.instagramUrl || DEFAULT_SOCIAL_LINKS.instagramUrl)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              Instagram (@tch_pune)
            </a>
            <span>•</span>
            <span>Take Away • Dine-In • Parcel ₹10 extra</span>
          </div>
        </div>
      </footer>

      ${
        totals.totalItems > 0 && ui.activeView === 'menu' && !ui.cartOpen
          ? `
            <button class="mobile-cart-bar" data-action="open-cart" aria-label="View Cart">
              <span><strong>${totals.totalItems}</strong> ${totals.totalItems === 1 ? 'item' : 'items'} in bag</span>
              <span style="font-weight:800;">View Cart • ${formatINR(totals.subtotal)} &rarr;</span>
            </button>
          `
          : ''
      }

      ${renderCartDrawer({
        isOpen: ui.cartOpen,
        cart: state.cart,
        checkoutForm: ui.checkoutForm,
        razorpayConfig: ui.razorpayConfig,
        paymentBusy: ui.paymentBusy,
        upiPendingNotice: ui.upiPendingNotice,
        orders: ui.orders,
      })}

      <div id="toast-container" class="toast-container" aria-live="polite"></div>
    </div>
  `;

  renderToasts();

  if (activeId) {
    const nextEl = document.getElementById(activeId);
    if (nextEl) {
      nextEl.focus();
      if (selStart !== null && typeof nextEl.setSelectionRange === 'function') {
        try {
          nextEl.setSelectionRange(selStart, selEnd ?? selStart);
        } catch {
          // ignore non-text inputs
        }
      }
    }
  }
}

async function refreshTrackedOrder(orderId, { silent = false } = {}) {
  const normalized = String(orderId || '').trim().toUpperCase();
  if (!normalized) {
    ui.trackedOrder = null;
    if (!silent) {
      ui.lookupError = 'Please enter a valid TCH Order ID.';
      render();
    }
    return null;
  }

  if (!silent) {
    ui.loadingOrder = true;
    ui.lookupError = '';
    render();
  }

  try {
    const order = await fetchOrderByIdFromServer(normalized);
    ui.loadingOrder = false;
    if (!order) {
      ui.trackedOrder = null;
      if (!silent) {
        ui.lookupError = `No order found matching "${normalized}". Please check your Order ID.`;
      }
      render();
      return null;
    }
    ui.trackedOrder = order;
    ui.trackedOrderId = order.id;
    ui.lookupInput = order.id;
    ui.lookupError = '';
    store.rememberOrderId(order.id);
    render();
    return order;
  } catch (err) {
    ui.loadingOrder = false;
    if (!silent) {
      ui.lookupError = err.message || 'Unable to fetch order status from Supabase.';
    }
    render();
    return null;
  }
}

async function refreshOwnerOrders() {
  if (!ui.auth.authenticated) return;
  try {
    const orders = await fetchOrdersForOwner();
    ui.orders = orders;
    ui.dbError = '';
    render();
  } catch (err) {
    ui.dbError = err.message || 'Unable to load orders from Supabase.';
    render();
  }
}

async function refreshLiveData() {
  try {
    const [liveItems, liveSettings] = await Promise.all([
      fetchMenuItems(),
      fetchSettingsFromServer(),
    ]);
    ui.menuItems = liveItems;
    ui.settings = liveSettings;
    ui.dbError = '';
    if (ui.auth.authenticated && ui.activeView === 'owner-dashboard') {
      ui.orders = await fetchOrdersForOwner();
    }
    render();
  } catch (err) {
    ui.dbError = err.message || 'Unable to reach live Supabase database.';
    render();
  }
}

// Event delegation on #app
const appRoot = document.getElementById('app');

appRoot.addEventListener('click', (e) => {
  const target = e.target.closest('[data-action]');
  if (!target) return;

  const action = target.dataset.action;
  const state = store.getState();

  switch (action) {
    case 'go-view': {
      const targetView = target.dataset.view;
      navigate(targetView === 'tracker' ? '/track' : '/');
      break;
    }

    case 'switch-role': {
      const role = target.dataset.role;
      navigate(role === 'owner' ? '/owner/dashboard' : '/');
      break;
    }

    case 'retry-db-sync': {
      refreshLiveData();
      break;
    }

    case 'owner-logout': {
      logoutFromServer().finally(() => {
        ui.auth = { checked: true, authenticated: false, user: null };
        ui.orders = [];
        ui.ownerLoginForm = { email: '', password: '' };
        ui.ownerLoginError = '';
        showToast('Signed out from Owner Dashboard');
        navigate('/owner', { replace: true });
      });
      break;
    }

    case 'open-cart': {
      ui.cartOpen = true;
      render();
      break;
    }

    case 'close-cart': {
      ui.cartOpen = false;
      render();
      break;
    }

    case 'close-cart-backdrop': {
      if (e.target.dataset.action === 'close-cart-backdrop') {
        ui.cartOpen = false;
        render();
      }
      break;
    }

    case 'clear-search': {
      ui.searchQuery = '';
      render();
      document.getElementById('menu-search-input')?.focus();
      break;
    }

    case 'reset-filters': {
      ui.searchQuery = '';
      ui.selectedCategory = 'All';
      render();
      break;
    }

    case 'select-category': {
      ui.selectedCategory = target.dataset.category;
      render();
      break;
    }

    case 'add-to-cart': {
      const itemId = target.dataset.itemId;
      const item = ui.menuItems.find((m) => m.id === itemId);
      if (!item) return;

      if (Boolean(item.soldOut)) {
        showToast(`${item.name} is currently Sold Out`);
        return;
      }

      if (item.isSeasonalKhari && !getKhariAvailability(ui.settings.khariOverride).available) {
        showToast('Delicious Khari Patice is available Thursday & Sunday only');
        return;
      }

      const extraCheese = Boolean(ui.cheeseSelections[itemId]);
      store.addToCart(itemId, { extraCheese, menuItems: ui.menuItems });
      showToast(
        `Added ${item.name}${extraCheese ? ' (+Extra Cheese)' : ''} to bag`
      );
      render();
      break;
    }

    case 'quick-step': {
      const itemId = target.dataset.itemId;
      const extraCheese = target.dataset.extraCheese === '1';
      const delta = Number(target.dataset.delta);
      const match = state.cart.find(
        (c) => c.itemId === itemId && c.extraCheese === extraCheese
      );
      if (match) {
        store.updateCartQty(match.cartKey, delta);
      } else if (delta > 0) {
        store.addToCart(itemId, { extraCheese, menuItems: ui.menuItems });
      }
      render();
      break;
    }

    case 'cart-qty': {
      const cartKey = target.dataset.cartKey;
      const delta = Number(target.dataset.delta);
      store.updateCartQty(cartKey, delta);
      ui.upiPendingNotice = null;
      render();
      break;
    }

    case 'set-order-mode': {
      const mode = target.dataset.mode;
      ui.checkoutForm.orderMode = mode;
      ui.checkoutForm.applyParcelFee = mode === 'Take Away / Parcel';
      ui.upiPendingNotice = null;
      render();
      break;
    }

    case 'select-table': {
      const tableId = target.dataset.tableId;
      ui.checkoutForm.orderMode = 'Dine-In';
      ui.checkoutForm.tableNumber = tableId;
      ui.checkoutForm.applyParcelFee = false;
      ui.upiPendingNotice = null;
      render();
      break;
    }

    case 'parcel-count': {
      const delta = Number(target.dataset.delta);
      ui.checkoutForm.parcelCount = Math.max(1, (ui.checkoutForm.parcelCount || 1) + delta);
      ui.upiPendingNotice = null;
      render();
      break;
    }

    case 'select-upi-app': {
      const appId = target.dataset.upiApp || 'gpay';
      ui.checkoutForm.selectedUpiApp = appId;
      ui.upiPendingNotice = null;
      render();
      break;
    }

    case 'copy-upi-details': {
      const upiId = target.dataset.upiId || OWNER_UPI_ID;
      const amount = target.dataset.amount || '0.00';
      const copyPayload = `UPI ID: ${upiId} | Amount: ₹${amount}`;
      if (navigator.clipboard?.writeText) {
        navigator.clipboard
          .writeText(copyPayload)
          .then(() => showToast(`Copied UPI ID (${upiId}) & ₹${amount}`))
          .catch(() => showToast(`UPI ID: ${upiId} • Amount: ₹${amount}`));
      } else {
        showToast(`UPI ID: ${upiId} • Amount: ₹${amount}`);
      }
      break;
    }

    case 'select-tracked-order': {
      const orderId = target.dataset.orderId;
      refreshTrackedOrder(orderId);
      break;
    }

    case 'go-owner-forgot': {
      ui.forgotError = '';
      ui.forgotResult = null;
      navigate('/owner/forgot-password');
      break;
    }

    case 'go-owner-login': {
      ui.ownerLoginError = '';
      navigate('/owner');
      break;
    }

    case 'owner-filter-status': {
      ui.orderStatusFilter = target.dataset.status;
      render();
      break;
    }

    case 'toggle-revenue-history': {
      ui.revenueHistoryOpen = !ui.revenueHistoryOpen;
      render();
      break;
    }

    case 'set-revenue-scope': {
      ui.revenueHistoryScope = target.dataset.scope === 'all' ? 'all' : 'previous';
      ui.revenueHistoryDate = '';
      render();
      break;
    }

    case 'clear-revenue-date': {
      ui.revenueHistoryDate = '';
      render();
      break;
    }

    case 'inspect-revenue-day': {
      const key = target.dataset.dateKey || '';
      ui.selectedHistoryDateKey = ui.selectedHistoryDateKey === key ? '' : key;
      render();
      break;
    }

    case 'set-khari-override': {
      const mode = target.dataset.mode;
      updateSettingsOnServer({ khariOverride: mode })
        .then((saved) => {
          ui.settings = saved;
          broadcastDataUpdate();
          showToast('Saved Khari Patice availability to Supabase');
          render();
        })
        .catch((err) => {
          showToast(err.message || 'Could not update Khari Patice availability');
        });
      break;
    }

    case 'toggle-sold-out': {
      const itemId = target.dataset.itemId;
      const current = ui.menuItems.find((m) => m.id === itemId);
      const isCurrentlySoldOut = current
        ? Boolean(current.soldOut)
        : target.dataset.soldOut === '1';
      const nextSoldOut = !isCurrentlySoldOut;
      ui.menuBusyId = itemId;
      render();
      updateMenuItemOnServer(itemId, { soldOut: Boolean(nextSoldOut) })
        .then((updatedItem) => {
          ui.menuItems = ui.menuItems.map((m) => (m.id === itemId ? updatedItem : m));
          ui.menuBusyId = null;
          broadcastDataUpdate();
          showToast(
            `${updatedItem.name} marked ${updatedItem.soldOut ? 'Sold Out' : 'In Stock'}`
          );
          render();
        })
        .catch((err) => {
          ui.menuBusyId = null;
          showToast(err.message || 'Failed to update stock status');
          render();
        });
      break;
    }

    case 'mark-all-in-stock': {
      updateBulkStockOnServer({ soldOut: false })
        .then((res) => {
          ui.menuItems = res.items;
          broadcastDataUpdate();
          showToast('All menu items marked In Stock');
          render();
        })
        .catch((err) => {
          showToast(err.message || 'Failed to update bulk stock status');
        });
      break;
    }

    case 'toggle-add-menu-form': {
      ui.addMenuOpen = !ui.addMenuOpen;
      ui.addMenuError = '';
      render();
      break;
    }

    case 'start-edit-menu-item': {
      const itemId = target.dataset.itemId;
      const item = ui.menuItems.find((m) => m.id === itemId);
      if (!item) break;
      ui.editingMenuId = itemId;
      ui.editMenuForm = {
        name: item.name,
        category: item.category,
        price: item.price,
        description: item.description || '',
        tag: item.tag || '',
        supportsExtraCheese: Boolean(item.supportsExtraCheese),
      };
      render();
      document.getElementById(`edit-price-${itemId}`)?.focus();
      break;
    }

    case 'cancel-edit-menu-item': {
      ui.editingMenuId = null;
      ui.editMenuForm = {};
      render();
      break;
    }

    case 'start-edit-social': {
      const key = target.dataset.socialKey;
      if (key !== 'googleReviewUrl' && key !== 'instagramUrl') break;
      ui.editingSocialKey = key;
      ui.socialDraftValue = ui.settings?.[key] || '';
      render();
      document.getElementById(`social-edit-${key}`)?.focus();
      break;
    }

    case 'cancel-edit-social': {
      ui.editingSocialKey = null;
      ui.socialDraftValue = '';
      render();
      break;
    }

    case 'delete-menu-item': {
      const itemId = target.dataset.itemId;
      const item = ui.menuItems.find((m) => m.id === itemId);
      ui.menuBusyId = itemId;
      render();
      deleteMenuItemOnServer(itemId)
        .then(() => {
          ui.menuItems = ui.menuItems.filter((m) => m.id !== itemId);
          ui.menuBusyId = null;
          broadcastDataUpdate();
          showToast(`Removed ${item?.name || 'item'} from menu`);
          render();
        })
        .catch((err) => {
          ui.menuBusyId = null;
          showToast(err.message || 'Could not delete item');
          render();
        });
      break;
    }

    case 'toggle-order-payment': {
      const orderId = target.dataset.orderId;
      const existing = ui.orders.find((o) => o.id === orderId);
      if (!existing) break;
      const nextPaymentStatus = existing.paymentStatus === 'Paid' ? 'Pending' : 'Paid';
      updateOrderOnServer(orderId, { paymentStatus: nextPaymentStatus })
        .then((updated) => {
          ui.orders = ui.orders.map((o) => (o.id === orderId ? updated : o));
          showToast(`${orderId} marked ${updated.paymentStatus}`);
          render();
        })
        .catch((err) => {
          showToast(err.message || 'Could not update payment status');
        });
      break;
    }

    case 'view-order-in-tracker': {
      const orderId = target.dataset.orderId;
      ui.trackedOrderId = orderId;
      ui.lookupInput = orderId;
      ui.lookupError = '';
      navigate('/track');
      refreshTrackedOrder(orderId);
      break;
    }
  }
});

appRoot.addEventListener('change', (e) => {
  const target = e.target;
  const action = target.dataset.action;

  if (target.id === 'revenue-history-date-input') {
    ui.revenueHistoryDate = target.value;
    ui.selectedHistoryDateKey = target.value || '';
    render();
    return;
  }

  if (action === 'toggle-extra-cheese') {
    const itemId = target.dataset.itemId;
    ui.cheeseSelections[itemId] = target.checked;
    render();
    return;
  }

  if (action === 'owner-update-status') {
    const orderId = target.dataset.orderId;
    const nextStatus = target.value;
    updateOrderOnServer(orderId, { status: nextStatus })
      .then((updated) => {
        ui.orders = ui.orders.map((o) => (o.id === orderId ? updated : o));
        showToast(`${orderId} → ${updated.status}`);
        render();
      })
      .catch((err) => {
        showToast(err.message || 'Could not update order status');
        render();
      });
    return;
  }

  if (target.dataset.field) {
    ui.checkoutForm[target.dataset.field] = target.value;
    if (target.dataset.field === 'paymentMethod') {
      render();
    }
  }
});

appRoot.addEventListener('input', (e) => {
  const target = e.target;

  if (target.id === 'menu-search-input') {
    ui.searchQuery = target.value;
    render();
    return;
  }

  if (target.id === 'owner-stock-search') {
    ui.ownerStockSearch = target.value;
    const list = document.getElementById('owner-stock-list');
    if (list) {
      list.innerHTML = renderOwnerStockRows(
        [],
        ui.ownerStockSearch,
        {
          menuItems: ui.menuItems,
          editingMenuId: ui.editingMenuId,
          editMenuForm: ui.editMenuForm,
          menuBusyId: ui.menuBusyId,
        }
      );
    }
    return;
  }

  if (target.id === 'tracker-lookup-input') {
    ui.lookupInput = target.value;
    return;
  }

  if (target.dataset.action === 'cart-note') {
    store.updateCartNote(target.dataset.cartKey, target.value);
    return;
  }

  if (target.dataset.field) {
    ui.checkoutForm[target.dataset.field] = target.value;
    return;
  }

  if (target.dataset.loginField) {
    ui.ownerLoginForm[target.dataset.loginField] = target.value;
    return;
  }

  if (target.dataset.forgotField) {
    ui.forgotForm[target.dataset.forgotField] = target.value;
    return;
  }

  if (target.dataset.resetField) {
    ui.resetState[target.dataset.resetField] = target.value;
    return;
  }

  if (target.dataset.addMenuField) {
    const key = target.dataset.addMenuField;
    ui.addMenuForm[key] = target.type === 'checkbox' ? target.checked : target.value;
    return;
  }

  if (target.dataset.editMenuField) {
    const key = target.dataset.editMenuField;
    ui.editMenuForm[key] = target.type === 'checkbox' ? target.checked : target.value;
    return;
  }

  if (target.dataset.socialEditInput) {
    ui.socialDraftValue = target.value;
  }
});

function triggerUpiRedirect(upiUrl) {
  const link = document.createElement('a');
  link.href = upiUrl;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

async function submitFinalOrder(paymentDetails = {}) {
  const cart = store.getState().cart;
  const order = await placeOrderOnServer({
    customerName: ui.checkoutForm.customerName.trim(),
    customerPhone: ui.checkoutForm.customerPhone.trim(),
    orderMode: ui.checkoutForm.orderMode,
    tableNumber: ui.checkoutForm.tableNumber,
    applyParcelFee: ui.checkoutForm.applyParcelFee,
    parcelCount: ui.checkoutForm.parcelCount,
    paymentMethod: ui.checkoutForm.paymentMethod,
    items: cart.map((c) => ({
      itemId: c.itemId,
      qty: c.qty,
      extraCheese: Boolean(c.extraCheese),
      note: c.note || '',
    })),
    ...paymentDetails,
  });

  store.clearCart();
  store.rememberOrderId(order.id);
  ui.paymentBusy = false;
  ui.trackedOrderId = order.id;
  ui.trackedOrder = order;
  ui.lookupInput = order.id;
  ui.lookupError = '';
  ui.checkoutForm.tableNumber = '';
  showToast(`Order ${order.id} placed! Redirected to live tracker.`);
  navigate('/track');
}

appRoot.addEventListener('submit', async (e) => {
  e.preventDefault();
  const form = e.target;
  const action = form.dataset.action;

  if (action === 'submit-order') {
    if (!ui.checkoutForm.customerName.trim()) {
      showToast('Please enter your name to place the order');
      return;
    }
    if (
      ui.checkoutForm.orderMode === 'Dine-In' &&
      !ui.checkoutForm.tableNumber.trim()
    ) {
      showToast('Please select a Table (1–8) for Dine-In');
      return;
    }

    const cart = store.getState().cart;
    if (cart.length === 0) {
      showToast('Your order bag is empty');
      return;
    }

    const totals = computeCartTotals(cart, {
      orderMode: ui.checkoutForm.orderMode,
      applyParcelFee: ui.checkoutForm.applyParcelFee,
      parcelCount: ui.checkoutForm.parcelCount,
    });
    const selectedAppId = ui.checkoutForm.selectedUpiApp || 'gpay';
    const selectedAppMeta = getUpiAppOption(selectedAppId);
    const txNote = `TCH & CAFÉ Order - ${ui.checkoutForm.customerName.trim()}`;
    const appLinks = buildUpiAppLinks({
      amountInr: totals.total,
      transactionNote: txNote,
    });
    const selectedLink = appLinks.find((item) => item.id === selectedAppId) || appLinks[0];
    const upiUrl =
      selectedLink?.url ||
      buildUpiPaymentUrl({
        app: selectedAppId,
        amountInr: totals.total,
        transactionNote: txNote,
      });

    if (!ui.razorpayConfig?.configured) {
      // Do NOT submit order to /api/orders without verified payment confirmation
      triggerUpiRedirect(upiUrl);
      ui.upiPendingNotice = {
        total: totals.total,
        appId: selectedAppMeta.id,
        appLabel: selectedAppMeta.label,
        upiUrl,
        fallbackUrl: selectedLink?.fallbackUrl || '',
        appLinks,
      };
      showToast(
        `Opened ${selectedAppMeta.shortLabel} for ₹${totals.total.toFixed(2)}. Order will submit only after verified payment.`
      );
      render();
      return;
    }

    ui.paymentBusy = true;
    ui.upiPendingNotice = null;
    render();

    try {
      const orderRes = await createServerRazorpayOrder({
        items: cart.map((c) => ({
          itemId: c.itemId,
          qty: c.qty,
          extraCheese: Boolean(c.extraCheese),
          note: c.note || '',
        })),
        customerName: ui.checkoutForm.customerName.trim(),
        customerPhone: ui.checkoutForm.customerPhone.trim(),
        orderMode: ui.checkoutForm.orderMode,
        tableNumber: ui.checkoutForm.tableNumber,
        applyParcelFee: ui.checkoutForm.applyParcelFee,
        parcelCount: ui.checkoutForm.parcelCount,
      });

      const verified = await openLiveRazorpayCheckout({
        keyId: orderRes.keyId,
        order: orderRes.order,
        customerName: ui.checkoutForm.customerName.trim(),
        customerPhone: ui.checkoutForm.customerPhone.trim(),
        paymentMethod: 'UPI',
        preferredUpiApp: selectedAppId,
      });

      await submitFinalOrder({
        razorpayOrderId: verified.razorpayOrderId,
        razorpayPaymentId: verified.razorpayPaymentId,
        razorpaySignature: verified.razorpaySignature,
      });
    } catch (err) {
      ui.paymentBusy = false;
      showToast(err.message || 'Payment not verified — order was not submitted');
      render();
    }
    return;
  }

  if (action === 'lookup-order') {
    await refreshTrackedOrder(ui.lookupInput);
    return;
  }

  if (action === 'owner-login') {
    ui.ownerLoginError = '';
    ui.ownerLoginBusy = true;
    render();
    try {
      const res = await loginWithServer({
        email: ui.ownerLoginForm.email,
        password: ui.ownerLoginForm.password,
      });
      ui.auth = { checked: true, authenticated: true, user: res.user };
      ui.ownerLoginBusy = false;
      ui.ownerLoginForm.password = '';
      showToast('Welcome back! Signed in to Owner Dashboard.');
      await refreshOwnerOrders();
      navigate('/owner/dashboard', { replace: true });
    } catch (err) {
      ui.ownerLoginBusy = false;
      ui.ownerLoginError = err.message || 'Invalid email or password.';
      render();
    }
    return;
  }

  if (action === 'owner-forgot-password') {
    ui.forgotError = '';
    ui.forgotBusy = true;
    render();
    try {
      const res = await requestPasswordReset(ui.forgotForm.identifier);
      ui.forgotBusy = false;
      ui.forgotResult = res;
      render();
    } catch (err) {
      ui.forgotBusy = false;
      ui.forgotError = err.message || 'Failed to send password reset link.';
      render();
    }
    return;
  }

  if (action === 'owner-reset-password') {
    const { accessToken, tokenHash, newPassword, confirmPassword } = ui.resetState;
    if (newPassword.length < 6) {
      ui.resetState.submitError = 'Password must be at least 6 characters.';
      render();
      return;
    }
    if (newPassword !== confirmPassword) {
      ui.resetState.submitError = 'Passwords do not match.';
      render();
      return;
    }

    ui.resetState.submitError = '';
    ui.resetState.submitting = true;
    render();
    try {
      await submitPasswordReset({ accessToken, tokenHash, newPassword });
      ui.auth = { checked: true, authenticated: false, user: null };
      ui.ownerLoginForm.password = '';
      lastValidatedResetKey = null;
      showToast('Password updated! Please sign in with your new password.');
      navigate('/owner', { replace: true });
    } catch (err) {
      ui.resetState.submitting = false;
      ui.resetState.submitError = err.message || 'Password reset failed.';
      render();
    }
    return;
  }

  if (action === 'add-menu-item') {
    ui.addMenuError = '';
    ui.addMenuBusy = true;
    render();
    try {
      const created = await createMenuItemOnServer({
        name: ui.addMenuForm.name,
        category: ui.addMenuForm.category || 'Cold Coffee',
        price: Number(ui.addMenuForm.price),
        description: ui.addMenuForm.description,
        tag: ui.addMenuForm.tag,
        supportsExtraCheese: Boolean(ui.addMenuForm.supportsExtraCheese),
      });
      ui.menuItems = [...ui.menuItems, created];
      ui.addMenuBusy = false;
      ui.addMenuOpen = false;
      ui.addMenuForm = {
        name: '',
        category: 'Cold Coffee',
        price: '',
        description: '',
        tag: '',
        supportsExtraCheese: false,
      };
      broadcastDataUpdate();
      showToast(`Added ${created.name} (${formatINR(created.price)}) to Supabase`);
      render();
    } catch (err) {
      ui.addMenuBusy = false;
      ui.addMenuError = err.message || 'Could not add menu item.';
      render();
    }
    return;
  }

  if (action === 'submit-edit-menu-item') {
    const itemId = form.dataset.itemId;
    ui.menuBusyId = itemId;
    render();
    try {
      const updated = await updateMenuItemOnServer(itemId, {
        name: ui.editMenuForm.name,
        category: ui.editMenuForm.category,
        price: Number(ui.editMenuForm.price),
        description: ui.editMenuForm.description,
        tag: ui.editMenuForm.tag,
        supportsExtraCheese: Boolean(ui.editMenuForm.supportsExtraCheese),
      });
      ui.menuItems = ui.menuItems.map((m) => (m.id === itemId ? updated : m));
      ui.editingMenuId = null;
      ui.editMenuForm = {};
      ui.menuBusyId = null;
      broadcastDataUpdate();
      showToast(`Saved changes to ${updated.name} (${formatINR(updated.price)})`);
      render();
    } catch (err) {
      ui.menuBusyId = null;
      showToast(err.message || 'Could not save item changes');
      render();
    }
    return;
  }

  if (action === 'submit-edit-social') {
    const key = form.dataset.socialKey;
    if (key !== 'googleReviewUrl' && key !== 'instagramUrl') return;
    const rawVal = ui.socialDraftValue.trim();
    let isValidHttp = false;
    try {
      const parsed = new URL(rawVal);
      isValidHttp = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      isValidHttp = false;
    }
    if (!isValidHttp) {
      showToast('Please enter a valid https:// or http:// URL');
      return;
    }

    try {
      const saved = await updateSettingsOnServer({ [key]: rawVal });
      ui.settings = saved;
      ui.editingSocialKey = null;
      ui.socialDraftValue = '';
      broadcastDataUpdate();
      showToast(
        key === 'googleReviewUrl'
          ? 'Saved Google Review link to Supabase'
          : 'Saved Instagram Page URL to Supabase'
      );
      render();
    } catch (err) {
      showToast(err.message || 'Could not save social link');
    }
  }
});

const syncChannel =
  typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('tch_live_sync') : null;

function broadcastDataUpdate() {
  if (syncChannel) {
    syncChannel.postMessage({ type: 'data-updated', at: Date.now() });
  }
}

if (syncChannel) {
  syncChannel.onmessage = () => {
    refreshLiveData();
  };
}

// Refresh live menu/settings/orders when switching back to tab
window.addEventListener('focus', () => {
  refreshLiveData();
  if (ui.activeView === 'tracker' && ui.trackedOrderId) {
    refreshTrackedOrder(ui.trackedOrderId, { silent: true });
  }
});

// Background live polling while viewing Order Tracker or Owner Dashboard
setInterval(() => {
  if (document.visibilityState !== 'visible') return;
  if (ui.activeView === 'tracker' && ui.trackedOrderId) {
    refreshTrackedOrder(ui.trackedOrderId, { silent: true });
  } else if (ui.activeView === 'owner-dashboard' && ui.auth.authenticated) {
    refreshOwnerOrders();
  }
}, 12000);

// Browser Back / Forward navigation support
window.addEventListener('popstate', () => {
  ui.activeView = syncRoute({ replace: true });
  ui.cartOpen = false;
  if (ui.activeView === 'owner-dashboard' && ui.auth.authenticated) {
    refreshOwnerOrders();
  } else if (ui.activeView === 'tracker' && ui.trackedOrderId) {
    refreshTrackedOrder(ui.trackedOrderId, { silent: true });
  }
  render();
});

// Live re-render when cart/recentOrderIds change in another tab
store.subscribe(() => {
  ui.activeView = syncRoute({ replace: true });
  render();
});

// Initial async bootstrap: verify Supabase Auth session & load live Supabase data
async function bootstrapApp() {
  const [sessionRes, cfgRes, menuRes, settingsRes] = await Promise.allSettled([
    fetchAuthSession(),
    fetchRazorpayConfig(),
    fetchMenuItems(),
    fetchSettingsFromServer(),
  ]);

  if (sessionRes.status === 'fulfilled') {
    ui.auth = {
      checked: true,
      authenticated: Boolean(sessionRes.value.authenticated),
      user: sessionRes.value.user || null,
    };
  } else {
    ui.auth = { checked: true, authenticated: false, user: null };
  }

  if (cfgRes.status === 'fulfilled') {
    ui.razorpayConfig = cfgRes.value;
  }

  if (menuRes.status === 'fulfilled' && settingsRes.status === 'fulfilled') {
    ui.menuItems = menuRes.value;
    ui.settings = settingsRes.value;
    ui.dbError = '';
  } else {
    const errReason =
      (menuRes.status === 'rejected' && menuRes.reason?.message) ||
      (settingsRes.status === 'rejected' && settingsRes.reason?.message) ||
      'Unable to reach the live Supabase database.';
    ui.dbError = errReason;
  }

  ui.activeView = syncRoute({ replace: true });

  if (ui.auth.authenticated && ui.activeView === 'owner-dashboard') {
    try {
      ui.orders = await fetchOrdersForOwner();
    } catch (err) {
      ui.dbError = err.message || ui.dbError;
    }
  } else if (ui.activeView === 'tracker' && ui.trackedOrderId) {
    await refreshTrackedOrder(ui.trackedOrderId, { silent: true });
  }

  render();
}

bootstrapApp();
