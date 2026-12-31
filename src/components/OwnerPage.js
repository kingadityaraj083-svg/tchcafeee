import {
  CATEGORIES,
  ORDER_STATUSES,
  getKhariAvailability,
} from '../data/menu.js';
import { DEFAULT_SOCIAL_LINKS } from '../store/storage.js';
import {
  computeDailyRevenueSummary,
  escapeHtml,
  formatDateTime,
  formatINR,
  isToday,
} from '../utils/format.js';
import { icons } from '../utils/icons.js';

export function renderOwnerPage({
  orders = [],
  menuItems = [],
  settings = { khariOverride: 'auto', ...DEFAULT_SOCIAL_LINKS },
  dbError = '',
  activeView,
  auth,
  ownerLoginForm,
  ownerLoginError,
  ownerLoginBusy = false,
  forgotForm,
  forgotResult,
  forgotError,
  forgotBusy = false,
  resetState,
  orderStatusFilter,
  ownerStockSearch,
  revenueHistoryOpen = false,
  revenueHistoryScope = 'previous', // 'previous' | 'all'
  revenueHistoryDate = '',
  selectedHistoryDateKey = '',
  addMenuOpen = false,
  addMenuForm = {},
  addMenuBusy = false,
  addMenuError = '',
  editingMenuId = null,
  editMenuForm = {},
  menuBusyId = null,
  editingSocialKey = null,
  socialDraftValue = '',
  razorpayConfig,
}) {
  if (activeView === 'owner-forgot') {
    return renderOwnerForgotPassword({ forgotForm, forgotResult, forgotError, forgotBusy });
  }

  if (activeView === 'owner-reset') {
    return renderOwnerResetPassword({ resetState });
  }

  if (!auth?.authenticated) {
    return renderOwnerLogin({ ownerLoginForm, ownerLoginError, ownerLoginBusy, dbError });
  }

  if (dbError) {
    return `
      <section class="page-header-card" role="alert" style="border-color: rgba(162,50,37,0.35);">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px;">
          <div>
            <h1 class="page-title" style="color: var(--crimson);">Database Connection Unavailable</h1>
            <p style="margin:4px 0 0; color: var(--chocolate); font-size:0.95rem;">
              ${escapeHtml(dbError)}
            </p>
          </div>
          <button type="button" class="btn btn-primary" data-action="retry-db-sync">
            Retry Connection
          </button>
        </div>
      </section>
    `;
  }

  const revenueSummary = computeDailyRevenueSummary(orders);
  const ordersToday = orders.filter((o) => isToday(o.createdAt));
  const revenueToday = revenueSummary.today.totalRevenue;
  const activeOrders = orders.filter((o) => o.status !== 'Completed');
  const completedOrders = orders.filter((o) => o.status === 'Completed');

  const filteredOrders =
    orderStatusFilter === 'All'
      ? orders
      : orders.filter((o) => o.status === orderStatusFilter);

  const khariInfo = getKhariAvailability(settings.khariOverride);

  return `
    <section class="page-header-card" style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:14px;">
      <div>
        <h1 class="page-title">Owner Dashboard • TCH &amp; CAFÉ</h1>
        <p style="margin:0; color: var(--cocoa-muted); font-size:0.92rem;">
          Signed in as <strong>${escapeHtml(auth.user?.email || 'Owner')}</strong> • Manage live orders, kitchen statuses, stock, and Khari Patice availability.
        </p>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <a href="#owner-menu-management" class="btn btn-primary btn-sm" style="text-decoration:none;">
          Manage Menu &amp; Prices &darr;
        </a>
        <button class="btn btn-espresso btn-sm" data-action="switch-role" data-role="customer">
          Preview Customer View
        </button>
      </div>
    </section>

    <section class="stats-grid" aria-label="Café Summary Metrics">
      <div class="stat-card">
        <div class="stat-label">Orders Today</div>
        <div class="stat-value">${ordersToday.length}</div>
      </div>
      <div class="stat-card stat-card-revenue">
        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px;">
          <div class="stat-label">Today's Revenue</div>
          <button
            type="button"
            class="btn btn-outline btn-sm"
            style="padding:4px 10px; font-size:0.75rem;"
            data-action="toggle-revenue-history"
            aria-expanded="${revenueHistoryOpen ? 'true' : 'false'}"
          >
            ${revenueHistoryOpen ? 'Hide History' : 'View History'}
          </button>
        </div>
        <div class="stat-value" style="color: var(--terracotta-dark);">${formatINR(revenueToday)}</div>
        <div style="font-size:0.76rem; color: var(--cocoa-muted); margin-top:4px;">
          Today only • Paid ${formatINR(revenueSummary.today.paidRevenue)}
          ${
            revenueSummary.today.pendingRevenue > 0
              ? ` • Pending ${formatINR(revenueSummary.today.pendingRevenue)}`
              : ''
          }
        </div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Active Orders</div>
        <div class="stat-value" style="color: var(--amber);">${activeOrders.length}</div>
      </div>
      <div class="stat-card">
        <div class="stat-label">Completed Orders</div>
        <div class="stat-value" style="color: var(--sage);">${completedOrders.length}</div>
      </div>
    </section>

    ${
      revenueHistoryOpen
        ? renderRevenueHistorySection({
            revenueSummary,
            revenueHistoryScope,
            revenueHistoryDate,
            selectedHistoryDateKey,
          })
        : ''
    }

    <div class="owner-split">
      <section class="owner-section-card" aria-label="Order Queue">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px;">
          <h2 style="font-family: var(--font-display); margin:0; font-size:1.35rem;">Order Queue</h2>
          <span style="font-size:0.82rem; font-weight:700; color: var(--cocoa-muted);">
            Showing ${filteredOrders.length} of ${orders.length} orders
          </span>
        </div>

        <div class="category-tabs" style="margin-top:12px;">
          ${['All', ...ORDER_STATUSES].map(
            (filter) => `
              <button
                class="category-tab ${orderStatusFilter === filter ? 'active' : ''}"
                data-action="owner-filter-status"
                data-status="${escapeHtml(filter)}"
              >
                ${escapeHtml(filter)}
              </button>
            `
          ).join('')}
        </div>

        <div class="order-queue-list">
          ${
            orders.length === 0
              ? `
                <div class="empty-state">
                  <h3 style="margin:0 0 6px; font-family: var(--font-display); font-size:1.12rem;">No orders yet</h3>
                  <p style="margin:0;">New customer orders will appear here live as they are placed.</p>
                </div>
              `
              : filteredOrders.length === 0
              ? `
                <div class="empty-state">
                  <p style="margin:0;">No orders in "${escapeHtml(orderStatusFilter)}" right now.</p>
                </div>
              `
              : filteredOrders.map((order) => renderOwnerOrderCard(order)).join('')
          }
        </div>
      </section>

      <aside style="display:flex; flex-direction:column; gap:20px;">
        <section class="owner-section-card" aria-label="Razorpay Gateway Status">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <h2 style="font-family: var(--font-display); margin:0; font-size:1.25rem;">
              Razorpay Gateway
            </h2>
            <span class="day-pill ${razorpayConfig?.configured ? 'is-available' : 'is-unavailable-grey'}">
              ${razorpayConfig?.configured ? 'Live' : 'Unavailable'}
            </span>
          </div>
          <p style="margin:8px 0 0; font-size:0.84rem; color: var(--cocoa-muted);">
            ${
              razorpayConfig?.configured
                ? 'Online payments via UPI, cards, and netbanking are active.'
                : 'Online payments are currently disabled. Customers can pay at the counter.'
            }
          </p>
        </section>

        <section class="owner-section-card" aria-label="Khari Patice Availability Control">
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px;">
            <h2 style="font-family: var(--font-display); margin:0; font-size:1.25rem;">
              Khari Patice Availability
            </h2>
            <span class="day-pill ${khariInfo.available ? 'is-available' : 'is-unavailable'}">
              ${khariInfo.available ? 'Available' : 'Unavailable'}
            </span>
          </div>
          <p style="margin:8px 0 12px; font-size:0.86rem; color: var(--cocoa-muted);">
            ${escapeHtml(khariInfo.reason)}
          </p>

          <div style="display:grid; gap:8px;">
            <button
              class="btn ${settings.khariOverride === 'auto' ? 'btn-espresso' : 'btn-outline'} btn-sm"
              data-action="set-khari-override"
              data-mode="auto"
            >
              Auto Schedule (Thu &amp; Sun Only)
            </button>
            <button
              class="btn ${settings.khariOverride === 'force_on' ? 'btn-primary' : 'btn-outline'} btn-sm"
              data-action="set-khari-override"
              data-mode="force_on"
            >
              Override: Make Available Today
            </button>
            <button
              class="btn ${settings.khariOverride === 'force_off' ? 'btn-espresso' : 'btn-outline'} btn-sm"
              data-action="set-khari-override"
              data-mode="force_off"
            >
              Pause Khari Patice Today
            </button>
          </div>
        </section>

        <section class="owner-section-card" aria-label="Google Review and Instagram Links">
          <h2 style="font-family: var(--font-display); margin:0 0 6px; font-size:1.25rem;">
            Google Review &amp; Instagram
          </h2>
          <p style="margin:0 0 12px; font-size:0.83rem; color: var(--cocoa-muted);">
            Links are read-only by default. Click <strong>Edit</strong> on a card to update and save it safely.
          </p>
          <div style="display:flex; flex-direction:column; gap:12px;">
            ${renderSocialLinkCard({
              key: 'googleReviewUrl',
              label: 'Google Review Link',
              placeholder: 'https://www.google.com/maps/place/...',
              currentValue: settings.googleReviewUrl || '',
              isEditing: editingSocialKey === 'googleReviewUrl',
              draftValue: socialDraftValue,
            })}
            ${renderSocialLinkCard({
              key: 'instagramUrl',
              label: 'Instagram Page URL',
              placeholder: 'https://www.instagram.com/...',
              currentValue: settings.instagramUrl || '',
              isEditing: editingSocialKey === 'instagramUrl',
              draftValue: socialDraftValue,
            })}
          </div>
        </section>
      </aside>
    </div>

    ${renderMenuManagementSection({
      menuItems,
      ownerStockSearch,
      addMenuOpen,
      addMenuForm,
      addMenuBusy,
      addMenuError,
      editingMenuId,
      editMenuForm,
      menuBusyId,
    })}
  `;
}

function renderSocialLinkCard({
  key,
  label,
  placeholder,
  currentValue,
  isEditing,
  draftValue,
}) {
  if (isEditing) {
    return `
      <form class="menu-manage-card editing" data-action="submit-edit-social" data-social-key="${escapeHtml(key)}">
        <label class="form-label" for="social-edit-${escapeHtml(key)}" style="margin-bottom:2px; color: var(--terracotta-dark);">
          Editing: ${escapeHtml(label)}
        </label>
        <input
          id="social-edit-${escapeHtml(key)}"
          type="url"
          class="form-input"
          required
          placeholder="${escapeHtml(placeholder)}"
          value="${escapeHtml(draftValue)}"
          data-social-edit-input="${escapeHtml(key)}"
        />
        <div class="menu-manage-actions" style="justify-content:flex-end;">
          <button type="button" class="btn btn-outline btn-sm" data-action="cancel-edit-social">
            Cancel
          </button>
          <button type="submit" class="btn btn-primary btn-sm">
            Save
          </button>
        </div>
      </form>
    `;
  }

  return `
    <div class="menu-manage-card">
      <div>
        <div style="font-weight:700; font-size:0.9rem; color: var(--espresso); margin-bottom:6px;">
          ${escapeHtml(label)}
        </div>
        <input
          id="social-readonly-${escapeHtml(key)}"
          type="url"
          class="form-input is-readonly-url"
          value="${escapeHtml(currentValue)}"
          readonly
          tabindex="-1"
          aria-label="Read-only ${escapeHtml(label)}"
        />
      </div>

      <div class="menu-manage-actions" style="justify-content:space-between;">
        <a
          href="${escapeHtml(currentValue)}"
          target="_blank"
          rel="noopener noreferrer"
          style="font-size:0.78rem; font-weight:700; color: var(--terracotta-dark); text-decoration:none; display:inline-flex; align-items:center; gap:4px;"
        >
          <span>Open Link</span>
          <span class="icon" style="width:13px; height:13px;">${icons.externalLink}</span>
        </a>

        <button
          type="button"
          class="btn btn-outline btn-sm"
          style="padding:5px 12px; font-size:0.78rem;"
          data-action="start-edit-social"
          data-social-key="${escapeHtml(key)}"
        >
          Edit
        </button>
      </div>
    </div>
  `;
}

function getAllCategoriesForSelect(menuItems) {
  const base = CATEGORIES.filter((c) => c !== 'All');
  const set = new Set(base);
  for (const m of menuItems) {
    if (m.category) set.add(m.category);
  }
  return Array.from(set);
}

function renderMenuManagementSection({
  menuItems,
  ownerStockSearch,
  addMenuOpen,
  addMenuForm,
  addMenuBusy,
  addMenuError,
  editingMenuId,
  editMenuForm,
  menuBusyId,
}) {
  const categories = getAllCategoriesForSelect(menuItems);
  const soldOutCount = menuItems.filter((m) => Boolean(m.soldOut)).length;

  return `
    <section id="owner-menu-management" class="owner-section-card" style="margin-top:22px;" aria-label="Menu Management">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-bottom:14px;">
        <div>
          <h2 style="font-family: var(--font-display); margin:0; font-size:1.45rem;">
            Menu Management
          </h2>
          <p style="margin:3px 0 0; font-size:0.86rem; color: var(--cocoa-muted);">
            Add new menu items, edit prices, or toggle stock availability directly in the database.
          </p>
        </div>

        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <span class="menu-count-pill">
            ${menuItems.length} items • ${soldOutCount} Sold Out
          </span>
          ${
            soldOutCount > 0
              ? `
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  data-action="mark-all-in-stock"
                >
                  Mark All In Stock
                </button>
              `
              : ''
          }
          <button
            type="button"
            class="btn btn-primary btn-sm"
            data-action="toggle-add-menu-form"
          >
            <span class="icon">${addMenuOpen ? icons.close : icons.plus}</span>
            <span>${addMenuOpen ? 'Close Add Form' : 'Add New Menu Item'}</span>
          </button>
        </div>
      </div>

      ${
        addMenuOpen
          ? `
            <form data-action="add-menu-item" class="menu-add-panel">
              <div style="font-family: var(--font-display); font-weight:700; font-size:1.12rem; margin-bottom:10px;">
                Add New Menu Item
              </div>
              <div class="menu-form-grid">
                <div>
                  <label class="form-label" for="add-item-name">Item Name *</label>
                  <input
                    id="add-item-name"
                    type="text"
                    class="form-input"
                    required
                    placeholder="e.g. Hazelnut Cold Coffee"
                    value="${escapeHtml(addMenuForm.name || '')}"
                    data-add-menu-field="name"
                  />
                </div>
                <div>
                  <label class="form-label" for="add-item-category">Category *</label>
                  <select
                    id="add-item-category"
                    class="form-select"
                    data-add-menu-field="category"
                  >
                    ${categories
                      .map(
                        (cat) =>
                          `<option value="${escapeHtml(cat)}" ${
                            (addMenuForm.category || 'Cold Coffee') === cat ? 'selected' : ''
                          }>${escapeHtml(cat)}</option>`
                      )
                      .join('')}
                  </select>
                </div>
                <div>
                  <label class="form-label" for="add-item-price">Price (₹) *</label>
                  <input
                    id="add-item-price"
                    type="number"
                    min="1"
                    step="1"
                    class="form-input"
                    required
                    placeholder="75"
                    value="${escapeHtml(addMenuForm.price || '')}"
                    data-add-menu-field="price"
                  />
                </div>
                <div>
                  <label class="form-label" for="add-item-tag">Badge / Tag (optional)</label>
                  <input
                    id="add-item-tag"
                    type="text"
                    class="form-input"
                    placeholder="e.g. New, Bestseller"
                    value="${escapeHtml(addMenuForm.tag || '')}"
                    data-add-menu-field="tag"
                  />
                </div>
              </div>

              <div style="margin-top:10px;">
                <label class="form-label" for="add-item-desc">Description (optional)</label>
                <input
                  id="add-item-desc"
                  type="text"
                  class="form-input"
                  placeholder="Short description shown on the customer menu card"
                  value="${escapeHtml(addMenuForm.description || '')}"
                  data-add-menu-field="description"
                />
              </div>

              <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:12px; margin-top:12px;">
                <label style="display:inline-flex; align-items:center; gap:8px; font-size:0.85rem; font-weight:600; cursor:pointer;">
                  <input
                    type="checkbox"
                    data-add-menu-field="supportsExtraCheese"
                    ${addMenuForm.supportsExtraCheese ? 'checked' : ''}
                    style="accent-color: var(--terracotta); width:16px; height:16px;"
                  />
                  <span>Allow Extra Cheese Add-on (+₹10)</span>
                </label>

                <button type="submit" class="btn btn-primary btn-sm" ${addMenuBusy ? 'disabled' : ''}>
                  ${addMenuBusy ? 'Saving to Database...' : 'Save New Menu Item'}
                </button>
              </div>

              ${
                addMenuError
                  ? `<div style="margin-top:8px; color: var(--crimson); font-weight:700; font-size:0.85rem;">${escapeHtml(addMenuError)}</div>`
                  : ''
              }
            </form>
          `
          : ''
      }

      <div class="search-input-wrap" style="margin-bottom:14px;">
        <span class="icon">${icons.search}</span>
        <input
          id="owner-stock-search"
          type="search"
          class="search-input"
          placeholder="Search menu items to edit price, details, or stock..."
          value="${escapeHtml(ownerStockSearch)}"
        />
      </div>

      <div id="owner-stock-list" class="menu-manage-grid">
        ${renderOwnerStockRows([], ownerStockSearch, {
          menuItems,
          editingMenuId,
          editMenuForm,
          menuBusyId,
        })}
      </div>
    </section>
  `;
}

export function renderOwnerStockRows(
  _legacySoldOutIds = [],
  searchQuery = '',
  {
    menuItems = [],
    editingMenuId = null,
    editMenuForm = {},
    menuBusyId = null,
  } = {}
) {
  const q = searchQuery.trim().toLowerCase();
  const items = menuItems.filter(
    (m) => !q || m.name.toLowerCase().includes(q) || m.category.toLowerCase().includes(q)
  );

  if (items.length === 0) {
    return `<div style="padding:18px; text-align:center; color: var(--cocoa-muted); font-size:0.9rem; grid-column: 1 / -1;">No matching menu items.</div>`;
  }

  const categories = getAllCategoriesForSelect(menuItems);

  return items
    .map((item) => {
      const isSoldOut = Boolean(item.soldOut);
      const isEditing = editingMenuId === item.id;
      const isBusy = menuBusyId === item.id;

      if (isEditing) {
        return `
          <form class="menu-manage-card editing" data-action="submit-edit-menu-item" data-item-id="${escapeHtml(item.id)}">
            <div style="font-weight:800; font-size:0.92rem; color: var(--terracotta-dark);">
              Editing: ${escapeHtml(item.name)}
            </div>
            <div style="display:grid; gap:8px;">
              <div>
                <label class="form-label" style="margin-bottom:3px;">Name</label>
                <input
                  type="text"
                  class="form-input"
                  required
                  value="${escapeHtml(editMenuForm.name ?? item.name)}"
                  data-edit-menu-field="name"
                />
              </div>
              <div style="display:grid; grid-template-columns:1.4fr 1fr; gap:8px;">
                <div>
                  <label class="form-label" style="margin-bottom:3px;">Category</label>
                  <select class="form-select" data-edit-menu-field="category">
                    ${categories
                      .map(
                        (cat) =>
                          `<option value="${escapeHtml(cat)}" ${
                            (editMenuForm.category ?? item.category) === cat ? 'selected' : ''
                          }>${escapeHtml(cat)}</option>`
                      )
                      .join('')}
                  </select>
                </div>
                <div>
                  <label class="form-label" for="edit-price-${escapeHtml(item.id)}" style="margin-bottom:3px;">Price (₹)</label>
                  <input
                    id="edit-price-${escapeHtml(item.id)}"
                    type="number"
                    min="1"
                    step="1"
                    class="form-input"
                    required
                    value="${escapeHtml(editMenuForm.price ?? item.price)}"
                    data-edit-menu-field="price"
                  />
                </div>
              </div>
              <div>
                <label class="form-label" style="margin-bottom:3px;">Tag (optional)</label>
                <input
                  type="text"
                  class="form-input"
                  value="${escapeHtml(editMenuForm.tag ?? (item.tag || ''))}"
                  data-edit-menu-field="tag"
                />
              </div>
              <div>
                <label class="form-label" style="margin-bottom:3px;">Description</label>
                <input
                  type="text"
                  class="form-input"
                  value="${escapeHtml(editMenuForm.description ?? (item.description || ''))}"
                  data-edit-menu-field="description"
                />
              </div>
              <label style="display:inline-flex; align-items:center; gap:7px; font-size:0.82rem; font-weight:600; cursor:pointer;">
                <input
                  type="checkbox"
                  data-edit-menu-field="supportsExtraCheese"
                  ${(editMenuForm.supportsExtraCheese ?? item.supportsExtraCheese) ? 'checked' : ''}
                  style="accent-color: var(--terracotta); width:15px; height:15px;"
                />
                <span>Allow Extra Cheese (+₹10)</span>
              </label>
            </div>

            <div style="display:flex; gap:8px; justify-content:flex-end; margin-top:4px;">
              <button type="button" class="btn btn-outline btn-sm" data-action="cancel-edit-menu-item">
                Cancel
              </button>
              <button type="submit" class="btn btn-primary btn-sm" ${isBusy ? 'disabled' : ''}>
                ${isBusy ? 'Saving...' : 'Save'}
              </button>
            </div>
          </form>
        `;
      }

      return `
        <div class="menu-manage-card">
          <div style="display:flex; justify-content:space-between; align-items:flex-start; gap:10px;">
            <div>
              <div style="font-weight:700; font-size:0.95rem; color: var(--espresso);">
                ${escapeHtml(item.name)}
              </div>
              <div style="font-size:0.78rem; color: var(--cocoa-muted); margin-top:2px;">
                ${escapeHtml(item.category)}
                ${item.tag ? ` • <strong>${escapeHtml(item.tag)}</strong>` : ''}
                ${item.supportsExtraCheese ? ` • +Extra Cheese` : ''}
              </div>
            </div>

            <button
              type="button"
              class="stock-toggle-btn ${isSoldOut ? 'sold-out' : 'in-stock'}"
              data-action="toggle-sold-out"
              data-item-id="${escapeHtml(item.id)}"
              data-sold-out="${isSoldOut ? '1' : '0'}"
              aria-pressed="${isSoldOut ? 'true' : 'false'}"
              ${isBusy ? 'disabled' : ''}
            >
              ${isSoldOut ? 'Sold Out' : 'In Stock'}
            </button>
          </div>

          <div class="menu-manage-actions">
            <div class="price-inline-group">
              <span style="font-weight:800; color: var(--terracotta-dark);">₹</span>
              <input
                id="price-input-${escapeHtml(item.id)}"
                type="number"
                class="price-inline-input is-readonly"
                value="${escapeHtml(item.price)}"
                readonly
                tabindex="-1"
                aria-label="Read-only price in INR for ${escapeHtml(item.name)}"
              />
            </div>

            <div style="display:flex; gap:6px; align-items:center;">
              <button
                type="button"
                class="btn btn-outline btn-sm"
                style="padding:5px 11px; font-size:0.78rem;"
                data-action="start-edit-menu-item"
                data-item-id="${escapeHtml(item.id)}"
              >
                Edit
              </button>
              ${
                item.isSeasonalKhari
                  ? ''
                  : `
                    <button
                      type="button"
                      class="icon-circle-btn"
                      style="width:30px; height:30px; color: var(--crimson);"
                      title="Delete ${escapeHtml(item.name)}"
                      data-action="delete-menu-item"
                      data-item-id="${escapeHtml(item.id)}"
                      ${isBusy ? 'disabled' : ''}
                    >
                      <span class="icon" style="width:14px; height:14px;">${icons.trash}</span>
                    </button>
                  `
              }
            </div>
          </div>
        </div>
      `;
    })
    .join('');
}

function renderOwnerOrderCard(order) {
  return `
    <article class="owner-order-card">
      <div class="owner-order-top">
        <div>
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <strong style="font-size:1.05rem;">${escapeHtml(order.id)}</strong>
            <span style="font-weight:700;">${escapeHtml(order.customerName)}</span>
            ${
              order.customerPhone
                ? `<span style="font-size:0.82rem; color: var(--cocoa-muted);">(${escapeHtml(order.customerPhone)})</span>`
                : ''
            }
          </div>
          <div style="font-size:0.81rem; color: var(--cocoa-muted); margin-top:3px;">
            ${escapeHtml(order.orderMode)}${order.tableNumber ? ` • Table ${escapeHtml(order.tableNumber)}` : ''}
            ${order.deliveryAddress ? ` • ${escapeHtml(order.deliveryAddress)}` : ''}
            • ${escapeHtml(formatDateTime(order.createdAt))}
          </div>
        </div>

        <div style="text-align:right;">
          <div style="font-weight:800; font-size:1.05rem; color: var(--terracotta-dark);">
            ${formatINR(order.total)}
          </div>
          <button
            type="button"
            class="tag-badge"
            style="border:none; margin-top:3px; background: ${order.paymentStatus === 'Paid' ? 'var(--sage-bg)' : 'var(--amber-bg)'}; color: ${order.paymentStatus === 'Paid' ? 'var(--sage)' : 'var(--amber)'};"
            data-action="toggle-order-payment"
            data-order-id="${escapeHtml(order.id)}"
            title="Click to toggle Paid / Pending"
          >
            ${escapeHtml(order.paymentMethod)} • ${escapeHtml(order.paymentStatus)}
          </button>
          ${
            order.razorpayPaymentId
              ? `<div style="font-size:0.74rem; color: var(--cocoa-muted); margin-top:3px;"><code>${escapeHtml(order.razorpayPaymentId)}</code></div>`
              : ''
          }
        </div>
      </div>

      <div style="background: var(--bg-card); border:1px solid var(--border-warm); border-radius: var(--radius-sm); padding:10px 12px; font-size:0.86rem;">
        ${order.items
          .map(
            (item) => `
              <div style="display:flex; justify-content:space-between; gap:8px; padding:3px 0;">
                <span>
                  <strong>${item.qty}×</strong> ${escapeHtml(item.name)}
                  ${item.extraCheese ? `<span style="color: var(--amber); font-weight:700;"> (+Extra Cheese ₹10)</span>` : ''}
                  ${item.note ? `<em style="color: var(--cocoa-muted);"> — "${escapeHtml(item.note)}"</em>` : ''}
                </span>
                <span>${formatINR(item.unitPrice * item.qty)}</span>
              </div>
            `
          )
          .join('')}
        ${
          order.parcelFee > 0
            ? `<div style="display:flex; justify-content:space-between; color: var(--terracotta-dark); font-weight:700; padding-top:4px; border-top:1px dashed var(--border-warm); margin-top:4px;">
                <span>Parcel Charge (${order.parcelCount || 1} × ₹10)</span>
                <span>${formatINR(order.parcelFee)}</span>
              </div>`
            : ''
        }
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; gap:10px; flex-wrap:wrap;">
        <button
          type="button"
          class="btn btn-outline btn-sm"
          data-action="view-order-in-tracker"
          data-order-id="${escapeHtml(order.id)}"
        >
          Open Customer Tracker
        </button>

        <div style="display:flex; align-items:center; gap:8px;">
          <label for="status-${escapeHtml(order.id)}" style="font-size:0.8rem; font-weight:700; color: var(--cocoa-muted);">
            Status:
          </label>
          <select
            id="status-${escapeHtml(order.id)}"
            class="form-select"
            style="width:auto; min-width:190px; padding:7px 10px; font-weight:700;"
            data-action="owner-update-status"
            data-order-id="${escapeHtml(order.id)}"
          >
            ${ORDER_STATUSES.map(
              (s) => `<option value="${escapeHtml(s)}" ${order.status === s ? 'selected' : ''}>${escapeHtml(s)}</option>`
            ).join('')}
          </select>
        </div>
      </div>
    </article>
  `;
}

function renderOwnerLogin({ ownerLoginForm, ownerLoginError, ownerLoginBusy, dbError }) {
  return `
    <section class="login-shell">
      <div style="display:flex; align-items:center; gap:10px; margin-bottom:16px;">
        <span class="brand-crest" style="width:40px; height:40px; font-size:0.82rem;">TCH</span>
        <div>
          <h1 style="font-family: var(--font-display); font-size:1.5rem; margin:0;">Owner Login</h1>
          <span style="font-size:0.82rem; color: var(--cocoa-muted);">TCH &amp; CAFÉ Management Portal</span>
        </div>
      </div>

      ${
        dbError
          ? `<div style="background: var(--crimson-bg); border:1px solid rgba(162,50,37,0.3); border-radius: var(--radius-sm); padding:10px 12px; color: var(--crimson); font-size:0.85rem; font-weight:600; margin-bottom:12px;">${escapeHtml(dbError)}</div>`
          : ''
      }

      <form data-action="owner-login" style="display:flex; flex-direction:column; gap:13px;">
        <div>
          <label class="form-label" for="owner-email">Owner Email</label>
          <input
            id="owner-email"
            type="email"
            class="form-input"
            required
            autocomplete="username"
            placeholder="Enter owner email"
            value="${escapeHtml(ownerLoginForm.email)}"
            data-login-field="email"
          />
        </div>

        <div>
          <label class="form-label" for="owner-password">Password</label>
          <input
            id="owner-password"
            type="password"
            class="form-input"
            required
            autocomplete="current-password"
            placeholder="Enter your password"
            value="${escapeHtml(ownerLoginForm.password)}"
            data-login-field="password"
          />
        </div>

        ${
          ownerLoginError
            ? `<div style="color: var(--crimson); font-size:0.86rem; font-weight:700;">${escapeHtml(ownerLoginError)}</div>`
            : ''
        }

        <button type="submit" class="btn btn-primary btn-full" style="margin-top:4px;" ${ownerLoginBusy ? 'disabled' : ''}>
          ${ownerLoginBusy ? 'Signing In...' : 'Sign In to Owner Dashboard'}
        </button>

        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:4px;">
          <button
            type="button"
            class="quick-dinein-link"
            data-action="go-owner-forgot"
          >
            Forgot password?
          </button>
        </div>
      </form>
    </section>
  `;
}

function renderOwnerForgotPassword({ forgotForm, forgotResult, forgotError, forgotBusy }) {
  return `
    <section class="login-shell">
      <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
        <span class="brand-crest" style="width:40px; height:40px; font-size:0.82rem;">TCH</span>
        <div>
          <h1 style="font-family: var(--font-display); font-size:1.45rem; margin:0;">Forgot Owner Password</h1>
          <span style="font-size:0.82rem; color: var(--cocoa-muted);">Receive a password reset link by email</span>
        </div>
      </div>

      <form data-action="owner-forgot-password" style="display:flex; flex-direction:column; gap:13px;">
        <div>
          <label class="form-label" for="forgot-identifier">Owner Email</label>
          <input
            id="forgot-identifier"
            type="email"
            class="form-input"
            required
            placeholder="Enter owner email"
            value="${escapeHtml(forgotForm.identifier)}"
            data-forgot-field="identifier"
          />
        </div>

        ${
          forgotError
            ? `<div style="color: var(--crimson); font-size:0.86rem; font-weight:700;">${escapeHtml(forgotError)}</div>`
            : ''
        }

        <button type="submit" class="btn btn-primary btn-full" ${forgotBusy ? 'disabled' : ''}>
          ${forgotBusy ? 'Sending Reset Link...' : 'Send Password Reset Link'}
        </button>
      </form>

      ${
        forgotResult
          ? `
            <div class="demo-creds-box" style="margin-top:16px; margin-bottom:0;">
              <div style="font-weight:700; color: var(--sage); margin-bottom:4px;">Check Your Email</div>
              <div style="font-size:0.84rem; color: var(--chocolate);">${escapeHtml(forgotResult.message)}</div>
            </div>
          `
          : ''
      }

      <div style="margin-top:14px;">
        <button type="button" class="quick-dinein-link" data-action="go-owner-login">
          &larr; Back to Owner Login
        </button>
      </div>
    </section>
  `;
}

function renderOwnerResetPassword({ resetState }) {
  return `
    <section class="login-shell">
      <div style="display:flex; align-items:center; gap:10px; margin-bottom:14px;">
        <span class="brand-crest" style="width:40px; height:40px; font-size:0.82rem;">TCH</span>
        <div>
          <h1 style="font-family: var(--font-display); font-size:1.45rem; margin:0;">Reset Owner Password</h1>
          <span style="font-size:0.82rem; color: var(--cocoa-muted);">Set a new password for your café owner account</span>
        </div>
      </div>

      ${
        resetState.validating
          ? `<div style="padding:16px 0; color: var(--cocoa-muted); font-weight:600;">Validating reset link...</div>`
          : !resetState.valid
          ? `
            <div style="background: var(--crimson-bg); border:1px solid rgba(162,50,37,0.3); border-radius: var(--radius-sm); padding:14px; color: var(--crimson); font-weight:600; font-size:0.9rem;">
              ${escapeHtml(resetState.validationError || 'Reset link is invalid or has expired.')}
            </div>
            <div style="display:flex; gap:10px; margin-top:16px; flex-wrap:wrap;">
              <button type="button" class="btn btn-primary btn-sm" data-action="go-owner-forgot">
                Request New Reset Link
              </button>
              <button type="button" class="btn btn-outline btn-sm" data-action="go-owner-login">
                Back to Owner Login
              </button>
            </div>
          `
          : `
            <div class="day-pill is-available" style="margin-bottom:14px;">
              <span class="icon">${icons.check}</span>
              <span>Reset link verified${resetState.email ? ` for ${escapeHtml(resetState.email)}` : ''}</span>
            </div>

            <form data-action="owner-reset-password" style="display:flex; flex-direction:column; gap:13px;">
              <div>
                <label class="form-label" for="reset-new-password">New Password (min 6 chars)</label>
                <input
                  id="reset-new-password"
                  type="password"
                  class="form-input"
                  required
                  minlength="6"
                  autocomplete="new-password"
                  placeholder="Enter new password"
                  value="${escapeHtml(resetState.newPassword)}"
                  data-reset-field="newPassword"
                />
              </div>

              <div>
                <label class="form-label" for="reset-confirm-password">Confirm New Password</label>
                <input
                  id="reset-confirm-password"
                  type="password"
                  class="form-input"
                  required
                  minlength="6"
                  autocomplete="new-password"
                  placeholder="Re-enter new password"
                  value="${escapeHtml(resetState.confirmPassword)}"
                  data-reset-field="confirmPassword"
                />
              </div>

              ${
                resetState.submitError
                  ? `<div style="color: var(--crimson); font-size:0.86rem; font-weight:700;">${escapeHtml(resetState.submitError)}</div>`
                  : ''
              }

              <button type="submit" class="btn btn-primary btn-full" ${resetState.submitting ? 'disabled' : ''}>
                ${resetState.submitting ? 'Updating Password...' : 'Update Password & Sign In'}
              </button>
            </form>
          `
      }
    </section>
  `;
}

function renderRevenueHistorySection({
  revenueSummary,
  revenueHistoryScope,
  revenueHistoryDate,
  selectedHistoryDateKey,
}) {
  const baseDays =
    revenueHistoryScope === 'all'
      ? revenueSummary.allDays
      : revenueSummary.previousDays;

  const visibleDays = revenueHistoryDate
    ? revenueSummary.allDays.filter((d) => d.dateKey === revenueHistoryDate)
    : baseDays;

  const inspectedDay = selectedHistoryDateKey
    ? revenueSummary.allDays.find((d) => d.dateKey === selectedHistoryDateKey) || null
    : null;

  return `
    <section class="owner-section-card revenue-history-card" aria-label="Daily Revenue History">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px;">
        <div>
          <h2 style="font-family: var(--font-display); margin:0; font-size:1.35rem;">
            Daily Revenue History
          </h2>
          <p style="margin:3px 0 0; font-size:0.85rem; color: var(--cocoa-muted);">
            Previous days total: <strong>${formatINR(revenueSummary.previousTotalRevenue)}</strong> across ${revenueSummary.previousDays.length} ${revenueSummary.previousDays.length === 1 ? 'day' : 'days'}.
          </p>
        </div>

        <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
          <div class="role-switcher" role="group" aria-label="History Scope">
            <button
              type="button"
              class="role-switch-btn ${revenueHistoryScope === 'previous' ? 'active' : ''}"
              data-action="set-revenue-scope"
              data-scope="previous"
            >
              Previous Days
            </button>
            <button
              type="button"
              class="role-switch-btn ${revenueHistoryScope === 'all' ? 'active' : ''}"
              data-action="set-revenue-scope"
              data-scope="all"
            >
              All Days
            </button>
          </div>

          <input
            id="revenue-history-date-input"
            type="date"
            class="form-input"
            style="width:auto; padding:6px 10px; font-size:0.83rem;"
            value="${escapeHtml(revenueHistoryDate)}"
            aria-label="Filter revenue history by date"
          />
          ${
            revenueHistoryDate
              ? `
                <button
                  type="button"
                  class="btn btn-outline btn-sm"
                  data-action="clear-revenue-date"
                >
                  Clear Date
                </button>
              `
              : ''
          }
          <button
            type="button"
            class="btn btn-outline btn-sm"
            data-action="toggle-revenue-history"
          >
            Close
          </button>
        </div>
      </div>

      ${
        visibleDays.length === 0
          ? `
            <div class="empty-state" style="margin-top:14px; padding:24px;">
              <p style="margin:0;">
                ${
                  revenueHistoryDate
                    ? `No revenue records found for ${escapeHtml(revenueHistoryDate)}.`
                    : 'No revenue records from previous days yet.'
                }
              </p>
            </div>
          `
          : `
            <div class="revenue-history-table-wrap">
              <table class="revenue-history-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Orders</th>
                    <th>Completed</th>
                    <th>Paid</th>
                    <th>Pending</th>
                    <th>Daily Revenue</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  ${visibleDays
                    .map(
                      (day) => `
                        <tr class="${selectedHistoryDateKey === day.dateKey ? 'is-selected' : ''}">
                          <td><strong>${escapeHtml(day.label)}</strong></td>
                          <td>${day.orderCount}</td>
                          <td>${day.completedCount}</td>
                          <td style="color: var(--sage); font-weight:600;">${formatINR(day.paidRevenue)}</td>
                          <td style="color: var(--amber); font-weight:600;">${formatINR(day.pendingRevenue)}</td>
                          <td style="font-weight:800; color: var(--terracotta-dark);">${formatINR(day.totalRevenue)}</td>
                          <td style="text-align:right;">
                            <button
                              type="button"
                              class="btn btn-outline btn-sm"
                              style="padding:4px 10px; font-size:0.76rem;"
                              data-action="inspect-revenue-day"
                              data-date-key="${escapeHtml(day.dateKey)}"
                            >
                              ${selectedHistoryDateKey === day.dateKey ? 'Hide Orders' : 'View Orders'}
                            </button>
                          </td>
                        </tr>
                      `
                    )
                    .join('')}
                </tbody>
              </table>
            </div>
          `
      }

      ${
        inspectedDay
          ? `
            <div class="revenue-day-detail">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px; flex-wrap:wrap; gap:8px;">
                <strong>Orders for ${escapeHtml(inspectedDay.label)} (${inspectedDay.orderCount})</strong>
                <span style="font-weight:800; color: var(--terracotta-dark);">Total: ${formatINR(inspectedDay.totalRevenue)}</span>
              </div>
              <div style="display:grid; gap:8px;">
                ${inspectedDay.orders
                  .map(
                    (o) => `
                      <div class="revenue-day-order-row">
                        <div>
                          <strong>${escapeHtml(o.id)}</strong> • ${escapeHtml(o.customerName)}
                          <span style="color: var(--cocoa-muted); font-size:0.8rem;">
                            (${escapeHtml(o.orderMode)} • ${escapeHtml(o.status)})
                          </span>
                        </div>
                        <div style="font-weight:700;">
                          ${formatINR(o.total)}
                          <span style="font-size:0.76rem; color: ${o.paymentStatus === 'Paid' ? 'var(--sage)' : 'var(--amber)'};">
                            (${escapeHtml(o.paymentStatus)})
                          </span>
                        </div>
                      </div>
                    `
                  )
                  .join('')}
              </div>
            </div>
          `
          : ''
      }
    </section>
  `;
}
