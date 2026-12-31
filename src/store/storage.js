import { EXTRA_CHEESE_PRICE, MENU_ITEMS } from '../data/menu.js';

export const STORAGE_KEY = 'tch_cafe_bag_v2';
const LEGACY_STORAGE_KEY = 'tch_cafe_app_state_v1';

export const DEFAULT_SOCIAL_LINKS = {
  instagramUrl: 'https://www.instagram.com/tch_pune?evlk=anJ4NXphOGpua2sx',
  googleReviewUrl:
    'https://www.google.com/maps/place/TCH+BAKERY+%26+CAFETERIA/@18.4579299,73.8799075,17z/data=!4m18!1m9!3m8!1s0x3bc2eb001f4d561d:0x99195d87fbb40df6!2sTCH+BAKERY+%26+CAFETERIA!8m2!3d18.4579248!4d73.8824824!9m1!1b1!16s%2Fg%2F11yxfzfrf9!3m7!1s0x3bc2eb001f4d561d:0x99195d87fbb40df6!8m2!3d18.4579248!4d73.8824824!9m1!1b1!16s%2Fg%2F11yxfzfrf9?entry=ttu&g_ep=EgoyMDI2MTIxNi4wIKXMDSoASAFQAw%3D%3D',
};

export function sanitizeHttpUrl(url, fallback) {
  const trimmed = String(url || '').trim();
  if (!trimmed) return fallback;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

export function createDefaultBagState() {
  return {
    cart: [],
    recentOrderIds: [],
  };
}

/**
 * Client-side localStorage store strictly limited to the customer's shopping bag
 * and recently tracked Order IDs on this device. All orders, menu items, settings,
 * and authentication live in Supabase.
 */
export class CaféStore {
  constructor(storage = typeof window !== 'undefined' ? window.localStorage : null) {
    this.storage = storage;
    this.listeners = new Set();
    this.channel =
      typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel('tch_bag_sync') : null;
    this.state = this.load();

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', (e) => {
        if (e.key === STORAGE_KEY) {
          this.state = this.load();
          this.notify();
        }
      });
    }

    if (this.channel) {
      this.channel.onmessage = () => {
        this.state = this.load();
        this.notify();
      };
    }
  }

  load() {
    if (!this.storage) return createDefaultBagState();
    try {
      // Remove legacy prototype key containing seeded demo orders if present
      if (typeof this.storage.removeItem === 'function') {
        this.storage.removeItem(LEGACY_STORAGE_KEY);
      }
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) {
        const fresh = createDefaultBagState();
        this.storage.setItem(STORAGE_KEY, JSON.stringify(fresh));
        return fresh;
      }
      const parsed = JSON.parse(raw);
      return {
        cart: Array.isArray(parsed?.cart) ? parsed.cart : [],
        recentOrderIds: Array.isArray(parsed?.recentOrderIds)
          ? parsed.recentOrderIds.slice(0, 8)
          : [],
      };
    } catch {
      return createDefaultBagState();
    }
  }

  save({ broadcast = true } = {}) {
    if (this.storage) {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    }
    if (broadcast && this.channel) {
      this.channel.postMessage({ updatedAt: Date.now() });
    }
    this.notify();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  notify() {
    for (const fn of this.listeners) {
      fn(this.state);
    }
  }

  getState() {
    return this.state;
  }

  addToCart(itemId, { extraCheese = false, note = '', qty = 1, menuItems = MENU_ITEMS } = {}) {
    const item = menuItems.find((m) => m.id === itemId);
    if (!item) return null;

    const cleanNote = note.trim();
    const cartKey = `${item.id}::${extraCheese ? 'cheese' : 'plain'}::${cleanNote}`;
    const existing = this.state.cart.find((c) => c.cartKey === cartKey);
    const unitPrice = item.price + (extraCheese ? EXTRA_CHEESE_PRICE : 0);

    if (existing) {
      existing.qty += qty;
    } else {
      this.state.cart.push({
        cartKey,
        itemId: item.id,
        name: item.name,
        category: item.category,
        basePrice: item.price,
        extraCheese: Boolean(extraCheese),
        unitPrice,
        qty,
        note: cleanNote,
      });
    }

    this.save();
    return cartKey;
  }

  updateCartQty(cartKey, delta) {
    const idx = this.state.cart.findIndex((c) => c.cartKey === cartKey);
    if (idx === -1) return;
    const nextQty = this.state.cart[idx].qty + delta;
    if (nextQty <= 0) {
      this.state.cart.splice(idx, 1);
    } else {
      this.state.cart[idx].qty = nextQty;
    }
    this.save();
  }

  updateCartNote(cartKey, note) {
    const item = this.state.cart.find((c) => c.cartKey === cartKey);
    if (!item) return;
    item.note = String(note ?? '');
    this.save();
  }

  removeFromCart(cartKey) {
    this.state.cart = this.state.cart.filter((c) => c.cartKey !== cartKey);
    this.save();
  }

  clearCart() {
    this.state.cart = [];
    this.save();
  }

  rememberOrderId(orderId) {
    const normalized = String(orderId || '').trim().toUpperCase();
    if (!normalized) return;
    this.state.recentOrderIds = [
      normalized,
      ...this.state.recentOrderIds.filter((id) => id !== normalized),
    ].slice(0, 8);
    this.save();
  }
}
