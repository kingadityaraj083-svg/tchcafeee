import { icons } from '../utils/icons.js';

export function renderNavbar({
  activeView,
  cartItemCount,
  ownerLoggedIn,
}) {
  const showOwnerControls = ownerLoggedIn && activeView === 'owner-dashboard';

  return `
    <header class="navbar">
      <div class="container navbar-inner">
        <button class="brand-btn" data-action="go-view" data-view="menu" aria-label="TCH & CAFÉ Home">
          <span class="brand-crest">TCH</span>
          <span>
            <span class="brand-title">TCH &amp; CAFÉ</span>
            <span class="brand-subtitle">The Cake House • @thecakehouse_pune</span>
          </span>
        </button>

        <nav class="nav-actions" aria-label="Primary Navigation">
          <button
            class="nav-pill ${activeView === 'menu' ? 'active' : ''}"
            data-action="go-view"
            data-view="menu"
          >
            <span class="icon">${icons.coffee}</span>
            <span>Menu</span>
          </button>

          ${
            !showOwnerControls
              ? `
                <button
                  class="nav-pill ${activeView === 'tracker' ? 'active' : ''}"
                  data-action="go-view"
                  data-view="tracker"
                >
                  <span class="icon">${icons.clock}</span>
                  <span>Track Order</span>
                </button>

                <button
                  class="nav-pill nav-cart-btn"
                  data-action="open-cart"
                  aria-label="Open Cart"
                >
                  <span class="icon">${icons.cart}</span>
                  <span>Cart</span>
                  <span class="cart-badge" id="nav-cart-badge">${cartItemCount}</span>
                </button>
              `
              : ''
          }

          ${
            showOwnerControls
              ? `
                <span class="nav-pill active" aria-current="page">
                  <span class="icon">${icons.shield}</span>
                  <span>Owner Dashboard</span>
                </span>
                <button class="nav-logout-btn" data-action="owner-logout" title="Sign out of Owner mode">
                  <span class="icon">${icons.logout}</span>
                  <span>Logout</span>
                </button>
              `
              : ''
          }
        </nav>
      </div>
    </header>
  `;
}
