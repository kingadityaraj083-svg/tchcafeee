import { ORDER_STATUSES } from '../data/menu.js';
import { escapeHtml, formatDateTime, formatINR } from '../utils/format.js';
import { icons } from '../utils/icons.js';
import { OWNER_UPI_ID, buildUpiAppLinks } from '../utils/razorpay.js';

function statusBadgeClass(status) {
  switch (status) {
    case 'Order Placed':
      return 'status-placed';
    case 'Preparing':
      return 'status-preparing';
    case 'Ready for Pickup / Out':
      return 'status-ready';
    case 'Completed':
      return 'status-completed';
    default:
      return 'status-placed';
  }
}

export function renderOrderTrackerPage({
  recentOrderIds = [],
  trackedOrder = null,
  trackedOrderId = '',
  lookupInput = '',
  lookupError = '',
  loadingOrder = false,
  socialLinks,
}) {
  const activeOrder = trackedOrder;

  return `
    <section class="page-header-card">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px;">
        <div>
          <h1 class="page-title">Track Your Order</h1>
          <p style="margin:0; color: var(--cocoa-muted); font-size:0.94rem;">
            Enter your TCH Order ID or pick a recent order on this device for live status updates.
          </p>
        </div>
        <button class="btn btn-outline btn-sm" data-action="go-view" data-view="menu">
          <span class="icon">${icons.coffee}</span>
          <span>Back to Menu</span>
        </button>
      </div>

      <form class="lookup-row" data-action="lookup-order">
        <input
          id="tracker-lookup-input"
          type="text"
          class="form-input"
          placeholder="Enter Order ID (e.g. TCH-101)"
          value="${escapeHtml(lookupInput)}"
          aria-label="Order ID"
        />
        <button type="submit" class="btn btn-primary" ${loadingOrder ? 'disabled' : ''}>
          <span class="icon">${icons.search}</span>
          <span>${loadingOrder ? 'Searching...' : 'Find Order'}</span>
        </button>
      </form>

      ${
        lookupError
          ? `<p style="margin:10px 0 0; color: var(--crimson); font-weight:600; font-size:0.88rem;">${escapeHtml(lookupError)}</p>`
          : ''
      }

      ${
        recentOrderIds.length > 0
          ? `
            <div class="recent-chips">
              <span style="font-size:0.82rem; font-weight:700; color: var(--cocoa-muted);">Recent Orders:</span>
              ${recentOrderIds
                .map(
                  (id) => `
                    <button
                      type="button"
                      class="recent-chip ${
                        (activeOrder && activeOrder.id === id) || trackedOrderId === id
                          ? 'active'
                          : ''
                      }"
                      data-action="select-tracked-order"
                      data-order-id="${escapeHtml(id)}"
                    >
                      ${escapeHtml(id)}
                    </button>
                  `
                )
                .join('')}
            </div>
          `
          : ''
      }
    </section>

    ${
      loadingOrder && !activeOrder
        ? `
          <div class="empty-state">
            <h3 style="margin-top:0; font-family: var(--font-display);">Loading order status...</h3>
            <p>Checking live order progress.</p>
          </div>
        `
        : activeOrder
        ? renderActiveOrderTracker(activeOrder, socialLinks)
        : `
          <div class="empty-state">
            <h3 style="margin-top:0; font-family: var(--font-display);">No order selected</h3>
            <p>Place an order from the menu or look up your Order ID above to view live preparation progress.</p>
          </div>
        `
    }
  `;
}

function renderActiveOrderTracker(order, socialLinks) {
  const currentIdx = Math.max(0, ORDER_STATUSES.indexOf(order.status));

  return `
    <section class="tracker-card" aria-live="polite">
      <div style="display:flex; justify-content:space-between; align-items:flex-start; flex-wrap:wrap; gap:12px;">
        <div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
            <h2 style="font-family: var(--font-display); font-size:1.55rem; margin:0;">
              Order ${escapeHtml(order.id)}
            </h2>
            <span class="status-pill ${statusBadgeClass(order.status)}">
              ${escapeHtml(order.status)}
            </span>
          </div>
          <p style="margin:5px 0 0; font-size:0.86rem; color: var(--cocoa-muted);">
            Placed ${escapeHtml(formatDateTime(order.createdAt))} • Last updated ${escapeHtml(formatDateTime(order.updatedAt))}
          </p>
        </div>

        <div style="text-align:right;">
          <div style="font-size:0.8rem; color: var(--cocoa-muted); font-weight:700;">Total Amount</div>
          <div style="font-family: var(--font-display); font-size:1.5rem; font-weight:700; color: var(--terracotta-dark);">
            ${formatINR(order.total)}
          </div>
        </div>
      </div>

      <div class="stepper" role="list" aria-label="Order Progress">
        ${ORDER_STATUSES.map((step, idx) => {
          const isDone = idx < currentIdx || (order.status === 'Completed' && idx === currentIdx);
          const isCurrent = idx === currentIdx && order.status !== 'Completed';
          return `
            <div class="step-item ${isDone ? 'done' : ''} ${isCurrent ? 'current' : ''}" role="listitem">
              <div style="display:flex; align-items:center; justify-content:space-between;">
                <span class="step-circle">
                  ${isDone ? `<span class="icon" style="width:15px;height:15px;">${icons.check}</span>` : idx + 1}
                </span>
                <span style="font-size:0.74rem; font-weight:700; color: var(--cocoa-muted);">
                  ${isDone ? 'Done' : isCurrent ? 'In Progress' : 'Upcoming'}
                </span>
              </div>
              <div class="step-label">${escapeHtml(step)}</div>
            </div>
          `;
        }).join('')}
      </div>

      <div class="order-details-grid">
        <div class="detail-panel">
          <h3 style="margin:0 0 12px; font-family: var(--font-display); font-size:1.12rem;">Customer &amp; Order Info</h3>
          <dl style="margin:0; display:grid; gap:9px; font-size:0.9rem;">
            <div style="display:flex; justify-content:space-between; gap:10px;">
              <dt style="color: var(--cocoa-muted);">Customer</dt>
              <dd style="margin:0; font-weight:700;">${escapeHtml(order.customerName)}</dd>
            </div>
            ${
              order.customerPhone
                ? `
                  <div style="display:flex; justify-content:space-between; gap:10px;">
                    <dt style="color: var(--cocoa-muted);">Phone</dt>
                    <dd style="margin:0; font-weight:600;">${escapeHtml(order.customerPhone)}</dd>
                  </div>
                `
                : ''
            }
            <div style="display:flex; justify-content:space-between; gap:10px;">
              <dt style="color: var(--cocoa-muted);">Order Type</dt>
              <dd style="margin:0; font-weight:700;">
                ${escapeHtml(order.orderMode)}
                ${order.tableNumber ? ` (Table ${escapeHtml(order.tableNumber)})` : ''}
              </dd>
            </div>
            ${
              order.deliveryAddress
                ? `
                  <div style="display:flex; justify-content:space-between; gap:10px;">
                    <dt style="color: var(--cocoa-muted);">Address</dt>
                    <dd style="margin:0; font-weight:600; text-align:right;">${escapeHtml(order.deliveryAddress)}</dd>
                  </div>
                `
                : ''
            }
            <div style="display:flex; justify-content:space-between; gap:10px;">
              <dt style="color: var(--cocoa-muted);">Parcel Charge</dt>
              <dd style="margin:0; font-weight:700;">
                ${
                  order.parcelFee > 0
                    ? `${formatINR(order.parcelFee)} (${order.parcelCount || 1} × ₹10 parcel fee)`
                    : '₹0 (No parcel)'
                }
              </dd>
            </div>
            <div style="display:flex; justify-content:space-between; gap:10px;">
              <dt style="color: var(--cocoa-muted);">Payment</dt>
              <dd style="margin:0; font-weight:700;">
                ${escapeHtml(order.paymentMethod)} •
                <span style="color: ${order.paymentStatus === 'Paid' ? 'var(--sage)' : 'var(--amber)'};">
                  ${escapeHtml(order.paymentStatus)}
                </span>
              </dd>
            </div>
            ${
              order.paymentMethod === 'UPI' && order.paymentStatus === 'Pending'
                ? (() => {
                    const formattedOrderAmt = Math.max(0, Number(order.total) || 0).toFixed(2);
                    const trackerLinks = buildUpiAppLinks({
                      amountInr: order.total,
                      transactionNote: `Order ${order.id} - TCH & CAFÉ`,
                    });
                    return `
                      <div style="margin-top:4px; padding-top:8px; border-top:1px dashed var(--border-warm); display:grid; gap:8px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                          <span style="font-size:0.8rem; color: var(--cocoa-muted);">UPI ID: <strong>${escapeHtml(OWNER_UPI_ID)}</strong></span>
                          <button
                            type="button"
                            class="btn btn-outline btn-sm"
                            style="padding:4px 9px; font-size:0.76rem;"
                            data-action="copy-upi-details"
                            data-upi-id="${escapeHtml(OWNER_UPI_ID)}"
                            data-amount="${escapeHtml(formattedOrderAmt)}"
                          >
                            Copy UPI ID &amp; ₹${escapeHtml(formattedOrderAmt)}
                          </button>
                        </div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                          ${trackerLinks
                            .map(
                              (linkItem) => `
                                <a
                                  href="${escapeHtml(linkItem.url)}"
                                  class="btn btn-primary btn-sm"
                                  style="padding:6px 10px; font-size:0.78rem;"
                                >
                                  ${escapeHtml(linkItem.shortLabel)}
                                </a>
                              `
                            )
                            .join('')}
                        </div>
                      </div>
                    `;
                  })()
                : ''
            }
            ${
              order.razorpayPaymentId
                ? `
                  <div style="display:flex; justify-content:space-between; gap:10px;">
                    <dt style="color: var(--cocoa-muted);">Razorpay Ref</dt>
                    <dd style="margin:0; font-weight:600; text-align:right;">
                      <code>${escapeHtml(order.razorpayPaymentId)}</code>
                    </dd>
                  </div>
                `
                : ''
            }
          </dl>
        </div>

        <div class="detail-panel">
          <h3 style="margin:0 0 12px; font-family: var(--font-display); font-size:1.12rem;">Itemized Summary</h3>
          <div style="display:flex; flex-direction:column; gap:10px;">
            ${order.items
              .map(
                (item) => `
                  <div style="display:flex; justify-content:space-between; gap:10px; padding-bottom:8px; border-bottom:1px dashed var(--border-warm);">
                    <div>
                      <div style="font-weight:700; font-size:0.93rem;">
                        ${item.qty} × ${escapeHtml(item.name)}
                      </div>
                      ${
                        item.extraCheese
                          ? `<div style="font-size:0.78rem; color: var(--amber); font-weight:700;">+ Extra Cheese (+₹10)</div>`
                          : ''
                      }
                      ${
                        item.note
                          ? `<div style="font-size:0.78rem; color: var(--cocoa-muted);">Note: "${escapeHtml(item.note)}"</div>`
                          : ''
                      }
                    </div>
                    <div style="font-weight:700; white-space:nowrap;">
                      ${formatINR(item.unitPrice * item.qty)}
                    </div>
                  </div>
                `
              )
              .join('')}
          </div>

          <div class="summary-lines" style="border-top:none; padding-top:10px;">
            <div class="summary-line">
              <span>Items Subtotal</span>
              <span>${formatINR(order.subtotal)}</span>
            </div>
            <div class="summary-line">
              <span>Parcel Fee</span>
              <span>${formatINR(order.parcelFee)}</span>
            </div>
            <div class="summary-line total">
              <span>Grand Total</span>
              <span>${formatINR(order.total)}</span>
            </div>
          </div>
        </div>
      </div>

      ${
        socialLinks
          ? `
            <div class="community-cta-bar">
              <div>
                <div style="font-family: var(--font-display); font-weight:700; font-size:1.08rem;">
                  Loved your coffee or cake?
                </div>
                <div style="font-size:0.84rem; color: var(--cocoa-muted);">
                  Share a quick Google Review or tag us on Instagram at @thecakehouse_pune.
                </div>
              </div>
              <div class="platform-badges">
                <a
                  class="partner-badge partner-google"
                  href="${escapeHtml(socialLinks.googleReviewUrl)}"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span class="icon">${icons.star}</span>
                  <span>Leave a Google Review</span>
                </a>
                <a
                  class="partner-badge partner-instagram"
                  href="${escapeHtml(socialLinks.instagramUrl)}"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span class="icon">${icons.instagram}</span>
                  <span>Follow on Instagram</span>
                </a>
              </div>
            </div>
          `
          : ''
      }
    </section>
  `;
}
