import { CAFE_TABLES, PARCEL_FEE } from '../data/menu.js';
import { computeCartTotals, escapeHtml, formatINR } from '../utils/format.js';
import { icons } from '../utils/icons.js';
import {
  OWNER_UPI_ID,
  buildUpiAppLinks,
  getUpiAppOption,
} from '../utils/razorpay.js';

export function renderCartDrawer({
  isOpen,
  cart,
  checkoutForm,
  razorpayConfig,
  paymentBusy = false,
  upiPendingNotice = null,
  orders = [],
}) {
  if (!isOpen) return '';

  const occupiedTables = new Set(
    orders
      .filter((o) => o.orderMode === 'Dine-In' && o.status !== 'Completed' && o.tableNumber)
      .map((o) => o.tableNumber)
  );

  const totals = computeCartTotals(cart, {
    orderMode: checkoutForm.orderMode,
    applyParcelFee: checkoutForm.applyParcelFee,
    parcelCount: checkoutForm.parcelCount,
  });

  return `
    <div class="drawer-backdrop" data-action="close-cart-backdrop" role="dialog" aria-modal="true" aria-label="Cart and Checkout">
      <aside class="drawer-panel">
        <div class="drawer-header">
          <div>
            <h2 class="drawer-title">Your Order Bag</h2>
            <span style="font-size:0.82rem; color: var(--cocoa-muted);">
              ${totals.totalItems} ${totals.totalItems === 1 ? 'item' : 'items'} • TCH &amp; CAFÉ
            </span>
          </div>
          <button class="icon-circle-btn" data-action="close-cart" aria-label="Close Cart">
            <span class="icon">${icons.close}</span>
          </button>
        </div>

        <div class="drawer-body">
          ${
            cart.length === 0
              ? `
                <div class="empty-state">
                  <div style="font-size:2rem; margin-bottom:8px;">☕</div>
                  <h3 style="margin:0 0 6px; font-family: var(--font-display);">Your bag is empty</h3>
                  <p style="margin:0 0 14px; font-size:0.9rem;">Add thick cold coffee, sandwiches, pizzas, or warm brownies from the menu.</p>
                  <button class="btn btn-primary" data-action="close-cart">Browse Menu</button>
                </div>
              `
              : `
                <div style="display:flex; flex-direction:column; gap:10px;">
                  ${cart
                    .map(
                      (item) => `
                        <div class="cart-item-card">
                          <div class="cart-item-row">
                            <div>
                              <div style="font-weight:700; color: var(--espresso);">
                                ${escapeHtml(item.name)}
                              </div>
                              <div style="font-size:0.8rem; color: var(--cocoa-muted);">
                                ${formatINR(item.basePrice)}
                                ${
                                  item.extraCheese
                                    ? `<span class="tag-badge" style="margin-left:5px; background: var(--amber-bg); color: var(--amber);">+ Extra Cheese (+₹10)</span>`
                                    : ''
                                }
                              </div>
                            </div>

                            <div style="display:flex; align-items:center; gap:8px;">
                              <div class="qty-stepper" style="padding:3px;">
                                <button
                                  data-action="cart-qty"
                                  data-cart-key="${escapeHtml(item.cartKey)}"
                                  data-delta="-1"
                                  aria-label="Decrease quantity"
                                >
                                  <span class="icon">${icons.minus}</span>
                                </button>
                                <span>${item.qty}</span>
                                <button
                                  data-action="cart-qty"
                                  data-cart-key="${escapeHtml(item.cartKey)}"
                                  data-delta="1"
                                  aria-label="Increase quantity"
                                >
                                  <span class="icon">${icons.plus}</span>
                                </button>
                              </div>
                              <span style="font-weight:800; min-width:52px; text-align:right;">
                                ${formatINR(item.unitPrice * item.qty)}
                              </span>
                            </div>
                          </div>

                          <input
                            type="text"
                            class="cart-note-input"
                            placeholder="Item note (e.g. less spicy, no onion, extra crispy)"
                            value="${escapeHtml(item.note)}"
                            data-action="cart-note"
                            data-cart-key="${escapeHtml(item.cartKey)}"
                          />
                        </div>
                      `
                    )
                    .join('')}
                </div>

                <form id="checkout-form" class="checkout-card" data-action="submit-order">
                  <div style="font-family: var(--font-display); font-size:1.12rem; font-weight:700;">
                    Checkout Details
                  </div>

                  <div>
                    <label class="form-label" for="checkout-name">Customer Name *</label>
                    <input
                      id="checkout-name"
                      type="text"
                      class="form-input"
                      required
                      placeholder="e.g. Aditi Deshpande"
                      value="${escapeHtml(checkoutForm.customerName)}"
                      data-field="customerName"
                    />
                  </div>

                  <div>
                    <label class="form-label" for="checkout-phone">Phone Number</label>
                    <input
                      id="checkout-phone"
                      type="tel"
                      class="form-input"
                      placeholder="e.g. 9876543210"
                      value="${escapeHtml(checkoutForm.customerPhone)}"
                      data-field="customerPhone"
                    />
                  </div>

                  <div>
                    <span class="form-label">Order Mode</span>
                    <div class="mode-pills">
                      <button
                        type="button"
                        class="mode-pill ${checkoutForm.orderMode === 'Take Away / Parcel' ? 'active' : ''}"
                        data-action="set-order-mode"
                        data-mode="Take Away / Parcel"
                      >
                        <span class="icon">${icons.bag}</span>
                        <span>Take Away / Parcel</span>
                      </button>
                      <button
                        type="button"
                        class="mode-pill ${checkoutForm.orderMode === 'Dine-In' ? 'active' : ''}"
                        data-action="set-order-mode"
                        data-mode="Dine-In"
                      >
                        <span class="icon">${icons.utensils}</span>
                        <span>Dine-In (8 Tables)</span>
                      </button>
                    </div>
                  </div>

                  ${
                    checkoutForm.orderMode === 'Dine-In'
                      ? `
                        <div>
                          <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px;">
                            <label class="form-label" style="margin:0;">Select Table (8 Tables) *</label>
                            <span style="font-size:0.78rem; font-weight:700; color: var(--terracotta-dark);">
                              ${
                                checkoutForm.tableNumber
                                  ? `Selected: ${escapeHtml(
                                      CAFE_TABLES.find((t) => t.id === checkoutForm.tableNumber)?.label ||
                                        checkoutForm.tableNumber
                                    )} (${escapeHtml(checkoutForm.tableNumber)})`
                                  : 'Tap a table below'
                              }
                            </span>
                          </div>
                          <div class="table-grid" role="radiogroup" aria-label="Select Dine-In Table">
                            ${CAFE_TABLES.map((table) => {
                              const isSelected = checkoutForm.tableNumber === table.id;
                              const isBusy = occupiedTables.has(table.id);
                              return `
                                <button
                                  type="button"
                                  class="table-btn ${isSelected ? 'active' : ''} ${isBusy ? 'busy' : ''}"
                                  data-action="select-table"
                                  data-table-id="${escapeHtml(table.id)}"
                                  role="radio"
                                  aria-checked="${isSelected ? 'true' : 'false'}"
                                >
                                  <span class="table-btn-label">${escapeHtml(table.label)}</span>
                                  <span class="table-btn-sub">${
                                    isBusy ? `${escapeHtml(table.id)} • In Use` : escapeHtml(table.id)
                                  }</span>
                                </button>
                              `;
                            }).join('')}
                          </div>
                        </div>
                      `
                      : `
                        <button
                          type="button"
                          class="quick-dinein-link"
                          data-action="set-order-mode"
                          data-mode="Dine-In"
                        >
                          Dining at the café? Select from Tables 1–8 &rarr;
                        </button>
                      `
                  }

                  ${
                    checkoutForm.orderMode === 'Take Away / Parcel'
                      ? `
                        <div class="parcel-rule-box">
                          <div class="parcel-toggle-row">
                            <span>Parcel Charge (Fixed ${formatINR(PARCEL_FEE)}/parcel)</span>
                            <span class="tag-badge" style="background: var(--espresso); color: var(--bg-parchment);">
                              Fixed ₹10
                            </span>
                          </div>
                          <div class="parcel-count-row">
                            <span>Number of parcels (${formatINR(PARCEL_FEE)} each)</span>
                            <div style="display:inline-flex; align-items:center; gap:8px;">
                              <button
                                type="button"
                                class="btn btn-outline btn-sm"
                                style="padding:2px 9px;"
                                data-action="parcel-count"
                                data-delta="-1"
                              >−</button>
                              <strong>${checkoutForm.parcelCount}</strong>
                              <button
                                type="button"
                                class="btn btn-outline btn-sm"
                                style="padding:2px 9px;"
                                data-action="parcel-count"
                                data-delta="1"
                              >+</button>
                            </div>
                          </div>
                        </div>
                      `
                      : ''
                  }

                  ${(() => {
                    const formattedAmount = Math.max(0, Number(totals.total) || 0).toFixed(2);
                    const transactionNote = checkoutForm.customerName.trim()
                      ? `TCH & CAFÉ Order - ${checkoutForm.customerName.trim()}`
                      : 'TCH & CAFÉ Order';
                    const appLinks = buildUpiAppLinks({
                      amountInr: totals.total,
                      transactionNote,
                    });
                    const selectedAppId = checkoutForm.selectedUpiApp || 'gpay';
                    const selectedLink =
                      appLinks.find((item) => item.id === selectedAppId) || appLinks[0];
                    const selectedAppMeta = getUpiAppOption(selectedLink.id);

                    return `
                      <div>
                        <span class="form-label">Choose Preferred UPI App</span>
                        <div class="parcel-rule-box" style="margin-top:0;">
                          <div class="parcel-toggle-row">
                            <span>Direct UPI Payment</span>
                            <span class="tag-badge" style="background: var(--espresso); color: var(--bg-parchment);">
                              ${escapeHtml(OWNER_UPI_ID)}
                            </span>
                          </div>

                          <div class="upi-app-grid" role="radiogroup" aria-label="Select UPI App">
                            ${appLinks
                              .map((appLink) => {
                                const isSelected = selectedLink.id === appLink.id;
                                return `
                                  <button
                                    type="button"
                                    class="upi-app-btn ${isSelected ? 'active' : ''}"
                                    data-action="select-upi-app"
                                    data-upi-app="${escapeHtml(appLink.id)}"
                                    data-upi-url="${escapeHtml(appLink.url)}"
                                    role="radio"
                                    aria-checked="${isSelected ? 'true' : 'false'}"
                                  >
                                    <span>${escapeHtml(appLink.label)}</span>
                                  </button>
                                `;
                              })
                              .join('')}
                          </div>

                          <div class="rzp-checkout-note" style="margin-top:2px;">
                            ${
                              razorpayConfig?.configured
                                ? `Selected: <strong>${escapeHtml(selectedAppMeta.label)}</strong> • Opens Razorpay UPI Checkout with <strong>${formatINR(totals.total)}</strong>.`
                                : `Selected: <strong>${escapeHtml(selectedAppMeta.label)}</strong> • Opens directly in ${escapeHtml(selectedAppMeta.shortLabel)} with <strong>₹${escapeHtml(formattedAmount)}</strong> prefilled.`
                            }
                          </div>

                          <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:4px; padding-top:8px; border-top:1px dashed var(--border-warm);">
                            <span style="font-size:0.76rem; color: var(--cocoa-muted);">
                              On desktop or missing app? Copy UPI ID &amp; ₹${escapeHtml(formattedAmount)}:
                            </span>
                            <button
                              type="button"
                              class="btn btn-outline btn-sm"
                              style="padding:4px 10px; font-size:0.76rem;"
                              data-action="copy-upi-details"
                              data-upi-id="${escapeHtml(OWNER_UPI_ID)}"
                              data-amount="${escapeHtml(formattedAmount)}"
                            >
                              Copy UPI ID &amp; ₹${escapeHtml(formattedAmount)}
                            </button>
                          </div>
                        </div>
                      </div>

                      <div class="summary-lines">
                        <div class="summary-line">
                          <span>Items Subtotal</span>
                          <span>${formatINR(totals.subtotal)}</span>
                        </div>
                        <div class="summary-line">
                          <span>Parcel Fee ${totals.parcelCharged ? `(${totals.parcelCount} × ₹10)` : ''}</span>
                          <span>${formatINR(totals.parcelFee)}</span>
                        </div>
                        <div class="summary-line total">
                          <span>Total Payable</span>
                          <span>${formatINR(totals.total)}</span>
                        </div>
                      </div>

                      ${
                        upiPendingNotice
                          ? `
                            <div
                              role="status"
                              style="background: var(--amber-bg); border:1px solid rgba(154,90,10,0.35); border-radius: var(--radius-sm); padding:10px 12px; font-size:0.83rem; color: var(--espresso);"
                            >
                              <div style="font-weight:800; color: var(--amber); margin-bottom:4px;">
                                ${escapeHtml(upiPendingNotice.appLabel)} Opened — Order Not Sent Yet
                              </div>
                              <p style="margin:0 0 8px; line-height:1.4;">
                                Orders are only created and sent to the Owner Dashboard after payment confirmation is verified. Try another UPI app directly or copy the UPI ID &amp; amount below if you are on desktop:
                              </p>
                              <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:8px;">
                                ${(upiPendingNotice.appLinks || appLinks)
                                  .map(
                                    (linkItem) => `
                                      <a
                                        href="${escapeHtml(linkItem.url)}"
                                        class="btn btn-outline btn-sm"
                                        style="padding:5px 9px; font-size:0.78rem;"
                                      >
                                        ${escapeHtml(linkItem.shortLabel)}
                                      </a>
                                    `
                                  )
                                  .join('')}
                                ${
                                  upiPendingNotice.fallbackUrl
                                    ? `
                                      <a
                                        href="${escapeHtml(upiPendingNotice.fallbackUrl)}"
                                        class="btn btn-outline btn-sm"
                                        style="padding:5px 9px; font-size:0.78rem;"
                                      >
                                        GPay (gpay://)
                                      </a>
                                    `
                                    : ''
                                }
                              </div>
                              <button
                                type="button"
                                class="btn btn-outline btn-sm"
                                style="padding:5px 10px; font-size:0.78rem;"
                                data-action="copy-upi-details"
                                data-upi-id="${escapeHtml(OWNER_UPI_ID)}"
                                data-amount="${escapeHtml(formattedAmount)}"
                              >
                                Copy UPI ID (${escapeHtml(OWNER_UPI_ID)}) &amp; ₹${escapeHtml(formattedAmount)}
                              </button>
                            </div>
                          `
                          : ''
                      }

                      <button
                        type="submit"
                        class="btn btn-primary btn-full"
                        data-upi-app="${escapeHtml(selectedLink.id)}"
                        data-upi-url="${escapeHtml(selectedLink.url)}"
                        ${selectedLink.fallbackUrl ? `data-upi-fallback-url="${escapeHtml(selectedLink.fallbackUrl)}"` : ''}
                        ${paymentBusy ? 'disabled' : ''}
                      >
                        ${
                          paymentBusy
                            ? 'Waiting for Payment Verification...'
                            : `Pay ${formatINR(totals.total)} via ${escapeHtml(selectedAppMeta.shortLabel)} &rarr;`
                        }
                      </button>
                    `;
                  })()}
                </form>
              `
          }
        </div>
      </aside>
    </div>
  `;
}
