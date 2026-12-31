import {
  CATEGORIES,
  EXTRA_CHEESE_PRICE,
  getKhariAvailability,
  supportsExtraCheese,
} from '../data/menu.js';
import { DEFAULT_SOCIAL_LINKS } from '../store/storage.js';
import { escapeHtml, formatINR } from '../utils/format.js';
import { icons } from '../utils/icons.js';

export function renderCustomerMenuPage({
  state,
  menuItems = [],
  settings = { khariOverride: 'auto', ...DEFAULT_SOCIAL_LINKS },
  dbError = '',
  searchQuery,
  selectedCategory,
  cheeseSelections,
}) {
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

  const khariInfo = getKhariAvailability(settings.khariOverride);
  const khariItem = menuItems.find((m) => m.isSeasonalKhari) || null;
  const khariSoldOut = !khariItem || Boolean(khariItem.soldOut);
  const khariOrderable = Boolean(khariItem) && khariInfo.available && !khariSoldOut;

  const query = searchQuery.trim().toLowerCase();

  // Preserve canonical category order plus any new custom categories added by the owner
  const baseCats = CATEGORIES.filter((c) => c !== 'All');
  const extraCats = [];
  for (const item of menuItems) {
    if (!baseCats.includes(item.category) && !extraCats.includes(item.category)) {
      extraCats.push(item.category);
    }
  }
  const allCategoryTabs = ['All', ...baseCats, ...extraCats];
  const categoryOrder = [...baseCats, ...extraCats];

  const filteredItems = menuItems.filter((item) => {
    const matchesCat = selectedCategory === 'All' || item.category === selectedCategory;
    if (!matchesCat) return false;
    if (!query) return true;
    return (
      item.name.toLowerCase().includes(query) ||
      item.category.toLowerCase().includes(query) ||
      (item.description && item.description.toLowerCase().includes(query))
    );
  });

  // Group filtered items by category order
  const grouped = categoryOrder
    .map((cat) => ({
      category: cat,
      items: filteredItems.filter((item) => item.category === cat),
    }))
    .filter((group) => group.items.length > 0);

  return `
    <section class="hero-grid" aria-label="Café Details and Featured Specials">
      <div class="cafe-hero-card">
        <div>
          <h1 class="hero-title" style="margin-top:0;">TCH &amp; CAFÉ</h1>
          <div class="hero-house-script">The Cake House • @thecakehouse_pune</div>
          <div class="hero-divider" aria-hidden="true"></div>
          <p class="hero-tagline">
            Handcrafted cold coffees, thick Cad-B &amp; Cad-M shakes, stone-baked 7" pizzas, grilled sandwiches, and warm Pune bakery classics.
          </p>
        </div>

        <div>
          <div class="hero-meta-row">
            <a
              class="meta-chip meta-link"
              href="${escapeHtml(settings.instagramUrl)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span class="icon">${icons.instagram}</span>
              <span>@tch_pune</span>
            </a>
            <span class="meta-chip">
              <span class="icon">${icons.mapPin}</span>
              <span>Pune, India</span>
            </span>
          </div>

          <div class="platform-badges" style="margin-top: 12px;">
            <span class="partner-badge partner-takeaway">
              <span class="icon">${icons.bag}</span>
              <span>Take Away Available</span>
            </span>
            <a
              class="partner-badge partner-google"
              href="${escapeHtml(settings.googleReviewUrl)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span class="icon">${icons.star}</span>
              <span>Google Review</span>
              <span class="icon" style="width:14px;height:14px;">${icons.externalLink}</span>
            </a>
            <a
              class="partner-badge partner-instagram"
              href="${escapeHtml(settings.instagramUrl)}"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span class="icon">${icons.instagram}</span>
              <span>Instagram Page</span>
              <span class="icon" style="width:14px;height:14px;">${icons.externalLink}</span>
            </a>
          </div>
        </div>
      </div>

      ${
        khariItem
          ? `
            <article class="special-promo-card ${khariOrderable ? 'available' : ''}">
              <div>
                <div class="special-promo-header">
                  <div>
                    <span class="special-kicker">
                      <span class="icon">${icons.sparkles}</span>
                      <span>Seasonal Bakery Special</span>
                    </span>
                    <h2 class="special-title">Delicious Khari Patice</h2>
                  </div>
                  <span class="special-price-pill">${formatINR(khariItem.price)}</span>
                </div>

                <div class="badge-row" style="margin-top: 6px; margin-bottom: 10px;">
                  <span class="day-pill ${khariOrderable ? 'is-available' : 'is-unavailable'}">
                    <span class="icon">${khariOrderable ? icons.check : icons.clock}</span>
                    <span>${escapeHtml(khariSoldOut ? 'Sold Out Today' : khariInfo.badgeText)}</span>
                  </span>
                </div>

                <p class="special-desc">
                  ${escapeHtml(khariItem.description)}
                </p>
              </div>

              <div class="special-schedule-box">
                <strong>Available Thursday &amp; Sunday</strong> — ${escapeHtml(khariInfo.reason)}
              </div>

              <div>
                ${
                  khariOrderable
                    ? `
                      <button
                        class="btn btn-primary btn-full"
                        data-action="add-to-cart"
                        data-item-id="${khariItem.id}"
                      >
                        <span class="icon">${icons.plus}</span>
                        <span>Add Khari Patice • ${formatINR(khariItem.price)}</span>
                      </button>
                    `
                    : `
                      <button class="btn btn-outline btn-full" disabled title="Available Thursday & Sunday only">
                        <span>${khariSoldOut ? 'Sold Out Today' : 'Available Thursday & Sunday Only'}</span>
                      </button>
                    `
                }
              </div>
            </article>
          `
          : ''
      }
    </section>

    <div class="parcel-notice-banner" role="note">
      <div class="parcel-notice-text">
        <span class="icon" style="color: var(--terracotta-dark);">${icons.alert}</span>
        <span>Note: Any Parcel ₹10 extra charge will apply</span>
      </div>
      <span class="parcel-notice-sub">
        Automatically added for Take Away / Parcel orders (adjustable per-parcel in Checkout).
      </span>
    </div>

    <div class="menu-toolbar">
      <div class="search-filter-row">
        <div class="search-input-wrap">
          <span class="icon">${icons.search}</span>
          <input
            id="menu-search-input"
            type="search"
            class="search-input"
            placeholder="Search cold coffee, CAD B, grilled sandwich, pizza, brownie..."
            value="${escapeHtml(searchQuery)}"
            aria-label="Search menu items"
          />
          ${
            searchQuery
              ? `<button class="search-clear-btn" data-action="clear-search" aria-label="Clear search">&times;</button>`
              : ''
          }
        </div>
        <span class="menu-count-pill">
          Showing ${filteredItems.length} of ${menuItems.length} items
        </span>
      </div>

      <div class="category-tabs" role="tablist" aria-label="Menu Categories">
        ${allCategoryTabs.map(
          (cat) => `
            <button
              class="category-tab ${selectedCategory === cat ? 'active' : ''}"
              data-action="select-category"
              data-category="${escapeHtml(cat)}"
              role="tab"
              aria-selected="${selectedCategory === cat ? 'true' : 'false'}"
            >
              ${escapeHtml(cat)}
            </button>
          `
        ).join('')}
      </div>
    </div>

    ${
      grouped.length === 0
        ? `
          <div class="empty-state">
            <h3 style="margin-top:0; font-family: var(--font-display);">No matching café items found</h3>
            <p>Try searching for "Coffee", "Maggi", "Paneer", "Pizza", or switch back to All categories.</p>
            <button class="btn btn-outline" data-action="reset-filters">Show Full Menu</button>
          </div>
        `
        : grouped
            .map((group) => renderCategorySection(group, state, cheeseSelections, khariInfo))
            .join('')
    }
  `;
}

function renderCategorySection(group, state, cheeseSelections, khariInfo) {
  const isCheeseCategory =
    group.category === 'Sandwich (5 Inch)' ||
    group.category === 'Grilled Sandwich (5 Inch)' ||
    group.category === 'Pizza (7 Inch)';

  return `
    <section class="category-section" aria-label="${escapeHtml(group.category)}">
      <div class="category-heading-row">
        <h2 class="category-heading">${escapeHtml(group.category)}</h2>
        ${
          isCheeseCategory
            ? `<span class="category-subnote">+ Extra Cheese Add-on (+${formatINR(EXTRA_CHEESE_PRICE)}) available</span>`
            : group.category === 'Seasonal Special'
            ? `<span class="category-subnote">Available Thursday &amp; Sunday</span>`
            : `<span class="category-subnote">${group.items.length} items</span>`
        }
      </div>

      <div class="menu-grid">
        ${group.items
          .map((item) => renderMenuCard(item, state, cheeseSelections, khariInfo))
          .join('')}
      </div>
    </section>
  `;
}

function renderMenuCard(item, state, cheeseSelections, khariInfo) {
  const soldOut = Boolean(item.soldOut);
  const isKhariBlocked = item.isSeasonalKhari && !khariInfo.available;
  const unavailable = soldOut || isKhariBlocked;
  const canExtraCheese = supportsExtraCheese(item);
  const cheeseChecked = canExtraCheese && Boolean(cheeseSelections[item.id]);
  const effectivePrice = item.price + (cheeseChecked ? EXTRA_CHEESE_PRICE : 0);

  // Check quantity of this exact variant (plain or extraCheese, with empty note) currently in cart
  const matchingCartQty = state.cart
    .filter((c) => c.itemId === item.id && c.extraCheese === cheeseChecked)
    .reduce((sum, c) => sum + c.qty, 0);

  return `
    <article class="menu-card ${unavailable ? 'is-unavailable' : ''}">
      <div>
        <div class="menu-card-top">
          <div class="menu-item-title-row">
            <span class="veg-dot" title="Vegetarian"></span>
            <h3 class="menu-item-name">${escapeHtml(item.name)}</h3>
          </div>
          <span class="menu-item-price">${formatINR(item.price)}</span>
        </div>

        ${item.description ? `<p class="menu-item-desc">${escapeHtml(item.description)}</p>` : ''}

        <div class="badge-row">
          ${item.tag ? `<span class="tag-badge">${escapeHtml(item.tag)}</span>` : ''}
          ${
            soldOut
              ? `<span class="tag-badge sold-out">Sold Out</span>`
              : isKhariBlocked
              ? `<span class="tag-badge seasonal">Thu &amp; Sun Only (${escapeHtml(khariInfo.weekdayName)})</span>`
              : ''
          }
        </div>
      </div>

      <div style="display:flex; flex-direction:column; gap:10px;">
        ${
          canExtraCheese
            ? `
              <label class="extra-cheese-toggle">
                <span>Extra Cheese Add-on (+${formatINR(EXTRA_CHEESE_PRICE)})</span>
                <input
                  type="checkbox"
                  data-action="toggle-extra-cheese"
                  data-item-id="${item.id}"
                  ${cheeseChecked ? 'checked' : ''}
                  ${unavailable ? 'disabled' : ''}
                />
              </label>
            `
            : ''
        }

        <div class="menu-card-footer">
          <span style="font-size:0.8rem; color: var(--cocoa-muted); font-weight:600;">
            ${
              cheeseChecked
                ? `With Extra Cheese: ${formatINR(effectivePrice)}`
                : escapeHtml(item.category)
            }
          </span>

          ${
            unavailable
              ? `
                <button class="btn btn-outline btn-sm" disabled>
                  ${soldOut ? 'Sold Out' : 'Thu & Sun Only'}
                </button>
              `
              : matchingCartQty > 0
              ? `
                <div class="qty-stepper">
                  <button
                    data-action="quick-step"
                    data-item-id="${item.id}"
                    data-extra-cheese="${cheeseChecked ? '1' : '0'}"
                    data-delta="-1"
                    aria-label="Decrease quantity"
                  >
                    <span class="icon">${icons.minus}</span>
                  </button>
                  <span>${matchingCartQty}</span>
                  <button
                    data-action="quick-step"
                    data-item-id="${item.id}"
                    data-extra-cheese="${cheeseChecked ? '1' : '0'}"
                    data-delta="1"
                    aria-label="Increase quantity"
                  >
                    <span class="icon">${icons.plus}</span>
                  </button>
                </div>
              `
              : `
                <button
                  class="btn btn-primary btn-sm"
                  data-action="add-to-cart"
                  data-item-id="${item.id}"
                >
                  <span class="icon">${icons.plus}</span>
                  <span>Add • ${formatINR(effectivePrice)}</span>
                </button>
              `
          }
        </div>
      </div>
    </article>
  `;
}
